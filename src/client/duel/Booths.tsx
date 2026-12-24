import { BotTag } from "../BotTag.tsx";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { duelRounds, type DuelState, type Player } from "../../shared/protocol.ts";
import { Avatar } from "../Character.tsx";

export const colors = [
  "#288aff",
  "#ff4c63",
  "#2ed682",
  "#ffbc22",
  "#a460ff",
  "#19cdd6",
  "#fa68b7",
  "#ff8140",
];
export type Station = {
  character: number;
  x: number;
  span: number;
  color: string;
  early: boolean;
  go: boolean;
  won: boolean;
};
export function Booths({
  game,
  players,
}: {
  game: DuelState;
  players: Player[];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const count = game.scores.length;
  const span = Math.min(2.84, 11.68 / count);
  const high = Math.max(...game.scores.map((s) => s.points));
  const done = game.phase === "finished";
  const stations = game.scores.map((s, i) => {
    const player = players[s.seat - 1];
    const won = done ? high > 0 && s.points === high : game.winner === s.seat;
    return {
      ...s,
      online: player.online,
      character: player.character,
      x: span * (i - (count - 1) / 2),
      span,
      color: colors[i],
      go: game.phase === "go",
      early: (!done || duelRounds === 1) && s.early,
      won,
    };
  });
  const current = useRef(stations);
  current.current = stations;
  useEffect(() => {
    let stopped = false;
    let dispose: (() => void) | undefined;
    const canvas = ref.current!;
    function fallback() {
      dispose?.();
      dispose = undefined;
      setReady(false);
    }
    canvas.addEventListener("webglcontextlost", fallback);
    import("./Stage.ts")
      .then(({ mount }) => {
        if (stopped) return;
        dispose = mount(canvas, () => current.current);
        setReady(true);
      })
      .catch((e) => {
        if (!stopped) {
          console.warn("3D-Pulte nicht verfügbar", e);
          fallback();
        }
      });
    return () => {
      stopped = true;
      canvas.removeEventListener("webglcontextlost", fallback);
      dispose?.();
    };
  }, []);
  return (
    <div className={"booths" + (ready ? "" : " flat")}>
      <canvas ref={ref} aria-hidden="true" />
      {stations.map((s) => (
        <div
          key={s.seat}
          className={"station" + (s.won ? " champion" : "")}
          style={
            {
              "--hue": s.color,
              left: 50 + (s.x * 100) / 12 + "%",
              width: (span * 100) / 12 + "%",
            } as CSSProperties
          }
        >
          {!ready && <Avatar id={s.character} />}
          {(!s.online || s.early || s.won) && (
            <span className="notice">
              {!s.online
                ? "Offline"
                : s.early
                  ? "Frühstart"
                  : done
                    ? "★"
                    : "+1"}
            </span>
          )}
          <div className="panel" title={s.name}>
            <strong>{s.name}</strong>
            <span>
              <span role="img" aria-label={s.points + " Punkte"}>
                ★ {s.points}
              </span>
              <BotTag seat={s.seat} />
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
