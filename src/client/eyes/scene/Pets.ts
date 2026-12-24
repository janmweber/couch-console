// Augen auf!: Tiere von Marktplatz und Stadtpark, Blick nach +z. Keine Art gleicht einer Figur aus Cast.ts (Spec 2.2).
import * as T from "three";
import type { EyesPet } from "../../../shared/eyes.ts";
import type { Build } from "./Goods.ts";

const ink = "#2b2036",
  gold = "#ffb52e",
  cream = "#fff1d6";
const sides = [-1, 1];

export const pets = {
  taube(k, g) {
    const slate = "#5d6d8f";
    k.ball(g, slate, 0, 0.3, -0.04, 0.2, 0.2, 0.29);
    k.ball(g, "#2f9c94", 0, 0.45, 0.13, 0.13, 0.14, 0.13);
    k.ball(g, slate, 0, 0.59, 0.17, 0.125);
    k.tube(g, gold, 0, 0.57, 0.32, 0.035, 0.12, 0.008, 8).rotation.x = Math.PI / 2;
    k.box(g, "#3d4a68", 0, 0.32, -0.36, 0.2, 0.05, 0.24).rotation.x = 0.25;
    for (const s of sides) {
      k.ball(g, "#93a1bd", s * 0.17, 0.32, -0.06, 0.06, 0.14, 0.22);
      k.box(g, "#ffffff", s * 0.225, 0.31, -0.12, 0.02, 0.16, 0.05);
      k.ball(g, "#ffffff", s * 0.09, 0.62, 0.25, 0.035);
      k.ball(g, ink, s * 0.095, 0.62, 0.275, 0.02);
      k.box(g, "#e8604c", s * 0.07, 0.06, 0.02, 0.035, 0.12, 0.035);
      k.box(g, "#e8604c", s * 0.07, 0.015, 0.06, 0.09, 0.03, 0.13);
    }
  },
  huhn(k, g) {
    const white = "#fffaf0",
      red = "#e02b2b";
    k.ball(g, white, 0, 0.32, -0.04, 0.24, 0.23, 0.28);
    k.ball(g, white, 0, 0.5, 0.12, 0.13, 0.17, 0.13);
    k.ball(g, white, 0, 0.63, 0.15, 0.13);
    for (const [y, z] of [[0.76, 0.21], [0.79, 0.13], [0.75, 0.05]]) k.ball(g, red, 0, y, z, 0.045, 0.06, 0.05);
    k.tube(g, gold, 0, 0.62, 0.31, 0.045, 0.12, 0.008, 8).rotation.x = Math.PI / 2;
    k.ball(g, red, 0, 0.52, 0.27, 0.035, 0.06, 0.03);
    for (const [y, z, r] of [[0.46, -0.27, 0.11], [0.56, -0.31, 0.09], [0.4, -0.34, 0.09]]) k.ball(g, "#d9a46a", 0, y, z, 0.07, r * 1.2, r);
    for (const s of sides) {
      k.ball(g, "#e9c79a", s * 0.21, 0.33, -0.05, 0.06, 0.13, 0.18);
      k.ball(g, ink, s * 0.1, 0.65, 0.23, 0.025);
      k.box(g, gold, s * 0.08, 0.07, 0, 0.035, 0.14, 0.035);
      k.box(g, gold, s * 0.08, 0.015, 0.05, 0.1, 0.03, 0.14);
    }
  },
  ente(k, g) {
    const yellow = "#ffcf24";
    k.ball(g, yellow, 0, 0.24, -0.04, 0.24, 0.2, 0.31);
    k.ball(g, yellow, 0, 0.35, -0.3, 0.09, 0.1, 0.1);
    k.ball(g, yellow, 0, 0.54, 0.14, 0.18, 0.17, 0.17);
    k.ball(g, "#ff7a1f", 0, 0.5, 0.33, 0.11, 0.035, 0.1);
    k.ball(g, "#ff7a1f", 0, 0.535, 0.3, 0.08, 0.035, 0.07);
    for (const s of sides) {
      k.ball(g, "#f2b50f", s * 0.22, 0.27, -0.06, 0.05, 0.12, 0.19).rotation.x = 0.2;
      k.ball(g, ink, s * 0.09, 0.59, 0.27, 0.03);
      k.ball(g, "#ff7a1f", s * 0.1, 0.025, 0.08, 0.075, 0.025, 0.1);
    }
  },
  igel(k, g) {
    k.ball(g, "#6b4630", 0, 0.24, -0.06, 0.3, 0.25, 0.32);
    // Stacheln in Ringen nach außen und leicht nach hinten
    const out = new T.Vector3();
    const up = new T.Vector3(0, 1, 0);
    for (const [count, tilt, offset] of [[4, 0.35, 0.4], [8, 0.8, 0], [10, 1.25, 0.3]])
      for (let i = 0; i < count; i++) {
        const a = (i / count) * 2 * Math.PI + offset;
        out.set(Math.sin(tilt) * Math.sin(a), Math.cos(tilt), Math.sin(tilt) * Math.cos(a));
        if (out.z > 0.72) continue; // vorn sitzt das Gesicht
        const spike = k.tube(g, i % 2 ? "#a87b55" : "#4a2f20", out.x * 0.33, 0.24 + out.y * 0.28, -0.06 + out.z * 0.35, 0.055, 0.2, 0.004, 6);
        spike.quaternion.setFromUnitVectors(up, out.normalize());
      }
    k.ball(g, "#f0cfa2", 0, 0.2, 0.2, 0.18, 0.16, 0.15);
    k.ball(g, "#f0cfa2", 0, 0.17, 0.34, 0.075, 0.065, 0.1);
    k.ball(g, ink, 0, 0.19, 0.44, 0.042);
    for (const s of sides) {
      k.ball(g, ink, s * 0.085, 0.25, 0.32, 0.03);
      k.ball(g, "#f0cfa2", s * 0.15, 0.33, 0.18, 0.06, 0.06, 0.03);
      k.ball(g, "#d9b182", s * 0.13, 0.03, 0.17, 0.07, 0.035, 0.09);
    }
  },
  eichhoernchen(k, g) {
    const fur = "#c2501a";
    k.ball(g, fur, 0, 0.25, 0, 0.16, 0.21, 0.17);
    k.ball(g, cream, 0, 0.24, 0.1, 0.1, 0.15, 0.09);
    k.ball(g, fur, 0, 0.52, 0.08, 0.16, 0.145, 0.155);
    k.ball(g, cream, 0, 0.475, 0.2, 0.08, 0.06, 0.06);
    k.ball(g, ink, 0, 0.5, 0.26, 0.028);
    // Buschiger Schwanz, seitlich versetzt, damit er auch von vorn auffällt
    for (const [x, y, z, r] of [[0.13, 0.14, -0.2, 0.12], [0.24, 0.3, -0.23, 0.14], [0.27, 0.5, -0.19, 0.15], [0.21, 0.65, -0.11, 0.1]])
      k.ball(g, "#d9682a", x, y, z, r);
    k.ball(g, "#8a5a2b", 0, 0.29, 0.22, 0.06, 0.07, 0.06);
    for (const s of sides) {
      k.tube(g, fur, s * 0.1, 0.69, 0.06, 0.055, 0.16, 0.01, 8);
      k.ball(g, ink, s * 0.07, 0.55, 0.21, 0.028);
      k.ball(g, fur, s * 0.1, 0.29, 0.16, 0.045, 0.045, 0.09);
      k.ball(g, fur, s * 0.1, 0.04, 0.12, 0.07, 0.04, 0.12);
    }
  },
} satisfies Partial<Record<EyesPet, Build>> as Partial<Record<EyesPet, Build>>;
