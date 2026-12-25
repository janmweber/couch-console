// Perfect Slice: prozedurales Klangwerk, nur am Fernseher. Der Ausgang läuft über output(ctx), damit Lautstärke und
// Stummschaltung aus dem Einstellungsmenü wirken. Was wann klingt, entscheidet allein cues.ts.
import { useEffect } from "react";
import type { SliceView } from "../../shared/slice.ts";
import { output } from "../settings.ts";
import { sliceCues, type SliceSound } from "./cues.ts";

const settleMs = 1_000; // so lange bleibt es nach dem Wiederverbinden still

let ctx: AudioContext | undefined;
let bus: GainNode | undefined; // Klänge der laufenden Phase
let noise: AudioBuffer | undefined;
let closing: number | undefined;

// Erst nach einem Klick im Fenster hörbar; ohne Geste bleibt der Context einfach stumm.
export function unlock() {
  if (!window.AudioContext) return;
  ctx ??= new AudioContext();
  void ctx.resume().catch(() => undefined);
}

// Beim Verlassen des Spiels: Damit verstummt auch, was noch geplant war.
function dispose() {
  const audio = ctx;
  ctx = bus = noise = undefined;
  void audio?.close().catch(() => undefined);
}

// Neue Phase, Pause oder Trennung: Was noch läuft oder geplant ist, verklingt sofort.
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

// Zeiten in Sekunden, `to` gleitet bis zum Ende dorthin.
type Shape = { at?: number; length: number; from: number; to?: number; volume: number; attack?: number };

function envelope(t: number, { length, volume, attack = 0.005 }: Shape) {
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(attack, length / 2));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(outlet());
  return gain;
}

// Gefiltertes Rauschen
function hiss(shape: Shape & { q?: number }) {
  const audio = ctx!;
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const { at = 0, length, from, to, q = 1 } = shape;
  const t = audio.currentTime + at;
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
  source.connect(filter).connect(envelope(t, shape));
  source.start(t, Math.random() * 0.9);
  source.stop(t + length + 0.02);
}

function tone(shape: Shape & { type?: OscillatorType; cutoff?: number }) {
  const audio = ctx!;
  const { at = 0, length, from, to, type = "sine", cutoff = 5_000 } = shape;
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

// Gezupfte Saite, passend zum Pizzicato der Musik
const pluck = (from: number, at: number, volume: number, length = 0.4) => {
  tone({ at, length, from, volume, type: "triangle", attack: 0.003 });
  tone({ at, length: length * 0.4, from: from * 2, volume: volume * 0.4, attack: 0.002 });
};
// Klopfen auf Holz
const knock = (from: number, at: number, volume: number) => {
  tone({ at, length: 0.09, from, to: from * 0.6, volume, type: "triangle", attack: 0.002 });
  hiss({ at, length: 0.04, from: from * 3, volume: volume * 0.6, attack: 0.001, q: 2 });
};

const sounds: Record<SliceSound, (at: number, length: number) => void> = {
  tick: (at) => knock(620, at, 0.26),
  go(at) {
    hiss({ at, length: 0.18, from: 2_200, to: 6_500, volume: 0.16, attack: 0.02, q: 1.5 });
    for (const from of [784, 1_175]) pluck(from, at + 0.06, 0.16);
  },
  lock: (at) => knock(300, at, 0.24),
  hurry: (at) => knock(880, at, 0.17),
  drum(at, length) {
    const step = 0.055;
    const count = Math.floor(length / step);
    for (let i = 0; i < count; i++)
      hiss({ at: at + i * step, length: 0.075, from: 220 + (i % 2) * 45, volume: 0.05 + (0.14 * i) / count, attack: 0.003, q: 1.2 });
  },
  // Klinge: Luftzug von hell nach dunkel mit metallischer Kante
  blade(at) {
    hiss({ at, length: 0.17, from: 7_000, to: 1_500, volume: 0.3, attack: 0.03, q: 1.4 });
    tone({ at, length: 0.22, from: 3_100, to: 2_500, volume: 0.03, attack: 0.01 });
  },
  // Knacken und Aufschlag auf dem Brett
  crack(at) {
    for (const [late, from] of [[0, 1_900], [0.028, 1_300], [0.07, 1_600]])
      hiss({ at: at + late, length: 0.035, from, volume: 0.32, attack: 0.001, q: 2.5 });
    tone({ at, length: 0.16, from: 170, to: 75, volume: 0.26, attack: 0.002 });
  },
  miss(at) {
    tone({ at, length: 0.36, from: 118, to: 92, volume: 0.15, type: "sawtooth", cutoff: 700, attack: 0.01 });
    tone({ at, length: 0.36, from: 124, to: 97, volume: 0.1, type: "square", cutoff: 520, attack: 0.01 });
  },
  perfect(at) {
    [1_175, 1_568, 1_976, 2_349].forEach((from, i) => tone({ at: at + i * 0.06, length: 0.55, from, volume: 0.075, attack: 0.003 }));
  },
  fanfare(at) {
    [392, 494, 587].forEach((from, i) => pluck(from, at + i * 0.09, 0.16));
    for (const from of [392, 494, 587, 784]) pluck(from, at + 0.3, 0.1, 0.9);
  },
  sigh(at) {
    [330, 294, 247].forEach((from, i) => pluck(from, at + i * 0.2, 0.15, 0.5));
  },
  card(at) {
    hiss({ at, length: 0.25, from: 600, to: 2_400, volume: 0.12, attack: 0.08 });
    pluck(587, at + 0.14, 0.12);
  },
  finale(at) {
    [392, 494, 587, 784, 587, 784].forEach((from, i) => pluck(from, at + i * 0.12, 0.17));
    for (const from of [392, 494, 587, 784, 988]) pluck(from, at + 0.8, 0.1, 1.5);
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
let before: SliceView | undefined;
let lost = false;
let quietUntil = 0;

export function useSliceSound(game: SliceView, tv: boolean, online: boolean) {
  useEffect(() => {
    if (!tv) return;
    if (!online) {
      // Getrennt: danach neu vergleichen, nicht mit dem veralteten Stand.
      before = undefined;
      lost = true;
      return hush();
    }
    if (lost) {
      lost = false;
      quietUntil = performance.now() + settleMs;
    }
    const last = before;
    before = game;
    if (!last || last === game) return;
    if (last.id !== game.id || last.step !== game.step || last.paused !== game.paused) hush();
    if (performance.now() < quietUntil) return;
    const cues = sliceCues(last, game);
    if (cues.length) play(() => cues.forEach(({ sound, at, length = 0 }) => sounds[sound](at / 1000, length / 1000)));
  }, [game, tv, online]);
  // Beim Verlassen schließen. Die kurze Frist überbrückt den Wechsel zur nächsten Partie.
  useEffect(() => {
    if (!tv) return;
    clearTimeout(closing);
    return () => {
      closing = window.setTimeout(() => {
        before = undefined;
        dispose();
      }, 200);
    };
  }, [tv]);
}
