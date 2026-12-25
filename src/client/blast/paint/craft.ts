export type C = CanvasRenderingContext2D;
export const ink = "#170f2b";

export function disc(c: C, x: number, y: number, r: number, fill: string | CanvasGradient) {
  if (r <= 0) return;
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fill();
}

export function oval(c: C, x: number, y: number, rx: number, ry: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  c.fill();
}

// Farbe aufhellen (k > 0) oder abdunkeln (k < 0).
export function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const to = k > 0 ? 255 : 0;
  const part = (shift: number) => {
    const v = (n >> shift) & 255;
    return Math.round(v + (to - v) * Math.abs(k));
  };
  return `rgb(${part(16)} ${part(8)} ${part(0)})`;
}
