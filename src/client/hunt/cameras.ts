// Lampionjagd: Kamera je Fänger (Spec 3.2). Schwebt hinter der eigenen Figur und weicht Wänden aus. Sie entscheidet
// nie, wer den Läufer sieht: Das tun Server und Cover.ts anhand der Fängerfigur.
import * as T from "three";
import { angleDiff, clearLine, depth, view, width, type Solid } from "../../shared/hunt.ts";

const margin = 0.3;
const smooth = (k: number) => k * k * (3 - 2 * k);

// Freier Weg nach hinten: drei parallele Strahlen mit 0,3 m Abstand.
export function clearance(x: number, z: number, angle: number, solid: Solid) {
  const dx = Math.cos(angle),
    dz = Math.sin(angle);
  const far = view.boom + margin;
  let best = far;
  for (const side of [0, -margin, margin]) {
    const ax = x - dz * side,
      az = z + dx * side;
    if (clearLine(ax, az, ax + dx * best, az + dz * best, solid)) continue;
    let lo = 0,
      hi = best;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      if (clearLine(ax, az, ax + dx * mid, az + dz * mid, solid)) lo = mid;
      else hi = mid;
    }
    best = lo;
  }
  return Math.max(0.2, best - margin);
}

export type Body = { x: number; z: number; yaw: number };
export function chaserCamera(start: Body) {
  const camera = new T.PerspectiveCamera(55, 16 / 9, 0.1, 160);
  const at = { ...start };
  let dist = 0.2;
  const pos = new T.Vector3(),
    aim = new T.Vector3(),
    a = new T.Vector3(),
    b = new T.Vector3();
  return {
    camera,
    // Blick in der Vorphase: schräg von vorn auf die eigene Figur, dahinter das geschlossene Gatter.
    front: Math.atan2(Math.sign(depth / 2 - start.z) * 1.1, Math.sign(width / 2 - start.x) * 2),
    // brief: 1 = feste Kamera im Pavillon … 0 = hinter der Figur.
    update(body: Body, solid: Solid, brief: number, dt: number, moving: boolean) {
      const ease = moving ? 1 - Math.exp(-dt * 18) : 1;
      at.x += (body.x - at.x) * ease;
      at.z += (body.z - at.z) * ease;
      at.yaw += angleDiff(body.yaw, at.yaw) * ease;
      const free = clearance(at.x, at.z, at.yaw + Math.PI, solid);
      dist = Math.min(free, dist + 6 * dt);
      const dx = Math.cos(at.yaw),
        dz = Math.sin(at.yaw);
      // Wird es eng, hebt sich die Kamera über die Schulter.
      const height = 2.4 + 0.5 * Math.max(0, 1 - dist / 1.5);
      pos.set(at.x - dx * dist, height, at.z - dz * dist);
      aim.set(at.x + dx * 2.2, 1, at.z + dz * 2.2);
      if (brief > 0) {
        const k = smooth(brief);
        a.set(start.x + Math.cos(this.front) * 2.2, 1.55, start.z + Math.sin(this.front) * 2.2);
        b.set(start.x, 0.85, start.z);
        pos.lerp(a, k);
        aim.lerp(b, k);
      }
      camera.position.copy(pos);
      camera.lookAt(aim);
    },
  };
}

// Fang-Zeitlupe: schwebt über den Hecken und sucht die Seite, von der aus Läufer und Fänger unverdeckt sind.
// `spots` sind die Orte, die man sehen soll, der wichtigste zuerst mit dem größten Gewicht.
export type Spot = { x: number; z: number; weight: number };
// Was über die Hecken ragt und die Sicht verstellt: stehende Zylinder von `from` bis `to` mit Radius `r`.
export type Tall = { x: number; z: number; r: number; from: number; to: number };
const hedge = 2.65,
  chest = 0.75,
  height = 4,
  dist = 3.6;
export function catchAngle(x: number, z: number, yaw: number, spots: Spot[], solid: Solid, tall: Tall[]) {
  const near = tall.filter((o) => Math.hypot(o.x - x, o.z - z) < dist + 1);
  // Nur der untere Teil des Blickstrahls kann an einer Hecke hängen bleiben.
  const low = (hedge - chest) / (height - chest);
  let best = { angle: 0, score: -1 };
  for (let i = 0; i < 32; i++) {
    const angle = (i * Math.PI) / 16;
    const cx = x + Math.cos(angle) * dist,
      cz = z + Math.sin(angle) * dist;
    let score = 0.5 * Math.abs(Math.sin(angle - yaw));
    for (const s of spots) {
      const dx = cx - s.x,
        dz = cz - s.z;
      if (!clearLine(s.x, s.z, s.x + dx * low, s.z + dz * low, solid)) continue;
      // Pfeilerköpfe und Torbögen verdecken nur einen Teil der Figur und zählen deshalb halb.
      const hidden = near.some((o) => {
        const t = Math.max(0, Math.min(1, ((o.x - s.x) * dx + (o.z - s.z) * dz) / (dx * dx + dz * dz)));
        const y = chest + (height - chest) * t;
        return Math.hypot(s.x + dx * t - o.x, s.z + dz * t - o.z) < o.r + 0.3 && y > o.from - 0.3 && y < o.to + 0.3;
      });
      score += hidden ? s.weight / 2 : s.weight;
    }
    if (score > best.score) best = { angle, score };
  }
  return best.angle;
}
export function catchCamera(camera: T.PerspectiveCamera, x: number, z: number, yaw: number, spots: Spot[], solid: Solid, tall: Tall[]) {
  const angle = catchAngle(x, z, yaw, spots, solid, tall);
  camera.fov = 50;
  // zoom: 0 = weit … 1 = nah am Treffer.
  return (tx: number, tz: number, zoom: number, aspect: number) => {
    const k = 1.12 - 0.17 * zoom;
    camera.aspect = aspect;
    camera.position.set(x + Math.cos(angle) * dist * k, height * k, z + Math.sin(angle) * dist * k);
    camera.lookAt(tx, chest, tz);
    camera.updateProjectionMatrix();
  };
}

// Gesamtkarte der Auflösung: Vogelperspektive, links neben der Ergebniskarte eingepasst.
export function overview(camera: T.PerspectiveCamera, aspect: number) {
  const tilt = (66 * Math.PI) / 180,
    fov = 34,
    usable = 0.64;
  camera.fov = fov;
  camera.aspect = aspect;
  const tanV = Math.tan(((fov / 2) * Math.PI) / 180),
    tanH = tanV * aspect;
  const d = Math.max((width + 3) / usable / (2 * tanH), (depth * Math.sin(tilt) + 4) / (2 * tanV));
  const x = width / 2 + ((1 - usable) / 2) * 2 * d * tanH;
  camera.position.set(x, Math.sin(tilt) * d, depth / 2 + Math.cos(tilt) * d);
  camera.lookAt(x, 0, depth / 2);
  camera.updateProjectionMatrix();
}
