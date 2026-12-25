import { bomb, boomAt, chance, clamp, ease, floorY, pop, rebuildAt, type Point } from "../motion.ts";
import { disc, ink, oval, type C } from "./craft.ts";

// Fester Vorrat an Teilchen, bei einer Explosion höchstens 90 zugleich. Eine Wolke zählt einmal. Bei weniger Bewegung bleibt höchstens ein Viertel.
const counts = { smoke: 14, sparks: 40, shards: 22, rebuild: 14, puff: 4 };
const share = (n: number, calm: boolean) => (calm ? Math.floor(n / 4) : n);

function star(c: C, points: number, outer: number, inner: number, turn: number) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = (i % 2 ? inner : outer) * (i % 4 === 0 ? 1.12 : 1);
    const a = turn + (i / (points * 2)) * 2 * Math.PI;
    c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.78);
  }
  c.closePath();
}

function comic(c: C, text: string, size: number, fill: string) {
  c.font = `950 ${size}px system-ui, sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = size * 0.23;
  c.strokeStyle = ink;
  c.strokeText(text, 0, 0);
  c.fillStyle = fill;
  c.fillText(text, 0, 0);
}

// Ballen einer Wolke: Lage und Größe im Verhältnis zu ihrem Radius
const lumps = [
  [-0.72, 0.16, 0.56],
  [0.74, 0.2, 0.52],
  [-0.3, -0.36, 0.66],
  [0.36, -0.28, 0.6],
  [0, 0.26, 0.68],
] as const;

// Comic-Wolke aus fünf Ballen: erst alle Ränder, dann die Füllung, oben links heller.
function cloud(c: C, x: number, y: number, r: number, [fill, light]: readonly [string, string], rim = 5) {
  if (r < 3) return;
  for (const [dx, dy, size] of lumps) disc(c, x + dx * r, y + dy * r, size * r + rim, ink);
  for (const [dx, dy, size] of lumps) disc(c, x + dx * r, y + dy * r, size * r, fill);
  for (const [dx, dy, size] of lumps.slice(0, 4)) disc(c, x + (dx - 0.05) * r, y + (dy - 0.09) * r, size * r * 0.74, light);
}

// Rußfleck auf Podest und Dielen. `hits` ist die Zahl der Explosionen dieser Runde.
export function drawScorch(c: C, hits: number) {
  if (hits <= 0) return;
  c.save();
  c.globalAlpha = Math.min(0.75, 0.32 + 0.09 * hits) * clamp(hits);
  oval(c, bomb.x, floorY + 24, 230 + 8 * hits, 26, "#0c0612");
  oval(c, bomb.x, bomb.y + bomb.r - 4, 88, 13, "#0c0612");
  for (let i = 0; i < 9; i++) oval(c, bomb.x + (chance(i, 3) - 0.5) * 620, floorY + 18 + chance(i, 4) * 44, 12 + 20 * chance(i, 5), 5, "#0c0612");
  c.restore();
}

// Harmlos: Der Funke verpufft am Rand der Bombe als Rauchring.
export function drawPuff(c: C, { x, y }: Point, t: number, calm: boolean) {
  const k = clamp(t / 700);
  c.save();
  // Vier Wölkchen steigen auf und schrumpfen dabei. Bei weniger Bewegung blendet eines nur aus.
  if (calm) c.globalAlpha = 1 - k;
  const n = share(counts.puff, calm);
  for (let i = 0; i < n; i++) {
    const far = calm ? 0 : 10 + 62 * ease(k);
    const a = -Math.PI * (0.08 + (0.84 * (i + 0.5)) / n);
    const r = (26 + 10 * chance(i, 3)) * (calm ? 1 : pop(t / 160) * (1 - k ** 2));
    cloud(c, x + Math.cos(a) * far, y + Math.sin(a) * far - (calm ? 0 : 20 * k), r, ["#ddd3ee", "#fff"], 4);
  }
  c.globalAlpha = clamp((880 - t) / 180) * clamp(t / 90);
  c.translate(bomb.x + 232, bomb.y - 66 - (calm ? 0 : 14 * k));
  c.rotate(-0.1);
  const size = calm ? 1 : pop(t / 240);
  c.scale(size, size);
  comic(c, "Pffft!", 72, "#d9ffe6");
  c.restore();
}

// Comic-Explosion, t in ms seit Phasenbeginn. Bei `calm` ist sie ein Standbild, das nur ein- und ausblendet.
export function drawBoom(c: C, t: number, calm: boolean) {
  const age = t - boomAt;
  if (age < 0) return;
  const s = age / 1000;
  c.save();
  c.translate(bomb.x, bomb.y + 10);

  // Druckwelle flach über den Boden
  if (!calm && age < 700) {
    const k = ease(age / 700);
    c.globalAlpha = 0.8 * (1 - k);
    c.lineWidth = 26 * (1 - k) + 2;
    c.strokeStyle = "#fff3c4";
    c.beginPath();
    c.ellipse(0, floorY - bomb.y + 10, 60 + 760 * k, 14 + 120 * k, 0, 0, 2 * Math.PI);
    c.stroke();
  }

  const smoke = share(counts.smoke, calm);
  const blown = calm ? 1 : ease(age / 800);
  const tones = [
    ["#5b5273", "#756b90"],
    ["#81779a", "#9d93b6"],
    ["#aba2c0", "#cbc4da"],
  ] as const;
  if (calm) c.globalAlpha = clamp(age / 120) * clamp((2_500 - age) / 500);
  for (let i = 0; i < smoke; i++) {
    const a = ((i + 0.6 * chance(i, 1)) / smoke) * 2 * Math.PI;
    const far = (130 + 130 * chance(i, 2)) * blown;
    const left = calm ? 1 : ease((1_900 + 700 * chance(i, 3) - age) / 900);
    const r = (62 + 40 * chance(i, 4)) * (calm ? 1 : 0.35 + 0.65 * blown) * left;
    cloud(c, Math.cos(a) * far * 1.5, Math.sin(a) * far * 0.8 - (calm ? 0 : 40 * s * s), r, tones[i % 3]);
  }

  // Splitter und Funken fallen mit Schwerkraft.
  if (age < 1_700) {
    const shards = share(counts.shards, calm);
    for (let i = 0; i < shards; i++) {
      const a = -Math.PI * chance(i, 5);
      const v = 380 + 420 * chance(i, 6);
      const at = calm ? 0.32 : s;
      c.save();
      c.globalAlpha = clamp((1_700 - age) / 400) * clamp(age / 120);
      c.translate(Math.cos(a) * v * at, Math.sin(a) * v * at + 620 * at * at);
      c.rotate(calm ? i : i + s * (8 - 16 * chance(i, 7)));
      c.fillStyle = i % 3 ? "#2a2350" : "#6a6488";
      c.beginPath();
      c.moveTo(-14, -9);
      c.lineTo(15, -5);
      c.lineTo(2, 14);
      c.closePath();
      c.fill();
      c.restore();
    }
    c.globalAlpha = clamp((1_150 - age) / 500) * clamp(age / 90);
    c.lineCap = "round";
    c.lineWidth = 5;
    const sparks = share(counts.sparks, calm);
    for (let i = 0; i < sparks; i++) {
      const a = 2 * Math.PI * chance(i, 8);
      const v = 420 + 640 * chance(i, 9);
      const at = calm ? 0.34 : s;
      const spot = (time: number) => [Math.cos(a) * v * time, Math.sin(a) * v * time * 0.75 + 380 * time * time] as const;
      c.strokeStyle = i % 2 ? "#ffd23f" : "#ff8a2e";
      c.beginPath();
      c.moveTo(...spot(at));
      c.lineTo(...spot(Math.max(0, at - 0.045)));
      c.stroke();
    }
  }

  // Stern mit Schriftzug
  const fade = clamp((1_750 - age) / 250) * (calm ? clamp(age / 200) : 1);
  if (fade > 0) {
    c.save();
    const size = calm ? 1 : pop(age / 260) * (1 + 0.04 * clamp(age / 1_500));
    c.globalAlpha = fade;
    c.scale(size, size);
    c.lineJoin = "round";
    c.lineWidth = 10;
    c.strokeStyle = ink;
    for (const [outer, inner, fill, turn] of [
      [330, 205, "#ff4a26", 0.1],
      [262, 168, "#ffb01f", 0.26],
      [205, 136, "#fff2a8", 0.42],
    ] as const) {
      star(c, 13, outer, inner, turn);
      c.fillStyle = fill;
      c.fill();
      if (outer === 330) c.stroke();
    }
    c.rotate(-0.07);
    comic(c, "KA-BLAMM!", 104, "#fff");
    c.restore();
  }

  // Aus einem letzten Wölkchen springt die Bombe zurück aufs Podest.
  const back = (t - rebuildAt) / 600;
  if (back > 0 && back < 1) {
    const n = share(counts.rebuild, calm);
    c.globalAlpha = 0.85 * (1 - back);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI;
      const far = bomb.r * (calm ? 1 : 0.6 + 0.75 * ease(back));
      disc(c, Math.cos(a) * far, Math.sin(a) * far - 10, 30 - 14 * back, i % 2 ? "#c9c1da" : "#eee8f7");
    }
  }
  c.restore();
}
