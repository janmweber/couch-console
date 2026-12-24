// Eisschollen-Arena: Kreis-Physik auf der XZ-Ebene (Spec 1.3). Reine Rechnung ohne Zufall, Uhr und Spielregeln.
import { bodyRadius, bounce, bumper, dash, substeps, topSpeed, tps, type Spot, type Surface } from "../../shared/ice.ts";

export type Puck = {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  mass: number;
  dash: number; // Restticks des Ramm-Dashs
};
export type Push = { x: number; z: number }; // Stick auf der Eisfläche, Länge ≤ 1
export type Contact<P> = { a: P; b: P; x: number; z: number; power: number }; // power: Annäherung in m/s
export type Bump<P> = { p: P; post: number; x: number; z: number; power: number }; // power: Tempo weg vom Pfeiler
export type Terrain = { surface: Surface; wind?: Push; posts?: readonly Spot[] }; // wind in m/s²
const calm: Push = { x: 0, z: 0 };

const h = 1 / tps / substeps;

function cap(p: Puck) {
  const v = Math.hypot(p.vx, p.vz);
  if (v <= topSpeed) return;
  p.vx *= topSpeed / v;
  p.vz *= topSpeed / v;
}

function glide(p: Puck, push: Push, { accel }: Surface, wind: Push, keep: number) {
  if (p.dash > 0) {
    p.vx = Math.cos(p.yaw) * dash.speed;
    p.vz = Math.sin(p.yaw) * dash.speed;
  } else {
    p.vx = (p.vx + (accel * push.x + wind.x) * h) * keep;
    p.vz = (p.vz + (accel * push.z + wind.z) * h) * keep;
  }
  p.x += p.vx * h;
  p.z += p.vz * h;
}

// Trennt zwei überlappende Figuren und überträgt den Impuls. Berührung ohne Annäherung hat power 0.
export function collide<P extends Puck>(a: P, b: P): Contact<P> | undefined {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  const overlap = 2 * bodyRadius - d;
  if (overlap <= 0) return undefined;
  const nx = d > 1e-9 ? dx / d : 1,
    nz = d > 1e-9 ? dz / d : 0;
  const total = a.mass + b.mass;
  a.x -= (nx * overlap * b.mass) / total;
  a.z -= (nz * overlap * b.mass) / total;
  b.x += (nx * overlap * a.mass) / total;
  b.z += (nz * overlap * a.mass) / total;
  const power = Math.max(0, (a.vx - b.vx) * nx + (a.vz - b.vz) * nz);
  if (power > 0) {
    const e = power < bounce.soft ? 0 : bounce.e;
    const j = ((1 + e) * power) / (1 / a.mass + 1 / b.mass);
    const onB = (j / b.mass) * (a.dash > 0 ? bounce.power : 1),
      onA = (j / a.mass) * (b.dash > 0 ? bounce.power : 1);
    b.vx += nx * onB;
    b.vz += nz * onB;
    a.vx -= nx * onA;
    a.vz -= nz * onA;
    a.dash = b.dash = 0; // ein Treffer beendet den Dash
    cap(a);
    cap(b);
  }
  return { a, b, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, power };
}

// Fester Eispfeiler: Er weicht nicht und wirft stärker zurück, als man ankommt. Nur wer sich nähert, prallt ab.
export function rebound<P extends Puck>(p: P, post: Spot, index: number): Bump<P> | undefined {
  const dx = p.x - post.x,
    dz = p.z - post.z;
  const d = Math.hypot(dx, dz);
  const reach = bodyRadius + bumper.radius;
  if (d >= reach) return undefined;
  const nx = d > 1e-9 ? dx / d : 1,
    nz = d > 1e-9 ? dz / d : 0;
  p.x = post.x + nx * reach;
  p.z = post.z + nz * reach;
  const into = -(p.vx * nx + p.vz * nz);
  if (into <= 0) return undefined;
  const power = Math.max(bumper.min, bumper.gain * into);
  p.vx += nx * (into + power);
  p.vz += nz * (into + power);
  p.dash = 0;
  cap(p);
  return { p, post: index, x: post.x + nx * bumper.radius, z: post.z + nz * bumper.radius, power };
}

// Ein ganzer Tick. Die Reihenfolge von `pucks` bestimmt die Reihenfolge der Paare und muss fest sein.
export function slide<P extends Puck>(
  pucks: P[],
  push: (p: P) => Push,
  { surface, wind = calm, posts = [] }: Terrain,
): { contacts: Contact<P>[]; bumps: Bump<P>[] } {
  const contacts: Contact<P>[] = [],
    bumps: Bump<P>[] = [];
  const keep = Math.exp(-surface.drag * h);
  const pushes = pucks.map(push);
  for (let n = 0; n < substeps; n++) {
    pucks.forEach((p, i) => glide(p, pushes[i], surface, wind, keep));
    for (let i = 0; i < pucks.length; i++)
      for (let j = i + 1; j < pucks.length; j++) {
        const contact = collide(pucks[i], pucks[j]);
        if (contact) contacts.push(contact);
      }
    for (const p of pucks)
      posts.forEach((post, i) => {
        const bump = rebound(p, post, i);
        if (bump) bumps.push(bump);
      });
  }
  for (const p of pucks)
    if (p.dash > 0 && --p.dash === 0) {
      p.vx *= dash.exit;
      p.vz *= dash.exit;
    }
  return { contacts, bumps };
}
