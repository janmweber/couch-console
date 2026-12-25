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

// Heller (k > 0, Richtung Weiß) oder dunkler (k < 0, Richtung Tinte). Nur für Farben in der Form #rrggbb.
const tones = new Map<string, string>();
export function tone(color: string, k: number): string {
  const key = color + k;
  let made = tones.get(key);
  if (!made) {
    const to = k > 0 ? 0xffffff : 0x1d1633;
    const from = parseInt(color.slice(1), 16);
    const part = (shift: number) => Math.round(mix((from >> shift) & 255, (to >> shift) & 255, Math.abs(k)));
    made = `rgb(${part(16)} ${part(8)} ${part(0)})`;
    tones.set(key, made);
  }
  return made;
}

// Verlauf von oben nach unten, bei `flat` von links nach rechts. Die Farben verteilen sich gleichmäßig.
export function shade(c: C, from: number, to: number, stops: readonly string[], flat = false) {
  const g = flat ? c.createLinearGradient(from, 0, to, 0) : c.createLinearGradient(0, from, 0, to);
  stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
  return g;
}

// Weicher Lichtschein. `color` in der Form #rrggbb.
export function glow(c: C, x: number, y: number, r: number, color: string, alpha = 0.6, squash = 1) {
  c.save();
  c.translate(x, y);
  c.scale(1, squash);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
  const hex = (k: number) => color + Math.round(255 * alpha * k).toString(16).padStart(2, "0");
  g.addColorStop(0, hex(1));
  g.addColorStop(0.4, hex(0.45));
  g.addColorStop(1, color + "00");
  c.fillStyle = g;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
}

export function shadow(c: C, x: number, y: number, rx: number, ry = rx * 0.2, alpha = 0.3) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 7);
  c.fillStyle = `rgb(20 12 45 / ${alpha})`;
  c.fill();
}

// Unbewegte Kulisse: einmal gemalt, danach nur noch kopiert. Neu entsteht sie, wenn sich `key` oder die Bildgröße ändert.
export function backdrop<F extends { c: C } = Frame>(): (f: F, key: string, paint: (f: F) => void) => void {
  let kept: { key: string; canvas: HTMLCanvasElement } | undefined;
  return (f, key, paint) => {
    const { canvas } = f.c;
    const at = f.c.getTransform();
    const full = [key, canvas.width, canvas.height, at.a, at.e, at.f].join();
    if (kept?.key !== full) {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const c = copy.getContext("2d");
      if (!c) return paint(f);
      c.setTransform(at);
      paint({ ...f, c });
      kept = { key: full, canvas: copy };
    }
    f.c.save();
    f.c.resetTransform();
    f.c.drawImage(kept.canvas, 0, 0);
    f.c.restore();
  };
}

// Hügelkette von Rand zu Rand, die Linie schwankt um `high` px über `base`.
export function ridge(c: C, left: number, right: number, base: number, high: number, seed: number, fill: string | CanvasGradient, rough = 0) {
  c.beginPath();
  c.moveTo(left, base + 900);
  for (let x = left; x <= right + 8; x += 8) {
    const wave = 0.5 + 0.28 * Math.sin(x / 173 + seed) + 0.16 * Math.sin(x / 71 + seed * 2.3) + 0.06 * Math.sin(x / 29 + seed * 5);
    const jag = rough * Math.abs(((x / 46 + seed) % 2) - 1);
    c.lineTo(x, base - high * wave - jag);
  }
  c.lineTo(right + 8, base + 900);
  c.fillStyle = fill;
  c.fill();
}

// Haufenwolke mit flacher Unterseite: unten Schatten, oben Licht.
export function cloud(c: C, x: number, y: number, r: number, light = "#ffffff", dark = "#c9dcf2", alpha = 1) {
  c.save();
  c.globalAlpha *= alpha;
  c.beginPath();
  c.rect(x - r * 3, y - r * 3, r * 6, r * 3 + r * 0.12);
  c.clip();
  const lumps = [[-1.5, -0.1, 0.55], [-0.75, -0.42, 0.78], [0.15, -0.62, 1], [1, -0.3, 0.74], [1.65, -0.05, 0.5]] as const;
  for (const [tint, dx, dy] of [[dark, 0, 0], [light, -0.07, -0.12]] as const) {
    c.beginPath();
    for (const [lx, ly, lr] of lumps) {
      c.moveTo(x + (lx + dx + lr) * r, y + (ly + dy) * r);
      c.arc(x + (lx + dx) * r, y + (ly + dy) * r, lr * r * (dx ? 0.93 : 1), 0, 7);
    }
    c.fillStyle = tint;
    c.fill();
  }
  c.restore();
}

// Goldener Rahmen um die Bahn oder Spalte des Disziplin-Siegers.
export function laurel(c: C, x: number, y: number, w: number, h: number, r = 14) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = shade(c, y, y + h, ["#ffd23f3d", "#ffd23f12"]);
  c.fill();
  for (const [width, color] of [[16, "#ffd23f2e"], [9, "#ffd23f55"]] as const) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  c.lineWidth = 4;
  c.strokeStyle = shade(c, y, y + h, ["#fff3b8", sun, "#f0a11d"]);
  c.stroke();
}

export function box(c: C, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient, line = 0) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = fill;
  c.fill();
  if (!line) return;
  c.lineWidth = line;
  c.strokeStyle = ink;
  c.stroke();
}

export function stroke(c: C, points: readonly (readonly [number, number])[], color: string | CanvasGradient, width: number) {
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
  c.strokeStyle = ink;
  // Die zweite Kontur liegt etwas tiefer und wirkt wie eine Kante.
  c.lineWidth = Math.max(5, size * 0.19);
  c.strokeText(text, x, y + size * 0.07, max);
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
  stroke(c, flat ? [[a[0], a[1] - 3], [end[0], end[1] - 3]] : [[a[0] - 3, a[1]], [end[0] - 3, end[1]]], "#ffffff70", 2.5);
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

// Der Finger im Probelauf: ein Handy, dessen Fläche gedrückt und wieder losgelassen wird.
export function thumb(c: C, x: number, y: number, t: number, holdMs: number) {
  const pressed = t >= 0 && t <= holdMs;
  if (pressed) glow(c, x, y, 140, sun, 0.55);
  c.save();
  c.translate(x, y);
  c.rotate(0.06);
  box(c, -46, -76, 92, 152, 17, shade(c, -76, 76, ["#4b4468", "#241c3d"]), 4);
  box(c, -38, -64, 76, 128, 9, shade(c, -64, 64, ["#8a3f8f", "#3c1d6e"]));
  box(c, -14, -54, 28, 6, 3, "#ffffff66");
  box(c, -29, -29, 58, 66, 14, "#a86a00");
  box(c, -29, pressed ? -31 : -37, 58, 66, 14, shade(c, -36, 30, pressed ? ["#ffb347", "#ff8a1f"] : ["#ffe27a", sun]));
  // Daumen von rechts unten
  c.translate(pressed ? 4 : 30, pressed ? 0 : 26);
  c.rotate(-0.72);
  box(c, -16, -15, 32, 106, 16, shade(c, -16, 16, ["#ffe0c4", "#eba97c"], true), 3.5);
  box(c, -9, -10, 18, 20, 8, "#fff3e8");
  c.restore();
  if (t >= 0) write(c, pressed ? "gedrückt" : "losgelassen", x, y + 108, { size: 28 });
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
