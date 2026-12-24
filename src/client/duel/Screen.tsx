import { useEffect, useState, type CSSProperties } from "react";
import { duelRounds, type DuelState, type Player } from "../../shared/protocol.ts";
import { Encore, Setup } from "../show/parts.tsx";
import { Booths } from "./Booths.tsx";
import { headline, seconds } from "./util.ts";

type Props = {
  game: DuelState;
  players: Player[];
  online: boolean;
  back: () => void;
  begin: () => void;
  again: () => void;
  lobby: () => void;
};

export function DuelScreen(props: Props) {
  const { game, players } = props;
  const { phase } = game;
  if (phase === "setup")
    return (
      <Setup
        title="Reaktionsduell"
        tagline="Wartet auf „JETZT“. Wer dann zuerst drückt, gewinnt. Wer vorher drückt, ist raus."
        {...props}
      />
    );
  const title = headline(game);
  const guests = players.filter((p) => !game.scores.some((s) => s.seat === p.seat));
  return (
    <>
      <div className="duel-news">
        {duelRounds > 1 && phase !== "finished" && (
          <span>
            Runde {game.round} von {duelRounds}
          </span>
        )}
        <h1 key={phase} role="status" style={{ "--chars": title.length } as CSSProperties}>
          {title}
        </h1>
        {phase === "waiting" ? <p>Erst bei „JETZT“ drücken</p> : <Time game={game} />}
        {phase === "finished" && <Encore label="Nochmal" {...props} />}
      </div>
      <Booths key={game.id} game={game} players={players} />
      {guests.length > 0 && (
        <p className="duel-guests">Nächste Partie dabei: {guests.map((p) => p.name).join(", ")}</p>
      )}
    </>
  );
}

// Läuft ab dem Signal mit und bleibt bei der Zeit des Siegers stehen.
function Time({ game }: { game: DuelState }) {
  const { phase, elapsedMs, winner } = game;
  const live = phase === "go" && winner === undefined;
  const [running, setRunning] = useState(0);
  useEffect(() => {
    if (!live) return;
    const start = performance.now() - (elapsedMs ?? 0);
    const tick = () => setRunning(Math.min(5000, Math.floor(performance.now() - start)));
    tick();
    const id = setInterval(tick, 32);
    return () => clearInterval(id);
  }, [live, elapsedMs]);
  const ms = live ? running : winner === undefined ? undefined : elapsedMs;
  return ms === undefined ? null : <p className="duel-time">{seconds(ms)}</p>;
}
