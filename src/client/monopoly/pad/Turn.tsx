// Monopoly: Reiter „Zug“ – was gerade passiert und welche Knöpfe `me.can` erlaubt.
import { useState, type ReactNode } from "react";
import { isProperty, jailTries, money, nextRelief, type MonopolyView, type Seat } from "../../../shared/monopoly.ts";
import { BundleList, DeedCard, DicePair } from "../parts.tsx";
import { askedBy, debtText, logText, nameOf, statusOf } from "../util.ts";
import { Tap, type Send } from "./Tap.tsx";

type Props = { game: MonopolyView; self: Seat; online: boolean; send: Send };

export function Say({ game, self, children }: { game: MonopolyView; self?: Seat; children?: ReactNode }) {
  const { title, text } = say(game, self);
  const { dice, phase } = game;
  const landed = dice && (phase === "moving" || phase === "notice" || phase === "card" || phase === "manage");
  return (
    <div className="mp-say" aria-live="polite">
      {landed && !askedBy(game.me?.can) && <DicePair dice={dice} />}
      <h1>{title}</h1>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}

// Überschrift und Zusatz der Aktionsfläche
function say(game: MonopolyView, self?: Seat): { title: string; text?: string } {
  const { phase, edition, move, again, card, notice, auction, trade, debt } = game;
  const last = game.log.at(-1);
  const event = last && logText(game, last);
  if (phase === "notice" && notice) {
    const { title, sub } = logText(game, notice);
    return { title, text: sub };
  }
  if (phase === "auction" && auction) {
    const { leader, price } = auction;
    if (leader === undefined) return { title: edition.tiles[auction.tile].name, text: "Noch kein Gebot" };
    const mine = leader === self?.seat;
    return { title: money(edition, price), text: mine ? "Du führst!" : `${nameOf(game, leader)} führt` };
  }
  if (phase === "trade" && trade) {
    if (trade.to === self?.seat) return { title: `${nameOf(game, trade.from)} will tauschen` };
    if (trade.from === self?.seat) return { title: `Warten auf ${nameOf(game, trade.to)} …` };
    return { title: statusOf(game) };
  }
  if (phase === "debt" && debt) {
    if (debt.seat !== self?.seat) return { title: statusOf(game), text: `${money(edition, debt.amount)} · ${debtText(game)}` };
    const lack = debt.amount - self.cash;
    return {
      title: lack > 0 ? `Dir fehlen ${money(edition, lack)}` : "Das Geld reicht jetzt",
      text: `${money(edition, debt.amount)} · ${debtText(game)}`,
    };
  }
  if (phase === "intro") return { title: statusOf(game), text: "Deine Straßen stehen unter „Mein Besitz“." };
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

export function Actions(props: Props) {
  const { game, self, online, send } = props;
  const { edition, phase } = game;
  const { rules } = edition;
  const can = game.me!.can;
  if (phase === "auction") return <Bids {...props} />;
  if (phase === "trade") return <Answer {...props} />;
  if (phase === "debt") return can.bankrupt ? <Debts {...props} /> : null;
  if (!askedBy(can)) return null;
  const button = (type: "roll" | "bail" | "pardon" | "buy" | "decline" | "next" | "end", look: "mp-big" | "mp-quiet", label: ReactNode) =>
    can[type] && (
      <Tap className={look} disabled={!online} tap={() => send({ type })}>
        {label}
      </Tap>
    );
  const tile = edition.tiles[self.tile];
  const buying = phase === "buy" && isProperty(tile);
  return (
    <>
      {buying && <DeedCard edition={edition} tile={tile} short />}
      <div className="mp-buttons" data-pair={(can.buy && can.decline) || undefined}>
        {button(
          "roll",
          "mp-big",
          self.jail !== undefined
            ? `Würfeln (Versuch ${self.jail + 1} von ${jailTries})`
            : game.again
              ? "Noch einmal würfeln"
              : "Würfeln",
        )}
        {button("bail", "mp-quiet", "Kaution · " + money(edition, rules.bail))}
        {button("pardon", "mp-quiet", "Karte einsetzen")}
        {button("buy", "mp-big", "Kaufen · " + (isProperty(tile) ? money(edition, tile.price) : ""))}
        {button("decline", "mp-quiet", "Versteigern")}
        {button("next", "mp-big", "Weiter")}
        {button("end", "mp-big", "Zug beenden")}
      </div>
    </>
  );
}

// Der Zielbetrag steht auf dem Knopf und geht so an den Server: Zwei gleichzeitige „+50“ überbieten sich nicht.
function Bids({ game, self, online, send }: Props) {
  const { edition } = game;
  const auction = game.auction!;
  const { bids, pass } = game.me!.can;
  const tile = edition.tiles[auction.tile];
  const card = isProperty(tile) && <DeedCard edition={edition} tile={tile} short />;
  if (!pass)
    return (
      <>
        {card}
        {auction.leader !== self.seat && <p className="mp-note mp-center">Du bist bei dieser Auktion raus.</p>}
      </>
    );
  return (
    <>
      {card}
      {!bids?.length && <p className="mp-note mp-center">Zu wenig Bargeld. Geld gibt es unter „Mein Besitz“.</p>}
      <div className="mp-buttons">
        <div className="mp-bids" key={auction.price}>
          {edition.rules.bidSteps.map((by) => {
            const to = auction.price + by;
            return (
              <Tap
                key={by}
                className="mp-big"
                disabled={!online || !bids?.includes(to)}
                tap={() => send({ type: "bid", n: auction.n, to })}
              >
                +{by.toLocaleString("de-DE")}
                <small>{money(edition, to)}</small>
              </Tap>
            );
          })}
        </div>
        <Tap className="mp-quiet" disabled={!online} tap={() => send({ type: "pass", n: auction.n })}>
          Passen
        </Tap>
      </div>
    </>
  );
}

function Answer({ game, self, online, send }: Props) {
  const trade = game.trade!;
  const { answer, withdraw } = game.me!.can;
  if (trade.from !== self.seat && trade.to !== self.seat) return null;
  const [gives, gets] = trade.from === self.seat ? [trade.give, trade.get] : [trade.get, trade.give];
  return (
    <>
      <div className="mp-swap" data-many={Math.max(gives.tiles.length, gets.tiles.length) > 4 || undefined}>
        <div>
          <h2>Du bekommst</h2>
          <BundleList game={game} bundle={gets} />
        </div>
        <div>
          <h2>Du gibst</h2>
          <BundleList game={game} bundle={gives} />
        </div>
      </div>
      <div className="mp-buttons" data-pair={answer}>
        {answer && (
          <>
            <Tap className="mp-big" disabled={!online} tap={() => send({ type: "answer", n: trade.n, accept: true })}>
              Annehmen
            </Tap>
            <Tap className="mp-quiet" disabled={!online} tap={() => send({ type: "answer", n: trade.n, accept: false })}>
              Ablehnen
            </Tap>
          </>
        )}
        {withdraw && (
          <Tap className="mp-quiet" disabled={!online} tap={() => send({ type: "withdraw", n: trade.n })}>
            Zurückziehen
          </Tap>
        )}
      </div>
    </>
  );
}

function Debts({ game, self, online, send }: Props) {
  const { edition, deeds } = game;
  const { pay } = game.me!.can;
  const { labels } = edition;
  const [asking, setAsking] = useState(false);
  if (asking)
    return (
      <>
        <p className="mp-note mp-center">Wirklich aufgeben? Du verlierst alles und scheidest aus.</p>
        <div className="mp-buttons" data-pair>
          <Tap key="stay" className="mp-big" tap={() => setAsking(false)}>
            Weiterspielen
          </Tap>
          <Tap key="quit" className="mp-quiet mp-danger" disabled={!online} tap={() => send({ type: "bankrupt" })}>
            Bankrott
          </Tap>
        </div>
      </>
    );
  const relief = pay ? undefined : nextRelief(edition, deeds, self.seat);
  return (
    <div className="mp-buttons">
      {pay && (
        <Tap className="mp-big" disabled={!online} tap={() => send({ type: "pay" })}>
          Begleichen
        </Tap>
      )}
      {relief && (
        <Tap
          key={relief.type + relief.tile + (deeds[relief.tile]?.level ?? 0)}
          className="mp-big"
          disabled={!online}
          tap={() =>
            send(relief.type === "sell" ? { type: "sell", tile: relief.tile, to: relief.to } : { type: "mortgage", tile: relief.tile })
          }
        >
          {relief.type === "mortgage" ? labels.mortgage : `${relief.to === 4 ? labels.hotel : labels.house} verkaufen`}:{" "}
          {edition.tiles[relief.tile].short}
          <small>+{money(edition, relief.amount)}</small>
        </Tap>
      )}
      {!pay && !relief && <p className="mp-note mp-center">Zu Geld machen lässt sich nichts mehr. Vielleicht hilft ein Handel?</p>}
      <Tap className="mp-quiet mp-danger" disabled={!online} tap={() => setAsking(true)}>
        Bankrott erklären
      </Tap>
    </div>
  );
}
