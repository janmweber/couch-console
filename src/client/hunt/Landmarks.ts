// Lampionjagd: Wahrzeichen (Spec 1.11, 3.3). Den Steinsockel bis 2,6 m zeichnet Walls.ts, hier entsteht alles
// darüber (4–6 m hoch). Gold-Orange bleibt dem Läufer vorbehalten.
import * as T from "three";
import type { LandmarkKey } from "../../shared/hunt.ts";
import type { Kit } from "./models.ts";

const base = 2.6;
type Build = (k: Kit, lit: T.Group, glow: T.Group) => void;
const pane = "#fff0cf"; // warm leuchtendes Papierfenster

// Zweistufige Plinthe, die vom Mauerwerk zum Bauwerk überleitet.
function step(k: Kit, g: T.Object3D, w: number, color: string, dark: string) {
  k.box(g, dark, 0, base + 0.06, 0, w + 0.14, 0.12, w + 0.14, true);
  k.box(g, color, 0, base + 0.16, 0, w, 0.14, w, true);
}

const builds: Record<LandmarkKey, Build> = {
  pagode(k, g, glow) {
    step(k, g, 1.74, "#f4e9d3", "#8f2c31");
    const red = "#d8343c",
      deep = "#8f2227",
      wall = "#fff1da";
    let y = base + 0.23;
    for (let i = 0; i < 3; i++) {
      const w = 1.3 - i * 0.29,
        h = 0.62 - i * 0.04;
      k.box(g, wall, 0, y + h / 2, 0, w, h, w);
      k.box(g, deep, 0, y + 0.04, 0, w + 0.1, 0.08, w + 0.1);
      k.box(g, deep, 0, y + h - 0.04, 0, w + 0.1, 0.08, w + 0.1);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(g, red, (sx * w) / 2, y + h / 2, (sz * w) / 2, 0.11, h, 0.11);
      // Leuchtende Fenster mit Sprossen auf allen vier Seiten.
      const u = w * 0.52,
        v = h * 0.52;
      for (const turned of [false, true]) {
        const box = (o: T.Object3D, c: string, a: number, b: number, across: number, tall: number, deepth: number) =>
          turned ? k.box(o, c, 0, y + h / 2 + b, a, deepth, tall, across) : k.box(o, c, a, y + h / 2 + b, 0, across, tall, deepth);
        box(g, deep, 0, 0, u + 0.08, v + 0.08, w + 0.03);
        box(glow, pane, 0, 0, u, v, w + 0.06);
        for (const a of [-u / 6, u / 6]) box(g, deep, a, 0, 0.025, v, w + 0.08);
        box(g, deep, 0, 0, u, 0.025, w + 0.08);
      }
      y += h;
      // Dach in drei Absätzen: dunkle Traufe, ausladende Fläche, steiler First – dazu hochgezogene Ecken.
      const r = (w / 2 + 0.36) * Math.SQRT2;
      const roof = (c: string, at: number, r0: number, tall: number, r1: number) => void (k.tube(g, c, 0, at + tall / 2, 0, r0, tall, r1, 4).rotation.y = Math.PI / 4);
      roof(deep, y - 0.02, r * 0.97, 0.07, r);
      roof(red, y + 0.05, r, 0.12, r * 0.72);
      roof("#ee5a52", y + 0.17, r * 0.72, 0.17, r * 0.4);
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          const c = (w / 2 + 0.37) * 0.98;
          k.ball(g, "#ee5a52", sx * c, y + 0.1, sz * c, 0.1, 0.09, 0.1);
          k.ball(glow, pane, sx * c, y - 0.12, sz * c, 0.065, 0.085, 0.065);
        }
      y += 0.3;
    }
    k.tube(g, deep, 0, y + 0.06, 0, 0.17, 0.12, 0.13, 10);
    k.tube(g, "#fff1da", 0, y + 0.38, 0, 0.045, 0.6, 0.02, 8);
    for (let i = 0; i < 3; i++) k.tube(g, red, 0, y + 0.22 + i * 0.13, 0, 0.13 - i * 0.03, 0.04, 0.13 - i * 0.03, 12);
    k.ball(g, red, 0, y + 0.72, 0, 0.1);
  },
  sonnenblume(k, g) {
    // Blumenkübel mit Erde.
    k.tube(g, "#c9674a", 0, base + 0.2, 0, 0.62, 0.4, 0.78, 18);
    k.tube(g, "#e07f5e", 0, base + 0.42, 0, 0.86, 0.12, 0.86, 18);
    k.tube(g, "#6b4226", 0, base + 0.47, 0, 0.74, 0.04, 0.74, 18);
    k.tube(g, "#3f9a3c", 0, base + 1.2, 0, 0.15, 1.6, 0.12, 12);
    for (const [s, y, turn] of [[-1, 0.8, 0.3], [1, 1.05, -0.3], [-1, 1.35, -0.6], [1, 0.72, 0.9]] as const) {
      const leaf = new T.Group();
      k.ball(leaf, "#4fb044", s * 0.42, 0, 0, 0.44, 0.06, 0.2).rotation.z = s * 0.35;
      k.ball(leaf, "#86d45e", s * 0.4, 0.035, 0, 0.36, 0.05, 0.06).rotation.z = s * 0.35;
      leaf.position.set(0, base + y, 0);
      leaf.rotation.y = turn;
      g.add(leaf);
    }
    // Blüte blickt zum Zentralplatz (Südwest) und ist von hinten genauso gelb. Zitronengelb, nie Orange.
    const head = new T.Group();
    for (let ring = 0; ring < 2; ring++)
      for (let i = 0; i < 14; i++) {
        const a = ((i + ring / 2) * Math.PI) / 7,
          r = ring ? 0.74 : 0.92;
        const p = k.ball(head, ring ? "#ffe73c" : i % 2 ? "#fbd60a" : "#f0c800", Math.cos(a) * r, Math.sin(a) * r, 0, 0.36, 0.17, ring ? 0.13 : 0.08);
        p.rotation.z = a;
      }
    k.ball(head, "#5d3820", 0, 0, 0, 0.6, 0.6, 0.2);
    for (const s of [-1, 1]) {
      k.ball(head, "#7b4d2b", 0, 0, s * 0.11, 0.44, 0.44, 0.14);
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4,
          r = 0.1 * Math.sqrt(i);
        k.ball(head, "#a86f3d", Math.cos(a) * r, Math.sin(a) * r, s * (0.25 - r * 0.16), 0.045);
      }
    }
    head.position.set(0, base + 2.35, 0);
    head.rotation.set(0, -Math.PI / 4, 0);
    g.add(head);
  },
  froschbrunnen(k, g, glow) {
    const stone = "#efe4cf",
      grey = "#c8b99e";
    k.tube(g, grey, 0, base + 0.07, 0, 0.96, 0.14, 0.92, 20);
    k.tube(g, stone, 0, base + 0.28, 0, 0.72, 0.3, 0.9, 20);
    k.tube(g, grey, 0, base + 0.47, 0, 0.98, 0.1, 0.98, 20);
    k.tube(glow, "#7fd9f5", 0, base + 0.5, 0, 0.86, 0.06, 0.86, 20);
    k.tube(glow, "#c9f3ff", 0, base + 0.51, 0, 0.7, 0.06, 0.7, 20);
    // Seerosen auf dem Beckenrand.
    for (const [a, c] of [[0.4, "#ffd0de"], [2.5, "#ffffff"], [4.4, "#ffd0de"]] as const) {
      k.tube(g, "#3fae57", Math.cos(a) * 0.78, base + 0.56, Math.sin(a) * 0.78, 0.15, 0.03, 0.15, 10);
      k.ball(g, c, Math.cos(a) * 0.78, base + 0.61, Math.sin(a) * 0.78, 0.07, 0.06, 0.07);
    }
    const skin = "#1fae50",
      dark = "#167a3c";
    k.ball(g, skin, 0, base + 1.0, 0, 0.6, 0.55, 0.56);
    k.ball(g, "#d6f0a8", 0, base + 0.93, 0.17, 0.44, 0.43, 0.44);
    k.ball(g, skin, 0, base + 1.55, 0.06, 0.58, 0.38, 0.48);
    k.ball(g, dark, 0, base + 1.44, 0.2, 0.42, 0.03, 0.37);
    for (const s of [-1, 1]) {
      k.ball(g, skin, s * 0.29, base + 1.87, 0.12, 0.2);
      k.ball(g, "#ffffff", s * 0.3, base + 1.9, 0.22, 0.14);
      k.ball(g, "#1d1231", s * 0.3, base + 1.91, 0.32, 0.068);
      k.ball(g, "#ff9fa8", s * 0.36, base + 1.52, 0.4, 0.08, 0.05, 0.05);
      k.ball(g, dark, s * 0.52, base + 0.72, 0.26, 0.26, 0.22, 0.34);
      k.ball(g, skin, s * 0.4, base + 0.6, 0.52, 0.16, 0.07, 0.17);
    }
    // Wasserfontäne auf dem Kopf: Strahl und Tropfenkranz.
    k.tube(glow, "#c9f3ff", 0, base + 2.2, 0, 0.07, 0.6, 0.045, 8);
    for (let i = 0; i < 9; i++) {
      const a = (i * Math.PI * 2) / 9,
        far = i % 2 ? 0.2 : 0.32;
      k.ball(glow, i % 2 ? "#ffffff" : "#a5e7fb", Math.cos(a) * far, base + (i % 2 ? 2.5 : 2.36), Math.sin(a) * far, 0.085);
    }
    k.ball(glow, "#ffffff", 0, base + 2.56, 0, 0.13);
  },
  koi(k, g, glow) {
    const navy = "#2b4486",
      blue = "#3b82f6";
    step(k, g, 1.5, "#f4e9d3", navy);
    k.tube(g, navy, 0, base + 0.32, 0, 0.66, 0.18, 0.4, 8);
    k.tube(g, navy, 0, base + 0.66, 0, 0.13, 0.6, 0.11, 10);
    k.tube(g, "#e9f0ff", 0, base + 0.92, 0, 0.3, 0.06, 0.42, 14);
    // Gerippte Papierlaterne in Blau mit Creme-Ringen.
    const n = 8,
      r = (i: number) => 0.38 + 0.5 * Math.sin((i / n) * Math.PI);
    for (let i = 0; i < n; i++)
      k.tube(glow, i % 2 ? "#4d95ff" : "#a9ceff", 0, base + 0.95 + (i + 0.5) * 0.155, 0, r(i), 0.155, r(i + 1), 16);
    for (let i = 1; i < n; i += 2) k.tube(g, "#f4f7ff", 0, base + 0.95 + i * 0.155, 0, r(i) + 0.025, 0.028, r(i) + 0.025, 16);
    // Achteckiges Dach mit abgesetzter Traufe.
    k.tube(g, navy, 0, base + 2.24, 0, 0.86, 0.07, 0.92, 8);
    k.tube(g, blue, 0, base + 2.35, 0, 0.92, 0.15, 0.52, 8);
    k.tube(g, navy, 0, base + 2.47, 0, 0.54, 0.1, 0.24, 8);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      k.ball(glow, pane, Math.sin(a) * 0.86, base + 2.11, Math.cos(a) * 0.86, 0.06, 0.08, 0.06);
    }
    // Weiß-blauer Koi obenauf, im Sprung.
    const fish = new T.Group();
    k.ball(fish, "#f7f9ff", 0, 0, 0.05, 0.25, 0.27, 0.58);
    k.ball(fish, blue, 0, 0.13, 0.14, 0.2, 0.17, 0.26);
    k.ball(fish, blue, 0, 0.1, -0.28, 0.15, 0.15, 0.17);
    for (const s of [-1, 1]) {
      k.ball(fish, blue, s * 0.06, 0.04 + s * 0.1, -0.66, 0.05, 0.24, 0.2).rotation.x = s * 0.6;
      k.ball(fish, "#bcd6ff", s * 0.27, -0.08, 0.16, 0.17, 0.04, 0.12).rotation.z = -s * 0.5;
      k.ball(fish, "#ffffff", s * 0.18, 0.07, 0.43, 0.075);
      k.ball(fish, "#1d1231", s * 0.21, 0.08, 0.47, 0.048);
    }
    k.ball(fish, "#ff9fa8", 0, -0.05, 0.6, 0.09, 0.06, 0.05);
    fish.position.set(0, base + 2.86, 0);
    fish.rotation.x = -0.3;
    g.add(fish);
  },
};

export function landmark(k: Kit, key: LandmarkKey, x: number, z: number) {
  const lit = new T.Group(),
    glow = new T.Group();
  builds[key](k, lit, glow);
  for (const g of [lit, glow]) g.position.set(x, 0, z);
  return { lit, glow };
}
