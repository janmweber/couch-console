// Heiße Kartoffel: Figur aus Cast.ts mit Beinen, Schatten, Platzring und Posen.
import * as T from "three";
import type { Kit } from "../../hunt/models.ts";
import { candidate } from "../../studio/Cast.ts";
import type { Heat } from "../../../shared/potato.ts";
import { fidgets, smooth, type Spot } from "../motion.ts";

const scale = 0.7,
  ink = "#1d1a2c";
export const figureHeight = 3 * scale;
const hand = { up: 1.14, out: 0.6 }; // Höhe und Abstand der Hände vor dem Körper

export type Pose = {
  t: number; // durchlaufende Zeit in s
  dt: number;
  moving: boolean;
  turn: number;
  holding: boolean;
  heat: Heat; // zählt nur, wenn die Figur die Kartoffel hält
  reach: number; // 0..1, Arme zum Fangen strecken
  hop: number; // 0..1
  duck: number; // 0..1, vor der Explosion wegducken
  cheer: boolean;
  fallen?: number; // s seit der Explosion, wenn es diese Figur erwischt hat
};

export function potatoFigure(k: Kit, character: number, color: string, spot: Spot, shade: T.Texture, soot: T.Material) {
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
  fig.root.scale.setScalar(scale);
  const tilt = new T.Group(); // kippt um die Füße
  tilt.add(fig.root);
  const root = new T.Group();
  root.position.set(spot.x, 0, spot.z);
  root.add(tilt);

  const flat = (geometry: T.BufferGeometry, options: T.MeshBasicMaterialParameters, y: number) => {
    const mesh = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...options }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    root.add(mesh);
    return mesh;
  };
  flat(new T.PlaneGeometry(1.9, 1.9), { map: shade, opacity: 0.4 }, 0.03);
  const scorch = flat(new T.PlaneGeometry(3.4, 2.8), { map: shade, color: "#6a5a52", opacity: 0 }, 0.028);
  const ring = flat(new T.RingGeometry(0.62, 0.76, 48), { color }, 0.035);

  fig.root.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshLambertMaterial) o.castShadow = o.receiveShadow = true;
  });

  let sooty = false;
  let turn = 0;
  let sway = 0, // -1..1, in welcher Hand die Kartoffel gerade liegt
    toss = 0; // Höhe zwischen den Händen in m
  return {
    root,
    // Wo die Kartoffel in den Händen liegt.
    hand(out: T.Vector3) {
      const side = sway * 0.2;
      return out.set(
        spot.x + Math.sin(turn) * hand.out + Math.cos(turn) * side,
        hand.up + toss,
        spot.z + Math.cos(turn) * hand.out - Math.sin(turn) * side,
      );
    },
    update({ t, dt, moving, turn: wanted, holding, heat, reach, hop, duck, cheer, fallen }: Pose) {
      turn += (wanted - turn) * (moving ? 1 - Math.exp(-dt * 9) : 1);
      const down = fallen !== undefined;
      if (down && !sooty) {
        sooty = true;
        fig.root.traverse((o) => {
          if (o instanceof T.Mesh && o.material instanceof T.MeshLambertMaterial) o.material = soot;
        });
        ring.material.color.set("#8c8078");
        scorch.material.opacity = 0.9;
      }
      const own = t + spot.x; // nicht alle im Gleichtakt
      const fidget = fidgets[holding ? heat : 0];
      const shake = moving ? fidget.shake : 0;
      const tread = moving ? fidget.step : 0;
      const juggle = moving && holding ? fidget.juggle : 0;
      sway = juggle * Math.sin(t * fidget.rate);
      toss = 0.16 * juggle * Math.cos(t * fidget.rate) ** 2;
      ring.scale.setScalar(holding ? 1.14 + (moving ? 0.07 * Math.sin(t * 5) : 0) : 1);
      const jump = cheer && moving ? Math.abs(Math.sin(own * 6)) * 0.35 : hop * 0.35;
      root.rotation.y = down ? 0 : turn;
      // Umfallen, kurz liegen, dann hinsetzen: Beine nach vorn, Körper tiefer.
      const sit = down ? smooth((fallen - 1.5) / 0.6) : 0;
      const lying = down ? smooth(fallen / 0.35) * (1 - sit) : 0;
      tilt.position.y = jump - 0.5 * sit + tread * 0.05 * Math.abs(Math.sin(t * fidget.rate));
      tilt.rotation.set(-1.35 * lying - 0.15 * sit + 0.22 * duck, 0, Math.sin(t * 24) * 0.05 * shake + Math.sin(t * fidget.rate) * 0.06 * tread);
      tilt.scale.y = 1 - 0.24 * duck;
      body.position.y = moving ? 0.014 * Math.sin(own * 2.2) : 0;
      head.position.y = 2.112 + (moving ? 0.016 * Math.sin(own * 2.3) : 0);
      head.rotation.set(holding ? 0.16 : 0, 0, moving ? 0.04 * Math.sin(own) + Math.sin(t * 19) * 0.06 * shake : 0);
      // Wer umfällt, kneift die Augen zu und blinzelt sich dann wieder wach.
      const blink = moving && own % (down ? 1.7 : 4.3) < 0.14;
      gaze.scale.y = duck > 0.3 || lying > 0.3 || blink ? 0.12 : 1;
      legs.forEach((leg, i) => {
        const lift = Math.max(0, Math.sin(t * fidget.rate + i * Math.PI));
        leg.rotation.x = -1.4 * sit - 0.75 * tread * lift + jump * 0.8;
      });
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        if (down) arm.rotation.set(-0.3, 0, side * (0.35 + 0.95 * lying));
        else if (duck > 0) arm.rotation.set(-0.15 - 2.5 * duck, 0, -side * 0.35 * duck);
        else if (cheer) arm.rotation.set(-2.75, 0, side * (0.25 + (moving ? 0.2 * Math.sin(own * 13) : 0)));
        else if (holding) arm.rotation.set(-1.25 + 0.22 * side * sway, 0, -side * 0.2);
        else arm.rotation.set(-0.15 - 1.35 * reach, 0, side * (0.22 - 0.3 * reach));
      });
    },
  };
}
