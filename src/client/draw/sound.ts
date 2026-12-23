import { useEffect, useRef } from "react";
import { replayMs, type DrawView } from "../../shared/draw.ts";
import { output } from "../settings.ts";
import { calm } from "./util.ts";

// Kritzel-Bluff: Effekte per Web Audio, nur am Fernseher (Spec 4.2). Der Ausgang läuft über output(ctx), damit
// Lautstärke und Stummschaltung aus dem Einstellungsmenü wirken. Ausgelöst wird nur durch Änderungen der
// Host-Ansicht, nie beim ersten Rendern oder nach dem Wiederverbinden.
export type Cue = "scratch" | "trap" | "truth" | "laugh";

const settleMs = 1000; // so lange bleibt es nach dem Wiederverbinden still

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

// Kurzes Rauschen mit Hüllkurve; `attack` weich für Kratzer, hart für Schläge.
function burst(
  at: number,
  length: number,
  freq: number,
  volume: number,
  type: BiquadFilterType = "bandpass",
  attack = 0.006,
) {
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
  filter.Q.value = 1.1;
  const gain = audio.createGain();
  const t = audio.currentTime + at;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(gain).connect(master!);
  src.start(t, Math.random() * 0.5);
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
  // Stift auf Papier: unregelmäßige leise Striche, so lange sich das Bild nachzeichnet
  scratch() {
    const end = replayMs / 1000;
    for (let at = 0; at < end - 0.1; ) {
      const length = 0.08 + Math.random() * 0.14;
      burst(at, length, 2600 + Math.random() * 1900, 0.035 + Math.random() * 0.025, "bandpass", length * 0.4);
      at += length * (0.75 + Math.random() * 0.5);
    }
  },
  // „Erwischt!“: kurzer Trommelwirbel, dann ein helles Pling zum Stempel
  trap() {
    for (let i = 0; i < 9; i++) burst(i * 0.038, 0.05, 420, 0.05 + i * 0.012, "lowpass");
    burst(0.38, 0.09, 1100, 0.16);
    note(0.38, 0.5, 1318.5, 0.11, "triangle");
    note(0.38, 0.36, 1975.5, 0.05, "sine");
  },
  // Das Original: warmer, leicht gebrochener Dur-Akkord
  truth() {
    [196, 261.63, 329.63, 392, 523.25].forEach((freq, i) =>
      note(i * 0.045, 1.5 - i * 0.06, freq, 0.085, i < 2 ? "triangle" : "sawtooth", freq, 1500),
    );
    note(0.24, 1.1, 1046.5, 0.035, "sine");
  },
  // Plopp mit kurzem, absteigendem Kichern
  laugh() {
    note(0, 0.09, 300, 0.14, "sine", 720);
    [620, 700, 590, 660, 540].forEach((freq, i) =>
      note(0.13 + i * 0.085, 0.07, freq, 0.06, "triangle", freq * 0.78, 1900),
    );
  },
};

export function play(cue: Cue) {
  if (!window.AudioContext) return;
  if (!ctx) unlock();
  const audio = ctx;
  if (!audio || audio.state === "closed") return;
  // Ohne Freigabe durch einen Klick wartet resume(). Dann verfällt der Klang, statt später nachzukommen.
  const asked = performance.now();
  void audio.resume().then(
    () => {
      if (ctx === audio && performance.now() - asked < 300) cues[cue]();
    },
    () => undefined,
  );
}

// Leitet die Klänge aus Übergängen der Host-Ansicht ab. Der erste Stand dient nur als Vergleichsbasis.
export function useDrawSound(game: DrawView, enabled: boolean, online: boolean) {
  const before = useRef<{ id: string; step: number }>(undefined);
  const quiet = useRef(0);
  const connected = useRef(online);
  useEffect(() => {
    if (!enabled) return;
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
    before.current = { id: game.id, step: game.step };
    // `step` steigt genau mit jeder Phase und jedem Takt, nicht bei Abgaben.
    if (last?.id !== game.id || last.step === game.step || performance.now() < quiet.current) return;
    if (game.phase === "bluff" && !calm()) play("scratch");
    const beat = game.reveal?.beat;
    if (beat === "trap" || beat === "truth") play(beat);
    else if (beat === "laughs") play("laugh");
  }, [game, enabled, online]);
  // Beim Verlassen des Spiels wird der Audio-Context geschlossen.
  useEffect(() => (enabled ? dispose : undefined), [enabled]);
}
