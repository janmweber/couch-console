// Blinde Stoppuhr: prozedurales Klangwerk, nur am Fernseher. Der Ausgang läuft über output(ctx), damit Lautstärke und
// Stummschaltung aus dem Einstellungsmenü wirken. Was wann klingt, entscheidet allein cues.ts.
import { useEffect } from "react";
import type { SwTvView, SwView } from "../../shared/stopwatch.ts";
import type { Clock } from "../pinpoint/clock.ts";
import { output } from "../settings.ts";
import { changeCues, roundCues, roundKey, type SwCue, type SwSound } from "./cues.ts";

const settleMs = 1_000; // so lange bleibt es nach dem Wiederverbinden still

let ctx: AudioContext | undefined;
let bus: GainNode | undefined; // alles, was läuft oder geplant ist
let noise: AudioBuffer | undefined;
let closing: number | undefined;

// Erst nach einem Klick des Gastgebers hörbar; ohne Geste bleibt der Context einfach stumm.
export function unlock() {
  if (!window.AudioContext) return;
  ctx ??= new AudioContext();
  void ctx.resume().catch(() => undefined);
}

// Beim Verlassen des Spiels: alles schließen und vergessen.
function dispose() {
  const audio = ctx;
  ctx = bus = noise = undefined;
  void audio?.close().catch(() => undefined);
}

// Ende der Runde, Pause oder Trennung: Was noch läuft oder geplant ist, verstummt sofort.
function hush() {
  if (!ctx || !bus) return;
  const old = bus;
  bus = undefined;
  old.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
  setTimeout(() => old.disconnect(), 300);
}

function outlet() {
  const audio = ctx!;
  if (!bus) {
    bus = audio.createGain();
    bus.gain.value = 0.9;
    bus.connect(output(audio));
  }
  return bus;
}

type Shape = { at: number; length: number; from: number; to?: number; volume: number; attack?: number };

function envelope({ at: t, length, volume, attack = 0.004 }: Shape) {
  const gain = ctx!.createGain();
  gain.gain.value = 0; // sonst wäre bis zum ersten Zeitpunkt alles mit voller Lautstärke offen
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(attack, length / 2));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(outlet());
  return gain;
}

// Gefiltertes Rauschen; `to` verschiebt das Filter bis zum Ende.
function hiss(shape: Shape & { q?: number }) {
  const audio = ctx!;
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const { at: t, length, from, to, q = 1 } = shape;
  const src = audio.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
  src.connect(filter).connect(envelope(shape));
  src.start(t, Math.random() * 0.9);
  src.stop(t + length + 0.02);
}

// Ton mit Hüllkurve; `to` gleitet die Frequenz bis zum Ende.
function tone(shape: Shape & { type?: OscillatorType; cutoff?: number }) {
  const audio = ctx!;
  const { at: t, length, from, to, type = "sine", cutoff = 5_000 } = shape;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  osc.connect(filter).connect(envelope(shape));
  osc.start(t);
  osc.stop(t + length + 0.02);
}

// Uhrwerk: ein trockener Anschlag und ein kurzer Klangkörper
function gear(at: number, pitch: number, volume: number) {
  hiss({ at, length: 0.03, from: pitch * 2.2, volume: volume * 1.4, attack: 0.001, q: 3 });
  tone({ at, length: 0.07, from: pitch, to: pitch * 0.8, volume, type: "triangle", attack: 0.001 });
}

function brass(at: number, from: number, length: number, volume: number) {
  tone({ at, length, from, volume, type: "sawtooth", cutoff: 2_300, attack: 0.02 });
  tone({ at, length, from: from * 1.004, volume: volume * 0.6, type: "triangle", attack: 0.02 });
}

// `at` in der Zeit des AudioContext, `length` in Sekunden
const sounds: Record<SwSound, (at: number, length: number) => void> = {
  beat(at) {
    tone({ at, length: 0.3, from: 523, volume: 0.2, type: "triangle" });
    tone({ at, length: 0.12, from: 130, to: 65, volume: 0.24, attack: 0.002 });
  },
  tick: (at) => gear(at, 1_900, 0.24),
  tock: (at) => gear(at, 1_350, 0.13),
  shut(at) {
    hiss({ at, length: 0.24, from: 2_800, to: 420, volume: 0.24, attack: 0.02, q: 0.8 });
    tone({ at: at + 0.22, length: 0.28, from: 120, to: 48, volume: 0.36, attack: 0.002 });
    hiss({ at: at + 0.22, length: 0.09, from: 900, volume: 0.24, attack: 0.002 });
  },
  // Klingt fast wie das echte Uhrwerk und hat gerade deshalb nie dessen Takt.
  stray: (at) => gear(at, 1_620, 0.24),
  click(at) {
    tone({ at, length: 0.12, from: 330, to: 165, volume: 0.26, type: "square", cutoff: 1_400, attack: 0.002 });
    hiss({ at, length: 0.04, from: 1_500, volume: 0.2, attack: 0.001 });
  },
  pop(at) {
    tone({ at, length: 0.15, from: 190, to: 480, volume: 0.24 });
  },
  drum(at, length) {
    const beats = Math.floor(length / 0.055);
    for (let k = 0; k < beats; k++)
      hiss({ at: at + k * 0.055, length: 0.07, from: 230 + (k % 2) * 40, volume: 0.05 + 0.13 * (k / beats), attack: 0.003, q: 1.2 });
  },
  fanfare(at) {
    tone({ at, length: 0.3, from: 120, to: 55, volume: 0.28, attack: 0.002 });
    [392, 523, 659].forEach((from, i) => brass(at + i * 0.1, from, 0.15, 0.08));
    for (const from of [523, 659, 784]) brass(at + 0.32, from, 0.6, 0.06);
  },
  exact(at) {
    hiss({ at, length: 0.07, from: 700, volume: 0.3, attack: 0.001 });
    [1_047, 1_319, 1_568, 2_093].forEach((from, i) => tone({ at: at + 0.06 + i * 0.07, length: 0.5, from, volume: 0.08, attack: 0.003 }));
  },
};

function play(cues: readonly SwCue[]) {
  if (!cues.length) return;
  unlock();
  const audio = ctx;
  if (!audio || audio.state === "closed") return;
  const wanted = planned;
  // Ohne Freigabe durch einen Klick wartet resume(). Dann verfällt der Klang, statt später nachzukommen.
  const asked = performance.now();
  void audio.resume().then(
    () => {
      const late = performance.now() - asked; // Das Aufwachen kostet Zeit, die Ticks müssen trotzdem sitzen.
      if (ctx !== audio || planned !== wanted || late > 300) return;
      // Einmal ablesen: Die Uhr des Context läuft beim Planen weiter, Ton und Hüllkurve lägen sonst auseinander.
      const start = audio.currentTime;
      for (const { sound, at, length = 0 } of cues) sounds[sound](start + Math.max(5, at - late) / 1000, length / 1000);
    },
    () => undefined,
  );
}

// Der letzte Stand überlebt den Wechsel zur nächsten Partie, sonst bliebe der Start nach „Revanche“ stumm.
let before: SwTvView | undefined;
let planned: string | undefined; // Runde, deren Klänge schon geplant sind
let quietUntil = 0;

export function useStopwatchSound(game: SwView, online: boolean, clock: Clock) {
  const tv = game.role === "tv";
  useEffect(() => {
    if (game.role !== "tv") return;
    if (!online) {
      before = planned = undefined;
      return hush();
    }
    const last = before;
    before = game;
    const now = performance.now();
    if (!last) quietUntil = now + settleMs;
    // Der Wechsel von `countdown` nach `run` lässt die geplanten Klänge stehen, alles andere bricht sie ab.
    const key = roundKey(game);
    const next = key !== planned;
    if (next || (!key && (last?.id !== game.id || last.step !== game.step || last.paused !== game.paused))) hush();
    planned = key;
    const quiet = Math.max(0, quietUntil - now);
    if (next && key) {
      const passed = (clock.now() ?? game.clock!.now ?? game.clock!.startAt) - game.clock!.startAt;
      // Was schon vorbei ist, wird nie nachgeholt.
      return play(roundCues(game).map((c) => ({ ...c, at: c.at - passed })).filter((c) => c.at >= quiet));
    }
    if (last && !quiet) play(changeCues(last, game));
  }, [game, online, clock]);
  // Beim Verlassen sofort still. Geschlossen wird nach einer kurzen Frist, die den Wechsel zur nächsten Partie überbrückt.
  useEffect(() => {
    if (!tv) return;
    clearTimeout(closing);
    return () => {
      hush();
      planned = undefined;
      closing = window.setTimeout(() => {
        before = undefined;
        dispose();
      }, 200);
    };
  }, [tv]);
}
