import { BotTag } from "../BotTag.tsx";
import type { CSSProperties } from "react";
import { roundOptions, type ScaleAction, type ScaleView } from "../../shared/scale.ts";
import { objectOf, type ScaleId } from "../../shared/scaleCatalog.ts";
import { Avatar } from "../Character.tsx";
import { Plaque } from "./Plaque.tsx";
import { Reveal } from "./Reveal.tsx";
import { Portrait } from "./Stage.tsx";
import { kindLabel, nameOf, placeOf, ranking, seatColor, title, useClock, useCountUp } from "./util.ts";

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
  const { pair, reveal, kind, round } = game;
  const banner = kindLabel(game);
  const chained = kind === "chain";
  const zoom = kind === "zoom";
  return (
    <div className="sg-play">
      <div className="sg-top">
        <span>
          Runde {round} / {game.rounds}
        </span>
        {banner && (
          <span key={round} className="sg-kind" data-kind={kind} role="status">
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
          // Die Auftritte hängen nur am Rundentyp, damit beim Wechsel zu `guess` nichts noch einmal losläuft.
          <div key={round} className="sg-table">
            <div className="sg-pair">
              <Card
                id={pair.ref}
                role={chained ? "Aus der letzten Runde" : "Zum Vergleich"}
                enter={chained ? "wander" : zoom ? "zoom-small" : "rise"}
              />
              <Card id={pair.target} role="Wie groß daneben?" sought enter={chained ? "follow" : zoom ? "zoom-big" : "rise"} />
            </div>
            <p className="sg-ask">
              Wie groß wäre „{objectOf(pair.target).name}“ neben „{objectOf(pair.ref).name}“?
            </p>
            {zoom && game.phase === "intro" && (
              <div className="sg-shock" aria-hidden="true">
                <div>
                  <strong>Zoom-Schock!</strong>
                  <span>Doppelte Punkte</span>
                </div>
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

function Card({ id, role, sought, enter }: { id: ScaleId; role: string; sought?: boolean; enter: string }) {
  const { name } = objectOf(id);
  return (
    <div className="sg-card" data-sought={sought} data-enter={enter}>
      <span className="sg-role">{role}</span>
      <Portrait id={id} />
      <strong>{name}</strong>
    </div>
  );
}

// Spielerleiste. Links unten bleibt Platz für das Zahnrad des Einstellungsmenüs.
function Seats({ game }: { game: ScaleView }) {
  return (
    <ul className="sg-seats">
      {game.seats.map((s) => (
        <Seat key={s.seat} game={game} seat={s} />
      ))}
    </ul>
  );
}

function Seat({ game, seat }: { game: ScaleView; seat: ScaleView["seats"][number] }) {
  const { phase, beat, reveal } = game;
  const points = useCountUp(seat.points);
  // Zugewinn erst, wenn der Server die Punkte gebucht hat.
  const gain =
    beat && beat.elapsed >= beat.snapAt ? reveal?.tips.find((t) => t.seat === seat.seat)?.points : undefined;
  return (
    <li
      style={hue(seat.seat)}
      data-off={!seat.online || undefined}
      data-locked={(phase === "guess" && seat.locked) || undefined}
    >
      <Avatar id={seat.character} />
      <span className="sg-name">{seat.name}</span>
      <BotTag seat={seat.seat} />
      <strong>
        {!seat.online ? "offline" : phase === "setup" ? "dabei" : phase === "guess" ? (seat.locked ? "✓" : "…") : points}
      </strong>
      {gain !== undefined && <span className="sg-gain">+{gain}</span>}
    </li>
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
  const awards = game.awards ?? [];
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
      <div className="sg-honors">
        {solo ? (
          <div className="sg-average" style={hue(game.seats[0].seat)}>
            <Avatar id={game.seats[0].character} />
            <span>Mittlere Abweichung</span>
            <strong>{game.average === undefined ? "–" : game.average.toLocaleString("de-DE") + " %"}</strong>
            {game.average === undefined && <span>Kein Tipp abgegeben</span>}
          </div>
        ) : (
          <ol className="sg-ranks">
            {ranking(game).map((s) => (
              <li key={s.seat} style={hue(s.seat)} data-first={winners.includes(s.seat) || undefined}>
                <span className="sg-place">{placeOf(game, s.points)}.</span>
                <Avatar id={s.character} />
                <span className="sg-name">{s.name}</span>
                <BotTag seat={s.seat} />
                <strong>{s.points}</strong>
              </li>
            ))}
          </ol>
        )}
        {awards.length > 0 && (
          <ul className="sg-plaques" aria-label="Auszeichnungen">
            {awards.map((award) => (
              <Plaque key={award.kind} game={game} award={award} named />
            ))}
          </ul>
        )}
      </div>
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
