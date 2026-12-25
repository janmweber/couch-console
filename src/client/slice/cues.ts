// Perfect Slice: Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio (Spec 4.3).
import { firstMs, revealPlan, rushMs, type SliceView } from "../../shared/slice.ts";
import { bladeMs } from "./motion.ts";

export type SliceSound =
  | "tick"
  | "go"
  | "lock"
  | "hurry"
  | "drum"
  | "blade"
  | "crack"
  | "miss"
  | "perfect"
  | "fanfare"
  | "sigh"
  | "card"
  | "finale";
export type SliceCue = { sound: SliceSound; at: number; length?: number }; // ms ab jetzt

// Ein Schlag je volle Sekunde Restzeit, höchstens die letzten drei.
const beats = (left: number, sound: SliceSound): SliceCue[] =>
  [3, 2, 1].map((second) => ({ sound, at: left - second * 1000 })).filter((cue) => cue.at >= 0);

function revealCues({ results = [], elapsed = 0 }: SliceView): SliceCue[] {
  const cues: SliceCue[] = [{ sound: "drum", at: 0, length: firstMs }];
  for (const { seat, at } of revealPlan(results).order) {
    const { outcome, perfect } = results.find((r) => r.seat === seat)!;
    if (outcome !== "none") cues.push({ sound: "blade", at });
    cues.push({ sound: outcome === "cut" ? "crack" : "miss", at: at + bladeMs });
    if (perfect) cues.push({ sound: "perfect", at: at + 320 });
  }
  // Nach einer Pause steigt der Klang mitten in der Auflösung wieder ein.
  return cues.map((cue) => ({ ...cue, at: cue.at - elapsed })).filter((cue) => cue.at >= 0);
}

const locked = (game: SliceView) => game.seats.filter((s) => s.locked).length;

export function sliceCues(last: SliceView, now: SliceView): SliceCue[] {
  const { phase, clock, results = [] } = now;
  if (now.paused) return [];
  const fresh = last.id !== now.id || last.step !== now.step;
  const resumed = !fresh && !!last.paused;
  switch (phase) {
    case "countdown":
      return clock && (fresh || resumed) ? beats(clock.left, "tick") : [];
    case "cut": {
      if (!clock) return [];
      const cues: SliceCue[] = fresh ? [{ sound: "go", at: 0 }] : [];
      // Für alle derselbe Klang: Er verrät nur, was die Leiste ohnehin zeigt.
      if (!fresh && locked(now) > locked(last)) cues.push({ sound: "lock", at: 0 });
      const entered = fresh || resumed || (last.clock?.left ?? 0) > rushMs;
      return entered && clock.left <= rushMs ? [...cues, ...beats(clock.left, "hurry")] : cues;
    }
    case "reveal":
      if (fresh || resumed) return revealCues(now);
      if (!now.settled || last.settled) return [];
      return [{ sound: results.some((r) => r.winner) ? "fanfare" : "sigh", at: 0 }];
    case "roundEnd":
      return fresh ? [{ sound: "card", at: 0 }] : [];
    case "finished":
      return fresh ? [{ sound: "finale", at: 0 }] : [];
    default:
      return [];
  }
}
