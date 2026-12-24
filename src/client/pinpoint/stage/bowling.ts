// Ziel-Bowling: waagerechte Bahnen mit einer Zielmarke. Gemessen wird an der Kugelmitte (Spec 5.2).
import { demoAt, valueText } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  clamp,
  gauge,
  grey,
  ink,
  measuring,
  mint,
  paper,
  resultOf,
  statusOf,
  stroke,
  sun,
  thumb,
  write,
  type C,
  type Frame,
  type Painter,
} from "./craft.ts";
import { demoPlan, replays } from "./timing.ts";

const startX = 222;
const scale = 34; // px je Meter, im Probelauf wie auf der Bahn
const lane = 30; // m
const top = 104;
const bottom = 640;
const nameW = 150;

function hall({ c, left, right }: Frame) {
  const g = c.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, "#3b2a6b");
  g.addColorStop(1, "#7a3b86");
  c.fillStyle = g;
  c.fillRect(left, -400, right - left, 1600);
}

function boards(c: C, y: number, h: number, odd: boolean) {
  const end = startX + lane * scale;
  c.fillStyle = "#2a1c4f";
  c.fillRect(startX - 40, y + 2, end - startX + 40, h - 4);
  c.fillStyle = odd ? "#e2ae6c" : "#ebbd7f";
  c.fillRect(startX - 40, y + 8, end - startX + 40, h - 16);
  c.fillStyle = "#b67f4238";
  for (let k = 1; k < 4; k++) c.fillRect(startX - 40, y + 8 + ((h - 16) * k) / 4, end - startX + 40, 2);
  // Pfeile als Anhaltspunkt für die Geschwindigkeit, ohne Zahlen
  for (let m = 5; m < lane; m += 5) stroke(c, [[startX + m * scale - 6, y + h / 2 - 6], [startX + m * scale, y + h / 2], [startX + m * scale - 6, y + h / 2 + 6]], "#8c5a2a70", 3);
}

function mark(c: C, x: number, y: number, h: number) {
  c.fillStyle = "#ff5a4f60";
  c.fillRect(x - scale * 0.9, y + 8, scale * 1.8, h - 16);
  c.fillStyle = "#ffffffa0";
  c.fillRect(x - scale * 0.3, y + 8, scale * 0.6, h - 16);
  stroke(c, [[x, y + 6], [x, y + h - 6]], alarm, 4);
}

function ball(c: C, x: number, y: number, r: number, color: string, turn: number) {
  c.fillStyle = "#00000040";
  c.beginPath();
  c.ellipse(x + 3, y + r * 0.85, r, r * 0.3, 0, 0, 7);
  c.fill();
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();
  c.fillStyle = ink;
  for (const a of [0, 0.7, 1.4]) {
    c.beginPath();
    c.arc(x + Math.cos(turn + a) * r * 0.72, y + Math.sin(turn + a) * r * 0.72, r * 0.11, 0, 7);
    c.fill();
  }
}

export function bowling(): Painter {
  return (f) => {
    const { c, game, elapsed } = f;
    if (game.demo?.kind !== "bowling") return;
    hall(f);
    const { target } = game;
    if (target === undefined) {
      const { holdMs, reach } = game.demo;
      const t = elapsed - demoAt;
      const u = clamp((t - holdMs) / demoPlan(game.demo).move);
      const way = reach * (2 * u - u * u) * scale;
      boards(c, 430, 110, false);
      ball(c, startX + way, 485, 34, grey, way / 34);
      thumb(c, 900, 260, t, holdMs);
      if (u >= 1) gauge(c, [startX, 566], [startX + way, 566], 1);
      return;
    }
    const finish = game.phase === "reveal";
    const n = game.seats.length;
    const h = Math.min(112, (bottom - top) / n);
    const first = top + (bottom - top - n * h) / 2;
    const r = Math.min(36, h * 0.38);
    const goal = startX + target * scale;
    const shots = finish ? replays(game) : undefined;
    const progress = measuring(game, elapsed);
    game.seats.forEach((s, i) => {
      const y = first + i * h;
      const middle = y + h / 2;
      const result = resultOf(game, s.seat);
      boards(c, y, h, i % 2 === 1);
      mark(c, goal, y, h);
      if (game.settled && result?.winner) {
        c.strokeStyle = sun;
        c.lineWidth = 5;
        c.strokeRect(6, y + 3, startX + lane * scale - 4, h - 6);
      }
      f.plate(s.seat, 16, middle, nameW);
      const shot = shots?.get(s.seat);
      const u = shot ? clamp(elapsed / shot.ms) : 0;
      const reach = result?.value === undefined ? 0 : result.value + target;
      const way = reach * (2 * u - u * u);
      const x = startX + Math.min(way, lane + 0.6) * scale;
      ball(c, x, middle, r, seatColor(s.seat), (way * scale) / r);
      f.head(s.seat, { x, y: middle, size: r * 1.45 });
      if (way > lane + 0.6) write(c, "▶", x - r - 10, middle, { size: 26, align: "right" });
      if (!finish) {
        write(c, statusOf(s), startX + r + 22, middle, { size: 26, align: "left", color: s.done ? mint : paper });
        return;
      }
      const k = progress(s.seat);
      if (!k || !result) return;
      const color = result.bullseye ? sun : result.value === undefined ? alarm : paper;
      if (result.value !== undefined) gauge(c, [x, middle + r * 0.7], [goal, middle + r * 0.7], k);
      const text =
        (result.bullseye && game.settled ? "Punktlandung!  " : "") +
        valueText("bowling", result) +
        (game.settled ? `  +${result.points}` : "");
      const size = Math.min(34, h * 0.48);
      const far = Math.max(x + r, goal + scale) + 18;
      // Rechts vom Geschehen, wenn dort Platz ist, sonst links davon.
      if (far < 860) write(c, text, far, middle, { size, color, align: "left" });
      else write(c, text, Math.min(x - r, goal - scale) - 18, middle, { size, color, align: "right" });
    });
  };
}
