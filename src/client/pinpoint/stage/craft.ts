// Punktlandung: gemeinsames Handwerkszeug der Zeichner. Alle Maße gelten für eine Bühne von 1280 × 720.
import { inputOf, revealTiming, type PinResult, type PinTvView } from "../../../shared/pinpoint.ts";

export type C = CanvasRenderingContext2D;
export type Spot = { x: number; y: number; size?: number; turn?: number };
export type Frame = {
  c: C;
  game: PinTvView;
  elapsed: number; // ms seit Beginn der Phase
  run: number; // ms seit dem Start von play
  dt: number; // ms seit dem letzten Bild
  calm: boolean; // weniger Bewegung gewünscht
  left: number; // sichtbarer Rand; auf breiten Bildschirmen kleiner als 0 bzw. größer als 1280
  right: number;
  head(seat: number, spot: Spot): void; // Avatar mittig an dieser Stelle
  plate(seat: number, x: number, y: number, width: number): void; // Namensschild, linke obere Ecke
};
export type Painter = (frame: Frame) => void;

export const stageW = 1280;
export const stageH = 720;
export const ink = "#1d1633";
export const sun = "#ffd23f";
export const paper = "#fffaf0";
export const grey = "#a9a6b8";
export const alarm = "#ff5a4f";

export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const ease = (k: number) => 1 - (1 - clamp(k)) ** 3;

export function box(c: C, x: number, y: number, w: number, h: number, r: number, fill: string, line = 0) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (!line) return;
  c.lineWidth = line;
  c.strokeStyle = ink;
  c.stroke();
}

export function stroke(c: C, points: readonly (readonly [number, number])[], color: string, width: number) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke();
}

// Schrift mit dunkler Kontur, lesbar auf jedem Untergrund.
export function write(
  c: C,
  text: string,
  x: number,
  y: number,
  { size = 32, color = paper, align = "center" as CanvasTextAlign, max }: { size?: number; color?: string; align?: CanvasTextAlign; max?: number } = {},
) {
  c.font = `900 ${size}px system-ui, sans-serif`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = Math.max(5, size * 0.22);
  c.strokeStyle = ink;
  c.strokeText(text, x, y, max);
  c.fillStyle = color;
  c.fillText(text, x, y, max);
}

// Maßband mit Teilstrichen und Haken an beiden Enden, rollt sich mit k von a nach b aus.
export function gauge(c: C, a: readonly [number, number], b: readonly [number, number], k: number, color = sun) {
  const end = [mix(a[0], b[0], k), mix(a[1], b[1], k)] as const;
  const flat = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]);
  const [dx, dy] = flat ? [0, 9] : [9, 0];
  stroke(c, [a, end], ink, 16);
  stroke(c, [a, end], color, 10);
  const length = Math.hypot(end[0] - a[0], end[1] - a[1]);
  c.beginPath();
  for (let d = 10, i = 1; d < length - 4; d += 10, i++) {
    const x = mix(a[0], end[0], d / length);
    const y = mix(a[1], end[1], d / length);
    const long = i % 5 ? 0.22 : 0.5; // jeder fünfte Strich ist länger
    c.moveTo(x - dx * 0.5, y - dy * 0.5);
    c.lineTo(x - dx * 0.5 + dx * long * 2, y - dy * 0.5 + dy * long * 2);
  }
  c.strokeStyle = ink;
  c.lineWidth = 2;
  c.lineCap = "butt";
  c.stroke();
  for (const [tone, width] of [[ink, 10], [color, 5]] as const)
    for (const [x, y] of [a, end]) stroke(c, [[x - dx, y - dy], [x + dx, y + dy]], tone, width);
}

// Foto-Finish: Die Messungen folgen von der schlechtesten zur besten Leistung. Liefert je Platz den Fortschritt 0…1.
export function measuring(game: PinTvView, elapsed: number): (seat: number) => number {
  const { results = [], discipline, phase } = game;
  if (phase !== "reveal" || !discipline) return () => 0;
  const { run, settleAt } = revealTiming[inputOf[discipline]];
  const order = [...results].sort((a, b) => a.points - b.points || a.seat - b.seat).map((r) => r.seat);
  const each = (settleAt - run) / Math.max(1, order.length);
  return (seat) => clamp((elapsed - run - order.indexOf(seat) * each) / Math.min(each, 350));
}

export const resultOf = (game: PinTvView, seat: number): PinResult | undefined =>
  game.results?.find((r) => r.seat === seat);

// Der Finger im Probelauf: zeigt, wie lange gehalten wird.
export function thumb(c: C, x: number, y: number, t: number, holdMs: number) {
  const pressed = t >= 0 && t <= holdMs;
  c.beginPath();
  c.arc(x, y, pressed ? 34 : 40, 0, 7);
  c.fillStyle = pressed ? sun : "#ffffff40";
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = ink;
  c.stroke();
  if (t >= 0) write(c, pressed ? "gedrückt" : "losgelassen", x, y + 70, { size: 28 });
}

// Spalten nebeneinander, links unten bleibt Platz für das Zahnrad.
export function columns(n: number, widest = 210) {
  const width = Math.min(widest, 1120 / n);
  const first = stageW / 2 - (width * (n - 1)) / 2 + (n > 6 ? 16 : 0);
  return { width, at: (i: number) => first + i * width };
}

// Was während einer Halte-Disziplin jeder wissen darf.
export const statusOf = (s: { done: boolean; online: boolean }) => (s.done ? "fertig" : s.online ? "bereit" : "getrennt");
export const mint = "#7dffb0";
