// Balloon Burst: Zeichner der TV-Bühne. Alle Maße gelten für 1280 × 720. Alles folgt aus der Zeit in der Phase, deshalb
// steht das Bild in der Pause still und stimmt auch nach dem Neuladen.
import {
  countdownMs,
  endsAt,
  overText,
  pctAt,
  pctText,
  revealTiming,
  secondsText,
  type BalloonKind,
  type BalloonResult,
  type BalloonTvView,
} from "../../shared/balloon.ts";
import { colors } from "../duel/Booths.tsx";
import { box, clamp, ease, glow, ink, laurel, mix, paper, shade, shadow, stroke, sun, tone, write, type C } from "../pinpoint/stage/craft.ts";
import { chaos, confetti } from "../pinpoint/stage/fx.ts";

export const stageW = 1280;
export const stageH = 720;
const floor = 545; // Oberkante der Theke
const shredMs = 1_300; // so lange fliegen die Gummifetzen
const joltMs = 200;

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

// Aussehen je Typ, in der ganzen Runde für alle Stationen gleich. Es folgt nur aus Typ, Druck und Zeit.
type Look = {
  wide: number; // Breite und Höhe gegenüber der Klassik
  tall: number;
  line: number; // Umriss in px
  rim: number; // Dicke des Gummis als Anteil des Radius
  clear: number; // Deckkraft der Haut
  shakeFrom: number; // ab diesem Druck zittert er
  wobble: number; // langsames Wabern, Anteil der Größe
};
const looks: Record<BalloonKind, Look> = {
  classic: { wide: 1, tall: 1, line: 3.5, rim: 0, clear: 1, shakeFrom: 0.8, wobble: 0 },
  mega: { wide: 1.02, tall: 0.84, line: 6, rim: 0.12, clear: 1, shakeFrom: 0.8, wobble: 0.025 },
  thin: { wide: 0.76, tall: 1.08, line: 2, rim: 0, clear: 0.4, shakeFrom: 0.45, wobble: 0 },
};

// Halbachsen und Mitte über dem Ventil
function shapeOf({ radius }: Station, look: Look, pct: number, wave = 0) {
  const r = radius * sizeAt(pct);
  const rx = r * look.wide * (1 + wave),
    ry = r * look.tall * (1 - wave);
  return { rx, ry, cy: -ry * 1.12 - 4 };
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

// Mischt zwei Farben der Form #rrggbb. Anders als tone() ohne Speicher, weil sich die Hitze laufend ändert.
function blend(from: string, to: string, k: number) {
  const [a, b] = [from, to].map((hex) => parseInt(hex.slice(1), 16));
  const part = (shift: number) => Math.round(mix((a >> shift) & 255, (b >> shift) & 255, k));
  return "#" + ((1 << 24) | (part(16) << 16) | (part(8) << 8) | part(0)).toString(16).slice(1);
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

// Ballon mit Ventil bei (x, neck), wächst nach oben. `pct` 0…1 bestimmt Größe, Streifen und Hitze.
type Pose = { pct: number; sway: number; shake: number; wave: number };
function ballon(c: C, spot: Station, look: Look, color: string, { pct, sway, shake, wave }: Pose) {
  const { rx, ry, cy } = shapeOf(spot, look, pct, wave);
  const heat = clamp((pct - 0.8) / 0.2);
  if (heat) glow(c, spot.x + shake, spot.neck + cy, Math.max(rx, ry) * 1.45, "#ff1f2e", heat * 0.5);
  c.save();
  c.translate(spot.x + shake, spot.neck);
  c.rotate(sway);
  // Schlagschatten auf der Wand dahinter
  c.beginPath();
  c.ellipse(rx * 0.1, cy + ry * 0.14, rx, ry, 0, 0, 7);
  c.fillStyle = `rgb(20 12 45 / ${0.24 * look.clear})`;
  c.fill();

  const tint = blend(color, "#ff1f2e", heat * 0.85);
  const dark = blend(tint, ink, 0.45);
  c.lineWidth = look.line;
  c.strokeStyle = ink;
  c.lineJoin = "round";
  // Knoten mit Wulst
  const knot = look.line + 3.5;
  c.beginPath();
  c.moveTo(-knot, 2);
  c.lineTo(knot, 2);
  c.lineTo(0, -12);
  c.closePath();
  c.fillStyle = dark;
  c.fill();
  c.stroke();
  stroke(c, [[-knot, 3], [knot, 3]], ink, look.line + 5);
  stroke(c, [[-knot, 3], [knot, 3]], tint, look.line + 1);

  c.lineWidth = look.line;
  c.strokeStyle = ink;
  c.beginPath();
  c.moveTo(0, -4);
  c.bezierCurveTo(-rx * 0.5, -ry * 0.28, -rx * 1.02, cy + ry * 0.62, -rx, cy);
  c.bezierCurveTo(-rx * 0.98, cy - ry * 1.36, rx * 0.98, cy - ry * 1.36, rx, cy);
  c.bezierCurveTo(rx * 1.02, cy + ry * 0.62, rx * 0.5, -ry * 0.28, 0, -4);
  c.closePath();
  const r = Math.max(rx, ry);
  const skin = c.createRadialGradient(-rx * 0.35, cy - ry * 0.4, r * 0.05, -rx * 0.05, cy, r * 1.3);
  skin.addColorStop(0, blend(tint, "#ffffff", 0.55));
  skin.addColorStop(0.42, tint);
  skin.addColorStop(1, dark);
  c.globalAlpha = look.clear;
  c.fillStyle = skin;
  c.fill();
  c.globalAlpha = 1;
  if (look.rim) {
    // Dickes Gummi: dunkler Rand nach innen
    c.save();
    c.clip();
    c.lineWidth = 2 * r * look.rim;
    c.strokeStyle = "#1d163340";
    c.stroke();
    c.restore();
  }
  c.stroke();

  // Dehnungsstreifen: Das Gummi wird in der zweiten Hälfte sichtbar straff.
  const taut = clamp((pct - 0.5) / 0.5);
  if (taut) {
    c.beginPath();
    for (const u of [-0.62, -0.3, 0.3, 0.62]) {
      c.moveTo(u * rx * 0.55, cy + ry * 0.74);
      c.quadraticCurveTo(u * rx * 1.45, cy, u * rx * 0.6, cy - ry * 0.74);
    }
    c.strokeStyle = `rgb(255 255 255 / ${0.42 * taut})`;
    c.lineWidth = Math.max(1.5, r * 0.022);
    c.lineCap = "round";
    c.stroke();
  }
  // Glanzlicht oben links, Widerschein unten rechts
  c.beginPath();
  c.ellipse(-rx * 0.42, cy - ry * 0.46, rx * 0.13, ry * 0.27, 0.62, 0, 7);
  c.fillStyle = "#ffffffc4";
  c.fill();
  c.beginPath();
  c.ellipse(-rx * 0.6, cy - ry * 0.08, rx * 0.05, ry * 0.08, 0.2, 0, 7);
  c.fillStyle = "#ffffff96";
  c.fill();
  c.beginPath();
  c.ellipse(0, cy, rx * 0.84, ry * 0.84, 0, 0.35, 1.15);
  c.strokeStyle = "#ffffff4d";
  c.lineWidth = Math.max(2, r * 0.05);
  c.lineCap = "round";
  c.stroke();
  c.restore();
}
export const sizeAt = (pct: number) => 0.3 + 0.7 * clamp(pct) ** 0.85;

// Schlaffer Rest am Ventil
function scrap(c: C, { x, neck }: Station, color: string) {
  const points = [[x, neck], [x - 8, neck - 13], [x + 5, neck - 20]] as const;
  stroke(c, points, ink, 13);
  stroke(c, points, color, 7);
}

// Blitz, Druckwelle und Gummifetzen, allein aus dem Alter in ms.
function burst(c: C, s: Station, look: Look, color: string, age: number, seed: number) {
  if (age < 0 || age >= shredMs) return;
  const y = s.neck + shapeOf(s, look, 1).cy;
  const r = s.radius;
  c.save();
  if (age < 150) {
    const k = age / 150;
    glow(c, s.x, y, r * 2.1, "#fff3b8", 1 - k);
    c.globalAlpha = 1 - k * k;
    c.beginPath();
    for (let i = 0; i < 24; i++) {
      const reach = r * (i % 2 ? 0.62 : 1.1 + 0.45 * chaos(seed + i)) * (0.7 + 0.5 * k);
      const a = (i / 24) * 2 * Math.PI;
      c.lineTo(s.x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    }
    c.closePath();
    c.fillStyle = "#fffbe6";
    c.fill();
  }
  if (age < 280) {
    const k = age / 280;
    c.globalAlpha = 0.8 * (1 - k);
    c.beginPath();
    c.arc(s.x, y, r * (0.9 + 0.9 * ease(k)), 0, 7);
    c.strokeStyle = "#ffffff";
    c.lineWidth = 12 * (1 - k) + 1;
    c.stroke();
  }
  const t = age / 1_000;
  const slowed = (1 - Math.exp(-3 * t)) / 3; // Luft bremst die leichten Fetzen
  const tints = [color, tone(color, 0.3), tone(color, -0.3)];
  c.globalAlpha = clamp((shredMs - age) / 300);
  c.strokeStyle = ink;
  c.lineWidth = 2;
  for (let i = 0; i < 18; i++) {
    const a = chaos(seed + i) * 2 * Math.PI;
    const way = r * 0.55 + (260 + 520 * chaos(seed + i + 50)) * slowed;
    const size = r * (0.1 + 0.15 * chaos(seed + i + 90));
    c.save();
    c.translate(s.x + Math.cos(a) * way, y + Math.sin(a) * way + 430 * t * t);
    c.rotate(a + t * (chaos(seed + i + 130) * 16 - 8));
    c.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(t * 7 + i)));
    c.beginPath();
    c.moveTo(-size, 0);
    c.quadraticCurveTo(-size * 0.2, -size * 1.1, size, -size * 0.3);
    c.quadraticCurveTo(size * 0.1, size * 0.2, size * 0.4, size * 0.8);
    c.quadraticCurveTo(-size * 0.5, size * 0.5, -size, 0);
    c.fillStyle = tints[i % 3];
    c.fill();
    c.stroke();
    c.restore();
  }
  c.restore();
}

// Kurzer Bildstoß je Platzer in Bühnenpixeln. Bei weniger Bewegung ruft ihn niemand auf.
export function jolt({ phase, results }: BalloonTvView, elapsed: number): readonly [number, number] {
  let x = 0,
    y = 0;
  if (phase === "reveal")
    for (const r of results ?? []) {
      const age = r.outcome === "bust" ? elapsed - endsAt(results!, r.seat) : -1;
      if (age < 0 || age >= joltMs) continue;
      const power = 8 * (1 - age / joltMs) ** 2;
      x += Math.sin(age / 11 + r.seat) * power;
      y += Math.cos(age / 8 + r.seat) * power * 0.7;
    }
  return [x, y];
}

// So prall wäre es gegangen.
function ghost(c: C, spot: Station, look: Look, pct: number) {
  const { rx, ry, cy } = shapeOf(spot, look, pct);
  c.save();
  c.beginPath();
  c.ellipse(spot.x, spot.neck + cy, rx, ry * 1.02, 0, 0, 7);
  c.setLineDash([9, 9]);
  c.strokeStyle = "#ffffff99";
  c.lineWidth = 3;
  c.stroke();
  c.restore();
}

// --- Foto-Finish: Der Maßstab steht hinter dem Ballon, abgelesen wird an dessen Oberkante. ------------
const crestOf = (spot: Station, look: Look, pct: number) => {
  const { ry, cy } = shapeOf(spot, look, pct);
  return spot.neck + cy - ry * 1.02;
};
const boardOf = ({ width, radius }: Station) => Math.min(width - 8, radius * 2 + 24);

function scale(c: C, spot: Station, look: Look, first: boolean) {
  const w = boardOf(spot),
    x = spot.x - w / 2;
  const top = Math.max(90, crestOf(spot, look, 1) - 12); // unter der Kopfzeile
  const h = spot.neck + 6 - top;
  box(c, x, top, w, h, 12, shade(c, top, top + h, ["#1d0d3dc4", "#1d0d3d6b"]));
  if (first) laurel(c, x, top, w, h, 12);
  for (let p = 0; p < 100; p += 10) {
    const y = crestOf(spot, look, p / 100);
    const long = p % 50 ? 9 : 18;
    for (const [edge, way] of [[x + 5, 1], [x + w - 5, -1]] as const)
      stroke(c, [[edge, y], [edge + way * long, y]], p % 50 ? "#ffffff80" : "#ffffffd0", 3);
  }
  // 100 %: Hier platzt er.
  const limit = crestOf(spot, look, 1);
  stroke(c, [[x + 6, limit], [x + w - 6, limit]], "#ff5a4f", 5);
}

// Strich an der Stelle des Stopps, zieht sich mit k von der Mitte nach außen.
function notch(c: C, spot: Station, y: number, color: string, k: number) {
  const half = (boardOf(spot) / 2) * k;
  stroke(c, [[spot.x - half, y], [spot.x + half, y]], ink, 10);
  stroke(c, [[spot.x - half, y], [spot.x + half, y]], color, 5);
}

// Wie viel der knappsten Leistung bis zum Knall gefehlt hat
const spareText = (ms: number) => (ms < 50 ? "hauchdünn!" : "noch " + secondsText(ms));

export function drawStage({ c, game, elapsed, calm }: Frame) {
  const { phase, seats, results, burstMs = 0 } = game;
  const spots = stations(seats.length);
  const look = looks[game.balloon ?? "classic"];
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
    const first = !!result?.winner && !!game.settled; // vor `settled` bleibt offen, wer vorn liegt
    return { s, spot: spots[i], color: colors[(s.seat - 1) % colors.length], result, end, idle, popped, stopped, pct, first };
  });

  if (results) {
    c.save();
    c.globalAlpha = clamp(t / 500);
    for (const { spot, first } of each) scale(c, spot, look, first);
    c.restore();
  }
  for (const { s, spot, color, idle, popped, stopped } of each) {
    const works = pumping ? !s.done : phase === "reveal" && !idle && !popped && !stopped && t >= revealTiming.runAt;
    pump(c, spot, color, works ? beat : 0);
  }
  for (const { s, spot, color, popped, stopped, idle, pct } of each) {
    if (popped) {
      scrap(c, spot, color);
      continue;
    }
    if (stopped && common > pct) ghost(c, spot, look, common);
    const strain = !idle && !stopped && phase === "reveal" ? clamp((pct - look.shakeFrom) / (1 - look.shakeFrom)) : 0;
    const swing = pumping ? 0 : s.seat; // beim Pumpen schwingen alle im Gleichtakt
    const free = !calm && !stopped;
    ballon(c, spot, look, color, {
      pct,
      sway: free ? Math.sin(elapsed / 600 + swing) * 0.035 : 0,
      shake: free ? Math.sin(elapsed / 17 + swing) * 5 * strain : 0,
      // Langsames Wabern je Typ, dazu ein schnelles Wackeln unter Druck
      wave: free ? Math.sin(elapsed / 420 + swing) * look.wobble + Math.sin(elapsed / 60 + swing) * 0.015 * strain : 0,
    });
  }
  if (!calm)
    for (const { s, spot, color, end, popped } of each) if (popped) burst(c, spot, look, color, t - end, s.seat * 17);

  // Schrift liegt über allen Ballons.
  for (const { spot, end, popped, stopped, pct, result, first } of each) {
    const max = Math.min(spot.width * 1.5, 250);
    if (result?.outcome === "none") write(c, "Nicht gepumpt", spot.x, spot.neck - spot.radius, { size: 26, max: Math.min(spot.width - 8, max) });
    if (!result || (!popped && !stopped)) continue;
    const k = calm || !Number.isFinite(t) ? 1 : ease((t - end) / 220);
    const crest = crestOf(spot, look, pct);
    if (stopped) notch(c, spot, crest, first ? sun : paper, k);
    c.save();
    c.translate(spot.x, stopped ? crest + 32 : spot.neck + shapeOf(spot, look, 1).cy);
    c.scale(mix(1.5, 1, k), mix(1.5, 1, k));
    c.globalAlpha = clamp(k * 2);
    if (stopped) {
      write(c, pctText(result.pct!), 0, 0, { size: first ? 48 : 42, max, color: first ? sun : undefined });
      if (first) write(c, spareText(burstMs * (1 - result.pct! / 100)), 0, 38, { size: 26, max });
    } else {
      // Ohne Knall und Fetzen tritt ein ruhiges Schild an die Stelle des Ballons.
      if (calm) box(c, -max / 2 + 6, -44, max - 12, 92, 14, "#2b1557f0", 3.5);
      write(c, "Geplatzt!", 0, -14, { size: 38, max: max - 24, color: "#ff8a80" });
      write(c, overText(result.overMs!), 0, 24, { size: 24, max: max - 24 });
    }
    c.restore();
  }
  if (!calm && game.settled)
    for (const { s, spot, pct, first } of each)
      if (first) confetti(c, spot.x, crestOf(spot, look, pct), t - revealTiming.settleAt, s.seat);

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
