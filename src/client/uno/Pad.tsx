// UNO: Handy, reines 2D ohne Scrollen. Zeigt nur, was der Server meldet; Karten und Knöpfe folgen `me.can`.
import { useEffect, useRef } from "react";
import { colorIds, type UnoAction, type UnoView } from "../../shared/uno.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { Tap } from "../monopoly/pad/Tap.tsx";
import { PadHead, Wait } from "../show/parts.tsx";
import { UnoCard } from "./Card.tsx";
import { Hand } from "./pad/Hand.tsx";
import { Results } from "./Results.tsx";
import { askedBy, cardsText, colorStyle, nameOf, seatStyle, statusOf, useClock, verdict } from "./util.ts";

type Send = (action: UnoAction) => void;
type Props = { game: UnoView; player: Player; online: boolean; send: Send };

const next = "Du bist bei der nächsten Partie dabei.";

// Kurzes Vibrieren, wenn man dran ist oder erwischt wurde
function useBuzz(game: UnoView, seat: number, online: boolean) {
  const asked = askedBy(game.me?.can) && online;
  useEffect(() => {
    if (asked) navigator.vibrate?.(60);
  }, [asked]);
  const caught = game.log.filter((e) => e.kind === "caught" && e.seat === seat).at(-1)?.n ?? 0;
  const known = useRef(caught);
  useEffect(() => {
    if (caught > known.current) navigator.vibrate?.([80, 60, 80]);
    known.current = caught;
  }, [caught]);
}

export function UnoPad({ game, player, online, send }: Props) {
  const { phase, me, edition } = game;
  const clock = useClock(game);
  useBuzz(game, player.seat, online);

  if (phase === "setup")
    return (
      <>
        <PadHead player={player} />
        <Wait title="UNO" text="Deine Karten erscheinen hier, der Tisch steht am Fernseher. Gleich geht es los.">
          <p className="un-note">Edition: {edition.name}</p>
        </Wait>
      </>
    );
  if (phase === "finished") {
    const mine = game.results?.find((r) => r.seat === player.seat);
    return (
      <>
        <PadHead player={player} />
        <Wait
          title={mine?.rank === 1 ? "Gewonnen!" : verdict(game)}
          text={mine ? `Platz ${mine.rank} von ${game.seats.length}` : next}
        >
          <Results game={game} />
        </Wait>
      </>
    );
  }
  if (!me || me.spectator)
    return (
      <>
        <PadHead player={player} />
        <Table game={game} />
        <ul className="un-list">
          {game.seats.map((s) => (
            <li key={s.seat} className="show-plate" style={seatStyle(s.seat)}>
              <Avatar id={s.character} />
              <span className="show-name">{s.name}</span>
              <BotTag seat={s.seat} />
              <strong>{cardsText(s.handCount)}</strong>
            </li>
          ))}
        </ul>
        <p className="un-say">{next}</p>
      </>
    );

  const { can, hand } = me;
  const on = game.top?.n ?? 0;
  const asked = askedBy(can);
  const locked = !online || game.paused;
  const play = (card: number) => send({ type: "play", card, on });
  const drawn = can.keep ? hand.find((c) => c.id === me.drawn) : undefined;
  const jump = can.jump[0]; // alle passenden sind gleich
  return (
    <>
      <div className="show-me" style={seatStyle(player.seat)}>
        <Avatar id={player.character} />
        <span className="show-name">{player.name}</span>
        <strong>{cardsText(hand.length)}</strong>
        {asked && clock && (
          <span className="un-timer" role="timer" data-low={clock.seconds <= 5 || undefined}>
            {clock.seconds}
          </span>
        )}
      </div>
      <Table game={game} mine={asked} jump={!!can.jump.length} />
      <div className="un-field">
        <Hand edition={edition} hand={hand} playable={can.play} jumpable={can.jump} choosing={asked} disabled={locked} play={play} />
        {can.colors && (
          <div className="un-over un-colors" role="group" aria-label={edition.labels.wild}>
            {colorIds.map((color) => (
              <Tap
                key={color}
                className="un-pick"
                style={colorStyle(edition, color)}
                disabled={locked}
                tap={() => send({ type: "color", color })}
              >
                <span>{edition.colors[color].symbol}</span>
                <strong>{edition.colors[color].name}</strong>
                <small>{cardsText(hand.filter((c) => c.color === color).length)}</small>
              </Tap>
            ))}
          </div>
        )}
        {can.targets && (
          <div className="un-over un-targets" role="group" aria-label={edition.labels.swap}>
            <p>Mit wem?</p>
            {game.seats
              .filter((s) => can.targets!.includes(s.seat))
              .map((s) => (
                <Tap
                  key={s.seat}
                  className="un-target"
                  style={seatStyle(s.seat)}
                  disabled={locked}
                  tap={() => send({ type: "target", seat: s.seat })}
                >
                  <Avatar id={s.character} />
                  <strong>{s.name}</strong>
                  <small>{cardsText(s.handCount)}</small>
                </Tap>
              ))}
          </div>
        )}
        {drawn && (
          <div className="un-over un-drawn">
            <p>Du hast gezogen:</p>
            <UnoCard edition={edition} card={drawn.card} color={drawn.color} sharp={1.5} />
            <div>
              <Tap className="show-quiet" disabled={locked} tap={() => send({ type: "keep" })}>
                Behalten
              </Tap>
              <Tap className="show-go" disabled={locked} tap={() => play(drawn.id)}>
                Legen
              </Tap>
            </div>
          </div>
        )}
      </div>
      <Shouts game={game} locked={locked} send={send} />
      <div className="un-main">
        {/* Eigene Schlüssel: Jeder Knopf erscheint neu und schluckt so den ersten Moment lang Doppeltipps. */}
        {can.draw !== undefined ? (
          <Tap key="draw" className="show-go" disabled={locked} tap={() => send({ type: "draw" })}>
            {!can.draw ? "Passen" : game.penalty ? `${cardsText(game.penalty)} nehmen` : edition.labels.draw}
          </Tap>
        ) : jump !== undefined ? (
          <Tap key="jump" className="un-jumpin" disabled={locked} tap={() => play(jump)}>
            Dazwischen!
          </Tap>
        ) : (
          <p className="un-say" role="status">
            {!online
              ? "Verbindung unterbrochen"
              : game.paused
                ? "Pause: Der Fernseher ist getrennt"
                : can.colors
                  ? "Welche Farbe?"
                  : statusOf(game)}
          </p>
        )}
      </div>
    </>
  );
}

// Oberste Karte, aktive Farbe, Richtung und wer dran ist
function Table({ game, mine = false, jump = false }: { game: UnoView; mine?: boolean; jump?: boolean }) {
  const { top, color, edition, direction, penalty } = game;
  return (
    <div className="un-table" data-mine={mine || undefined} data-jump={jump || undefined}>
      {top && <UnoCard edition={edition} card={top.card} color={top.color} />}
      <div>
        <strong>
          {jump ? "Du kannst dazwischenwerfen!" : mine ? (penalty ? `+${penalty}: kontern oder nehmen` : "Du bist dran!") : statusOf(game)}
        </strong>
        <span className="un-chip" style={colorStyle(edition, color)}>
          {color ? `${edition.colors[color].symbol} ${edition.colors[color].name}` : "Farbe offen"}
        </span>
      </div>
      <span className="un-way" role="img" aria-label={direction === 1 ? "Im Uhrzeigersinn" : "Gegen den Uhrzeigersinn"}>
        {direction === 1 ? "↻" : "↺"}
      </span>
    </div>
  );
}

// „UNO!“ und „ERWISCHT!“ in einer eigenen Reihe, die ihren Platz immer behält
function Shouts({ game, locked, send }: { game: UnoView; locked: boolean; send: Send }) {
  const { me, owed, edition } = game;
  const { can, called } = me!;
  return (
    <div className="un-shouts">
      {can.uno && (
        <Tap key="uno" className="un-uno" disabled={locked} tap={() => send({ type: "uno" })}>
          {edition.labels.uno}
        </Tap>
      )}
      {called && <p className="un-say">Gerufen</p>}
      {can.catch && owed && (
        <Tap key={"catch" + owed.n} className="un-catch" disabled={locked} tap={() => send({ type: "catch", seat: owed.seat, n: owed.n })}>
          {edition.labels.catch.toUpperCase()} <small>{nameOf(game, owed.seat)}</small>
        </Tap>
      )}
    </div>
  );
}
