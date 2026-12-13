import { Avatar } from "./Character.tsx";
import { rounds, type DuelState, type Player } from "../shared/protocol.ts";

function message(game: DuelState) {
  const { phase, scores, winner } = game;
  if (phase === "waiting") return "Warten …";
  if (phase === "go") return "JETZT";
  if (phase === "result") {
    if (winner) return scores.find((p) => p.seat === winner)!.name + " +1";
    return scores.every((p) => p.early) ? "Alle zu früh!" : "Zeit vorbei!";
  }
  const high = Math.max(...scores.map((p) => p.points));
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
    <div className="lobby arena">
      <section className={"signal " + game.phase}>
        <small>
          Reaktionsduell ·{" "}
          {done ? "Endstand" : "Runde " + game.round + " / " + rounds}
        </small>
        <h1 aria-live="polite">{message(game)}</h1>
        {done ? (
          <button onClick={start} disabled={ready < 2}>
            {ready < 2
              ? "Zwei Spieler benötigt"
              : "Revanche · " + ready + " Spieler"}
          </button>
        ) : (
          <p>
            {game.phase === "result"
              ? game.round === rounds
                ? "Gleich kommt der Endstand"
                : "Gleich geht’s weiter …"
              : "Erst bei „JETZT“ drücken!"}
          </p>
        )}
      </section>
      <section className="list">
        <h2>Punktestand</h2>
        <ol>
          {[...game.scores]
            .sort((a, b) => b.points - a.points)
            .map((p) => (
              <li key={p.seat}>
                <Avatar id={players[p.seat - 1].character} />
                <strong>{p.name}</strong>
                {!players.find((x) => x.seat === p.seat)?.online ? (
                  <em>Offline</em>
                ) : p.early && !done ? (
                  <em>Frühstart</em>
                ) : null}
                <b>{p.points}</b>
              </li>
            ))}
        </ol>
        {waiting.length > 0 && (
          <p>Nächste Partie · {waiting.map((p) => p.name).join(", ")}</p>
        )}
      </section>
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
  const me = game.scores.find((s) => s.seat === player.seat);
  const live = game.phase === "waiting" || game.phase === "go";
  return (
    <section className="card">
      <small>
        {player.name} · Platz {player.seat}
      </small>
      {!me ? (
        <h2>Du bist bei der nächsten Partie dabei.</h2>
      ) : (
        <>
          <p>
            Runde {game.round} / {rounds} · Punkte {me.points}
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
              ? "Warte auf die Revanche."
              : me.early
                ? "Zu früh! Diese Runde setzt du aus."
                : "Drücke erst, wenn der Laptop „JETZT“ zeigt."}
          </p>
        </>
      )}
    </section>
  );
}
