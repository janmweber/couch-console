export type Point = { x: number; z: number };
export type Body = Point & {
  seat: number;
  yaw: number;
  speed: number;
  dive: number;
};
export type HuntView = {
  id: string;
  phase: "brief" | "lead" | "chase" | "finished";
  members: { seat: number; name: string }[];
  seconds: number;
  tick: number;
  bodies: Body[];
  caught?: number;
};
export type Command = "begin" | "select" | "back";
export const teams = [
  { color: "#ff883f", mark: "◆", label: "Fuchs" },
  { color: "#32e7ed", mark: "★", label: "Stern" },
  { color: "#ff5995", mark: "♥", label: "Herz" },
  { color: "#ffda35", mark: "▲", label: "Dreieck" },
  { color: "#9cef49", mark: "✚", label: "Kreuz" },
];
export const width = 18,
  depth = 16,
  radius = 0.43;
export const diveTime = 0.38,
  recovery = 0.82;
export type Block = Point & {
  w: number;
  d: number;
  kind: "ride" | "fish" | "tent" | "gate" | "shop";
  color: string;
};
export const blocks: Block[] = [
  { kind: "ride", x: 0, z: 0, w: 5.4, d: 5.4, color: "#cb528a" },
  { kind: "tent", x: -10, z: -8, w: 6, d: 5, color: "#db354c" },
  { kind: "fish", x: 10, z: 0, w: 4, d: 4, color: "#18b6bf" },
  ...[-1, 1].map((s): Block => ({
    kind: "gate",
    x: 2.55 * s,
    z: -11,
    w: 1,
    d: 1,
    color: "#f9ba32",
  })),
  ...(
    [
      [-11, 0, 4.6, 2.4, "#6071cc"],
      [-7, 2.4, 2.2, 4, "#f57748"],
      [-11, 9, 5, 2.8, "#00a995"],
      [-5, 10, 2.6, 3, "#eb4971"],
      [6, 8, 2.7, 5, "#488bd4"],
      [11, 10, 4, 2.5, "#de4359"],
      [11, -9, 4.7, 3, "#a559bf"],
      [7, -6.8, 2, 3.8, "#ed8041"],
      [-4.6, -6.2, 2, 2.7, "#12aab3"],
    ] as const
  ).map(([x, z, w, d, color]): Block => ({ kind: "shop", x, z, w, d, color })),
];
export const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
export const direction = (yaw: number) => ({
  x: Math.sin(yaw),
  z: -Math.cos(yaw),
});
export const delta = (a: number, b: number) =>
  Math.atan2(Math.sin(a - b), Math.cos(a - b));

// Segment against padded footprints. Also clips the boom of each TV camera.
export function clear(a: Point, b: Point, pad = 0) {
  for (const box of blocks) {
    let near = 0,
      far = 1;
    for (const k of ["x", "z"] as const) {
      const size = (k === "x" ? box.w : box.d) / 2 + pad;
      const diff = b[k] - a[k],
        offset = box[k] - a[k];
      if (Math.abs(diff) < 1e-8) {
        if (Math.abs(offset) <= size) continue;
        far = -1;
        break;
      }
      const t = offset / diff,
        h = size / Math.abs(diff);
      near = Math.max(near, t - h);
      far = Math.min(far, t + h);
    }
    if (near <= far) return false;
  }
  return true;
}
// The chase camera sits behind the hunter. Only obstacles can rule out
// visibility here. Three.js clips the model to each actual camera frustum.
export function sees(hunter: Point, fox: Point) {
  return clear(hunter, fox);
}

// Slide along faces, push out radially at corners.
export function move(p: Point, dx: number, dz: number) {
  p.x = clamp(p.x + dx, -width + radius, width - radius);
  p.z = clamp(p.z + dz, -depth + radius, depth - radius);
  for (const b of blocks) {
    const x = p.x - clamp(p.x, b.x - b.w / 2, b.x + b.w / 2);
    const z = p.z - clamp(p.z, b.z - b.d / 2, b.z + b.d / 2);
    const d = x * x + z * z;
    if (d > 0 && d < radius * radius) {
      const f = radius / Math.sqrt(d) - 1;
      p.x += x * f;
      p.z += z * f;
    }
  }
}
