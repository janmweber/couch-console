import { useEffect } from "react";
import { output } from "../settings.ts";

// Klangwerk für Quizduell, Schätzspiel und Reaktionsduell, nur am Fernseher. Der Ausgang läuft über output(ctx), damit
// Lautstärke und Stummschaltung aus dem Einstellungsmenü wirken. Welcher Klang wann kommt, entscheiden die reinen
// Funktionen in quiz/cues.ts und duel/cues.ts.
const settleMs = 1000; // so lange bleibt es nach dem Wiederverbinden still

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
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
  ctx = master = undefined;
  void audio?.close().catch(() => undefined);
}

type Shape = {
  at?: number;
  length: number;
  from: number;
  to?: number; // gleitet bis zum Ende auf diese Frequenz
  volume: number;
  type?: OscillatorType;
  attack?: number;
  cutoff?: number;
};

export function tone({ at = 0, length, from, to, volume, type = "triangle", attack = 0.008, cutoff = 6000 }: Shape) {
  const audio = ctx!;
  const t = audio.currentTime + at;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(filter).connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

// Bläserton für Fanfaren
export function brass(from: number, at: number, length: number, volume: number) {
  tone({ at, length, from, volume, type: "sawtooth", cutoff: 2300, attack: 0.02 });
  tone({ at, length, from: from * 1.004, volume: volume * 0.6, attack: 0.02 });
}

// Zwei müde Töne abwärts: Niemand hat gepunktet.
export function sigh(at = 0) {
  tone({ at, length: 0.28, from: 311.13, to: 293.66, volume: 0.13 });
  tone({ at: at + 0.26, length: 0.55, from: 261.63, to: 207.65, volume: 0.13 });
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

// Der letzte Stand überlebt den Wechsel zur nächsten Partie, sonst bliebe der Start nach „Revanche“ stumm.
let before: { cuesOf: unknown; game: unknown } | undefined;
let lost = false;
let quietUntil = 0;

export function useShowSound<Game, Cue extends string>(
  game: Game,
  enabled: boolean,
  online: boolean,
  cuesOf: (last: Game, now: Game) => Cue[],
  sounds: Record<Cue, () => void>,
) {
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
    const last = before?.cuesOf === cuesOf ? (before.game as Game) : undefined;
    before = { cuesOf, game };
    if (!last || performance.now() < quietUntil) return;
    for (const cue of cuesOf(last, game)) play(sounds[cue]);
  }, [game, enabled, online, cuesOf, sounds]);
  // Beim Verlassen schließen. Die kurze Frist überbrückt den Wechsel zur nächsten Partie.
  useEffect(() => {
    if (!enabled) return;
    clearTimeout(closing);
    return () => {
      closing = window.setTimeout(dispose, 200);
    };
  }, [enabled]);
}
