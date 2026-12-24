// Eisschollen-Arena: 3D-Bühne mit Lebenszyklus über useScene. Ohne WebGL oder nach verlorenem Kontext übernimmt die
// 2D-Aufsicht aus Plan.tsx mit derselben Interpolation.
import { useLayoutEffect, useRef, useState } from "react";
import type { IceTvView } from "../../shared/ice.ts";
import { useScene } from "../three/useScene.ts";
import { createMotion } from "./motion.ts";
import { Plan } from "./Plan.tsx";

export default function Stage({ game }: { game: IceTvView }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const latest = useRef(game);
  latest.current = game;
  const [motion] = useState(createMotion);
  useLayoutEffect(() => motion.push(game, performance.now()), [game]);
  const mode = useScene(
    canvas,
    () =>
      import("./scene/scene.ts").then(
        ({ mount }) =>
          (el: HTMLCanvasElement) =>
            mount(el, () => latest.current, motion, layer.current!),
      ),
    "Eisschollen-Arena",
  );
  return (
    <div className="ic-stage" data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={layer} className="ic-anchors" aria-hidden="true" />
      {mode === "fallback" && <Plan seats={game.seats} read={() => latest.current} motion={motion} />}
    </div>
  );
}
