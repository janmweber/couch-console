// Monopoly: Handy, reines 2D ohne Scrollen. Zeigt nur, was der Server meldet; die Knöpfe folgen `me.can`.
import { useEffect, useRef, useState } from "react";
import { money, type MonopolyView, type Seat } from "../../shared/monopoly.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { PadHead, Wait } from "../show/parts.tsx";
import { Results } from "./Dialogs.tsx";
import { Estate } from "./pad/Estate.tsx";
import { Figures } from "./pad/Figures.tsx";
import { Tap, type Send } from "./pad/Tap.tsx";
import { noDraft, TradeTab, type Draft } from "./pad/Trade.tsx";
import { Actions, Say } from "./pad/Turn.tsx";
import { Watch } from "./pad/Watch.tsx";
import { Pips, Timer } from "./parts.tsx";
import { askedBy, seatOf, seatStyle, verdict } from "./util.ts";

type Props = { game: MonopolyView; player: Player; online: boolean; send: Send };
type Tab = "turn" | "estate" | "trade";
const tabs: Record<Tab, string> = { turn: "Zug", estate: "Mein Besitz", trade: "Handel" };

const next = "Du bist bei der nächsten Partie dabei.";

export function MonopolyPad({ game, player, online, send }: Props) {
  const { phase, me, edition, notice } = game;
  const self = seatOf(game, player.seat);
  const asked = askedBy(me?.can);
  useBuzz(asked, online);

  const [tab, setTab] = useState<Tab>("turn");
  const [open, setOpen] = useState<number>();
  const [draft, setDraft] = useState<Draft>(noDraft);
  // Auktion, Angebot und Schulden verlangen sofort eine Antwort: Das Handy springt auf „Zug“, der Entwurf bleibt.
  const urgent = me?.can.pass
    ? "auction" + game.auction?.n
    : me?.can.answer
      ? "trade" + game.trade?.n
      : me?.can.bankrupt
        ? "debt" + game.debt?.kind + game.debt?.amount
        : undefined;
  useEffect(() => {
    if (urgent) setTab("turn");
  }, [urgent]);
  const done = notice?.kind === "trade" && notice.seat === player.seat ? notice.n : undefined;
  useEffect(() => {
    if (done !== undefined) setDraft(noDraft);
  }, [done]);

  if (phase === "setup")
    return (
      <>
        <PadHead player={player} />
        <Wait title="Monopoly" text="Würfle am Handy, kaufe und bebaue Straßen und kassiere Miete. Gleich geht es los.">
          <p className="mp-note">Edition: {edition.title}</p>
          {game.tokens && <Figures key={edition.id} tokens={game.tokens} player={player} online={online} send={send} />}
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
  const shown = playing ? tab : "turn";
  // Hier zählt der Platz für Karte und Knöpfe, die Mitspieler rücken in eine Zeile.
  const compact = phase === "buy" || phase === "auction" || phase === "trade" || phase === "debt" || undefined;
  return (
    <>
      <div className="show-me" style={seatStyle(player.seat)}>
        <Avatar id={player.character} seat={player.seat} />
        <span className="show-name">{player.name}</span>
        {playing && <strong>{money(edition, playing.cash)}</strong>}
        {asked && <Timer game={game} />}
      </div>
      {!playing && <Watch game={game} note={self ? "Du bist bankrott und schaust jetzt zu." : "Du schaust zu. " + next} />}
      {playing && shown === "turn" && (
        <>
          <div className="mp-act">
            <Say game={game} self={playing} />
            <Actions key={game.step} game={game} self={playing} online={online} send={send} />
          </div>
          <div className="mp-own" data-compact={compact}>
            <Pips game={game} seat={playing.seat} />
            {playing.pardons > 0 && (
              <span>
                {playing.pardons} × {edition.labels.pardon}
              </span>
            )}
          </div>
          <ul className="mp-others" data-compact={compact} aria-label="Mitspieler">
            {game.seats
              .filter((s) => s !== playing)
              .map((s) => (
                <Other key={s.seat} game={game} seat={s} />
              ))}
          </ul>
        </>
      )}
      {playing && shown === "estate" && (
        <Estate game={game} self={playing} online={online} open={open} setOpen={setOpen} send={send} />
      )}
      {playing && shown === "trade" && (
        <TradeTab game={game} self={playing} online={online} draft={draft} setDraft={setDraft} send={send} />
      )}
      {playing && (
        <div className="mp-tabs" role="group" aria-label="Bereiche">
          {(Object.keys(tabs) as Tab[]).map((key) => (
            <Tap key={key} className="mp-tab" pressed={shown === key} tap={() => setTab(key)}>
              {tabs[key]}
              {key === "turn" && asked && shown !== "turn" && <span className="mp-dot" role="img" aria-label="Du bist gefragt" />}
            </Tap>
          ))}
        </div>
      )}
      {game.paused && online && (
        <div className="show-lost" role="status">
          {playing ? "Pause – der Fernseher ist getrennt" : "Pause – der Fernseher oder alle Mitspielenden sind getrennt"}
        </div>
      )}
    </>
  );
}

// Vibriert, wenn dieses Handy eine Entscheidung treffen soll und den Wechsel miterlebt hat.
function useBuzz(asked: boolean, online: boolean) {
  const before = useRef<boolean>(undefined);
  useEffect(() => {
    if (before.current === false && asked) navigator.vibrate?.(50);
    before.current = online ? asked : undefined;
  }, [asked, online]);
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
      <Avatar id={seat.character} seat={seat.seat} />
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
