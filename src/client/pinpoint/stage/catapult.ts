// Katapult-Treffer: eine gemeinsame Wiese, alle schießen vom selben Punkt. Gemessen wird am Einschlag (Spec 5.2).
import { demoAt, valueText, windShift } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  clamp,
  columns,
  gauge,
  grey,
  ink,
  measuring,
  mint,
  mix,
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
import { confetti, puff, sinceSettled, spray, stamp, streaks } from "./fx.ts";
import { demoPlan, replays } from "./timing.ts";

const startX = 96;
const scale = 13.5; // px je Meter, im Probelauf wie im Wettkampf
const floor = 540;
const widest = 84; // m, weiter geht das Bild nicht

function meadow({ c, left, right }: Frame) {
  const g = c.createLinearGradient(0, 0, 0, floor);
  g.addColorStop(0, "#5cc0e8");
  g.addColorStop(1, "#fff0c9");
  c.fillStyle = g;
  c.fillRect(left, -400, right - left, 1100);
  c.fillStyle = "#8cc152";
  c.beginPath();
  c.ellipse(260, floor + 20, 420, 110, 0, 0, 7);
  c.ellipse(1040, floor + 30, 520, 140, 0, 0, 7);
  c.fill();
  c.fillStyle = "#5f9e3b";
  c.fillRect(left, floor, right - left, 900);
  c.fillStyle = "#77b84a";
  c.fillRect(left, floor, right - left, 34);
}

// arm 0…1: gelöst bis gespannt
function machine(c: C, x: number, y: number, arm: number) {
  stroke(c, [[x - 34, y], [x, y - 34], [x + 34, y]], ink, 13);
  stroke(c, [[x - 34, y], [x, y - 34], [x + 34, y]], "#a5673a", 7);
  const angle = mix(-1.15, -2.75, arm);
  const tip = [x + Math.cos(angle) * 56, y - 34 + Math.sin(angle) * 56] as const;
  stroke(c, [[x, y - 34], tip], ink, 13);
  stroke(c, [[x, y - 34], tip], "#c98a52", 7);
}

function rings(c: C, x: number) {
  for (const [r, color] of [[7, paper], [4.5, alarm], [2.2, paper], [0.7, alarm]] as const) {
    c.beginPath();
    c.ellipse(x, floor + 17, r * scale, r * scale * 0.17, 0, 0, 7);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = ink;
    c.stroke();
  }
  stroke(c, [[x, floor + 17], [x, floor - 46]], ink, 5);
  c.beginPath();
  c.moveTo(x, floor - 48);
  c.lineTo(x + 34, floor - 36);
  c.lineTo(x, floor - 24);
  c.fillStyle = alarm;
  c.fill();
}

// Windsack mit Pfeil; ohne Wind hängt er.
function windsock(c: C, x: number, y: number, wind: number) {
  const way = Math.sign(wind);
  const length = 26 + Math.abs(wind) * 9;
  stroke(c, [[x, y + 70], [x, y - 8]], ink, 6);
  stroke(c, [[x, y], [x + way * length, y]], ink, 17);
  stroke(c, [[x, y], [x + way * length, y]], sun, 10);
  stroke(c, [[x + way * (length - 14), y - 16], [x + way * length, y], [x + way * (length - 14), y + 16]], ink, 13);
  stroke(c, [[x + way * (length - 14), y - 16], [x + way * length, y], [x + way * (length - 14), y + 16]], sun, 6);
}

// Bahn nach dem Anteil u der Flugzeit. `reach` ist die Weite samt Wind, `shift` der Anteil des Windes.
function flight(reach: number, shift: number, u: number) {
  const calm = reach / (1 + shift);
  return { x: startX + calm * (u + shift * u * u) * scale, y: floor - calm * (u - u * u) * scale };
}

export function catapult(): Painter {
  return (f) => {
    const { c, game, elapsed } = f;
    if (game.demo?.kind !== "catapult" || game.facts?.kind !== "catapult") return;
    meadow(f);
    const { target } = game;
    if (target === undefined) {
      const { holdMs, reach } = game.demo;
      const t = elapsed - demoAt;
      const u = clamp((t - holdMs) / demoPlan(game.demo).move);
      machine(c, startX, floor + 14, u > 0 ? 0 : clamp(t / holdMs));
      const at = flight(reach, 0, u);
      if (t >= 0 && u > 0) {
        c.beginPath();
        c.arc(at.x, at.y, 15, 0, 7);
        c.fillStyle = grey;
        c.fill();
        c.lineWidth = 4;
        c.strokeStyle = ink;
        c.stroke();
      }
      thumb(c, 900, 260, t, holdMs);
      if (u >= 1) gauge(c, [startX, floor + 62], [at.x, floor + 62], 1);
      write(c, "Windstille", 900, 170, { size: 30 });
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
    streaks(c, { left: f.left, right: f.right, top: 120, bottom: 430, drift, way: Math.sign(wind), n: 4 + Math.abs(wind) });
    windsock(c, 640, 150, wind);
    rings(c, goal);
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
          c.beginPath();
          c.arc(at.x, at.y, 22, 0, 7);
          c.fillStyle = color;
          c.fill();
          c.lineWidth = 4;
          c.strokeStyle = ink;
          c.stroke();
          f.head(s.seat, { x: at.x, y: at.y, size: 34, turn: f.calm ? 0 : u * 9 });
        } else {
          const land = Math.min(at.x, edge);
          const age = elapsed - shot.ms;
          if (!f.calm && at.x <= edge) {
            spray(c, { x: land, y: floor + 14, age, seed: s.seat * 23, tints: ["#8a5a34", "#5f9e3b", "#c49a62"], n: 14, life: 700, spread: 1.1, speed: 300, gravity: 900, size: 7 });
            puff(c, land, floor + 8, age, 700, 30, "#d9c29a");
          }
          const high = floor - 74 - (order.indexOf(s.seat) % 4) * 52;
          stroke(c, [[land, floor + 17], [land, high]], ink, 8);
          stroke(c, [[land, floor + 17], [land, high]], color, 4);
          c.beginPath();
          c.arc(land, high, 25, 0, 7);
          c.fillStyle = color;
          c.fill();
          c.lineWidth = 4;
          c.strokeStyle = ink;
          c.stroke();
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
      if (result.winner) {
        c.strokeStyle = sun;
        c.lineWidth = 6;
        c.strokeRect(x - width / 2 + 3, 564, width - 6, 152);
      }
    });
    if (game.results?.some((r) => r.bullseye)) stamp(c, goal, 252, party, f.calm, { size: 34 });
  };
}
