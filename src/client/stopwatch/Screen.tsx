import type { Player } from "../../shared/protocol.ts";
import { offText, roundOptions, timeText, type SwAction, type SwTvView } from "../../shared/stopwatch.ts";
import type { Clock } from "../pinpoint/clock.ts";
import { Encore, Ranks, Setup, verdict } from "../show/parts.tsx";
import { Cards } from "./Cards.tsx";
import { Results } from "./Results.tsx";
import { Stage } from "./Stage.tsx";

const listed = new Intl.ListFormat("de", { type: "conjunction" });

// Eine Zeile: was gerade zu tun ist oder, sobald die Punkte gebucht sind, wer am nächsten lag.
function news({ phase, blind, settled, results = [], seats }: SwTvView): string {
  if (phase === "countdown") return "Merkt euch die Zielzeit!";
  if (phase === "run") return blind ? "Im Kopf weiterzählen und am Handy stoppen!" : "Zählt mit …";
  if (!settled) return "Wer war am nächsten dran?";
  const winners = results.filter((r) => r.winner);
  if (!winners.length) return "Niemand war nah genug dran.";
  const names = winners.map((r) => seats.find((s) => s.seat === r.seat)?.name ?? "");
  return `${listed.format(names)}: ${offText(winners[0])}`;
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
      {game.paused === "players" && (
        <div className="sw-pause" role="status">
          <strong>Pause – kein Handy verbunden</strong>
          {phase === "countdown" || phase === "run" ? "Danach beginnt die Runde neu." : "Danach geht es hier weiter."}
        </div>
      )}
      <div className="sw-bar">
        <span>{rounds > 1 && `Runde ${round}/${rounds}`}</span>
        {phase === "reveal" && (
          <span className="sw-verdict" role="status">
            {news(game)}
          </span>
        )}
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
          <Stage game={game} clock={clock} online={online} />
          <div className="sw-foot">
            {phase !== "reveal" && (
              <p className="sw-news" role="status">
                {news(game)}
              </p>
            )}
            <Cards game={game} />
          </div>
        </>
      )}
    </>
  );
}
