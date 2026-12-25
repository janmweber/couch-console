// Randvoll: Gläser nebeneinander auf der Theke. Bis zur Auflösung stehen sie hinter Milchglas (Spec 4.5 und 5.2).
import { demoAt, flowOf, pour, pourMs, valueText } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  backdrop,
  box,
  clamp,
  columns,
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
import { chaos, confetti, emit, sinceSettled, spray, stamp } from "./fx.ts";
import { replays } from "./timing.ts";

const scale = 0.72; // px je ml, beim Messbecher wie beim Glas
const base = 586;
const spout = base - 500 * scale - 34;

// Abendliche Bar: Regale mit Flaschen im Halbdunkel, warmes Licht, eine lackierte Theke.
function bar(f: Frame, taps: readonly number[]) {
  const { c, left, right } = f;
  const width = right - left;
  c.fillStyle = shade(c, 60, base, ["#0f3a49", "#1c6470", "#2d877f"]);
  c.fillRect(left, -400, width, base + 400);
  c.fillStyle = "#0f3a49";
  c.fillRect(left, -400, width, 470);
  // Vertäfelung
  for (let x = Math.floor(left / 128) * 128; x < right; x += 128) {
    c.fillStyle = "#06212c38";
    c.fillRect(x, 70, 4, base - 70);
    c.fillStyle = "#ffffff0d";
    c.fillRect(x + 4, 70, 3, base - 70);
  }
  // Zwei Borde mit Flaschen und Gläsern, bewusst blass: Davor stehen die Messwerte.
  for (const [row, y] of [300, 440].entries()) {
    for (let x = left - 20, k = row * 90; x < right; k++) {
      const wide = 15 + 11 * chaos(k + 3);
      const high = 42 + 40 * chaos(k + 13);
      const tint = ["#3f9c93", "#2b7f86", "#6bb38f", "#b98a56", "#a85f58"][Math.floor(chaos(k + 23) * 5)];
      c.globalAlpha = 0.38;
      c.beginPath();
      c.roundRect(x, y - high * 0.66, wide, high * 0.66, [wide * 0.4, wide * 0.4, 2, 2]);
      c.rect(x + wide * 0.36, y - high, wide * 0.28, high * 0.4);
      c.fillStyle = tint;
      c.fill();
      c.fillStyle = "#ffffff66";
      c.fillRect(x + wide * 0.18, y - high * 0.56, 2.5, high * 0.42);
      c.globalAlpha = 1;
      x += wide + 7 + (chaos(k + 33) > 0.82 ? 60 : 4);
    }
    c.fillStyle = shade(c, y, y + 11, ["#5b4038", "#33262b"]);
    c.fillRect(left, y, width, 11);
    c.fillStyle = "#06212c50";
    c.fillRect(left, y + 11, width, 9);
  }
  // Licht der Hängelampen über der Theke
  const every = 320;
  for (let x = 160 + Math.floor((left - 160) / every) * every; x < right + every; x += every) {
    glow(c, x, 150, 330, "#ffcf7a", 0.42, 1.15);
    glow(c, x, base, 260, "#ffb75e", 0.3, 0.3);
  }
  // Zapfanlage: eine Messingstange mit einem Hahn je Glas
  const [from, to] = [taps[0] - 74, taps[taps.length - 1] + 74];
  for (const x of [from + 16, to - 16]) box(c, x - 6, 60, 12, spout - 100, 3, shade(c, x - 6, x + 6, ["#fff0b8", "#d79a3a", "#7d4d1c"], true), 3);
  box(c, from, spout - 54, to - from, 18, 9, shade(c, spout - 54, spout - 36, ["#fff0b8", "#e6ac46", "#8a5620"]), 3);
  for (const x of taps) nozzle(c, x);
  // Theke
  c.fillStyle = shade(c, base, 720, ["#a35c35", "#7a3f28", "#4c2520"]);
  c.fillRect(left, base, width, 900);
  for (let x = Math.floor(left / 92) * 92; x < right; x += 92) {
    c.fillStyle = "#2a121540";
    c.fillRect(x, base + 24, 4, 200);
    c.fillStyle = "#ffffff0f";
    c.fillRect(x + 4, base + 24, 3, 200);
  }
  c.fillStyle = shade(c, base - 8, base + 24, ["#ffd9a0", "#d98f55", "#9a5531"]);
  c.fillRect(left, base - 8, width, 30);
  for (let k = 0; k < 26; k++) {
    const x = left + chaos(k + 5) * width;
    stroke(c, [[x, base + 4 + 12 * chaos(k + 9)], [x + 60 + 90 * chaos(k), base + 4 + 12 * chaos(k + 9)]], "#7a3f2838", 2);
  }
  c.fillStyle = "#2a121566";
  c.fillRect(left, base + 22, width, 7);
}

function nozzle(c: C, x: number) {
  const metal = (from: number, to: number) => shade(c, from, to, ["#fbfcff", "#c3cad8", "#7f8799"], true);
  box(c, x - 10, spout - 38, 20, 24, 4, metal(x - 10, x + 10), 3);
  box(c, x - 7, spout - 18, 14, 18, 4, metal(x - 7, x + 7), 3);
  // Zapfgriff
  box(c, x - 4, spout - 68, 8, 18, 3, metal(x - 4, x + 4), 2.5);
  box(c, x - 8, spout - 92, 16, 30, 7, shade(c, x - 8, x + 8, ["#ff8f7a", "#c33a43"], true), 3);
}

type Vessel = { x: number; w: number; height: number; ml: number; jet: number; flow: number; color: string; spilled?: number };

function vessel(c: C, { x, w, height, ml, jet, flow, color, spilled = 0 }: Vessel) {
  const level = Math.min(height, ml * scale);
  const y = base - 5;
  const [l, r] = [x - w / 2, x + w / 2];
  const wet = shade(c, l, r, [tone(color, -0.22), color, tone(color, 0.28), color, tone(color, -0.3)], true);
  // Schatten und farbiger Widerschein auf der Theke
  c.beginPath();
  c.ellipse(x, base + 5, w / 2 + 12, 8, 0, 0, 7);
  c.fillStyle = "#2a121570";
  c.fill();
  if (level > 0) glow(c, x, base + 8, w * 0.85, "#ffffff", 0.22, 0.2);
  if (spilled > 0) {
    c.beginPath();
    c.ellipse(x, base + 5, w / 2 + Math.min(34, spilled * 1.2), 10, 0, 0, 7);
    c.fillStyle = shade(c, base - 5, base + 15, [tone(color, 0.35), color]);
    c.fill();
  }
  if (jet > 0) {
    const wide = clamp(flow / 16, 5, 14) * (0.35 + 0.65 * jet);
    c.fillStyle = shade(c, x - wide / 2, x + wide / 2, [color, tone(color, 0.55), color], true);
    c.fillRect(x - wide / 2, spout, wide, y - level - spout);
  }
  // Glas: dicker Boden, helle Kanten
  c.beginPath();
  c.roundRect(l, y - height, w, height, [0, 0, 12, 12]);
  c.fillStyle = shade(c, l, r, ["#ffffff4a", "#ffffff14", "#ffffff0d", "#ffffff3d"], true);
  c.fill();
  if (level > 0) {
    c.save();
    c.beginPath();
    c.roundRect(l, y - height, w, height, [0, 0, 12, 12]);
    c.clip();
    c.fillStyle = wet;
    c.fillRect(l, y - level, w, level);
    c.fillStyle = shade(c, y - level, y, ["#ffffff30", "#ffffff00", "#1d163340"]);
    c.fillRect(l, y - level, w, level);
    c.restore();
    // Spiegel der Flüssigkeit
    c.beginPath();
    c.ellipse(x, y - level, w / 2, Math.min(6, level), 0, 0, 7);
    c.fillStyle = tone(color, 0.5);
    c.fill();
  }
  c.beginPath();
  c.moveTo(l, y - height);
  c.lineTo(l, y - 12);
  c.quadraticCurveTo(l, y, l + 12, y);
  c.lineTo(r - 12, y);
  c.quadraticCurveTo(r, y, r, y - 12);
  c.lineTo(r, y - height);
  c.lineJoin = "round";
  c.lineCap = "round";
  c.strokeStyle = ink;
  c.lineWidth = 9;
  c.stroke();
  c.strokeStyle = shade(c, l, r, ["#ffffff", "#bfe3ee", "#f2fdff"], true);
  c.lineWidth = 4;
  c.stroke();
  stroke(c, [[l + 14, y - 5], [r - 14, y - 5]], "#ffffffa0", 4);
  if (height > 60) {
    stroke(c, [[l + 13, y - height + 22], [l + 13, y - 34]], "#ffffff85", 5);
    stroke(c, [[r - 11, y - height + 30], [r - 11, y - height * 0.45]], "#ffffff4d", 3);
  }
  if (spilled > 0)
    // Läufer an beiden Außenseiten, unten mit Tropfen
    for (const side of [-1, 1]) {
      const length = Math.min(height, spilled * scale * 9);
      const at = x + side * (w / 2 + 5);
      stroke(c, [[at, y - height], [at, y - height + length]], color, 8);
      stroke(c, [[at + 1.5, y - height + 2], [at + 1.5, y - height + length]], tone(color, 0.5), 2);
      c.beginPath();
      c.arc(at, y - height + length, 6.5, 0, 7);
      c.fillStyle = color;
      c.fill();
    }
}

// Milchglas: Was dahinter passiert, erfährt auch der Fernseher erst mit der Auflösung.
function frosted(c: C, x: number, w: number, rim: number) {
  const [l, y, h] = [x - w / 2 - 8, spout + 4, base - 10 - spout];
  box(c, l, y, w + 16, h, 14, shade(c, y, y + h, ["#f4fcffe0", "#cfe9f0d0", "#a9d3dde0"]), 3);
  c.save();
  c.beginPath();
  c.roundRect(l + 2, y + 2, w + 12, h - 4, 12);
  c.clip();
  c.fillStyle = "#ffffff4d";
  for (const [at, wide] of [[0.12, 26], [0.3, 9], [0.78, 16]] as const) {
    c.beginPath();
    c.moveTo(l + (w + 16) * at + 60, y);
    c.lineTo(l + (w + 16) * at + 60 + wide, y);
    c.lineTo(l + (w + 16) * at - 60 + wide, y + h);
    c.lineTo(l + (w + 16) * at - 60, y + h);
    c.fill();
  }
  c.restore();
  c.setLineDash([10, 8]);
  c.lineCap = "butt";
  for (const [color, width] of [[ink, 9], [alarm, 5]] as const) {
    c.beginPath();
    c.moveTo(l, rim);
    c.lineTo(l + w + 16, rim);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  c.setLineDash([]);
}

function demo(f: Frame, holdMs: number, flow: number) {
  const { c, elapsed } = f;
  const x = 900;
  const t = elapsed - demoAt;
  const poured = pour(flow, holdMs, t);
  vessel(c, { x, w: 130, height: 500 * scale, flow, color: grey, ...poured });
  if (poured.jet > 0 && !f.calm) bubbles(c, x, 130, base - 5 - poured.ml * scale, t);
  thumb(c, x + 170, 430, t, holdMs);
}

// Schaum und Bläschen dort, wo der Strahl auftrifft.
function bubbles(c: C, x: number, w: number, y: number, now: number) {
  emit(now, { from: 0, to: now, every: 80, life: 420 }, (age, k) => {
    const px = x + (chaos(k) - 0.5) * w * 0.7;
    c.beginPath();
    c.arc(px, Math.min(base - 10, y + 4 + 26 * chaos(k + 60) * (1 - age / 420)), 3 + 3 * chaos(k + 30), 0, 7);
    c.fillStyle = "#ffffff70";
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = "#ffffffd0";
    c.stroke();
  });
}

export function glass(): Painter {
  const scene = backdrop();
  return (f) => {
    const { c, game, elapsed } = f;
    if (game.demo?.kind !== "glass") return;
    const flow = flowOf(game.demo);
    const { target } = game;
    if (target === undefined) {
      scene(f, "demo", (g) => bar(g, [900]));
      return demo(f, game.demo.holdMs, flow);
    }
    const n = game.seats.length;
    const { width: column, at } = columns(n);
    scene(f, `${n}`, (g) => bar(g, game.seats.map((_, i) => at(i))));
    const w = Math.min(112, column * 0.6);
    const height = target * scale;
    const rim = base - 5 - height;
    const finish = game.phase === "reveal";
    const progress = measuring(game, elapsed);
    const party = sinceSettled(game, elapsed);
    const shots = finish ? replays(game) : undefined;

    game.seats.forEach((s, i) => {
      const x = at(i);
      const color = seatColor(s.seat);
      const result = resultOf(game, s.seat);
      if (game.settled && result?.winner) laurel(c, x - column / 2 + 4, rim - 88, column - 8, base + 116 - rim + 88);
      f.plate(s.seat, x - column / 2 + 6, base + 64, column - 12);
      f.head(s.seat, { x: x - column / 2 + 43, y: base + 77, size: 44 });
      if (!finish) {
        vessel(c, { x, w, height, ml: 0, jet: 0, flow, color });
        frosted(c, x, w, rim);
        write(c, s.done ? "✓" : s.online ? "?" : "…", x, (rim + base) / 2, { size: 64, color: s.done ? mint : paper });
        write(c, statusOf(s), x, base - 40, { size: 24, max: w + 6 });
        return;
      }
      const shot = shots?.get(s.seat);
      const poured = shot ? pour(flow, shot.hold, (elapsed * pourMs(shot.hold)) / shot.ms) : { ml: 0, jet: 0 };
      vessel(c, { x, w, height, flow, color, ...poured, spilled: result?.bust ? poured.ml - target : 0 });
      if (shot && !f.calm) {
        if (poured.jet > 0) bubbles(c, x, w, base - 5 - Math.min(target, poured.ml) * scale, elapsed);
        // Über den Rand: Es spritzt nach beiden Seiten, solange noch etwas nachläuft.
        if (result?.bust && result.value !== undefined)
          emit(elapsed, { from: (shot.ms * 100) / result.value, to: shot.ms + 60, every: 60, life: 520 }, (age, k) => {
            const side = k % 2 ? 1 : -1;
            spray(c, { x: x + (side * w) / 2, y: rim, age, seed: s.seat * 41 + k * 3, tints: [color, "#e9fbff"], n: 3, life: 520, angle: -Math.PI / 2 + side * 0.7, spread: 0.5, speed: 190, gravity: 900, size: 6 });
          });
      }
      const k = progress(s.seat);
      if (!k || !result) return;
      const wide = column - 18;
      if (result.value !== undefined && !result.bust) {
        const level = base - 5 - Math.min(target, poured.ml) * scale;
        gauge(c, [x + w / 2 + 16, level], [x + w / 2 + 16, rim], k);
      }
      const color2 = result.bust ? alarm : result.bullseye ? sun : paper;
      write(c, valueText("glass", result), x, rim - 26, { size: result.bust || result.value === undefined ? Math.min(28, column * 0.165) : 34, color: color2, max: wide });
      if (!game.settled) return;
      write(c, `+${result.points}`, x, rim - 64, { size: 30, color: result.winner ? sun : paper, max: wide });
      if (result.bullseye) stamp(c, x, base - 40, party, f.calm, { max: wide });
      if (result.winner && !f.calm) confetti(c, x, rim - 40, party, s.seat);
    });
  };
}
