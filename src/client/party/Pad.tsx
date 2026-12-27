// Ebbe & Flut: Handy (Spec 4.6). Reines 2D, zeigt nur, was der Server meldet.
import {
  boards,
  ranking,
  type BoardId,
  type PartyAction,
  type PartyAsk,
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
  type HarborTower,
} from "../../shared/partyBoards/harbor.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { PadHead, Wait } from "../show/parts.tsx";
import { BoardMap } from "./BoardMap.tsx";
import { Grant, Press, Shop, Steal, Toll, Turn, Versus } from "./Choices.tsx";
import { ItemIcon, itemName, Pocket } from "./items.tsx";
import { flatOf } from "./motion.ts";
import { boardTaglines, Coin, coinText, headline, miniRules, miniTitle, Pearl, pearlText, Prizes, treasures, rushStarts, seatOf, seatStyle, statusLine, gameTitle, towerStand, wayName } from "./parts.tsx";

type Props = { game: PartyView; player: Player; online: boolean; send: (action: PartyAction) => void };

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
          title={gameTitle}
          text={
            game.picked?.includes(player.seat)
              ? boardTaglines[game.board.id] + " Gleich geht es los."
              : "Du schaust diesmal zu, am Fernseher wird ausgewählt."
          }
        />
      ) : phase === "loading" ? (
        <Wait title={boards[game.board.id].name} text="Brett wird geladen …" />
      ) : phase === "finished" ? (
        <Result {...props} />
      ) : (
        <>
          {mine && (
            <div className="mp-own">
              <p className="mp-purse">
                <span>
                  <Pearl /> {pearlText(mine.pearls, game.board.id)}
                </span>
                <span>
                  <Coin /> {coinText(mine.coins)}
                </span>
              </p>
              <Pocket seat={mine} />
            </div>
          )}
          {!me ? (
            <Crowd game={game} />
          ) : phase === "ready" ? (
            <Ready key={game.step} {...props} usable={usable} />
          ) : me.ask ? (
            <Ask key={game.step} {...props} usable={usable} />
          ) : (
            <div className="mp-watch" data-rush={rushStarts(game) || undefined}>
              <h1 role="status">{ownNews(game, player.seat) ?? headline(game)}</h1>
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

// Vor dem Minispiel: Regel lesen, dann „Bereit!“. Ohne Frist.
function Ready({ game, player, usable, send }: Props & { usable: boolean }) {
  const { kind } = game.bonus!.game;
  const done = game.ready?.includes(player.seat);
  return (
    <div className="mp-ask mp-prep">
      <h1>{miniTitle(kind)}</h1>
      <p className="mp-rules">
        {miniRules[kind].map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
      <Prizes />
      {done ? (
        <p className="mp-done" role="status">
          Bereit ✓ – warte auf die anderen
        </p>
      ) : (
        <Press className="mp-go" usable={usable} act={() => send({ type: "ready" })}>
          Bereit!
        </Press>
      )}
    </div>
  );
}

// Zuschauer sehen nur, was auch am Fernseher steht, und haben nichts zu drücken.
function Crowd({ game }: { game: PartyView }) {
  return (
    <>
      <div className="mp-watch" data-rush={rushStarts(game) || undefined}>
        <p className="mp-seatless">Du schaust zu</p>
        <h1 role="status">{headline(game)}</h1>
        <BoardMap game={game} />
        <p className="mp-lead">{statusLine(game)}</p>
      </div>
      <Standings game={game} />
    </>
  );
}

// Öffentlicher Stand nach Rangfolge. final: im Endstand mit Plätzen statt Taschen
function Standings({ game, final = false }: { game: PartyView; final?: boolean }) {
  return (
    <ol className="mp-table" aria-label={final ? "Endstand" : "Spielstand"}>
      {ranking(game.seats).map(({ who, place }) => (
        <li key={who.seat} style={seatStyle(who.seat)} data-active={who.seat === game.active || (final && place === 1) || undefined} data-off={!who.online || undefined}>
          {final && <strong>{place}.</strong>}
          <Avatar id={who.character} seat={who.seat} />
          <span className="show-name">{who.name}</span>
          <BotTag seat={who.seat} />
          {!final && who.items.length > 0 && (
            <span className="mp-bag" role="img" aria-label={who.items.map(itemName).join(", ")}>
              {who.items.map((item, i) => (
                <ItemIcon key={i} item={item} />
              ))}
            </span>
          )}
          <span className="mp-purse">
            <span aria-label={pearlText(who.pearls, game.board.id)}>
              <Pearl /> {who.pearls}
            </span>
            <span aria-label={coinText(who.coins)}>
              <Coin /> {who.coins}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}

// Wer im Duell gegen wen antritt
function Bout({ game }: { game: PartyView }) {
  const [a, b] = game.duel!.seats.map((seat) => seatOf(game, seat));
  const side = (s: typeof a) =>
    s && (
      <p className="mp-who" style={seatStyle(s.seat)}>
        <Avatar id={s.character} seat={s.seat} />
        <span className="show-name">{s.name}</span>
      </p>
    );
  return (
    <div className="mp-bout">
      {side(a)}
      <strong>VS</strong>
      {side(b)}
    </div>
  );
}

// Ergebnisse, die einen selbst betreffen, stehen in der eigenen Zeile statt der allgemeinen.
function ownNews({ phase, bonus, duel, awards, board }: PartyView, seat: number) {
  if (phase === "duel" && duel?.ready.includes(seat)) return "Dein Fass rollt …";
  if (phase === "clash" && duel?.rolls && duel.seats.includes(seat)) {
    const i = duel.seats.indexOf(seat);
    const score = `${duel.rolls[i]} gegen ${duel.rolls[1 - i]}: `;
    if (duel.winner === undefined) return score + "Gleichstand!";
    if (duel.winner === seat) return score + `Du gewinnst ${coinText(duel.stake)}!`;
    return score + (duel.bank ? "verloren, aber die Bank zahlt" : `Du verlierst ${coinText(duel.stake)}`);
  }
  const rank = phase === "payout" ? bonus?.ranks?.find((r) => r.seat === seat) : undefined;
  if (rank) return `Rundenbonus: Platz ${rank.place}` + (rank.coins ? `, +${coinText(rank.coins)}` : "");
  if (phase === "awards" && awards?.at(-1)?.seats.includes(seat)) return `Du bekommst ${treasures[board.id].a} Bonus-${treasures[board.id].one}!`;
}

function title(ask: PartyAsk, board: BoardId) {
  switch (ask.kind) {
    case "roll":
      return "Du bist dran!";
    case "path":
      return "Wohin?";
    case "tower":
      return `Turm ${ask.tower}: einzahlen?`;
    case "pearl":
      return board === "volcano" ? "Ein Feuerkristall!" : "Eine Leuchtperle!";
    case "shop":
      return "Willkommen im Shop!";
    case "steal":
      return "Klau-Stand";
    case "versus":
      return "Duell! Gegen wen?";
    case "draw":
      return "Duell!";
    case "toll":
      return "Neuer Brücken-Zoll?";
    case "grant":
      return "Hafen-Zuschuss!";
  }
}

// `usable` sperrt die Knöpfe nur, die Frage selbst bleibt stehen.
function Ask({ game, player, usable, send }: Props & { usable: boolean }) {
  const ask = game.me!.ask!;
  const self = seatOf(game, player.seat)!;
  const { at } = self;
  const props = { game, self, usable, send };
  return (
    <div className="mp-ask">
      <h1 role="status">
        {title(ask, game.board.id)}
      </h1>
      {ask.kind === "roll" ? (
        <Turn {...props} ask={ask} />
      ) : ask.kind === "draw" ? (
        <>
          <Bout game={game} />
          <p className="mp-lead">
            {game.duel!.bank ? "Die Bank stiftet " : "Einsatz je "}
            {coinText(game.duel!.stake)}, der höhere Wurf gewinnt.
          </p>
          <Press className="mp-go" usable={usable} act={() => send({ type: "draw" })}>
            FASS ANSTOSSEN
          </Press>
        </>
      ) : ask.kind === "shop" ? (
        <Shop {...props} ask={ask} />
      ) : ask.kind === "steal" ? (
        <Steal {...props} ask={ask} />
      ) : ask.kind === "versus" ? (
        <Versus {...props} ask={ask} />
      ) : ask.kind === "toll" ? (
        <Toll {...props} />
      ) : ask.kind === "grant" ? (
        <Grant {...props} />
      ) : ask.kind === "path" ? (
        <div className="mp-ways">
          {ask.options.map((way) => (
            <Press key={way.to} className={way.risk ? "mp-way mp-risk" : "mp-way"} usable={usable} act={() => send({ type: "path", to: way.to })}>
              <Arrow board={game.board.id} from={at} to={way.to} />
              <strong>{wayName(game.board.id, way.to)}</strong>
              <span>{way.tower ? towerNote(game, way) : `${note(game, way)} · ${way.distance} bis ${treasures[game.board.id].to} ${treasures[game.board.id].one}`}</span>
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
            <span>ohne {treasures[game.board.id].one}</span>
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
          <dd>{tower.owner === undefined ? "noch frei" : `${mine ? "" : seatOf(game, tower.owner)?.name + " "}${towerStand(tower)}`}</dd>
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
          <strong>Über{"\u00ad"}springen</strong>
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
  if (before.owner !== undefined && before.owner !== seat) return `Übernehmen · ${pearlText(after.level, "harbor")}`;
  if (after.level > before.level) return `Stufe ${after.level} · ${pearlText(after.level, "harbor")}`;
  return next ? `dann fehlen ${next} bis zur ${after.level + 1}. Truhe` : "mehr Vorsprung";
}

function towerNote(game: PartyView, { tower: id, distance }: PartyPath) {
  const tower = towerIn(game, id)!;
  const owner = seatOf(game, tower.owner)?.name;
  return `${distance} ${distance === 1 ? "Feld" : "Felder"} bis Turm ${id} · ${owner ? `${owner} ${towerStand(tower)}` : "noch frei"}`;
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
  if (!mine)
    return (
      <Wait title={ranks.filter((r) => r.place === 1).length > 1 ? "Geteilter Sieg!" : first.name + " gewinnt!"} text="Du bist bei der nächsten Partie dabei.">
        <Standings game={game} final />
      </Wait>
    );
  return (
    <Wait
      title={mine.place === 1 ? "Gewonnen!" : `Platz ${mine.place} von ${ranks.length}`}
      text={`${pearlText(mine.who.pearls, game.board.id)} und ${coinText(mine.who.coins)}`}
    >
      <Standings game={game} final />
    </Wait>
  );
}
