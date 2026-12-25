import { looks } from "../../../shared/blast.ts";
import { along, type Point } from "../motion.ts";
import { ink, oval, shade, type C } from "./craft.ts";

const symbols = looks.map((l) => new Path2D(l.path));
export const lift = 34; // Hub des Griffs
const spent = "#77718a";

export function drawCable(c: C, line: [Point, Point, Point, Point], look: number, used: boolean) {
  const [a, b, d, e] = line;
  const path = new Path2D();
  path.moveTo(a.x, a.y);
  path.bezierCurveTo(b.x, b.y, d.x, d.y, e.x, e.y);
  const hex = used ? spent : looks[look].hex;
  c.lineCap = "round";
  for (const [width, color] of [
    [13, ink],
    [8, shade(hex, used ? -0.35 : -0.12)],
    [2.5, shade(hex, used ? 0 : 0.5)],
  ] as const) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(path);
  }
}

// Funke mit kurzem Schweif. k: 0 am Kasten, 1 an der Bombe.
export function drawSpark(c: C, line: [Point, Point, Point, Point], k: number, time: number, calm: boolean) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (let i = 9; i >= 0; i--) {
    const back = k - i * 0.022;
    if (back < 0) continue;
    const { x, y } = along(line, 1 - back);
    const r = (i ? 15 - i : 30) * (calm ? 1 : 0.85 + 0.15 * Math.sin(time / 23 + i));
    const glow = c.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, i ? "#ffb03a99" : "#fffbe0");
    glow.addColorStop(0.35, i ? "#ff7a1f55" : "#ffd23fcc");
    glow.addColorStop(1, "#ff6a0000");
    c.fillStyle = glow;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const { x, y } = along(line, 1 - k);
  c.strokeStyle = "#ffe98a";
  c.lineWidth = 3;
  c.beginPath();
  for (let i = 0; i < 7; i++) {
    const turn = (i / 7) * 2 * Math.PI + (calm ? 0 : time / 90);
    const far = 20 + (calm ? 0 : 9 * Math.sin(time / 31 + i * 2.1));
    c.moveTo(x + Math.cos(turn) * 9, y + Math.sin(turn) * 9);
    c.lineTo(x + Math.cos(turn) * far, y + Math.sin(turn) * far);
  }
  c.stroke();
  c.restore();
}

// Kasten mit T-Griff. (x, y) ist die Mitte der Unterkante, depth 1 heißt ganz gedrückt.
export function drawPlunger(c: C, { x, y }: Point, look: number, used: boolean, depth: number, size: number) {
  if (size <= 0) return;
  const hex = used && depth >= 1 ? spent : looks[look].hex;
  c.save();
  oval(c, x, y, 62 * size, 11 * size, "#0b041a70");
  c.translate(x, y);
  c.scale(size, size);
  c.lineJoin = "round";
  c.lineWidth = 5;
  c.strokeStyle = ink;
  const grip = -108 + lift * depth;
  // Stange
  c.fillStyle = "#d8d3e6";
  c.beginPath();
  c.rect(-6, grip, 12, -60 - grip);
  c.fill();
  c.stroke();
  // Griff
  const bar = c.createLinearGradient(0, grip - 13, 0, grip + 13);
  bar.addColorStop(0, shade(hex, 0.45));
  bar.addColorStop(0.5, hex);
  bar.addColorStop(1, shade(hex, -0.35));
  c.fillStyle = bar;
  c.beginPath();
  c.roundRect(-44, grip - 13, 88, 26, 13);
  c.fill();
  c.stroke();
  // Deckel und Kasten
  c.fillStyle = shade(hex, 0.25);
  c.beginPath();
  c.moveTo(-40, -74);
  c.lineTo(40, -74);
  c.lineTo(52, -60);
  c.lineTo(-52, -60);
  c.closePath();
  c.fill();
  c.stroke();
  const front = c.createLinearGradient(0, -60, 0, 0);
  front.addColorStop(0, hex);
  front.addColorStop(1, shade(hex, -0.4));
  c.fillStyle = front;
  c.beginPath();
  c.roundRect(-52, -60, 104, 60, [2, 2, 10, 10]);
  c.fill();
  c.stroke();
  // Schild mit Symbol
  c.fillStyle = used && depth >= 1 ? "#b9b4c6" : "#fff6dc";
  c.beginPath();
  c.arc(0, -30, 25, 0, 2 * Math.PI);
  c.fill();
  c.lineWidth = 3;
  c.stroke();
  c.translate(-17, -47);
  c.scale(34 / 24, 34 / 24);
  c.fillStyle = used && depth >= 1 ? "#6d6780" : ink;
  c.fill(symbols[look]);
  c.restore();
}
