// Perfect Slice: Canvas-Helfer. Alle Funktionen zeichnen im Feld 0..1000, place() legt es in die Zeichenfläche.
import { field, poseOf, type SliceFigure, type SliceLine } from "../../shared/slice.ts";
import { sliceShapes, type SliceShapeId } from "../../shared/sliceShapes.ts";
import { art, ink } from "./art.ts";

type Ctx = CanvasRenderingContext2D;
const far = 4000; // weiter als jede Zeichenfläche

const paths = new Map<SliceShapeId, Path2D>();
function pathOf(shape: SliceShapeId) {
  let path = paths.get(shape);
  if (!path) {
    path = new Path2D();
    const outline: readonly number[] = sliceShapes[shape].outline;
    for (let i = 0; i < outline.length; i += 2) path.lineTo(outline[i], outline[i + 1]);
    path.closePath();
    paths.set(shape, path);
  }
  return path;
}

// Größtes Quadrat in der Mitte einer Fläche.
export function fieldIn(width: number, height: number) {
  const size = Math.min(width, height);
  return { size, x: (width - size) / 2, y: (height - size) / 2 };
}

// Bereitet die Zeichenfläche vor und stellt auf Feldkoordinaten um.
export function place(canvas: HTMLCanvasElement): Ctx | undefined {
  const ctx = canvas.getContext("2d");
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!ctx || !width || !height) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const { size, x, y } = fieldIn(width, height);
  const scale = (size / field) * ratio;
  ctx.setTransform(scale, 0, 0, scale, x * ratio, y * ratio);
  ctx.lineCap = ctx.lineJoin = "round";
  return ctx;
}

// Die Kontur liegt innen, damit die gezeigte Fläche genau die gewertete ist.
export function paintFigure(ctx: Ctx, figure: SliceFigure) {
  const { x, y, scale, turn } = poseOf(figure);
  const { base, paint } = art[figure.shape];
  const path = pathOf(figure.shape);
  ctx.save();
  ctx.translate(field / 2, field / 2);
  ctx.rotate(turn);
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  ctx.clip(path);
  ctx.fillStyle = base;
  ctx.fill(path);
  paint(ctx);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 22;
  ctx.stroke(path);
  ctx.restore();
}

// Einheitsvektoren entlang der Linie und zur positiven Seite (siehe sideOf).
export function axes([x1, y1, x2, y2]: SliceLine) {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const [dx, dy] = [(x2 - x1) / length, (y2 - y1) / length];
  return { dx, dy, nx: -dy, ny: dx };
}

// Beschränkt das Zeichnen auf eine Seite der Geraden. Zerfällt sie bei einer konkaven Figur in Stücke, gehören alle dazu.
export function clipSide(ctx: Ctx, line: SliceLine, side: 1 | -1) {
  const [x, y] = line;
  const { dx, dy, nx, ny } = axes(line);
  ctx.beginPath();
  ctx.moveTo(x - dx * far, y - dy * far);
  ctx.lineTo(x + dx * far, y + dy * far);
  ctx.lineTo(x + dx * far + nx * side * far, y + dy * far + ny * side * far);
  ctx.lineTo(x - dx * far + nx * side * far, y - dy * far + ny * side * far);
  ctx.clip();
}

// Die Linie wird über beide Enden hinaus verlängert, so wie sie auch gewertet wird. `rim` hebt sie von der Figur ab.
export function paintLine(ctx: Ctx, line: SliceLine, color: string, { faint = false, dash = true, rim = true, width = 7 } = {}) {
  const [x, y] = line;
  const { dx, dy } = axes(line);
  ctx.save();
  if (faint) ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.moveTo(x - dx * far, y - dy * far);
  ctx.lineTo(x + dx * far, y + dy * far);
  if (rim) {
    ctx.strokeStyle = "#1c1030aa";
    ctx.lineWidth = width + 6;
    ctx.stroke();
  }
  if (dash) ctx.setLineDash([26, 22]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.restore();
}
