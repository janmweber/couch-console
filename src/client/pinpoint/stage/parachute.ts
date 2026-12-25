// Spätzünder: senkrechte Spalten über einer gemeinsamen Bodenlinie. Gemessen wird an den Füßen (Spec 5.2).
import { chuteMargin, demoAt, jumper, valueText, type ChuteRun } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  backdrop,
  box,
  clamp,
  cloud,
  columns,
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
import { chaos, confetti, puff, sinceSettled, spray, stamp } from "./fx.ts";
import { demoPlan } from "./timing.ts";

const ground = 640;
const scale = 4; // px je Meter, im Probelauf wie im Sprung
const zoomed = 26; // px je Meter im Foto-Finish
const blendMs = 120;

// Weite Landschaft von oben gesehen: Sonne, Wolken, Berge im Dunst und Felder bis zum Horizont.
function land({ c, left, right }: Frame, spots: readonly number[], size = 1) {
  const width = right - left;
  const far = 548;
  c.fillStyle = shade(c, 0, far, ["#2458c4", "#4c93e6", "#a5dcfb", "#fdf1cf"]);
  c.fillRect(left, 0, width, 720);
  c.fillStyle = "#2458c4";
  c.fillRect(left, -400, width, 401);
  glow(c, 1130, 170, 420, "#fff2b5", 0.7);
  c.beginPath();
  c.arc(1130, 170, 34, 0, 7);
  c.fillStyle = "#fffdf0";
  c.fill();
  for (const [x, y, r, a] of [[90, 330, 40, 0.75], [330, 200, 52, 1], [610, 300, 34, 0.7], [820, 170, 40, 0.95], [1000, 380, 46, 0.7], [1230, 290, 50, 0.9], [470, 430, 30, 0.55]] as const)
    cloud(c, x, y, r, "#ffffff", "#b9d8f4", a);
  ridge(c, left, right, far, 86, 1.2, shade(c, far - 90, far, ["#7fa5d6", "#c4ddea"]), 22);
  ridge(c, left, right, far + 6, 44, 3.4, shade(c, far - 40, far + 6, ["#6d9fb0", "#a8cfb4"]), 8);
  // Felder in der Flucht: zum Horizont hin schmaler
  const tints = ["#8cc65a", "#b7d566", "#6fb04c", "#e2cf6a", "#9bcf6c", "#d3b45a"];
  const rows = [far, 558, 574, 600, ground];
  for (let row = 0; row < rows.length - 1; row++) {
    const [y0, y1] = [rows[row], rows[row + 1]];
    const spread = (y: number) => 0.35 + ((y - far) / (ground - far)) * 1.15;
    for (let k = -9; k < 9; k++) {
      const x = (n: number, y: number) => 640 + (n * 210 + 60 * chaos(row * 31 + n)) * spread(y);
      c.beginPath();
      c.moveTo(x(k, y0), y0);
      c.lineTo(x(k + 1, y0), y0);
      c.lineTo(x(k + 1, y1) + 1, y1 + 1);
      c.lineTo(x(k, y1), y1 + 1);
      c.fillStyle = tints[Math.floor(chaos(row * 17 + k * 7 + 200) * tints.length)];
      c.fill();
    }
  }
  c.fillStyle = shade(c, far, far + 60, ["#fdf1cfb0", "#fdf1cf00"]);
  c.fillRect(left, far, width, 60);
  // Baumreihen
  for (let k = 0; k < 46; k++) {
    const y = 566 + chaos(k + 50) * 62;
    const r = 3 + ((y - far) / (ground - far)) * 9;
    const x = left + chaos(k + 7) * width;
    shadow(c, x + r * 0.5, y + 1, r * 1.2, r * 0.3, 0.2);
    c.beginPath();
    c.arc(x, y - r * 0.8, r, 0, 7);
    c.fillStyle = shade(c, y - r * 2, y, ["#5fa650", "#2f6b45"]);
    c.fill();
  }
  // Landewiese vorn
  c.fillStyle = shade(c, ground - 2, 720, ["#86c653", "#4f9a41", "#2f6f39"]);
  c.fillRect(left, ground - 2, width, 900);
  c.fillStyle = "#c9ec87";
  c.fillRect(left, ground - 2, width, 4);
  for (const x of spots)
    for (const [r, color] of [[56, "#fffaf0"], [42, alarm], [27, "#fffaf0"], [12, alarm]] as const) {
      c.beginPath();
      c.ellipse(x, ground + 7, r * size, r * size * 0.16, 0, 0, 7);
      c.fillStyle = color;
      c.fill();
    }
}

function plane(c: C, x: number, y: number, spin: number) {
  c.save();
  c.translate(x, y);
  c.lineJoin = "round";
  // Leitwerk
  c.beginPath();
  c.moveTo(-66, -8);
  c.lineTo(-100, -46);
  c.lineTo(-82, -48);
  c.lineTo(-40, -14);
  c.closePath();
  c.fillStyle = shade(c, -48, -8, ["#ff8b7a", "#d63b45"]);
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.stroke();
  // Rumpf
  c.beginPath();
  c.moveTo(-98, -10);
  c.quadraticCurveTo(-30, -26, 48, -24);
  c.quadraticCurveTo(94, -20, 98, 0);
  c.quadraticCurveTo(92, 20, 40, 21);
  c.quadraticCurveTo(-40, 18, -98, -10);
  c.closePath();
  c.fillStyle = shade(c, -26, 22, ["#ffffff", "#f2efe6", "#a9b2cc"]);
  c.fill();
  c.stroke();
  stroke(c, [[-74, 0], [92, 3]], "#ff5a4f", 6);
  box(c, 50, -18, 26, 14, 6, shade(c, -18, -4, ["#d8f4ff", "#5fb0dd"]), 3);
  for (const at of [-22, 0, 22]) box(c, at - 5, -15, 11, 11, 5, "#7cc4ee", 2.5);
  // Tragfläche und Propeller
  c.beginPath();
  c.moveTo(24, 4);
  c.lineTo(-22, 34);
  c.lineTo(-46, 34);
  c.lineTo(-14, 4);
  c.closePath();
  c.fillStyle = shade(c, 4, 34, ["#ff8b7a", "#d63b45"]);
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(103, 0, 4, 30, 0, 0, 7);
  c.fillStyle = "#ffffff80";
  c.fill();
  stroke(c, [[103, -28 * Math.cos(spin)], [103, 28 * Math.cos(spin)]], ink, 4);
  c.restore();
}

// y sind die Füße, open 0…1 die Entfaltung des Schirms.
function figure(c: C, x: number, y: number, color: string, open: number, size: number, turn = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size, size);
  if (open > 0) {
    const w = 54 * (0.35 + 0.65 * open);
    const top = -122 - 20 * open;
    const hem = top + 36;
    for (const side of [-1, -0.6, -0.2, 0.2, 0.6, 1]) stroke(c, [[side * w, hem], [side * 8, -34]], "#1d1633a0", 1.6);
    const dome = () => {
      c.beginPath();
      c.moveTo(-w, hem);
      c.bezierCurveTo(-w, top - 24, w, top - 24, w, hem);
      for (let k = 4; k >= 0; k--) c.quadraticCurveTo(w * (-1 + (k * 2 + 1) / 5), hem - 12, w * (-1 + (k * 2) / 5), hem);
      c.closePath();
    };
    dome();
    c.save();
    c.clip();
    // Fünf Bahnen, abwechselnd in Platzfarbe und Weiß, laufen im Scheitel zusammen.
    for (let k = 0; k < 5; k++) {
      c.beginPath();
      c.moveTo(0, top - 24);
      c.quadraticCurveTo(w * (-1 + (k * 2) / 5) * 1.12, top - 8, w * (-1 + (k * 2) / 5), hem + 2);
      c.lineTo(w * (-1 + ((k + 1) * 2) / 5), hem + 2);
      c.quadraticCurveTo(w * (-1 + ((k + 1) * 2) / 5) * 1.12, top - 8, 0, top - 24);
      c.fillStyle = k % 2 ? "#fffaf0" : color;
      c.fill();
    }
    c.fillStyle = shade(c, top - 8, hem, ["#ffffff66", "#ffffff00", "#1d163352"]);
    c.fillRect(-w, top - 24, 2 * w, 70);
    c.restore();
    dome();
    c.lineWidth = 3.5;
    c.lineJoin = "round";
    c.strokeStyle = ink;
    c.stroke();
  }
  // Arme und Beine: im Fall ausgebreitet, am Schirm oben
  const arms = open > 0 ? -44 : -34;
  stroke(c, [[-17, arms], [0, -26], [17, arms]], ink, 9);
  stroke(c, [[-17, arms], [0, -26], [17, arms]], color, 5);
  const legs = open > 0 ? 6 : 13;
  stroke(c, [[-legs, 0], [0, -14], [legs, 0]], ink, 9);
  stroke(c, [[-legs, 0], [0, -14], [legs, 0]], color, 5);
  c.beginPath();
  c.roundRect(-11, -35, 22, 26, 8);
  c.fillStyle = shade(c, -11, 11, [tone(color, 0.4), color, tone(color, -0.3)], true);
  c.fill();
  c.lineWidth = 3;
  c.strokeStyle = ink;
  c.stroke();
  // Gurtzeug, Handschuhe, Stiefel
  stroke(c, [[-7, -33], [6, -12]], "#1d1633b0", 2.5);
  stroke(c, [[7, -33], [-6, -12]], "#1d1633b0", 2.5);
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(side * 17, arms, 3.6, 0, 7);
    c.arc(side * legs, -1, 3.8, 0, 7);
    c.fillStyle = "#fff6df";
    c.fill();
  }
  c.restore();
}

// Fahrtwind über den Fallenden: Je schneller, desto länger die Striche.
function wind(c: C, x: number, y: number, seconds: number, size: number) {
  for (const [dx, k] of [[-20, 0.7], [0, 1], [20, 0.8]] as const) {
    const length = Math.min(110, 26 * seconds * k) * size;
    const top = y - 14 * k;
    stroke(c, [[x + dx * size, top], [x + dx * size, top - length]], "#ffffff90", 4);
  }
}

function demo(f: Frame, brake: number) {
  const { c, elapsed } = f;
  const x = 900;
  const { lead, move } = demoPlan({ kind: "parachute", brake });
  const t = elapsed - demoAt;
  const pulled = 190 + (40 * scale * lead) / 1000;
  const k = clamp((t - lead) / move);
  const y = t < lead ? 190 + (40 * scale * Math.max(0, t)) / 1000 : pulled + brake * scale * (2 * k - k * k);
  if (!f.calm && t > 250 && t < lead) wind(c, x, y - 80, t / 1000, 1.2);
  if (t >= 0) {
    figure(c, x, y, grey, clamp((t - lead) / 200), 1.2);
    c.beginPath();
    c.arc(x, y - 58, 18, 0, 7);
    c.fillStyle = shade(c, y - 76, y - 40, ["#ffffff", "#aaa4c4"]);
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = ink;
    c.stroke();
    box(c, x - 13, y - 64, 26, 11, 5.5, shade(c, y - 64, y - 53, ["#7cc4ee", "#2f5f9e"]), 2.5);
  }
  if (k < 1) return;
  gauge(c, [x + 110, pulled], [x + 110, y], 1);
  write(c, "Bremsstrecke", x + 132, (pulled + y) / 2, { size: 30, align: "left" });
}

export function parachute(): Painter {
  const slips = new Map<number, { offset: number; left: number }>();
  const drawn = new Map<number, number>();
  const scene = backdrop();
  return (f) => {
    const { c, game, run, elapsed, calm } = f;
    if (game.demo?.kind !== "parachute") return;
    const { target } = game;
    if (target === undefined) {
      slips.clear();
      drawn.clear();
      scene(f, "demo", (g) => land(g, [900], 1.2));
      return demo(f, game.demo.brake);
    }
    const course: ChuteRun = { brake: game.demo.brake, height: target };
    const finish = game.phase === "reveal";
    const zoom = finish ? (calm ? 1 : ease(elapsed / 600)) : 0;
    const px = mix(scale, zoomed, zoom);
    const n = game.seats.length;
    const { width, at } = columns(n);
    const size = clamp(width / 150, 0.85, 1.15);
    scene(f, `${n}`, (g) => land(g, game.seats.map((_, i) => at(i)), size));
    const highest = 156 + 176 * size; // darüber stünden im Foto-Finish Weite und Punkte hinter der Kopfleiste
    const start = ground - target * scale;
    if (!finish) {
      c.setLineDash([12, 12]);
      stroke(c, [[at(0) - width / 2, start], [at(n - 1) + width / 2, start]], "#ffffffa0", 3);
      c.setLineDash([]);
      plane(c, mix(at(0) - 40, at(n - 1) + 100, clamp((run + 900) / 1800)) + Math.max(0, run - 900) * 0.6, start - 66, calm ? 0.4 : run / 23);
    }
    const progress = measuring(game, elapsed);
    const party = sinceSettled(game, elapsed);
    game.seats.forEach((s, i) => {
      const x = at(i);
      f.plate(s.seat, x - width / 2 + 6, ground + 47, width - 12);
      const tap = game.taps?.find((p) => p.seat === s.seat)?.t;
      const now = jumper(course, tap, run);
      const result = resultOf(game, s.seat);
      const margin = tap === undefined ? 0 : Math.max(0, chuteMargin(course, tap));
      let height = now.height;
      const before = drawn.get(s.seat);
      if (tap !== undefined && !slips.has(s.seat))
        slips.set(s.seat, { offset: before === undefined ? 0 : clamp(now.height - before, 0, 14), left: blendMs });
      const slip = slips.get(s.seat);
      if (slip && slip.left > 0) {
        height -= slip.offset * (slip.left / blendMs);
        slip.left -= f.dt;
      }
      drawn.set(s.seat, now.height);
      // Im Foto-Finish hängt jeder wieder dort, wo der Schirm ihn abgefangen hatte.
      const crashed = now.state === "crash";
      if (game.settled && result?.winner) {
        const head = (finish ? Math.max(highest, ground - margin * zoom * px) : ground) - 176 * size - (result.bullseye ? 106 : 64);
        laurel(c, x - width / 2 + 3, head, width - 6, 719 - head);
      }
      if (finish && !crashed) height = margin * zoom;
      const free = Math.max(0, height) * px;
      const y = finish ? Math.max(highest, ground - free) : ground - free;
      if (!crashed) shadow(c, x, ground + 7, (30 - Math.min(16, free / 24)) * size, 5, 0.32);
      const open = tap === undefined ? 0 : now.state === "land" && !finish ? 0 : clamp((run - tap) / 200);
      if (!calm && !finish) {
        const color = seatColor(s.seat);
        if (now.state === "fall" && run > 250) wind(c, x, y - 80 * size, run / 1000, size);
        if (now.state === "open") spray(c, { x, y: y - 130 * size, age: now.since, seed: s.seat * 13, tints: [paper, color], n: 10, life: 420, spread: 3.1, speed: 190, gravity: 0, size: 6 });
        if (now.state === "land") for (const side of [-1, 1]) puff(c, x + side * (14 + now.since / 14), ground, now.since, 600, 20 * size);
      }
      if (crashed && !calm) {
        spray(c, { x, y: ground, age: now.since, seed: s.seat * 13, tints: ["#8a5a34", "#5fae4a", "#c49a62"], n: 18, life: 750, spread: 1.2, speed: 330, gravity: 900, size: 8 });
        for (const side of [-1, 0, 1]) puff(c, x + side * (18 + now.since / 10), ground - 4, now.since, 800, 30 * size, "#d9c29a");
      }
      if (crashed) {
        const k = calm ? 1 : clamp(now.since / 300);
        // Krater
        for (const [r, color] of [[58, "#3b7a35"], [48, "#8a5a34"], [36, "#5b3626"]] as const) {
          c.beginPath();
          c.ellipse(x + 12, ground + 9, r * size, r * 0.24 * size, 0, 0, 7);
          c.fillStyle = color;
          c.fill();
        }
        figure(c, x, ground + 2, seatColor(s.seat), 0, size, (Math.PI / 2) * k);
        f.head(s.seat, { x: x + 46 * size * k, y: ground - 46 * size * (1 - k) - 14, size: 44 * size, turn: 1.4 * k });
      } else {
        const sway = calm || now.state !== "fall" ? 0 : 0.12 * Math.sin(run / 90 + i);
        figure(c, x, y, seatColor(s.seat), open, size, sway);
        f.head(s.seat, { x: x + sway * 40, y: y - 52 * size, size: 46 * size, turn: sway });
        if (finish && ground - free < highest) write(c, "▲", x + 52, highest - 60, { size: 28 });
      }
      const k = progress(s.seat);
      if (!k || !result) return;
      const wide = width - 16;
      const color = result.bust ? alarm : result.bullseye ? sun : paper;
      if (!result.bust) gauge(c, [x + width * 0.36, y], [x + width * 0.36, ground], k);
      const text = result.bust ? ground - 100 : y - 176 * size;
      write(c, valueText("parachute", result), x, text, { size: result.bust ? Math.min(28, width * 0.165) : 36, color, max: wide });
      if (!game.settled) return;
      write(c, `+${result.points}`, x, text - 38, { size: 30, color: result.winner ? sun : paper, max: wide });
      if (result.bullseye) stamp(c, x, text - 78, party, calm, { max: wide });
      if (result.winner && !calm) confetti(c, x, text - 20, party, s.seat);
    });
  };
}
