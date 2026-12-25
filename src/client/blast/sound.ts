import { useEffect } from "react";
import { isTight, type BlastView } from "../../shared/blast.ts";
import type { Clock } from "../eyes/clock.ts";
import { gestured, output } from "../settings.ts";
import { boomAt, heartbeats, sparkFrom } from "./motion.ts";

// Bowser's Big Blast: Klänge per Web Audio, nur am Fernseher (Spec 3.4). Ausgelöst durch Übergänge der Host-Ansicht, nie
// beim ersten Stand oder kurz nach dem Wiederverbinden. Das Zischen hängt nur an der Dauer der Spannungspause. Wie sie
// ausgeht, weiß auch der Ton erst mit der nächsten Ansicht.
const settleMs = 1000;

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let noise: AudioBuffer | undefined;
let closing: number | undefined;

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

function dispose() {
  const audio = ctx;
  ctx = master = noise = undefined;
  void audio?.close().catch(() => undefined);
}

type Shape = {
  at?: number; // Sekunden ab jetzt
  length: number;
  from: number;
  to?: number; // gleitet bis zum Ende auf diese Frequenz
  volume: number;
  attack?: number;
  into?: AudioNode;
};

function envelope(t: number, { length, volume, attack = 0.005, into = master! }: Shape) {
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(into);
  return gain;
}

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

function rustle(audio: AudioContext) {
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = audio.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  return src;
}

function hiss(shape: Shape & { type?: BiquadFilterType; q?: number }) {
  const audio = ctx!;
  const { at = 0, length, from, to, type = "bandpass", q = 1 } = shape;
  const t = audio.currentTime + at;
  const src = rustle(audio);
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
  src.connect(filter).connect(envelope(t, shape));
  src.start(t, Math.random());
  src.stop(t + length + 0.02);
}

// Läuft vom Hebeldruck bis zum Ende der Spannungspause und wird dabei höher. `t` ist die Stelle, an der es einsetzt, in ms.
// Kommt das Ergebnis später, hält der höchste Ton. Gibt eine Funktion zurück, die alles abbricht.
function fizzle(t: number, limit: number, tight: boolean) {
  const audio = ctx!;
  const now = audio.currentTime;
  const start = now + Math.max(0, sparkFrom - t) / 1000;
  const end = Math.max(start + 0.05, now + (limit - t) / 1000);
  const done = Math.min(1, Math.max(0, (t - sparkFrom) / (limit - sparkFrom)));
  const bus = audio.createGain();
  bus.connect(master!);
  const rise = (param: AudioParam, from: number, to: number) => {
    param.setValueAtTime(from * (to / from) ** done, start);
    param.exponentialRampToValueAtTime(to, end);
  };
  const swell = (volume: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume * (0.35 + 0.65 * done), start + 0.04);
    gain.gain.exponentialRampToValueAtTime(volume, Math.max(end, start + 0.05));
    gain.connect(bus);
    return gain;
  };
  // Rauschen, zerhackt wie Funken
  const spray = rustle(audio);
  const band = audio.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 1.6;
  rise(band.frequency, 1_400, 6_800);
  const chop = audio.createGain();
  chop.gain.value = 0.62;
  const flutter = audio.createOscillator();
  flutter.type = "square";
  rise(flutter.frequency, 17, 46);
  const depth = audio.createGain();
  depth.gain.value = 0.38;
  flutter.connect(depth).connect(chop.gain);
  spray.connect(band).connect(chop).connect(swell(0.34));
  // Leises Pfeifen darüber
  const whistle = audio.createOscillator();
  whistle.type = "triangle";
  rise(whistle.frequency, 300, 1_250);
  whistle.connect(swell(0.055));
  for (const src of [spray, flutter, whistle]) src.start(now);
  if (tight)
    for (const beat of heartbeats(limit)) {
      if (beat < t) continue;
      const at = (beat - t) / 1000;
      tone({ at, length: 0.16, from: 78, to: 44, volume: 0.6, attack: 0.008, into: bus });
      tone({ at: at + 0.15, length: 0.14, from: 66, to: 40, volume: 0.36, attack: 0.008, into: bus });
    }
  return () => {
    if (audio.state === "closed") return;
    bus.gain.setTargetAtTime(0, audio.currentTime, 0.015);
    for (const src of [spray, flutter, whistle]) src.stop(audio.currentTime + 0.12);
    setTimeout(() => bus.disconnect(), 200);
  };
}

function brass(from: number, at: number, length: number, volume: number) {
  tone({ at, length, from, volume, type: "sawtooth", cutoff: 2300, attack: 0.02 });
  tone({ at, length, from: from * 1.004, volume: volume * 0.6, type: "triangle", attack: 0.02 });
}

const sounds = {
  // Neue Zünder springen im Abstand der Animation heraus.
  deal(count: number) {
    hiss({ length: 0.3, from: 900, to: 2600, volume: 0.1, attack: 0.05 });
    for (let i = 0; i < count; i++) {
      tone({ at: 0.06 + i * 0.09, length: 0.09, from: 420 + i * 45, to: 700 + i * 60, volume: 0.13, type: "triangle" });
      hiss({ at: 0.06 + i * 0.09, length: 0.03, from: 2400, volume: 0.12, attack: 0.002, q: 3 });
    }
  },
  tick: (seconds: number) =>
    tone({ length: 0.07, from: seconds === 1 ? 1480 : 1110, volume: 0.13, type: "square", cutoff: 3000, attack: 0.002 }),
  clack() {
    const at = sparkFrom / 1000 - 0.03;
    tone({ at, length: 0.2, from: 210, to: 58, volume: 0.6, attack: 0.002 });
    hiss({ at, length: 0.07, from: 1900, to: 500, volume: 0.4, attack: 0.002, q: 0.8 });
    tone({ at: at + 0.02, length: 0.12, from: 1240, to: 900, volume: 0.07, type: "square", cutoff: 2600, attack: 0.002 });
  },
  phew() {
    hiss({ length: 0.55, from: 3200, to: 380, volume: 0.36, attack: 0.012, q: 0.7 });
    [1318.5, 1760].forEach((from, i) => tone({ at: 0.22 + i * 0.09, length: 0.4, from, volume: 0.13, type: "triangle" }));
  },
  boom() {
    const at = boomAt / 1000;
    tone({ at, length: 1.7, from: 140, to: 24, volume: 0.85, attack: 0.004 });
    tone({ at, length: 0.35, from: 330, to: 48, volume: 0.35, type: "sawtooth", cutoff: 900, attack: 0.002 });
    hiss({ at, length: 1.4, from: 3400, to: 110, volume: 0.7, type: "lowpass", attack: 0.003 });
    hiss({ at: at + 0.35, length: 1.9, from: 190, to: 60, volume: 0.4, type: "lowpass", attack: 0.25 });
    for (let i = 0; i < 10; i++)
      hiss({ at: at + 0.3 + Math.random() * 1.1, length: 0.05, from: 1200 + Math.random() * 2400, volume: 0.08, q: 4 });
  },
  round() {
    [392, 523.3, 659.3].forEach((from, i) => brass(from, i * 0.12, 0.2, 0.09));
    brass(784, 0.38, 0.6, 0.09);
  },
  fanfare() {
    [392, 392, 523.3, 659.3].forEach((from, i) => brass(from, i * 0.14, 0.18, 0.1));
    for (const from of [392, 523.3, 659.3, 784]) brass(from, 0.6, 1.5, 0.07);
  },
};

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

function cue(game: BlastView) {
  const { phase, plungers } = game;
  if (phase === "pick" && plungers.every((p) => !p.used)) play(() => sounds.deal(plungers.length));
  else if (phase === "suspense") play(sounds.clack);
  else if (phase === "safe") play(sounds.phew);
  else if (phase === "explode") play(sounds.boom);
  else if (phase === "roundEnd") play(sounds.round);
  else if (phase === "finished") play(sounds.fanfare);
}

// Der letzte Stand überlebt den Wechsel zur nächsten Partie, sonst bliebe der Start nach „Revanche“ stumm.
let before: BlastView | undefined;
let lost = false;
let quietUntil = 0;

export function useBlastSound(game: BlastView, clock: Clock, enabled: boolean, online: boolean) {
  const { phase, step } = game;
  const running = enabled && online && !game.paused;

  useEffect(() => {
    if (!enabled) return;
    if (!online) {
      // Getrennt: danach neu vergleichen, nicht mit dem veralteten Stand.
      before = undefined;
      lost = true;
      return;
    }
    if (lost) {
      lost = false;
      quietUntil = performance.now() + settleMs;
    }
    const last = before;
    before = game;
    if (!last || performance.now() < quietUntil) return;
    if (last.id !== game.id || last.step !== game.step) cue(game);
  }, [game, enabled, online]);

  // Zischen: bricht in der Pause ab und setzt danach an der passenden Tonhöhe wieder ein.
  useEffect(() => {
    if (!running || phase !== "suspense") return;
    let stop: (() => void) | undefined;
    let on = true; // play() läuft verzögert und darf nach dem Ende nichts mehr anstellen
    play(() => {
      if (on) stop = fizzle(clock.now(), game.limit ?? 0, isTight(game));
    });
    return () => {
      on = false;
      stop?.();
    };
  }, [running, phase, step]);

  // Die letzten drei Sekunden des Zugs ticken.
  useEffect(() => {
    if (!running || phase !== "pick") return;
    const secondsNow = () => Math.ceil(((game.limit ?? 0) - clock.now()) / 1000);
    let heard = secondsNow();
    const id = setInterval(() => {
      const seconds = secondsNow();
      if (seconds === heard) return;
      heard = seconds;
      if (seconds >= 1 && seconds <= 3) play(() => sounds.tick(seconds));
    }, 50);
    return () => clearInterval(id);
  }, [running, phase, step]);

  // Startet ein Handy mit Host-Rechten, klickt am Fernseher niemand. Beim Verlassen schließt der Context, die kurze Frist
  // überbrückt den Wechsel zur nächsten Partie.
  useEffect(() => {
    if (!enabled) return;
    clearTimeout(closing);
    if (gestured()) unlock();
    return () => {
      closing = window.setTimeout(() => {
        before = undefined;
        dispose();
      }, 200);
    };
  }, [enabled]);
}
