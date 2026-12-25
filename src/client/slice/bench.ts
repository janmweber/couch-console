// Perfect Slice: Werkbank hinter allem, was der Fernseher zeigt (Spec 4.1). Unbewegt, wird je Größe einmal gemalt. Höhe
// immer 720 Einheiten, die Breite folgt dem Bildschirm. Das Licht kommt als Verlauf aus slice.css dazu.
import { area, dot, stroke } from "./art.ts";

type Ctx = CanvasRenderingContext2D;
const height = 720;
const plank = 120;
const woods = ["#b8743f", "#ad6b39", "#c07c46", "#b27040"];

// Fester Zufall: Die Bank sieht nach jedem Größenwechsel gleich aus.
const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

function planks(ctx: Ctx, width: number) {
  for (let row = 0; row * plank < height; row++) {
    const y = row * plank;
    area(ctx, woods[row % woods.length], `M0 ${y} L${width} ${y} L${width} ${y + plank} L0 ${y + plank} Z`);
    for (let i = 0; i < 9; i++) {
      const n = row * 20 + i;
      const at = y + 10 + noise(n) * (plank - 20);
      const from = noise(n + 0.3) * width;
      const reach = 160 + noise(n + 0.6) * 380;
      stroke(ctx, "#94572b", 1.5 + noise(n + 0.8) * 2, `M${from} ${at} Q${from + reach / 2} ${at + noise(n + 0.5) * 14 - 7} ${from + reach} ${at}`);
    }
    // Stoß zweier Bretter und Fuge
    const seam = (0.2 + noise(row + 90) * 0.6) * width;
    stroke(ctx, "#74411f", 3, `M${seam} ${y} L${seam} ${y + plank}`);
    for (const side of [-14, 14]) for (const h of [26, plank - 26]) dot(ctx, seam + side, y + h, 4, "#74411f");
    stroke(ctx, "#74411f", 5, `M0 ${y} L${width} ${y}`);
  }
}

// Zeichnet um den eigenen Mittelpunkt, erst als Schatten, dann in Farbe.
function lay(ctx: Ctx, x: number, y: number, turn: number, shape: string, paint: () => void) {
  for (const lift of [7, 0]) {
    ctx.save();
    ctx.translate(x + lift, y + lift * 1.4);
    ctx.rotate(turn);
    if (lift) area(ctx, "#6e3d1e", shape);
    else paint();
    ctx.restore();
  }
}

const box = (w: number, h: number) => `M${-w / 2} ${-h / 2} L${w / 2} ${-h / 2} L${w / 2} ${h / 2} L${-w / 2} ${h / 2} Z`;

function pencil(ctx: Ctx, x: number, y: number, turn: number, color: string) {
  const shape = "M-110 -9 L84 -9 L112 0 L84 9 L-110 9 Z";
  lay(ctx, x, y, turn, shape, () => {
    area(ctx, "#f3d3a2", shape);
    area(ctx, color, "M-110 -9 L84 -9 L84 9 L-110 9 Z");
    area(ctx, "#ffffff55", "M-110 -9 L84 -9 L84 -4 L-110 -4 Z");
    area(ctx, "#d8dbe6", "M-96 -9 L-80 -9 L-80 9 L-96 9 Z");
    area(ctx, "#f28aa0", "M-114 -9 L-96 -9 L-96 9 L-114 9 Z");
    area(ctx, "#2b1b3d", "M103 -3 L112 0 L103 3 Z");
  });
}

function ruler(ctx: Ctx, x: number, y: number, turn: number) {
  lay(ctx, x, y, turn, box(300, 46), () => {
    area(ctx, "#ffd977", box(300, 46));
    for (let i = 0; i <= 28; i++) stroke(ctx, "#8a5a24", 2, `M${-140 + i * 10} -23 L${-140 + i * 10} ${i % 5 ? -13 : -4}`);
  });
}

function sheet(ctx: Ctx, x: number, y: number, turn: number, color: string, sketch: string) {
  lay(ctx, x, y, turn, box(150, 190), () => {
    area(ctx, color, box(150, 190));
    stroke(ctx, "#6d5a86", 5, sketch);
    stroke(ctx, "#e8456b", 4, "M-62 40 L-44 32 M-30 26 L-12 18 M2 12 L20 4 M34 -2 L52 -10");
  });
}

function pot(ctx: Ctx, x: number, y: number, color: string) {
  dot(ctx, x + 7, y + 10, 40, "#6e3d1e");
  dot(ctx, x, y, 40, "#f4efe6");
  dot(ctx, x, y, 31, color);
  dot(ctx, x - 10, y - 12, 8, "#ffffff88");
}

export function paintBench(ctx: Ctx, width: number) {
  planks(ctx, width);
  const right = width - 1280; // rechte Hälfte wandert auf breiten Bildschirmen mit
  sheet(ctx, 112, 250, -0.16, "#fff6e6", "M-40 30 Q-50 -40 0 -50 Q50 -40 40 30 Q0 60 -40 30");
  pencil(ctx, 122, 432, 0.35, "#4f9bd0");
  pot(ctx, 62, 540, "#e8456b");
  pot(ctx, 158, 556, "#ffd93b");
  ruler(ctx, 1190 + right, 290, 1.42);
  sheet(ctx, 1150 + right, 540, 0.2, "#e6f3ff", "M-46 40 L0 -56 L46 40 Z");
  pencil(ctx, 1090 + right, 180, -1.1, "#3f9a5a");
  // Papierschnipsel
  for (let i = 0; i < 16; i++) {
    const x = noise(i + 200) * width;
    const y = 90 + noise(i + 230) * 600;
    const size = 7 + noise(i + 260) * 9;
    lay(ctx, x, y, noise(i + 290) * 6, `M${-size} ${size} L${size} ${size * 0.7} L${size * 0.2} ${-size} Z`, () =>
      area(ctx, ["#fff6e6", "#ffd93b", "#e8456b", "#4f9bd0"][i % 4], `M${-size} ${size} L${size} ${size * 0.7} L${size * 0.2} ${-size} Z`),
    );
  }
}

// Malt die ganze Fläche in der Auflösung ihres Kastens.
export function fillBench(canvas: HTMLCanvasElement) {
  const { clientWidth, clientHeight } = canvas;
  const ctx = canvas.getContext("2d");
  if (!ctx || !clientWidth || !clientHeight) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(clientWidth * ratio);
  canvas.height = Math.round(clientHeight * ratio);
  const scale = canvas.height / height;
  ctx.scale(scale, scale);
  ctx.lineCap = ctx.lineJoin = "round";
  paintBench(ctx, canvas.width / scale);
}
