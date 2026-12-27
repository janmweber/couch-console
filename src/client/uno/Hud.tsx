// UNO: Overlay am Fernseher. 3D-Karten sind aus 3 m nicht sicher lesbar, deshalb steht alles Spielwichtige auch hier.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Seat, UnoEvent, UnoView } from "../../shared/uno.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { UnoCard } from "./Card.tsx";
import { bannerOf, cardsText, colorStyle, seatOf, seatStyle, statusOf, useClock } from "./util.ts";

const bannerMs = 1_400;
// Was bei mehreren Ereignissen auf einmal gezeigt wird. Eigene Karten mit Namen und Spruch gehen Effekten vor.
function weight(game: UnoView, { kind, card }: UnoEvent) {
  if (kind === "uno" || kind === "caught" || kind === "win") return 3;
  if (kind === "play" && game.edition.cards[card ?? ""]?.custom) return 2;
  return kind === "penalty" || kind === "swap" || kind === "rotate" || kind === "jump" || kind === "discard" ? 1 : 0;
}

// Das wichtigste neue Ereignis, höchstens 1,4 s. Beim ersten Bild nach dem Verbinden bleibt es leer.
function useBanner(game: UnoView) {
  const heard = useRef(game.log.at(-1)?.n ?? 0);
  const [event, setEvent] = useState<UnoEvent>();
  useEffect(() => {
    const fresh = game.log.filter((e) => e.n > heard.current && bannerOf(game, e));
    heard.current = game.log.at(-1)?.n ?? heard.current;
    const next = fresh.sort((a, b) => weight(game, a) - weight(game, b)).at(-1); // bei Gleichstand das neueste
    if (next) setEvent(next);
  }, [game]);
  useEffect(() => {
    if (!event) return;
    const id = setTimeout(() => setEvent(undefined), bannerMs);
    return () => clearTimeout(id);
  }, [event]);
  return event;
}

function Player({ game, seat }: { game: UnoView; seat: Seat }) {
  const clock = useClock(game);
  const active = game.actor === seat.seat;
  const asked = active && (game.phase === "turn" || game.phase === "choose");
  return (
    <li className="un-seat" style={seatStyle(seat.seat)} data-active={active || undefined} data-off={!seat.online || undefined}>
      <Avatar id={seat.character} seat={seat.seat} />
      {/* Die Uhr sitzt an der Figur, neben Kartenzahl und „UNO!“ wäre kein Platz. */}
      {asked && clock && (
        <span className="un-timer" role="timer" data-low={clock.seconds <= 5 || undefined}>
          {clock.seconds}
        </span>
      )}
      <div className="un-who">
        <span className="show-name">{seat.name}</span>
        <BotTag seat={seat.seat} />
      </div>
      <div className="un-count">
        <strong>{seat.handCount}</strong>
        {!seat.online ? (
          // Kurz, neben der Kartenzahl ist wenig Platz.
          <span aria-label={seat.auto ? "Autopilot" : undefined}>{seat.auto ? "🤖 Auto" : "offline"}</span>
        ) : seat.handCount === 1 ? (
          <span className="un-one" data-called={seat.uno}>
            {seat.uno ? game.edition.labels.uno : "1 Karte"}
          </span>
        ) : (
          <span>{seat.handCount ? "Karten" : "fertig"}</span>
        )}
      </div>
    </li>
  );
}

// Offene Strafe als wachsender Kartenstapel
function Penalty({ game }: { game: UnoView }) {
  const { penalty, rules, actor } = game;
  const counter = rules.stacking && seatOf(game, actor)?.handCount !== 0; // nach der letzten Karte gibt es keines
  return (
    <div className="un-stackup" role="status">
      <div className="un-heap" aria-hidden="true">
        {Array.from({ length: Math.min(12, penalty) }, (_, i) => (
          <span key={i} style={{ "--i": i } as CSSProperties} />
        ))}
      </div>
      <strong>+{penalty}</strong>
      {counter && <span className="un-counter">Kontern oder nehmen</span>}
    </div>
  );
}

export function Hud({ game }: { game: UnoView }) {
  const { seats, edition, top, color, direction, penalty, paused } = game;
  const event = useBanner(game);
  const banner = event && bannerOf(game, event);
  // Wie am Tisch: links von unten nach oben, rechts von oben nach unten.
  const half = Math.ceil(seats.length / 2);
  const sides = { left: seats.slice(0, half).reverse(), right: seats.slice(half) };
  return (
    <>
      <div className="un-top" role="status">
        {/* Ist der Fernseher selbst getrennt, liegt „Verbindung“ darüber. Sonst fehlt jedes Handy. */}
        <p className="un-status">{paused ? "Pause: Kein Handy verbunden" : statusOf(game)}</p>
      </div>
      {penalty > 0 && <Penalty game={game} />}
      {(["left", "right"] as const).map((side) => (
        <ul key={side} className="un-side" data-side={side}>
          {sides[side].map((seat) => (
            <Player key={seat.seat} game={game} seat={seat} />
          ))}
        </ul>
      ))}
      {top && (
        <div className="un-now">
          <div className="un-facts">
            <div className="un-way" role="img" aria-label={direction === 1 ? "Im Uhrzeigersinn" : "Gegen den Uhrzeigersinn"}>
              {direction === 1 ? "↻" : "↺"}
            </div>
            <div className="un-color" style={colorStyle(edition, color)}>
              <span>{color ? edition.colors[color].symbol : "?"}</span>
              <strong>{color ? edition.colors[color].name : "offen"}</strong>
            </div>
            <p>{cardsText(game.pileCount)} im Stapel</p>
          </div>
          <UnoCard edition={edition} card={top.card} color={top.color} sharp={1.3} />
        </div>
      )}
      {banner && (
        <div className="un-banner" key={event.n} style={colorStyle(edition, event.color ?? color)} aria-live="polite">
          {banner.pair && (
            <div className="un-pair" aria-hidden="true">
              {banner.pair.map((seat, i) => (
                <div key={seat} style={seatStyle(seat)} data-side={i ? "right" : "left"}>
                  <Avatar id={seatOf(game, seat)?.character ?? 0} seat={seat} />
                </div>
              ))}
              <b>⇄</b>
            </div>
          )}
          <strong>{banner.title}</strong>
          {banner.sub && <span>{banner.sub}</span>}
        </div>
      )}
    </>
  );
}
