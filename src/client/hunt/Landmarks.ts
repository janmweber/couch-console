// Lampionjagd: Wahrzeichen (Spec 1.11, 3.3). Den Sockel bis 2,6 m zeichnet Arena.ts als Wand, hier entsteht alles
// darüber (4–6 m hoch). Gold-Orange bleibt dem Läufer vorbehalten.
import * as T from "three";
import type { LandmarkKey } from "../../shared/hunt.ts";
import type { Kit } from "./models.ts";

const base = 2.6;
type Build = (k: Kit, lit: T.Group, glow: T.Group) => void;

const builds: Record<LandmarkKey, Build> = {
  pagode(k, g, glow) {
    for (let i = 0; i < 3; i++) {
      const y = base + i * 0.95,
        w = 1.5 - i * 0.32;
      k.box(g, "#f2e3cb", 0, y + 0.3, 0, w, 0.6, w);
      for (const s of [-1, 1]) {
        k.box(g, "#7c2a2d", (s * w) / 2, y + 0.3, w / 2, 0.1, 0.6, 0.1);
        k.box(g, "#7c2a2d", (s * w) / 2, y + 0.3, -w / 2, 0.1, 0.6, 0.1);
      }
      k.box(glow, "#ffdcd0", 0, y + 0.32, 0, w * 0.4, 0.34, w + 0.03);
      k.box(glow, "#ffdcd0", 0, y + 0.32, 0, w + 0.03, 0.34, w * 0.4);
      k.tube(g, "#c9373d", 0, y + 0.76, 0, w * 0.98, 0.38, w * 0.42, 4).rotation.y = Math.PI / 4;
    }
    k.tube(g, "#5e1f24", 0, base + 3.05, 0, 0.12, 0.7, 0.02, 8);
    k.ball(g, "#e5484d", 0, base + 3.2, 0, 0.17);
  },
  sonnenblume(k, g) {
    k.tube(g, "#3f7a3b", 0, base + 0.9, 0, 0.17, 1.9, 0.14, 10);
    for (const s of [-1, 1]) k.ball(g, "#4f9448", s * 0.5, base + 0.55, 0, 0.5, 0.08, 0.26).rotation.z = s * 0.5;
    // Blüte blickt zum Zentralplatz (Südwest) und ist von hinten genauso gelb.
    const head = new T.Group();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const p = k.ball(head, i % 2 ? "#f5e02e" : "#fff06a", Math.cos(a) * 0.86, Math.sin(a) * 0.86, 0, 0.42, 0.17, 0.08);
      p.rotation.z = a;
    }
    k.ball(head, "#5a3a22", 0, 0, 0, 0.62, 0.62, 0.2);
    for (const s of [-1, 1]) k.ball(head, "#77502f", 0, 0, s * 0.12, 0.42, 0.42, 0.14);
    head.position.set(0, base + 2.1, 0);
    head.rotation.set(0, -Math.PI / 4, 0);
    g.add(head);
  },
  froschbrunnen(k, g, glow) {
    k.tube(g, "#cfc6b4", 0, base + 0.2, 0, 0.7, 0.4, 0.98, 16);
    k.tube(glow, "#8fd8ea", 0, base + 0.41, 0, 0.84, 0.03, 0.84, 16);
    k.ball(g, "#35b56a", 0, base + 0.95, 0, 0.66, 0.6, 0.62);
    k.ball(g, "#d9f2c8", 0, base + 0.86, 0.2, 0.46, 0.46, 0.48);
    k.ball(g, "#35b56a", 0, base + 1.55, 0.08, 0.6, 0.4, 0.5);
    for (const s of [-1, 1]) {
      k.ball(g, "#35b56a", s * 0.3, base + 1.9, 0.14, 0.2);
      k.ball(g, "#ffffff", s * 0.31, base + 1.93, 0.25, 0.13);
      k.ball(g, "#1d1231", s * 0.31, base + 1.94, 0.35, 0.06);
      k.ball(g, "#2b9657", s * 0.55, base + 0.6, 0.3, 0.28, 0.2, 0.36);
    }
    // Wasserfontäne auf dem Kopf.
    for (let i = 0; i < 7; i++) k.ball(glow, "#bdeefa", Math.sin(i * 1.9) * 0.05 * i, base + 2.02 + i * 0.1, Math.cos(i * 1.9) * 0.05 * i, 0.1);
  },
  koi(k, g, glow) {
    k.tube(g, "#26365c", 0, base + 0.2, 0, 0.8, 0.4, 0.55, 8);
    k.tube(g, "#26365c", 0, base + 0.7, 0, 0.12, 0.8, 0.12, 8);
    // Gerippte Papierlaterne in Blau.
    for (let i = 0; i < 7; i++) {
      const a = ((i + 0.5) / 7) * Math.PI;
      k.tube(glow, i % 2 ? "#3b82f6" : "#8ab8ff", 0, base + 1.1 + i * 0.17, 0, 0.35 + 0.5 * Math.sin(a), 0.17, 0.35 + 0.5 * Math.sin(a), 14);
    }
    k.tube(g, "#26365c", 0, base + 2.25, 0, 0.5, 0.12, 0.4, 8);
    // Weiß-blauer Koi obenauf.
    k.ball(g, "#f4f7ff", 0, base + 2.62, 0.05, 0.24, 0.26, 0.6);
    k.ball(g, "#3b82f6", 0, base + 2.76, 0.1, 0.19, 0.16, 0.3);
    k.ball(g, "#3b82f6", 0, base + 2.72, -0.62, 0.05, 0.34, 0.24);
    for (const s of [-1, 1]) k.ball(g, "#1d1231", s * 0.18, base + 2.68, 0.45, 0.05);
  },
};

export function landmark(k: Kit, key: LandmarkKey, x: number, z: number) {
  const lit = new T.Group(),
    glow = new T.Group();
  builds[key](k, lit, glow);
  for (const g of [lit, glow]) g.position.set(x, 0, z);
  return { lit, glow };
}
