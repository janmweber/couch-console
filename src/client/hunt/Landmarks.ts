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

  // --- Moor- & Brückenpark ---
  fliegenpilz(k, g, glow) {
    step(k, g, 1.5, "#d8cdb6", "#6b5a45");
    k.tube(g, "#f3ead6", 0, base + 0.95, 0, 0.5, 1.6, 0.3, 14);
    k.tube(g, "#ddd0b6", 0, base + 0.42, 0, 0.56, 0.16, 0.5, 14);
    // Ring am Stiel, darüber die Lamellen unter dem Hut.
    k.tube(g, "#fff8e6", 0, base + 1.25, 0, 0.42, 0.07, 0.42, 14);
    k.tube(g, "#e9dcc2", 0, base + 1.82, 0, 0.5, 0.1, 0.86, 16);
    k.ball(g, "#d83a3f", 0, base + 2.02, 0, 0.98, 0.62, 0.98);
    k.ball(g, "#f0575a", 0, base + 2.12, 0, 0.8, 0.46, 0.8);
    for (const [a, r, y, s] of [[0.2, 0.62, 2.28, 0.17], [1.5, 0.7, 2.2, 0.14], [2.6, 0.58, 2.34, 0.18], [3.7, 0.72, 2.18, 0.13], [4.6, 0.6, 2.3, 0.16], [5.5, 0.4, 2.46, 0.14], [0, 0, 2.56, 0.2]] as const)
      k.ball(g, "#fffaf0", Math.cos(a) * r, base + y, Math.sin(a) * r, s, s * 0.45, s);
    // Leuchtpilze am Fuß.
    for (const [x, z, s] of [[0.78, 0.3, 0.12], [-0.7, 0.5, 0.1], [0.4, -0.78, 0.09]] as const) {
      k.tube(g, "#f3ead6", x, base + 0.33 + s * 0.4, z, s * 0.4, s * 0.8, s * 0.3, 8);
      k.ball(glow, "#9ff5d8", x, base + 0.38 + s * 0.8, z, s, s * 0.6, s);
    }
  },
  bienenkorb(k, g, glow) {
    step(k, g, 1.6, "#e9dcc0", "#6b4a2a");
    const honey = "#f2c03a",
      band = "#c8902a";
    // Strohkorb aus gewölbten Ringen mit Flugloch.
    for (let i = 0; i < 7; i++) {
      const r = 0.74 * Math.sin(Math.acos(Math.min(0.96, (i * 0.27) / 1.9))) + 0.08;
      k.tube(g, i % 2 ? honey : band, 0, base + 0.42 + i * 0.27, 0, r, 0.27, Math.max(0.1, r - 0.1), 14);
    }
    k.ball(g, honey, 0, base + 2.28, 0, 0.14);
    k.ball(glow, "#ffe9a8", 0, base + 0.82, 0.68, 0.22, 0.2, 0.08);
    k.ball(g, "#3a2414", 0, base + 0.82, 0.7, 0.16, 0.14, 0.05);
    // Bienen im Schwarm: kleine gelb-schwarze Kugeln.
    for (const [x, y, z] of [[0.7, 1.4, 0.8], [-0.9, 1.9, 0.5], [0.3, 2.45, -0.7], [-0.6, 1.1, -0.8], [0.95, 2.1, -0.2]] as const) {
      k.ball(g, "#3a2414", x, base + y, z, 0.08, 0.07, 0.1);
      k.ball(g, "#ffe27a", x, base + y, z + 0.05, 0.075, 0.065, 0.045);
      k.ball(glow, "#fff9d9", x - 0.08, base + y + 0.08, z, 0.06, 0.015, 0.05);
      k.ball(glow, "#fff9d9", x + 0.08, base + y + 0.08, z, 0.06, 0.015, 0.05);
    }
    for (const [x, z, c] of [[-0.8, 0.75, "#ff8fc0"], [0.75, 0.85, "#ffffff"], [0.1, 0.95, "#c79bff"]] as const) {
      k.tube(g, "#3f9a3c", x, base + 0.45, z, 0.02, 0.4, 0.02, 5);
      k.ball(g, c, x, base + 0.68, z, 0.1, 0.07, 0.1);
    }
  },
  moorfrosch(k, g, glow) {
    // Dicke Kröte auf einem bemoosten Baumstumpf.
    k.tube(g, "#5b4128", 0, base + 0.4, 0, 0.85, 0.8, 0.72, 14);
    k.tube(g, "#4f8a3d", 0, base + 0.82, 0, 0.8, 0.07, 0.8, 14);
    const skin = "#7b8f3b",
      belly = "#d9d79a",
      dark = "#4c5a24";
    k.ball(g, skin, 0, base + 1.3, 0, 0.78, 0.5, 0.64);
    k.ball(g, belly, 0, base + 1.22, 0.24, 0.52, 0.4, 0.42);
    k.ball(g, skin, 0, base + 1.82, 0.1, 0.52, 0.34, 0.46);
    k.ball(g, dark, 0, base + 1.72, 0.26, 0.4, 0.03, 0.3);
    for (const s of [-1, 1]) {
      k.ball(g, dark, s * 0.28, base + 2.12, 0.08, 0.2);
      k.ball(glow, "#f6ff9e", s * 0.29, base + 2.14, 0.2, 0.14);
      k.ball(g, "#1d1231", s * 0.29, base + 2.15, 0.31, 0.055, 0.1, 0.05);
      k.ball(g, skin, s * 0.62, base + 1.0, 0.4, 0.3, 0.2, 0.36);
      k.ball(g, belly, s * 0.5, base + 0.9, 0.7, 0.2, 0.07, 0.22);
    }
    // Warzen und Glühwürmchen.
    for (const [x, y, z] of [[0.35, 1.7, -0.2], [-0.4, 1.62, -0.3], [0.1, 1.9, -0.28], [-0.2, 1.4, -0.55]] as const) k.ball(g, dark, x, base + y, z, 0.07);
    for (const [x, y, z] of [[0.95, 2.2, 0.4], [-1.0, 1.7, -0.3], [0.6, 2.8, -0.6]] as const) k.ball(glow, "#d2ff7a", x, base + y, z, 0.07);
  },
  wasserrad(k, g, glow) {
    step(k, g, 1.74, "#d9cdb4", "#5e4631");
    const wood = "#a8754a",
      deep = "#6b4426";
    // Mühlenhäuschen mit Giebeldach und leuchtendem Fenster.
    k.box(g, "#e8d9bc", -0.2, base + 0.78, -0.25, 0.9, 1.1, 0.9, true);
    for (const y of [0.3, 1.32]) k.box(g, deep, -0.2, base + y, -0.25, 0.96, 0.08, 0.96);
    k.box(glow, pane, -0.2, base + 0.85, 0.22, 0.34, 0.38, 0.06);
    k.box(g, deep, -0.2, base + 0.85, 0.2, 0.42, 0.46, 0.05);
    const roof = k.tube(g, "#6c5a8c", -0.2, base + 1.7, -0.25, 0.86, 0.6, 0.12, 4);
    roof.rotation.y = Math.PI / 4;
    // Wasserrad an der Ostseite: Felge, Speichen, Schaufeln.
    const wheel = new T.Group();
    const n = 10,
      R = 0.78;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      const spoke = k.box(wheel, wood, Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5, 0, R, 0.07, 0.1);
      spoke.rotation.z = a;
      const rim = k.box(wheel, deep, Math.cos(a + Math.PI / n) * R, Math.sin(a + Math.PI / n) * R, 0, 0.5, 0.08, 0.34);
      rim.rotation.z = a + Math.PI / n + Math.PI / 2;
      const blade = k.box(wheel, wood, Math.cos(a) * (R + 0.08), Math.sin(a) * (R + 0.08), 0, 0.2, 0.16, 0.5);
      blade.rotation.z = a;
    }
    k.tube(wheel, deep, 0, 0, 0, 0.11, 0.5, 0.11, 8).rotation.x = Math.PI / 2;
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(0.62, base + 0.98, 0.1);
    g.add(wheel);
    // Rinne mit leuchtendem Wasser.
    k.box(g, deep, 0.5, base + 1.9, 0.1, 1.0, 0.07, 0.24);
    k.box(glow, "#9fe6f0", 0.5, base + 1.95, 0.1, 0.9, 0.03, 0.16);
  },

  // --- Winter-Hafen ---
  leuchtturm(k, g, glow) {
    step(k, g, 1.7, "#eef2f6", "#4a5a74");
    const white = "#f7f9fc",
      red = "#d84a4f";
    for (let i = 0; i < 5; i++) k.tube(g, i % 2 ? red : white, 0, base + 0.55 + i * 0.5, 0, 0.72 - i * 0.05, 0.5, 0.67 - i * 0.05, 16);
    k.tube(g, "#3a4a68", 0, base + 3.08, 0, 0.7, 0.1, 0.7, 16);
    // Laternenhaus: leuchtende Glaszylinder mit Sprossen.
    k.tube(glow, "#fff4c8", 0, base + 3.4, 0, 0.42, 0.55, 0.42, 14);
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      k.box(g, "#3a4a68", Math.cos(a) * 0.43, base + 3.4, Math.sin(a) * 0.43, 0.05, 0.58, 0.05);
    }
    k.tube(g, red, 0, base + 3.8, 0, 0.55, 0.28, 0.1, 14);
    k.ball(g, "#3a4a68", 0, base + 4.02, 0, 0.09);
    // Schnee auf dem Sockel.
    k.ball(g, "#ffffff", 0.45, base + 0.24, 0.5, 0.45, 0.14, 0.4);
  },
  hafenkran(k, g, glow) {
    step(k, g, 1.7, "#e4e9ef", "#46566f");
    const steel = "#4d7aa8",
      deep = "#2d4a6e";
    k.box(g, deep, 0, base + 0.5, 0, 1.0, 0.7, 1.0, true);
    k.box(g, steel, -0.35, base + 1.9, -0.25, 0.22, 3.0, 0.22);
    k.box(g, steel, -0.35, base + 2.9, -0.25, 0.4, 0.2, 0.4);
    // Ausleger nach Süden und Osten, Gegengewicht und Stützstrebe.
    k.box(g, steel, -0.35, base + 3.45, 0.55, 0.2, 0.22, 2.1);
    k.box(g, deep, -0.35, base + 3.45, -0.95, 0.5, 0.45, 0.5);
    const strut = k.box(g, steel, -0.35, base + 3.05, 0.1, 0.1, 0.1, 1.5);
    strut.rotation.x = 0.55;
    // Seil, Haken und Holzkiste.
    k.tube(g, "#2a2a2e", -0.35, base + 2.7, 1.3, 0.02, 1.4, 0.02, 4);
    k.box(g, "#c89a64", -0.35, base + 1.9, 1.3, 0.7, 0.5, 0.7, true);
    for (const y of [1.72, 2.08]) k.box(g, "#7a5634", -0.35, base + y, 1.3, 0.74, 0.07, 0.74);
    k.ball(glow, "#ffe9a8", -0.35, base + 3.62, 1.55, 0.09);
    k.ball(glow, "#ffe9a8", -0.35, base + 3.62, -0.1, 0.09);
    k.ball(g, "#ffffff", 0.35, base + 0.2, 0.3, 0.4, 0.14, 0.35);
  },
  tanne(k, g, glow) {
    step(k, g, 1.3, "#e4e9ef", "#46566f");
    k.tube(g, "#5b4128", 0, base + 0.55, 0, 0.17, 0.8, 0.14, 8);
    const needle = ["#1e5a45", "#26684e", "#2e7658"];
    // Fünf Stockwerke, jedes mit Schneehaube.
    for (let i = 0; i < 5; i++) {
      const r = 1.0 - i * 0.17,
        y = base + 0.7 + i * 0.62;
      k.tube(g, needle[i % 3], 0, y + 0.3, 0, r, 0.66, 0.06, 12);
      k.tube(g, "#f4f9ff", 0, y + 0.45, 0, r * 0.62, 0.36, 0.03, 12);
    }
    // Lichterkette in Zickzack und Stern obenauf (Zitronengelb, nie Orange).
    const bulbs = ["#ff7d8c", "#8ad7ff", "#fff48a", "#9af0b0"];
    for (let i = 0; i < 16; i++) {
      const t = i / 15,
        a = t * Math.PI * 5,
        r = (1.0 - t * 0.8) * 0.82;
      k.ball(glow, bulbs[i % 4], Math.cos(a) * r, base + 0.95 + t * 2.2, Math.sin(a) * r, 0.07);
    }
    k.ball(glow, "#fff176", 0, base + 3.98, 0, 0.17, 0.17, 0.06);
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 + Math.PI / 2;
      k.ball(glow, "#fff176", Math.cos(a) * 0.22, base + 3.98 + Math.sin(a) * 0.22, 0, 0.08, 0.08, 0.05);
    }
  },
  schneemann(k, g, glow) {
    step(k, g, 1.4, "#e4e9ef", "#46566f");
    const snow = "#fdfeff",
      shade = "#dfe9f4";
    k.ball(g, shade, 0, base + 0.88, 0, 0.78, 0.7, 0.78);
    k.ball(g, snow, 0, base + 0.95, 0.04, 0.74, 0.66, 0.72);
    k.ball(g, snow, 0, base + 1.9, 0, 0.55, 0.5, 0.55);
    k.ball(g, snow, 0, base + 2.7, 0, 0.4);
    // Zylinder, Schal in Blau (kein Läuferton), Nase und Kohleaugen.
    k.tube(g, "#2b3550", 0, base + 3.02, 0, 0.5, 0.06, 0.5, 14);
    k.tube(g, "#2b3550", 0, base + 3.25, 0, 0.29, 0.42, 0.27, 14);
    k.tube(g, "#7aa9ff", 0, base + 3.1, 0, 0.3, 0.1, 0.3, 14);
    k.tube(g, "#4a86e8", 0, base + 2.33, 0, 0.5, 0.2, 0.46, 14);
    k.box(g, "#4a86e8", 0.3, base + 2.0, 0.34, 0.16, 0.5, 0.1).rotation.z = 0.2;
    k.ball(g, "#f26b3a", 0, base + 2.7, 0.44, 0.07, 0.07, 0.34);
    for (const s of [-1, 1]) {
      k.ball(g, "#1d1231", s * 0.14, base + 2.82, 0.36, 0.05);
      k.box(g, "#5b4128", s * 0.9, base + 2.15, 0, 0.8, 0.06, 0.06).rotation.z = s * 0.55;
    }
    for (const y of [1.55, 1.85, 2.1]) k.ball(glow, "#9fd8ff", 0, base + y, 0.5, 0.06);
  },
  bojen(k, g) {
    // Neutraler Bojenstapel auf einer Holzpalette: keine Wappen, kein Wahrzeichen.
    k.box(g, "#8d6a44", 0, base + 0.12, 0, 1.5, 0.16, 1.5);
    for (const x of [-0.5, 0, 0.5]) k.box(g, "#6b4a2a", x, base + 0.04, 0, 0.18, 0.08, 1.5);
    const buoy = (x: number, y: number, z: number, c: string) => {
      k.ball(g, "#f7f9fc", x, y, z, 0.38, 0.4, 0.38);
      k.tube(g, c, x, y, z, 0.385, 0.22, 0.385, 14);
      k.tube(g, "#2a2a2e", x, y + 0.42, z, 0.04, 0.12, 0.04, 6);
    };
    buoy(-0.42, base + 0.58, -0.4, "#d84a4f");
    buoy(0.42, base + 0.58, -0.4, "#4d7aa8");
    buoy(-0.42, base + 0.58, 0.42, "#4d7aa8");
    buoy(0.42, base + 0.58, 0.42, "#d84a4f");
    buoy(0, base + 1.2, 0, "#d84a4f");
    k.ball(g, "#ffffff", 0, base + 0.2, 0.8, 0.5, 0.12, 0.3);
  },
};

export function landmark(k: Kit, key: LandmarkKey, x: number, z: number) {
  const lit = new T.Group(),
    glow = new T.Group();
  builds[key](k, lit, glow);
  for (const g of [lit, glow]) g.position.set(x, 0, z);
  return { lit, glow };
}
