// Ebbe & Flut: Werkzeug für alle Bretter. Feste Streuung ohne Zufall, Verlaufskurven und ein Baukasten, der viele kleine Körper
// mit Farbe je Ecke zu einer einzigen Geometrie verschmilzt.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { clamp, smooth } from "../motion.ts";

export type P3 = readonly [x: number, y: number, z: number];

export const wood = { light: "#d59a5c", mid: "#c08345", dark: "#8a5529", deep: "#6b3f1e" } as const;

export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const fract = (v: number) => v - Math.floor(v);
export const hash = (n: number) => fract(Math.sin(n * 127.1 + 11.7) * 43758.5453);
const cell = (x: number, z: number) => fract(Math.sin(x * 127.1 + z * 311.7) * 43758.5453);

// Weiches Rauschen, 0..1
export function noise(x: number, z: number) {
  const ix = Math.floor(x),
    iz = Math.floor(z);
  const u = smooth(x - ix),
    v = smooth(z - iz);
  return mix(mix(cell(ix, iz), cell(ix + 1, iz), u), mix(cell(ix, iz + 1), cell(ix + 1, iz + 1), u), v);
}
// Dasselbe für Shader
export const noiseGlsl = /* glsl */ `
float cell2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cell2(i), cell2(i + vec2(1, 0)), f.x), mix(cell2(i + vec2(0, 1)), cell2(i + vec2(1, 1)), f.x), f.y);
}`;

// Kurve durch Stützpunkte mit fallendem Abstand. An jedem Punkt ist sie waagerecht, so entstehen sanfte Stufen.
export function profile(points: readonly (readonly [at: number, height: number])[], at: number) {
  if (at >= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [a, h] = points[i];
    if (at >= a) return mix(h, points[i - 1][1], smooth((at - a) / (points[i - 1][0] - a)));
  }
  return points[points.length - 1][1];
}

type Paint = string | ((at: T.Vector3) => T.Color);
type Place = { at?: P3; turn?: P3; scale?: number | P3; facet?: boolean };

// Farbverlauf entlang der eigenen Höhe eines Körpers, vor dem Platzieren gemessen
export function fade(low: string, high: string, from: number, to: number): Paint {
  const a = new T.Color(low),
    b = new T.Color(high),
    out = new T.Color();
  return (p) => out.copy(a).lerp(b, clamp((p.y - from) / (to - from)));
}

// Höhe des Geländes an einem Punkt. Natur und Stände stellen sich damit selbst auf den Boden ihres Bretts.
export type Ground = (x: number, z: number) => number;

export function builder(ground: Ground = () => 0) {
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [];
  const base = new T.Matrix4(),
    local = new T.Matrix4(),
    normals = new T.Matrix3();
  const p = new T.Vector3(),
    n = new T.Vector3(),
    tint = new T.Color();

  function add(source: T.BufferGeometry, paint: Paint, { at = [0, 0, 0], turn = [0, 0, 0], scale = 1, facet = false }: Place = {}) {
    let shape = source;
    if (facet) {
      shape = source.index ? source.toNonIndexed() : source.clone();
      shape.computeVertexNormals();
    }
    const size: P3 = typeof scale === "number" ? [scale, scale, scale] : scale;
    local.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(...size)).premultiply(base);
    normals.getNormalMatrix(local);
    if (typeof paint === "string") tint.set(paint);
    const { position: ps, normal: ns } = shape.attributes;
    for (let i = 0, count = shape.index?.count ?? ps.count; i < count; i++) {
      const v = shape.index ? shape.index.getX(i) : i;
      p.fromBufferAttribute(ps, v);
      const c = typeof paint === "string" ? tint : paint(p);
      color.push(c.r, c.g, c.b);
      p.applyMatrix4(local);
      position.push(p.x, p.y, p.z);
      n.fromBufferAttribute(ns, v).applyNormalMatrix(normals);
      normal.push(n.x, n.y, n.z);
    }
  }

  return {
    ground,
    add,
    box: (paint: Paint, [w, h, d]: P3, place?: Place) => add(new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.24), paint, place),
    tube: (paint: Paint, low: number, top: number, height: number, place?: Place, sides = 14) =>
      add(new T.CylinderGeometry(top, low, height, sides), paint, place),
    ball: (paint: Paint, radius: number, place?: Place) => add(new T.SphereGeometry(radius, 18, 12), paint, place),
    // Seil oder Stange durch mehrere Punkte
    rope: (paint: Paint, points: P3[], radius: number, steps = 16) =>
      add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v))), steps, radius, 6), paint),
    // Alles, was `draw` anlegt, steht gemeinsam an diesem Platz.
    group(at: P3, turn: number, scale: number, draw: () => void) {
      const before = base.clone();
      base.multiply(new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), turn), new T.Vector3(scale, scale, scale)));
      draw();
      base.copy(before);
    },
    build() {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
      geometry.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
      geometry.setAttribute("color", new T.Float32BufferAttribute(color, 3));
      return geometry;
    },
  };
}
export type Builder = ReturnType<typeof builder>;

// Kantiger Brocken: Ecken wandern je nach Lage, gleiche Ecken also gemeinsam, die Hülle bleibt geschlossen.
export function chunk(seed: number, detail = 1, rough = 0.42) {
  const g = seed % 2 < 1 ? new T.IcosahedronGeometry(1, detail) : new T.DodecahedronGeometry(1, 0);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const r = 1 - rough / 2 + rough * noise(x * 1.7 + seed * 3.1 + 9, z * 1.7 + y * 2.3 + seed);
    at.setXYZ(i, x * r, y * r, z * r);
  }
  g.computeVertexNormals();
  return g;
}

export function meshOf(geometry: T.BufferGeometry, material: T.Material, shadow = true) {
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = shadow;
  return mesh;
}
