import { useEffect, useRef } from "react";
import type { CahView } from "../../shared/cah.ts";
import { output } from "../settings.ts";

// „Kein Anstand“: knappe, trockene Effekte per Web Audio, nur am Fernseher (Spec 4.3). Der Ausgang läuft über
// output(ctx), damit Lautstärke und Stummschaltung aus dem Einstellungsmenü wirken. Ausgelöst wird nur durch
// Änderungen der Host-Ansicht, nie beim ersten Rendern oder Wiederverbinden.
export type Cue = "flip" | "winner" | "rando" | "plop";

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

function burst(at: number, length: number, freq: number, volume: number, type: BiquadFilterType = "bandpass") {
  const audio = ctx!;
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = audio.createBufferSource();
  src.buffer = noise;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = 0.9;
  const gain = audio.createGain();
  const t = audio.currentTime + at;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(gain).connect(master!);
  src.start(t);
  src.stop(t + length + 0.02);
}

// Ton mit Hüllkurve; `to` gleitet die Frequenz bis zum Ende.
function note(
  at: number,
  length: number,
  from: number,
  volume: number,
  type: OscillatorType,
  to = from,
  cutoff = 2400,
) {
  const audio = ctx!;
  const osc = audio.createOscillator();
  osc.type = type;
  const t = audio.currentTime + at;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(filter).connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

const cues: Record<Cue, () => void> = {
  // Karte klatscht auf den Tisch: kurzes Papierrauschen plus dumpfer Schlag
  flip() {
    burst(0, 0.11, 3200, 0.22);
    burst(0.05, 0.05, 900, 0.12, "lowpass");
  },
  // Late-Night-Stinger: Moll-Dreiklang aufwärts, trockener Schlussakkord
  winner() {
    note(0, 0.16, 220, 0.13, "sawtooth", 220, 1500);
    note(0.12, 0.16, 261.63, 0.13, "sawtooth", 261.63, 1500);
    note(0.24, 0.5, 329.63, 0.14, "sawtooth", 329.63, 1700);
    note(0.24, 0.5, 164.81, 0.12, "triangle");
    burst(0.24, 0.09, 6000, 0.05, "highpass");
  },
  // Womp-womp: zwei absackende Töne
  rando() {
    note(0, 0.34, 233, 0.16, "sawtooth", 175, 800);
    note(0.4, 0.62, 196, 0.16, "sawtooth", 98, 700);
  },
  // Dezenter Plopp
  plop() {
    note(0, 0.09, 640, 0.1, "sine", 260);
  },
};

export function play(cue: Cue) {
  if (!window.AudioContext) return;
  if (!ctx) unlock();
  if (!ctx || ctx.state === "closed") return;
  void ctx.resume().catch(() => undefined);
  cues[cue]();
}

// Leitet die Klänge aus Übergängen der Host-Ansicht ab. Der erste Stand dient nur als Vergleichsbasis.
export function useCahSound(game: CahView, enabled: boolean) {
  const last = useRef<{ id: string; round: number; phase: string; opened: number; reaction: number }>(undefined);
  useEffect(() => {
    if (!enabled) return;
    const opened = game.submissions.filter((s) => s.texts).length;
    const reaction = game.reactions?.at(-1)?.n ?? 0;
    const before = last.current;
    last.current = { id: game.id, round: game.round, phase: game.phase, opened, reaction };
    if (!before || before.id !== game.id) return;
    if (game.phase === "reveal" && before.round === game.round && opened > before.opened) play("flip");
    if (game.phase === "result" && before.phase !== "result") {
      const won = game.submissions.filter((s) => s.id && game.winners?.includes(s.id));
      if (won.some((s) => s.author === "rando")) play("rando");
      else if (won.length) play("winner");
    }
    if (reaction > before.reaction) play("plop");
  }, [game, enabled]);
  useEffect(() => (enabled ? dispose : undefined), [enabled]);
}
