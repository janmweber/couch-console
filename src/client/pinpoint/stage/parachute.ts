// Spätzünder: senkrechte Spalten über einer gemeinsamen Bodenlinie. Gemessen wird an den Füßen (Spec 5.2).
import { chuteMargin, demoAt, jumper, valueText, type ChuteRun } from "../../../shared/pinpoint.ts";
import { seatColor } from "../../draw/util.ts";
import {
  alarm,
  clamp,
  columns,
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
import { demoPlan } from "./timing.ts";

const ground = 640;
const scale = 4; // px je Meter, im Probelauf wie im Sprung
const zoomed = 26; // px je Meter im Foto-Finish
const highest = 250; // so weit oben bleibt im Foto-Finish Platz für den Schirm
const blendMs = 120;

function sky(f: Frame, floor?: number) {
  const { c, left, right } = f;
  const g = c.createLinearGradient(0, 0, 0, 720);
  g.addColorStop(0, "#2f6fd0");
  g.addColorStop(1, "#aee3ff");
  c.fillStyle = g;
  c.fillRect(left, -400, right - left, 1600);
  c.fillStyle = "#ffffff70";
  for (const [x, y, r] of [[150, 300, 46], [420, 190, 34], [760, 330, 40], [1110, 220, 50]] as const) {
    c.beginPath();
    c.ellipse(x, y, r * 2, r * 0.6, 0, 0, 7);
    c.ellipse(x + r * 0.5, y - r * 0.4, r, r * 0.6, 0, 0, 7);
    c.fill();
  }
  if (floor === undefined) return;
  c.fillStyle = "#5fae4a";
  c.fillRect(left, floor, right - left, 900);
  c.fillStyle = "#3f8635";
  c.fillRect(left, floor, right - left, 8);
}

function plane(c: C, x: number, y: number) {
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.ellipse(0, 0, 92, 21, 0, 0, 7);
  c.fillStyle = paper;
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = ink;
  c.stroke();
  stroke(c, [[-84, -4], [-108, -36], [-72, -14]], ink, 5);
  stroke(c, [[-26, 4], [26, 4]], alarm, 9);
  c.restore();
}

// y sind die Füße, open 0…1 die Entfaltung des Schirms.
function figure(c: C, x: number, y: number, color: string, open: number, size: number, turn = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size, size);
  if (open > 0) {
    const w = 52 * (0.35 + 0.65 * open);
    const top = -122 - 18 * open;
    for (const side of [-1, -0.35, 0.35, 1]) stroke(c, [[side * w, top + 34], [side * 9, -34]], ink, 2);
    c.beginPath();
    c.moveTo(-w, top + 34);
    c.bezierCurveTo(-w, top - 22, w, top - 22, w, top + 34);
    c.quadraticCurveTo(w * 0.5, top + 20, 0, top + 34);
    c.quadraticCurveTo(-w * 0.5, top + 20, -w, top + 34);
    c.fillStyle = color;
    c.fill();
    c.lineWidth = 4;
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
  c.roundRect(-10, -34, 20, 24, 7);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 3;
  c.stroke();
  c.restore();
}

function demo(f: Frame, brake: number) {
  const { c, elapsed } = f;
  const x = 900;
  const { lead, move } = demoPlan({ kind: "parachute", brake });
  const t = elapsed - demoAt;
  const pulled = 190 + (40 * scale * lead) / 1000;
  const k = clamp((t - lead) / move);
  const y = t < lead ? 190 + (40 * scale * Math.max(0, t)) / 1000 : pulled + brake * scale * (2 * k - k * k);
  if (t >= 0) {
    figure(c, x, y, grey, clamp((t - lead) / 200), 1.2);
    c.beginPath();
    c.arc(x, y - 58, 17, 0, 7);
    c.fillStyle = "#d9d6e3";
    c.fill();
    c.lineWidth = 4;
    c.strokeStyle = ink;
    c.stroke();
  }
  if (k < 1) return;
  gauge(c, [x + 110, pulled], [x + 110, y], 1);
  write(c, "Bremsstrecke", x + 132, (pulled + y) / 2, { size: 30, align: "left" });
}

export function parachute(): Painter {
  const slips = new Map<number, { offset: number; left: number }>();
  const drawn = new Map<number, number>();
  return (f) => {
    const { c, game, run, elapsed, calm } = f;
    if (game.demo?.kind !== "parachute") return;
    const { target } = game;
    if (target === undefined) {
      slips.clear();
      drawn.clear();
      sky(f);
      return demo(f, game.demo.brake);
    }
    const course: ChuteRun = { brake: game.demo.brake, height: target };
    const finish = game.phase === "reveal";
    const zoom = finish ? (calm ? 1 : ease(elapsed / 600)) : 0;
    const px = mix(scale, zoomed, zoom);
    sky(f, ground);
    const n = game.seats.length;
    const { width, at } = columns(n);
    const size = clamp(width / 150, 0.85, 1.15);
    const start = ground - target * scale;
    if (!finish) {
      c.setLineDash([12, 12]);
      stroke(c, [[at(0) - width / 2, start], [at(n - 1) + width / 2, start]], "#ffffffa0", 3);
      c.setLineDash([]);
      plane(c, mix(at(0) - 40, at(n - 1) + 100, clamp((run + 900) / 1800)) + Math.max(0, run - 900) * 0.6, start - 66);
    }
    const progress = measuring(game, elapsed);
    game.seats.forEach((s, i) => {
      const x = at(i);
      f.plate(s.seat, x - width / 2 + 6, ground + 40, width - 12);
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
      if (finish && !crashed) height = margin * zoom;
      const free = Math.max(0, height) * px;
      const y = finish ? Math.max(highest, ground - free) : ground - free;
      const open = tap === undefined ? 0 : now.state === "land" && !finish ? 0 : clamp((run - tap) / 200);
      if (crashed) {
        const k = calm ? 1 : clamp(now.since / 300);
        figure(c, x, ground + 2, seatColor(s.seat), 0, size, (Math.PI / 2) * k);
        f.head(s.seat, { x: x + 46 * size * k, y: ground - 46 * size * (1 - k) - 14, size: 44 * size, turn: 1.4 * k });
        c.fillStyle = "#00000028";
        c.beginPath();
        c.ellipse(x + 10, ground + 5, 44 * size, 7, 0, 0, 7);
        c.fill();
      } else {
        const sway = calm || now.state !== "fall" ? 0 : 0.12 * Math.sin(run / 90 + i);
        figure(c, x, y, seatColor(s.seat), open, size, sway);
        f.head(s.seat, { x: x + sway * 40, y: y - 52 * size, size: 46 * size, turn: sway });
        if (finish && ground - free < highest) write(c, "▲", x + 52, highest - 60, { size: 28 });
      }
      const k = progress(s.seat);
      if (!k || !result) return;
      const wide = width - 8;
      const color = result.bust ? alarm : result.bullseye ? sun : paper;
      if (!result.bust) gauge(c, [x + width * 0.36, y], [x + width * 0.36, ground], k);
      const text = result.bust ? ground - 100 : y - 176 * size;
      write(c, valueText("parachute", result), x, text, { size: 36, color, max: wide });
      if (!game.settled) return;
      write(c, `+${result.points}`, x, text - 38, { size: 30, color: result.winner ? sun : paper, max: wide });
      if (result.bullseye) write(c, "Punktlandung!", x, text - 72, { size: 26, color: sun, max: wide });
      if (result.winner) {
        c.strokeStyle = sun;
        c.lineWidth = 6;
        c.strokeRect(x - width / 2 + 3, text - (result.bullseye ? 96 : 64), width - 6, 696 - text + (result.bullseye ? 96 : 64) - 16);
      }
    });
  };
}
