import { useEffect, useRef } from "react";
import { rushMs, type EyesBeat, type EyesPhase, type EyesView } from "../../shared/eyes.ts";
import { output } from "../settings.ts";
import { countAt, counted } from "./reveal.ts";

// Augen auf!: Effekte per Web Audio, nur am Fernseher (Spec 4.5). Der Ausgang läuft über output(ctx), damit Lautstärke
// und Stummschaltung aus dem Einstellungsmenü wirken. Ausgelöst wird nur durch Übergänge der Host-Ansicht, nie beim
// ersten Stand oder kurz nach dem Wiederverbinden. Zu Ereignissen in der Szene gibt es bewusst keinen Klang: Er würde
// verraten, wohin man schauen soll.
const settleMs = 1000; // so lange bleibt es nach dem Wiederverbinden still
const tickMs = 500;

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let noise: AudioBuffer | undefined;

// Beim Verlassen des Spiels: alles schließen und vergessen. Damit verstummt auch, was noch geplant war.
function dispose() {
  const audio = ctx;
  ctx = master = noise = undefined;
  void audio?.close().catch(() => undefined);
}

type Shape = { at?: number; length: number; from: number; to?: number; volume: number; attack?: number };

function envelope(t: number, { length, volume, attack = 0.005 }: Shape) {
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(master!);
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

// Schwerer Stoff auf Schienen: auf steigt an, zu fällt ab und setzt dumpf auf.
function swoosh(open: boolean) {
  hiss({ length: 0.5, from: open ? 420 : 1900, to: open ? 2300 : 360, volume: 0.26, attack: 0.12, q: 0.8 });
  hiss({ at: 0.04, length: 0.4, from: open ? 3200 : 5200, to: open ? 5600 : 2600, volume: 0.05, attack: 0.1, q: 2 });
  if (!open) tone({ at: 0.34, length: 0.22, from: 120, to: 58, volume: 0.24 });
}

const plop = () => {
  tone({ length: 0.12, from: 310, to: 780, volume: 0.24 });
  tone({ at: 0.07, length: 0.08, from: 1250, volume: 0.05, type: "triangle" });
};

function tick(tock: boolean) {
  hiss({ length: 0.03, from: tock ? 1500 : 2300, volume: 0.16, attack: 0.002, q: 5 });
  tone({ length: 0.05, from: tock ? 620 : 880, volume: 0.07, type: "triangle", attack: 0.002 });
}

// Zählton: je Nummer eine Stufe höher auf der Tonleiter, wie auf einem Xylophon.
const scale = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16];
function ping(index: number) {
  const from = 523.3 * 2 ** (scale[Math.min(index, scale.length - 1)] / 12);
  tone({ length: 0.34, from, volume: 0.22, attack: 0.003 });
  tone({ length: 0.12, from: from * 3, volume: 0.05, attack: 0.002 });
  hiss({ length: 0.02, from: 2600, volume: 0.07, attack: 0.002, q: 3 });
}

function brass(from: number, at: number, length: number, volume: number) {
  tone({ at, length, from, volume, type: "sawtooth", cutoff: 2300, attack: 0.02 });
  tone({ at, length, from: from * 1.004, volume: volume * 0.6, type: "triangle", attack: 0.02 });
}

function fanfare() {
  [523.3, 659.3, 784].forEach((f, i) => brass(f, i * 0.1, 0.15, 0.085));
  for (const f of [523.3, 784, 1046.5]) brass(f, 0.32, 0.6, 0.065);
  [2093, 2637, 3136].forEach((from, i) => tone({ at: 0.4 + i * 0.07, length: 0.4, from, volume: 0.035 }));
}

// Niemand lag richtig.
function wahWah() {
  [311.1, 293.7, 277.2].forEach((f, i) => brass(f, i * 0.26, 0.24, 0.08));
  tone({ at: 0.78, length: 0.8, from: 261.6, to: 225, volume: 0.12, type: "sawtooth", cutoff: 1100, attack: 0.03 });
}

function finale() {
  [523.3, 523.3, 659.3, 784].forEach((f, i) => brass(f, i * 0.13, 0.17, 0.085));
  for (const f of [440, 698.5, 880]) brass(f, 0.58, 0.4, 0.065);
  for (const f of [493.9, 784, 987.8]) brass(f, 0.98, 0.4, 0.065);
  for (const f of [523.3, 659.3, 784, 1046.5]) brass(f, 1.4, 1.4, 0.06);
}

function play(run: () => void) {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(output(ctx));
  }
  const audio = ctx;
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

// Ist der Vorhang laut Ansicht offen?
const isOpen = (phase: EyesPhase, beat?: EyesBeat) => (phase === "watch" && beat !== "cut") || phase === "reveal";

type Seen = { phase: EyesPhase; open: boolean; locked: number; settled: boolean };

export function useEyesSound(game: EyesView, online: boolean) {
  const before = useRef<Seen>(undefined);
  const quiet = useRef(0);
  const connected = useRef(online);
  useEffect(() => {
    if (!online) {
      // Getrennt: danach neu vergleichen, nicht mit dem veralteten Stand.
      before.current = undefined;
      connected.current = false;
      return;
    }
    if (!connected.current) {
      connected.current = true;
      quiet.current = performance.now() + settleMs;
    }
    const last = before.current;
    const { phase, paused } = game;
    const now: Seen = {
      phase,
      open: isOpen(phase, game.stage?.beat) && !(paused && phase === "watch"),
      locked: game.seats.filter((s) => s.locked).length,
      settled: !!game.reveal?.settled,
    };
    before.current = now;
    if (!last || performance.now() < quiet.current) return;
    if (now.open !== last.open) play(() => swoosh(now.open));
    // Wer als Letzter tippt, beendet die Runde: Sein Plopp kommt schon mit der Auflösung.
    if (last.phase === "answer" && now.locked > last.locked) play(plop);
    if (now.settled && !last.settled) play(game.reveal!.answers.some((a) => a.points) ? fanfare : wahWah);
    if (phase === "finished" && last.phase !== "finished") play(finale);
  }, [game, online]);

  // Tick-Tack in den letzten Sekunden. Der Server meldet sich bei `rushMs` Rest von selbst.
  const { clock } = game;
  const hurry = online && game.phase === "answer" && !game.paused && !!clock && clock.left <= rushMs && clock.left > 0;
  useEffect(() => {
    if (!hurry) return;
    let count = 0;
    const next = () => {
      if (count * tickMs >= rushMs) return clearInterval(id);
      const tock = count++ % 2 === 1;
      play(() => tick(tock));
    };
    const id = setInterval(next, tickMs);
    next();
    return () => clearInterval(id);
  }, [hurry]);

  // Zählton zu jeder Nummer der Auflösung, im selben Takt wie das Bild. Nach einer Pause geht es an der Stelle weiter.
  const scene = game.phase === "reveal" ? game.reveal?.scene : undefined;
  const numbers = scene && online && !game.paused ? counted(scene.a, scene.target).length : 0;
  useEffect(() => {
    if (!scene || !numbers) return;
    const timers = Array.from({ length: numbers }, (_, i) => i).flatMap((i) => {
      const wait = countAt(i, numbers) - scene.elapsed;
      if (wait < 0) return [];
      return setTimeout(() => {
        if (performance.now() >= quiet.current) play(() => ping(i));
      }, wait);
    });
    return () => timers.forEach(clearTimeout);
  }, [numbers, game.step]);

  // Beim Verlassen des Spiels wird der Audio-Context geschlossen.
  useEffect(() => dispose, []);
}
