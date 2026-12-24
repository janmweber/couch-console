// Eisschollen-Arena: 3D-Bühne mit Lebenszyklus über useScene. Ohne WebGL läuft das Spiel mit HUD und Hinweis weiter;
// die 2D-Aufsicht folgt mit Meilenstein 3.
import { useLayoutEffect, useRef, useState } from "react";
import type { IceTvView } from "../../shared/ice.ts";
import { useScene } from "../three/useScene.ts";
import { createMotion } from "./motion.ts";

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
      {mode === "fallback" && (
        <p className="ic-flat" role="status">
          Dieser Browser zeigt gerade kein 3D-Bild. Die Runde läuft weiter, Punkte und Status stehen rechts.
        </p>
      )}
    </div>
  );
}
