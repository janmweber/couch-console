// Monopoly: Handy, reines 2D ohne Scrollen. Zeigt nur, was der Server meldet; die Knöpfe folgen `me.can`.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  isProperty,
  jailTries,
  money,
  type Can,
  type MonopolyAction,
  type MonopolyView,
  type Seat,
} from "../../shared/monopoly.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { PadHead, Wait } from "../show/parts.tsx";
import { Results } from "./Dialogs.tsx";
import { DeedCard, DicePair, Pips, Timer } from "./parts.tsx";
import { logText, seatOf, seatStyle, statusOf, verdict } from "./util.ts";

type Send = (action: MonopolyAction) => void;
type Props = { game: MonopolyView; player: Player; online: boolean; send: Send };

const next = "Du bist bei der nächsten Partie dabei.";

export function MonopolyPad({ game, player, online, send }: Props) {
  const { phase, me, edition, dice } = game;
  const self = seatOf(game, player.seat);
  const asked = Object.keys(me?.can ?? {}).length > 0;
  useBuzz(asked, online);

  if (phase === "setup")
    return (
      <>
        <PadHead player={player} />
        <Wait title="Monopoly" text="Würfle am Handy, kaufe Straßen und kassiere Miete. Gleich geht es los.">
          <p className="mp-note">Edition: {edition.title}</p>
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

  const playing = self && self.out === undefined ? self : undefined;
  const { title, text } = say(game, playing);
  const landed = dice && phase !== "turn" && phase !== "rolling";
  return (
    <>
      <div className="show-me" style={seatStyle(player.seat)}>
        <Avatar id={player.character} />
        <span className="show-name">{player.name}</span>
        {playing && <strong>{money(edition, playing.cash)}</strong>}
        {asked && <Timer game={game} />}
      </div>
      <div className="mp-act">
        <div className="mp-say" aria-live="polite">
          {landed && !asked && <DicePair dice={dice} />}
          <h1>{title}</h1>
          {text && <p>{text}</p>}
          {!self && <p className="mp-note">Du schaust zu. {next}</p>}
          {self && !playing && <p className="mp-note">Du bist bankrott und schaust jetzt zu.</p>}
        </div>
        {asked && playing && <Actions key={game.step} game={game} self={playing} online={online} send={send} />}
      </div>
      {playing && (
        <div className="mp-own">
          <Pips game={game} seat={playing.seat} />
          {playing.pardons > 0 && (
            <span>
              {playing.pardons} × {edition.labels.pardon}
            </span>
          )}
        </div>
      )}
      <ul className="mp-others" aria-label="Mitspieler">
        {game.seats
          .filter((s) => s !== playing)
          .map((s) => (
            <Other key={s.seat} game={game} seat={s} />
          ))}
      </ul>
      {game.paused && online && (
        <div className="show-lost" role="status">
          Pause – der Fernseher ist getrennt
        </div>
      )}
    </>
  );
}

// Überschrift und Zusatz der Aktionsfläche
function say(game: MonopolyView, self?: Seat): { title: string; text?: string } {
  const { phase, edition, move, again, card } = game;
  const last = game.log.at(-1);
  const event = last && logText(game, last);
  if (phase === "notice" && event) return { title: event.title, text: event.sub };
  if (!self || game.actor !== self.seat)
    return { title: statusOf(game), text: phase === "card" ? card?.text : event && event.title };
  switch (phase) {
    case "turn":
      if (self.jail !== undefined) return { title: edition.labels.jail, text: "Ein Pasch befreit dich sofort." };
      return again ? { title: "Pasch!", text: "Du bist noch einmal dran." } : { title: "Du bist dran!" };
    case "rolling":
      return { title: "Die Würfel rollen …" };
    case "moving":
      return move?.kind === "jail"
        ? { title: "Erwischt!", text: edition.labels.jail }
        : { title: edition.tiles[self.tile].name, text: "Du ziehst weiter." };
    case "card":
      return { title: card ? edition.labels[card.deck] : "", text: card?.text };
    case "buy":
      return { title: "Willst du kaufen?" };
    default:
      return { title: "Zug beenden?", text: event?.title };
  }
}

// Vibriert, wenn dieses Handy eine Entscheidung treffen soll und den Wechsel miterlebt hat.
function useBuzz(asked: boolean, online: boolean) {
  const before = useRef<boolean>(undefined);
  useEffect(() => {
    if (before.current === false && asked) navigator.vibrate?.(50);
    before.current = online ? asked : undefined;
  }, [asked, online]);
}

// ---------- Knöpfe ----------

const guardMs = 250; // nach jedem Schritt, damit ein Doppeltipp nicht den nächsten Knopf trifft

function Actions({ game, self, online, send }: { game: MonopolyView; self: Seat; online: boolean; send: Send }) {
  const { edition } = game;
  const { labels, rules } = edition;
  const can = game.me!.can;
  const until = useRef(0);
  useLayoutEffect(() => void (until.current = performance.now() + guardMs), []);
  // Zeigt sofort, dass der Tipp angekommen ist. Was daraus wird, sagt erst die nächste Ansicht.
  const [sent, setSent] = useState<keyof Can>();
  const button = (type: keyof Can, look: "mp-big" | "mp-quiet", label: ReactNode) =>
    can[type] && (
      <Tap
        className={look}
        disabled={!online}
        sent={sent === type}
        tap={() => {
          if (performance.now() < until.current) return;
          setSent(type);
          send({ type });
        }}
      >
        {label}
      </Tap>
    );
  const tile = edition.tiles[self.tile];
  const jailed = self.jail !== undefined;
  return (
    <>
      {can.buy && isProperty(tile) && <DeedCard edition={edition} tile={tile} short />}
      <div className="mp-buttons" data-pair={can.buy}>
        {button("roll", "mp-big", jailed ? `Würfeln (Versuch ${self.jail! + 1} von ${jailTries})` : game.again ? "Noch einmal würfeln" : "Würfeln")}
        {button("bail", "mp-quiet", "Kaution · " + money(edition, rules.bail))}
        {button("pardon", "mp-quiet", "Karte einsetzen")}
        {button("buy", "mp-big", "Kaufen · " + (isProperty(tile) ? money(edition, tile.price) : ""))}
        {button("decline", "mp-quiet", "Nicht kaufen")}
        {button("next", "mp-big", "Weiter")}
        {button("end", "mp-big", "Zug beenden")}
      </div>
    </>
  );
}

// Reagiert schon beim Aufsetzen des Fingers; `onClick` bleibt für die Tastatur.
function Tap({
  className,
  disabled,
  sent,
  tap,
  children,
}: {
  className: string;
  disabled: boolean;
  sent: boolean;
  tap: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      data-sent={sent || undefined}
      onPointerDown={(e) => e.button === 0 && !disabled && tap()}
      onClick={(e) => e.detail === 0 && tap()}
    >
      {children}
    </button>
  );
}

function Other({ game, seat }: { game: MonopolyView; seat: Seat }) {
  const { edition } = game;
  const out = seat.out !== undefined;
  return (
    <li
      style={seatStyle(seat.seat)}
      data-active={game.actor === seat.seat || undefined}
      data-out={out || undefined}
      data-off={(!seat.online && !out) || undefined}
    >
      <Avatar id={seat.character} />
      <div>
        <div className="mp-other-name">
          <span className="show-name">{seat.name}</span>
          <BotTag seat={seat.seat} />
        </div>
        <span className="mp-other-cash">
          {out ? "bankrott" : money(edition, seat.cash)}
          {!out && (seat.online ? seat.jail !== undefined && " · ⛓" : " · offline")}
        </span>
      </div>
    </li>
  );
}
