import * as T from "three";
import { isLit, type Kit } from "../../hunt/models.ts";
import { candidate } from "../../studio/Cast.ts";

export type Pose =
  | "idle"
  | "turn"
  | "play"
  | "accuse"
  | "gun"
  | "aim"
  | "drink"
  | "relief"
  | "dead"
  | "poisoned"
  | "cheer";
const sides = [-1, 1];

// Ein Gast am Tisch: die Quizstudio-Figur ohne Studiostuhl auf einem dunklen Kneipenstuhl
// mit Lehne in Platzfarbe. Posen über die freigelegten Teile (Körper, Kopf, Arme, Augen).
export function patron(k: Kit, id: number, angle: number, color: string, seat: number) {
  // Die rechte Hand führt Revolver und Flasche. Ein Rückenteil hängt neben der Stuhllehne.
  const figure = candidate(k, id, -angle, true, { seat, compact: true, taken: ["rightHand"], chair: [0.6, 1.45, -0.42] });
  const { body, head, arms, gaze } = figure.parts;
  const root = figure.root;

  // Kneipenstuhl hinter der Figur (lokal −Z ist hinten).
  const chair = new T.Group();
  k.box(chair, "#2b1a0e", 0, 0.62, -0.05, 1.0, 0.12, 0.9, true);
  k.box(chair, "#24150b", 0, 1.55, -0.52, 1.05, 1.7, 0.14, true);
  k.box(chair, color, 0, 2.28, -0.5, 0.92, 0.14, 0.16, true);
  for (const s of sides) for (const z of [-0.4, 0.3]) k.tube(chair, "#1d1108", s * 0.42, 0.3, z, 0.06, 0.6, 0.05, 6);
  root.add(k.batch(chair));

  // Eigene Materialkopien: so lässt sich jede Figur einzeln abdunkeln oder tönen.
  const own = new Map<T.Material, T.MeshLambertMaterial | T.MeshStandardMaterial>();
  root.traverse((o) => {
    if (o instanceof T.Mesh && isLit(o.material)) {
      if (!own.has(o.material)) own.set(o.material, o.material.clone());
      o.material = own.get(o.material)!;
    }
  });
  const materials = [...own.values()];

  // Weiche Übergänge zwischen Posen.
  const now = { lean: 0, slump: 0, tilt: 0, nod: 0, arm0x: -1.05, arm0z: 0, arm1x: -1.05, arm1z: 0, dim: 1, lift: 0, yaw: 0, green: 0 };
  return {
    root,
    head,
    // Sichtbare Figur ohne Stuhl – für die Frage, ob HUD-Elemente jemanden verdecken.
    shape: [body, head, ...arms] as T.Object3D[],
    materials,
    // `yaw`: Drehung des Oberkörpers zum Ziel (Bogenmaß, nur beim Zielen).
    update(pose: Pose, t: number, dt: number, motion: boolean, tremble = 0, yaw = 0) {
      const goal = { ...now, lean: 0, slump: 0, tilt: 0, nod: 0, arm0x: -1.05, arm0z: 0.1, arm1x: -1.05, arm1z: -0.1, dim: 1, lift: 0, yaw: 0, green: 0 };
      let eyes = t % 4.5 > 4.36 ? 0.12 : 1;
      switch (pose) {
        case "turn":
          Object.assign(goal, { lean: 0.14, nod: 0.22, arm0x: -1.25, arm1x: -1.25 });
          break;
        case "play":
          Object.assign(goal, { lean: 0.2, nod: 0.18, arm0x: -1.55 });
          break;
        case "accuse":
          Object.assign(goal, { lean: 0.24, nod: -0.05, arm0x: -1.75, arm0z: -0.2 });
          break;
        case "gun":
          Object.assign(goal, { tilt: -0.22, nod: 0.05, arm0x: -2.75, arm0z: -0.75 });
          eyes = 0.15;
          break;
        case "aim":
          Object.assign(goal, { lean: 0.1, nod: 0.08, arm0x: -1.6, arm0z: -0.1, yaw });
          eyes = 0.55;
          break;
        case "drink":
          // Flasche an den Mund, Kopf in den Nacken.
          Object.assign(goal, { lean: -0.06, nod: -0.32, arm0x: -2.55, arm0z: -0.3 });
          eyes = 0.2;
          break;
        case "relief":
          Object.assign(goal, { slump: 0.06, nod: 0.32, arm0x: -0.6, arm1x: -0.6 });
          break;
        case "dead":
          Object.assign(goal, { slump: 0.32, tilt: 0.85, nod: 0.5, arm0x: -0.3, arm1x: -0.3, dim: 0.38 });
          eyes = 0.1;
          break;
        case "poisoned":
          Object.assign(goal, { slump: 0.34, tilt: -0.8, nod: 0.55, arm0x: -0.3, arm1x: -0.3, dim: 0.5, green: 1 });
          eyes = 0.1;
          break;
        case "cheer":
          Object.assign(goal, { lift: 0.08 * (1 - Math.cos(t * 9)), arm0x: -0.2, arm0z: -2.2, arm1x: -0.2, arm1z: 2.2 });
          break;
      }
      const k = motion ? 1 - Math.exp(-dt * 7) : 1;
      for (const key of Object.keys(now) as (keyof typeof now)[]) now[key] += (goal[key] - now[key]) * k;
      const shake = motion ? Math.sin(t * 43) * 0.012 * tremble : 0;
      body.rotation.set(now.lean, now.yaw, now.tilt * 0.6);
      body.position.y = now.lift - now.slump;
      head.position.y = 2.112 + (motion ? 0.018 * Math.sin(t * 2) : 0);
      head.rotation.set(now.nod + shake, motion ? 0.06 * Math.sin(t * 0.8) : 0, now.tilt * 0.5 + shake);
      gaze.scale.y = eyes;
      arms[0].rotation.set(now.arm0x + shake, 0, now.arm0z);
      arms[1].rotation.set(now.arm1x, 0, now.arm1z);
      // Gift färbt grünlich: Rot und Blau werden gedämpft.
      for (const m of materials) m.color.setRGB(now.dim * (1 - 0.5 * now.green), now.dim, now.dim * (1.05 - 0.55 * now.green));
    },
  };
}
export type Patron = ReturnType<typeof patron>;
