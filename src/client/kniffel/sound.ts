import { useEffect, useRef } from "react";
import type { KniffelView } from "../../shared/kniffel.ts";
import { output } from "../settings.ts";

// Klau-Kniffel: Klänge aus Web Audio, nur am Fernseher (Spec 5). Der Ausgang läuft über output(ctx), damit Lautstärke
// und Stummschaltung aus dem Einstellungsmenü wirken. Ausgelöst wird nur durch Änderungen der Host-Ansicht: nie
// beim ersten Rendern und nie für das, was während einer Trennung passiert ist.
export type Cue = "rattle" | "lock" | "unlock" | "pencil" | "steal" | "crack" | "dud" | "fanfare" | "bell" | "plop" | "bonus";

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
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.006);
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
  // 1,5 s wie der Wurf: Würfel klappern im Becher, dann fallen sie in den Teller und hüpfen aus.
  rattle() {
    for (let i = 0; i < 16; i++) {
      const at = 0.1 + i * 0.036 + (i % 3) * 0.008;
      burst(at, 0.035, 1800 + ((i * 577) % 1700), 0.07 + (i % 4) * 0.015);
    }
    for (const [at, volume] of [
      [0.7, 0.2],
      [0.84, 0.16],
      [0.97, 0.12],
      [1.08, 0.09],
      [1.18, 0.06],
      [1.26, 0.04],
    ] as const) {
      burst(at, 0.05, 2600, volume);
      note(at, 0.06, 210, volume * 0.5, "sine", 120);
    }
  },
  // Würfel rastet in der Mulde ein: kurzes Klacken
  lock() {
    burst(0, 0.04, 3600, 0.2);
    note(0, 0.07, 520, 0.09, "triangle", 330);
  },
  unlock() {
    burst(0, 0.03, 2200, 0.1);
    note(0, 0.06, 330, 0.06, "triangle", 460);
  },
  // Bleistift: kratzende Striche
  pencil() {
    burst(0, 0.09, 5200, 0.09, "highpass");
    burst(0.1, 0.1, 4600, 0.08, "highpass");
    note(0.22, 0.05, 240, 0.08, "triangle", 160);
  },
  // Wisch plus fallender Ton
  steal() {
    burst(0, 0.3, 1300, 0.18);
    note(0.02, 0.45, 880, 0.12, "sawtooth", 180, 1500);
    note(0.3, 0.5, 220, 0.12, "triangle", 110);
  },
  // Siegel bricht: zwei harte Schläge, dann der Klau-Ton
  crack() {
    burst(0, 0.06, 1400, 0.3, "lowpass");
    burst(0.07, 0.05, 3200, 0.25);
    note(0, 0.4, 170, 0.15, "square", 55, 700);
    note(0.25, 0.45, 880, 0.1, "sawtooth", 200, 1500);
  },
  // Niete: zwei tiefe Töne
  dud() {
    note(0, 0.3, 233, 0.15, "sawtooth", 175, 800);
    note(0.36, 0.55, 196, 0.15, "sawtooth", 98, 700);
  },
  // Kniffel-Fanfare: Dur-Dreiklang aufwärts, strahlender Schlussakkord
  fanfare() {
    [261.63, 329.63, 392, 523.25].forEach((f, i) => note(i * 0.13, 0.22, f, 0.12, "sawtooth", f, 2600));
    for (const f of [523.25, 659.25, 783.99]) note(0.55, 0.9, f, 0.1, "sawtooth", f, 2800);
    note(0.55, 0.9, 130.81, 0.14, "triangle");
    burst(0.55, 0.25, 7000, 0.06, "highpass");
  },
  // Schlussglocke: heller Schlag mit langem Nachklang
  bell() {
    note(0, 1.8, 880, 0.14, "sine");
    note(0, 1.2, 1760, 0.06, "sine");
    note(0, 0.8, 2640, 0.04, "sine");
    burst(0, 0.03, 4000, 0.1);
  },
  // Bonus: heller Doppelton
  bonus() {
    note(0.1, 0.18, 1046.5, 0.08, "sine");
    note(0.22, 0.4, 1568, 0.08, "sine");
  },
  // Dezenter Plopp für Reaktionen
  plop() {
    note(0, 0.09, 640, 0.1, "sine", 260);
  },
};

export function play(cue: Cue) {
  if (!window.AudioContext) return;
  if (!ctx) unlock();
  const audio = ctx;
  if (!audio || audio.state === "closed") return;
  if (audio.state === "running") return cues[cue]();
  // Gesperrter Ton (etwa nach dem Neuladen ohne Klick): Seine Uhr steht, vorgemerkte Klänge kämen später alle auf
  // einmal. Deshalb nur abspielen, wenn er sofort anläuft.
  const asked = performance.now();
  void audio
    .resume()
    .then(() => {
      if (ctx === audio && performance.now() - asked < 300) cues[cue]();
    })
    .catch(() => undefined);
}

type Snapshot = { id: string; step: number; phase: string; beat: number; entry: number; held: number; shout: number };

// Nach dem Wiederverbinden bleibt der Ton kurz stumm, bis die aktuelle Ansicht da ist.
const settleMs = 1500;

// Leitet die Klänge aus Übergängen der Host-Ansicht ab. Der erste Stand dient nur als Vergleichsbasis.
export function useKniffelSound(game: KniffelView, enabled: boolean, online: boolean) {
  const before = useRef<Snapshot>(undefined);
  const quiet = useRef(0);
  const connected = useRef(online);
  useEffect(() => {
    if (!enabled) return;
    if (!online) {
      // Getrennt: nichts abspielen und danach neu vergleichen, nicht mit dem veralteten Stand.
      before.current = undefined;
      connected.current = false;
      return;
    }
    if (!connected.current) {
      connected.current = true;
      quiet.current = performance.now() + settleMs;
    }
    const now: Snapshot = {
      id: game.id,
      step: game.step,
      phase: game.phase,
      beat: game.beat?.n ?? 0,
      entry: game.last?.n ?? 0,
      held: game.dice.filter((d) => d.held).length,
      shout: game.reactions?.at(-1)?.n ?? 0,
    };
    const prev = before.current;
    before.current = now;
    if (!prev || prev.id !== now.id || performance.now() < quiet.current) return;
    const last = game.last;
    if (now.phase === "rolling" && (prev.phase !== "rolling" || prev.beat !== now.beat)) play("rattle");
    else if (now.phase === "turn" && prev.phase === "turn" && prev.step === now.step && prev.held !== now.held)
      play(now.held > prev.held ? "lock" : "unlock");
    if (now.phase === "entry" && last && (prev.phase !== "entry" || prev.entry !== now.entry)) {
      if (last.kniffel) play("fanfare");
      else if (last.kind === "steal") play("steal");
      else if (last.kind === "crack") play("crack");
      else if (last.kind === "dud" || last.kind === "strike") play("dud");
      else play("pencil");
      if (last.bonus) play("bonus");
    }
    if (now.phase === "finished" && prev.phase !== "finished") play("bell");
    if (now.shout > prev.shout) play("plop");
  }, [game, enabled, online]);
  // Beim Verlassen des Spiels (und beim Stummschalten der Rolle) wird der Audio-Context geschlossen.
  useEffect(() => (enabled ? dispose : undefined), [enabled]);
}
