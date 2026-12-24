import { grid } from "../../shared/draw.ts";
import { brushes, colorOf, paper, type ScribbleStroke } from "../../shared/scribble.ts";

// Wie client/draw/paint.ts, dort aber fest an vier Farben und zwei Pinsel gebunden.
export function paint(canvas: HTMLCanvasElement, strokes: readonly ScribbleStroke[]) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const scale = canvas.width / grid;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, grid, grid);
  for (const stroke of strokes) paintStroke(ctx, stroke);
}

// Geglättet über die Mittelpunkte der Teilstücke; ein einzelner Punkt wird ein Klecks.
export function paintStroke(ctx: CanvasRenderingContext2D, { c, w, p }: ScribbleStroke) {
  const color = colorOf(c);
  const width = brushes[w];
  if (p.length === 2) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p[0], p[1], width / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length - 2; i += 2)
    ctx.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  ctx.lineTo(p[p.length - 2], p[p.length - 1]);
  ctx.stroke();
}
