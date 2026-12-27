// UNO: Zuschauer-Ansicht für alle, die gerade nicht mitspielen. Zeigt nur, was offen auf dem Tisch liegt, von den Händen
// also allein die Anzahl der Karten.
import type { UnoView } from "../../../shared/uno.ts";
import { BotTag } from "../../BotTag.tsx";
import { Avatar } from "../../Character.tsx";
import { UnoCard } from "../Card.tsx";
import { cardsText, colorStyle, logText, seatStyle, statusOf } from "../util.ts";

export function Watch({ game, note }: { game: UnoView; note: string }) {
  const { top, color, edition, direction, penalty, pileCount, seats, actor, paused, log } = game;
  return (
    <div className="un-watch">
      <section className="un-watch-table" aria-label="Tisch">
        {top && <UnoCard edition={edition} card={top.card} color={top.color} />}
        <div>
          <strong role="status">{paused ? "Pause" : statusOf(game)}</strong>
          <span className="un-chip" style={colorStyle(edition, color)}>
            {color ? `${edition.colors[color].symbol} ${edition.colors[color].name}` : "Farbe offen"}
          </span>
          <small>
            {penalty > 0 && `Strafe +${penalty} · `}
            {cardsText(pileCount)} im Stapel
          </small>
        </div>
        <span className="un-way" role="img" aria-label={direction === 1 ? "Im Uhrzeigersinn" : "Gegen den Uhrzeigersinn"}>
          {direction === 1 ? "↻" : "↺"}
        </span>
      </section>
      <ul className="un-watch-seats" aria-label="Mitspieler">
        {seats.map((s) => (
          <li
            key={s.seat}
            className="un-watch-seat"
            style={seatStyle(s.seat)}
            data-active={s.seat === actor || undefined}
            data-off={!s.online || undefined}
          >
            <Avatar id={s.character} seat={s.seat} />
            <span className="show-name">{s.name}</span>
            <BotTag seat={s.seat} />
            <strong aria-label={cardsText(s.handCount)} data-one={s.handCount === 1 || undefined}>
              {s.handCount}
            </strong>
          </li>
        ))}
      </ul>
      <ul className="un-watch-log" aria-label="Zuletzt">
        {log
          .map((event) => ({ n: event.n, text: logText(game, event) }))
          .filter(({ text }) => text)
          .slice(-3)
          .reverse()
          .map(({ n, text }) => (
            <li key={n}>{text}</li>
          ))}
      </ul>
      <p className="un-watch-note">{note}</p>
    </div>
  );
}
