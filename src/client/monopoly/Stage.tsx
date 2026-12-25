// Monopoly: Canvas mit Lebenszyklus über useScene. Ohne 3D bleibt das HUD spielbar, das 2D-Brett folgt in Meilenstein 3.
import { useRef } from "react";
import type { MonopolyView } from "../../shared/monopoly.ts";
import { useScene } from "../three/useScene.ts";

export function Stage({ game }: { game: MonopolyView }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ game, at: performance.now() });
  if (latest.current.game !== game) latest.current = { game, at: performance.now() };
  const mode = useScene(
    canvas,
    () => import("./scene/scene.ts").then(({ prepare }) => prepare(game.edition.theme.plugin, () => latest.current)),
    "Monopoly",
  );
  return (
    <div className="mp-stage" data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      {mode === "loading" && (
        <p className="mp-hint" role="status">
          Die Stadt wird aufgebaut …
        </p>
      )}
      {mode === "fallback" && (
        <p className="mp-hint" role="status">
          Das 3D-Brett lässt sich hier nicht anzeigen. Gespielt wird trotzdem: Alles Wichtige steht auf den Karten.
        </p>
      )}
    </div>
  );
}
