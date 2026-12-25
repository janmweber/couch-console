// Ziel-Bowling: waagerechte Bahnen mit einer Zielmarke. Gemessen wird an der Kugelmitte (Spec 5.2).
import { demoAt, valueText } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  backdrop,
  box,
  clamp,
  gauge,
  glow,
  grey,
  ink,
  laurel,
  measuring,
  mint,
  paper,
  resultOf,
  shade,
  shadow,
  statusOf,
  stroke,
  sun,
  thumb,
  tone,
  write,
  type C,
  type Frame,
  type Painter,
} from "./craft.ts";
import { chaos, confetti, sinceSettled, spray, stamp } from "./fx.ts";
import { demoPlan, replays } from "./timing.ts";

const startX = 222;
const scale = 34; // px je Meter, im Probelauf wie auf der Bahn
const lane = 30; // m
const top = 104;
const bottom = 640;
const nameW = 150;

const laneEnd = startX + lane * scale;
const neon = ["#ff4fa3", "#3fe0e8", "#ffd23f", "#9d6bff"] as const;

// Halle bei Schwarzlicht: Teppich mit Neonmuster und Leuchtröhren an der Wand.
function hall({ c, left, right }: Frame) {
  const width = right - left;
  c.fillStyle = shade(c, 0, 720, ["#1b1147", "#3a1a6e", "#5c2480", "#2b1358"]);
  c.fillRect(left, 0, width, 720);
  c.fillStyle = "#1b1147";
  c.fillRect(left, -400, width, 401);
  c.fillStyle = "#2b1358";
  c.fillRect(left, 719, width, 600);
  glow(c, 240, 160, 420, neon[0], 0.3);
  glow(c, 1080, 150, 460, neon[1], 0.24);
  glow(c, 660, 720, 620, neon[3], 0.34, 0.5);
  c.lineCap = "round";
  c.lineJoin = "round";
  for (let k = 0; k < 120; k++) {
    const x = left + chaos(k + 3) * width;
    const y = 96 + chaos(k + 203) * 620;
    const r = 7 + 9 * chaos(k + 403);
    c.save();
    c.translate(x, y);
    c.rotate(chaos(k + 603) * 6.3);
    c.globalAlpha = 0.42;
    c.strokeStyle = neon[k % 4];
    c.fillStyle = neon[k % 4];
    c.lineWidth = 3;
    c.beginPath();
    if (k % 5 === 0) c.arc(0, 0, r * 0.7, 0, 7);
    else if (k % 5 === 1) {
      c.moveTo(-r, r * 0.7);
      c.lineTo(0, -r);
      c.lineTo(r, r * 0.7);
      c.closePath();
    } else if (k % 5 === 2) for (let i = 0; i <= 4; i++) c.lineTo(-r * 1.6 + i * r * 0.8, i % 2 ? -r * 0.5 : r * 0.5);
    else if (k % 5 === 3) {
      c.moveTo(-r, 0);
      c.quadraticCurveTo(-r * 0.4, -r * 1.4, 0, 0);
      c.quadraticCurveTo(r * 0.4, r * 1.4, r, 0);
    } else c.arc(0, 0, 3, 0, 7);
    if (k % 5 === 4) c.fill();
    else c.stroke();
    c.restore();
  }
}

// Parkett mit Politur zwischen zwei Rinnen, an den Rändern ein Leuchtstreifen in der Platzfarbe.
function boards(c: C, y: number, h: number, light: string, seed: number) {
  const from = startX - 40;
  const wide = laneEnd - from;
  c.save();
  c.shadowColor = light;
  c.shadowBlur = 20;
  box(c, from, y + 2, wide, h - 4, 9, "#150c33");
  c.restore();
  box(c, from, y + 2, wide, h - 4, 9, shade(c, y, y + h, ["#4b3a78", "#1a1040", "#1a1040", "#33255e"]));
  for (const edge of [y + 5, y + h - 5]) stroke(c, [[from + 8, edge], [laneEnd - 8, edge]], tone(light, 0.25), 2.5);
  const inner = h - 20;
  const rows = 5;
  for (let row = 0; row < rows; row++) {
    const top = y + 10 + (inner * row) / rows;
    let x = from + 3;
    for (let k = 0; x < laneEnd - 3; k++) {
      const long = Math.min(laneEnd - 3 - x, 120 + 190 * chaos(seed * 13 + row * 7 + k));
      c.fillStyle = ["#e9b97a", "#e2ad6b", "#efc68b", "#dba25f"][Math.floor(chaos(seed * 5 + row * 11 + k * 3) * 4)];
      c.fillRect(x, top, long, inner / rows + 0.6);
      c.fillStyle = "#8c5a2a55";
      c.fillRect(x, top, long, 1.2);
      c.fillRect(x + long - 1, top, 1.4, inner / rows);
      x += long;
    }
  }
  // Glanz der Politur
  c.fillStyle = shade(c, y + 10, y + h - 10, ["#ffffff6b", "#ffffff14", "#ffffff00", "#5a2f1a4d"]);
  c.fillRect(from + 3, y + 10, wide - 6, inner);
  // Abwurflinie, dann Pfeile als Anhaltspunkt für die Geschwindigkeit, ohne Zahlen
  c.fillStyle = "#3b2467";
  c.fillRect(startX + 38, y + 10, 4, inner);
  for (let m = 5; m < lane; m += 5) {
    const x = startX + m * scale;
    const s = Math.min(8, inner * 0.14);
    c.beginPath();
    c.moveTo(x - s, y + h / 2 - s);
    c.lineTo(x + s, y + h / 2);
    c.lineTo(x - s, y + h / 2 + s);
    c.closePath();
    c.fillStyle = "#8c4a2a8c";
    c.fill();
  }
  // Prallwand am Ende
  box(c, laneEnd - 6, y + 4, 12, h - 8, 5, shade(c, laneEnd - 6, laneEnd + 6, ["#6b4fae", "#241549"], true));
}

// Zielmarke quer über die Bahn: außen Rot, innen Weiß, die Linie in der Mitte zählt.
function mark(c: C, x: number, y: number, h: number) {
  glow(c, x, y + h / 2, scale * 2.6, alarm, 0.55);
  const zone = (half: number, stops: string[]) => {
    c.fillStyle = shade(c, x - half, x + half, stops, true);
    c.fillRect(x - half, y + 10, half * 2, h - 20);
  };
  zone(scale * 0.95, ["#ff5a4f66", "#ff5a4fd9", "#ff5a4f66"]);
  zone(scale * 0.55, ["#fffaf0e6", "#ffffff", "#fffaf0e6"]);
  zone(scale * 0.24, ["#ff5a4f", "#ff7a6a", "#ff5a4f"]);
  stroke(c, [[x, y + 5], [x, y + h - 5]], ink, 6);
  stroke(c, [[x, y + 5], [x, y + h - 5]], sun, 2.5);
}

function ball(c: C, x: number, y: number, r: number, color: string, turn: number) {
  shadow(c, x + 4, y + r * 0.86, r * 1.05, r * 0.28, 0.42);
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  const skin = c.createRadialGradient(x - r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.05);
  skin.addColorStop(0, tone(color, 0.6));
  skin.addColorStop(0.45, color);
  skin.addColorStop(1, tone(color, -0.5));
  c.fillStyle = skin;
  c.fill();
  c.clip();
  // Marmorierung und Löcher drehen sich mit, der Glanz bleibt oben.
  c.translate(x, y);
  c.rotate(turn);
  c.lineCap = "round";
  for (const [a, k] of [[0.3, 0.8], [2.2, 0.62], [4.1, 0.86]] as const) {
    c.beginPath();
    c.arc(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, r * k, a, a + 1.7);
    c.strokeStyle = "#ffffff4a";
    c.lineWidth = r * 0.12;
    c.stroke();
  }
  for (const a of [0, 0.5, 1]) {
    c.beginPath();
    c.arc(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8, r * 0.1, 0, 7);
    c.fillStyle = ink;
    c.fill();
  }
  c.restore();
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.stroke();
  c.beginPath();
  c.ellipse(x - r * 0.4, y - r * 0.62, r * 0.3, r * 0.15, -0.6, 0, 7);
  c.fillStyle = "#ffffffb8";
  c.fill();
}

// Rollspuren: lang bei hohem Tempo, weg bei Stillstand.
function trail(c: C, x: number, y: number, r: number, rolled: number, pace: number) {
  for (const [dy, k] of [[-0.55, 0.7], [0, 1], [0.55, 0.8]] as const) {
    const length = Math.min(rolled, 150 * pace * k);
    if (length > 6)
      stroke(c, [[x - r - 6, y + dy * r], [x - r - 6 - length, y + dy * r]], shade(c, x - r - 6 - length, x - r - 6, ["#ffffff00", "#ffffffc0"], true), 4);
  }
}

export function bowling(): Painter {
  const scene = backdrop();
  return (f) => {
    const { c, game, elapsed } = f;
    if (game.demo?.kind !== "bowling") return;
    const { target } = game;
    if (target === undefined) {
      const { holdMs, reach } = game.demo;
      const t = elapsed - demoAt;
      const u = clamp((t - holdMs) / demoPlan(game.demo).move);
      const way = reach * (2 * u - u * u) * scale;
      scene(f, "demo", (g) => {
        hall(g);
        boards(g.c, 430, 110, "#3fe0e8", 1);
      });
      if (u > 0 && !f.calm) trail(c, startX + way, 485, 34, way, 1 - u);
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
    const party = sinceSettled(game, elapsed);
    scene(f, `${n}`, (g) => {
      hall(g);
      game.seats.forEach((s, i) => {
        boards(g.c, first + i * h, h, seatColor(s.seat), i);
        mark(g.c, goal, first + i * h, h);
      });
    });
    game.seats.forEach((s, i) => {
      const y = first + i * h;
      const middle = y + h / 2;
      const result = resultOf(game, s.seat);
      if (game.settled && result?.winner) laurel(c, 6, y + 2, laneEnd - 2, h - 4);
      f.plate(s.seat, 16, middle, nameW);
      const shot = shots?.get(s.seat);
      const u = shot ? clamp(elapsed / shot.ms) : 0;
      const reach = result?.value === undefined ? 0 : result.value + target;
      const way = reach * (2 * u - u * u);
      const x = startX + Math.min(way, lane + 0.6) * scale;
      if (shot && !f.calm) {
        if (u > 0) trail(c, x, middle, r, way * scale, 1 - u);
        spray(c, { x, y: middle + r * 0.8, age: elapsed - shot.ms, seed: s.seat * 19, tints: [paper, "#ffe9c4"], n: 8, life: 380, spread: 1.4, speed: 120, gravity: 300, size: 5 });
      }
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
      const text = valueText("bowling", result) + (game.settled ? `  +${result.points}` : "");
      const size = Math.min(34, h * 0.48);
      const far = Math.max(x + r, goal + scale) + 18;
      const near = Math.min(x - r, goal - scale) - 18;
      // Rechts vom Geschehen, wenn dort Platz ist, sonst links davon. Liegt die Kugel zu weit vorn, zwischen Kugel und Marke.
      // Der Stempel sitzt auf der anderen Seite der Marke.
      if (result.bullseye)
        stamp(c, far < 860 ? goal - 190 : goal + 150, middle, party, f.calm, { size: Math.min(30, h * 0.42), max: 220 });
      if (result.winner && !f.calm) confetti(c, x, middle, party, s.seat);
      if (far < 860) write(c, text, far, middle, { size, color, align: "left" });
      else if (near > startX + 420) write(c, text, near, middle, { size, color, align: "right" });
      else write(c, text, x + r + 18, middle - (result.value === undefined ? 0 : h * 0.16), { size, color, align: "left" });
    });
  };
}
