// Heiße Kartoffel: Canvas mit Lebenszyklus über useScene. Die Namensschilder rendert React, die Szene schiebt sie nur.
import { useRef } from "react";
import type { PotatoView } from "../../shared/potato.ts";
import { BotTag } from "../BotTag.tsx";
import { useScene } from "../three/useScene.ts";
import { seatStyle } from "./parts.tsx";
import { Plan } from "./Plan.tsx";

export function Stage({ game }: { game: PotatoView }) {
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
    "Heiße Kartoffel",
  );
  return (
    <div className="pt-stage" data-scene={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      <div ref={layer} className="pt-tags" aria-hidden="true">
        {game.seats.map((s) => (
          <div key={s.seat} className="pt-tag" data-seat={s.seat} data-off={!s.online || undefined} data-out={game.out.includes(s.seat) || undefined} style={seatStyle(s.seat)}>
            {s.name}
            <BotTag seat={s.seat} />
          </div>
        ))}
      </div>
      {mode === "fallback" && <Plan game={game} read={() => latest.current} />}
    </div>
  );
}
