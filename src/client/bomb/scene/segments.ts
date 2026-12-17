import * as T from "three";
import { lit } from "../../duel/Clock.tsx";
import type { Parts } from "./parts.ts";

// 7-Segment-Anzeige aus Quadern in der xy-Ebene (Blick von +z). Segmente tauschen nur das Material.
export function sevenSegment(p: Parts, digits: number, size: number, on: string, off: string) {
  const group = new T.Group();
  const w = size * 0.56;
  const t = size * 0.12;
  const step = w + size * 0.34;
  const onMat = p.mat(on, true);
  const offMat = p.mat(off, true);
  const layout: Record<string, [number, number, boolean]> = {
    a: [0, size / 2, true],
    g: [0, 0, true],
    d: [0, -size / 2, true],
    b: [w / 2, size / 4, false],
    c: [w / 2, -size / 4, false],
    e: [-w / 2, -size / 4, false],
    f: [-w / 2, size / 4, false],
  };
  const cells = Array.from({ length: digits }, (_, i) => {
    const x0 = (i - (digits - 1) / 2) * step;
    const segs: Record<string, T.Mesh> = {};
    for (const [name, [x, y, flat]] of Object.entries(layout))
      segs[name] = p.box(group, offMat, x0 + x, y, 0, flat ? w - t : t, flat ? t : size / 2 - t, t * 0.5);
    return segs;
  });
  let shown = "";
  return {
    group,
    width: digits * step,
    set(text: string) {
      if (text === shown) return;
      shown = text;
      cells.forEach((segs, i) => {
        const ch = text[i] ?? " ";
        const on = ch === "-" ? "g" : (lit[+ch] ?? "");
        for (const [name, mesh] of Object.entries(segs))
          mesh.material = ch !== " " && on.includes(name) ? onMat : offMat;
      });
    },
  };
}
