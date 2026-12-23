import { brushes, grid, type DrawPalette, type DrawStroke } from "../../shared/draw.ts";

// Zeichnet Striche auf einen quadratischen Canvas, am Fernseher wie am Handy gleich.
export function paint(
  canvas: HTMLCanvasElement,
  strokes: readonly DrawStroke[],
  palette: DrawPalette,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const scale = canvas.width / grid;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, grid, grid);
  for (const stroke of strokes) paintStroke(ctx, stroke, palette);
}

const dot = 20; // so viel „Weg“ zählt ein Klecks im Zeitraffer
const lengthOf = ({ p }: DrawStroke) => {
  let sum = dot;
  for (let i = 2; i < p.length; i += 2) sum += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  return sum;
};

// Anfang der Zeichnung bis zum Anteil `share` (0..1), verteilt nach Strichlänge.
export function until(strokes: readonly DrawStroke[], share: number): readonly DrawStroke[] {
  if (share >= 1) return strokes;
  let rest = strokes.reduce((sum, s) => sum + lengthOf(s), 0) * Math.max(0, share);
  const shown: DrawStroke[] = [];
  for (const stroke of strokes) {
    const length = lengthOf(stroke);
    if (rest >= length) {
      shown.push(stroke);
      rest -= length;
      continue;
    }
    rest -= dot;
    if (rest <= 0) break;
    const { c, w, p } = stroke;
    const part = p.slice(0, 2);
    for (let i = 2; i < p.length && rest > 0; i += 2) {
      const step = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      const k = step > rest ? rest / step : 1;
      part.push(p[i - 2] + (p[i] - p[i - 2]) * k, p[i - 1] + (p[i + 1] - p[i - 1]) * k);
      rest -= step;
    }
    shown.push({ c, w, p: part });
    break;
  }
  return shown;
}

// Geglättet über die Mittelpunkte der Teilstücke; ein einzelner Punkt wird ein Klecks.
export function paintStroke(
  ctx: CanvasRenderingContext2D,
  { c, w, p }: DrawStroke,
  palette: DrawPalette,
) {
  const color = palette.colors[c];
  const width = brushes[w];
  if (p.length === 2) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p[0], p[1], width * 0.7, 0, Math.PI * 2);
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

// Passt die Auflösung an die Anzeigegröße in Gerätepixeln an. Danach ist der Canvas leer.
export function fit(canvas: HTMLCanvasElement) {
  const size = Math.max(1, Math.round(canvas.clientWidth * (window.devicePixelRatio || 1)));
  canvas.width = canvas.height = size;
}

// Ramer-Douglas-Peucker: lässt Punkte weg, die höchstens `tolerance` neben der Linie liegen.
export function simplify(p: readonly number[], tolerance: number): number[] {
  const count = p.length / 2;
  if (count < 3) return [...p];
  const keep = new Uint8Array(count);
  keep[0] = keep[count - 1] = 1;
  const open: [number, number][] = [[0, count - 1]];
  while (open.length) {
    const [a, b] = open.pop()!;
    const [ax, ay] = [p[a * 2], p[a * 2 + 1]];
    const [dx, dy] = [p[b * 2] - ax, p[b * 2 + 1] - ay];
    const square = dx * dx + dy * dy;
    let far = 0;
    let index = 0;
    for (let i = a + 1; i < b; i++) {
      const [x, y] = [p[i * 2] - ax, p[i * 2 + 1] - ay];
      const along = square ? Math.min(1, Math.max(0, (x * dx + y * dy) / square)) : 0;
      const off = Math.hypot(x - along * dx, y - along * dy);
      if (off > far) [far, index] = [off, i];
    }
    if (far <= tolerance) continue;
    keep[index] = 1;
    open.push([a, index], [index, b]);
  }
  return p.filter((_, i) => keep[i >> 1]);
}
