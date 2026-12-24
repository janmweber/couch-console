// Spukvilla: 3D-Diorama am TV mit Lifecycle über useScene (Spec 3.3). Ohne WebGL oder bei verlorenem Kontext
// bleibt der 2D-Grundriss in TV-Größe mit Kegeln, Figuren, sichtbarem Geist und Blitz-Überblendung.
import { useRef } from "react";
import type { MansionPublic } from "../../shared/mansion.ts";
import { useScene } from "../three/useScene.ts";
import { Plan } from "./Plan.tsx";

export default function TV({ game }: { game: MansionPublic }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const latest = useRef(game);
  latest.current = game;
  const mode = useScene(
    canvas,
    () =>
      import("./scene.ts").then(
        ({ mount }) =>
          (el: HTMLCanvasElement) =>
            mount(el, () => latest.current, layer.current!),
      ),
    "Luigi's Ghost Mansion",
  );
  const done = game.phase === "result" || game.phase === "finished";
  return (
    <div className={"mv-stage " + mode}>
      <canvas ref={canvas} className="mv-canvas" />
      <div ref={layer} className="mv-anchors" aria-hidden />
      {mode !== "ready" && (
        <Plan
          map={game.map}
          hunters={game.hunters}
          ghost={game.ghost}
          flash={game.flash}
          packs={game.packs}
          events={game.events}
          tick={game.tick}
          scare={game.scare}
          reveal={done ? game.reveal : undefined}
          mode="tv"
          className="mv-fallback"
        />
      )}
    </div>
  );
}
