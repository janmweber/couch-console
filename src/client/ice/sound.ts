import { useEffect, useRef } from "react";
import { gust, tps, warnTicks, type IceEvent, type IcePhase, type IceTvView } from "../../shared/ice.ts";
import { output } from "../settings.ts";

// Eisschollen-Arena: Effekte per Web Audio, nur am Fernseher (Spec 3.7). Der Ausgang läuft über output(ctx), damit
// Lautstärke und Stummschaltung aus dem Einstellungsmenü wirken. Ausgelöst wird nur durch neue Ereignisse und Übergänge
// der Host-Ansicht, nie beim ersten Stand oder kurz nach dem Wiederverbinden. Läuft deshalb auch ohne 3D-Bild.
const settleMs = 1000, // so lange bleibt es nach dem Wiederverbinden still
  lag = 0.075, // die Anzeige läuft 1,5 Ticks hinterher, siehe motion.ts
  flight = 0.37; // so lange fliegt eine Figur, bis sie ins Wasser taucht, siehe Figures.ts
const knockMs = 100,
  maxKnocks = 4; // höchstens so viele Stöße je 100 ms

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let slow: GainNode | undefined; // lange Klänge (Knirschen, Wind), die mit der Runde enden müssen
let noise: AudioBuffer | undefined;
let knocks: number[] = [];

// Erst nach einem Klick des Gastgebers hörbar; ohne Geste bleibt der Context einfach stumm.
export function unlock() {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(output(ctx));
  }
  void ctx.resume().catch(() => undefined);
}

// Beim Verlassen des Spiels: alles schließen und vergessen.
export function dispose() {
  const audio = ctx;
  ctx = master = slow = noise = undefined;
  knocks = [];
  void audio?.close().catch(() => undefined);
}

// Blendet laufende lange Klänge aus. Der nächste bekommt einen frischen Kanal.
function hush() {
  if (ctx && slow) slow.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  slow = undefined;
}

function long(): AudioNode {
  if (!slow) {
    slow = ctx!.createGain();
    slow.connect(master!);
  }
  return slow;
}

type Shape = { at?: number; length: number; from: number; to?: number; volume: number; attack?: number; out?: AudioNode };

function envelope(t: number, { length, volume, attack = 0.005, out }: Shape) {
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(out ?? master!);
  return gain;
}

// Gefiltertes Rauschen; `to` verschiebt das Filter bis zum Ende.
function hiss(shape: Shape & { type?: BiquadFilterType; q?: number }) {
  const audio = ctx!;
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const { at = 0, length, from, to, type = "bandpass", q = 1 } = shape;
  const t = audio.currentTime + at;
  const src = audio.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = type;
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
  const { at = 0, length, from, to, type = "sine", cutoff = 4000 } = shape;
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

function brass(freq: number, at: number, length: number, volume: number) {
  tone({ at, length, from: freq, volume, type: "sawtooth", cutoff: 2300, attack: 0.02 });
  tone({ at, length, from: freq * 1.004, volume: volume * 0.6, type: "triangle", attack: 0.02 });
}

const beep = () => tone({ length: 0.13, from: 659.3, volume: 0.17, type: "triangle" });
const start = () => {
  tone({ length: 0.45, from: 1318.5, volume: 0.19, type: "triangle" });
  tone({ length: 0.4, from: 659.3, volume: 0.09, type: "square", cutoff: 1800 });
};

// Stoß: Je kräftiger, desto lauter und tiefer. Pfeiler klingen zusätzlich gefedert nach.
function knock(power: number, post: boolean) {
  const now = performance.now();
  knocks = knocks.filter((t) => now - t < knockMs);
  if (knocks.length >= maxKnocks) return;
  knocks.push(now);
  const k = Math.min(1, power / 13);
  const at = lag;
  hiss({ at, length: 0.035 + 0.04 * k, from: 3400 - 1900 * k, volume: 0.09 + 0.3 * k, attack: 0.002, q: 1.6 });
  tone({ at, length: 0.09 + 0.05 * k, from: 900 - 480 * k, to: 420 - 260 * k, volume: 0.08 + 0.24 * k, type: "triangle", attack: 0.002 });
  if (k > 0.45) tone({ at, length: 0.2, from: 150, to: 48, volume: 0.32 * k, attack: 0.003 });
  if (post) tone({ at: at + 0.02, length: 0.3, from: 260, to: 620, volume: 0.13, type: "triangle" });
}

const cues: { [K in IceEvent["kind"]]?: (e: Extract<IceEvent, { kind: K }>) => void } = {
  dash() {
    hiss({ at: lag, length: 0.3, from: 3600, to: 500, volume: 0.17, attack: 0.02, q: 0.8 });
  },
  hit(e) {
    knock(e.power, false);
  },
  bump(e) {
    knock(e.power, true);
  },
  // Knirschen über die ganze Warnphase, zum Bruch hin immer dichter
  crack() {
    const out = long();
    const end = warnTicks / tps;
    for (let at = 0; at < end; at += 0.03 + 0.16 * (1 - at / end) * (0.5 + Math.random())) {
      const k = at / end;
      hiss({ at: at + lag, length: 0.03 + Math.random() * 0.05, from: 900 + Math.random() * 2200, volume: 0.05 + 0.11 * k, attack: 0.003, q: 3, out });
    }
    for (const at of [0.1, 1, 1.8])
      tone({ at: at + lag, length: 0.5, from: 95 + Math.random() * 30, to: 62, volume: 0.09, type: "sawtooth", cutoff: 420, attack: 0.08, out });
  },
  break() {
    tone({ at: lag, length: 0.9, from: 120, to: 30, volume: 0.45 });
    hiss({ at: lag, length: 0.7, from: 900, to: 180, volume: 0.42, type: "lowpass" });
    for (let i = 0; i < 10; i++)
      hiss({ at: lag + Math.random() * 0.45, length: 0.04 + Math.random() * 0.06, from: 2200 + Math.random() * 3200, volume: 0.05 + Math.random() * 0.08, attack: 0.002, q: 4 });
  },
  splash() {
    const at = lag + flight;
    hiss({ at, length: 0.6, from: 1800, to: 260, volume: 0.34, type: "lowpass", attack: 0.01 });
    hiss({ at: at + 0.03, length: 0.35, from: 4200, to: 1800, volume: 0.08, attack: 0.03 });
    for (let i = 0; i < 7; i++) {
      const from = 260 + Math.random() * 380;
      tone({ at: at + 0.25 + i * 0.075 + Math.random() * 0.04, length: 0.07, from, to: from * 1.9, volume: 0.07 });
    }
  },
  // Schwillt mit der Ankündigung an und heult, solange die Böe schiebt
  gust() {
    const out = long();
    const warn = gust.warn / tps,
      blow = gust.blow / tps;
    hiss({ at: lag, length: warn + blow, from: 380, to: 620, volume: 0.24, attack: warn + 0.2, q: 2.5, out });
    hiss({ at: lag + warn * 0.8, length: blow, from: 1150, to: 700, volume: 0.09, attack: 0.5, q: 9, out });
  },
  kristall() {
    [1568, 2093, 2637, 3136].forEach((from, i) => tone({ at: lag + i * 0.065, length: 0.45, from, volume: 0.075 }));
    tone({ at: lag, length: 0.5, from: 130, to: 70, volume: 0.16 });
  },
};

function shortFanfare() {
  const at = 0.45; // nach dem letzten Platscher
  [392, 493.9, 587.3].forEach((f, i) => brass(f, at + i * 0.11, 0.16, 0.085));
  for (const f of [392, 587.3, 784]) brass(f, at + 0.36, 0.65, 0.07);
}

function longFanfare() {
  [392, 392, 493.9, 587.3].forEach((f, i) => brass(f, i * 0.13, 0.17, 0.09));
  for (const f of [329.6, 523.3, 659.3]) brass(f, 0.58, 0.4, 0.07);
  for (const f of [370, 587.3, 740]) brass(f, 0.98, 0.4, 0.07);
  for (const f of [392, 493.9, 587.3, 784]) brass(f, 1.4, 1.5, 0.065);
  [1568, 1976, 2349, 3136].forEach((from, i) => tone({ at: 1.5 + i * 0.09, length: 0.6, from, volume: 0.04 }));
}

function play(run: () => void) {
  if (!window.AudioContext) return;
  if (!ctx) unlock();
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

const newest = (events: IceEvent[]) => Math.max(0, ...events.map((e) => e.id));

export function useIceSound(game: IceTvView, online: boolean) {
  const before = useRef<{ seen: number; phase: IcePhase; count?: number }>(undefined);
  const quiet = useRef(0);
  const connected = useRef(online);
  useEffect(() => {
    if (!online) {
      // Getrennt: danach neu vergleichen, nicht mit dem veralteten Stand.
      before.current = undefined;
      connected.current = false;
      hush();
      return;
    }
    if (!connected.current) {
      connected.current = true;
      quiet.current = performance.now() + settleMs;
    }
    const last = before.current;
    const { phase, count, events } = game;
    before.current = { seen: Math.max(last?.seen ?? 0, newest(events)), phase, count };
    if (last?.phase === "play" && phase !== "play") hush();
    if (!last) return;
    // Der Countdown läuft gerade jetzt, auch als Vorlauf nach einer Pause. Alles andere bleibt nach der Rückkehr kurz still.
    if (count !== undefined && count !== last.count) play(beep);
    if (phase === "play" && count === undefined && (last.phase === "roundIntro" || last.count !== undefined)) play(start);
    if (performance.now() < quiet.current) return;
    for (const e of events) {
      if (e.id <= last.seen) continue;
      const cue = cues[e.kind] as ((e: IceEvent) => void) | undefined;
      if (cue) play(() => cue(e));
    }
    if (phase === last.phase) return;
    if (phase === "roundEnd" && game.gains?.some((g) => g.survived)) play(shortFanfare);
    if (phase === "finished") play(longFanfare);
  }, [game, online]);
  // Beim Verlassen des Spiels wird der Audio-Context geschlossen.
  useEffect(() => dispose, []);
}
