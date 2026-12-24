// Punktlandung: prozedurales Klangwerk, nur am Fernseher. Der Ausgang läuft über output(ctx), damit Lautstärke und
// Stummschaltung aus dem Einstellungsmenü wirken. Was wann klingt, entscheidet allein cues.ts.
import { useEffect, useRef } from "react";
import type { PinTvView, PinView } from "../../shared/pinpoint.ts";
import { output } from "../settings.ts";
import { pinCues, type PinSound } from "./cues.ts";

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

// Beim Verlassen des Spiels: alles schließen und vergessen. Damit verstummt auch, was noch geplant war.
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

type Shape = { at?: number; length: number; from: number; to?: number; volume: number; attack?: number };

function envelope(t: number, { length, volume, attack = 0.006 }: Shape) {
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
  const { at = 0, length, from, to, q = 1 } = shape;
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
  const { at = 0, length, from, to, type = "sine", cutoff = 4_000 } = shape;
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

// `at` und `length` in Sekunden
const sounds: Record<PinSound, (at: number, length: number) => void> = {
  card(at) {
    hiss({ at, length: 0.35, from: 500, to: 2_600, volume: 0.16, attack: 0.12 });
    tone({ at: at + 0.14, length: 0.3, from: 523, to: 784, volume: 0.12, type: "triangle" });
  },
  go(at) {
    for (const from of [784, 1_175, 1_568]) tone({ at, length: 0.45, from, volume: 0.13, attack: 0.003 });
  },
  engine(at, length) {
    tone({ at, length, from: 74, to: 118, volume: 0.13, type: "sawtooth", cutoff: 520, attack: 0.25 });
    tone({ at, length, from: 111, to: 178, volume: 0.07, type: "square", cutoff: 420, attack: 0.25 });
    hiss({ at, length, from: 260, to: 520, volume: 0.07, attack: 0.3, q: 0.7 });
  },
  screech(at, length) {
    const time = Math.min(1.4, Math.max(0.3, length));
    tone({ at, length: time, from: 1_150, to: 720, volume: 0.05, type: "sawtooth", cutoff: 2_400, attack: 0.02 });
    hiss({ at, length: time, from: 2_400, to: 1_300, volume: 0.13, attack: 0.02, q: 6 });
  },
  plunge(at) {
    tone({ at, length: 0.75, from: 900, to: 170, volume: 0.13, attack: 0.03 });
    hiss({ at: at + 0.72, length: 0.45, from: 700, to: 160, volume: 0.32, attack: 0.004, q: 0.6 });
    tone({ at: at + 0.72, length: 0.35, from: 96, to: 42, volume: 0.32 });
  },
  wind(at, length) {
    hiss({ at, length, from: 320, to: 1_500, volume: 0.2, attack: length * 0.8, q: 0.9 });
    hiss({ at, length, from: 900, to: 3_400, volume: 0.07, attack: length * 0.8, q: 2.5 });
  },
  plop(at) {
    tone({ at, length: 0.16, from: 150, to: 420, volume: 0.28 });
    hiss({ at: at + 0.03, length: 0.35, from: 1_500, to: 480, volume: 0.16, attack: 0.02, q: 0.8 });
  },
  crash(at) {
    tone({ at, length: 0.3, from: 130, to: 45, volume: 0.36, attack: 0.002 });
    hiss({ at, length: 0.4, from: 900, to: 200, volume: 0.28, attack: 0.003, q: 0.6 });
  },
  gurgle(at, length) {
    hiss({ at, length, from: 900, to: 1_700, volume: 0.07, attack: 0.05, q: 1.4 });
    // Blubbern: steigt mit dem Füllstand
    for (let t = 0; t < length - 0.08; t += 0.085) {
      const from = 260 + 420 * (t / length) + Math.random() * 110;
      tone({ at: at + t, length: 0.075, from, to: from * 1.5, volume: 0.07 });
    }
  },
  splash(at) {
    hiss({ at, length: 0.5, from: 2_600, to: 700, volume: 0.22, attack: 0.01, q: 0.7 });
    for (const k of [0, 1, 2]) tone({ at: at + 0.1 + k * 0.09, length: 0.08, from: 700 - k * 120, to: 1_000 - k * 120, volume: 0.09 });
  },
  roll(at, length) {
    hiss({ at, length, from: 420, to: 130, volume: 0.24, attack: 0.03, q: 0.9 });
    tone({ at, length, from: 88, to: 48, volume: 0.14, type: "triangle", cutoff: 260, attack: 0.03 });
  },
  stretch(at, length) {
    tone({ at, length, from: 130, to: 310, volume: 0.08, type: "sawtooth", cutoff: 800, attack: length * 0.7 });
  },
  fling(at) {
    tone({ at, length: 0.14, from: 260, to: 90, volume: 0.24, type: "triangle", attack: 0.002 });
    hiss({ at: at + 0.02, length: 0.4, from: 700, to: 2_600, volume: 0.13, attack: 0.05 });
  },
  thud(at) {
    tone({ at, length: 0.18, from: 150, to: 62, volume: 0.2, attack: 0.002 });
    hiss({ at, length: 0.09, from: 800, volume: 0.09, attack: 0.002 });
  },
  drum(at, length) {
    const beats = Math.floor(length / 0.055);
    for (let k = 0; k < beats; k++)
      hiss({ at: at + k * 0.055, length: 0.07, from: 230 + (k % 2) * 40, volume: 0.05 + 0.13 * (k / beats), attack: 0.003, q: 1.2 });
    tone({ at: at + length, length: 0.3, from: 120, to: 55, volume: 0.28, attack: 0.002 });
  },
  bullseye(at) {
    [1_047, 1_319, 1_568, 2_093].forEach((from, i) => tone({ at: at + i * 0.07, length: 0.5, from, volume: 0.07, attack: 0.003 }));
  },
  fanfare(at) {
    [392, 523, 659].forEach((from, i) => brass(from, at + i * 0.1, 0.15, 0.08));
    for (const from of [523, 659, 784]) brass(from, at + 0.32, 0.6, 0.06);
  },
  sigh(at) {
    [311, 294, 277].forEach((from, i) => brass(from, at + i * 0.22, 0.2, 0.07));
    tone({ at: at + 0.66, length: 0.7, from: 262, to: 220, volume: 0.1, type: "sawtooth", cutoff: 1_100, attack: 0.03 });
  },
  finale(at) {
    [523, 523, 659, 784].forEach((from, i) => brass(from, at + i * 0.13, 0.17, 0.08));
    for (const from of [440, 698, 880]) brass(from, at + 0.58, 0.4, 0.06);
    for (const from of [523, 659, 784, 1_047]) brass(from, at + 1, 1.4, 0.055);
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
let before: PinTvView | undefined;
let quietUntil = 0;

export function usePinSound(game: PinView, online: boolean) {
  const tv = game.role === "tv";
  const lost = useRef(false);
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
    const cues = pinCues(last, game);
    if (cues.length) play(() => cues.forEach(({ sound, at, length = 0 }) => sounds[sound](at / 1000, length / 1000)));
  }, [game, online]);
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
