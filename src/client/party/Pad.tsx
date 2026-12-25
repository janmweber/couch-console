// Ebbe & Flut: Handy (Spec 4.6). Reines 2D, zeigt nur, was der Server meldet.
import { useRef, type CSSProperties, type ReactNode } from "react";
import {
  ranking,
  type BoardId,
  type PartyAction,
  type PartyPath,
  type PartyView,
} from "../../shared/party.ts";
import {
  investIn,
  nextLevelCost,
  stakeMost,
  stakeOf,
  stakeSteps,
  takeoverCost,
  topStake,
  type HarborTower,
} from "../../shared/partyBoards/harbor.ts";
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
        {ask.kind === "roll"
          ? "Du bist dran!"
          : ask.kind === "path"
            ? "Wohin?"
            : ask.kind === "tower"
              ? `Turm ${ask.tower}: einzahlen?`
              : "Eine Leuchtperle!"}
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
              <span>{way.tower ? towerNote(game, way) : `${note(game, way)} · ${way.distance} bis zur Perle`}</span>
            </Press>
          ))}
        </div>
      ) : ask.kind === "tower" ? (
        <Invest
          game={game}
          tower={towerIn(game, ask.tower)!}
          seat={player.seat}
          options={ask.options}
          usable={usable}
          pay={(amount) => send({ type: "invest", amount })}
        />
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

const towerIn = ({ board }: PartyView, id?: string) => (board.id === "harbor" ? board.towers.find((t) => t.id === id) : undefined);

// Einzahlen am Turm: oben der Stand, darunter die Beträge, jeder mit dem, was er bewirkt.
function Invest({
  game,
  tower,
  seat,
  options,
  usable,
  pay,
}: {
  game: PartyView;
  tower: HarborTower;
  seat: number;
  options: number[];
  usable: boolean;
  pay: (amount: number) => void;
}) {
  const mine = tower.owner === seat;
  const missing = takeoverCost(tower, seat),
    next = nextLevelCost(tower, seat);
  const goal =
    tower.owner === undefined || (mine && next)
      ? { name: `Für Stufe ${tower.level + 1}`, value: coinText(next!) }
      : mine
        ? { name: "Ausbau", value: "fertig" }
        : { name: "Übernehmen ab", value: coinText(missing) };
  return (
    <>
      <dl className="mp-facts">
        <div>
          <dt>Dein Einsatz</dt>
          <dd>{stakeOf(tower, seat)}</dd>
        </div>
        <div>
          <dt>{tower.owner === undefined ? "Besitz" : mine ? "Du führst" : "Es führt"}</dt>
          <dd>{tower.owner === undefined ? "noch frei" : `${mine ? "" : seatOf(game, tower.owner)?.name + " "}${topStake(tower)} · ${tower.level}★`}</dd>
        </div>
        <div data-goal>
          <dt>{goal.name}</dt>
          <dd>{goal.value}</dd>
        </div>
      </dl>
      <div className="mp-stakes">
        {stakeSteps.map((amount) => {
          const after = investIn(tower, seat, amount);
          const gets = after.owner === seat && (!mine || after.level > tower.level) && after.level > 0;
          return (
            <Press
              key={amount}
              className={gets ? "mp-way mp-buy" : "mp-way"}
              usable={usable && options.includes(amount)}
              act={() => pay(amount)}
            >
              <strong>+{amount}</strong>
              <span>{options.includes(amount) ? outcome(tower, after, seat) : "zu wenig Münzen"}</span>
            </Press>
          );
        })}
        <Press className="mp-way mp-skip" usable={usable} act={() => pay(0)}>
          <strong>Überspringen</strong>
          <span>höchstens {stakeMost} je Besuch</span>
        </Press>
      </div>
    </>
  );
}
// Was ein Betrag bewirkt, in wenigen Worten
function outcome(before: HarborTower, after: HarborTower, seat: number) {
  if (after.owner !== seat) return `dann fehlen ${takeoverCost(after, seat)}`;
  const next = nextLevelCost(after, seat);
  if (before.owner !== undefined && before.owner !== seat) return `Übernehmen · ${after.level}★`;
  if (after.level > before.level) return `Stufe ${after.level} · ${after.level}★`;
  return next ? `dann fehlen ${next} bis ${after.level + 1}★` : "mehr Vorsprung";
}

function towerNote(game: PartyView, { tower: id, distance }: PartyPath) {
  const tower = towerIn(game, id)!;
  const owner = seatOf(game, tower.owner)?.name;
  return `${distance} ${distance === 1 ? "Feld" : "Felder"} bis Turm ${id} · ${owner ? `${owner} ${topStake(tower)} · ${tower.level}★` : "noch frei"}`;
}

function note({ board }: PartyView, { toll, risk }: PartyPath) {
  if (board.id !== "volcano") return toll ? coinText(toll) : "kostenlos";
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
