import { useEffect, useRef } from "react";
import { countdownMs, type Heat, type PotatoView } from "../../shared/potato.ts";
import { output } from "../settings.ts";

// Heiße Kartoffel: Effekte per Web Audio, nur am Fernseher (Spec 4.5). Ausgelöst wird nur durch Übergänge der
// Host-Ansicht, nie beim ersten Stand oder kurz nach dem Wiederverbinden. Ticken und Brutzeln hängen allein an der
// Hitzestufe: Innerhalb einer Stufe bleibt alles gleich, sonst klänge es wie ein Countdown bis zur Explosion.
const settleMs = 1000;
const beats: Record<Heat, number> = { 0: 1.5, 1: 2.5, 2: 4, 3: 7 }; // Schläge je Sekunde
const sizzles: Record<Heat, number> = { 0: 0, 1: 0.018, 2: 0.04, 3: 0.075 };

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let noise: AudioBuffer | undefined;
let fry: { gain: GainNode; stop: () => void } | undefined;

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
  ctx = master = noise = fry = undefined;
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

// Dauerndes Brutzeln; 0 blendet es aus und gibt die Quelle frei.
function sizzle(level: number) {
  if (!level) {
    fry?.stop();
    fry = undefined;
    return;
  }
  const audio = ctx!;
  if (!fry) {
    const gain = audio.createGain();
    gain.gain.value = 0;
    const filter = audio.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 4200;
    const src = rustle(audio);
    src.connect(filter).connect(gain).connect(master!);
    src.start();
    fry = {
      gain,
      stop() {
        gain.gain.setTargetAtTime(0, audio.currentTime, 0.04);
        src.stop(audio.currentTime + 0.3);
      },
    };
  }
  fry.gain.gain.setTargetAtTime(level, audio.currentTime, 0.15);
}

function brass(freq: number, at: number, length: number, volume: number) {
  tone({ at, length, from: freq, volume, type: "sawtooth", cutoff: 2300, attack: 0.02 });
  tone({ at, length, from: freq * 1.004, volume: volume * 0.6, type: "triangle", attack: 0.02 });
}

let tock = false;
const sounds = {
  beep: () => tone({ length: 0.13, from: 587.3, volume: 0.17, type: "triangle" }),
  go: () => tone({ length: 0.4, from: 1174.7, volume: 0.17, type: "triangle" }),
  tick(heat: Heat) {
    tock = !tock;
    tone({ length: 0.045, from: (tock ? 1250 : 980) + heat * 130, volume: 0.05 + 0.028 * heat, type: "square", cutoff: 3200, attack: 0.002 });
  },
  toss() {
    hiss({ length: 0.38, from: 700, to: 3400, volume: 0.24, attack: 0.05, q: 1.4 });
    tone({ length: 0.34, from: 320, to: 980, volume: 0.07, attack: 0.03 });
  },
  land() {
    tone({ length: 0.16, from: 520, to: 170, volume: 0.3, attack: 0.004 });
    hiss({ length: 0.06, from: 900, volume: 0.12, attack: 0.002 });
  },
  hit: () => tone({ length: 0.09, from: 988, to: 1319, volume: 0.12, type: "triangle" }),
  miss: () => tone({ length: 0.22, from: 190, to: 110, volume: 0.17, type: "sawtooth", cutoff: 700 }),
  hotter: () => hiss({ length: 0.7, from: 5200, to: 2600, volume: 0.16, attack: 0.03, q: 0.7 }),
  boom() {
    tone({ length: 1.3, from: 130, to: 26, volume: 0.75, attack: 0.004 });
    hiss({ length: 1.1, from: 2600, to: 140, volume: 0.6, type: "lowpass", attack: 0.003 });
    for (let i = 0; i < 9; i++) hiss({ at: 0.15 + Math.random() * 0.8, length: 0.05, from: 1200 + Math.random() * 2400, volume: 0.08, q: 4 });
  },
  fanfare() {
    const at = 1.5; // erst muss der Knall verklingen
    [392, 392, 493.9, 587.3].forEach((f, i) => brass(f, at + i * 0.13, 0.17, 0.09));
    for (const f of [392, 493.9, 587.3, 784]) brass(f, at + 0.56, 1.3, 0.065);
  },
  phew() {
    [523.3, 659.3, 784].forEach((from, i) => tone({ at: 1.5 + i * 0.12, length: 0.9 - i * 0.12, from, volume: 0.11, type: "triangle", attack: 0.02 }));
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

const countOf = (game: PotatoView) =>
  game.phase === "countdown" ? Math.ceil((countdownMs - game.elapsed) / 1000) : undefined;

export function usePotatoSound(game: PotatoView, enabled: boolean, online: boolean) {
  const before = useRef<PotatoView>(undefined);
  const quiet = useRef(0);
  const lost = useRef(false);
  const { phase, heat } = game;
  const burning = enabled && online && !game.paused && (phase === "solve" || phase === "aim" || phase === "flight");

  useEffect(() => {
    if (!enabled) return;
    if (!online) {
      // Getrennt: danach neu vergleichen, nicht mit dem veralteten Stand.
      before.current = undefined;
      lost.current = true;
      return;
    }
    if (lost.current) {
      lost.current = false;
      quiet.current = performance.now() + settleMs;
    }
    const last = before.current;
    before.current = game;
    if (!last || performance.now() < quiet.current) return;
    const count = countOf(game);
    if (count && count !== countOf(last)) play(sounds.beep);
    if (game.heat > last.heat) play(sounds.hotter);
    const [now, old] = [game.doing, last.doing];
    if (now && old && game.step === last.step) {
      if (now.misses > old.misses) play(sounds.miss);
      else if (now.done > old.done) play(sounds.hit);
    }
    if (game.step === last.step) return;
    if (phase === "solve") play(last.phase === "countdown" ? sounds.go : sounds.land);
    else if (phase === "aim") play(sounds.hit);
    else if (phase === "flight") play(sounds.toss);
    else if (phase === "boom" || phase === "finished") play(sounds.boom);
    if (phase === "finished") play(game.mode === "ko" || game.seats.length === 2 ? sounds.fanfare : sounds.phew);
  }, [game, enabled, online]);

  useEffect(() => {
    if (!burning) return;
    let on = true; // play() läuft verzögert und darf nach dem Ende nichts mehr anstellen
    play(() => on && sizzle(sizzles[heat]));
    const timer = setInterval(() => play(() => on && sounds.tick(heat)), 1000 / beats[heat]);
    return () => {
      on = false;
      clearInterval(timer);
    };
  }, [burning, heat]);
  // Eigener Effekt, damit das Brutzeln beim Stufenwechsel nicht abreißt.
  useEffect(() => {
    if (burning) return () => sizzle(0);
  }, [burning]);

  // Beim Verlassen des Spiels wird der Audio-Context geschlossen.
  useEffect(() => (enabled ? dispose : undefined), [enabled]);
}
