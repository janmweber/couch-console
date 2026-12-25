import type { Player } from "../../shared/protocol.ts";
import { offText, roundOptions, timeText, type SwAction, type SwTvView } from "../../shared/stopwatch.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import type { Clock } from "../pinpoint/clock.ts";
import { Encore, hue, Ranks, Setup, verdict } from "../show/parts.tsx";
import { Results } from "./Results.tsx";
import { Stage } from "./Stage.tsx";

const listed = new Intl.ListFormat("de", { type: "conjunction" });

// Eine Zeile unter der Uhr: was gerade zu tun ist oder wer am nächsten lag.
function news({ phase, paused, blind, results = [], seats }: SwTvView): string {
  if (paused === "players") return "Warten auf Mitspieler …";
  if (phase === "countdown") return "Merkt euch die Zielzeit!";
  if (phase === "run") return blind ? "Im Kopf weiterzählen und am Handy stoppen!" : "Zählt mit …";
  const winners = results.filter((r) => r.winner);
  if (!winners.length) return "Niemand war nah genug dran.";
  const names = winners.map((r) => seats.find((s) => s.seat === r.seat)?.name ?? "");
  return `${listed.format(names)}: ${offText(winners[0])}`;
}

// Der Stempel sieht für alle gleich aus und verrät weder Zeit noch Reihenfolge.
function Cards({ game }: { game: SwTvView }) {
  return (
    <ul className="sw-cards" aria-label="Mitspieler">
      {game.seats.map((s) => (
        <li key={s.seat} style={hue(s.seat)} data-off={!s.online || undefined}>
          <Avatar id={s.character} />
          <span className="show-name">{s.name}</span>
          <span className="sw-line">
            <strong>{s.points.toLocaleString("de-DE")}</strong>
            <BotTag seat={s.seat} />
          </span>
          {game.phase === "run" && s.stopped && <span className="sw-stamp">Gestoppt!</span>}
        </li>
      ))}
    </ul>
  );
}

export function StopwatchScreen({
  game,
  players,
  online,
  clock,
  send,
  back,
  again,
  lobby,
}: {
  game: SwTvView;
  players: Player[];
  online: boolean;
  clock: Clock;
  send: (action: SwAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
}) {
  const { phase, round, rounds, targetMs, results, seats } = game;
  if (phase === "setup")
    return (
      <Setup
        title="Blinde Stoppuhr"
        tagline="Zähl im Kopf weiter und stopp genau auf der Zielzeit!"
        players={players}
        online={online}
        back={back}
        begin={() => send({ type: "begin" })}
      >
        <div className="show-group" role="group" aria-label="Runden">
          <h2>Runden</h2>
          {roundOptions.map((n) => (
            <button
              key={n}
              className="show-chip"
              aria-pressed={rounds === n}
              disabled={!online}
              onClick={() => send({ type: "setup", rounds: n })}
            >
              {n}
            </button>
          ))}
        </div>
      </Setup>
    );

  if (phase === "finished")
    return (
      <div className="sw-panel">
        <h1>{verdict(seats)}</h1>
        {rounds === 1 && results && targetMs !== undefined ? (
          <>
            <p>Zielzeit {timeText(targetMs)}</p>
            <Results results={results} seats={seats} />
          </>
        ) : (
          <Ranks scores={seats} players={players} />
        )}
        <Encore label="Revanche" players={players} online={online} again={again} lobby={lobby} />
      </div>
    );

  return (
    <>
      <div className="sw-bar">
        <span>{rounds > 1 && `Runde ${round}/${rounds}`}</span>
        {targetMs !== undefined && (
          <span className="sw-goal">
            Ziel <strong>{timeText(targetMs)}</strong>
          </span>
        )}
      </div>
      {phase === "roundEnd" ? (
        <div className="sw-panel">
          <h1>Zwischenstand</h1>
          <Ranks scores={seats} players={players} />
        </div>
      ) : (
        <>
          {phase === "reveal" ? (
            <div className="sw-panel">
              <h1 role="status">{news(game)}</h1>
              {results && <Results results={results} seats={seats} settled={!!game.settled} />}
            </div>
          ) : (
            <>
              <Stage game={game} clock={clock} online={online} />
              <p className="sw-news" role="status">
                {news(game)}
              </p>
            </>
          )}
          <Cards game={game} />
        </>
      )}
    </>
  );
}
