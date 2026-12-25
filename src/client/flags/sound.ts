// Shy Guy Says: prozedurales Klangwerk, nur am Fernseher. Der Ausgang läuft über output(ctx), damit Lautstärke und
// Stummschaltung aus dem Einstellungsmenü wirken. Was wann klingt, entscheidet allein cues.ts.
import { useEffect, useRef } from "react";
import type { FlagsTvView, FlagsView } from "../../shared/flags.ts";
import { output } from "../settings.ts";
import { flagsCues, type FlagsSound } from "./cues.ts";

const settleMs = 1_000; // so lange bleibt es nach dem Wiederverbinden still

let ctx: AudioContext | undefined;
let bus: GainNode | undefined; // Klänge der laufenden Phase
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

// Neue Phase, Pause, Trennung oder Verlassen: Was noch läuft oder geplant ist, verklingt sofort.
function hush() {
  if (!ctx || !bus) return;
  const old = bus;
  bus = undefined;
  old.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
  setTimeout(() => old.disconnect(), 400);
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

function envelope(t: number, { length, volume, attack = 0.005 }: Shape) {
  const gain = ctx!.createGain();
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
  const { at, length, from, to, q = 1 } = shape;
  const t = audio.currentTime + at;
  const src = audio.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
  src.connect(filter).connect(envelope(t, shape));
  src.start(t, Math.random() * 0.9);
  src.stop(t + length + 0.02);
}

// Ton mit Hüllkurve; `to` gleitet die Frequenz bis zum Ende.
function tone(shape: Shape & { type?: OscillatorType; cutoff?: number }) {
  const audio = ctx!;
  const { at, length, from, to, type = "sine", cutoff = 4_000 } = shape;
  const t = audio.currentTime + at;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  osc.connect(filter).connect(envelope(t, shape));
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function brass(from: number, at: number, length: number, volume: number) {
  tone({ at, length, from, volume, type: "sawtooth", cutoff: 2_300, attack: 0.02 });
  tone({ at, length, from: from * 1.004, volume: volume * 0.6, type: "triangle", attack: 0.02 });
}

// Flagge geht hoch: Rauschen und Ton steigen, links eine Oktave tiefer als rechts. Der Einsatz ist sofort da.
function swoosh(at: number, pitch: number) {
  hiss({ at, length: 0.2, from: pitch * 1.4, to: pitch * 4, volume: 0.3, attack: 0.012, q: 0.8 });
  tone({ at, length: 0.16, from: pitch, to: pitch * 1.5, volume: 0.2, type: "triangle", attack: 0.004 });
}

// `at` in Sekunden
const sounds: Record<FlagsSound, (at: number) => void> = {
  count(at) {
    tone({ at, length: 0.16, from: 587, volume: 0.2, type: "triangle" });
  },
  go(at) {
    for (const from of [1_175, 1_760]) tone({ at, length: 0.4, from, volume: 0.13, type: "triangle", attack: 0.003 });
  },
  // Holzblock
  tick(at) {
    tone({ at, length: 0.06, from: 1_050, to: 820, volume: 0.32, attack: 0.001 });
    hiss({ at, length: 0.03, from: 2_100, volume: 0.16, attack: 0.001, q: 3 });
  },
  left: (at) => swoosh(at, 330),
  right: (at) => swoosh(at, 660),
  // Finte: ein kurzer Quiek nach oben und gleich wieder herunter
  squeak(at) {
    tone({ at, length: 0.07, from: 900, to: 1_900, volume: 0.13, type: "square", cutoff: 3_200, attack: 0.004 });
    tone({ at: at + 0.06, length: 0.1, from: 1_900, to: 1_150, volume: 0.13, type: "square", cutoff: 3_200, attack: 0.004 });
  },
  pling(at) {
    for (const from of [1_319, 1_976]) tone({ at, length: 0.35, from, volume: 0.12, attack: 0.003 });
  },
  // Tröte: zwei quäkende Töne abwärts
  toot(at) {
    tone({ at, length: 0.17, from: 294, to: 277, volume: 0.14, type: "sawtooth", cutoff: 1_500, attack: 0.015 });
    tone({ at: at + 0.16, length: 0.42, from: 233, to: 156, volume: 0.15, type: "sawtooth", cutoff: 1_200, attack: 0.015 });
  },
  faster(at) {
    [523, 587, 659, 784, 1_047].forEach((from, i) =>
      tone({ at: at + i * 0.07, length: 0.13, from, volume: 0.15, type: "triangle", attack: 0.004 }),
    );
  },
  // Trommelwirbel, schwillt an und endet mit einem Schlag
  roll(at) {
    const hits = 16;
    for (let k = 0; k < hits; k++)
      hiss({ at: at + k * 0.052, length: 0.07, from: 240 + (k % 2) * 40, volume: 0.07 + (0.2 * k) / hits, attack: 0.003, q: 1.2 });
    tone({ at: at + hits * 0.052, length: 0.28, from: 130, to: 56, volume: 0.34, attack: 0.002 });
  },
  fanfare(at) {
    [392, 523, 659].forEach((from, i) => brass(from, at + i * 0.1, 0.15, 0.08));
    for (const from of [523, 659, 784]) brass(from, at + 0.32, 0.6, 0.06);
  },
  finale(at) {
    [392, 392, 523, 659, 784].forEach((from, i) => brass(from, at + i * 0.13, 0.17, 0.08));
    for (const from of [440, 523, 698]) brass(from, at + 0.7, 0.36, 0.06);
    for (const from of [523, 659, 784, 1_047]) brass(from, at + 1.08, 1.4, 0.055);
  },
};

function play(run: () => void) {
  unlock();
  const audio = ctx;
  if (!audio || audio.state === "closed") return;
  // Ohne Freigabe durch einen Klick wartet resume(). Dann verfällt der Klang, statt später nachzukommen.
  const asked = performance.now();
  void audio.resume().then(
    () => {
      if (ctx === audio && performance.now() - asked < 300) run();
    },
    () => undefined,
  );
}

// Der letzte Stand überlebt den Wechsel zur nächsten Partie, sonst bliebe der Start nach „Revanche“ stumm.
let before: FlagsTvView | undefined;
let quietUntil = 0;

export function useFlagsSound(game: FlagsView, online: boolean) {
  const tv = game.role === "tv";
  const lost = useRef(false);
  // Beim Verlassen verstummt alles sofort. Die kurze Frist bis zum Schließen überbrückt den Wechsel zur nächsten Partie.
  useEffect(() => {
    if (!tv) return;
    clearTimeout(closing);
    return () => {
      hush();
      closing = window.setTimeout(() => {
        before = undefined;
        dispose();
      }, 200);
    };
  }, [tv]);
  useEffect(() => {
    if (game.role !== "tv") return;
    if (!online) {
      before = undefined;
      lost.current = true;
      return hush();
    }
    if (lost.current) {
      lost.current = false;
      quietUntil = performance.now() + settleMs;
    }
    const last = before;
    before = game;
    if (!last) return;
    if (last.id !== game.id || last.step !== game.step || last.paused !== game.paused) hush();
    if (performance.now() < quietUntil) return;
    const cues = flagsCues(last, game);
    if (cues.length) play(() => cues.forEach(({ sound, at }) => sounds[sound](at / 1000)));
  }, [game, online]);
}
