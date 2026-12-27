// UNO: Figuren am Tisch: die eigene Figur aus `studio/Cast.ts`, ein eigenes Modell oder ein Bild-Aufsteller. `update` ist für
// alle gleich, die Szene kennt den Typ danach nicht mehr (Spec 2.5).
import * as T from "three";
import { isLit, type Kit } from "../../hunt/models.ts";
import { copyModel } from "../../monopoly/scene/models.ts";
import { createStandee } from "../../monopoly/scene/standee.ts";
import { candidate } from "../../studio/Cast.ts";
import { sitHeight } from "../layout.ts";
import { tokenSize, type TokenAsset } from "./resources.ts";

export type Mood = "idle" | "turn" | "throw" | "cheer" | "shock" | "sleep";
export type FigurePose = { mood: Mood; look: number; moving: boolean }; // look: Blickwinkel zur Person am Zug
export type Figure = {
  root: T.Object3D;
  turn(yaw: number): number; // Drehung am Platz; ein Aufsteller zeigt nie nur seine Kante
  update(t: number, dt: number, pose: FigurePose): void;
};

export function createFigure(k: Kit, character: number, seat: number, color: string, asset?: TokenAsset): Figure {
  if (!asset) return castFigure(k, character, seat);
  if (asset.type === "glb") return rigidFigure(copyModel(asset.root), character);
  // Der Aufsteller steckt in einem Sockel in Platzfarbe.
  const body = new T.Group();
  const plinth = 0.12;
  const cut = createStandee(asset.cutout, asset.height - plinth, tokenSize.width, 0.09);
  cut.position.y = plinth;
  const base = new T.Group();
  k.tube(base, color, 0, plinth / 2, 0, 0.42, plinth, 0.36, 28);
  k.tube(base, "#fff6e6", 0, plinth + 0.008, 0, 0.35, 0.016, 0.35, 28);
  k.batch(base).traverse((o) => (o.castShadow = o.receiveShadow = true));
  body.add(cut, base);
  return { ...rigidFigure(body, character), turn: (yaw) => 0.55 * Math.sin(yaw) };
}

const pullOf = (mood: Mood, dt: number, moving: boolean) => (moving ? 1 - Math.exp(-dt * (mood === "throw" ? 22 : 9)) : 1);
// Weiche Übergänge zwischen zwei Haltungen
function approach<J extends Record<string, number>>(now: J, wanted: J, pull: number) {
  for (const key of Object.keys(now) as (keyof J)[]) now[key] = (now[key] + (wanted[key] - now[key]) * pull) as J[keyof J];
}

// ---------- Die eigene couch-console-Figur ----------

const ink = "#1d1a2c";
type Joints = { lean: number; lift: number; nod: number; reach: number; spread: number; eyes: number };
const stances: Record<Mood, Joints> = {
  idle: { lean: 0, lift: 0, nod: 0.12, reach: -1.15, spread: 0.12, eyes: 1 },
  turn: { lean: 0.2, lift: 0.04, nod: 0.16, reach: -1.45, spread: 0.1, eyes: 1.08 },
  throw: { lean: 0.28, lift: 0.06, nod: 0.2, reach: -2, spread: 0.05, eyes: 1 },
  cheer: { lean: -0.06, lift: 0.1, nod: -0.14, reach: -2.8, spread: 0.32, eyes: 1 },
  shock: { lean: -0.26, lift: 0.02, nod: -0.16, reach: -0.5, spread: 0.75, eyes: 1.35 },
  sleep: { lean: 0.12, lift: -0.04, nod: 0.5, reach: -0.6, spread: 0.08, eyes: 0.12 },
};

function castFigure(k: Kit, character: number, seat: number): Figure {
  // Der Tisch verdeckt die Hüfte.
  const { root, parts, legs: mii } = candidate(k, character, 0, true, { seat, compact: true, hipsHidden: true });
  const { body, head, arms, gaze } = parts;
  // Ohne Stuhl hat die Figur aus Cast.ts keine Beine.
  const legs = new T.Group();
  const pants = mii?.pants ?? ink;
  for (const s of [-1, 1]) {
    k.ball(legs, pants, s * 0.2, 0.97, 0.3, 0.17, 0.15, 0.34);
    k.tube(legs, pants, s * 0.2, 0.7, 0.52, 0.12, 0.5, 0.13, 10);
    k.ball(legs, mii?.shoes ?? "#fff6e6", s * 0.2, 0.44, 0.6, 0.16, 0.1, 0.24);
  }
  root.add(k.batch(legs));
  root.traverse((o) => {
    if (o instanceof T.Mesh && isLit(o.material)) o.castShadow = o.receiveShadow = true;
  });

  const now = { ...stances.idle, look: 0 };
  return {
    root,
    turn: (yaw) => yaw,
    update(t, dt, { mood, look, moving }) {
      const own = t + character * 1.7; // nicht alle im Gleichtakt
      const wave = (speed: number) => (moving ? Math.sin(own * speed) : 0);
      approach(now, { ...stances[mood], look: mood === "sleep" ? 0 : look }, pullOf(mood, dt, moving));
      const jump = mood === "cheer" ? Math.abs(wave(5.5)) * 0.18 : 0;
      body.position.y = now.lift + jump + 0.012 * wave(2.1);
      body.rotation.set(now.lean + (mood === "turn" ? 0.025 * wave(3.2) : 0), 0, mood === "cheer" ? 0.07 * wave(5.5) : 0);
      head.position.y = 2.112 + 0.016 * wave(2.3);
      // Kopfschütteln bei Strafen
      head.rotation.set(now.nod, now.look + (mood === "shock" ? 0.4 * wave(15) : 0.06 * wave(0.9)), 0.04 * wave(1.1));
      gaze.scale.y = moving && mood !== "shock" && own % 4.3 < 0.14 ? 0.12 : now.eyes;
      arms.forEach((arm, i) => {
        // Geworfen wird nur mit der rechten Hand.
        const reach = mood === "throw" && i === 0 ? stances.idle.reach : now.reach;
        arm.rotation.set(reach, 0, (i ? 1 : -1) * (now.spread + (mood === "cheer" ? 0.18 * wave(12) : 0)));
      });
    },
  };
}

// ---------- Modell oder Aufsteller ----------

// Dieselben Stimmungen durch Kippen, Strecken und Drehen der ganzen Figur
type Tilt = { lean: number; side: number; tall: number };
const tilts: Record<Mood, Tilt> = {
  idle: { lean: 0, side: 0, tall: 1 },
  turn: { lean: 0.17, side: 0, tall: 1.03 },
  throw: { lean: 0.32, side: 0, tall: 1.06 },
  cheer: { lean: -0.06, side: 0, tall: 1.06 },
  shock: { lean: -0.24, side: 0, tall: 0.93 },
  sleep: { lean: 0.1, side: 0.14, tall: 0.94 },
};

function rigidFigure(body: T.Object3D, phase: number): Figure {
  const root = new T.Group();
  const doll = new T.Group();
  doll.position.y = sitHeight;
  doll.add(body);
  root.add(doll);
  const now = { ...tilts.idle, look: 0 };
  return {
    root,
    turn: (yaw) => yaw,
    update(t, dt, { mood, look, moving }) {
      const own = t + phase * 1.7;
      const wave = (speed: number) => (moving ? Math.sin(own * speed) : 0);
      approach(now, { ...tilts[mood], look: mood === "sleep" ? 0 : 0.4 * look }, pullOf(mood, dt, moving));
      const cheer = mood === "cheer";
      const shake = mood === "shock" ? 0.28 * wave(15) : cheer ? 0.4 * wave(3.1) : 0.04 * wave(0.8);
      doll.position.y = sitHeight + (cheer ? Math.abs(wave(5.5)) * 0.24 : 0);
      doll.rotation.set(now.lean, now.look + shake, now.side + (cheer ? 0.13 * wave(9) : 0.02 * wave(1.4)));
      const breath = now.tall + 0.01 * wave(2.2);
      doll.scale.set(1 / Math.sqrt(breath), breath, 1 / Math.sqrt(breath));
    },
  };
}
