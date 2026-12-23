import { useEffect, useRef, useState } from "react";
import type { CasinoAction, CasinoTable, CasinoView, Exit } from "../../shared/casino/types.ts";
import type { Player } from "../../shared/protocol.ts";
import { useScene } from "../three/useScene.ts";
import { Accounts } from "./Accounts.tsx";
import { Lounge } from "./Lounge.tsx";
import { Setup } from "./Setup.tsx";
import { Summary } from "./Summary.tsx";
import { tables } from "./tables/index.ts";
import { clockText, title, useArrival, useSeconds } from "./util.ts";

type Send = (action: CasinoAction) => void;

// Fernseher: eine 3D-Bühne vom Setup bis zum Kassensturz, darüber das HUD. Fällt WebGL aus, trägt das HUD allein.
export function CasinoTv({
  game,
  players,
  online,
  send,
  back,
  again,
  lobby,
}: {
  game: CasinoView;
  players: Player[];
  online: boolean;
  send: Send;
  back: () => void;
  again: () => void;
  lobby: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useArrival(game);
  const mode = useScene(
    canvas,
    () => import("./scene/Hall.ts").then(({ mount }) => (el) => mount(el, () => input.current)),
    "3D-Casino",
  );
  const [asking, ask] = useState(false);
  const over = game.phase === "setup" || game.phase === "summary";
  useEffect(() => {
    if (over) ask(false);
  }, [over]);
  const { table } = game;
  return (
    <div className="cs-stage" data-scene={mode} data-phase={game.phase}>
      <canvas ref={canvas} aria-hidden="true" />
      {game.phase === "setup" && <Setup game={game} players={players} online={online} send={send} back={back} />}
      {game.phase === "summary" && <Summary game={game} online={online} again={again} lobby={lobby} />}
      {game.phase === "lounge" && (
        <>
          <div className="cs-top cs-top-free">
            <h1>{title}</h1>
            <button className="cs-quiet" disabled={!online} onClick={() => ask(true)}>
              Abend beenden
            </button>
          </div>
          <Lounge online={online} open={(kind) => send({ type: "table", table: kind })} />
          <Accounts game={game} />
        </>
      )}
      {table && (
        <>
          <TableHud game={game} table={table} online={online} send={send} finish={() => ask(true)} />
          <Accounts game={game} />
        </>
      )}
      {asking && !over && (
        <div className="cs-ask">
          <div className="cs-panel" role="alertdialog" aria-labelledby="cs-ask-title">
            <h2 id="cs-ask-title">Abend beenden?</h2>
            <p>
              {table?.stage === "play"
                ? "Nach dieser Runde kommt der Kassensturz."
                : "Jetzt kommt der Kassensturz. Danach gibt es kein Zurück an die Tische."}
            </p>
            <div className="cs-actions">
              <button className="cs-quiet" onClick={() => ask(false)}>
                Weiterspielen
              </button>
              <button
                className="cs-go"
                disabled={!online}
                autoFocus
                onClick={() => {
                  send({ type: "exit", to: "summary" });
                  ask(false);
                }}
              >
                Kassensturz
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const exitName: Record<Exit, string> = { lounge: "Tisch wechseln", summary: "Abend beenden" };

function TableHud({
  game,
  table,
  online,
  send,
  finish,
}: {
  game: CasinoView;
  table: CasinoTable;
  online: boolean;
  send: Send;
  finish: () => void;
}) {
  const ui = tables[table.game.kind];
  const seconds = useSeconds(game);
  const { stage, exit, outcome } = table;
  const exitButton = (to: Exit) => {
    const marked = exit === to;
    return (
      <button
        className="cs-quiet"
        aria-pressed={marked}
        disabled={!online}
        onClick={() => {
          if (marked) send({ type: "exit", to: null });
          else if (to === "summary" && stage !== "play") finish();
          else send({ type: "exit", to });
        }}
      >
        {marked || stage === "play" ? "Danach: " + exitName[to] : exitName[to]}
      </button>
    );
  };
  const present = game.accounts.filter((a) => a.online);
  const ready = present.filter((a) => table.ready.includes(a.seat)).length;
  return (
    <>
      <div className="cs-top">
        <span className="cs-where">
          {ui.title} · Runde {table.round}
        </span>
        {stage === "bet" && seconds !== undefined && (
          <strong className="cs-clock" data-low={seconds <= 5 || undefined} role="timer">
            {clockText(seconds)}
          </strong>
        )}
        <div className="cs-actions">
          {table.voidable && (
            <button className="cs-quiet" disabled={!online} onClick={() => send({ type: "void" })}>
              Runde abbrechen
            </button>
          )}
          {exitButton("lounge")}
          {exitButton("summary")}
        </div>
      </div>
      <ui.Info table={table} />
      <div className="cs-band" data-stage={stage}>
        <div className="cs-headline" role="status">
          {stage === "bet" ? (
            <>
              <strong>Bitte setzen!</strong>
              <span>
                {ready} von {present.length} bereit
              </span>
            </>
          ) : outcome === "empty" ? (
            <strong>Niemand hat gesetzt</strong>
          ) : outcome === "void" ? (
            <>
              <strong>Runde abgebrochen</strong>
              <span>Alle Einsätze gehen zurück</span>
            </>
          ) : (
            <ui.Headline table={table} />
          )}
        </div>
        {stage === "payout" && (
          <div className="cs-next">
            <span>
              {seconds === undefined
                ? "Wartet auf euch"
                : (exit === "summary" ? "Kassensturz in " : exit ? "Tischwechsel in " : "Nächste Runde in ") + seconds}
            </span>
            <button
              className="cs-go"
              disabled={!online}
              onClick={() => send(exit ? { type: "exit", to: exit } : { type: "next" })}
            >
              {exit ? "Sofort" : seconds === undefined ? "Nächste Runde" : "Jetzt starten"}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
