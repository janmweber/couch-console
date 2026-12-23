import type { CSSProperties } from "react";
import {
  handText,
  handValue,
  isBlackjack,
  type BlackjackView,
  type Card,
} from "../../../shared/casino/blackjack.ts";
import type { TableView } from "../../../shared/casino/types.ts";
import { CardBack, CardFace } from "../../tavern/Cards.tsx";
import { hue, money, nameOf, useElapsed, viewOf } from "../util.ts";
import type { HudProps, PadProps, PlayProps } from "./index.ts";
import { SingleField } from "./SingleField.tsx";

const known = (cards: readonly (Card | null)[]) => cards.filter((card): card is Card => !!card);

// Solange eine Karte verdeckt liegt, zählt nur die offene.
function dealerText(dealer: BlackjackView["dealer"]) {
  const open = known(dealer);
  if (!open.length) return "";
  return open.length < dealer.length || open.length < 2 ? String(handValue(open).sum) : handText(open);
}

export function blackjackOutcome(game: TableView) {
  const view = viewOf(game, "blackjack");
  if (!view?.dealer.length) return;
  const cards = known(view.dealer);
  const { sum } = handValue(cards);
  return "Croupier: " + (sum > 21 ? `überkauft mit ${sum}` : isBlackjack(cards) ? "Blackjack" : sum);
}

// Sekunden bis zum automatischen Halten, für die Hand am Zug.
function useTurnSeconds(round: number, turn: BlackjackView["turn"]) {
  const spent = useElapsed(`${round}:${turn?.n}`, turn && { elapsed: turn.total - turn.left });
  return turn && Math.max(0, Math.ceil((turn.total - spent) / 1000));
}

const crowd = 5; // ab der nächsten Hand reicht der Platz nur noch für die Summe

// Schilder über den Händen.
export function BlackjackLabels({ game, table }: HudProps) {
  const view = viewOf(table.game, "blackjack");
  const seconds = useTurnSeconds(table.round, view?.turn);
  if (!view) return null;
  const { hands, dealer, turn } = view;
  return (
    <>
      {dealer.length > 0 && (
        <div className="cs-label cs-dealer" data-anchor="dealer" data-mid>
          <span>Croupier</span>
          <strong>{dealerText(dealer)}</strong>
        </div>
      )}
      {hands.map((hand) =>
        hand.cards.length ? (
          <div
            key={hand.seat}
            className="cs-label cs-sum"
            style={hue(hand.seat)}
            data-anchor={"hand:" + hand.seat}
            data-state={hand.state}
          >
            {hands.length <= crowd && <span className="cs-name">{nameOf(game, hand.seat)}</span>}
            <strong>{handText(hand.cards)}</strong>
            {turn?.seat === hand.seat && <span className="cs-time">{seconds}</span>}
          </div>
        ) : null,
      )}
    </>
  );
}

// Flache Bühne: Croupier oben, darunter alle Hände nebeneinander.
export function BlackjackFlat({ game, table }: HudProps) {
  const view = viewOf(table.game, "blackjack");
  const seconds = useTurnSeconds(table.round, view?.turn);
  if (!view) return null;
  const { hands, dealer, turn } = view;
  if (!hands.length)
    return (
      <div className="cs-felt cs-print">
        <strong>Blackjack zahlt 3 zu 2</strong>
        <span>Der Croupier hält auf jeder 17</span>
      </div>
    );
  return (
    <div className="cs-felt cs-deal">
      <div className="cs-croupier">
        <span>Croupier</span>
        <Cards cards={dealer} room={5} />
        <strong>{dealerText(dealer)}</strong>
      </div>
      <ul>
        {hands.map((hand) => (
          <li key={hand.seat} className="cs-panel" style={hue(hand.seat)} data-state={hand.state}>
            <span className="cs-name">{nameOf(game, hand.seat)}</span>
            <Cards cards={hand.cards} room={2.1} />
            <strong>{hand.cards.length ? handText(hand.cards) : "–"}</strong>
            {turn?.seat === hand.seat && <span className="cs-time">{seconds}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BlackjackHeadline({ game, table }: HudProps) {
  const view = viewOf(table.game, "blackjack");
  if (!view) return null;
  if (table.stage === "payout") return <strong>{blackjackOutcome(view)}</strong>;
  const { beat, turn, hands } = view;
  if (beat?.name === "deal") return <strong>Die Karten kommen</strong>;
  if (beat?.name === "dealer")
    return (
      <>
        <strong>Der Croupier ist dran</strong>
        <span>{dealerText(view.dealer)}</span>
      </>
    );
  const hand = turn && hands.find((h) => h.seat === turn.seat);
  if (!hand) return <strong>Weiter geht’s …</strong>;
  return (
    <>
      <strong>{nameOf(game, hand.seat)} ist am Zug</strong>
      <span>
        {handText(hand.cards)} · Einsatz {money(hand.stake)}
      </span>
    </>
  );
}

export function BlackjackPad(props: PadProps) {
  return (
    <SingleField {...props} spot="hand" name="Deine Hand">
      Gewinn 2× · Blackjack 2,5× · Gleichstand Einsatz zurück
    </SingleField>
  );
}

const stateText = { wait: "Gleich bist du dran", turn: "", stand: "Du hältst", bust: "Überkauft", blackjack: "Blackjack!" };

export function BlackjackPlay({ table, account, online, move }: PlayProps) {
  const view = viewOf(table.game, "blackjack");
  const hand = view?.hands.find((h) => h.seat === account.seat);
  const turn = view?.turn?.seat === account.seat ? view.turn : undefined;
  const seconds = useTurnSeconds(table.round, turn);
  if (!view || !hand) return null;
  const act = (type: "hit" | "stand" | "double") => () => turn && move({ type, turn: turn.n });
  return (
    <div className="cs-betting cs-split cs-blackjack">
      <div className="cs-main">
        <div className="cs-row" aria-label={"Croupier: " + dealerText(view.dealer)}>
          <span>Croupier {dealerText(view.dealer)}</span>
          <Cards cards={view.dealer} room={3.2} />
        </div>
        <div className="cs-own">
          <Cards cards={hand.cards} room={2.7} />
          <strong>{hand.cards.length ? handText(hand.cards) : " "}</strong>
        </div>
      </div>
      <div className="cs-side">
        <p className="cs-placed" role="status">
          {turn
            ? "Du bist am Zug!"
            : view.beat?.name === "deal"
              ? "Karten werden ausgeteilt"
              : view.beat?.name === "dealer"
                ? "Der Croupier ist dran"
                : stateText[hand.state]}{" "}
          · Einsatz {money(hand.stake)}
        </p>
        <div className="cs-moves">
          <button className="cs-go" disabled={!online || !turn} onClick={act("hit")}>
            Ziehen
          </button>
          <button className="cs-go" disabled={!online || !turn} onClick={act("stand")}>
            Halten{seconds !== undefined && ` (${seconds})`}
          </button>
          <button className="cs-go" disabled={!online || !turn?.double} onClick={act("double")}>
            Verdoppeln
          </button>
        </div>
      </div>
    </div>
  );
}

// Aufgefächerte Karten. `room`: Platz in Kartenbreiten, volle Hände rücken enger zusammen.
function Cards({ cards, room }: { cards: readonly (Card | null)[]; room: number }) {
  const step = Math.min(0.7, (room - 1) / Math.max(1, cards.length - 1));
  return (
    <div className="cs-hand-cards" style={{ "--step": step } as CSSProperties}>
      {cards.map((card, i) => (
        <div key={i}>{card ? <CardFace rank={card.rank} suit={card.suit} /> : <CardBack />}</div>
      ))}
    </div>
  );
}
