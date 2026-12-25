// Ebbe & Flut: Handy (Spec 4.6). Reines 2D, zeigt nur, was der Server meldet.
import { useRef, type CSSProperties, type ReactNode } from "react";
import {
  ranking,
  type BoardId,
  type PartyAction,
  type PartyPath,
  type PartyView,
} from "../../shared/party.ts";
import type { Player } from "../../shared/protocol.ts";
import { PadHead, Wait } from "../show/parts.tsx";
import { BoardMap } from "./BoardMap.tsx";
import { flatOf } from "./motion.ts";
import { boardTaglines, Coin, coinText, headline, Pearl, pearlText, seatOf, wayName } from "./parts.tsx";

type Props = { game: PartyView; player: Player; online: boolean; send: (action: PartyAction) => void };

const settleMs = 250; // so lange zählt nach einem Wechsel kein Druck, damit ein Doppeltipp nichts auswählt

export function PartyPad(props: Props) {
  const { game, player, online } = props;
  const { phase, me } = game;
  const mine = seatOf(game, player.seat);
  const usable = online && !game.paused;
  return (
    <>
      <PadHead player={player} />
      {phase === "setup" ? (
        <Wait
          title="Ebbe & Flut"
          text={
            game.picked?.includes(player.seat)
              ? boardTaglines[game.board.id] + " Gleich geht es los."
              : "Du schaust diesmal zu, am Fernseher wird ausgewählt."
          }
        />
      ) : phase === "finished" ? (
        <Result {...props} />
      ) : (
        <>
          {mine && (
            <p className="mp-own mp-purse">
              <span>
                <Pearl /> {pearlText(mine.pearls)}
              </span>
              <span>
                <Coin /> {coinText(mine.coins)}
              </span>
            </p>
          )}
          {me?.ask ? (
            <Ask key={game.step} {...props} usable={usable} />
          ) : (
            <div className="mp-watch">
              <h1 role="status">{headline(game)}</h1>
              {!me && <p>Du schaust zu und bist bei der nächsten Partie dabei.</p>}
              <BoardMap game={game} />
            </div>
          )}
        </>
      )}
      {game.paused && online && (
        <div className="show-lost" role="status">
          Pause – der Fernseher ist getrennt
        </div>
      )}
    </>
  );
}

function Press({ usable, act, className, children }: { usable: boolean; act: () => void; className: string; children: ReactNode }) {
  const from = useRef(performance.now() + settleMs);
  const press = () => {
    if (usable && performance.now() >= from.current) act();
  };
  return (
    <button
      type="button"
      className={className}
      disabled={!usable}
      onPointerDown={(e) => e.button === 0 && press()}
      onClick={(e) => e.detail === 0 && press()}
    >
      {children}
    </button>
  );
}

// `usable` sperrt die Knöpfe nur, die Frage selbst bleibt stehen.
function Ask({ game, player, usable, send }: Props & { usable: boolean }) {
  const ask = game.me!.ask!;
  const { clock } = game;
  const at = seatOf(game, player.seat)!.at;
  return (
    <div className="mp-ask">
      {clock && (
        <div
          className="mp-clock"
          data-still={game.paused}
          style={{ "--total": clock.total + "ms", "--gone": clock.left - clock.total + "ms" } as CSSProperties}
          aria-hidden="true"
        />
      )}
      <h1 role="status">
        {ask.kind === "roll" ? "Du bist dran!" : ask.kind === "path" ? "Wohin?" : "Eine Leuchtperle!"}
      </h1>
      {ask.kind === "roll" ? (
        <Press className="mp-go" usable={usable} act={() => send({ type: "roll" })}>
          FASS ANSTOSSEN
        </Press>
      ) : ask.kind === "path" ? (
        <div className="mp-ways">
          {ask.options.map((way) => (
            <Press key={way.to} className={way.risk ? "mp-way mp-risk" : "mp-way"} usable={usable} act={() => send({ type: "path", to: way.to })}>
              <Arrow board={game.board.id} from={at} to={way.to} />
              <strong>{wayName(game.board.id, way.to)}</strong>
              <span>
                {note(game, way)} · {way.distance} bis zur Perle
              </span>
            </Press>
          ))}
        </div>
      ) : (
        <div className="mp-ways">
          <Press className="mp-way mp-buy" usable={usable} act={() => send({ type: "pearl", buy: true })}>
            <Pearl />
            <strong>Kaufen</strong>
            <span>{coinText(game.price)}</span>
          </Press>
          <Press className="mp-way" usable={usable} act={() => send({ type: "pearl", buy: false })}>
            <strong>Weiterlaufen</strong>
            <span>ohne Perle</span>
          </Press>
        </div>
      )}
    </div>
  );
}

function note({ board }: PartyView, { toll, risk }: PartyPath) {
  if (board.id === "island") return toll ? coinText(toll) : "kostenlos";
  if (!risk) return "sicher beim Grollen";
  return board.rumbleLeft === 1 ? "Grollen nach dieser Runde!" : `Grollen in ${board.rumbleLeft} Runden`;
}

// Zeigt in dieselbe Richtung wie am Fernseher.
function Arrow({ board, from, to }: { board: BoardId; from: string; to: string }) {
  const a = flatOf(board, from),
    b = flatOf(board, to);
  const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  return (
    <svg className="mp-arrow" viewBox="0 0 100 100" aria-hidden="true">
      <path d="M14 38h36V16l38 34-38 34V62H14z" fill="currentColor" transform={`rotate(${angle} 50 50)`} />
    </svg>
  );
}

function Result({ game, player }: Props) {
  const ranks = ranking(game.seats);
  const mine = ranks.find((r) => r.who.seat === player.seat);
  const first = ranks[0].who;
  if (!mine) return <Wait title={first.name + " gewinnt!"} text="Du bist bei der nächsten Partie dabei." />;
  return (
    <Wait
      title={mine.place === 1 ? "Gewonnen!" : `Platz ${mine.place} von ${ranks.length}`}
      text={`${pearlText(mine.who.pearls)} und ${coinText(mine.who.coins)}`}
    />
  );
}
