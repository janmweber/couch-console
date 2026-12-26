// Monopoly: Spielfiguren mit Sockelring in Platzfarbe: die Figur aus `studio/Cast.ts`, ein eigenes Modell oder ein
// Bild-Aufsteller. Alle liefern dieselbe Form, die Szene kennt den Typ danach nicht mehr.
import * as T from "three";
import type { Kit } from "../../hunt/models.ts";
import { candidate, runningLegs } from "../../studio/Cast.ts";
import { copyModel } from "./models.ts";
import { figureUnit, tokenSize, type TokenAsset } from "./resources.ts";
import { createStandee } from "./standee.ts";

export type TokenPose = {
  mood: "idle" | "hop" | "cheer" | "jail" | "broke";
  hop: number; // 0..1, wie weit über dem Boden
  squash: number; // 0..1, Stauchen bei Absprung und Landung
  yaw: number; // Blickrichtung auf dem Brett
  active: boolean;
  online: boolean;
  moving: boolean;
};
export type TokenFigure = { root: T.Object3D; update(t: number, dt: number, pose: TokenPose): void };
// Was auf dem Sockel steht. `move` bewegt nur, was über Hüpfen und Umfallen hinausgeht.
type Doll = { root: T.Object3D; phase: number; turn?: (yaw: number) => number; move(own: number, pose: TokenPose): void };

const ink = "#1d1a2c";
const plinth = 0.16; // Sockelhöhe in Figurenmaß

const sway = (own: number, speed: number, moving: boolean) => (moving ? Math.sin(own * speed) : 0);

// Kopf der Spielerfigur als Muster für die Besitzstreifen, bei jeder Figurenart derselbe wie auf den Spielerkarten.
export function headOf(k: Kit, character: number, seat: number): T.Object3D {
  const fig = candidate(k, character, 0, true, { seat, compact: true, hideSlots: ["back", "neck"] });
  const head = fig.parts.head.removeFromParent();
  head.position.set(0, 0, 0);
  // Die übrigen Geometrien gehören zum verworfenen Körper, das Material bleibt im Kit.
  fig.root.traverse((part) => {
    if (part instanceof T.Mesh) part.geometry.dispose();
  });
  return head;
}

export function createToken(k: Kit, character: number, seat: number, color: string, asset?: TokenAsset): TokenFigure {
  if (!asset) return stand(k, color, castDoll(k, character, seat, color));
  if (asset.type === "glb") return stand(k, color, rigidDoll(copyModel(asset.root), character), asset.base);
  const cut = createStandee(asset.cutout, asset.height, tokenSize.width, 0.06 / figureUnit);
  // Ein Aufsteller zeigt nie nur seine Kante: Er dreht sich höchstens halb in die Zugrichtung.
  return stand(k, color, { ...rigidDoll(cut, character), turn: (yaw) => 0.6 * Math.sin(yaw) });
}

// Sockel, Ring und alles, was jede Figur gleich macht. Maße in Figurenmaß, die Szene skaliert die ganze Figur.
function stand(k: Kit, color: string, { root: body, phase, turn, move }: Doll, based = true): TokenFigure {
  const floor = based ? plinth : 0;
  const doll = new T.Group();
  doll.add(body);
  doll.position.y = floor;
  const root = new T.Group();
  root.add(doll);
  // Ohne `toneMapped: false` verblasst die Platzfarbe unter ACES.
  const paint = new T.MeshBasicMaterial({ color, toneMapped: false });
  const ring = new T.Mesh(new T.TorusGeometry(0.72, 0.1, 10, 40).rotateX(Math.PI / 2), paint);
  ring.position.y = 0.09;
  ring.visible = based;
  root.add(ring);
  if (based) {
    const base = new T.Group();
    k.tube(base, "#2c2539", 0, plinth / 2, 0, 0.72, plinth, 0.66, 28);
    k.batch(base).traverse((o) => (o.castShadow = o.receiveShadow = true));
    root.add(base);
  }

  const bright = new T.Color(color);
  const dull = new T.Color("#8b8798");
  let gone = 0; // 0 steht, 1 ist nach dem Bankrott verschwunden
  return {
    root,
    update(t, dt, pose) {
      const { mood, hop, squash, yaw, active, online, moving } = pose;
      const own = t + phase * 1.7; // nicht alle im Gleichtakt
      const jump = mood === "cheer" && moving ? Math.abs(Math.sin(own * 5.5)) * 0.5 : 0;
      root.rotation.y = turn ? turn(yaw) : yaw;
      paint.color.copy(online ? bright : dull);
      ring.scale.setScalar(active ? 1.12 + 0.08 * sway(t, 5, moving) : 1);
      gone = moving ? Math.min(1, gone + (mood === "broke" ? dt / 1.2 : -dt)) : Number(mood === "broke");
      gone = Math.max(0, gone);
      root.visible = gone < 1;
      doll.position.y = floor + jump;
      doll.rotation.x = -1.4 * gone;
      doll.scale.set(1 + 0.12 * squash, 1 - 0.2 * squash + 0.06 * hop, 1 + 0.12 * squash);
      root.scale.y = root.scale.x * (1 - gone * 0.9);
      move(own, pose);
    },
  };
}

// Die couch-console-Figur mit Armen, Kopf und Beinen
function castDoll(k: Kit, character: number, seat: number, color: string): Doll {
  const fig = candidate(k, character, 0, true, { seat });
  const { root, parts } = fig;
  const { body, head, arms, gaze } = parts;
  // Ohne Stuhl hat die Figur aus Cast.ts keine Beine.
  const legs = runningLegs(k, fig, ink, color, "sport");
  root.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshLambertMaterial) o.castShadow = o.receiveShadow = true;
  });
  return {
    root,
    phase: character,
    move(own, { mood, hop, moving }) {
      const wave = (speed: number) => sway(own, speed, moving);
      body.position.y = 0.014 * wave(2.2);
      head.position.y = 2.112 + 0.018 * wave(2.3);
      head.rotation.set(mood === "jail" ? 0.28 : 0, 0.12 * wave(0.9), 0.05 * wave(1.1));
      gaze.scale.y = moving && own % 4.3 < 0.14 ? 0.12 : 1;
      legs.forEach((leg, i) => (leg.rotation.x = (i ? 0.7 : -0.9) * hop));
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        if (mood === "cheer") arm.rotation.set(-2.75, 0, side * (0.25 + 0.2 * wave(12)));
        else if (mood === "jail") arm.rotation.set(-1.45, 0, side * 0.1);
        else arm.rotation.set(-0.15 - 1.3 * hop, 0, side * (0.2 + 0.9 * hop + 0.04 * wave(1.7)));
      });
    },
  };
}

// Modell oder Aufsteller: dieselben Stimmungen durch Strecken, Kippen und Drehen der ganzen Figur
function rigidDoll(body: T.Object3D, phase: number): Doll {
  const root = new T.Group();
  root.add(body);
  return {
    root,
    phase,
    move(own, { mood, hop, moving }) {
      const wave = (speed: number) => sway(own, speed, moving);
      const cheer = mood === "cheer";
      root.rotation.set(
        0.2 * hop + (mood === "jail" ? 0.16 : 0),
        cheer ? 0.5 * wave(3.1) : 0.05 * wave(0.8),
        cheer ? 0.14 * wave(9) : 0.025 * wave(1.4),
      );
      root.scale.y = 1 + 0.012 * wave(2.2) + 0.1 * hop - (mood === "jail" ? 0.06 : 0);
    },
  };
}
