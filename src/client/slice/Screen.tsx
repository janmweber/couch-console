// Perfect Slice: Fernsehbild (Spec 4). Hintergrund und Schnipsel stehen in Atelier.tsx, die Schnitte zeichnet scene.ts.
import { revealPlan, roundOptions, type SliceAction, type SliceResult, type SliceView } from "../../shared/slice.ts";
import { sliceShapes } from "../../shared/sliceShapes.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { champions, Encore, hue, Ranks, Setup, verdict } from "../show/parts.tsx";
import { Scraps } from "./Atelier.tsx";
import { useTime } from "./clock.ts";
import { bladeMs } from "./motion.ts";
import { Figure, roundOf, seatColor, verdictOf } from "./parts.tsx";

type Props = {
  game: SliceView;
  players: Player[];
  online: boolean;
  send: (action: SliceAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
};

function Crew({ game }: { game: SliceView }) {
  return (
    <ul className="sl-crew">
      {game.seats.map((s) => (
        <li key={s.seat} className={"show-plate" + (s.online ? "" : " off")} style={hue(s.seat)}>
          <Avatar id={s.character} seat={s.seat} />
          <span className="sl-who">
            <span className="show-name">{s.name}</span>
            <small>{s.locked ? "Geschnitten!" : s.online ? "schneidet …" : "offline"}</small>
          </span>
          <BotTag seat={s.seat} />
        </li>
      ))}
    </ul>
  );
}

// Ein Schnitt je Karte, in Platzreihenfolge. `at`: wann die Klinge laut gemeinsamem Zeitplan fällt, auf der Uhr `now`.
function Card({ game, result, at, now }: { game: SliceView; result: SliceResult; at: number; now: () => number }) {
  const { seat, outcome, points, perfect, winner } = result;
  const open = now() >= at + bladeMs;
  const person = game.seats.find((s) => s.seat === seat);
  return (
    <li className={"sl-card" + (game.settled && winner ? " first" : "")} style={hue(seat)}>
      <div className="sl-head">
        {person && <Avatar id={person.character} seat={person.seat} />}
        <span className="show-name">{person?.name}</span>
        <BotTag seat={seat} />
        {game.settled && <strong>+{points}</strong>}
      </div>
      <Figure figure={game.figure!} result={result} at={at} now={now} color={seatColor(seat)} />
      <div className="sl-share" data-outcome={open ? outcome : undefined}>
        {open ? verdictOf(result) : "…"}
        {open && perfect && <span className="sl-perfect">Perfekter Schnitt!</span>}
      </div>
    </li>
  );
}

export function SliceScreen({ game, players, online, send, back, again, lobby }: Props) {
  const { phase, figure, results = [] } = game;
  const { now, left = 0 } = useTime(game, online);

  if (phase === "setup")
    return (
      <Setup
        title="Perfect Slice"
        tagline="Ein Strich, zwei gleiche Hälften."
        players={players}
        online={online}
        back={back}
        begin={() => send({ type: "begin" })}
      >
        <div className="show-group" role="group" aria-label="Runden">
          <h2>Runden</h2>
          {roundOptions.map((rounds) => (
            <button
              key={rounds}
              className="show-chip"
              aria-pressed={game.rounds === rounds}
              disabled={!online}
              onClick={() => send({ type: "setup", rounds })}
            >
              {rounds}
            </button>
          ))}
        </div>
      </Setup>
    );

  if (phase === "finished")
    return (
      <div className="sl-final">
        {champions(game.seats).length > 0 && <Scraps />}
        <h1>{verdict(game.seats)}</h1>
        <Ranks scores={game.seats} players={players} />
        {game.rounds === 1 && (
          <ul className="sl-shares" aria-label="Schnitte">
            {[...results]
              .sort((a, b) => b.points - a.points || a.seat - b.seat)
              .map((r) => (
                <li key={r.seat} style={hue(r.seat)}>
                  <span className="show-name">{game.seats.find((s) => s.seat === r.seat)?.name}</span>
                  <span>{verdictOf(r)}</span>
                </li>
              ))}
          </ul>
        )}
        <Encore label="Revanche" players={players} online={online} again={again} lobby={lobby} />
      </div>
    );

  const waiting = game.paused === "players" ? "Warten auf Mitspieler …" : undefined;
  if (phase === "roundEnd")
    return (
      <div className="sl-final">
        <h1>Zwischenstand</h1>
        <Ranks scores={game.seats} players={players} />
        <p role="status">{waiting ?? `Gleich kommt Runde ${game.round + 1} von ${game.rounds}.`}</p>
      </div>
    );

  if (phase === "countdown")
    return (
      <div className="sl-count">
        <h1>{roundOf(game)}</h1>
        <div className="sl-number" role="timer">
          {Math.max(1, Math.ceil(left / 1000))}
        </div>
        <p role="status">{waiting ?? "Handys bereithalten: ein Strich, zwei gleiche Hälften."}</p>
      </div>
    );

  const plan = revealPlan(results);
  const seconds = Math.ceil(left / 1000);
  return (
    <>
      <div className="sl-bar">
        <span>{roundOf(game)}</span>
        <h1 role="status">
          {waiting ??
            (phase === "cut" ? `Halbiert: ${figure ? sliceShapes[figure.shape].name : ""}` : game.settled ? "So wurde geschnitten" : "Wer hat genau getroffen?")}
        </h1>
        {phase === "cut" && (
          <span className={"show-clock" + (seconds <= 3 ? " low" : "")} role="timer">
            0:{String(seconds).padStart(2, "0")}
          </span>
        )}
      </div>
      {phase === "cut" && figure && (
        <>
          <div className="sl-board">
            <Figure figure={figure} />
          </div>
          <Crew game={game} />
        </>
      )}
      {phase === "reveal" && figure && (
        <ul className="sl-grid" data-count={results.length}>
          {results.map((r) => (
            <Card key={r.seat} game={game} result={r} at={plan.order.find((o) => o.seat === r.seat)!.at} now={now} />
          ))}
        </ul>
      )}
    </>
  );
}
