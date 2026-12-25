import { sides, type FlagsTvView, type Side } from "../../../shared/flags.ts";
import { colors } from "../../duel/Booths.tsx";
import { alarm, clamp, ease, ink, mix, paper, shade, shadow, stroke, tone, type C } from "../../pinpoint/stage/craft.ts";
import { dropMs, fallPose, floorY, slotOf } from "../motion.ts";
import { drawFlag } from "./flag.ts";
import { cheer, flail } from "./fx.ts";

export type Crew = {
  up: (seat: number, side: Side) => number; // Höhe der Flagge, 0 bis 1
  age: (seat: number) => number; // ms seit dem Ausscheiden, −1 solange jemand steht
  wave: number;
  hop: number; // Takt-Impuls
  since: number; // ms seit dem Urteil
  decided: number; // ms seit der Entscheidung der Runde
  calm: boolean;
};

// Brett einer Plattform von x = from bis to, Oberkante bei 0
function board(c: C, from: number, to: number, color: string) {
  c.beginPath();
  c.roundRect(from, 0, to - from, 28, 9);
  c.fillStyle = shade(c, 0, 28, [tone(color, 0.35), color, tone(color, -0.35)]);
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();
}

// Urteil des Takts: Häkchen oder Kreuz als Plakette, springt kurz auf.
function badge(c: C, good: boolean, since: number, calm: boolean) {
  const size = calm ? 1 : mix(1.8, 1, ease(since / 180));
  c.save();
  c.translate(0, 14);
  c.scale(size, size);
  c.beginPath();
  c.arc(0, 0, 18, 0, 7);
  c.fillStyle = good ? "#23a35d" : alarm;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();
  if (good) stroke(c, [[-8, 0], [-2, 7], [9, -6]], paper, 5);
  else {
    stroke(c, [[-7, -7], [7, 7]], paper, 5);
    stroke(c, [[7, -7], [-7, 7]], paper, 5);
  }
  c.restore();
}

// Plattformen in Platzfarbe, dahinter steigen die Flaggen in Kommandofarbe auf. Köpfe und Namen liegen als DOM darüber.
export function drawCrew(c: C, game: FlagsTvView, { up, age, wave, hop, since, decided, calm }: Crew) {
  const { beat, seats, winners } = game;
  seats.forEach((s, i) => {
    const { x, wide } = slotOf(i, seats.length);
    const half = wide / 2 - 8;
    const gone = age(s.seat);
    const color = colors[(s.seat - 1) % colors.length];
    c.save();
    c.beginPath();
    c.rect(x - wide, floorY - 260, wide * 2, 262);
    c.clip();
    for (const side of sides) {
      const k = up(s.seat, side) * (gone < 0 ? 1 : clamp(1 - gone / 200));
      if (k < 0.02) continue;
      c.save();
      c.translate(x + (side === "left" ? -1 : 1) * Math.min(30, half * 0.45), floorY + 112 * (1 - k));
      drawFlag(c, side, 108, 1, wave + s.seat);
      c.restore();
    }
    c.restore();

    c.save();
    c.translate(x, floorY + (gone < 0 ? 4 * hop : 0));
    if (gone < 0) {
      shadow(c, 0, 32, half, 9, 0.3);
      board(c, -half, half, color);
    } else {
      // Falltür: Beide Hälften klappen nach unten weg. Bei weniger Bewegung verblasst das Brett nur.
      const open = calm ? 0 : 1.35 * ease(gone / 170);
      c.globalAlpha = 1 - 0.5 * clamp(gone / dropMs);
      for (const dir of [-1, 1]) {
        c.save();
        c.translate(dir * half, 0);
        c.rotate(-dir * open);
        board(c, dir < 0 ? 0 : -half, dir < 0 ? half : 0, color);
        c.restore();
      }
      c.globalAlpha = 1;
    }
    // Richtig oder falsch zählt hier, nicht ob jemand noch steht: Vor einem Stechen lagen alle daneben.
    if (beat && !beat.open && (gone < 0 ? s.alive : gone < dropMs))
      badge(c, s.alive && (s.press ?? "none") === beat.answer, since, calm);
    c.restore();

    if (!calm && gone >= 0) flail(c, x, half, color, gone, fallPose(gone, false), s.seat * 17);
  });
  // Über allen Plattformen, sonst schnitten die Nachbarn das Konfetti ab.
  if (!calm)
    seats.forEach((s, i) => {
      if (winners?.includes(s.seat)) cheer(c, slotOf(i, seats.length).x, decided, s.seat);
    });
}
