import { useEffect, useRef } from "react";
import type { ScribbleView } from "../../shared/scribble.ts";
import { output } from "../settings.ts";

// skribbl.io: Effekte per Web Audio, nur am Fernseher. Der Ausgang läuft über output(ctx), damit Lautstärke und
// Stummschaltung aus dem Einstellungsmenü wirken. Ausgelöst wird nur durch Änderungen der Host-Ansicht, nie beim
// ersten Rendern oder nach dem Wiederverbinden.
export type Cue = "turn" | "hit" | "hint" | "solved" | "missed";

const settleMs = 1000; // so lange bleibt es nach dem Wiederverbinden still

let ctx: AudioContext | undefined;
let master: GainNode | undefined;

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
  ctx = master = undefined;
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
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

const cues: Record<Cue, () => void> = {
  // Los geht’s: zwei Holzklopfer und ein heller Ton
  turn() {
    note(0, 0.09, 330, 0.16, "triangle", 220);
    note(0.13, 0.09, 330, 0.16, "triangle", 220);
    note(0.27, 0.35, 659.3, 0.13, "triangle");
  },
  // Treffer: kurzer Sprung nach oben
  hit() {
    note(0, 0.14, 783.99, 0.12, "triangle");
    note(0.09, 0.32, 1174.66, 0.12, "triangle");
  },
  // Buchstabe aufgedeckt: leises Blubb
  hint() {
    note(0, 0.16, 420, 0.1, "sine", 760);
  },
  // Auflösung mit Treffern: aufsteigender Dur-Dreiklang
  solved() {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => note(i * 0.08, 0.55, freq, 0.09, "triangle"));
  },
  // Niemand hat es erraten: zwei müde Töne abwärts
  missed() {
    note(0, 0.28, 311.13, 0.12, "triangle", 293.66);
    note(0.26, 0.55, 261.63, 0.12, "triangle", 207.65);
  },
};

function play(cue: Cue) {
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

type Mark = { id: string; step: number; solved: number; open: number };
const markOf = (game: ScribbleView): Mark => ({
  id: game.id,
  step: game.step,
  solved: game.seats.filter((p) => p.solved).length,
  open: game.mask?.filter((char) => char !== null).length ?? 0,
});

// Leitet die Klänge aus Übergängen der Host-Ansicht ab. Der erste Stand dient nur als Vergleichsbasis.
export function useScribbleSound(game: ScribbleView, enabled: boolean, online: boolean) {
  const before = useRef<Mark>(undefined);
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
    const now = markOf(game);
    before.current = now;
    if (last?.id !== now.id || performance.now() < quiet.current) return;
    if (last.step !== now.step) {
      if (game.phase === "paint") play("turn");
      else if (game.phase === "reveal") play(game.reveal?.gains.length ? "solved" : "missed");
    } else if (now.solved > last.solved) play("hit");
    else if (now.open > last.open) play("hint");
  }, [game, enabled, online]);
  // Beim Verlassen des Spiels wird der Audio-Context geschlossen.
  useEffect(() => (enabled ? dispose : undefined), [enabled]);
}
