import { useScene } from "../three/useScene.ts";
import { useRef } from "react";
import { Studio } from "../Studio.tsx";
import { BotTag } from "../BotTag.tsx";
import { hue } from "../show/parts.tsx";
import type { Player, QuizState } from "../../shared/protocol.ts";

export type CastMember = {
  seat: number;
  character: number;
  x: number;
  win: boolean;
  answered: boolean;
};

export function QuizStudio({
  game,
  players,
}: {
  game: QuizState;
  players: Player[];
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const done = game.phase === "finished";
  const best = Math.max(...game.scores.map((s) => s.points));
  const size = Math.ceil(game.scores.length / 2);
  const cast = game.scores.map((s, i) => {
    const side = i % 2 ? 1 : -1;
    const player = players[s.seat - 1];
    const win = done ? s.points === best : !!s.right;
    const status = !player.online
      ? "Offline"
      : done
        ? win
          ? "★"
          : ""
        : game.phase === "reveal"
          ? win
            ? "+1"
            : "–"
          : s.answered
            ? "✓"
            : "…";
    const x =
      side *
      ([0, 2.77, 1.98, 1.61, 1.39][size] +
        Math.floor(i / 2) * [0, 0, 1.99, 1.55, 1.22][size]);
    return { ...s, win, status, x, character: player.character };
  });
  const current = useRef(cast);
  current.current = cast;
  const mode = useScene(
    canvas,
    () => import("./Scene.ts").then((m) => (el, looks) => m.mount(el, () => current.current, looks)),
    "3D-Studio",
  );
  return (
    <div className="quiz-studio">
      {mode !== "ready" && <Studio game={game} players={players} />}
      {mode !== "fallback" && (
        <canvas
          className="quiz-stage"
          ref={canvas}
          aria-label="3D-Quizstudio mit Eule und Kandidaten"
        />
      )}
      {mode === "ready" &&
        cast.map((s) => (
          <div
            key={s.seat}
            className={"show-plate quiz-plate" + (s.win ? (done ? " first" : " hit") : "")}
            style={{
              ...hue(s.seat),
              left: 50 + (100 * s.x) / 11.6 + "%",
              maxWidth: [0, 20, 16, 12.8, 10][size] + "%",
            }}
            title={s.name}
          >
            <span className="show-name">{s.name}</span>
            {/* Im Endstand stehen die Punkte in der Rangliste darunter. */}
            {!done && (
              <span>
                <strong>{s.points}</strong> {s.status}
                <BotTag seat={s.seat} />
              </span>
            )}
          </div>
        ))}
    </div>
  );
}
