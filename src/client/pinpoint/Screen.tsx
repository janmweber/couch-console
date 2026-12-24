import { useEffect, useState } from "react";
import {
  factsText,
  pinDisciplines,
  pinTexts,
  roundOptions,
  valueText,
  type PinAction,
  type PinTvView,
} from "../../shared/pinpoint.ts";
import type { Player } from "../../shared/protocol.ts";
import { Encore, Ranks, Setup, verdict } from "../show/parts.tsx";
import type { Clock } from "./clock.ts";
import { Stage } from "./Stage.tsx";

const listed = new Intl.ListFormat("de", { type: "conjunction" });

// Eine Zeile unter dem Titel: was gerade zu tun ist oder wer gewonnen hat.
function news(game: PinTvView): string {
  const { phase, discipline, results = [], settled, rush } = game;
  if (game.paused === "players") return "Warten auf Mitspieler …";
  if (!discipline) return "";
  if (phase === "intro") return "Probelauf: Schaut genau hin!";
  if (phase === "play") return rush ? "Letzte Chance!" : pinTexts[discipline].call;
  if (!settled) return "Foto-Finish …";
  const winners = results.filter((r) => r.winner);
  if (!winners.length) return "Niemand hat gepunktet.";
  const names = winners.map((r) => game.seats.find((s) => s.seat === r.seat)?.name ?? "");
  return `${listed.format(names)}: ${valueText(discipline, winners[0])}${winners[0].bullseye ? " · Punktlandung!" : ""}`;
}

export function PinpointScreen({
  game,
  players,
  online,
  clock,
  send,
  back,
  again,
  lobby,
}: {
  game: PinTvView;
  players: Player[];
  online: boolean;
  clock: Clock;
  send: (action: PinAction) => void;
  back: () => void;
  again: () => void;
  lobby: () => void;
}) {
  const { phase, discipline, facts, step } = game;
  // „LOS!“ kurz nach dem Start, nicht nach dem Neuladen mitten in der Disziplin.
  const [go, setGo] = useState(false);
  useEffect(() => {
    const startAt = game.clock?.startAt;
    const wait = startAt === undefined ? -1 : startAt - (clock.now() ?? Infinity);
    if (phase !== "play" || wait < 0 || !Number.isFinite(wait)) return setGo(false);
    const on = setTimeout(() => setGo(true), wait);
    const off = setTimeout(() => setGo(false), wait + 700);
    return () => {
      clearTimeout(on);
      clearTimeout(off);
    };
  }, [phase, step]);

  if (phase === "setup")
    return (
      <Setup
        title="Punktlandung"
        tagline="Ein Finger, ein Versuch: Wer landet am genauesten?"
        players={players}
        online={online}
        back={back}
        begin={() => send({ type: "begin" })}
      >
        <div className="show-group" role="group" aria-label="Disziplinen">
          <h2>Disziplinen</h2>
          {roundOptions.map((rounds) => (
            <button
              key={rounds}
              className="show-chip"
              aria-pressed={game.rounds === rounds}
              disabled={!online || pinDisciplines.length < 5}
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
      <div className="pp-final">
        <h1>{verdict(game.seats)}</h1>
        <Ranks scores={game.seats} players={players} />
        <Encore label="Revanche" players={players} online={online} again={again} lobby={lobby} />
      </div>
    );

  return (
    <>
      <Stage game={game} clock={clock} online={online} />
      {discipline && (
        <>
          <div className="pp-bar">
            <span className="pp-lap">
              {game.round}/{game.rounds}
            </span>
            <h1>{pinTexts[discipline].title}</h1>
            <p role="status" data-rush={game.rush}>
              {news(game)}
            </p>
            {facts && <span className="pp-facts">{factsText(facts)}</span>}
          </div>
          {phase === "intro" && (
            <div className="pp-card">
              <h2>{pinTexts[discipline].title}</h2>
              <p>{pinTexts[discipline].rule}</p>
            </div>
          )}
          {go && <div className="pp-go">LOS!</div>}
        </>
      )}
    </>
  );
}
