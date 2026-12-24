import type { CSSProperties } from "react";
import { Booths, colors } from "./duel/Booths.tsx";
import { Clock, Wheel } from "./duel/Clock.tsx";
import { duelRounds, type DuelState, type Player } from "../shared/protocol.ts";

function message(game: DuelState) {
  const { phase, scores, winner } = game;
  if (phase === "waiting") return "Warten …";
  if (phase === "go") return "JETZT";
  const missed = scores.every((p) => p.early) ? "Alle zu früh!" : "Zeit vorbei!";
  if (phase === "result")
    return winner ? scores.find((p) => p.seat === winner)!.name + " +1" : missed;
  const high = Math.max(...scores.map((p) => p.points));
  if (!high) return missed;
  const leaders = scores.filter((p) => p.points === high);
  return leaders.length === 1 ? leaders[0].name + " gewinnt!" : "Gleichstand!";
}

export function DuelScreen({
  game,
  players,
  start,
}: {
  game: DuelState;
  players: Player[];
  start: () => void;
}) {
  const done = game.phase === "finished";
  const ready = players.filter((p) => p.online).length;
  const waiting = players.filter(
    (p) => !game.scores.some((s) => s.seat === p.seat),
  );
  return (
    <div className={"reaction-tv " + game.phase}>
      <div className="game-sky" aria-hidden="true">
        {Array.from({ length: 34 }, (_, i) => (
          <span
            key={i}
            style={{
              left: ((i * 37) % 100) + "%",
              top: ((i * 23) % 81) + "%",
              color: ["#fff8dd", "#fff", "#ffd559"][i % 3],
              transform: "rotate(" + i * 25 + "deg)",
            }}
          >
            {i % 3 ? "✦" : "★"}
          </span>
        ))}
      </div>
      <div className="reaction-set">
        <Wheel />
        <div className={"signal " + game.phase}>
          <small>
            {done ? "Endstand" : duelRounds > 1 ? "Runde " + game.round + " / " + duelRounds : "Reaktionsduell"}
          </small>
          {done && duelRounds > 1 ? (
            <div className="trophy">★</div>
          ) : (
            <Clock key={game.round} game={game} />
          )}
          <h1 aria-live="polite">{message(game)}</h1>
        </div>
        <Booths key={game.id} game={game} players={players} />
        {done ? (
          <button className="again" onClick={start} disabled={ready < 2}>
            {ready < 2
              ? "Zwei Spieler benötigt"
              : "Nochmal · " + ready + " Spieler"}
          </button>
        ) : (
          <p className="cue">
            {game.phase === "result"
              ? "Gleich geht’s weiter …"
              : game.phase === "go"
                ? "Drück den Buzzer!"
                : "Erst bei „JETZT“ drücken!"}
          </p>
        )}
      </div>
      {waiting.length > 0 && (
        <div className="spectators">
          Nächste Partie · {waiting.map((p) => p.name).join(", ")}
        </div>
      )}
    </div>
  );
}

export function DuelPad({
  game,
  player,
  press,
  available,
}: {
  game: DuelState;
  player: Player;
  press: () => void;
  available: boolean;
}) {
  const index = game.scores.findIndex((s) => s.seat === player.seat);
  const me = game.scores[index];
  const live = game.phase === "waiting" || game.phase === "go";
  return (
    <section
      className="card buzzer-pad"
      style={{ "--hue": colors[index] } as CSSProperties}
    >
      <small>
        {player.name} · Platz {player.seat}
      </small>
      {!me ? (
        <h2>Du bist bei der nächsten Partie dabei.</h2>
      ) : (
        <>
          <p>
            {duelRounds > 1 && `Runde ${game.round} / ${duelRounds} · `}Punkte {me.points}
          </p>
          <button
            className={"pad " + game.phase}
            disabled={!available || !live || me.early}
            onPointerDown={(e) => {
              if (e.button === 0) press();
            }}
            onClick={(e) => {
              if (e.detail === 0) press();
            }}
          >
            {!available
              ? "Offline"
              : live && me.early
                ? "Frühstart!"
                : game.phase === "waiting"
                  ? "Bereit?"
                  : message(game)}
          </button>
          <p>
            {game.phase === "finished"
              ? game.elapsedMs !== undefined
                ? "Siegerzeit · " + game.elapsedMs + " ms"
                : "Warte auf die nächste Partie."
              : me.early
                ? "Zu früh! Diese Runde setzt du aus."
                : game.phase === "result" && game.elapsedMs !== undefined
                  ? "Siegerzeit · " + game.elapsedMs + " ms"
                  : "Drücke erst, wenn der Laptop „JETZT“ zeigt."}
          </p>
        </>
      )}
    </section>
  );
}
