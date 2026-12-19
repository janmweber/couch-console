// Lampionjagd: Sammler für Vierecke und Gitter mit Eckpunktfarben. Alles in einem Sammler wird ein einziger Draw-Call.
import * as T from "three";

export type V3 = readonly [number, number, number];
type V2 = readonly [number, number];
const square: V2[] = [[0, 0], [1, 0], [1, 1], [0, 1]];

export function surface() {
  const pos: number[] = [],
    norm: number[] = [],
    col: number[] = [],
    uv: number[] = [],
    index: number[] = [];
  function point(p: V3, n: V3, c: T.Color, t: V2) {
    pos.push(...p);
    norm.push(...n);
    col.push(c.r, c.g, c.b);
    uv.push(...t);
    return pos.length / 3 - 1;
  }
  return {
    point,
    // a → b → c → d gegen den Uhrzeigersinn, von vorn gesehen. `c` gilt für alle Ecken oder je Ecke.
    add(p: V3[], n: V3, c: T.Color | T.Color[], t: V2[] = square) {
      const [a, b, d, e] = p.map((v, i) => point(v, n, Array.isArray(c) ? c[i] : c, t[i]));
      index.push(a, b, d, a, d, e);
    },
    // Gitter mit (cols + 1) × (rows + 1) Punkten; `at` legt jeden Punkt an und liefert dessen Nummer.
    grid(cols: number, rows: number, at: (i: number, j: number) => number) {
      const ids: number[] = [];
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) ids.push(at(i, j));
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const a = ids[j * (cols + 1) + i],
            b = ids[j * (cols + 1) + i + 1],
            d = ids[(j + 1) * (cols + 1) + i],
            e = ids[(j + 1) * (cols + 1) + i + 1];
          index.push(a, b, e, a, e, d);
        }
    },
    build(material: T.Material) {
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
      g.setAttribute("normal", new T.Float32BufferAttribute(norm, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      return new T.Mesh(g, material);
    },
  };
}
export type Surface = ReturnType<typeof surface>;

// Zerlegt ein großes Netz nach Kartenfeldern. Die Eckpunkte teilen sich alle Teile, nur die Indexlisten sind getrennt. So
// überspringt Three.js je Kachel des Split-Screens alles, was neben oder hinter der Kamera liegt. Dreiecke, die allen
// `eyes` den Rücken zeigen, entfallen ganz: Stehen die Kameras stets innerhalb dieser Eckpunkte, sieht sie niemand.
export function split(mesh: T.Mesh, size: readonly [number, number], cols: number, rows: number, eyes: V3[]) {
  const { index, attributes } = mesh.geometry as T.BufferGeometry;
  const p = attributes.position;
  const cells = Array.from({ length: cols * rows }, () => [] as number[]);
  const cell = (v: number, full: number, n: number) => Math.max(0, Math.min(n - 1, Math.floor((v / full) * n)));
  const [u, v, w, e] = [0, 1, 2, 3].map(() => new T.Vector3());
  for (let i = 0, n = index?.count ?? p.count; i < n; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map((v) => (index ? index.getX(v) : v));
    u.fromBufferAttribute(p as T.BufferAttribute, a);
    v.fromBufferAttribute(p as T.BufferAttribute, b).sub(u);
    w.fromBufferAttribute(p as T.BufferAttribute, c).sub(u);
    v.cross(w);
    if (eyes.every((eye) => v.dot(e.set(...eye).sub(u)) <= 0)) continue;
    const col = cell((p.getX(a) + p.getX(b) + p.getX(c)) / 3, size[0], cols),
      row = cell((p.getZ(a) + p.getZ(b) + p.getZ(c)) / 3, size[1], rows);
    cells[row * cols + col].push(a, b, c);
  }
  const box = new T.Box3();
  const parts = cells
    .filter((list) => list.length)
    .map((list) => {
      const g = new T.BufferGeometry();
      for (const name in attributes) g.setAttribute(name, attributes[name]);
      g.setIndex(list);
      box.makeEmpty();
      for (const i of list) box.expandByPoint(v.fromBufferAttribute(p as T.BufferAttribute, i));
      g.boundingSphere = box.getBoundingSphere(new T.Sphere());
      const part = new T.Mesh(g, mesh.material);
      part.renderOrder = mesh.renderOrder;
      return part;
    });
  mesh.geometry.dispose();
  return parts;
}

export const smooth = (a: number, b: number, v: number) => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
