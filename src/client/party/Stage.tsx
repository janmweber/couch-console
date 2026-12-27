// Ebbe & Flut: Canvas mit Lebenszyklus über useScene. Die Schilder rendert React, die Szene schiebt sie nur.
import { useEffect, useRef, useState } from "react";
import type { BoardId, PartyView } from "../../shared/party.ts";
import { useScene } from "../three/useScene.ts";
import { BoardMap } from "./BoardMap.tsx";
import { seatStyle, gameTitle, TowerSign } from "./parts.tsx";
import type { CreateStage } from "./scene/stage.ts";

// Jedes Brett bringt seine eigene Kulisse mit. Geladen wird nur die gewählte.
const sceneries: Record<BoardId, () => Promise<{ createStage: CreateStage }>> = {
  island: () => import("./scene/island/World.ts"),
  volcano: () => import("./scene/volcano/World.ts"),
  harbor: () => import("./scene/harbor/World.ts"),
};
export const loadScene = (board: BoardId) => Promise.all([import("./scene/scene.ts"), sceneries[board]()]);

// built: Der Server wartet mit Runde 1, bis das erste Bild steht oder der 2D-Ersatz übernommen hat.
export function Stage({ game, online, built }: { game: PartyView; online: boolean; built: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const latest = useRef(game);
  latest.current = game;
  const [painted, setPainted] = useState(false);
  const mode = useScene(
    canvas,
    () =>
      loadScene(game.board.id).then(
        ([{ mount }, { createStage }]) =>
          (el, looks) =>
            mount(el, layer.current!, () => latest.current, createStage, looks, () => setPainted(true)),
      ),
    gameTitle,
  );
  const standing = painted || mode === "fallback";
  // Auch nach dem Neuladen oder Wiederverbinden des Fernsehers noch einmal melden.
  useEffect(() => {
    if (standing && online && game.phase === "loading") built();
  }, [standing, online, game.phase, game.step]);
  return (
    <div className="mp-stage" data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={layer} className="mp-tags" aria-hidden="true" hidden={game.phase === "finished"}>
        {game.board.id === "harbor" && game.board.towers.map((t) => <TowerSign key={t.id} tower={t} />)}
        {game.seats.map((s) => (
          <div key={s.seat} className="mp-tag" data-seat={s.seat} data-active={s.seat === game.active || undefined} style={seatStyle(s.seat)}>
            {s.name}
          </div>
        ))}
        {/* Restliche Schritte über der laufenden Figur, die Zahl setzt die Szene. */}
        <div className="mp-steps" />
      </div>
      {mode === "fallback" && <BoardMap game={game} tv />}
    </div>
  );
}
