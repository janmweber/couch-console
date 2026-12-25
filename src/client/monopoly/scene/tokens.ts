// Monopoly: Spielfiguren aus `studio/Cast.ts` mit Beinen und Sockelring in Platzfarbe. Alle Figurenarten liefern dieselbe
// Form, die Szene kennt den Typ danach nicht mehr.
import * as T from "three";
import type { Kit } from "../../hunt/models.ts";
import { candidate } from "../../studio/Cast.ts";

export type TokenPose = {
  mood: "idle" | "hop" | "cheer" | "jail" | "broke";
  hop: number; // 0..1, wie weit über dem Boden
  squash: number; // 0..1, Stauchen bei Absprung und Landung
  active: boolean;
  online: boolean;
  moving: boolean;
};
export type TokenFigure = {
  root: T.Object3D;
  head: T.Object3D; // Muster für die Besitzstreifen
  update(t: number, dt: number, pose: TokenPose): void;
};

const ink = "#1d1a2c";
const plinth = 0.16; // Sockelhöhe in Figurenmaß

// Maße in Figurenmaß, die Szene skaliert die ganze Figur.
export function castToken(k: Kit, character: number, color: string): TokenFigure {
  const fig = candidate(k, character, 0, true);
  const { body, head, arms, gaze } = fig.parts;
  // Ohne Stuhl hat die Figur aus Cast.ts keine Beine.
  const legs = [-1, 1].map((side) => {
    const leg = new T.Group();
    k.tube(leg, ink, 0, -0.42, 0, 0.12, 0.84, 0.13, 8);
    k.ball(leg, "#fff6e6", 0, -0.87, 0.08, 0.19, 0.06, 0.27);
    k.ball(leg, color, 0, -0.79, 0.08, 0.185, 0.115, 0.26);
    k.batch(leg);
    leg.position.set(side * 0.19, 0.9, 0);
    fig.root.add(leg);
    return leg;
  });
  const doll = new T.Group();
  doll.add(fig.root);
  doll.position.y = plinth;

  const root = new T.Group();
  const base = new T.Group();
  k.tube(base, "#2c2539", 0, plinth / 2, 0, 0.72, plinth, 0.66, 28);
  root.add(k.batch(base), doll);
  root.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshLambertMaterial) o.castShadow = o.receiveShadow = true;
  });
  // Ohne `toneMapped: false` verblasst die Platzfarbe unter ACES.
  const paint = new T.MeshBasicMaterial({ color, toneMapped: false });
  const ring = new T.Mesh(new T.TorusGeometry(0.72, 0.1, 10, 40).rotateX(Math.PI / 2), paint);
  ring.position.y = 0.09;
  root.add(ring);

  const bright = new T.Color(color);
  const dull = new T.Color("#8b8798");
  let gone = 0; // 0 steht, 1 ist nach dem Bankrott verschwunden
  return {
    root,
    head,
    update(t, dt, { mood, hop, squash, active, online, moving }) {
      const own = t + character * 1.7; // nicht alle im Gleichtakt
      const sway = (speed: number) => (moving ? Math.sin(own * speed) : 0);
      const cheer = mood === "cheer";
      const jump = cheer && moving ? Math.abs(Math.sin(own * 5.5)) * 0.5 : 0;
      paint.color.copy(online ? bright : dull);
      ring.scale.setScalar(active ? 1.12 + 0.08 * (moving ? Math.sin(t * 5) : 0) : 1);
      gone = moving ? Math.min(1, gone + (mood === "broke" ? dt / 1.2 : -dt)) : Number(mood === "broke");
      gone = Math.max(0, gone);
      root.visible = gone < 1;
      doll.position.y = plinth + jump;
      doll.rotation.x = -1.4 * gone;
      doll.scale.set(1 + 0.12 * squash, 1 - 0.2 * squash + 0.06 * hop, 1 + 0.12 * squash);
      root.scale.y = root.scale.x * (1 - gone * 0.9);
      body.position.y = 0.014 * sway(2.2);
      head.position.y = 2.112 + 0.018 * sway(2.3);
      head.rotation.set(mood === "jail" ? 0.28 : 0, 0.12 * sway(0.9), 0.05 * sway(1.1));
      gaze.scale.y = moving && own % 4.3 < 0.14 ? 0.12 : 1;
      legs.forEach((leg, i) => (leg.rotation.x = (i ? 0.7 : -0.9) * hop));
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        if (cheer) arm.rotation.set(-2.75, 0, side * (0.25 + 0.2 * sway(12)));
        else if (mood === "jail") arm.rotation.set(-1.45, 0, side * 0.1);
        else arm.rotation.set(-0.15 - 1.3 * hop, 0, side * (0.2 + 0.9 * hop + 0.04 * sway(1.7)));
      });
    },
  };
}
