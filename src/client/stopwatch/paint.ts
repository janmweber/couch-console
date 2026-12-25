// Blinde Stoppuhr: zeichnet Uhr, Blende und Störfeuer. Alle Maße gelten für eine Bühne von 1280 × 720.
import { cardMs, noiseTexts, nowText, timeText, visibleMs, type SwNoise } from "../../shared/stopwatch.ts";
import { swingAt } from "./cues.ts";

export const stageW = 1280;
export const stageH = 720;
const cx = stageW / 2;
const cy = 308;
const radius = 216;
const inner = 178; // Zifferblatt, die Blende deckt genau dieses Rund ab
const dialMs = 12_000; // eine Umdrehung, alle Zielzeiten liegen darin
const shutMs = 250;
const font = "system-ui, sans-serif";

export type Frame = {
  c: CanvasRenderingContext2D;
  targetMs: number;
  t: number; // ms seit dem Start der Uhr, im Countdown negativ
  sinceCard: number; // ms seit Beginn des Countdowns
  noise: SwNoise[];
};

const angle = (ms: number) => (ms / dialMs) * 2 * Math.PI - Math.PI / 2;

function label(c: CanvasRenderingContext2D, text: string, y: number, size: number, color: string) {
  c.font = `900 ${size}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(text, cx, y);
}

// Jede Ziffer bekommt gleich viel Platz, sonst zappelt die Uhr.
function digits(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = "#fff8e6") {
  const wide = (ch: string) => size * (/\d/.test(ch) ? 0.62 : 0.3);
  x -= [...text].reduce((sum, ch) => sum + wide(ch), 0) / 2;
  c.font = `900 ${size}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = color;
  for (const ch of text) {
    c.fillText(ch, x + wide(ch) / 2, y);
    x += wide(ch);
  }
}

function ring(c: CanvasRenderingContext2D, targetMs: number) {
  const brass = c.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  brass.addColorStop(0, "#fbe3a4");
  brass.addColorStop(0.5, "#b98235");
  brass.addColorStop(1, "#f1ca7a");
  c.fillStyle = brass;
  c.fillRect(cx - 22, cy - radius - 34, 44, 44); // Krone
  c.beginPath();
  c.arc(cx, cy, radius, 0, 2 * Math.PI);
  c.fill();
  c.fillStyle = "#1b1428";
  c.beginPath();
  c.arc(cx, cy, inner, 0, 2 * Math.PI);
  c.fill();
  c.lineCap = "round";
  for (let ms = 0; ms < dialMs; ms += 500) {
    const full = ms % 1_000 === 0;
    const a = angle(ms);
    c.strokeStyle = "#3a2410";
    c.lineWidth = full ? 6 : 3;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * (radius - 9), cy + Math.sin(a) * (radius - 9));
    c.lineTo(cx + Math.cos(a) * (radius - (full ? 28 : 20)), cy + Math.sin(a) * (radius - (full ? 28 : 20)));
    c.stroke();
  }
  // Marke der Zielzeit auf dem Rand, sie bleibt auch bei geschlossener Blende sichtbar.
  const a = angle(targetMs);
  c.fillStyle = "#d6263c";
  c.beginPath();
  c.moveTo(cx + Math.cos(a) * (inner + 4), cy + Math.sin(a) * (inner + 4));
  for (const side of [-1, 1])
    c.lineTo(cx + Math.cos(a + side * 0.075) * (radius + 14), cy + Math.sin(a + side * 0.075) * (radius + 14));
  c.closePath();
  c.fill();
}

function hand(c: CanvasRenderingContext2D, ms: number) {
  const a = angle(ms);
  c.strokeStyle = "#ffd23f";
  c.lineWidth = 7;
  c.beginPath();
  c.moveTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
  c.lineTo(cx + Math.cos(a) * (inner - 12), cy + Math.sin(a) * (inner - 12));
  c.stroke();
}

// Zwei Hälften klappen zu. Ist die Blende geschlossen, hängt hier nichts mehr von der Zeit ab.
function shutter(c: CanvasRenderingContext2D, closed: number) {
  const reach = inner * closed;
  c.save();
  c.beginPath();
  c.arc(cx, cy, inner, 0, 2 * Math.PI);
  c.clip();
  for (const side of [-1, 1]) {
    const edge = cy + side * (inner - reach);
    const far = cy + side * inner;
    const steel = c.createLinearGradient(0, far, 0, edge);
    steel.addColorStop(0, "#4b4168");
    steel.addColorStop(1, "#6d6192");
    c.fillStyle = steel;
    c.fillRect(cx - inner, Math.min(edge, far), 2 * inner, Math.abs(far - edge));
    c.fillStyle = "#2b2342";
    for (let y = 36; y < reach; y += 36) c.fillRect(cx - inner, far - side * y, 2 * inner, 3);
    c.fillStyle = "#ffd23f";
    c.fillRect(cx - inner, edge - (side > 0 ? 0 : 5), 2 * inner, 5);
  }
  c.restore();
}

// --- Störfeuer: Alles hängt nur am Störplan. Jeder Störer blendet genau einmal ein und aus, nichts flackert. -------------
const fadeMs = 150;
const fade = (since: number, ms: number) => Math.max(0, Math.min(1, since / fadeMs, (ms - since) / fadeMs));

// Eine falsche Uhr zieht vorbei, abwechselnd links und rechts der echten.
function fakeDigits(c: CanvasRenderingContext2D, n: Extract<SwNoise, { kind: "digits" }>, since: number) {
  const right = n.lane % 2 === 1;
  const drift = (since / n.ms - 0.5) * 110;
  const x = right ? 1_075 - drift : 205 + drift;
  digits(c, timeText(Math.floor((n.from + n.rate * since) / 10) * 10), x, n.lane < 2 ? 150 : 255, 62, "#ffe9b8");
}

function signal(c: CanvasRenderingContext2D, n: Extract<SwNoise, { kind: "flash" }>, since: number) {
  const loud = n.text === nowText;
  const text = noiseTexts[n.text];
  c.translate(1_075, 430);
  c.rotate(loud ? -0.06 : 0.04);
  const grown = 1 + 0.06 * Math.min(1, since / n.ms);
  c.scale(grown, grown);
  c.font = `900 ${loud ? 72 : 33}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  const w = c.measureText(text).width + 40,
    h = loud ? 104 : 72;
  c.fillStyle = loud ? "#d6263c" : "#fff8e6";
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, 20);
  c.fill();
  c.fillStyle = loud ? "#fff8e6" : "#1b1428";
  c.fillText(text, 0, 3);
}

// Das Pendel schlägt außen an, genau dort sitzen auch die Stör-Ticks.
function metronome(c: CanvasRenderingContext2D, swing: number) {
  const x = 205,
    base = 556;
  c.fillStyle = "#7a4a22";
  c.beginPath();
  c.moveTo(x - 74, base);
  c.lineTo(x - 34, base - 196);
  c.lineTo(x + 34, base - 196);
  c.lineTo(x + 74, base);
  c.closePath();
  c.fill();
  c.fillStyle = "#4b2b13";
  c.fillRect(x - 82, base - 12, 164, 16);
  c.save();
  c.translate(x, base - 34);
  c.rotate(0.5 * Math.cos(Math.PI * swing));
  c.strokeStyle = "#fbe3a4";
  c.lineWidth = 7;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, -178);
  c.stroke();
  c.fillStyle = "#ffd23f";
  c.beginPath();
  c.roundRect(-19, -140, 38, 32, 7);
  c.fill();
  c.restore();
}

function disturb(c: CanvasRenderingContext2D, noise: SwNoise[], t: number) {
  c.save();
  c.globalAlpha = Math.min(1, (t - visibleMs) / 250);
  metronome(c, swingAt(noise, t));
  c.restore();
  for (const n of noise) {
    const since = t - n.at;
    if (n.kind === "tempo" || since < 0 || since >= n.ms) continue;
    c.save();
    c.globalAlpha = fade(since, n.ms);
    if (n.kind === "digits") fakeDigits(c, n, since);
    else signal(c, n, since);
    c.restore();
  }
}

export function paint({ c, targetMs, t, sinceCard, noise }: Frame) {
  ring(c, targetMs);
  if (t < 0) {
    if (sinceCard < cardMs) {
      label(c, "ZIELZEIT", cy - 62, 38, "#ffd23f");
      digits(c, timeText(targetMs), cx, cy + 18, 82);
    } else label(c, String(Math.min(3, Math.ceil(-t / 1_000))), cy + 8, 210, "#ffd23f");
    return;
  }
  if (t < visibleMs) {
    hand(c, t);
    digits(c, timeText(Math.floor(t / 10) * 10), cx, cy, 82);
    return;
  }
  const closed = Math.min(1, (t - visibleMs) / shutMs);
  shutter(c, closed);
  if (noise.length) disturb(c, noise, t);
  if (closed < 1) return;
  label(c, "?", cy - 26, 170, "#fff8e6");
  label(c, "WEITERZÄHLEN!", cy + 78, 28, "#ffd23f");
}
