import { useEffect, useRef } from "react";
import { revealLead, revealStep, rushMs, type ScaleView } from "../../shared/scale.ts";
import { gestured, output } from "../settings.ts";

// Augenmaß: kurze Effekte per Web Audio, nur am Fernseher (Spec 4.5). Der Ausgang läuft über output(ctx), damit
// Lautstärke und Stummschaltung aus dem Einstellungsmenü wirken. Ausgelöst wird nur durch die Host-Ansicht.
type Cue = "tick" | "plop" | "tape" | "snap" | "bullseye" | "fanfare";

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let noise: AudioBuffer | undefined;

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
  ctx = master = noise = undefined;
  void audio?.close().catch(() => undefined);
}

// Ton mit Hüllkurve; `to` gleitet die Frequenz bis zum Ende.
function note(at: number, length: number, from: number, volume: number, type: OscillatorType, to = from) {
  const audio = ctx!;
  const osc = audio.createOscillator();
  osc.type = type;
  const t = audio.currentTime + at;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function burst(at: number, length: number, freq: number, volume: number) {
  const audio = ctx!;
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = audio.createBufferSource();
  src.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  const gain = audio.createGain();
  const t = audio.currentTime + at;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(gain).connect(master!);
  src.start(t);
  src.stop(t + length + 0.02);
}

// `pitch` 0…1 wirkt nur auf das Maßband: je knapper der Tipp, desto höher.
const cues: Record<Cue, (pitch: number) => void> = {
  tick() {
    note(0, 0.07, 1050, 0.09, "square", 900);
  },
  plop() {
    note(0, 0.1, 620, 0.12, "sine", 250);
  },
  // Maßband-Surren: schnelle Rasten, steigender Ton
  tape(pitch) {
    const base = 260 + 420 * pitch;
    note(0, 0.32, base, 0.05, "sawtooth", base * 1.8);
    for (let i = 0; i < 7; i++) burst(i * 0.043, 0.025, 2600 + 1800 * pitch, 0.09);
  },
  // Einrasten: trockener Klick auf tiefem Schlag
  snap() {
    burst(0, 0.05, 3800, 0.3);
    note(0, 0.28, 180, 0.3, "sine", 70);
    note(0.02, 0.18, 523.25, 0.1, "triangle");
  },
  bullseye() {
    cues.snap(0);
    [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => note(0.09 + i * 0.08, 0.34, f, 0.12, "triangle"));
  },
  fanfare() {
    [392, 523.25, 659.25].forEach((f, i) => note(i * 0.13, 0.18, f, 0.13, "square"));
    [523.25, 659.25, 783.99].forEach((f) => note(0.42, 0.8, f, 0.09, "square"));
    note(0.42, 0.8, 130.81, 0.16, "triangle");
  },
};

function play(cue: Cue, pitch = 0) {
  if (!ctx || ctx.state === "closed") return;
  void ctx.resume().catch(() => undefined);
  cues[cue](pitch);
}

type Timed = { key: string; at: number; cue: Cue; pitch?: number }; // `at`: ms seit Beginn der Phase
const staleMs = 400; // Ältere Klänge werden nach Neuladen oder Funkloch nicht nachgeholt.

// Geplante Klänge der laufenden Phase und wie weit sie schon ist.
function schedule(game: ScaleView): { elapsed: number; list: Timed[] } | undefined {
  const { clock, beat, reveal, step } = game;
  if (game.phase === "guess" && clock)
    return {
      elapsed: clock.total - clock.left,
      list: Array.from({ length: rushMs / 1000 }, (_, i): Timed => {
        return { key: `${step}:tick${i}`, at: clock.total - (i + 1) * 1000, cue: "tick" };
      }),
    };
  if (game.phase !== "reveal" || !beat || !reveal) return;
  const { tips } = reveal;
  const list = tips.map((_, i): Timed => {
    const pitch = tips.length > 1 ? i / (tips.length - 1) : 1;
    return { key: `${step}:tape${i}`, at: revealLead + i * revealStep(tips.length), cue: "tape", pitch };
  });
  list.push({ key: `${step}:snap`, at: beat.snapAt, cue: tips.some((t) => t.bullseye) ? "bullseye" : "snap" });
  return { elapsed: beat.elapsed, list };
}

export function useScaleSound(game: ScaleView, host: boolean, online: boolean) {
  const last = useRef<{ round: number; phase: string; locked: number }>(undefined);
  const played = useRef(new Set<string>());

  // Übergänge: Der erste Stand dient nur als Vergleichsbasis.
  useEffect(() => {
    if (!host) return;
    const locked = game.seats.filter((s) => s.locked).length;
    const before = last.current;
    last.current = { round: game.round, phase: game.phase, locked };
    if (!before) return;
    if (before.round === game.round && locked > before.locked) play("plop");
    if (game.phase === "finished" && before.phase !== "finished") play("fanfare");
  }, [game, host]);

  // Jede Ansicht plant die noch offenen Klänge neu. Die Pause hält sie an.
  useEffect(() => {
    if (!host || !online || game.paused) return;
    const plan = schedule(game);
    if (!plan) return;
    const timers = plan.list
      .filter(({ key, at }) => !played.current.has(key) && at - plan.elapsed > -staleMs)
      .map(({ key, at, cue, pitch }) =>
        setTimeout(
          () => {
            played.current.add(key);
            play(cue, pitch);
          },
          Math.max(0, at - plan.elapsed),
        ),
      );
    return () => timers.forEach(clearTimeout);
  }, [game, host, online]);

  useEffect(() => {
    if (!host) return;
    if (gestured()) unlock();
    return dispose;
  }, [host]);
}
