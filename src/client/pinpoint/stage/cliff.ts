// Klippen-Bremse: waagerechte Spuren, die Kante steht immer rechts. Gemessen wird an der Stoßstange (Spec 5.2).
import { cliffCar, cliffMargin, cliffRest, demoAt, valueText, type CliffRun } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  box,
  clamp,
  ease,
  gauge,
  grey,
  ink,
  measuring,
  mix,
  paper,
  resultOf,
  stroke,
  sun,
  write,
  type C,
  type Frame,
  type Painter,
} from "./craft.ts";
import { confetti, emit, puff, rain, sinceSettled, spray, stamp } from "./fx.ts";
import { demoPlan } from "./timing.ts";

const edgeX = 1160;
const scale = 4.9; // px je Meter, im Probelauf wie im Rennen
const zoomed = 36; // px je Meter im Foto-Finish
const top = 104;
const bottom = 640;
const carLength = 76;
const nameW = 150;
const seaY = 668;
const plungeMs = 720; // vom Kippen bis ins Wasser, im selben Takt wie der Ton
const blendMs = 120; // so lange gleitet ein Auto auf seine echte Bahn, wenn das Tippen verspätet eintraf

function sky({ c, left, right }: Frame) {
  const g = c.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, "#ff9e6b");
  g.addColorStop(0.5, "#ffcf8f");
  g.addColorStop(1, "#2f8fc4");
  c.fillStyle = g;
  c.fillRect(left, -400, right - left, 1600);
}

// Rechts unterhalb der Kante wartet das Meer.
function sea({ c, right, elapsed, calm }: Frame) {
  c.fillStyle = "#1d6fa8";
  c.fillRect(edgeX, seaY, right - edgeX, 900);
  const roll = calm ? 0 : elapsed / 500;
  for (let x = edgeX; x < right; x += 40)
    stroke(c, [[x, seaY], [x + 20, seaY - 6 - 4 * Math.sin(roll + x)], [x + 40, seaY]], "#d8f3ff", 4);
}

function road(c: C, from: number, to: number, y: number, h: number, wet: boolean, odd: boolean) {
  c.fillStyle = wet ? (odd ? "#465a78" : "#4d6382") : odd ? "#5a5568" : "#625d71";
  c.fillRect(from, y, to - from, h);
  c.fillStyle = "#ffffff30";
  for (let x = Math.ceil(from / 90) * 90; x < to - 40; x += 90) c.fillRect(x, y + h - 3, 46, 3);
  if (!wet) return;
  c.fillStyle = "#bfe0ff38";
  for (let x = Math.ceil(from / 170) * 170; x < to - 80; x += 170) c.fillRect(x + (odd ? 60 : 0), y + h * 0.72, 74, 4);
}

function cliffEdge(c: C, y: number, h: number) {
  c.fillStyle = "#7c4a34";
  c.beginPath();
  c.moveTo(edgeX, y);
  for (let k = 0; k <= 12; k++) c.lineTo(edgeX + (k % 2 ? 16 : 7), y + (h * k) / 12);
  c.lineTo(edgeX, y + h);
  c.fill();
  for (let k = 0; k * 22 < h; k++) {
    c.fillStyle = k % 2 ? paper : alarm;
    c.fillRect(edgeX - 7, y + k * 22, 7, Math.min(22, h - k * 22));
  }
}

function skidMark(c: C, from: number, to: number, y: number) {
  if (to <= from) return;
  c.fillStyle = "#15101fb0";
  c.fillRect(from, y - 3, to - from, 5);
  c.fillRect(from, y - 12, to - from, 3);
}

// Seitenansicht, x ist die Stoßstange, y der Boden unter den Rädern.
function car(c: C, x: number, y: number, color: string, { turn = 0, dive = 0, size = 1, alpha = 1 } = {}) {
  c.save();
  c.globalAlpha = alpha;
  c.translate(x - (carLength * size) / 2, y - 14 * size);
  c.rotate(turn + dive);
  c.scale(size, size);
  const half = carLength / 2;
  box(c, -half + 14, -27, 40, 22, 9, "#d9f1ff", 3);
  box(c, -half, -14, carLength, 20, 8, color, 3);
  box(c, half - 7, -9, 7, 7, 3, sun);
  for (const wheel of [-half + 17, half - 18]) {
    c.beginPath();
    c.arc(wheel, 6, 9, 0, 7);
    c.fillStyle = ink;
    c.fill();
    c.beginPath();
    c.arc(wheel, 6, 4, 0, 7);
    c.fillStyle = grey;
    c.fill();
  }
  c.restore();
}

function demo(f: Frame, v: number, skid: number, wet: boolean) {
  const { c, left, right, elapsed } = f;
  const y = 440;
  const h = 120;
  road(c, left, right, y, h, wet, false);
  const t = (elapsed - demoAt) / 1000;
  const from = 170;
  const { lead, move } = demoPlan({ kind: "cliff", v, skid });
  const drive = lead / 1000;
  const brakeAt = from + v * scale * drive;
  const k = clamp(((t - drive) * 1000) / move);
  const x = t < drive ? from + v * scale * Math.max(0, t) : brakeAt + skid * scale * (2 * k - k * k);
  const floor = y + h * 0.7;
  if (t > drive) skidMark(c, brakeAt - 12, x - 12, floor);
  if (wet && !f.calm) rain(c, left, right, 90, y + h, elapsed);
  if (!f.calm)
    emit((t - drive) * 1000, { from: 0, to: move, every: 70, life: 600 }, (age, _, at) => {
      const u = at / move;
      puff(c, brakeAt + skid * scale * (2 * u - u * u) - 88, floor - 4, age, 600, 20);
    });
  if (t >= 0) car(c, x, floor, grey, { size: 1.3, dive: k > 0 && k < 1 ? 0.05 : 0 });
  if (k >= 1) {
    gauge(c, [brakeAt, y + h + 26], [x, y + h + 26], 1);
    write(c, "Bremsweg", (brakeAt + x) / 2, y + h + 62, { size: 30 });
  }
}

export function cliff(): Painter {
  const slips = new Map<number, { offset: number; left: number }>();
  const drawn = new Map<number, number>(); // zuletzt gezeichnete Stelle in m
  return (f) => {
    const { c, game, run, elapsed, calm, left } = f;
    if (game.demo?.kind !== "cliff") return;
    const { v, skid } = game.demo;
    const wet = game.facts?.kind === "cliff" && game.facts.wet;
    sky(f);
    if (game.target === undefined) {
      drawn.clear();
      slips.clear();
      return demo(f, v, skid, wet);
    }
    const course: CliffRun = { v, skid, edge: game.target };
    const finish = game.phase === "reveal";
    const px = finish ? mix(scale, zoomed, calm ? 1 : ease(elapsed / 600)) : scale;
    const n = game.seats.length;
    const h = Math.min(120, (bottom - top) / n);
    const first = top + (bottom - top - n * h) / 2;
    const size = clamp(h / 72, 0.8, 1.3);
    const progress = measuring(game, elapsed);
    const party = calm ? -1 : sinceSettled(game, elapsed);
    sea(f);
    c.fillStyle = "#6f9a4e";
    c.fillRect(left, first - 16, edgeX - left, 16);
    c.fillStyle = "#7c4a34";
    c.fillRect(left, first + n * h, edgeX - left, 900);

    game.seats.forEach((s, i) => {
      const y = first + i * h;
      road(c, left, edgeX, y, h, wet, i % 2 === 1);
      cliffEdge(c, y, h);
      if (game.settled && resultOf(game, s.seat)?.winner) {
        c.strokeStyle = sun;
        c.lineWidth = 5;
        c.strokeRect(left - 10, y + 3, edgeX - left + 2, h - 6);
      }
    });

    if (wet && !calm) rain(c, left, f.right, 90, first + n * h, run);
    game.seats.forEach((s, i) => {
      const y = first + i * h;
      const floor = y + h * 0.76;
      f.plate(s.seat, 16, y + h / 2, nameW);
      const tap = game.taps?.find((p) => p.seat === s.seat)?.t;
      const now = cliffCar(course, tap, run);
      // Kam das Tippen mit Verspätung an, stand das Auto schon etwas zu weit rechts.
      let x = now.x;
      const before = drawn.get(s.seat);
      if (tap !== undefined && !slips.has(s.seat))
        slips.set(s.seat, { offset: before === undefined ? 0 : clamp(before - now.x, 0, v * 0.3), left: blendMs });
      const slip = slips.get(s.seat);
      if (slip && slip.left > 0) {
        x += slip.offset * (slip.left / blendMs);
        slip.left -= f.dt;
      }
      drawn.set(s.seat, now.x);

      const at = (m: number) => edgeX - (course.edge - m) * px;
      const mini = 16 + nameW + carLength * size + 34;
      const front = finish ? Math.max(mini, at(x)) : at(x);
      if (now.state === "fall") {
        const k = calm ? 1 : now.since / plungeMs;
        if (!calm)
          spray(c, { x: edgeX + 104, y: seaY, age: now.since - plungeMs, seed: s.seat * 17, tints: ["#d8f3ff", paper, "#7cc4ee"], n: 22, life: 900, spread: 0.7, speed: 420, gravity: 900, size: 9 });
        if (k < 1) {
          const drop = (seaY + 14 - floor) * (now.since / plungeMs) ** 2;
          const out = edgeX + 30 + 100 * k;
          car(c, out, floor + drop, seatColor(s.seat), { turn: k * 1.9, size });
          f.head(s.seat, { x: out - 44 * size, y: floor + drop - 38 * size, size: 40 * size * (1 - k * 0.5), turn: k * 1.9 });
        }
      } else {
        if (tap !== undefined) skidMark(c, Math.max(finish ? mini - carLength : left, at((v * tap) / 1000)) - 12, front - 12, floor);
        if (now.state === "drive" && run > 0 && !calm)
          for (const [dy, length] of [[-26, 40], [-14, 64], [-4, 30]] as const) {
            const tail = front - carLength * size - 10;
            stroke(c, [[tail, floor + dy], [tail - length, floor + dy]], "#ffffff70", 3);
          }
        if (tap !== undefined && !finish && !calm)
          emit(run, { from: tap, to: cliffRest(course, tap), every: 70, life: 600 }, (age, _, t) =>
            puff(c, at(cliffCar(course, tap, t).x) - carLength * size + 12, floor - 4, age, 600, 17 * size),
          );
        const dive = now.state === "brake" ? 0.05 : 0;
        car(c, front, floor, seatColor(s.seat), { size, dive });
        f.head(s.seat, { x: front - 43 * size, y: floor - 38 * size, size: 42 * size });
        if (front === mini && finish) write(c, "◀", mini - carLength * size - 18, floor - 14, { size: 24 });
      }

      const k = progress(s.seat);
      const result = resultOf(game, s.seat);
      if (!k || !result) return;
      const text = valueText("cliff", result) + (game.settled ? `  +${result.points}` : "");
      const middle = y + h / 2;
      const letters = { size: Math.min(36, h * 0.5), color: result.bust ? alarm : result.bullseye ? sun : paper };
      if (result.bust) return write(c, valueText("cliff", result), edgeX - 24, middle, { ...letters, align: "right" });
      const gap = cliffMargin(course, tap ?? 0) * px;
      gauge(c, [front, floor - 8], [edgeX, floor - 8], k);
      if (gap > 420) write(c, text, (front + edgeX) / 2, middle - 12, letters);
      else write(c, text, front - carLength * size - 20, middle, { ...letters, align: "right" });
      const tail = front - carLength * size - 40;
      if (result.bullseye) stamp(c, tail - 390, middle, sinceSettled(game, elapsed), calm, { size: Math.min(32, h * 0.42) });
      if (result.winner) confetti(c, tail, middle, party, s.seat);
    });
  };
}
