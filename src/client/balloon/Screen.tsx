// Balloon Burst am Fernseher: Vorbereitung, Kopfzeile, Bühne, Zwischenstand und Endkarte (Spec Kapitel 5).
import {
  balloons,
  noWinner,
  pctText,
  resultText,
  roundOptions,
  secondsText,
  type BalloonAction,
  type BalloonTvView,
} from "../../shared/balloon.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { champions, Encore, hue, Ranks, Setup, verdict } from "../show/parts.tsx";
import { useBalloonSound } from "./sound.ts";
import { Stage } from "./Stage.tsx";

const listed = new Intl.ListFormat("de", { type: "conjunction" });

// Eine Zeile unter dem Titel: was gerade zu tun ist oder wer die Runde gewonnen hat.
function news(game: BalloonTvView): string {
  const { phase, results = [], settled, seats } = game;
  if (game.paused === "players") return "Warten auf Mitspieler …";
  if (phase === "countdown") return "Finger bereit!";
  if (phase === "pump") return game.balloon ? balloons[game.balloon].hint : "";
  if (!settled) return "Jetzt wird aufgeblasen!";
  const winners = results.filter((r) => r.winner);
  if (!winners.length) return noWinner;
  const names = winners.map((r) => seats.find((s) => s.seat === r.seat)?.name ?? "");
  return `${listed.format(names)}: ${pctText(winners[0].pct!)}`;
}

export function BalloonScreen({
  game,
  players,
  online,
  send,
  back,
  again,
  lobby,
}: {
  game: BalloonTvView;
  players: Player[];
  online: boolean;
  send: (action: BalloonAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
}) {
  const { phase, balloon, round, rounds, seats, results = [], burstMs } = game;
  useBalloonSound(game, online);

  if (phase === "setup")
    return (
      <Setup
        title="Balloon Burst"
        tagline="Pumpt so lange ihr euch traut. Wer platzt, geht leer aus."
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

  const type = balloon && balloons[balloon];
  const winners = champions(seats);
  return (
    <>
      <Stage game={game} online={online} />
      {type && (
        <div className="bl-bar">
          {rounds > 1 && (
            <span className="bl-lap">
              {round}/{rounds}
            </span>
          )}
          <h1>{type.title}</h1>
          <p role="status">{news(game)}</p>
          {game.settled && burstMs !== undefined && <span className="bl-lap">Grenze: {secondsText(burstMs)}</span>}
        </div>
      )}
      {type && phase === "countdown" && (
        <div className="bl-card">
          <h2>{type.title}</h2>
          <p>{type.hint}</p>
        </div>
      )}
      {phase === "roundEnd" && (
        <div className="bl-over">
          <div className="bl-sheet">
            <h2>
              Nach Runde {round} von {rounds}
            </h2>
            <Ranks scores={seats} players={players} />
          </div>
        </div>
      )}
      {phase === "finished" && (
        <div className="bl-over">
          <div className="bl-sheet">
            <h1>{winners.length ? verdict(seats) : noWinner}</h1>
            {rounds > 1 ? (
              <Ranks scores={seats} players={players} />
            ) : (
              // Eine einzige Runde: Neben den Punkten steht, wie knapp es war.
              <ol className="show-ranks" aria-label="Endstand">
                {[...results]
                  .sort((a, b) => b.points - a.points || (a.overMs ?? Infinity) - (b.overMs ?? Infinity) || a.seat - b.seat)
                  .map((r) => {
                    const s = seats.find((x) => x.seat === r.seat)!;
                    return (
                      <li key={r.seat} className={r.winner ? "first" : ""} style={hue(r.seat)}>
                        <Avatar id={s.character} seat={s.seat} />
                        <span className="show-name">{s.name}</span>
                        <BotTag seat={r.seat} />
                        <span className="bl-value">{resultText(r)}</span>
                        <strong>{r.points}</strong>
                      </li>
                    );
                  })}
              </ol>
            )}
            <Encore label="Revanche" players={players} online={online} again={again} lobby={lobby} />
          </div>
        </div>
      )}
    </>
  );
}
