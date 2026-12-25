// Klippen-Bremse: waagerechte Spuren, die Kante steht immer rechts. Gemessen wird an der Stoßstange (Spec 5.2).
import { cliffCar, cliffMargin, cliffRest, demoAt, valueText, type CliffRun } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  backdrop,
  box,
  clamp,
  cloud,
  ease,
  gauge,
  glow,
  grey,
  ink,
  laurel,
  measuring,
  mix,
  paper,
  resultOf,
  ridge,
  shade,
  shadow,
  stroke,
  sun,
  tone,
  write,
  type C,
  type Frame,
  type Painter,
} from "./craft.ts";
import { chaos, confetti, emit, puff, rain, sinceSettled, spray, stamp } from "./fx.ts";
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

const horizon = 430;

// Abendhimmel über dem Meer. Bei Nässe zieht es zu.
function coast({ c, left, right }: Frame, wet: boolean, open = false) {
  const width = right - left;
  c.fillStyle = shade(c, 0, horizon, wet ? ["#27304f", "#566a8c", "#a9bccb"] : ["#4a2c74", "#d4587d", "#ff9a62", "#ffdc9a"]);
  c.fillRect(left, 0, width, 720);
  c.fillStyle = wet ? "#27304f" : "#4a2c74";
  c.fillRect(left, -400, width, 401);
  const sunX = 1214;
  const light = wet ? "#dfe9f2" : "#fff0b8";
  glow(c, sunX, 330, wet ? 190 : 380, wet ? "#dfe9f2" : "#ffd98a", wet ? 0.45 : 0.85);
  if (!wet) {
    c.beginPath();
    c.arc(sunX, 330, 44, 0, 7);
    c.fillStyle = shade(c, 286, 374, ["#fffbe0", "#ffd26b"]);
    c.fill();
  }
  const [bright, dim] = wet ? ["#8c9db5", "#5d6f8c"] : ["#ffc9a8", "#e2799a"];
  for (const [x, y, r] of [[120, 178, 40], [430, 150, 28], [720, 196, 44], [1010, 146, 30], [1236, 210, 26]] as const)
    cloud(c, x, y, r, bright, dim, 0.9);
  // Landzungen am Horizont
  ridge(c, left, open ? right : 1168, horizon - 40, 90, 2.1, wet ? "#6d809c" : "#b0567f", 10);
  ridge(c, left, open ? right : 1130, horizon, 110, 4.4, wet ? "#4d607d" : "#7c3d74", 16);
  // Offenes Meer mit der Sonnenbahn
  c.fillStyle = shade(c, horizon, 720, wet ? ["#7f98ad", "#3a5876", "#213a5a"] : ["#f7a06f", "#7a6fa8", "#1f6fa6", "#154d86"]);
  c.fillRect(left, horizon, width, 900);
  for (let k = 0; k < 26; k++) {
    const y = horizon + 5 + (k * k) / 3.1;
    const half = 7 + k * 1.6 + 12 * chaos(k + 5);
    c.globalAlpha = 0.65 - k * 0.02;
    box(c, sunX - half + (chaos(k) - 0.5) * 20, y, half * 2, 2 + k * 0.12, 2, light);
  }
  c.globalAlpha = 1;
}

// Vorn schlagen die Wellen an den Fels.
function sea({ c, right, elapsed, calm }: Frame, wet: boolean) {
  const roll = calm ? 0 : elapsed / 620;
  for (const [dy, color, foam, k] of [[-16, "#2f86bd", "#ffffff66", 1], [0, "#1d6fa8", "#eefaff", 1.5], [18, "#15568c", "#ffffff40", 0.8]] as const) {
    const line = (x: number) => seaY + dy + 5 * Math.sin(x / 17 + roll * k + dy) + 2 * Math.sin(x / 7 - roll);
    c.beginPath();
    c.moveTo(edgeX - 4, 1600);
    for (let x = edgeX - 4; x <= right + 6; x += 6) c.lineTo(x, line(x));
    c.lineTo(right + 6, 1600);
    c.fillStyle = wet ? tone(color, -0.25) : color;
    c.fill();
    c.beginPath();
    for (let x = edgeX - 4; x <= right + 6; x += 6) c.lineTo(x, line(x));
    c.strokeStyle = foam;
    c.lineWidth = 3;
    c.stroke();
  }
}

function tuft(c: C, x: number, y: number, k: number, color: string) {
  for (const [dx, h] of [[-5, 9], [0, 14], [5, 8]] as const) stroke(c, [[x + dx * 0.4, y], [x + dx, y - h * k]], color, 2.5);
}

function flower(c: C, x: number, y: number, color: string) {
  stroke(c, [[x, y], [x, y - 9]], "#3f7a35", 2);
  c.beginPath();
  c.arc(x, y - 11, 4, 0, 7);
  c.fillStyle = color;
  c.fill();
  c.beginPath();
  c.arc(x, y - 11, 1.6, 0, 7);
  c.fillStyle = "#fff6cf";
  c.fill();
}

// Asphalt mit Körnung, Mittelstreifen und einem Rand nach außen.
function road(c: C, from: number, to: number, y: number, h: number, wet: boolean, odd: boolean) {
  const base = wet ? (odd ? "#3f5271" : "#475b7c") : odd ? "#565069" : "#5f5973";
  c.fillStyle = shade(c, y, y + h, [tone(base, 0.1), base, tone(base, -0.22)]);
  c.fillRect(from, y, to - from, h);
  for (let k = 0; k < ((to - from) * h) / 1100; k++) {
    c.fillStyle = k % 2 ? "#ffffff14" : "#0000001f";
    c.fillRect(from + chaos(k + y) * (to - from), y + chaos(k + y + 77) * h, 2.5, 2);
  }
  if (!wet) return;
  // Pfützen spiegeln den Himmel.
  for (let x = Math.ceil(from / 210) * 210, k = 0; x < to - 100; x += 210, k++) {
    c.beginPath();
    c.ellipse(x + 90 * chaos(k + y), y + h * (0.62 + 0.2 * chaos(k + y + 9)), 34 + 26 * chaos(k + 3), Math.min(6, h * 0.08), 0, 0, 7);
    c.fillStyle = shade(c, y + h * 0.55, y + h * 0.9, ["#d5e8f59c", "#8fb2cf52"]);
    c.fill();
  }
}

function dashes(c: C, from: number, to: number, y: number) {
  for (let x = Math.ceil(from / 90) * 90; x < to - 40; x += 90) box(c, x, y - 2, 48, 4, 2, "#fff6dfa8");
}

// Die Felswand rechts neben allen Bahnen, von der Sonne angestrahlt.
function rock(c: C, from: number, to: number) {
  const out = (y: number) => 12 + 9 * chaos(Math.round(y / 26)) + ((y - from) / Math.max(1, to - from)) * 10;
  c.beginPath();
  c.moveTo(edgeX - 1, from);
  for (let y = from; y <= to; y += 26) c.lineTo(edgeX + out(y), y);
  c.lineTo(edgeX + out(to), to + 400);
  c.lineTo(edgeX - 1, to + 400);
  c.fillStyle = shade(c, edgeX, edgeX + 32, ["#7a4632", "#b36a45", "#e59a63"], true);
  c.fill();
  for (let y = from + 13, k = 0; y < to + 90; y += 26, k++)
    stroke(c, [[edgeX + 3, y], [edgeX + out(y) - 4, y + 7 * (chaos(k) - 0.3)]], "#5c2f2560", 3);
}

// Boden, auf dem die Bahnen liegen: oben Wiese, unten der aufgeschnittene Fels.
function plateau({ c, left }: Frame, first: number, last: number) {
  // Büsche und Kiefern hinter der Straße
  for (let x = Math.floor(left / 74) * 74, k = 0; x < edgeX - 30; x += 74, k++) {
    const at = x + 40 * chaos(k + 1);
    if (at > edgeX - 40) break;
    const high = 26 + 26 * chaos(k + 11);
    if (chaos(k + 21) > 0.45) {
      stroke(c, [[at, first - 16], [at, first - 16 - high * 0.5]], "#4a2c33", 5);
      for (const [dy, w] of [[0.25, 17], [0.6, 13], [0.95, 8]] as const) {
        c.beginPath();
        c.moveTo(at - w, first - 16 - high * dy);
        c.lineTo(at, first - 16 - high * (dy + 0.6));
        c.lineTo(at + w, first - 16 - high * dy);
        c.fillStyle = shade(c, at - w, at + w, ["#24503f", "#4c8a50"], true);
        c.fill();
      }
    } else {
      c.beginPath();
      for (const [dx, r] of [[-12, 10], [0, 14], [13, 11]] as const) c.arc(at + dx, first - 18, r, Math.PI, 0);
      c.fillStyle = shade(c, first - 34, first - 14, ["#6fae55", "#356b3f"]);
      c.fill();
    }
  }
  c.fillStyle = shade(c, first - 20, first, ["#9ccf62", "#5b9246"]);
  c.fillRect(left, first - 20, edgeX - left, 20);
  c.fillStyle = shade(c, last, 720, ["#a2613f", "#7c4531", "#4d2a2a"]);
  c.fillRect(left, last, edgeX - left, 900);
  for (const [dy, color] of [[26, "#c78558"], [52, "#5f3328"], [70, "#b77349"]] as const) {
    c.beginPath();
    for (let x = left; x <= edgeX; x += 40) c.lineTo(x, last + dy + 5 * Math.sin(x / 90 + dy));
    c.strokeStyle = color + "90";
    c.lineWidth = 6;
    c.stroke();
  }
  for (let k = 0; k < 34; k++) {
    const x = left + chaos(k + 60) * (edgeX - left - 30) + 10;
    const y = last + 24 + chaos(k + 90) * 60;
    c.beginPath();
    c.ellipse(x, y, 5 + 9 * chaos(k + 30), 4 + 4 * chaos(k + 40), 0, 0, 7);
    c.fillStyle = k % 2 ? "#d79a6c66" : "#3f222466";
    c.fill();
  }
  // Grasnarbe über dem Fels
  c.beginPath();
  c.moveTo(left, last);
  for (let x = left, k = 0; x < edgeX; x += 16, k++) c.quadraticCurveTo(x + 8, last + 15 + 9 * chaos(k + 8), Math.min(edgeX, x + 16), last + 7);
  c.lineTo(edgeX, last);
  c.fillStyle = shade(c, last, last + 18, ["#8cc458", "#4f8740"]);
  c.fill();
  for (let k = 0; k < 40; k++) {
    const x = left + chaos(k + 130) * (edgeX - left - 20) + 8;
    if (k % 3) tuft(c, x, first - 4, 0.9, k % 2 ? "#4f8740" : "#b4de74");
    else flower(c, x, first - 3, ["#ff7f9f", "#ffd23f", "#ffffff"][(k % 9) / 3]);
  }
}

// Bordstein in Warnfarben: genau hier endet die Welt.
function cliffEdge(c: C, y: number, h: number) {
  for (let k = 0; k * 22 < h; k++) {
    const tint = k % 2 ? "#fffaf0" : "#ff5a4f";
    c.fillStyle = shade(c, edgeX - 8, edgeX, [tone(tint, 0.25), tone(tint, -0.15)], true);
    c.fillRect(edgeX - 8, y + k * 22, 8, Math.min(22, h - k * 22));
  }
}

function skidMark(c: C, from: number, to: number, y: number) {
  if (to <= from) return;
  c.fillStyle = "#15101fb0";
  c.fillRect(from, y - 3, to - from, 5);
  c.fillRect(from, y - 12, to - from, 3);
}

// Kleines Cabrio in Seitenansicht. x ist die Stoßstange, y der Boden unter den Rädern, `rolled` der Weg der Räder in px.
function car(c: C, x: number, y: number, color: string, { turn = 0, dive = 0, size = 1, rolled = 0, brake = false, beam = false, high = false } = {}) {
  const half = carLength / 2;
  c.save();
  c.translate(x - half * size, y - 14 * size);
  if (!high) shadow(c, 0, 15 * size, 44 * size, 6 * size, 0.38);
  if (beam) {
    c.beginPath();
    c.moveTo(half * size - 4, -8 * size);
    c.lineTo((half + 92) * size, -20 * size);
    c.lineTo((half + 92) * size, 16 * size);
    c.closePath();
    c.fillStyle = shade(c, half * size, (half + 92) * size, ["#fff3b0a0", "#fff3b000"], true);
    c.fill();
  }
  c.rotate(turn + dive);
  c.scale(size, size);
  c.lineJoin = "round";
  c.lineCap = "round";
  // Lehne und Scheibe
  box(c, -27, -27, 11, 18, 5, tone(color, -0.45), 2.5);
  stroke(c, [[13, -14], [5, -31]], ink, 6);
  stroke(c, [[13, -14], [5, -31]], "#d9f1ff", 3);
  // Karosserie
  c.beginPath();
  c.moveTo(-half + 2, 6);
  c.quadraticCurveTo(-half - 1, -14, -half + 8, -16);
  c.lineTo(12, -16);
  c.quadraticCurveTo(half - 4, -15, half - 1, -3);
  c.quadraticCurveTo(half + 1, 6, half - 5, 6);
  c.closePath();
  c.fillStyle = shade(c, -17, 7, [tone(color, 0.5), color, tone(color, -0.32)]);
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();
  stroke(c, [[-half + 9, -12], [12, -12]], "#ffffff8c", 2.5);
  stroke(c, [[-half + 6, 0], [half - 7, 0]], "#ffffff40", 2);
  // Heckflügel
  stroke(c, [[-half + 5, -16], [-half + 1, -23]], ink, 4);
  stroke(c, [[-half - 4, -24], [-half + 11, -24]], ink, 7);
  stroke(c, [[-half - 4, -24], [-half + 11, -24]], color, 3);
  // Licht vorn und hinten
  box(c, half - 9, -9, 7, 7, 3.5, "#fff6c2", 1.5);
  if (brake) glow(c, -half, -6, 26, "#ff3b30", 0.9);
  box(c, -half, -9, 5, 8, 2, brake ? "#ff5a4f" : "#a32a35", 1.5);
  for (const wheel of [-half + 17, half - 18]) {
    c.beginPath();
    c.arc(wheel, 5, 10.5, 0, 7);
    c.fillStyle = ink;
    c.fill();
    c.beginPath();
    c.arc(wheel, 5, 6, 0, 7);
    c.fillStyle = shade(c, -1, 11, ["#f5f3ff", "#9d98b3"]);
    c.fill();
    const spin = rolled / 10.5;
    for (let k = 0; k < 3; k++) {
      const a = spin + (k * Math.PI) / 3;
      stroke(c, [[wheel - Math.cos(a) * 5, 5 - Math.sin(a) * 5], [wheel + Math.cos(a) * 5, 5 + Math.sin(a) * 5]], "#4b4468", 1.6);
    }
  }
  c.restore();
}

// Im Probelauf führt die Straße ohne Kante durchs Bild.
function openRoad(f: Frame, wet: boolean) {
  const { c, left, right } = f;
  const [y, h] = [440, 120];
  coast(f, wet, true);
  c.fillStyle = shade(c, y - 24, 720, ["#9ccf62", "#5b9246", "#2f5f3a"]);
  c.fillRect(left, y - 24, right - left, 900);
  road(c, left, right, y, h, wet, false);
  c.fillStyle = "#fff6dfc0";
  for (const edge of [y + 6, y + h - 10]) c.fillRect(left, edge, right - left, 4);
  for (let k = 0; k < 60; k++) {
    const x = left + chaos(k + 130) * (right - left);
    const low = k % 2 ? y - 6 : y + h + 24 + 90 * chaos(k + 170);
    if (k % 3) tuft(c, x, low, 1, k % 4 ? "#4f8740" : "#b4de74");
    else flower(c, x, low, ["#ff7f9f", "#ffd23f", "#ffffff"][(k % 9) / 3]);
  }
}

function demo(f: Frame, v: number, skid: number, wet: boolean) {
  const { c, left, right, elapsed } = f;
  const y = 440;
  const h = 120;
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
  if (t >= 0) car(c, x, floor, grey, { size: 1.3, rolled: x, beam: wet, brake: k > 0 && k < 1, dive: k > 0 && k < 1 ? 0.05 : 0 });
  if (k >= 1) {
    gauge(c, [brakeAt, y + h + 26], [x, y + h + 26], 1);
    write(c, "Bremsweg", (brakeAt + x) / 2, y + h + 62, { size: 30 });
  }
}

export function cliff(): Painter {
  const slips = new Map<number, { offset: number; left: number }>();
  const drawn = new Map<number, number>(); // zuletzt gezeichnete Stelle in m
  const scene = backdrop();
  return (f) => {
    const { c, game, run, elapsed, calm, left } = f;
    if (game.demo?.kind !== "cliff") return;
    const { v, skid } = game.demo;
    const wet = game.facts?.kind === "cliff" && game.facts.wet;
    if (game.target === undefined) {
      scene(f, "demo" + wet, (g) => openRoad(g, wet));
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
    scene(f, `${n}${wet}`, (g) => {
      coast(g, wet);
      rock(g.c, first - 20, first + n * h);
      plateau(g, first, first + n * h);
      game.seats.forEach((_, i) => {
        road(g.c, left, edgeX, first + i * h, h, wet, i % 2 === 1);
        if (i) dashes(g.c, left, edgeX, first + i * h);
      });
      g.c.fillStyle = "#fff6dfc0";
      for (const y of [first + 3, first + n * h - 6]) g.c.fillRect(left, y, edgeX - left, 3);
      game.seats.forEach((_, i) => cliffEdge(g.c, first + i * h, h));
    });
    sea(f, wet);
    game.seats.forEach((s, i) => {
      if (game.settled && resultOf(game, s.seat)?.winner) laurel(c, 6, first + i * h + 4, edgeX - 14, h - 8);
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
          car(c, out, floor + drop, seatColor(s.seat), { turn: k * 1.9, size, high: true });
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
        car(c, front, floor, seatColor(s.seat), { size, dive, rolled: x * scale, beam: wet, brake: now.state === "brake" });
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
