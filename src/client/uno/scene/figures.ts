// UNO: Figuren am Tisch. `update` ist für jeden Figurentyp gleich, die Szene kennt den Typ danach nicht mehr (Spec 2.5).
import * as T from "three";
import type { Kit } from "../../hunt/models.ts";
import { candidate } from "../../studio/Cast.ts";

export type Mood = "idle" | "turn" | "throw" | "cheer" | "shock" | "sleep";
export type FigurePose = { mood: Mood; look: number; moving: boolean }; // look: Blickwinkel zur Person am Zug
export type Figure = { root: T.Object3D; update(t: number, dt: number, pose: FigurePose): void };

const ink = "#1d1a2c";
type Joints = { lean: number; lift: number; nod: number; reach: number; spread: number };
const stances: Record<Mood, Joints> = {
  idle: { lean: 0, lift: 0, nod: 0.12, reach: -1.15, spread: 0.12 },
  turn: { lean: 0.16, lift: 0.03, nod: 0.18, reach: -1.4, spread: 0.1 },
  throw: { lean: 0.24, lift: 0.05, nod: 0.2, reach: -2, spread: 0.05 },
  cheer: { lean: -0.05, lift: 0.1, nod: -0.12, reach: -2.8, spread: 0.32 },
  shock: { lean: -0.24, lift: 0, nod: -0.2, reach: -0.5, spread: 0.7 },
  sleep: { lean: 0.12, lift: -0.04, nod: 0.5, reach: -0.6, spread: 0.08 },
};

export function castFigure(k: Kit, character: number): Figure {
  const { root, parts } = candidate(k, character, 0, true);
  const { body, head, arms, gaze } = parts;
  // Ohne Stuhl hat die Figur aus Cast.ts keine Beine.
  const legs = new T.Group();
  for (const s of [-1, 1]) {
    k.ball(legs, ink, s * 0.2, 0.97, 0.3, 0.17, 0.15, 0.34);
    k.tube(legs, ink, s * 0.2, 0.7, 0.52, 0.12, 0.5, 0.13, 10);
    k.ball(legs, "#fff6e6", s * 0.2, 0.44, 0.6, 0.16, 0.1, 0.24);
  }
  root.add(k.batch(legs));
  root.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshLambertMaterial) o.castShadow = o.receiveShadow = true;
  });

  const now = { ...stances.idle, look: 0 };
  return {
    root,
    update(t, dt, { mood, look, moving }) {
      const own = t + character * 1.7; // nicht alle im Gleichtakt
      const wave = (speed: number) => (moving ? Math.sin(own * speed) : 0);
      const pull = moving ? 1 - Math.exp(-dt * (mood === "throw" ? 22 : 9)) : 1;
      const wanted = { ...stances[mood], look: mood === "sleep" ? 0 : look };
      for (const key of Object.keys(now) as (keyof typeof now)[]) now[key] += (wanted[key] - now[key]) * pull;
      const jump = mood === "cheer" ? Math.abs(wave(5.5)) * 0.16 : 0;
      body.position.y = now.lift + jump + 0.012 * wave(2.1);
      body.rotation.x = now.lean;
      head.position.y = 2.112 + 0.016 * wave(2.3);
      head.rotation.set(now.nod, now.look + (mood === "shock" ? 0.35 * wave(16) : 0.06 * wave(0.9)), 0.04 * wave(1.1));
      gaze.scale.y = mood === "sleep" || (moving && own % 4.3 < 0.14) ? 0.12 : 1;
      arms.forEach((arm, i) => {
        // Geworfen wird nur mit der rechten Hand.
        const reach = mood === "throw" && i === 0 ? stances.idle.reach : now.reach;
        arm.rotation.set(reach, 0, (i ? 1 : -1) * (now.spread + (mood === "cheer" ? 0.18 * wave(12) : 0)));
      });
    },
  };
}
