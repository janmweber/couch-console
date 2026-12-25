import { sides, type FlagsTvView, type Side } from "../../../shared/flags.ts";
import { colors } from "../../duel/Booths.tsx";
import { clamp, ink, shade, shadow, tone, type C } from "../../pinpoint/stage/craft.ts";
import { floorY, slotOf } from "../motion.ts";
import { drawFlag } from "./flag.ts";

// Plattformen in Platzfarbe, dahinter steigen die Flaggen in Kommandofarbe auf. Köpfe und Namen liegen als DOM darüber.
// up: Höhe je Platz und Seite. gone: Sturz je Platz, 0 steht bis 1 ist weg.
export function drawCrew(
  c: C,
  game: FlagsTvView,
  up: (seat: number, side: Side) => number,
  gone: (seat: number) => number,
  wave: number,
) {
  game.seats.forEach((s, i) => {
    const { x, wide } = slotOf(i, game.seats.length);
    const half = wide / 2 - 8;
    const fall = gone(s.seat);
    const color = colors[(s.seat - 1) % colors.length];
    c.save();
    c.beginPath();
    c.rect(x - wide, floorY - 260, wide * 2, 262);
    c.clip();
    for (const side of sides) {
      const k = up(s.seat, side) * (1 - fall);
      if (k < 0.02) continue;
      c.save();
      c.translate(x + (side === "left" ? -1 : 1) * Math.min(30, half * 0.45), floorY + 112 * (1 - k));
      drawFlag(c, side, 108, 1, wave + s.seat);
      c.restore();
    }
    c.restore();

    c.save();
    c.translate(x, floorY + fall * 16);
    c.globalAlpha = 1 - 0.55 * fall;
    shadow(c, 0, 32, half, 9, 0.3);
    c.beginPath();
    c.roundRect(-half, 0, half * 2, 28, 9);
    c.fillStyle = shade(c, 0, 28, [tone(color, 0.35), color, tone(color, -0.35)]);
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = ink;
    c.stroke();
    // Urteil des Takts als Häkchen oder Kreuz
    const { beat } = game;
    if (beat && !beat.open && (s.alive || s.out) && clamp(fall) < 1) {
      c.beginPath();
      if (s.alive) {
        c.moveTo(-11, 14);
        c.lineTo(-3, 21);
        c.lineTo(12, 6);
      } else {
        c.moveTo(-8, 6);
        c.lineTo(8, 22);
        c.moveTo(8, 6);
        c.lineTo(-8, 22);
      }
      c.lineCap = c.lineJoin = "round";
      for (const [width, stroke] of [
        [9, ink],
        [5, "#fffaf0"],
      ] as const) {
        c.lineWidth = width;
        c.strokeStyle = stroke;
        c.stroke();
      }
    }
    c.restore();
  });
}
