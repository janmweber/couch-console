// Ebbe & Flut: Palmen, Felsen, Büsche, Blumen und Strandgut. Den Boden liefert der Baukasten (`b.ground`).
import * as T from "three";
import { smooth } from "../motion.ts";
import { builder, chunk, fade, hash, meshOf, type Builder, type P3 } from "./craft.ts";

export type Palm = readonly [x: number, z: number, height: number, leanX: number, leanZ: number, size?: number];

// Ein Wedel: Mittelrippe im Bogen, daran überlappende Fiedern, die zur Spitze zeigen und leicht hängen
function frond(b: Builder, length: number, rise: number, drop: number, width: number, yaw: number, y: number) {
  const n = 11;
  const at: number[] = [];
  const spine = (s: number): P3 => [0, rise * s - drop * s * s, length * (s - 0.16 * s * s)];
  const push = (...ps: P3[]) => ps.forEach((p) => at.push(...p));
  for (let i = 0; i < n; i++) {
    const a = spine(i / n),
      c = spine((i + 1.15) / n);
    const s = (i + 0.5) / n;
    const w = width * Math.sin(Math.PI * Math.min(1, 0.16 + 0.8 * s)) + 0.03;
    const t = spine(Math.min(1.08, (i + 2.1) / n));
    for (const side of [1, -1]) {
      const tip: P3 = [side * w, t[1] - w * 0.42, t[2]];
      const low: P3 = [side * w * 0.55, (a[1] + tip[1]) / 2 - 0.012, (a[2] + tip[2]) / 2 - 0.05];
      if (side > 0) push(a, c, tip, a, tip, low);
      else push(a, tip, c, a, low, tip);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(at, 3));
  g.computeVertexNormals();
  const dark = new T.Color("#1c7a34"),
    light = new T.Color("#8ccb3c"),
    out = new T.Color();
  b.add(g, (p) => out.copy(dark).lerp(light, smooth(p.z / length) * 0.75 + Math.min(0.25, Math.abs(p.x) / width / 3)), { at: [0, y, 0], turn: [0, yaw, 0] });
  b.rope("#c9d765", [spine(0.02), spine(0.35), spine(0.7), spine(1)].map(([, py, pz]) => [Math.sin(yaw) * pz, y + py + 0.012, Math.cos(yaw) * pz] as P3), 0.016, 8);
}

function crown(seed: number) {
  const b = builder();
  for (let i = 0; i < 7; i++) frond(b, 1.12 + 0.16 * hash(seed + i), 0.32, 0.98 + 0.12 * hash(seed + i + 9), 0.27, (i / 7) * 2 * Math.PI + 0.3 * hash(i + seed), 0);
  for (let i = 0; i < 5; i++) frond(b, 0.92 + 0.1 * hash(seed + i + 20), 0.78, 0.92, 0.23, ((i + 0.5) / 5) * 2 * Math.PI + seed, 0.03);
  b.ball("#7f9c3a", 0.12, { scale: [1, 0.8, 1] });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + seed;
    b.ball(fade("#5b3218", "#9a6233", -0.1, 0.1), 0.105, { at: [0.15 * Math.sin(a), -0.13 - 0.03 * (i % 2), 0.15 * Math.cos(a)] });
  }
  return b.build();
}

export function createPalms(b: Builder, palms: readonly Palm[]) {
  const root = new T.Group();
  const leaf = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: T.DoubleSide });
  const crowns = [crown(1), crown(4.4)];
  const up = new T.Vector3(0, 1, 0),
    turn = new T.Quaternion(),
    euler = new T.Euler();
  const tops = palms.map(([x, z, height, leanX, leanZ, size = 1], i) => {
    const y = b.ground(x, z) - 0.06;
    const at = (u: number) => new T.Vector3(x + leanX * u ** 1.8, y + height * u, z + leanZ * u ** 1.8);
    const rings = Math.round(6 + height * 2.6);
    for (let r = 0; r < rings; r++) {
      const low = at(r / rings),
        high = at((r + 1.12) / rings);
      const axis = high.clone().sub(low),
        long = axis.length();
      euler.setFromQuaternion(turn.setFromUnitVectors(up, axis.normalize()));
      const thick = (0.15 - 0.065 * (r / rings) + (r ? 0 : 0.035)) * size;
      const mid = low.add(high).multiplyScalar(0.5);
      b.tube(r % 2 ? "#b98650" : "#a87440", thick * 0.84, thick * 1.08, long, { at: [mid.x, mid.y, mid.z], turn: [euler.x, euler.y, euler.z] }, 10);
    }
    const mesh = meshOf(crowns[i % 2], leaf);
    mesh.position.copy(at(1.01));
    mesh.scale.setScalar(size);
    root.add(mesh);
    return { mesh, yaw: i * 1.3, leanX: leanX / height, leanZ: leanZ / height };
  });
  return {
    root,
    // Seewind: Kronen wiegen sich leicht gegeneinander versetzt.
    update(t: number) {
      tops.forEach(({ mesh, yaw, leanX, leanZ }, i) =>
        mesh.rotation.set(leanZ * 0.55 + 0.035 * Math.sin(t * 1.1 + i), yaw + 0.03 * Math.sin(t * 0.8 + i * 2), -leanX * 0.55 + 0.035 * Math.sin(t * 1.3 + i * 1.7), "XYZ"),
      );
    },
  };
}

type Tones = readonly (readonly [low: string, high: string])[];
const sandstone: Tones = [["#6f625c", "#c6b299"], ["#635f68", "#b8b0a8"], ["#7d6852", "#d0b68f"]];
export const basalt: Tones = [["#4a3f42", "#9a8478"], ["#403a42", "#857a7c"], ["#5a4840", "#ab9078"]];
export function rock(b: Builder, x: number, y: number, z: number, size: number, seed: number, tall = 0.8, tones = sandstone) {
  const [low, high] = tones[Math.floor(seed) % 3];
  b.add(chunk(seed), fade(low, high, -0.5, 0.85), {
    at: [x, y, z],
    turn: [0.3 * hash(seed), seed * 2.4, 0.3 * hash(seed + 3)],
    scale: [size, size * tall, size * (0.8 + 0.3 * hash(seed + 5))],
    facet: true,
  });
}
// Gruppe aus einem großen und mehreren kleinen Felsen
export function rocks(b: Builder, x: number, z: number, size: number, seed: number, y: number, tones = sandstone) {
  rock(b, x, y, z, size, seed, 0.8, tones);
  for (let i = 0; i < 3; i++) {
    const a = seed * 1.9 + i * 2.2,
      s = size * (0.32 + 0.22 * hash(seed + i));
    const px = x + Math.sin(a) * size * 1.08,
      pz = z + Math.cos(a) * size * 0.95;
    rock(b, px, y - 0.05, pz, s, seed + i + 1, 0.8, tones);
  }
}

export function bush(b: Builder, x: number, z: number, size: number, seed: number) {
  const y = b.ground(x, z);
  for (let i = 0; i < 5; i++) {
    const a = seed + i * 1.35,
      s = size * (i ? 0.52 + 0.2 * hash(seed + i) : 0.82),
      off = i ? size * 0.62 : 0;
    const g = new T.IcosahedronGeometry(1, 2);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) {
      const [px, py, pz] = [p.getX(v), p.getY(v), p.getZ(v)];
      const r = 1 + 0.09 * Math.sin(px * 7 + seed) * Math.sin(py * 7) * Math.sin(pz * 7 + i);
      p.setXYZ(v, px * r, py * r, pz * r);
    }
    g.computeVertexNormals();
    b.add(g, i % 2 ? fade("#1b5a2c", "#66ad38", -0.6, 0.9) : fade("#206632", "#7dbf40", -0.6, 0.9), {
      at: [x + Math.sin(a) * off, y + s * 0.42, z + Math.cos(a) * off * 0.8],
      scale: [s, s * 0.82, s],
      facet: true,
    });
  }
}

const petals = ["#ff6f91", "#ffffff", "#ffb02e", "#ff8f5a", "#c98bff"];
export function flower(b: Builder, x: number, z: number, seed: number, y = b.ground(x, z)) {
  const s = 0.085 + 0.035 * hash(seed),
    tone = petals[Math.floor(hash(seed + 1) * petals.length)];
  b.tube("#4f9a3c", 0.014, 0.012, 0.12, { at: [x, y + 0.05, z] }, 5);
  const petal = new T.SphereGeometry(1, 7, 5);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 2 * Math.PI + seed;
    b.add(petal, tone, { at: [x + Math.sin(a) * s * 0.62, y + 0.115, z + Math.cos(a) * s * 0.62], scale: [s * 0.5, s * 0.26, s * 0.5] });
  }
  b.add(petal, "#ffd23f", { at: [x, y + 0.135, z], scale: s * 0.36 });
}
export function tuft(b: Builder, x: number, z: number, seed: number) {
  const y = b.ground(x, z);
  for (let i = 0; i < 5; i++) {
    const a = seed + i * 1.26;
    b.tube(fade("#3f9440", "#b6e060", -0.12, 0.12), 0.026, 0.002, 0.26, { at: [x + Math.sin(a) * 0.05, y + 0.1, z + Math.cos(a) * 0.05], turn: [Math.cos(a) * 0.45, 0, -Math.sin(a) * 0.45] }, 4);
  }
}

export function starfish(b: Builder, x: number, z: number, size: number, tone: string, turn: number) {
  const shape = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * 2 * Math.PI,
      r = i % 2 ? 0.42 : 1;
    shape[i ? "lineTo" : "moveTo"](Math.sin(a) * r, Math.cos(a) * r);
  }
  const g = new T.ExtrudeGeometry(shape, { depth: 0.08, bevelSize: 0.14, bevelThickness: 0.16, bevelSegments: 3 }).rotateX(-Math.PI / 2);
  b.add(g, tone, { at: [x, b.ground(x, z) + 0.03 * size, z], turn: [0, turn, 0], scale: [size, size * 0.7, size] });
}
export function coral(b: Builder, x: number, z: number, size: number, tone: string, seed: number) {
  const y = b.ground(x, z) - 0.04;
  for (let i = 0; i < 6; i++) {
    const a = seed + i * 1.05,
      tilt = i ? 0.5 : 0,
      h = size * (0.7 + 0.5 * hash(seed + i));
    const at: P3 = [x + Math.sin(a) * tilt * h * 0.5, y + (h / 2) * Math.cos(tilt), z + Math.cos(a) * tilt * h * 0.5];
    b.tube(tone, size * 0.13, size * 0.09, h, { at, turn: [Math.cos(a) * tilt, 0, -Math.sin(a) * tilt] }, 7);
    b.ball("#ffe1d2", size * 0.12, { at: [x + Math.sin(a) * tilt * h, y + h * Math.cos(tilt), z + Math.cos(a) * tilt * h] });
  }
}
