// Augen auf!: Figuren aus Cast.ts mit Beinen, Hut und dem, was sie in den Händen halten.
import * as T from "three";
import type { EyesActKind, EyesActor, EyesSet } from "../../../shared/eyes.ts";
import type { Kit } from "../../hunt/models.ts";
import { candidate } from "../../studio/Cast.ts";
import { ease, type Pose } from "../timeline.ts";
import { breakable, buildWear, runaway } from "./Props.ts";

export const scale = 0.62;
const ink = "#1d1a2c";

// `act`: was diese Figur in der Szene anstellt, davon hängt ab, was sie in den Händen hält.
export function buildActor(k: Kit, set: EyesSet, actor: EyesActor, act?: EyesActKind) {
  const fig = candidate(k, actor.who, 0, true);
  const { body, head, arms, gaze } = fig.parts;
  const legs = [-1, 1].map((side) => {
    const leg = new T.Group();
    k.tube(leg, ink, 0, -0.42, 0, 0.12, 0.84, 0.13, 8);
    k.ball(leg, ink, 0, -0.82, 0.07, 0.16, 0.09, 0.24);
    k.batch(leg);
    leg.position.set(side * 0.19, 0.9, 0);
    fig.root.add(leg);
    return leg;
  });
  if (actor.wears) head.add(buildWear(k, actor.wears));
  fig.root.scale.setScalar(scale);
  const root = new T.Group();
  root.add(fig.root);

  const balls = (act === "juggle" ? [0, 1, 2] : []).map((i) => {
    const g = new T.Group();
    k.ball(g, ["#ff8a3c", "#19b3a6", "#ff7fb0"][i], 0, 0, 0, 0.155);
    k.batch(g);
    g.visible = false;
    fig.root.add(g);
    return g;
  });
  const { whole: dish, pieces: shards } = act === "drop" ? breakable(k, set) : { whole: undefined, pieces: [] };
  if (dish) fig.root.add(dish);
  for (const s of shards) root.add(s);
  const balloon = act === "release" ? runaway(k) : undefined;
  if (balloon) root.add(balloon);

  return {
    root,
    height: (actor.wears ? 3.5 : 3) * scale,
    // `idle`: durchlaufende Uhr für Atmen und Blinzeln, unabhängig von der Szenenzeit.
    update(pose: Pose, idle: number, moving: boolean) {
      const own = idle + actor.who * 1.7;
      const wobble = moving ? Math.sin(own * 2.2) : 0;
      root.position.set(pose.x, 0, pose.z);
      fig.root.position.y = pose.hop;
      fig.root.rotation.set(pose.lean, pose.yaw, 0);
      body.position.y = 0.014 * wobble;
      head.position.y = 2.112 + 0.016 * wobble;
      // Beim Jonglieren geht der Blick nach oben zu den Bällen.
      head.rotation.set(-0.16 * (pose.juggling?.size ?? 0), moving ? 0.12 * Math.sin(own * 0.9) : 0, moving ? 0.03 * Math.sin(own) : 0);
      gaze.scale.y = moving && own % 4.3 > 4.16 ? 0.12 : 1;
      const step = Math.sin(pose.stride * 5.2);
      legs.forEach((leg, i) => (leg.rotation.x = pose.stride ? (i ? -1 : 1) * 0.75 * step : 0));
      arms.forEach((arm, i) => arm.rotation.set(pose.arms[i][0], 0, pose.arms[i][1]));

      const { act } = pose;
      balls.forEach((ball, i) => {
        const { juggling } = pose;
        ball.visible = !!juggling && juggling.size > 0.02;
        if (!ball.visible) return;
        ball.position.set(...juggling!.balls[i]);
        ball.scale.setScalar(juggling!.size);
      });
      if (balloon) {
        const t = act?.k ?? 0;
        balloon.visible = t > 0.04 && t < 1;
        // Erst wächst er vor dem Mund, dann schwebt er kurz über dem Kopf und ist auf und davon.
        const size = 0.12 + 0.88 * ease((t - 0.04) / 0.28);
        const lift = ease((t - 0.32) / 0.08);
        const flight = Math.max(0, (t - 0.42) / 0.58);
        balloon.scale.setScalar(size * scale);
        balloon.position.set(
          0.25 * Math.sin(flight * 9) * flight,
          (1.98 + 0.12 * size) * scale + 0.75 * lift + 6.5 * flight ** 1.6,
          (1 - lift) * (0.6 + 0.42 * size) * scale,
        );
        balloon.rotation.z = 0.14 * Math.sin(flight * 14);
      }
      if (!dish || act?.kind !== "drop") return;
      const held = act.k < 0.3;
      const fall = Math.min(1, Math.max(0, (act.k - 0.3) / 0.16));
      dish.visible = fall < 1;
      dish.position.set(0, 1.32 * (1 - fall * fall) + 0.05, 0.72 + 0.25 * fall);
      dish.rotation.set(held ? 0.12 * Math.sin(act.k * 80) : fall * 1.1, 0, held ? 0.16 * Math.sin(act.k * 65) : fall * 0.6);
      const burst = Math.min(1, Math.max(0, (act.k - 0.46) / 0.2));
      shards.forEach((s, i) => {
        s.visible = burst > 0;
        const a = (i / shards.length) * 2 * Math.PI + 0.4;
        const r = (0.25 + (i % 3) * 0.1) * burst;
        s.position.set(Math.cos(a) * r, 0.03 + 0.45 * Math.sin(Math.PI * burst), 0.62 + Math.sin(a) * r * 0.7);
        s.rotation.set(0, a * 2, (1 - burst) * 4);
      });
    },
  };
}
export type Actor = ReturnType<typeof buildActor>;
