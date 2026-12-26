// UNO: Canvas mit Lebenszyklus über useScene. Ohne WebGL oder nach einem Kontextverlust übernimmt der 2D-Tisch.
import { useEffect, useRef } from "react";
import type { UnoView } from "../../shared/uno.ts";
import { useScene } from "../three/useScene.ts";
import { Flat } from "./Flat.tsx";

export function Stage({ game }: { game: UnoView }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ game, at: performance.now() });
  if (latest.current.game !== game) latest.current = { game, at: performance.now() };
  // Bricht laufende Downloads ab, wenn das Spiel vor dem Aufbau der Szene verlassen wird.
  const leaving = useRef<AbortController>(undefined);
  useEffect(() => () => leaving.current?.abort(), []);
  const mode = useScene(
    canvas,
    () => {
      const { signal } = (leaving.current = new AbortController());
      return import("./scene/scene.ts").then(({ prepare }) => prepare(game.edition.theme.plugin, () => latest.current, signal));
    },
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
      {mode === "fallback" && <Flat game={game} />}
    </div>
  );
}
