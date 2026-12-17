import * as T from "three";
import { toneColors, type BombView } from "../../../shared/bomb.ts";
import { tray, type Box } from "./layout.ts";
import type { Parts } from "./parts.ts";
import { sevenSegment } from "./segments.ts";

type Member = BombView["team"][number];

const led = { active: "#ffb020", solved: "#36e08a", off: "#4a4f5c" };

// Ein Modulschacht: Platte mit Rahmen in Seat-Farbe, Status-LED und Hardware je Modulart.
// Die Hardware folgt nur dem öffentlichen Zustand (Shape): Farben ja, Nummern und Symbole nie.
export function makeBay(p: Parts, box: Box, hue: string) {
  const group = new T.Group();
  group.position.set(box.x, tray.floor, box.z);
  const { w, d } = box;
  p.box(group, "#646d61", 0, -0.02, 0, w, 0.04, d);
  const rim = 0.045;
  p.box(group, hue, 0, 0.012, -d / 2 + rim / 2, w, 0.025, rim);
  p.box(group, hue, 0, 0.012, d / 2 - rim / 2, w, 0.025, rim);
  p.box(group, hue, -w / 2 + rim / 2, 0.012, 0, rim, 0.025, d);
  p.box(group, hue, w / 2 - rim / 2, 0.012, 0, rim, 0.025, d);
  const lamp = p.ball(group, led.active, w / 2 - 0.1, 0.05, -d / 2 + 0.1, 0.045, true);
  let hardware = new T.Group();
  group.add(hardware);
  let shown = "";

  function build(m: Member) {
    const g = new T.Group();
    const s = m.shape;
    if (m.kind === "wires") {
      const k = s.size;
      for (let i = 0; i < k; i++) {
        const z = -d * 0.3 + (i * d * 0.6) / Math.max(1, k - 1);
        const tone = toneColors[s.tones?.[i] ?? 0];
        for (const x of [-0.42, 0.42]) p.box(g, "#9aa0a6", x * w, 0.04, z, 0.07, 0.08, 0.07);
        if (s.cut?.includes(i))
          for (const side of [-1, 1]) {
            const half = p.cyl(g, tone, side * 0.25 * w, 0.055, z, 0.028, 0.3 * w);
            half.rotation.z = Math.PI / 2 + side * 0.32;
          }
        else p.cyl(g, tone, 0, 0.07, z, 0.03, 0.8 * w).rotation.z = Math.PI / 2;
      }
    } else if (m.kind === "switches") {
      const k = s.size;
      for (let i = 0; i < k; i++) {
        const x = (i - (k - 1) / 2) * ((w * 0.8) / k);
        const a = s.up?.[i] ? -0.55 : 0.55;
        p.box(g, "#1c1f1c", x, 0.025, 0, 0.16, 0.05, 0.22);
        const lever = p.cyl(g, "#c7ccd1", x, 0.05 + 0.1 * Math.cos(a), 0.1 * Math.sin(a), 0.022, 0.2);
        lever.rotation.x = a;
        const cap = p.round(
          g,
          toneColors[s.tones?.[i] ?? 0],
          x,
          0.05 + 0.21 * Math.cos(a),
          0.21 * Math.sin(a),
          0.1,
          0.07,
          0.1,
        );
        cap.rotation.x = a;
      }
    } else if (m.kind === "code") {
      p.box(g, "#1b1e1b", 0, 0.05, 0, 0.66, 0.1, 0.36);
      p.box(g, "#050607", 0, 0.103, 0, 0.56, 0.008, 0.26, true);
      const digits = sevenSegment(p, s.size, 0.17, "#7dffb5", "#0c1611");
      digits.group.rotation.x = -Math.PI / 2;
      digits.group.position.set(0, 0.11, 0);
      digits.set(s.code ? s.code.join("") : "-".repeat(s.size));
      g.add(digits.group);
    } else {
      for (let i = 0; i < s.size; i++) {
        const x = (i % 2 ? 1 : -1) * 0.2 * w;
        const z = (i < 2 ? -1 : 1) * 0.2 * d;
        const on = s.keys?.includes(i);
        p.round(g, on ? "#ffbf47" : "#c9cbd3", x, 0.035, z, 0.3 * w, on ? 0.05 : 0.07, 0.3 * d);
      }
    }
    return g;
  }

  return {
    group,
    update(m: Member, live: boolean) {
      const key = m.kind + JSON.stringify(m.shape);
      if (key !== shown) {
        shown = key;
        group.remove(hardware);
        hardware = build(m);
        group.add(hardware);
      }
      lamp.material = p.mat(
        m.solved ? led.solved : m.bypassed || !m.online || !live ? led.off : led.active,
        true,
      );
    },
  };
}
