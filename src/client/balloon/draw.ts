// Balloon Burst: Zeichner der TV-Bühne. Alle Maße gelten für 1280 × 720. Alles folgt aus der Zeit in der Phase, deshalb
// steht das Bild in der Pause still und stimmt auch nach dem Neuladen.
import {
  countdownMs,
  endsAt,
  overText,
  pctAt,
  pctText,
  revealTiming,
  type BalloonResult,
  type BalloonTvView,
} from "../../shared/balloon.ts";
import { colors } from "../duel/Booths.tsx";
import { box, clamp, ease, glow, ink, mix, shade, shadow, stroke, sun, tone, write, type C } from "../pinpoint/stage/craft.ts";
import { chaos, spray } from "../pinpoint/stage/fx.ts";

export const stageW = 1280;
export const stageH = 720;
const floor = 545; // Oberkante der Theke
const popMs = 700;

export type Station = { x: number; width: number; neck: number; radius: number };
export type Frame = {
  c: C;
  game: BalloonTvView;
  elapsed: number; // ms seit Beginn der Phase
  calm: boolean; // weniger Bewegung gewünscht
  left: number; // sichtbarer Rand, auf breiten Bildschirmen kleiner als 0 bzw. größer als 1280
  right: number;
};

// Ab fünf Personen stehen die Ballons abwechselnd tief und hoch, sonst überdeckten sie sich.
export function stations(n: number): Station[] {
  const width = Math.min(250, 1180 / n);
  return Array.from({ length: n }, (_, i) => ({
    x: stageW / 2 + (i - (n - 1) / 2) * width,
    width,
    neck: n > 4 && i % 2 ? 312 : 440,
    radius: n > 4 ? 94 : Math.min(140, width * 0.47),
  }));
}

export function drawBackdrop(c: C, left: number, right: number) {
  const wide = right - left;
  c.fillStyle = shade(c, 0, stageH, ["#241552", "#5b2a86", "#d8568b", "#ffb072"]);
  c.fillRect(left, 0, wide, stageH);
  // Zeltbahnen
  const band = 92;
  for (let i = Math.floor(left / band); i * band < right; i++) {
    if (i % 2) continue;
    c.beginPath();
    c.moveTo(stageW / 2 + (i * band - stageW / 2) * 0.35, 60);
    c.lineTo(stageW / 2 + ((i + 1) * band - stageW / 2) * 0.35, 60);
    c.lineTo((i + 1) * band * 1.3 - stageW * 0.15, floor);
    c.lineTo(i * band * 1.3 - stageW * 0.15, floor);
    c.fillStyle = "#ffffff12";
    c.fill();
  }
  // Lichterketten
  for (const [base, sag, seed] of [[104, 58, 0], [128, 92, 40]] as const) {
    const at = (x: number) => base + sag * Math.sin((((((x - left) / 320) % 1) + 1) % 1) * Math.PI);
    c.beginPath();
    for (let x = left; x <= right + 10; x += 10) c.lineTo(x, at(x));
    c.strokeStyle = "#1d163388";
    c.lineWidth = 3;
    c.stroke();
    for (let i = 0, x = left + 20; x < right; i++, x += 40) {
      const color = colors[Math.floor(chaos(i + seed) * colors.length)];
      glow(c, x, at(x) + 8, 26, color, 0.5);
      c.beginPath();
      c.arc(x, at(x) + 8, 5, 0, 7);
      c.fillStyle = tone(color, 0.5);
      c.fill();
    }
  }
  // Theke
  c.fillStyle = shade(c, floor, stageH, ["#8a3b5e", "#4a1f4c", "#2a1236"]);
  c.fillRect(left, floor, wide, stageH - floor);
  c.fillStyle = "#ffd9a855";
  c.fillRect(left, floor, wide, 5);
}

function blend(from: string, to: string, k: number) {
  const [a, b] = [from, to].map((hex) => parseInt(hex.slice(1), 16));
  const part = (shift: number) => Math.round(mix((a >> shift) & 255, (b >> shift) & 255, k));
  return `rgb(${part(16)} ${part(8)} ${part(0)})`;
}

function pump(c: C, { x, neck, width }: Station, color: string, lift: number) {
  const px = x + Math.min(34, width * 0.2);
  const top = 468;
  shadow(c, px, floor + 6, 40, 8);
  // Schlauch vom Fuß der Pumpe zum Ventil
  c.beginPath();
  c.moveTo(px - 18, floor - 14);
  c.bezierCurveTo(x - 34, floor - 6, x - 6, neck + 60, x, neck + 8);
  c.strokeStyle = ink;
  c.lineWidth = 13;
  c.lineCap = "round";
  c.stroke();
  c.strokeStyle = tone(color, -0.35);
  c.lineWidth = 7;
  c.stroke();
  // Kolben und Griff
  const handle = top - 34 + lift * 26;
  stroke(c, [[px, handle], [px, top + 6]], ink, 11);
  stroke(c, [[px, handle], [px, top + 6]], "#d9dbea", 6);
  box(c, px - 27, handle - 7, 54, 14, 7, tone(color, 0.25), 3.5);
  box(c, px - 16, top, 32, floor - top - 4, 7, shade(c, px - 16, px + 16, [tone(color, 0.35), color, tone(color, -0.4)], true), 3.5);
  box(c, px - 28, floor - 10, 56, 13, 5, tone(color, -0.5), 3.5);
}

// Ballon mit Ventil bei (x, neck), wächst nach oben. `pct` 0…1 bestimmt Größe und Hitze.
function ballon(c: C, { x, neck, radius }: Station, color: string, pct: number, sway: number, shake: number) {
  const r = radius * sizeAt(pct);
  const heat = clamp((pct - 0.8) / 0.2);
  c.save();
  c.translate(x + shake, neck);
  c.rotate(sway);
  const tint = blend(color, "#ff1f2e", heat * 0.85);
  c.beginPath();
  c.moveTo(-6, 2);
  c.lineTo(6, 2);
  c.lineTo(0, -10);
  c.closePath();
  c.fillStyle = tint;
  c.fill();
  c.lineWidth = 3.5;
  c.strokeStyle = ink;
  c.lineJoin = "round";
  c.stroke();
  const cy = -r * 1.12 - 4;
  c.beginPath();
  c.moveTo(0, -4);
  c.bezierCurveTo(-r * 0.5, -r * 0.28, -r * 1.02, cy + r * 0.62, -r, cy);
  c.bezierCurveTo(-r * 0.98, cy - r * 1.36, r * 0.98, cy - r * 1.36, r, cy);
  c.bezierCurveTo(r * 1.02, cy + r * 0.62, r * 0.5, -r * 0.28, 0, -4);
  c.closePath();
  c.fillStyle = tint;
  c.fill();
  const light = c.createRadialGradient(-r * 0.35, cy - r * 0.45, r * 0.05, 0, cy, r * 1.25);
  light.addColorStop(0, "#ffffffb8");
  light.addColorStop(0.35, "#ffffff1c");
  light.addColorStop(1, "#1d163370");
  c.fillStyle = light;
  c.fill();
  c.stroke();
  c.restore();
}
export const sizeAt = (pct: number) => 0.3 + 0.7 * clamp(pct) ** 0.85;

function burst(c: C, s: Station, color: string, age: number, seed: number, calm: boolean) {
  const y = s.neck - s.radius * 1.12;
  if (!calm) {
    if (age < 160) glow(c, s.x, y, s.radius * 1.9, "#fff3b8", 1 - age / 160);
    spray(c, { x: s.x, y, age, seed: seed * 17, tints: [color, tone(color, 0.35), tone(color, -0.3)], n: 26, life: popMs + 500, spread: Math.PI, speed: 620, gravity: 900, size: 11, flat: true });
  }
  // Schlaffer Rest am Ventil
  stroke(c, [[s.x, s.neck], [s.x - 8, s.neck - 13], [s.x + 5, s.neck - 20]], ink, 13);
  stroke(c, [[s.x, s.neck], [s.x - 8, s.neck - 13], [s.x + 5, s.neck - 20]], color, 7);
}

// So prall wäre es gegangen.
function ghost(c: C, { x, neck, radius }: Station, pct: number) {
  const r = radius * sizeAt(pct);
  c.save();
  c.beginPath();
  c.ellipse(x, neck - r * 1.12 - 4, r, r * 1.02, 0, 0, 7);
  c.setLineDash([9, 9]);
  c.strokeStyle = "#ffffff99";
  c.lineWidth = 3;
  c.stroke();
  c.restore();
}

export function drawStage({ c, game, elapsed, calm }: Frame) {
  const { phase, seats, results } = game;
  const spots = stations(seats.length);
  // Nach der Auflösung bleibt ihr letztes Bild stehen.
  const t = phase === "reveal" ? elapsed : Infinity;
  const common = pctAt(clamp((t - revealTiming.runAt) / revealTiming.run));
  const pumping = phase === "pump";
  // Während alle pumpen, bewegt sich jede Station gleich. Größe oder Dauer sind nicht zu erkennen (Spec 5.1).
  const beat = calm ? 0 : 0.5 - 0.5 * Math.cos(elapsed / 170);

  const each = seats.map((s, i) => {
    const result: BalloonResult | undefined = results?.find((r) => r.seat === s.seat);
    const end = results ? endsAt(results, s.seat) : 0;
    const idle = !result || result.outcome === "none";
    const popped = result?.outcome === "bust" && t >= end;
    const stopped = result?.outcome === "safe" && t >= end;
    const pct = idle ? 0 : stopped ? result!.pct! / 100 : common;
    return { s, spot: spots[i], color: colors[(s.seat - 1) % colors.length], result, end, idle, popped, stopped, pct };
  });

  for (const { s, spot, color, idle, popped, stopped } of each) {
    const works = pumping ? !s.done : phase === "reveal" && !idle && !popped && !stopped && t >= revealTiming.runAt;
    pump(c, spot, color, works ? beat : 0);
  }
  for (const { s, spot, color, end, popped, stopped, idle, pct, result } of each) {
    if (popped) {
      burst(c, spot, color, Number.isFinite(t) ? t - end : Infinity, s.seat, calm);
      continue;
    }
    if (stopped && common > pct) ghost(c, spot, common);
    if (result?.winner && game.settled) glow(c, spot.x, spot.neck - spot.radius, spot.radius * 1.8, sun, 0.75);
    const moving = !idle && !stopped && phase === "reveal";
    const heat = clamp((pct - 0.8) / 0.2);
    const shake = moving && !calm ? Math.sin(elapsed / 17 + s.seat) * 5 * heat : 0;
    const sway = calm || stopped ? 0 : Math.sin(elapsed / 600 + (pumping ? 0 : s.seat)) * 0.035;
    ballon(c, spot, color, pct, sway, shake);
  }

  // Schrift liegt über allen Ballons.
  for (const { spot, end, popped, stopped, pct, result } of each) {
    if (result?.outcome === "none") write(c, "Nicht gepumpt", spot.x, spot.neck - spot.radius, { size: 26, max: Math.min(spot.width * 1.5, 250) });
    if (!result || (!popped && !stopped)) continue;
    const k = calm || !Number.isFinite(t) ? 1 : ease((t - end) / 220);
    const y = spot.neck - spot.radius * (stopped ? sizeAt(pct) : 1) * 1.12 - 4;
    c.save();
    c.translate(spot.x, y);
    c.scale(mix(1.5, 1, k), mix(1.5, 1, k));
    c.globalAlpha = clamp(k * 2);
    const max = Math.min(spot.width * 1.5, 250);
    if (stopped) write(c, pctText(result.pct!), 0, 0, { size: 42, max, color: result.winner && game.settled ? sun : undefined });
    else {
      write(c, "Geplatzt!", 0, -14, { size: 38, max, color: "#ff8a80" });
      write(c, overText(result.overMs!), 0, 24, { size: 24, max });
    }
    c.restore();
  }

  if (phase === "countdown") {
    const left = Math.ceil((countdownMs - elapsed) / 1000);
    if (left >= 1 && left <= 3) bang(c, String(left), (countdownMs - elapsed) % 1000, calm);
  } else if (pumping && elapsed < 800) bang(c, "PUMPT!", 1000 - elapsed, calm);
}

// Große Zahl in der Mitte, springt kurz auf.
function bang(c: C, text: string, rest: number, calm: boolean) {
  const k = calm ? 1 : ease((1000 - rest) / 250);
  c.save();
  c.translate(stageW / 2, 400);
  c.scale(mix(1.6, 1, k), mix(1.6, 1, k));
  c.globalAlpha = clamp(k * 1.5);
  write(c, text, 0, 0, { size: 170, color: sun });
  c.restore();
}
