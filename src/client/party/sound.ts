// Ebbe & Flut: prozedurales Klangwerk, nur am Fernseher. Der Ausgang läuft über output(ctx), damit Lautstärke und
// Stummschaltung aus dem Einstellungsmenü wirken. Was wann klingt, entscheidet allein cues.ts.
import { useEffect, useRef } from "react";
import type { PartyView } from "../../shared/party.ts";
import { output } from "../settings.ts";
import { partyCues, type PartySound } from "./cues.ts";

const settleMs = 1_000; // so lange bleibt es nach dem Wiederverbinden still

let ctx: AudioContext | undefined;
let bus: GainNode | undefined;
let noise: AudioBuffer | undefined;
let closing: number | undefined;

// Beim Verlassen des Spiels: alles schließen und vergessen. Damit verstummt auch, was noch geplant war.
function dispose() {
  const audio = ctx;
  ctx = bus = noise = undefined;
  void audio?.close().catch(() => undefined);
}

// Pause, Trennung oder neue Partie: Was noch läuft oder geplant ist, verklingt sofort.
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

const bell = (from: number, at: number, length: number, volume: number) => {
  tone({ at, length, from, volume, attack: 0.003 });
  tone({ at, length: length * 0.5, from: from * 2.76, volume: volume * 0.25, attack: 0.002 });
};
function brass(from: number, at: number, length: number, volume: number) {
  tone({ at, length, from, volume, type: "sawtooth", cutoff: 2_300, attack: 0.02 });
  tone({ at, length, from: from * 1.004, volume: volume * 0.6, type: "triangle", attack: 0.02 });
}
const thump = (at: number, from: number, volume: number) => {
  tone({ at, length: 0.2, from, to: from * 0.45, volume, attack: 0.002 });
  hiss({ at, length: 0.08, from: 700, volume: volume * 0.4, attack: 0.002 });
};
const scale = [0, 2, 4, 7, 9]; // Pentatonik: Auch lange Wege klingen nie schief.

// `at` und `length` in Sekunden, n ist die Tonstufe oder die Menge
const sounds: Record<PartySound, (at: number, length: number, n: number) => void> = {
  round(at) {
    [523, 659, 784].forEach((from, i) => bell(from, at + i * 0.09, 0.4, 0.09));
  },
  rush(at) {
    [392, 392, 523, 659].forEach((from, i) => brass(from, at + i * 0.13, 0.16, 0.09));
    for (const from of [523, 659, 784]) brass(from, at + 0.56, 0.9, 0.06);
    for (let k = 0; k < 9; k++) hiss({ at: at + k * 0.06, length: 0.08, from: 240, volume: 0.05 + 0.012 * k, attack: 0.003, q: 1.2 });
  },
  yours(at) {
    bell(784, at, 0.22, 0.08);
    bell(1_047, at + 0.1, 0.3, 0.08);
  },
  kick(at, length) {
    thump(at, 190, 0.26);
    // Hölzernes Poltern, das langsamer wird
    for (let t = 0.09, gap = 0.055; t < length; t += gap, gap *= 1.13) {
      const left = 1 - t / length;
      tone({ at: at + t, length: 0.06, from: 210 + 90 * left, to: 130, volume: 0.05 + 0.09 * left, type: "triangle", cutoff: 900, attack: 0.002 });
      hiss({ at: at + t, length: 0.045, from: 520 + 300 * left, volume: 0.04 + 0.05 * left, attack: 0.002, q: 2 });
    }
    thump(at + length, 120, 0.3);
  },
  hop(at, _, n) {
    const from = 392 * 2 ** ((scale[n % 5] + 12 * Math.min(2, Math.floor(n / 5))) / 12);
    tone({ at, length: 0.13, from: from * 0.92, to: from * 1.12, volume: 0.12, type: "triangle", attack: 0.004 });
    hiss({ at, length: 0.05, from: 420, volume: 0.05, attack: 0.002 });
  },
  gain(at, _, n) {
    const count = Math.min(6, Math.max(2, Math.ceil(n / 2)));
    for (let k = 0; k < count; k++) {
      bell(1_319, at + k * 0.075, 0.1, 0.06);
      bell(1_976, at + k * 0.075 + 0.03, 0.26, 0.06);
    }
  },
  loss(at, _, n) {
    const count = Math.min(5, Math.max(2, Math.ceil(n / 2)));
    for (let k = 0; k < count; k++) tone({ at: at + k * 0.09, length: 0.16, from: 880 - k * 110, to: 620 - k * 90, volume: 0.09, type: "triangle", attack: 0.004 });
  },
  pearl(at) {
    [659, 831, 988, 1_319].forEach((from, i) => bell(from, at + i * 0.14, 0.9, 0.12));
    for (const from of [659, 831, 988]) brass(from, at + 0.62, 1.1, 0.045);
    hiss({ at: at + 0.55, length: 1.2, from: 5_200, to: 8_000, volume: 0.03, attack: 0.2, q: 3 });
  },
  invest(at) {
    for (let k = 0; k < 5; k++) bell(1_500 + 90 * k, at + 0.1 + k * 0.09, 0.1, 0.05);
  },
  build(at) {
    for (const k of [0, 1, 2]) thump(at + k * 0.11, 230 - 25 * k, 0.24);
    [392, 523, 659, 784].forEach((from, i) => brass(from, at + 0.32 + i * 0.09, 0.22, 0.07));
  },
  conquer(at) {
    thump(at, 140, 0.34);
    [523, 523, 698].forEach((from, i) => brass(from, at + 0.12 + i * 0.12, 0.15, 0.09));
    for (const from of [440, 698, 880]) brass(from, at + 0.5, 0.7, 0.06);
  },
  // n 0: Ebbe zieht ab, 1: Flut rollt heran
  tide(at, length, n) {
    hiss({ at, length, from: n ? 260 : 1_300, to: n ? 1_500 : 240, volume: 0.3, attack: n ? length * 0.65 : 0.25, q: 0.6 });
    hiss({ at: at + 0.25, length: length * 0.8, from: n ? 900 : 3_200, to: n ? 3_600 : 700, volume: 0.09, attack: n ? length * 0.5 : 0.2, q: 1.4 });
    if (n) hiss({ at: at + length * 0.7, length: 0.7, from: 2_600, to: 800, volume: 0.12, attack: 0.03, q: 0.7 });
  },
  rumble(at, length) {
    tone({ at, length, from: 46, to: 34, volume: 0.42, attack: 0.3 });
    tone({ at, length, from: 71, to: 52, volume: 0.16, type: "sawtooth", cutoff: 190, attack: 0.35 });
    hiss({ at, length, from: 130, to: 80, volume: 0.42, attack: 0.3, q: 0.6 });
    for (const [t, from] of [[0.5, 170], [0.85, 130], [1.1, 190], [1.5, 120], [1.85, 150]]) thump(at + t, from, 0.2);
  },
  glide(at, length) {
    hiss({ at, length, from: 500, to: 1_500, volume: 0.13, attack: length * 0.4, q: 1 });
    tone({ at, length: length * 0.8, from: 880, to: 440, volume: 0.05, attack: 0.1 });
  },
  shop(at) {
    bell(1_568, at, 0.7, 0.1);
    bell(1_319, at + 0.16, 0.9, 0.1);
  },
  buy(at) {
    hiss({ at, length: 0.06, from: 2_600, volume: 0.16, attack: 0.002, q: 2 });
    thump(at + 0.07, 260, 0.14);
    bell(2_093, at + 0.13, 0.7, 0.09);
  },
  item(at) {
    [784, 988, 1_175].forEach((from, i) => tone({ at: at + i * 0.05, length: 0.16, from, volume: 0.06, type: "triangle" }));
  },
  whirl(at, length) {
    const half = length / 2;
    for (let k = 0; k < 14; k++) tone({ at: at + 0.15 + k * 0.055, length: 0.09, from: 900 - k * 48, to: 700 - k * 40, volume: 0.07, type: "triangle" });
    hiss({ at, length: half, from: 1_800, to: 320, volume: 0.16, attack: 0.15, q: 1.6 });
    for (let k = 0; k < 14; k++) tone({ at: at + half + 0.1 + k * 0.05, length: 0.09, from: 300 + k * 55, to: 380 + k * 60, volume: 0.07, type: "triangle" });
    hiss({ at: at + half, length: half * 0.8, from: 340, to: 2_200, volume: 0.14, attack: 0.1, q: 1.6 });
  },
  swap(at) {
    tone({ at: at + 0.15, length: 0.7, from: 330, to: 1_050, volume: 0.11, attack: 0.03, type: "triangle" });
    tone({ at: at + 0.15, length: 0.7, from: 1_050, to: 330, volume: 0.09, attack: 0.03, type: "triangle" });
    hiss({ at: at + 0.15, length: 1.1, from: 600, to: 2_000, volume: 0.1, attack: 0.4 });
  },
  curse(at) {
    for (let k = 0; k < 8; k++) tone({ at: at + 0.15 + k * 0.1, length: 0.13, from: 190 - k * 9 + (k % 2) * 40, to: 300 - k * 14, volume: 0.13 });
    tone({ at: at + 0.15, length: 1.1, from: 233, to: 155, volume: 0.06, type: "sawtooth", cutoff: 700, attack: 0.1 });
  },
  shield(at) {
    [523, 784, 1_047, 1_568].forEach((from, i) => tone({ at: at + 0.1 + i * 0.06, length: 0.9 - i * 0.1, from, volume: 0.06, attack: 0.05 }));
    hiss({ at: at + 0.1, length: 0.7, from: 3_000, to: 6_500, volume: 0.05, attack: 0.2, q: 2 });
  },
  // Gong: Der Schild hält.
  block(at) {
    for (const [k, volume] of [[1, 0.22], [2.02, 0.12], [2.74, 0.09], [4.1, 0.05]]) tone({ at, length: 1.7 / k ** 0.4, from: 196 * k, volume, attack: 0.003 });
    hiss({ at, length: 0.12, from: 3_200, volume: 0.2, attack: 0.002, q: 1.5 });
  },
  // Schleichen, dann ein schneller Griff
  steal(at) {
    [330, 311, 294].forEach((from, i) => tone({ at: at + i * 0.1, length: 0.07, from, volume: 0.1, type: "triangle", attack: 0.004 }));
    hiss({ at: at + 0.32, length: 0.22, from: 700, to: 4_200, volume: 0.22, attack: 0.08, q: 1.3 });
  },
  raid(at) {
    hiss({ at, length: 0.35, from: 2_800, to: 600, volume: 0.09, attack: 0.02, q: 3 });
    for (const [t, from] of [[0.6, 110], [0.75, 150], [0.92, 90], [1.08, 130]]) thump(at + t, from, 0.28);
    hiss({ at: at + 0.6, length: 0.9, from: 480, to: 140, volume: 0.24, attack: 0.01, q: 0.6 });
  },
  event(at) {
    [659, 880, 740, 1_109].forEach((from, i) => bell(from, at + i * 0.08, 0.3, 0.08));
  },
  duel(at) {
    for (let k = 0; k < 10; k++) hiss({ at: at + k * 0.06, length: 0.07, from: 230 + (k % 2) * 40, volume: 0.05 + 0.012 * k, attack: 0.003, q: 1.2 });
    thump(at + 0.62, 130, 0.3);
    brass(294, at + 0.62, 0.45, 0.08);
    brass(440, at + 0.62, 0.45, 0.06);
  },
  ready(at) {
    thump(at, 210, 0.2);
    bell(988, at + 0.05, 0.2, 0.06);
  },
  clash(at) {
    [523, 659, 784].forEach((from, i) => brass(from, at + i * 0.08, 0.13, 0.08));
    for (const from of [523, 784, 1_047]) brass(from, at + 0.26, 0.6, 0.05);
  },
  draw(at) {
    tone({ at, length: 0.25, from: 440, volume: 0.1, type: "triangle" });
    tone({ at: at + 0.22, length: 0.4, from: 440, to: 415, volume: 0.1, type: "triangle" });
  },
  toss(at) {
    for (let k = 0; k < 12; k++) {
      hiss({ at: at + k * 0.1, length: 0.06, from: 900 + (k % 3) * 260, volume: 0.05 + 0.008 * k, attack: 0.002, q: 2 });
      tone({ at: at + k * 0.1, length: 0.07, from: 330 * 2 ** (k / 12), volume: 0.05, type: "triangle" });
    }
  },
  prize(at) {
    [523, 659, 784, 1_047].forEach((from, i) => brass(from, at + i * 0.08, 0.18, 0.07));
  },
  award(at) {
    for (let k = 0; k < 12; k++) hiss({ at: at + k * 0.06, length: 0.07, from: 240, volume: 0.03 + 0.01 * k, attack: 0.003, q: 1.2 });
    [659, 831, 988, 1_319].forEach((from, i) => bell(from, at + 0.8 + i * 0.1, 0.8, 0.1));
  },
  finale(at) {
    [523, 523, 659, 784].forEach((from, i) => brass(from, at + i * 0.13, 0.17, 0.08));
    for (const from of [440, 698, 880]) brass(from, at + 0.58, 0.4, 0.06);
    for (const from of [523, 659, 784, 1_047]) brass(from, at + 1, 1.5, 0.055);
    [1_319, 1_568, 2_093].forEach((from, i) => bell(from, at + 1.15 + i * 0.12, 0.8, 0.05));
  },
};

function play(run: () => void) {
  if (!window.AudioContext) return;
  const audio = (ctx ??= new AudioContext());
  if (audio.state === "closed") return;
  // Ohne Freigabe durch einen Klick wartet resume(). Dann verfällt der Klang, statt später nachzukommen.
  const asked = performance.now();
  void audio.resume().then(
    () => {
      if (ctx === audio && performance.now() - asked < 300) run();
    },
    () => undefined,
  );
}

// Der letzte Stand. Beim ersten Bild und nach dem Wiederverbinden fehlt er, dann wird nichts nachgespielt.
let before: PartyView | undefined;
let quietUntil = 0;

export function usePartySound(game: PartyView, online: boolean) {
  const tv = game.role === "tv";
  const lost = useRef(false);
  useEffect(() => {
    if (!tv) return;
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
    if (last.id !== game.id || (game.paused && !last.paused)) hush();
    if (performance.now() < quietUntil) return;
    const cues = partyCues(last, game);
    if (cues.length) play(() => cues.forEach(({ sound, at, length = 0, n = 0 }) => sounds[sound](at / 1_000, length / 1_000, n)));
  }, [game, online, tv]);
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
