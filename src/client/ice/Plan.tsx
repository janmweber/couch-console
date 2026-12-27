// Eisschollen-Arena: Aufsicht in 2D, wenn der Fernseher kein WebGL kann (Spec 3.5). Das Spielfeld liegt auf einer Canvas in
// Metern (x nach rechts, z nach unten), die Figuren sind Avatare darüber. Gleiche Interpolation wie die 3D-Bühne.
import { useEffect, useRef } from "react";
import {
  bodyRadius,
  bumper,
  crystal,
  dash,
  radii,
  startRadius,
  type IceFloe,
  type IceSeat,
  type IceTvView,
} from "../../shared/ice.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";
import { place } from "../three/anchors.ts";
import type { Frame, Motion, Shown } from "./motion.ts";
import { seatStyle } from "./Screen.tsx";

type C = CanvasRenderingContext2D;
type Mark = { at: number; x: number; z: number } & (
  | { kind: "splash" }
  | { kind: "hit"; power: number }
  | { kind: "ko"; by: number }
  | { kind: "break"; inner: number; outer: number }
);
const lasts: Record<Mark["kind"], number> = { splash: 1.1, hit: 0.3, ko: 1.2, break: 0.8 }; // Sekunden

const ink = "#0d2740",
  violet = "#d62bff", // wie crystalColor in scene/Mods.ts, dort hängt three daran
  minFit = 4,
  sinkS = 0.37, // so lange dauert ein Sturz, passend zum Platscher in sound.ts
  full = 2 * Math.PI;
const hue = (seat: number) => colors[(seat - 1) % colors.length];

function disc(c: C, x: number, z: number, r: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, z, Math.max(0, r), 0, full);
  c.fill();
}
// Bogen ab zwölf Uhr im Uhrzeigersinn, `part` 0..1
function arc(c: C, x: number, z: number, r: number, width: number, color: string, part = 1) {
  if (part <= 0) return;
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, z, r, -Math.PI / 2, -Math.PI / 2 + full * part);
  c.stroke();
}
function band(c: C, inner: number, outer: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(0, 0, outer, 0, full);
  if (inner > 0) c.arc(0, 0, inner, full, 0, true);
  c.fill("evenodd");
}

function drawFloe(c: C, { safe, next, crack = 0 }: IceFloe, slick: boolean, t: number, moving: boolean) {
  if (safe <= 0) return;
  disc(c, 0, 0.22, safe, "#5fb0d0"); // Dicke der Scholle
  disc(c, 0, 0, safe, slick ? "#b4e1f8" : "#eef9ff");
  c.save();
  c.beginPath();
  c.arc(0, 0, safe, 0, full);
  c.clip();
  if (slick) {
    const shift = moving ? (t * 0.35) % 3 : 0;
    c.strokeStyle = "#ffffffb0";
    for (let x = -18; x < 12; x += 3) {
      c.lineWidth = 0.55;
      c.beginPath();
      c.moveTo(x + shift, -8);
      c.lineTo(x + shift + 8, 8);
      c.stroke();
    }
  }
  // Aufgemaltes Feld wie in Floe.ts: zarte Bahnen und eine Schneeflocke
  arc(c, 0, 0, radii[3] - 0.5, 0.9, "#7fcdf050");
  c.strokeStyle = "#4fb4e080";
  c.lineWidth = 0.1;
  c.beginPath();
  for (let n = 0; n < 6; n++) {
    const a = (n / 6) * full;
    const to = (r: number, off: number) => [Math.cos(a + off) * r, Math.sin(a + off) * r] as const;
    c.moveTo(0, 0);
    c.lineTo(...to(0.85, 0));
    c.moveTo(...to(0.78, 0.32));
    c.lineTo(...to(0.48, 0));
    c.lineTo(...to(0.78, -0.32));
  }
  c.stroke();
  arc(c, 0, 0, 1.12, 0.08, "#4fb4e080");
  // Fugen der Ringe und Segmente
  c.strokeStyle = "#9ccfe3";
  c.lineWidth = 0.035;
  c.beginPath();
  radii.forEach((outer, i) => {
    const inner = radii[i + 1] ?? 0;
    if (inner >= safe) return;
    if (inner) {
      c.moveTo(inner, 0);
      c.arc(0, 0, inner, 0, full);
    }
    const count = inner ? Math.round(outer * 2.1) : 5;
    for (let n = 0; n < count; n++) {
      const a = (n / count) * full;
      c.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      c.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    }
  });
  c.stroke();
  if (next !== undefined) {
    const pulse = moving ? 0.75 + 0.25 * Math.sin(t * 9) : 1;
    band(c, next, safe, `rgba(255, 90, 60, ${(0.16 + 0.34 * crack) * pulse})`);
    // Risse wachsen von außen nach innen
    c.strokeStyle = "#17324d";
    c.lineWidth = 0.07;
    c.lineJoin = "round";
    c.beginPath();
    const count = Math.round(safe * 4);
    for (let n = 0; n < count; n++) {
      const a = (n / count) * full;
      const depth = (safe - next) * (0.25 + 0.75 * crack);
      for (let s = 0; s <= 4; s++) {
        const r = safe - (depth * s) / 4,
          bend = a + (0.14 * Math.sin(n * 5.3 + s * 2.6)) / Math.max(1, r);
        c[s ? "lineTo" : "moveTo"](Math.cos(bend) * r, Math.sin(bend) * r);
      }
    }
    c.stroke();
    if (next > 0) {
      c.setLineDash([0.36, 0.24]);
      arc(c, 0, 0, next, 0.11, "#e8391d");
      c.setLineDash([]);
    }
  }
  c.restore();
  arc(c, 0, 0, safe - 0.05, 0.1, "#ffffff");
}

// Kulisse in der Aufsicht: flache Schollen mit Pinguinen, wie Shore.ts nur Zierde und außerhalb des Feldes
const isles = [[-9.6, -4.6, 1.8, 3], [-8.8, 4.6, 1.5, 2], [9.4, 5.4, 1.6, 3], [8.8, -5.2, 1.3, 2]] as const;
function drawIsles(c: C, start: number, t: number, moving: boolean) {
  isles.forEach(([x, z, r, crew], i) => {
    const pull = 1 - (radii[0] - start) / Math.hypot(x, z);
    c.save();
    c.translate(x * pull, z * pull + (moving ? 0.06 * Math.sin(t * 0.9 + i) : 0));
    disc(c, 0, 0, r + 0.3, "#8fe6ef55");
    disc(c, 0, 0.18, r, "#5fb0d0");
    disc(c, 0, 0, r, "#f7fcff");
    for (let n = 0; n < crew; n++) {
      const px = (n - (crew - 1) / 2) * 0.85,
        hop = moving ? 0.12 * Math.abs(Math.sin(t * 4 + n * 2 + i)) : 0;
      disc(c, px, 0.12, 0.3, "#0b223630");
      const y = -hop - 0.1;
      const egg = (ex: number, ey: number, w: number, h: number, fill: string) => {
        c.fillStyle = fill;
        c.beginPath();
        c.ellipse(px + ex, y + ey, w, h, 0, 0, full);
        c.fill();
      };
      for (const s of [-1, 1]) {
        egg(s * 0.29, 0.02, 0.07, 0.2, "#27345a");
        egg(s * 0.12, 0.34, 0.12, 0.06, "#ff9a2e");
      }
      egg(0, -0.02, 0.28, 0.38, "#27345a");
      egg(0, 0.12, 0.19, 0.22, "#fffaf0");
      for (const s of [-1, 1]) {
        egg(s * 0.09, -0.14, 0.1, 0.1, "#fffaf0");
        egg(s * 0.09, -0.14, 0.035, 0.045, ink);
      }
      egg(0, -0.04, 0.065, 0.04, "#ff9a2e");
    }
    c.restore();
  });
}

function drawWind(c: C, frame: Frame, t: number, moving: boolean) {
  const { wind, floe } = frame;
  if (!wind) return;
  c.save();
  c.rotate(Math.atan2(wind.z, wind.x));
  if (wind.blowing && moving) {
    c.strokeStyle = "#3d8fc7a0";
    c.lineWidth = 0.06;
    c.beginPath();
    for (let n = 0; n < 36; n++) {
      const x = ((n * 3.7 + t * (9 + (n % 5))) % 22) - 11,
        y = ((n * 5.3) % 20) - 10;
      c.moveTo(x, y);
      c.lineTo(x + 1.5, y);
    }
    c.stroke();
  }
  const size = Math.max(0.3, Math.min(1, floe.safe / 4.5));
  c.scale(size, size);
  c.fillStyle = wind.blowing ? "#0f4c80c0" : "#0f4c8080";
  for (const x of [-1.1, 0, 1.1]) {
    c.beginPath();
    for (const [px, py] of [
      [0.45, 0],
      [-0.1, 0.9],
      [-0.5, 0.9],
      [0.05, 0],
      [-0.5, -0.9],
      [-0.1, -0.9],
    ])
      c.lineTo(x + px, py);
    c.fill();
  }
  c.restore();
}

function drawProps(c: C, { bumpers = [], crystal: gem }: Frame, t: number, moving: boolean) {
  for (const { x, z } of bumpers) {
    disc(c, x, z, bumper.radius, "#6cc3ee");
    c.fillStyle = "#e6f7ff";
    c.beginPath();
    for (let n = 0; n < 12; n++) {
      const a = (n / 12) * full,
        r = bumper.radius * (n % 2 ? 0.35 : 0.8);
      c.lineTo(x + Math.cos(a) * r, z + Math.sin(a) * r);
    }
    c.fill();
    arc(c, x, z, bumper.radius, 0.1, "#155a94");
  }
  if (!gem) return;
  const grow = moving ? 1 + 0.12 * Math.sin(t * 5) : 1;
  disc(c, gem.x, gem.z, 0.75 * grow, violet + "38");
  c.fillStyle = violet;
  c.strokeStyle = "#fff";
  c.lineWidth = 0.07;
  c.beginPath();
  for (const [dx, dz] of [
    [0, -0.5],
    [0.34, 0],
    [0, 0.5],
    [-0.34, 0],
  ])
    c.lineTo(gem.x + dx, gem.z + dz);
  c.closePath();
  c.fill();
  c.stroke();
}

// Stoßkreis, Farbring mit Dash-Anzeige und Blickrichtung. Den Avatar darüber setzt die Schleife.
function drawFigure(c: C, b: Shown, online: boolean, cheer: boolean, t: number, moving: boolean) {
  const { x, z } = b;
  const color = online ? hue(b.seat) : "#8b99a6";
  const r = bodyRadius * (b.heavy ? 1.15 : 1);
  if (b.dash) {
    c.strokeStyle = color;
    c.lineWidth = 0.13;
    c.beginPath();
    for (const side of [-0.35, 0, 0.35]) {
      const cos = Math.cos(b.yaw),
        sin = Math.sin(b.yaw);
      const sx = x - cos * 0.7 - sin * side,
        sz = z - sin * 0.7 + cos * side;
      c.moveTo(sx, sz);
      c.lineTo(sx - cos * (side ? 0.7 : 1.1), sz - sin * (side ? 0.7 : 1.1));
    }
    c.stroke();
  }
  disc(c, x + 0.05, z + 0.14, r + 0.2, "#0b223650");
  disc(c, x, z, r + 0.21, ink);
  disc(c, x, z, r, "#f4fbff");
  c.setLineDash([(full * r) / 8]);
  arc(c, x, z, r - 0.04, 0.12, color); // Schwimmreifen
  c.setLineDash([]);
  arc(c, x, z, r + 0.09, 0.15, color, 1 - b.cool / dash.cool);
  c.save();
  c.translate(x, z);
  c.rotate(b.yaw);
  c.fillStyle = color;
  c.strokeStyle = ink;
  c.lineWidth = 0.05;
  c.beginPath();
  c.moveTo(r + 0.56, 0);
  c.lineTo(r + 0.24, 0.2);
  c.lineTo(r + 0.24, -0.2);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
  if (b.heavy) arc(c, x, z, r + 0.34, 0.13, violet, b.heavy / crystal.ticks);
  if (b.state === "edge") arc(c, x, z, r + 0.48 + (moving ? 0.08 * Math.sin(t * 24) : 0), 0.12, "#ff3d1f");
  if (cheer) arc(c, x, z, r + 0.5 + (moving ? 0.12 * Math.sin(t * 6.5) : 0), 0.14, "#ffca53");
}

function drawMark(c: C, m: Mark, now: number, moving: boolean) {
  const k = (now - m.at) / 1000 / lasts[m.kind];
  if (k < 0) return; // Platscher warten, bis die Figur eintaucht
  c.globalAlpha = 1 - k;
  if (m.kind === "splash") {
    if (moving) for (const lag of [0, 0.2, 0.4]) k > lag && arc(c, m.x, m.z, 0.3 + 2 * (k - lag), 0.12, "#ffffff");
    else arc(c, m.x, m.z, 0.8, 0.14, "#ffffff");
  } else if (m.kind === "break" && moving) band(c, m.inner + 0.7 * k, m.outer + 0.7 * k, "#a9dcf0");
  else if (m.kind === "hit" && moving) {
    const reach = 0.4 + m.power * 0.07;
    c.strokeStyle = "#1b6f9e";
    c.lineWidth = 0.09;
    c.beginPath();
    for (let n = 0; n < 9; n++) {
      const a = (n / 9) * full + m.at;
      const near = reach * (0.35 + 0.5 * k),
        far = reach * (0.7 + 0.8 * k);
      c.moveTo(m.x + Math.cos(a) * near, m.z + Math.sin(a) * near);
      c.lineTo(m.x + Math.cos(a) * far, m.z + Math.sin(a) * far);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
}

export function Plan({ seats, read, motion }: { seats: IceSeat[]; read: () => IceTvView; motion: Motion }) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!;
    const c = el.getContext("2d");
    if (!c) return;
    // Die Teilnehmer stehen fest, solange die Bühne lebt.
    const chips = [...root.current!.querySelectorAll<HTMLElement>(".ic-chip")].map((chip) => ({
      chip,
      seat: Number(chip.dataset.seat),
    }));
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    let marks: Mark[] = [];
    let drops = new Map<number, { x: number; z: number; vx: number; vz: number; at: number }>();
    let fit = 0,
      round = -1,
      last = performance.now(),
      id = 0;

    function draw(now: number) {
      id = requestAnimationFrame(draw);
      const width = el.clientWidth,
        height = el.clientHeight;
      const view = read();
      const frame = motion.sample(now);
      if (!frame || !width || !height) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = now / 1000,
        moving = !still.matches;
      if (frame.round !== round) {
        round = frame.round;
        marks = [];
        drops = new Map();
      }
      for (const e of frame.events)
        if (e.kind === "splash") {
          drops.set(e.seat, { x: e.x, z: e.z, vx: e.vx, vz: e.vz, at: now });
          marks.push({ kind: "splash", x: e.x + e.vx * 0.2, z: e.z + e.vz * 0.2, at: now + sinkS * 1000 });
          if (e.by !== undefined) marks.push({ kind: "ko", x: e.x, z: e.z, by: e.by, at: now });
        } else if (e.kind === "hit" || e.kind === "bump")
          marks.push({ kind: "hit", x: e.x, z: e.z, power: e.power, at: now });
        else if (e.kind === "break")
          marks.push({
            kind: "break",
            x: 0,
            z: 0,
            inner: e.radius,
            outer: Math.min(...radii.filter((r) => r > e.radius + 0.01)),
            at: now,
          });
      marks = marks.filter((m) => now - m.at < lasts[m.kind] * 1000);

      // Platz für Rundenanzeige und Zahnrad links, Punkteleiste rechts
      const reach = Math.max(minFit, frame.floe.safe);
      fit = fit && moving ? fit + (reach - fit) * (1 - Math.exp(-dt * 4)) : reach;
      const scale = Math.min(height * 0.94, width * 0.6) / 2 / (fit + 0.9);
      const cx = width * 0.465,
        cy = height * 0.53;
      const ratio = Math.min(2, devicePixelRatio);
      const w = Math.round(width * ratio),
        h = Math.round(height * ratio);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      c!.setTransform(1, 0, 0, 1, 0, 0);
      c!.clearRect(0, 0, w, h);
      c!.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * cx, ratio * cy);

      drawIsles(c!, startRadius(seats.length), t, moving);
      for (const m of marks) if (m.kind === "break") drawMark(c!, m, now, moving);
      if (frame.floe.safe > 0) disc(c!, 0, 0.1, frame.floe.safe + 0.4 + (moving ? 0.08 * Math.sin(t * 1.8) : 0), "#dff5ff55");
      drawFloe(c!, frame.floe, view.mod === "glatt", t, moving);
      drawWind(c!, frame, t, moving);
      drawProps(c!, frame, t, moving);
      const ended = view.phase === "roundEnd" || view.phase === "finished";
      for (const { chip, seat } of chips) {
        const b = frame.bodies.find((p) => p.seat === seat);
        const drop = drops.get(seat);
        const gone = drop ? (now - drop.at) / 1000 / sinkS : 1;
        const out = b?.state === "out";
        chip.hidden = !b || (out && gone >= 1);
        if (!b || chip.hidden) continue;
        const at = out && drop ? { x: drop.x + drop.vx * gone * 0.25, z: drop.z + drop.vz * gone * 0.25 } : b;
        if (!out) drawFigure(c!, b, !!view.seats.find((s) => s.seat === seat)?.online, ended, t, moving);
        const size = 2 * bodyRadius * scale * (b.heavy ? 1.1 : 0.95) * (out ? 1 - gone : 1);
        chip.style.setProperty("--d", size.toFixed(1) + "px");
        place(chip, { x: cx + at.x * scale, y: cy + at.z * scale, visible: true });
      }
      for (const m of marks) if (m.kind === "splash" || m.kind === "hit") drawMark(c!, m, now, moving);

      // Schrift in Pixeln, weil Browser bei Schriftgrößen unter 1 px ungenau werden
      c!.setTransform(ratio, 0, 0, ratio, 0, 0);
      c!.textAlign = "center";
      c!.font = `900 ${Math.round(Math.min(48, Math.max(24, width * 0.026)))}px system-ui, sans-serif`;
      c!.lineWidth = 8;
      c!.lineJoin = "round";
      c!.strokeStyle = ink;
      for (const m of marks) {
        if (m.kind !== "ko") continue;
        const rise = moving ? ((now - m.at) / 1000) * 26 : 0;
        const x = cx + m.x * scale,
          y = cy + m.z * scale - 12 - rise;
        c!.fillStyle = hue(m.by);
        c!.strokeText("+1 KO", x, y);
        c!.fillText("+1 KO", x, y);
      }
    }
    id = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div ref={root} className="ic-plan" aria-hidden="true">
      <canvas ref={canvas} />
      {seats.map((s) => (
        <div key={s.seat} className="ic-chip" data-seat={s.seat} data-off={!s.online || undefined} style={seatStyle(s.seat)}>
          <Avatar compact id={s.character} seat={s.seat} />
          <strong>
            {s.name}
            <BotTag seat={s.seat} />
          </strong>
        </div>
      ))}
    </div>
  );
}
