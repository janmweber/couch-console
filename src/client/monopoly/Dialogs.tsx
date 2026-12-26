// Monopoly: Overlays in der Mitte des Fernsehers. Die Phase entscheidet, es gibt immer nur eines.
import { isProperty, money, ownedBy, type EndReason, type MonopolyView } from "../../shared/monopoly.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Encore } from "../show/parts.tsx";
import { BundleList, DeedCard, Swatch } from "./parts.tsx";
import { debtText, logText, nameOf, seatOf, seatStyle, useClock, verdict } from "./util.ts";

export function Dialogs({ game }: { game: MonopolyView }) {
  const { phase, edition, card, notice, auction, trade, debt } = game;
  const actor = seatOf(game, game.actor);
  if (phase === "buy" && actor) {
    const tile = edition.tiles[actor.tile];
    return isProperty(tile) ? (
      <div key={game.step} className="mp-dialog mp-high">
        <DeedCard edition={edition} tile={tile} />
      </div>
    ) : null;
  }
  if (phase === "card" && card)
    return (
      <div key={card.n} className="mp-dialog mp-reveal" role="status">
        <div className="mp-draw" data-deck={card.deck}>
          <h2>{edition.labels[card.deck]}</h2>
          <p>{card.text}</p>
        </div>
      </div>
    );
  if (phase === "intro") return <Gifts game={game} />;
  if (phase === "auction" && auction) return <AuctionBoard key={auction.n} game={game} />;
  if (phase === "trade" && trade) return <TradeBoard key={trade.n} game={game} />;
  if (phase === "debt" && debt) return <DebtBoard key={game.step} game={game} />;
  if (phase === "notice" && notice) {
    const { title, sub } = logText(game, notice);
    return (
      <div key={notice.n} className="mp-dialog mp-high" role="status">
        <div className="mp-notice" style={seatStyle(notice.seat)}>
          <strong>{title}</strong>
          {sub && <span>{sub}</span>}
        </div>
      </div>
    );
  }
  return null;
}

// Restzeit groß, mit ablaufendem Balken
function Countdown({ game }: { game: MonopolyView }) {
  const clock = useClock(game);
  if (!clock) return null;
  return (
    <div className="mp-count" role="timer" data-low={clock.seconds <= 3 || undefined}>
      <strong>{clock.seconds}</strong>
      <span>
        <span style={{ transform: `scaleX(${clock.share})` }} />
      </span>
    </div>
  );
}

// Turbo: Wer welche Straßen zugelost bekam
function Gifts({ game }: { game: MonopolyView }) {
  const { edition, deeds, seats } = game;
  return (
    <div className="mp-dialog" role="status">
      <div className="mp-panel mp-gifts">
        <h2>Startstraßen</h2>
        <ul>
          {seats.map(({ seat, name, character }) => (
            <li key={seat} style={seatStyle(seat)}>
              <Avatar id={character} seat={seat} />
              <strong className="show-name">{name}</strong>
              <span className="mp-gift">
                {ownedBy(deeds, seat).map((tile) => (
                  <span key={tile}>
                    <Swatch edition={edition} tile={tile} />
                    {edition.tiles[tile].short}
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function AuctionBoard({ game }: { game: MonopolyView }) {
  const { edition, seats } = game;
  const { tile: index, price, leader, active } = game.auction!;
  const tile = edition.tiles[index];
  const first = seatOf(game, leader);
  return (
    <div className="mp-dialog mp-high">
      <div className="mp-panel mp-auction">
        {isProperty(tile) && <DeedCard edition={edition} tile={tile} />}
        <div className="mp-bidding">
          <h2>Auktion</h2>
          <Countdown game={game} />
          <div className="mp-top-bid" key={price} style={first && seatStyle(first.seat)} role="status">
            {first ? (
              <>
                <strong>{money(edition, price)}</strong>
                <span>
                  <Avatar id={first.character} seat={first.seat} />
                  <span className="show-name">{first.name}</span>
                </span>
              </>
            ) : (
              <>
                <strong>Wer bietet?</strong>
                <span>ab {money(edition, edition.rules.bidSteps[0])}</span>
              </>
            )}
          </div>
          <ul className="mp-bidders" aria-label="Wer noch mitbietet">
            {seats
              .filter((s) => s.out === undefined)
              .map((s) => (
                <li
                  key={s.seat}
                  style={seatStyle(s.seat)}
                  data-lead={s.seat === leader || undefined}
                  data-gone={!active.includes(s.seat) || undefined}
                >
                  <Avatar id={s.character} seat={s.seat} />
                  <span className="show-name">{s.name}</span>
                </li>
              ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function TradeBoard({ game }: { game: MonopolyView }) {
  const { from, to, give, get } = game.trade!;
  return (
    <div className="mp-dialog" role="status">
      <div className="mp-panel mp-trading">
        <h2>
          Handel <Countdown game={game} />
        </h2>
        <div className="mp-swap">
          {(
            [
              [from, give],
              [to, get],
            ] as const
          ).map(([seat, bundle]) => (
            <div key={seat} style={seatStyle(seat)}>
              <h3>
                <Avatar id={seatOf(game, seat)?.character ?? 0} seat={seat} />
                <span className="show-name">{nameOf(game, seat)}</span> gibt
              </h3>
              <BundleList game={game} bundle={bundle} />
            </div>
          ))}
        </div>
        <p>{nameOf(game, to)} entscheidet am Handy.</p>
      </div>
    </div>
  );
}

function DebtBoard({ game }: { game: MonopolyView }) {
  const { edition } = game;
  const { seat, amount } = game.debt!;
  const cash = seatOf(game, seat)?.cash ?? 0;
  const lack = Math.max(0, amount - cash);
  return (
    <div className="mp-dialog" role="status">
      <div className="mp-panel mp-debt" style={seatStyle(seat)}>
        <h2>{nameOf(game, seat)} braucht Geld</h2>
        <p>{debtText(game)}</p>
        <dl>
          <div>
            <dt>Schulden</dt>
            <dd>{money(edition, amount)}</dd>
          </div>
          <div>
            <dt>Bargeld</dt>
            <dd>{money(edition, cash)}</dd>
          </div>
          <div data-lack={lack > 0 || undefined}>
            <dt>{lack ? "Es fehlen" : "Reicht jetzt"}</dt>
            <dd>{lack ? money(edition, lack) : "✓"}</dd>
          </div>
        </dl>
        <Countdown game={game} />
      </div>
    </div>
  );
}

const rounds = (n: number) => n + (n === 1 ? " Runde" : " Runden");
const reasons: Record<EndReason, (game: MonopolyView) => string> = {
  last: () => "Alle anderen sind bankrott.",
  evaluated: ({ round }) => `Ausgewertet in Runde ${round}.`,
  rounds: ({ round }) => `Ausgewertet nach ${rounds(round)}.`,
};

export function Finale({
  game,
  players,
  online,
  again,
  lobby,
}: {
  game: MonopolyView;
  players: Player[];
  online: boolean;
  again: () => void;
  lobby: () => void;
}) {
  return (
    <div className="mp-end" aria-live="polite">
      <h1>{verdict(game)}</h1>
      {game.reason && <p>{reasons[game.reason](game)}</p>}
      <Results game={game} />
      <Encore label="Revanche" players={players} online={online} again={again} lobby={lobby} />
    </div>
  );
}

// Rangliste nach Vermögen, auch am Handy
export function Results({ game }: { game: MonopolyView }) {
  return (
    <ol className="show-ranks" aria-label="Rangliste">
      {(game.results ?? []).map(({ seat, rank, worth }) => {
        const player = seatOf(game, seat);
        return (
          <li key={seat} className={rank === 1 ? "first" : ""} style={seatStyle(seat)}>
            <span className="show-place">{rank}.</span>
            {player && <Avatar id={player.character} seat={player.seat} />}
            <span className="show-name">{nameOf(game, seat)}</span>
            <BotTag seat={seat} />
            <strong>{player?.out === undefined ? money(game.edition, worth) : "bankrott"}</strong>
          </li>
        );
      })}
    </ol>
  );
}
