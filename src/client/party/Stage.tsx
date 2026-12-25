// Ebbe & Flut: Canvas mit Lebenszyklus über useScene. Die Schilder rendert React, die Szene schiebt sie nur.
import { useRef } from "react";
import type { PartyView } from "../../shared/party.ts";
import { useScene } from "../three/useScene.ts";
import { Island } from "./Island.tsx";
import { seatStyle } from "./parts.tsx";

export function Stage({ game }: { game: PartyView }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const latest = useRef(game);
  latest.current = game;
  const mode = useScene(
    canvas,
    () =>
      import("./scene/scene.ts").then(
        ({ mount }) =>
          (el: HTMLCanvasElement) =>
            mount(el, layer.current!, () => latest.current),
      ),
    "Ebbe & Flut",
  );
  return (
    <div className="mp-stage" data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={layer} className="mp-tags" aria-hidden="true" hidden={game.phase === "finished"}>
        {game.seats.map((s) => (
          <div key={s.seat} className="mp-tag" data-seat={s.seat} data-active={s.seat === game.active || undefined} style={seatStyle(s.seat)}>
            {s.name}
          </div>
        ))}
        {/* Restliche Schritte über der laufenden Figur, die Zahl setzt die Szene. */}
        <div className="mp-steps" />
      </div>
      {mode === "fallback" && <Island game={game} />}
    </div>
  );
}
