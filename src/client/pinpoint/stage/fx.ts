// Punktlandung: Teilchen und Effekte ohne Gedächtnis. Alles folgt aus dem Alter in ms, deshalb stehen sie in der Pause
// still und stimmen auch nach dem Neuladen. Bei weniger Bewegung ruft sie niemand auf (Spec 5.4).
import { inputOf, revealTiming, type PinTvView } from "../../../shared/pinpoint.ts";
import { colors } from "../../duel/Booths.tsx";
import { clamp, ease, ink, paper, shade, stroke, sun, write, type C } from "./craft.ts";

// Fester Zufall 0…1 je Nummer
export const chaos = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43_758.5453;
  return x - Math.floor(x);
};

type Spray = {
  x: number;
  y: number;
  age: number;
  seed: number;
  tints: readonly string[];
  n?: number;
  life?: number;
  angle?: number; // Hauptrichtung, −π/2 ist oben
  spread?: number;
  speed?: number; // px/s
  gravity?: number;
  size?: number;
  flat?: boolean; // Schnipsel statt Tropfen
};

export function spray(c: C, s: Spray) {
  const { x, y, age, seed, tints, n = 14, life = 800, angle = -Math.PI / 2, spread = 1 } = s;
  const { speed = 260, gravity = 700, size = 6, flat = false } = s;
  if (age < 0 || age >= life) return;
  const t = age / 1000;
  for (let i = 0; i < n; i++) {
    const a = angle + (chaos(seed + i) * 2 - 1) * spread;
    const v = speed * (0.35 + 0.65 * chaos(seed + i + 50));
    const r = size * (0.5 + 0.5 * chaos(seed + i + 90)) * (1 - (age / life) ** 2);
    const px = x + Math.cos(a) * v * t;
    const py = y + Math.sin(a) * v * t + (gravity * t * t) / 2;
    c.fillStyle = tints[i % tints.length];
    if (flat) c.fillRect(px - r, py - r * Math.abs(Math.cos(t * 9 + i)), r * 2, r * 2 * Math.abs(Math.cos(t * 9 + i)) + 1);
    else {
      c.beginPath();
      c.arc(px, py, r, 0, 7);
      c.fill();
    }
  }
}

// Rauch oder Staub: eine Wolke, die wächst und verblasst.
export function puff(c: C, x: number, y: number, age: number, life: number, size: number, tint = paper) {
  if (age < 0 || age >= life) return;
  const k = age / life;
  c.save();
  c.globalAlpha *= 0.75 * (1 - k);
  const r = size * (0.45 + k);
  c.translate(x, y - 22 * k);
  const g = c.createRadialGradient(0, 0, r * 0.25, 0, 0, r);
  g.addColorStop(0, tint);
  g.addColorStop(0.55, tint + "b0");
  g.addColorStop(1, tint + "00");
  c.fillStyle = g;
  c.fillRect(-r, -r, 2 * r, 2 * r);
  c.restore();
}

// Quelle, die von `from` bis `to` alle `every` ms etwas ausstößt. Ruft `each` für alles auf, was jetzt noch lebt.
export function emit(
  now: number,
  { from, to, every, life }: { from: number; to: number; every: number; life: number },
  each: (age: number, k: number, at: number) => void,
) {
  const last = Math.floor((Math.min(now, to) - from) / every);
  for (let k = Math.max(0, Math.ceil((now - life - from) / every)); k <= last; k++) {
    const at = from + k * every;
    each(now - at, k, at);
  }
}

// ms seit der Buchung der Punkte, vorher negativ
export function sinceSettled(game: PinTvView, elapsed: number) {
  if (!game.settled || !game.discipline) return -1;
  return Math.max(0, elapsed - revealTiming[inputOf[game.discipline]].settleAt);
}

export function confetti(c: C, x: number, y: number, age: number, seed: number) {
  spray(c, { x, y, age, seed: seed * 31, tints: colors, n: 26, life: 1_500, spread: 1.1, speed: 430, gravity: 620, size: 6, flat: true });
}

// „Punktlandung!“ als Stempel: kracht groß auf und sitzt dann schräg.
export function stamp(c: C, x: number, y: number, age: number, calm: boolean, { size = 26, max }: { size?: number; max?: number } = {}) {
  if (age < 0) return;
  const k = calm ? 1 : ease(age / 260);
  c.save();
  c.globalAlpha *= clamp(k * 1.4);
  c.translate(x, y);
  c.rotate(-0.07);
  c.scale(2.4 - 1.4 * k, 2.4 - 1.4 * k);
  c.font = `900 ${size}px system-ui, sans-serif`;
  const width = Math.min(max === undefined ? Infinity : max - 18, c.measureText("Punktlandung!").width) + 18;
  c.beginPath();
  c.roundRect(-width / 2, -size * 0.78, width, size * 1.56, 7);
  c.shadowColor = "#ffd23fb0";
  c.shadowBlur = 18;
  c.fillStyle = shade(c, -size, size, ["#4a2470", ink]);
  c.fill();
  c.shadowBlur = 0;
  c.lineWidth = 4;
  c.strokeStyle = shade(c, -size, size, ["#fff3b8", sun, "#f0a11d"]);
  c.stroke();
  write(c, "Punktlandung!", 0, 1, { size, color: sun, max: width - 14 });
  c.restore();
}

// Waagerechte Windfäden. `drift` ist der bisher zurückgelegte Weg in px, bei Stillstand 0.
export function streaks(c: C, { left, right, top, bottom, drift, way, n }: { left: number; right: number; top: number; bottom: number; drift: number; way: number; n: number }) {
  const wide = right - left + 240;
  for (let i = 0; i < n; i++) {
    const pace = 0.7 + 0.6 * chaos(i + 7);
    const x = ((((chaos(i) * wide + drift * pace) % wide) + wide) % wide) + left - 120;
    const y = top + chaos(i + 40) * (bottom - top);
    const length = way * (50 + 60 * chaos(i + 80));
    stroke(c, [[x, y], [x + length * 0.6, y - 3], [x + length, y]], "#ffffff70", 3);
  }
}

export function rain(c: C, left: number, right: number, top: number, bottom: number, now: number) {
  const high = bottom - top;
  c.save();
  c.beginPath();
  c.rect(left, top, right - left, high);
  c.clip();
  c.beginPath();
  for (let i = 0; i < 70; i++) {
    const fall = (chaos(i + 300) * high + now * (0.8 + 0.5 * chaos(i + 400))) % high;
    const x = left + chaos(i + 500) * (right - left + 80) - fall * 0.12;
    c.moveTo(x, top + fall);
    c.lineTo(x - 3, top + fall + 22);
  }
  c.strokeStyle = "#cfe8ff66";
  c.lineWidth = 2;
  c.stroke();
  c.restore();
}
