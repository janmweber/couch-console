import type { CSSProperties } from "react";
import { roundOptions, type ScaleAction, type ScaleView } from "../../shared/scale.ts";
import { objectOf, type ScaleId } from "../../shared/scaleCatalog.ts";
import { Avatar } from "../Character.tsx";
import { Reveal } from "./Reveal.tsx";
import { Portrait } from "./Stage.tsx";
import { kindLabel, nameOf, placeOf, ranking, seatColor, title, useClock } from "./util.ts";

const hue = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;

export function SetupScreen({
  game,
  online,
  send,
  back,
}: {
  game: ScaleView;
  online: boolean;
  send: (action: ScaleAction) => void;
  back: () => void;
}) {
  return (
    <div className="sg-setup">
      <h1>{title}</h1>
      <p className="sg-lede">
        Zwei Dinge, ein Regler: Zieh das rechte Objekt am Handy so groß, wie es neben dem linken wirklich wäre.
      </p>
      <div className="sg-rounds" role="group" aria-label="Rundenzahl">
        {roundOptions.map((rounds) => (
          <button
            key={rounds}
            className="sg-choice"
            aria-pressed={game.rounds === rounds}
            disabled={!online}
            onClick={() => send({ type: "setup", rounds })}
          >
            <strong>{rounds}</strong> Runden
          </button>
        ))}
      </div>
      <ul className="sg-rules">
        <li>20 Sekunden pro Runde. Wer eingeloggt hat, kann nichts mehr ändern.</li>
        <li>Je näher dran, desto mehr Punkte, höchstens 1000. Der knappste Tipp bekommt 100 dazu.</li>
        <li>In der Kette wandert das letzte Ziel nach links. Die letzte Runde ist der Zoom-Schock mit doppelten Punkten.</li>
      </ul>
      <Seats game={game} />
      <div className="sg-actions">
        <button className="sg-quiet" disabled={!online} onClick={back}>
          Zurück
        </button>
        <button
          className="sg-go"
          disabled={!online || !game.seats.some((s) => s.online)}
          onClick={() => send({ type: "begin" })}
        >
          Los geht’s
        </button>
      </div>
    </div>
  );
}

export function ScaleScreen({
  game,
  online,
  rematch,
  lobby,
}: {
  game: ScaleView;
  online: boolean;
  rematch: () => void;
  lobby: () => void;
}) {
  const clock = useClock(game);
  if (game.phase === "finished") return <Finale game={game} online={online} rematch={rematch} lobby={lobby} />;
  const { pair, reveal, kind } = game;
  const banner = kindLabel(game);
  const chained = kind === "chain";
  return (
    <div className="sg-play">
      <div className="sg-top">
        <span>
          Runde {game.round} / {game.rounds}
        </span>
        {banner && (
          <span className="sg-kind" data-kind={kind} role="status">
            {banner}
          </span>
        )}
        {clock && (
          <strong className="sg-clock" data-low={clock.seconds <= 5 || undefined} role="timer">
            {clock.seconds}
          </strong>
        )}
      </div>
      {pair &&
        (game.phase === "reveal" && reveal ? (
          <Reveal game={game} pair={pair} reveal={reveal} />
        ) : (
          <div className="sg-pair">
            <Card
              id={pair.ref}
              role={chained ? "Aus der letzten Runde" : "Zum Vergleich"}
              wander={chained && game.phase === "intro"}
            />
            <Card id={pair.target} role="Wie groß daneben?" sought />
            {kind === "zoom" && game.phase === "intro" && (
              <div className="sg-shock" aria-hidden="true">
                Zoom-Schock!
              </div>
            )}
          </div>
        ))}
      <Seats game={game} />
      {game.paused === "players" && (
        <div className="sg-pause" role="status">
          Pause – kein Handy ist verbunden
        </div>
      )}
    </div>
  );
}

// `wander`: In der Kette rutscht das alte Ziel von rechts auf den Platz der Referenz.
function Card({ id, role, sought, wander }: { id: ScaleId; role: string; sought?: boolean; wander?: boolean }) {
  const { name } = objectOf(id);
  return (
    <div className="sg-card" data-sought={sought} data-wander={wander || undefined}>
      <span className="sg-role">{role}</span>
      <Portrait id={id} />
      <strong>{name}</strong>
    </div>
  );
}

// Spielerleiste. Links unten bleibt Platz für das Zahnrad des Einstellungsmenüs.
function Seats({ game }: { game: ScaleView }) {
  const setup = game.phase === "setup";
  return (
    <ul className="sg-seats">
      {game.seats.map((s) => (
        <li
          key={s.seat}
          style={hue(s.seat)}
          data-off={!s.online || undefined}
          data-locked={(game.phase === "guess" && s.locked) || undefined}
        >
          <Avatar id={s.character} />
          <span className="sg-name">{s.name}</span>
          <strong>{!s.online ? "offline" : setup ? "dabei" : game.phase === "guess" ? (s.locked ? "✓" : "…") : s.points}</strong>
        </li>
      ))}
    </ul>
  );
}

function Finale({
  game,
  online,
  rematch,
  lobby,
}: {
  game: ScaleView;
  online: boolean;
  rematch: () => void;
  lobby: () => void;
}) {
  const winners = game.winners ?? [];
  const solo = game.seats.length === 1;
  const names = winners.map((seat) => nameOf(game, seat));
  return (
    <div className="sg-finale">
      <span className="sg-role">Endstand nach {game.rounds} Runden</span>
      <h1>
        {solo
          ? `${names[0]}: ${game.seats[0].points} Punkte`
          : `${new Intl.ListFormat("de").format(names)} ${names.length > 1 ? "haben" : "hat"} das beste Augenmaß`}
      </h1>
      <ol className="sg-ranks">
        {ranking(game).map((s) => (
          <li key={s.seat} style={hue(s.seat)} data-first={winners.includes(s.seat) || undefined}>
            <span className="sg-place">{placeOf(game, s.points)}.</span>
            <Avatar id={s.character} />
            <span className="sg-name">{s.name}</span>
            <strong>{s.points}</strong>
          </li>
        ))}
      </ol>
      <div className="sg-actions">
        <button className="sg-quiet" disabled={!online} onClick={lobby}>
          Zur Spielauswahl
        </button>
        <button className="sg-go" disabled={!online} onClick={rematch}>
          Revanche
        </button>
      </div>
    </div>
  );
}
