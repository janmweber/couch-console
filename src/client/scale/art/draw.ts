// Augenmaß: Zeichenhilfen für die Objekte. Alle Pfade bestehen nur aus M, L, C und Z in absoluten Koordinaten, damit
// `calibrate` sie exakt vermessen und randlos in ihre Box legen kann (Spec 3.1).
import type { ScaleObject } from "../../../shared/scaleCatalog.ts";

export const tones = {
  ink: "#1d2430",
  white: "#fdfcf7",
  slate: "#5b6b7a",
  stone: "#b7c0c4",
  ochre: "#d9a441",
  rust: "#a4583a",
  sea: "#4f8a8b",
} as const;
export type Tone = keyof typeof tones;
export type Layer = { d: string; tone: Tone; line?: number }; // `line`: Strichstärke statt Füllung

// Rohzeichnung: Lage und Maßstab sind frei, die lange Seite liegt der Übersicht halber bei etwa 1000.
export type Drawing = { silhouette: string; base: Tone; layers: Layer[] };
export type Art = Drawing & { width: number; height: number };

type Point = { x: number; y: number; corner: boolean };
const n = (value: number) => Math.round(value * 100) / 100;
const xy = (x: number, y: number) => n(x) + " " + n(y);

// "x,y x,y! …" – `!` markiert eine harte Ecke, sonst läuft die Kurve weich durch den Punkt.
const points = (text: string): Point[] =>
  text
    .trim()
    .split(/\s+/)
    .map((part) => {
      const [x, y] = part.replace("!", "").split(",").map(Number);
      return { x, y, corner: part.endsWith("!") };
    });

function trace(list: Point[], closed: boolean) {
  const count = list.length;
  const at = (i: number) => (closed ? list[(i + count) % count] : list[Math.max(0, Math.min(count - 1, i))]);
  // Anfasser höchstens ein Drittel des Abstands zum Nachbarn, sonst schlägt die Kurve bei kurzen Stücken aus.
  const handle = (i: number, next: Point) => {
    const p = at(i);
    if (p.corner) return { x: 0, y: 0 };
    const x = at(i + 1).x - at(i - 1).x;
    const y = at(i + 1).y - at(i - 1).y;
    const scale = Math.hypot(next.x - p.x, next.y - p.y) / 3 / (Math.hypot(x, y) || 1);
    return { x: x * scale, y: y * scale };
  };
  let d = "M" + xy(list[0].x, list[0].y);
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const a = at(i);
    const b = at(i + 1);
    if (a.corner && b.corner) d += "L" + xy(b.x, b.y);
    else {
      const from = handle(i, b);
      const to = handle(i + 1, a);
      d += "C" + xy(a.x + from.x, a.y + from.y) + " " + xy(b.x - to.x, b.y - to.y) + " " + xy(b.x, b.y);
    }
  }
  return closed ? d + "Z" : d;
}

export const curve = (text: string) => trace(points(text), true);
export const stroke = (text: string) => trace(points(text), false);
export const poly = (text: string) => trace(points(text).map((p) => ({ ...p, corner: true })), true);

// Rechte Hälfte von oben nach unten, gespiegelt an der senkrechten Achse `x`.
export function mirror(axis: number, text: string) {
  const half = points(text);
  const other = half
    .filter((p) => p.x !== axis)
    .map((p) => ({ ...p, x: 2 * axis - p.x }))
    .reverse();
  return trace([...half, ...other], true);
}

export function ellipse(cx: number, cy: number, rx: number, ry: number) {
  const kx = rx * 0.5523;
  const ky = ry * 0.5523;
  return (
    `M${xy(cx, cy - ry)}C${xy(cx + kx, cy - ry)} ${xy(cx + rx, cy - ky)} ${xy(cx + rx, cy)}` +
    `C${xy(cx + rx, cy + ky)} ${xy(cx + kx, cy + ry)} ${xy(cx, cy + ry)}` +
    `C${xy(cx - kx, cy + ry)} ${xy(cx - rx, cy + ky)} ${xy(cx - rx, cy)}` +
    `C${xy(cx - rx, cy - ky)} ${xy(cx - kx, cy - ry)} ${xy(cx, cy - ry)}Z`
  );
}
export const circle = (cx: number, cy: number, r: number) => ellipse(cx, cy, r, r);

// Reifen: Der innere Kreis läuft andersherum und bleibt dadurch offen.
export function ring(cx: number, cy: number, outer: number, inner: number) {
  const k = inner * 0.5523;
  return (
    circle(cx, cy, outer) +
    `M${xy(cx, cy - inner)}C${xy(cx - k, cy - inner)} ${xy(cx - inner, cy - k)} ${xy(cx - inner, cy)}` +
    `C${xy(cx - inner, cy + k)} ${xy(cx - k, cy + inner)} ${xy(cx, cy + inner)}` +
    `C${xy(cx + k, cy + inner)} ${xy(cx + inner, cy + k)} ${xy(cx + inner, cy)}` +
    `C${xy(cx + inner, cy - k)} ${xy(cx + k, cy - inner)} ${xy(cx, cy - inner)}Z`
  );
}

export function rect(x: number, y: number, w: number, h: number, r = 0) {
  if (!r) return `M${xy(x, y)}L${xy(x + w, y)}L${xy(x + w, y + h)}L${xy(x, y + h)}Z`;
  const k = r * 0.4477;
  return (
    `M${xy(x + r, y)}L${xy(x + w - r, y)}C${xy(x + w - k, y)} ${xy(x + w, y + k)} ${xy(x + w, y + r)}` +
    `L${xy(x + w, y + h - r)}C${xy(x + w, y + h - k)} ${xy(x + w - k, y + h)} ${xy(x + w - r, y + h)}` +
    `L${xy(x + r, y + h)}C${xy(x + k, y + h)} ${xy(x, y + h - k)} ${xy(x, y + h - r)}` +
    `L${xy(x, y + r)}C${xy(x, y + k)} ${xy(x + k, y)} ${xy(x + r, y)}Z`
  );
}

// Rechteckiges Loch in einer Silhouette: läuft gegen den Uhrzeigersinn und bleibt dadurch offen.
export const hole = (x: number, y: number, w: number, h: number) =>
  `M${xy(x, y)}L${xy(x, y + h)}L${xy(x + w, y + h)}L${xy(x + w, y)}Z`;

// Gerades Rohr der Stärke `w`, immer im selben Umlaufsinn wie die übrigen Formen.
export function tube(x1: number, y1: number, x2: number, y2: number, w: number) {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const dx = (((y2 - y1) / length) * w) / 2;
  const dy = (((x1 - x2) / length) * w) / 2;
  return `M${xy(x1 + dx, y1 + dy)}L${xy(x2 + dx, y2 + dy)}L${xy(x2 - dx, y2 - dy)}L${xy(x1 - dx, y1 - dy)}Z`;
}

// Kleinster und größter Wert einer Bézierkurve auf einer Koordinate.
function extent(a: number, b: number, c: number, d: number) {
  const values = [a, d];
  const qa = -a + 3 * b - 3 * c + d;
  const qb = 2 * (a - 2 * b + c);
  const qc = b - a;
  const roots =
    Math.abs(qa) < 1e-9
      ? [-qc / qb]
      : [1, -1].map((sign) => (-qb + sign * Math.sqrt(qb * qb - 4 * qa * qc)) / (2 * qa));
  for (const t of roots)
    if (t > 0 && t < 1) values.push((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d);
  return [Math.min(...values), Math.max(...values)];
}

type Command = { type: string; at: number[] };
const parse = (d: string): Command[] =>
  [...d.matchAll(/([MLCZ])([^MLCZ]*)/g)].map(([, type, rest]) => ({
    type,
    at: rest.trim() ? rest.trim().split(/[\s,]+/).map(Number) : [],
  }));

export function bounds(d: string) {
  let x = 0;
  let y = 0;
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { type, at } of parse(d)) {
    if (type === "Z") continue;
    const [endX, endY] = at.slice(-2);
    const [x0, x1] = type === "C" ? extent(x, at[0], at[2], endX) : [endX, endX];
    const [y0, y1] = type === "C" ? extent(y, at[1], at[3], endY) : [endY, endY];
    left = Math.min(left, x0);
    right = Math.max(right, x1);
    top = Math.min(top, y0);
    bottom = Math.max(bottom, y1);
    [x, y] = [endX, endY];
  }
  return { left, right, top, bottom };
}

// Größe der Box zu einem Seitenverhältnis. Die lange Seite misst immer 1000: Eine Box in echten Millimetern wäre
// bereits die Lösung.
export const frame = (aspectRatio: number) =>
  aspectRatio >= 1 ? { width: 1000, height: 1000 / aspectRatio } : { width: 1000 * aspectRatio, height: 1000 };

// Legt die Zeichnung randlos in eine Box mit dem Seitenverhältnis aus dem Katalog.
export function calibrate({ aspectRatio }: ScaleObject, drawing: Drawing): Art {
  const { width, height } = frame(aspectRatio);
  const { left, right, top, bottom } = bounds(drawing.silhouette);
  const sx = width / (right - left);
  const sy = height / (bottom - top);
  const move = (d: string) =>
    parse(d)
      .map(({ type, at }) => type + at.map((v, i) => n(i % 2 ? (v - top) * sy : (v - left) * sx)).join(" "))
      .join("");
  return {
    width,
    height,
    base: drawing.base,
    silhouette: move(drawing.silhouette),
    layers: drawing.layers.map((layer) => ({ ...layer, d: move(layer.d) })),
  };
}
