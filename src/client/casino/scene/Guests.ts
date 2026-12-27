import * as T from "three";
import type { CasinoResult } from "../../../shared/casino/types.ts";
import type { Kit } from "../../hunt/models.ts";
import { candidate } from "../../studio/Cast.ts";
import { seatColor } from "../util.ts";
import { palette } from "./textures.ts";

export type Mood = "calm" | "turn" | "cheer" | "sad";

export const moodOf = (result?: CasinoResult): Mood =>
  !result || result.payout === result.stake ? "calm" : result.payout > result.stake ? "cheer" : "sad";

// Spielfigur ohne Stuhl aus dem Quizstudio, blickt nach +z. Ihr Rumpf beginnt bei y = 0,85.
export function guest(k: Kit, character: number, seat: number, chair = false) {
  // Am Barhocker hängt ein Rückenteil neben der Lehne.
  const { root, parts, pose } = candidate(k, character, 0, true, { seat, compact: true, hipsHidden: true, chair: chair ? [0.78, 1.3, -0.5] : undefined });
  return {
    root,
    // `t` in Sekunden. Der Platz versetzt den Takt, damit nicht alle gleichzeitig nicken.
    mood(t: number, mood: Mood) {
      const own = t + seat * 1.7;
      pose(own, mood === "cheer", mood === "turn");
      if (mood === "turn") {
        parts.body.position.y = 0.05 + 0.05 * Math.sin(own * 5);
        parts.head.rotation.x = 0.22;
      } else if (mood === "sad") {
        parts.head.position.y -= 0.09;
        parts.head.rotation.set(0.42, 0, 0.1 * Math.sin(own));
        parts.gaze.scale.y = 0.35;
      }
    },
  };
}
export type Guest = ReturnType<typeof guest>;

// Figur auf einem Barhocker aus Messing, Lehne in Platzfarbe. Die Tischplatte liegt auf y = 0, der Boden auf −3,3.
export function seated(k: Kit, character: number, seat: number) {
  const figure = guest(k, character, seat, true);
  figure.root.scale.setScalar(0.72);
  figure.root.position.y = -0.95;
  const chair = new T.Group();
  const color = seatColor(seat);
  k.tube(chair, palette.brass, 0, -1.9, 0, 0.09, 2.7, 0.09, 10);
  k.tube(chair, palette.brass, 0, -3.24, 0, 0.55, 0.1, 0.4, 20);
  k.box(chair, "#3f180e", 0, -0.52, 0, 1, 0.16, 0.9, true);
  k.box(chair, color, 0, -0.4, 0, 0.94, 0.14, 0.86, true);
  k.box(chair, color, 0, 0.12, -0.48, 0.98, 1.1, 0.16, true);
  k.box(chair, palette.brass, 0, 0.69, -0.48, 1.02, 0.08, 0.2, true);
  const group = new T.Group();
  group.add(k.batch(chair), figure.root);
  return { figure, group };
}
export type Seated = ReturnType<typeof seated>;
