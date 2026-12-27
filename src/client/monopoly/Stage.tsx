// Monopoly: Canvas mit Lebenszyklus über useScene. Ohne WebGL oder nach einem Kontextverlust übernimmt das 2D-Brett.
import { useEffect, useRef } from "react";
import type { MonopolyView } from "../../shared/monopoly.ts";
import { useScene } from "../three/useScene.ts";
import { Plan } from "./Plan.tsx";

export function Stage({ game }: { game: MonopolyView }) {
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
    "Monopoly",
  );
  return (
    <div className="mn-stage" data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      {mode === "loading" && (
        <p className="mn-hint" role="status">
          Die Stadt wird aufgebaut …
        </p>
      )}
      {mode === "fallback" && <Plan game={game} at={latest.current.at} />}
    </div>
  );
}
