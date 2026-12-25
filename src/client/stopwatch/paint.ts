// Blinde Stoppuhr: zeichnet Showbühne, Chronometer, Blende und Störfeuer. Alle Maße gelten für eine Bühne von 1280 × 720.
import { cardMs, noiseTexts, nowText, timeText, visibleMs, type SwNoise } from "../../shared/stopwatch.ts";
import { colors } from "../duel/Booths.tsx";
import { backdrop, clamp, ease, glow, mix, paper, shade, shadow, stageW, sun, type C } from "../pinpoint/stage/craft.ts";
import { paintBeam, type Beam } from "./beam.ts";
import { swingAt } from "./cues.ts";

const cx = stageW / 2;
const cy = 308;
const radius = 216;
const inner = 178; // Zifferblatt, die Blende deckt genau dieses Rund ab
const dialMs = 12_000; // eine Umdrehung, alle Zielzeiten liegen darin
const shutMs = 250;
const openMs = 350; // Auflösung: Blende auf …
const clearMs = 800; // … und die Uhr macht dem Zeitstrahl Platz
const font = "system-ui, sans-serif";

export type Frame = {
  c: C;
  targetMs: number;
  t: number; // ms seit dem Start der Uhr, im Countdown negativ
  sinceCard: number; // ms seit Beginn des Countdowns
  noise: SwNoise[];
  reveal?: { since: number; beam: Beam }; // Auflösung
  calm: boolean; // weniger Bewegung gewünscht
  left: number; // sichtbarer Rand; auf breiten Bildschirmen kleiner als 0 bzw. größer als 1280
  right: number;
  top: number;
  bottom: number;
};

const angle = (ms: number) => (ms / dialMs) * 2 * Math.PI - Math.PI / 2;

function label(c: C, text: string, x: number, y: number, size: number, color: string) {
  c.font = `900 ${size}px ${font}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(text, x, y);
}

// Jede Ziffer bekommt gleich viel Platz, sonst zappelt die Uhr.
function digits(c: C, text: string, x: number, y: number, size: number, color = "#fff8e6") {
  const wide = (ch: string) => size * (/\d/.test(ch) ? 0.62 : 0.3);
  x -= [...text].reduce((sum, ch) => sum + wide(ch), 0) / 2;
  for (const ch of text) {
    label(c, ch, x + wide(ch) / 2, y, size, color);
    x += wide(ch);
  }
}

// --- Bühne -----------------------------------------------------------------------------------------
// Vorhang und Boden bewegen sich nie und werden nur einmal gemalt.
function hall({ c, left, right, top, bottom }: Frame) {
  const floor = 530;
  for (let x = Math.floor(left / 80) * 80; x < right; x += 80) {
    c.fillStyle = shade(c, x, x + 80, ["#0b061c66", "#8476b51f", "#0b061c66"], true);
    c.fillRect(x, top, 80, floor - top);
  }
  c.fillStyle = shade(c, floor, bottom, ["#4a3420", "#1d1220"]);
  c.fillRect(left, floor, right - left, bottom - floor);
  c.fillStyle = "#e5c07b66";
  c.fillRect(left, floor, right - left, 3);
}

// Zwei Scheinwerfer finden im Countdown die Uhr und schwenken zur Auflösung auf den Strahl. Dazwischen stehen sie still:
// Ein gleichmäßiges Pendeln wäre ein Taktgeber.
function lights({ c, sinceCard, reveal, calm, top }: Frame) {
  const found = calm ? 1 : ease(sinceCard / 1_200);
  const parted = calm || !reveal ? 0 : ease(reveal.since / clearMs);
  for (const side of [-1, 1]) {
    const lamp = cx + side * 520;
    const x = cx + side * (mix(430, 0, found) + 300 * parted);
    const y = mix(470, cy, found) + 14 * parted;
    const spread = 230;
    const light = c.createLinearGradient(lamp, top, x, y);
    light.addColorStop(0, "#ffe9b84d");
    light.addColorStop(1, "#ffe9b800");
    c.fillStyle = light;
    c.beginPath();
    c.moveTo(lamp - 16, top);
    c.lineTo(lamp + 16, top);
    c.lineTo(x + spread, y);
    c.lineTo(x - spread, y);
    c.closePath();
    c.fill();
    glow(c, x, y, 330, "#ffe9b8", 0.16);
  }
}

// --- Chronometer -----------------------------------------------------------------------------------
function brass(c: C, x: number, y: number, r: number) {
  const g = c.createLinearGradient(x - r, y - r, x + r, y + r);
  ["#fff0c4", "#e0ab55", "#8f5f24", "#e8bd6c", "#9a6a2c"].forEach((color, i) => g.addColorStop(i / 4, color));
  return g;
}

function disc(c: C, r: number, fill: string | CanvasGradient) {
  c.beginPath();
  c.arc(cx, cy, r, 0, 7);
  c.fillStyle = fill;
  c.fill();
}

function housing(c: C, targetMs: number) {
  shadow(c, cx, cy + radius + 40, 190, 20, 0.45);
  // Bügel, Krone und die beiden Drücker
  c.strokeStyle = brass(c, cx, cy - radius - 40, 40);
  c.lineWidth = 9;
  c.beginPath();
  c.arc(cx, cy - radius - 22, 30, Math.PI, 0);
  c.stroke();
  for (const turn of [-0.62, 0, 0.62]) {
    c.save();
    c.translate(cx, cy);
    c.rotate(turn);
    const w = turn ? 30 : 52;
    c.fillStyle = shade(c, -w / 2, w / 2, ["#8f5f24", "#ffe7ad", "#8f5f24"], true);
    c.beginPath();
    c.roundRect(-w / 2, -radius - (turn ? 16 : 28), w, 40, 6);
    c.fill();
    if (!turn) {
      c.fillStyle = "#5d3b14";
      for (let x = -18; x <= 18; x += 9) c.fillRect(x - 1.5, -radius - 25, 3, 20);
    }
    c.restore();
  }
  disc(c, radius, brass(c, cx, cy, radius));
  disc(c, radius - 7, "#6b4419");
  disc(c, radius - 9, "#f3dfae"); // Skalenring
  disc(c, inner + 4, "#6b4419");
  const face = c.createRadialGradient(cx, cy - 60, 20, cx, cy, inner);
  face.addColorStop(0, "#352a52");
  face.addColorStop(1, "#150f24");
  disc(c, inner, face);

  c.lineCap = "round";
  c.strokeStyle = "#3a2410";
  for (let ms = 0; ms < dialMs; ms += 500) {
    if (ms % 3_000 === 0) continue;
    const a = angle(ms);
    const full = ms % 1_000 === 0;
    c.lineWidth = full ? 5 : 3;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * (radius - 14), cy + Math.sin(a) * (radius - 14));
    c.lineTo(cx + Math.cos(a) * (radius - (full ? 29 : 22)), cy + Math.sin(a) * (radius - (full ? 29 : 22)));
    c.stroke();
  }
  for (const s of [3, 6, 9, 12]) {
    const a = angle(s * 1_000);
    label(c, String(s), cx + Math.cos(a) * 195, cy + Math.sin(a) * 195 + 1, 24, "#3a2410");
  }
  // Marke der Zielzeit auf dem Rand, sie bleibt auch bei geschlossener Blende sichtbar.
  const a = angle(targetMs);
  c.beginPath();
  c.moveTo(cx + Math.cos(a) * (inner + 2), cy + Math.sin(a) * (inner + 2));
  for (const side of [-1, 1])
    c.lineTo(cx + Math.cos(a + side * 0.075) * (radius + 14), cy + Math.sin(a + side * 0.075) * (radius + 14));
  c.closePath();
  c.fillStyle = "#d6263c";
  c.fill();
  c.strokeStyle = paper;
  c.lineWidth = 3;
  c.stroke();
}

function hand(c: C, ms: number) {
  const a = angle(ms);
  c.lineCap = "round";
  for (const [width, color] of [[11, "#0b061c88"], [6, sun]] as const) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118);
    c.lineTo(cx + Math.cos(a) * (inner - 10), cy + Math.sin(a) * (inner - 10));
    c.stroke();
  }
}

// Lichtkante auf dem Glas
function glass(c: C) {
  c.save();
  c.beginPath();
  c.arc(cx, cy, inner, 0, 7);
  c.clip();
  c.fillStyle = shade(c, cy - inner, cy + 20, ["#ffffff2b", "#ffffff00"]);
  c.beginPath();
  c.ellipse(cx - 30, cy - 118, 165, 92, -0.25, 0, 7);
  c.fill();
  c.restore();
}

// Zwei Hälften aus Lamellen klappen zu. Ist die Blende geschlossen, hängt hier nichts mehr von der Zeit ab.
function shutter(c: C, closed: number, calm: boolean) {
  if (closed <= 0) return;
  const slat = 36;
  c.save();
  if (calm) c.globalAlpha *= closed;
  c.beginPath();
  c.arc(cx, cy, inner, 0, 7);
  c.clip();
  for (const side of [-1, 1]) {
    c.save();
    c.translate(cx, cy);
    c.scale(1, side);
    c.translate(0, calm ? 0 : inner * (1 - closed));
    for (let y = 0; y < inner; y += slat) {
      c.fillStyle = shade(c, y, y + slat, ["#8a7db3", "#5f5386", "#3d3460"]);
      c.fillRect(-inner, y, 2 * inner, slat);
      c.fillStyle = "#1b1428";
      c.fillRect(-inner, y + slat - 2, 2 * inner, 2);
    }
    c.fillStyle = sun;
    c.fillRect(-inner, 0, 2 * inner, 4);
    c.restore();
  }
  if (closed >= 1) {
    c.beginPath();
    c.roundRect(cx - 142, cy - 112, 284, 224, 26);
    c.fillStyle = "#1b1428e0";
    c.fill();
    c.strokeStyle = "#e5c07b";
    c.lineWidth = 4;
    c.stroke();
    label(c, "?", cx, cy - 20, 160, "#fff8e6");
    label(c, "WEITERZÄHLEN!", cx, cy + 82, 27, sun);
  }
  c.restore();
}

function goal(c: C, targetMs: number) {
  label(c, "ZIELZEIT", cx, cy - 62, 38, sun);
  digits(c, timeText(targetMs), cx, cy + 18, 78);
}

function chronometer({ c, targetMs, t, sinceCard, reveal, calm }: Frame) {
  const gone = reveal ? clamp((reveal.since - openMs) / (clearMs - openMs)) : 0;
  if (gone >= 1) return;
  c.save();
  c.globalAlpha = 1 - gone;
  if (gone && !calm) {
    const size = 1 - 0.45 * ease(gone);
    c.translate(cx, cy);
    c.scale(size, size);
    c.translate(-cx, -cy);
  }
  housing(c, targetMs);
  if (reveal) {
    // Hinter der Blende steht wieder die Zielzeit, nie eine gemessene Zeit.
    goal(c, targetMs);
    hand(c, targetMs);
    shutter(c, 1 - ease(reveal.since / openMs), calm);
  } else if (t < 0) {
    if (sinceCard < cardMs) goal(c, targetMs);
    else {
      const count = Math.min(3, Math.ceil(-t / 1_000));
      const fresh = clamp((count * 1_000 + t) / 220);
      c.save();
      c.translate(cx, cy + 8);
      if (!calm) c.scale(1.25 - 0.25 * ease(fresh), 1.25 - 0.25 * ease(fresh));
      label(c, String(count), 0, 0, 210, sun);
      c.restore();
    }
  } else if (t < visibleMs) {
    hand(c, t);
    digits(c, timeText(Math.floor(t / 10) * 10), cx, cy, 78);
  } else shutter(c, clamp((t - visibleMs) / shutMs), calm);
  glass(c);
  c.restore();
}

// --- Störfeuer: Alles hängt nur am Störplan. Jeder Störer blendet genau einmal ein und aus, nichts flackert. -------------
const fadeMs = 150;
const fade = (since: number, ms: number) => clamp(Math.min(since, ms - since) / fadeMs);

// Eine falsche Uhr zieht vorbei, links oder rechts der echten. Bei weniger Bewegung bleibt sie an ihrem Platz stehen.
function fakeDigits(c: C, n: Extract<SwNoise, { kind: "digits" }>, since: number, calm: boolean) {
  const right = n.lane % 2 === 1;
  const drift = calm ? 0 : (since / n.ms - 0.5) * 110;
  const x = right ? 1_075 - drift : 205 + drift;
  digits(c, timeText(Math.floor((n.from + n.rate * since) / 10) * 10), x, n.lane < 2 ? 150 : 255, 62, "#ffe9b8");
}

function signal(c: C, n: Extract<SwNoise, { kind: "flash" }>, since: number, calm: boolean) {
  const loud = n.text === nowText;
  const text = noiseTexts[n.text];
  c.translate(1_075, 430);
  if (!calm) {
    c.rotate(loud ? -0.06 : 0.04);
    const grown = 1 + 0.06 * clamp(since / n.ms);
    c.scale(grown, grown);
  }
  const size = loud ? 72 : 33;
  c.font = `900 ${size}px ${font}`;
  const w = c.measureText(text).width + 40,
    h = loud ? 104 : 72;
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, 20);
  c.fillStyle = loud ? "#d6263c" : "#fff8e6";
  c.fill();
  c.strokeStyle = loud ? "#fff8e6" : "#d6263c";
  c.lineWidth = 5;
  c.stroke();
  label(c, text, 0, 3, size, loud ? "#fff8e6" : "#1b1428");
}

// Das Pendel schlägt außen an, genau dort sitzen auch die Stör-Ticks. Bei weniger Bewegung wechseln sich zwei Punkte ab.
function metronome(c: C, swing: number, calm: boolean) {
  const x = 205,
    base = 556;
  if (calm) {
    for (const side of [0, 1]) {
      c.beginPath();
      c.arc(x - 38 + 76 * side, base - 90, 22, 0, 7);
      c.fillStyle = Math.floor(swing) % 2 === side ? sun : "#5b4a78";
      c.fill();
    }
    return;
  }
  shadow(c, x, base + 4, 104, 12, 0.4);
  c.fillStyle = shade(c, x - 74, x + 74, ["#5a3416", "#a3682f", "#5a3416"], true);
  c.beginPath();
  c.moveTo(x - 74, base);
  c.lineTo(x - 34, base - 196);
  c.lineTo(x + 34, base - 196);
  c.lineTo(x + 74, base);
  c.closePath();
  c.fill();
  c.fillStyle = "#f3dfae";
  c.fillRect(x - 13, base - 178, 26, 126);
  c.fillStyle = "#4b2b13";
  for (let y = base - 168; y < base - 60; y += 14) c.fillRect(x - 9, y, 18, 2);
  c.fillRect(x - 82, base - 12, 164, 16);
  c.save();
  c.translate(x, base - 34);
  c.rotate(0.5 * Math.cos(Math.PI * swing));
  c.lineCap = "round";
  for (const [width, color] of [[10, "#1b142888"], [6, "#fff0c4"]] as const) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -178);
    c.stroke();
  }
  c.beginPath();
  c.roundRect(-19, -140, 38, 32, 7);
  c.fillStyle = sun;
  c.fill();
  c.strokeStyle = "#1b1428";
  c.lineWidth = 3;
  c.stroke();
  c.restore();
}

function disturb({ c, noise, t, calm }: Frame) {
  c.save();
  c.globalAlpha = clamp((t - visibleMs) / 250);
  metronome(c, swingAt(noise, t), calm);
  c.restore();
  for (const n of noise) {
    const since = t - n.at;
    if (n.kind === "tempo" || since < 0 || since >= n.ms) continue;
    c.save();
    c.globalAlpha = fade(since, n.ms);
    if (n.kind === "digits") fakeDigits(c, n, since, calm);
    else signal(c, n, since, calm);
    c.restore();
  }
}

const colorOf = (seat: number) => colors[(seat - 1) % colors.length];

export function createPainter() {
  const scenery = backdrop<Frame>();
  return (f: Frame) => {
    scenery(f, "hall", hall);
    lights(f);
    chronometer(f);
    if (f.reveal) paintBeam(f.c, f.reveal.beam, f.reveal.since, f.calm, colorOf);
    else if (f.noise.length && f.t >= visibleMs) disturb(f);
  };
}
