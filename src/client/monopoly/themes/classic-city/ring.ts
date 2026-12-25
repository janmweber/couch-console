// classic-city: Ringstraße um den Park. Dieselben Maße gelten für die gemalte Straße und den Verkehr darauf. Rein, ohne `three`.
export const ring = { z: -0.675, w: 4.9, d: 3.25, r: 0.5 }; // Mitte bei x = 0, Mittellinie der Fahrbahn
export const lane = 0.135; // Abstand der Fahrspuren von der Mittellinie

const straights = [ring.w - 2 * ring.r, ring.d - 2 * ring.r]; // hinten und vorn, links und rechts
export const lapOf = (offset: number) => 2 * (straights[0] + straights[1]) + 2 * Math.PI * (ring.r + offset);

// Fahrtrichtung und Außenseite je Kante, von hinten links im Uhrzeigersinn
const edges = [
  { dir: [1, 0], out: [0, -1], corner: [1, -1] },
  { dir: [0, 1], out: [1, 0], corner: [1, 1] },
  { dir: [-1, 0], out: [0, 1], corner: [-1, 1] },
  { dir: [0, -1], out: [-1, 0], corner: [-1, -1] },
] as const;

// Ort nach `s` Einheiten Weg im Uhrzeigersinn. yaw dreht +z in Fahrtrichtung.
export function ringAt(s: number, offset: number): { x: number; z: number; yaw: number } {
  const r = ring.r + offset;
  const lap = lapOf(offset);
  let left = ((s % lap) + lap) % lap;
  for (const [i, { dir, out, corner }] of edges.entries()) {
    const long = straights[i % 2];
    const cx = (corner[0] * straights[0]) / 2;
    const cz = ring.z + (corner[1] * straights[1]) / 2;
    const at = (x: number, z: number, dx: number, dz: number) => ({ x: cx + x, z: cz + z, yaw: Math.atan2(dx, dz) });
    if (left < long) return at(r * out[0] - dir[0] * (long - left), r * out[1] - dir[1] * (long - left), dir[0], dir[1]);
    left -= long;
    const arc = (Math.PI / 2) * r;
    if (left < arc || i === edges.length - 1) {
      const a = left / r;
      const [c, n] = [Math.cos(a), Math.sin(a)];
      return at(r * (out[0] * c + dir[0] * n), r * (out[1] * c + dir[1] * n), dir[0] * c - out[0] * n, dir[1] * c - out[1] * n);
    }
    left -= arc;
  }
  return { x: 0, z: ring.z, yaw: 0 };
}
