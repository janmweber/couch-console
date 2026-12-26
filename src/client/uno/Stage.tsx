// UNO: Canvas mit Lebenszyklus über useScene. Ohne WebGL bleibt der Tisch leer, das HUD zeigt alles Spielwichtige.
import { useRef } from "react";
import type { UnoView } from "../../shared/uno.ts";
import { useScene } from "../three/useScene.ts";

export function Stage({ game }: { game: UnoView }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ game, at: performance.now() });
  if (latest.current.game !== game) latest.current = { game, at: performance.now() };
  const mode = useScene(
    canvas,
    () => import("./scene/scene.ts").then(({ prepare }) => prepare(game.edition.theme.plugin, () => latest.current)),
    "UNO",
  );
  return (
    <div className="un-stage" data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      {mode === "loading" && (
        <p className="un-hint" role="status">
          Der Tisch wird gedeckt …
        </p>
      )}
    </div>
  );
}
