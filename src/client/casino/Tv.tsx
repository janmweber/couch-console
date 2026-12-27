import { useEffect, useRef, useState, type RefObject } from "react";
import type { CasinoAction, CasinoTable, CasinoView, Exit } from "../../shared/casino/types.ts";
import type { Player } from "../../shared/protocol.ts";
import { useScene } from "../three/useScene.ts";
import { Accounts } from "./Accounts.tsx";
import { Lounge } from "./Lounge.tsx";
import { Setup } from "./Setup.tsx";
import { Summary } from "./Summary.tsx";
import { tables } from "./tables/index.ts";
import { useCasinoSound } from "./sound.ts";
import { clockText, hue, money, nameOf, title, useArrival, useSeconds } from "./util.ts";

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
  const labels = useRef<HTMLDivElement>(null);
  const input = useArrival(game);
  const mode = useScene(
    canvas,
    () => import("./scene/Hall.ts").then(({ mount }) => (el, looks) =>
          mount(
            el,
            () => input.current,
            () => labels.current,
            looks,
          )),
    "3D-Casino",
  );
  useCasinoSound(game, online);
  const [asking, ask] = useState(false);
  const over = game.phase === "setup" || game.phase === "summary";
  useEffect(() => {
    if (over) ask(false);
  }, [over]);
  const { table } = game;
  return (
    <div className="cs-stage" data-scene={mode} data-phase={game.phase} data-table={table?.game.kind}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="cs-vignette" />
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
          <Stage key={table.game.kind} box={labels} flat={mode === "fallback"} game={game} table={table} />
          <TableHud game={game} table={table} online={online} send={send} finish={() => ask(true)} />
          <Accounts game={game} />
        </>
      )}
      <Stamps game={game} />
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

// Was ein Tisch über die 3D-Bühne legt: Tafeln und Schilder an 3D-Punkten, denen die Szene --x und --y setzt.
// Ohne WebGL steht hier stattdessen seine flache Bühne.
function Stage({
  box,
  flat,
  game,
  table,
}: {
  box: RefObject<HTMLDivElement | null>;
  flat: boolean;
  game: CasinoView;
  table: CasinoTable;
}) {
  const { Flat, Info, Labels } = tables[table.game.kind];
  if (flat)
    return (
      <div className="cs-flat">
        <Flat game={game} table={table} />
      </div>
    );
  return (
    <>
      <div ref={box} className="cs-labels">
        {Labels && <Labels game={game} table={table} />}
      </div>
      {Info && <Info game={game} table={table} />}
    </>
  );
}

const stampMs = 4_000;

// „NACHKREDIT · Ada +500“ für vier Sekunden. Was beim ersten Bild schon da war, ist alt und bleibt still.
function Stamps({ game }: { game: CasinoView }) {
  const { credit } = game;
  const seen = useRef(credit?.n ?? 0);
  const [stamps, setStamps] = useState<NonNullable<CasinoView["credit"]>[]>([]);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    if (!credit || credit.n <= seen.current) return;
    seen.current = credit.n;
    setStamps((list) => [...list, credit].slice(-3));
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      setStamps((list) => list.filter((stamp) => stamp.n !== credit.n));
    }, stampMs);
    timers.current.add(id);
  }, [credit?.n]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return (
    <div className="cs-stamps" role="status">
      {stamps.map((stamp) => (
        <div key={stamp.n} style={hue(stamp.seat)}>
          Nachkredit · {nameOf(game, stamp.seat)} +{money(stamp.amount)}
        </div>
      ))}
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
      <div className="cs-top" data-solid>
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
      <div className="cs-band" data-stage={stage} data-solid>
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
            <ui.Headline game={game} table={table} />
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
