// UNO: Rangliste mit Restkarten und Punkten, am Fernseher und am Handy
import type { UnoView } from "../../shared/uno.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { countPoints } from "../show/parts.tsx";
import { cardsText, nameOf, seatOf, seatStyle } from "./util.ts";

export function Results({ game }: { game: UnoView }) {
  return (
    <ol className="show-ranks" aria-label="Rangliste">
      {(game.results ?? []).map(({ seat, rank, points, cards }) => {
        const player = seatOf(game, seat);
        return (
          <li key={seat} className={rank === 1 ? "first" : ""} style={seatStyle(seat)}>
            <span className="show-place">{rank}.</span>
            {player && <Avatar id={player.character} seat={seat} />}
            <span className="show-name">{nameOf(game, seat)}</span>
            <BotTag seat={seat} />
            <strong>{cards ? `${cardsText(cards)} · ${countPoints(points)}` : "fertig"}</strong>
          </li>
        );
      })}
    </ol>
  );
}
