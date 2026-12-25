// Monopoly: Overlays in der Mitte des Fernsehers. Die Phase entscheidet, es gibt immer nur eines.
import { isProperty, money, type EndReason, type MonopolyView } from "../../shared/monopoly.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Encore } from "../show/parts.tsx";
import { DeedCard } from "./parts.tsx";
import { logText, nameOf, seatOf, seatStyle, verdict } from "./util.ts";

export function Dialogs({ game }: { game: MonopolyView }) {
  const { phase, edition, card, log } = game;
  const actor = seatOf(game, game.actor);
  if (phase === "buy" && actor) {
    const tile = edition.tiles[actor.tile];
    return isProperty(tile) ? (
      <div key={game.step} className="mp-dialog">
        <DeedCard edition={edition} tile={tile} />
      </div>
    ) : null;
  }
  if (phase === "card" && card)
    return (
      <div key={card.n} className="mp-dialog" role="status">
        <div className="mp-draw" data-deck={card.deck}>
          <h2>{edition.labels[card.deck]}</h2>
          <p>{card.text}</p>
        </div>
      </div>
    );
  const last = log.at(-1);
  if (phase === "notice" && last) {
    const { title, sub } = logText(game, last);
    return (
      <div key={last.n} className="mp-dialog" role="status">
        <div className="mp-notice" style={seatStyle(last.seat)}>
          <strong>{title}</strong>
          {sub && <span>{sub}</span>}
        </div>
      </div>
    );
  }
  return null;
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
            {player && <Avatar id={player.character} />}
            <span className="show-name">{nameOf(game, seat)}</span>
            <BotTag seat={seat} />
            <strong>{player?.out === undefined ? money(game.edition, worth) : "bankrott"}</strong>
          </li>
        );
      })}
    </ol>
  );
}
