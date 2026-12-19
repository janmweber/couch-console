// Lampionjagd: 3D-Split-Screen am TV mit Lifecycle über useScene (Spec 3.6). Ohne WebGL oder bei verlorenem Kontext
// übernimmt der 2D-Fallback Radar.tsx.
import { useRef } from "react";
import type { HuntHostView } from "../../shared/hunt.ts";
import { useScene } from "../three/useScene.ts";
import { Radar } from "./Radar.tsx";

export default function TV({ game }: { game: HuntHostView }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(game);
  latest.current = game;
  const mode = useScene(
    canvas,
    () => import("./scene.ts").then(({ mount }) => (el: HTMLCanvasElement) => mount(el, () => latest.current)),
    "Lampionjagd",
  );
  return (
    <div className={"hu-view " + mode}>
      <canvas ref={canvas} className="hu-canvas" />
      {mode !== "ready" && <Radar game={game} />}
    </div>
  );
}
