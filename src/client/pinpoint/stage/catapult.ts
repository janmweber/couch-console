// Katapult-Treffer: eine gemeinsame Wiese, alle schießen vom selben Punkt. Gemessen wird am Einschlag (Spec 5.2).
import { demoAt, valueText, windShift } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  backdrop,
  box,
  clamp,
  cloud,
  columns,
  gauge,
  glow,
  grey,
  ink,
  laurel,
  measuring,
  mint,
  mix,
  paper,
  resultOf,
  ridge,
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
import { chaos, confetti, puff, sinceSettled, spray, stamp, streaks } from "./fx.ts";
import { demoPlan, replays } from "./timing.ts";

const startX = 96;
const scale = 13.5; // px je Meter, im Probelauf wie im Wettkampf
const floor = 540;
const widest = 84; // m, weiter geht das Bild nicht

const fence = 574; // Oberkante der Bretterwand, davor stehen Köpfe und Werte

function pennant(c: C, x: number, y: number, color: string, k = 1) {
  stroke(c, [[x, y], [x, y - 26 * k]], ink, 2.5);
  c.beginPath();
  c.moveTo(x, y - 26 * k);
  c.lineTo(x + 18 * k, y - 20 * k);
  c.lineTo(x, y - 14 * k);
  c.fillStyle = color;
  c.fill();
}

// Burg im Dunst, nur in Umrissen
function castle(c: C, x: number, y: number) {
  const stone = shade(c, y - 130, y, ["#8f96bd", "#b9b6cf", "#d8cdd0"]);
  const tower = (at: number, w: number, h: number, roof?: string) => {
    c.fillStyle = stone;
    c.fillRect(x + at, y - h, w, h);
    c.fillStyle = "#5e628c30";
    c.fillRect(x + at + w * 0.62, y - h, w * 0.38, h);
    if (roof) {
      c.beginPath();
      c.moveTo(x + at - 5, y - h);
      c.lineTo(x + at + w / 2, y - h - w * 1.35);
      c.lineTo(x + at + w + 5, y - h);
      c.fillStyle = roof;
      c.fill();
      pennant(c, x + at + w / 2, y - h - w * 1.3, "#ff7a6a", 0.8);
    } else for (let k = 0; k < 3; k++) c.fillRect(x + at + (k * w) / 2.6, y - h - 7, w / 5, 8);
    c.fillStyle = "#5e628cb0";
    c.beginPath();
    c.roundRect(x + at + w / 2 - 3, y - h + 14, 6, 13, [3, 3, 0, 0]);
    c.fill();
  };
  tower(26, 108, 48);
  tower(0, 32, 84, "#8f6aa8");
  tower(60, 38, 108, "#7a5c9c");
  tower(126, 30, 72, "#8f6aa8");
}

function tent(c: C, x: number, y: number, r: number, color: string) {
  shadow(c, x, y + 2, r * 1.2, r * 0.18, 0.2);
  for (let k = 0; k < 6; k++) {
    c.beginPath();
    c.moveTo(x, y - r * 1.5);
    c.lineTo(x - r + (k * r) / 3, y - r * 0.72);
    c.lineTo(x - r + (k * r) / 3, y);
    c.lineTo(x - r + ((k + 1) * r) / 3, y);
    c.lineTo(x - r + ((k + 1) * r) / 3, y - r * 0.72);
    c.closePath();
    c.fillStyle = k % 2 ? "#fff6e6" : color;
    c.fill();
  }
  c.fillStyle = shade(c, x - r, x + r, ["#ffffff30", "#ffffff00", "#1d163338"], true);
  c.fillRect(x - r, y - r * 0.72, 2 * r, r * 0.72);
  pennant(c, x, y - r * 1.45, sun, 0.8);
}

// Turnierwiese vor der Burg
function meadow({ c, left, right }: Frame) {
  const width = right - left;
  c.fillStyle = shade(c, 0, floor, ["#3f9ddb", "#8fd3f0", "#fdeec4"]);
  c.fillRect(left, 0, width, floor);
  c.fillStyle = "#3f9ddb";
  c.fillRect(left, -400, width, 401);
  glow(c, 980, 190, 420, "#fff3bd", 0.75);
  for (const [x, y, r, a] of [[90, 190, 36, 0.95], [330, 140, 30, 0.8], [560, 262, 32, 0.6], [800, 150, 44, 0.95], [1150, 240, 48, 0.9]] as const)
    cloud(c, x, y, r, "#ffffff", "#c4e2f2", a);
  ridge(c, left, right, 470, 110, 0.6, shade(c, 340, 470, ["#8fb4d8", "#cfe3e4"]), 24);
  ridge(c, left, right, 492, 74, 5.2, shade(c, 410, 492, ["#7fb99a", "#a9d392"]));
  castle(c, 390, 452);
  ridge(c, left, right, 520, 62, 2.6, shade(c, 450, 530, ["#a5d567", "#74b552"]));
  for (let k = 0; k < 26; k++) {
    const x = left + chaos(k + 9) * width;
    const y = 502 + 24 * chaos(k + 59);
    const r = 9 + 8 * chaos(k + 29);
    box(c, x - 2, y - 4, 4, 8, 1, "#6b4430");
    c.beginPath();
    c.arc(x, y - r, r, 0, 7);
    c.arc(x - r * 0.7, y - r * 0.55, r * 0.7, 0, 7);
    c.arc(x + r * 0.7, y - r * 0.55, r * 0.7, 0, 7);
    c.fillStyle = shade(c, y - r * 2, y, ["#79bd55", "#377a48"]);
    c.fill();
  }
  // Wiese mit Mähstreifen
  c.fillStyle = shade(c, floor - 4, fence, ["#9bd45c", "#6fb046"]);
  c.fillRect(left, floor - 4, width, 900);
  for (let x = Math.floor(left / 108) * 108; x < right + 60; x += 108) {
    c.beginPath();
    c.moveTo(640 + (x - 640) * 0.94, floor - 4);
    c.lineTo(640 + (x + 54 - 640) * 0.94, floor - 4);
    c.lineTo(x + 54, fence + 10);
    c.lineTo(x, fence + 10);
    c.fillStyle = "#ffffff1f";
    c.fill();
  }
  c.fillStyle = "#c9ec87";
  c.fillRect(left, floor - 4, width, 3);
  tent(c, 300, floor + 1, 30, "#ff6b78");
  tent(c, 1218, floor + 1, 34, "#5aa7ff");
}

// Bretterwand am unteren Rand: ruhiger, dunkler Grund für Köpfe, Werte und Namen
function planks({ c, left, right }: Frame) {
  for (let x = Math.floor(left / 46) * 46, k = 0; x < right; x += 46, k++) {
    const y = fence + 4 * chaos(k + 3);
    c.beginPath();
    c.moveTo(x + 1, 1600);
    c.lineTo(x + 1, y + 9);
    c.lineTo(x + 23, y);
    c.lineTo(x + 45, y + 9);
    c.lineTo(x + 45, 1600);
    const tint = ["#7d4a35", "#744331", "#84503a"][k % 3];
    c.fillStyle = shade(c, fence, 720, [tone(tint, 0.12), tint, tone(tint, -0.45)]);
    c.fill();
    c.lineWidth = 2.5;
    c.strokeStyle = "#3b1f27";
    c.stroke();
    stroke(c, [[x + 12, y + 26], [x + 13, y + 80 + 40 * chaos(k + 8)]], "#3b1f2738", 2);
  }
  c.fillStyle = "#3b1f2766";
  c.fillRect(left, 653, right - left, 6);
}

// arm 0…1: gelöst bis gespannt
function machine(c: C, x: number, y: number, arm: number) {
  const beam = (points: readonly (readonly [number, number])[], tint: string, width: number) => {
    stroke(c, points, ink, width + 6);
    stroke(c, points, tint, width);
    stroke(c, points.map(([px, py]) => [px - 1.5, py - 1.5] as const), "#ffffff3d", Math.max(1.5, width * 0.25));
  };
  shadow(c, x, y + 9, 62, 9, 0.32);
  beam([[x - 46, y - 6], [x + 44, y - 6]], "#8a5230", 9);
  beam([[x - 30, y - 8], [x, y - 46], [x + 30, y - 8]], "#a5673a", 8);
  const angle = mix(-1.15, -2.75, arm);
  const tip = [x + Math.cos(angle) * 66, y - 44 + Math.sin(angle) * 66] as const;
  const butt = [x - Math.cos(angle) * 22, y - 44 - Math.sin(angle) * 22] as const;
  if (arm > 0.05) stroke(c, [tip, [x - 44, y - 8]], "#f0dcb0", 2.5);
  beam([butt, tip], "#c98a52", 7);
  // Gegengewicht und Löffel
  box(c, butt[0] - 11, butt[1] - 8, 22, 20, 5, shade(c, butt[1] - 8, butt[1] + 12, ["#b9b4c9", "#6d6786"]), 3);
  c.beginPath();
  c.arc(tip[0], tip[1], 11, angle - 0.2, angle + Math.PI + 0.2);
  c.fillStyle = "#8a5230";
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();
  for (const at of [x - 36, x + 34]) {
    c.beginPath();
    c.arc(at, y, 13, 0, 7);
    c.fillStyle = "#b9763f";
    c.fill();
    c.lineWidth = 4;
    c.stroke();
    for (const a of [0, 1.05, 2.1]) stroke(c, [[at - Math.cos(a) * 10, y - Math.sin(a) * 10], [at + Math.cos(a) * 10, y + Math.sin(a) * 10]], "#5c3422", 2.5);
    c.beginPath();
    c.arc(at, y, 4, 0, 7);
    c.fillStyle = sun;
    c.fill();
  }
}

function rings(c: C, x: number) {
  shadow(c, x, floor + 19, 7.5 * scale, 7.5 * scale * 0.17, 0.25);
  for (const [r, from, to] of [[7, "#ffffff", "#d9d3e6"], [5, "#ff7a6a", "#d93b45"], [3, "#ffffff", "#e6e0ee"], [1.2, "#ffe27a", "#f0a11d"]] as const) {
    c.beginPath();
    c.ellipse(x, floor + 17, r * scale, r * scale * 0.17, 0, 0, 7);
    c.fillStyle = shade(c, floor + 17 - r * 2.3, floor + 17 + r * 2.3, [from, to]);
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = "#1d1633a0";
    c.stroke();
  }
  // Flagge in der Mitte
  stroke(c, [[x, floor + 17], [x, floor - 54]], ink, 7);
  stroke(c, [[x, floor + 16], [x, floor - 53]], "#fff6df", 3);
  c.beginPath();
  c.moveTo(x + 2, floor - 54);
  c.quadraticCurveTo(x + 18, floor - 60, x + 40, floor - 44);
  c.quadraticCurveTo(x + 20, floor - 40, x + 2, floor - 27);
  c.closePath();
  c.fillStyle = shade(c, x, x + 40, ["#ff7a6a", "#d93b45"], true);
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();
}

// Windsack am Mast. Er steht waagerecht in Windrichtung und ist umso länger, je stärker es bläst.
function windsock(c: C, x: number, y: number, wind: number) {
  const way = Math.sign(wind);
  const length = 34 + Math.abs(wind) * 11;
  stroke(c, [[x, floor + 2], [x, y - 14]], ink, 8);
  stroke(c, [[x, floor + 1], [x, y - 13]], "#e9e3f2", 4);
  c.beginPath();
  c.arc(x, y - 17, 6, 0, 7);
  c.fillStyle = sun;
  c.fill();
  c.lineWidth = 2.5;
  c.strokeStyle = ink;
  c.stroke();
  const half = (k: number) => 17 - 8 * k; // läuft zum Ende hin zu
  for (let k = 0; k < 5; k++) {
    const [a, b] = [k / 5, (k + 1) / 5];
    c.beginPath();
    c.moveTo(x + way * (4 + a * length), y - half(a));
    c.lineTo(x + way * (4 + b * length), y - half(b) + 1);
    c.lineTo(x + way * (4 + b * length), y + half(b) + 3);
    c.lineTo(x + way * (4 + a * length), y + half(a) + 2);
    c.closePath();
    c.fillStyle = shade(c, y - 17, y + 19, k % 2 ? ["#ffffff", "#cfc8dd"] : ["#ff8b6a", "#d9423f"]);
    c.fill();
    c.lineWidth = 3;
    c.strokeStyle = ink;
    c.stroke();
  }
}

// Kopf in einer Kapsel, unten mit Spitze: Hier ist der Schuss eingeschlagen.
function pin(c: C, x: number, y: number, high: number, color: string) {
  stroke(c, [[x, y], [x, high]], ink, 8);
  stroke(c, [[x, y], [x, high]], tone(color, 0.25), 4);
  c.beginPath();
  c.arc(x, high, 26, 0, 7);
  c.fillStyle = shade(c, high - 26, high + 26, [tone(color, 0.5), color, tone(color, -0.3)]);
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.stroke();
  c.beginPath();
  c.arc(x, high, 21.5, 0, 7);
  c.lineWidth = 2;
  c.strokeStyle = "#ffffff66";
  c.stroke();
}

function shell(c: C, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, r, 0, 7);
  c.fillStyle = shade(c, y - r, y + r, [tone(color, 0.5), color, tone(color, -0.35)]);
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.stroke();
}

// Bahn nach dem Anteil u der Flugzeit. `reach` ist die Weite samt Wind, `shift` der Anteil des Windes.
function flight(reach: number, shift: number, u: number) {
  const calm = reach / (1 + shift);
  return { x: startX + calm * (u + shift * u * u) * scale, y: floor - calm * (u - u * u) * scale };
}

export function catapult(): Painter {
  const scene = backdrop();
  return (f) => {
    const { c, game, elapsed } = f;
    if (game.demo?.kind !== "catapult" || game.facts?.kind !== "catapult") return;
    const { target } = game;
    if (target === undefined) {
      scene(f, "demo", (g) => {
        meadow(g);
        planks(g);
      });
      const { holdMs, reach } = game.demo;
      const t = elapsed - demoAt;
      const u = clamp((t - holdMs) / demoPlan(game.demo).move);
      machine(c, startX, floor + 14, u > 0 ? 0 : clamp(t / holdMs));
      const at = flight(reach, 0, u);
      if (t >= 0 && u > 0) {
        shell(c, at.x, at.y, 15, "#a9a6b8");
      }
      thumb(c, 900, 260, t, holdMs);
      if (u >= 1) gauge(c, [startX, floor + 72], [at.x, floor + 72], 1);
      write(c, "Windstille", 900, 142, { size: 30 });
      return;
    }
    const { wind } = game.facts;
    const shift = windShift(wind);
    const finish = game.phase === "reveal";
    const goal = startX + target * scale;
    const n = game.seats.length;
    const { width, at: column } = columns(n);
    // Solange gehalten wird, steht der Wind im Bild still: Bewegung wäre eine Stoppuhr (Spec 3.4).
    const drift = finish && !f.calm ? (wind * elapsed) / 22 : 0;
    scene(f, `${target}/${wind}`, (g) => {
      meadow(g);
      windsock(g.c, 214, 236, wind);
      rings(g.c, goal);
      planks(g);
    });
    streaks(c, { left: f.left, right: f.right, top: 120, bottom: 430, drift, way: Math.sign(wind), n: 4 + Math.abs(wind) });
    const shots = finish ? replays(game) : undefined;
    machine(c, startX, floor + 14, finish ? 0 : 0.35);
    const progress = measuring(game, elapsed);
    const party = sinceSettled(game, elapsed);
    // Nah beieinander liegende Einschläge bekommen Fähnchen verschiedener Höhe.
    const order = [...(game.results ?? [])].sort((a, b) => (a.value ?? 0) - (b.value ?? 0)).map((r) => r.seat);

    game.seats.forEach((s, i) => {
      const x = column(i);
      const color = seatColor(s.seat);
      const result = resultOf(game, s.seat);
      if (game.settled && result?.winner) laurel(c, x - width / 2 + 3, 566, width - 6, 151);
      f.plate(s.seat, x - width / 2 + 6, 686, width - 12);
      if (!finish) {
        f.head(s.seat, { x, y: 594, size: 48 });
        write(c, statusOf(s), x, 632, { size: 26, color: s.done ? mint : paper, max: width - 10 });
        return;
      }
      const shot = shots?.get(s.seat);
      const k = progress(s.seat);
      if (shot && result?.value !== undefined) {
        const u = clamp(elapsed / shot.ms);
        const at = flight(result.value + target, shift, u);
        const edge = startX + widest * scale;
        if (u < 1) {
          // Gestrichelte Flugbahn hinter dem Geschoss
          for (let back = 0.03; back < 0.3 && u - back > 0; back += 0.03) {
            const dot = flight(result.value + target, shift, u - back);
            c.beginPath();
            c.arc(dot.x, dot.y, 6 * (1 - back / 0.3) + 1, 0, 7);
            c.fillStyle = color;
            c.fill();
          }
          shell(c, at.x, at.y, 22, color);
          f.head(s.seat, { x: at.x, y: at.y, size: 34, turn: f.calm ? 0 : u * 9 });
        } else {
          const land = Math.min(at.x, edge);
          const age = elapsed - shot.ms;
          if (!f.calm && at.x <= edge) {
            spray(c, { x: land, y: floor + 14, age, seed: s.seat * 23, tints: ["#8a5a34", "#5f9e3b", "#c49a62"], n: 14, life: 700, spread: 1.1, speed: 300, gravity: 900, size: 7 });
            puff(c, land, floor + 8, age, 700, 30, "#d9c29a");
          }
          const high = floor - 74 - (order.indexOf(s.seat) % 4) * 52;
          pin(c, land, floor + 17, high, color);
          f.head(s.seat, { x: land, y: high, size: 38 });
          if (at.x > edge) write(c, "▶", land + 42, high, { size: 26 });
          if (k > 0 && k < 1) gauge(c, [land, floor + 17], [goal, floor + 17], k);
        }
      } else f.head(s.seat, { x: startX, y: floor - 60, size: 34 });
      if (!k || !result) return;
      const tone = result.bullseye ? sun : result.value === undefined ? alarm : paper;
      // Schmale Spalten: „78 cm“ und „zu weit“ untereinander, sonst stoßen die Werte der Nachbarn aneinander.
      const text = valueText("catapult", result);
      const narrow = width < 200;
      if (narrow) {
        const [first, second = ""] = text.split(/ (?=zu )|(?<=^\p{L}+) /u);
        write(c, first, x, 617, { size: 27, color: tone, max: width - 16 });
        write(c, second, x, 642, { size: 22, color: tone, max: width - 16 });
      } else write(c, text, x, 632, { size: 28, color: tone, max: width - 16 });
      if (!game.settled) return;
      write(c, `+${result.points}`, x, narrow ? 590 : 596, { size: 30, color: result.winner ? sun : paper, max: width - 8 });
      if (result.winner && !f.calm) confetti(c, x, 580, party, s.seat);
    });
    if (game.results?.some((r) => r.bullseye)) stamp(c, goal, 252, party, f.calm, { size: 34 });
  };
}
