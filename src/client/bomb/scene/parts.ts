import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

// Bausteine für bewegliche Teile (Kabel, Schalter, LEDs): geteilte Einheitsgeometrien und
// Materialien je Farbe. Neu bauen kostet so keinen Grafikspeicher; dispose() am Ende gibt alles frei.
export function parts() {
  const geos = {
    box: new T.BoxGeometry(),
    round: new RoundedBoxGeometry(1, 1, 1, 2, 0.14),
    cyl: new T.CylinderGeometry(1, 1, 1, 14),
    ball: new T.SphereGeometry(1, 16, 10),
    dome: new T.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
  };
  const mats = new Map<string, T.Material>();
  function mat(color: string, glow = false) {
    const key = color + (glow ? "!" : "");
    let m = mats.get(key);
    if (!m) {
      m = glow
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshLambertMaterial({ color });
      mats.set(key, m);
    }
    return m;
  }
  function add(
    g: T.Object3D,
    geo: keyof typeof geos,
    color: string | T.Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    glow = false,
  ) {
    const m = new T.Mesh(geos[geo], typeof color === "string" ? mat(color, glow) : color);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    g.add(m);
    return m;
  }
  return {
    mat,
    add,
    box: (g: T.Object3D, c: string | T.Material, x: number, y: number, z: number, w: number, h: number, d: number, glow = false) =>
      add(g, "box", c, x, y, z, w, h, d, glow),
    round: (g: T.Object3D, c: string | T.Material, x: number, y: number, z: number, w: number, h: number, d: number) =>
      add(g, "round", c, x, y, z, w, h, d),
    // Zylinder entlang der y-Achse: Radius r, Länge h.
    cyl: (g: T.Object3D, c: string | T.Material, x: number, y: number, z: number, r: number, h: number, glow = false) =>
      add(g, "cyl", c, x, y, z, r, h, r, glow),
    ball: (g: T.Object3D, c: string | T.Material, x: number, y: number, z: number, r: number, glow = false) =>
      add(g, "ball", c, x, y, z, r, r, r, glow),
    dome: (g: T.Object3D, c: string | T.Material, x: number, y: number, z: number, r: number) =>
      add(g, "dome", c, x, y, z, r, r, r),
    dispose() {
      for (const g of Object.values(geos)) g.dispose();
      for (const m of mats.values()) m.dispose();
      mats.clear();
    },
  };
}
export type Parts = ReturnType<typeof parts>;
