// Augen auf!: Figuren aus Cast.ts mit Beinen, Hut und dem, was sie in den Händen halten.
import * as T from "three";
import type { EyesActor } from "../../../shared/eyes.ts";
import type { Kit } from "../../hunt/models.ts";
import { candidate } from "../../studio/Cast.ts";
import type { Pose } from "../timeline.ts";
import { buildWear, plate, shard } from "./Props.ts";

export const scale = 0.62;
const ink = "#1d1a2c";

export function buildActor(k: Kit, actor: EyesActor, drops: boolean) {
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

  const balls = [0, 1, 2].map((i) => {
    const g = new T.Group();
    k.ball(g, ["#ff8a3c", "#19b3a6", "#ff7fb0"][i], 0, 0, 0, 0.15);
    k.batch(g);
    g.visible = false;
    fig.root.add(g);
    return g;
  });
  const dish = drops ? plate(k) : undefined;
  const shards = drops ? Array.from({ length: 7 }, (_, i) => shard(k, i)) : [];
  if (dish) fig.root.add(dish);
  for (const s of shards) root.add(s);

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
      head.rotation.set(0, moving ? 0.12 * Math.sin(own * 0.9) : 0, moving ? 0.03 * Math.sin(own) : 0);
      gaze.scale.y = moving && own % 4.3 > 4.16 ? 0.12 : 1;
      const step = Math.sin(pose.stride * 5.2);
      legs.forEach((leg, i) => (leg.rotation.x = pose.stride ? (i ? -1 : 1) * 0.75 * step : 0));
      arms.forEach((arm, i) => arm.rotation.set(pose.arms[i][0], 0, pose.arms[i][1]));

      const { act } = pose;
      balls.forEach((ball, i) => {
        ball.visible = act?.kind === "juggle" && act.k > 0 && act.k < 1;
        if (!ball.visible) return;
        const phase = (act!.k * 5 + i / 3) % 1;
        ball.position.set(0.42 * Math.cos(phase * 2 * Math.PI), 1.75 + 1.75 * Math.sin(phase * Math.PI), 0.75);
      });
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
