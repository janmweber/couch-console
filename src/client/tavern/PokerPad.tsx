import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Suit, TableRank } from "../../shared/tavern/deck.ts";
import { evaluate, handName, maxBullets, risk, streetNames } from "../../shared/tavern/poker.ts";
import { title } from "../../shared/tavern/text.ts";
import { triggerHoldMs } from "../../shared/tavern/timing.ts";
import type { TavernAction, TavernView } from "../../shared/tavern/types.ts";
import { Avatar } from "../Character.tsx";
import { CardBack, CardFace } from "./Cards.tsx";
import { Drum } from "./Drum.tsx";
import { Fan, useOpenHand } from "./Peek.tsx";
import { TriggerPad } from "./TriggerPad.tsx";
import { bullets, headline, moveText, seatColor, seatName, useFresh } from "./util.ts";

// Handy im Kugelpoker: Handkarten ansehen, setzen, aussteigen (halten = abdrücken), feige raus, tauschen.
export function PokerPad({
  game,
  seat,
  online,
  send,
}: {
  game: TavernView;
  seat: number;
  online: boolean;
  send: (action: TavernAction) => void;
}) {
  const me = game.me!;
  const mine = game.seats.find((s) => s.seat === seat);
  const poker = game.poker;
  const legal = me.legal.poker;
  const myTurn = game.phase === "turn" && game.actors[0] === seat;
  const enabled = online && !game.paused;
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useOpenHand();
  useEffect(() => setSelected([]), [game.turn]);
  useFresh(myTurn ? game.turn : undefined, () => {
    if (myTurn) navigator.vibrate?.(60);
  });
  useFresh(game.phase === "trigger" && me.legal.trigger ? game.turn : undefined, () => {
    if (game.phase === "trigger" && me.legal.trigger) navigator.vibrate?.([80, 40, 80]);
  });
  useFresh(mine?.alive, () => {
    if (mine && !mine.alive) navigator.vibrate?.([300, 100, 600]);
  });
  const style = { "--hue": seatColor(game, seat) } as CSSProperties;
  const news = headline(game);
  const bet = poker?.bet ?? 1;

  if (me.spectator || !mine)
    return (
      <div className="bar-pad spectator" style={style}>
        <h1>{title}</h1>
        <p className="pad-big">Du schaust zu</p>
        <p>Bei der nächsten Partie bist du dabei.</p>
        {poker && <p className="chip">{streetNames[poker.street]} · Höchsteinsatz {bullets(bet)}</p>}
        <p aria-live="polite">{news.big ? news.big + " · " : ""}{news.line}</p>
      </div>
    );

  const board = poker?.board ?? [];
  const hand = me.hand ?? [];
  const sd = poker?.showdown;
  let body;
  if (game.phase === "finished")
    body = (
      <div className="pad-center">
        <p className="pad-big">{game.winner === seat ? "Du hast gewonnen!" : news.big}</p>
        <p>Der Gastgeber startet die Revanche.</p>
      </div>
    );
  else if (!mine.alive && game.phase !== "resolve" && game.phase !== "reveal")
    body = (
      <div className="pad-center">
        <p className="pad-big">Du bist raus.</p>
        <p>{mine.out === "forfeit" ? "Aufgegeben." : "Der Revolver hat entschieden."} Schau weiter zu!</p>
      </div>
    );
  else if (game.phase === "trigger" && poker?.shots?.some((s) => s.shooter === seat))
    body = me.legal.trigger ? (
      <>
        <p className="pad-warn">Verloren – du drückst mit {bullets(bet)} ab.</p>
        <TriggerPad
          key={game.turn}
          pulls={0}
          loaded={bet}
          caption={bullets(bet) + " geladen · Risiko " + risk(bet)}
          enabled={enabled}
          fire={() => send({ type: "trigger" })}
        />
      </>
    ) : (
      <div className="pad-center">
        <p className="pad-big">Abgedrückt.</p>
        <p>Schau zum Fernseher.</p>
      </div>
    );
  else if ((game.phase === "reveal" || game.phase === "trigger" || game.phase === "resolve") && sd?.hands) {
    body = (
      <div className="pad-center">
        <Board cards={board} />
        <p className="pad-big">{news.big ?? "Showdown"}</p>
        <p>{news.line}</p>
        <div className="pad-reveal" aria-label="Aufgedeckte Hände">
          {sd.hands.map((h) => (
            <div
              key={h.seat}
              className={"pad-reveal-row" + (sd.winners?.includes(h.seat) ? " best" : "")}
              style={{ "--hue": seatColor(game, h.seat) } as CSSProperties}
            >
              <b>{seatName(game, h.seat)}</b>
              <span className="pad-hole">
                {h.cards.map((c, i) => (
                  <CardFace key={i} rank={c.rank} suit={c.suit} />
                ))}
              </span>
              <small>{h.name}</small>
            </div>
          ))}
        </div>
      </div>
    );
  } else if (game.phase === "resolve" || (game.phase === "turn" && mine.folded)) {
    const shot = poker?.shots?.find((s) => s.shooter === seat);
    body = (
      <div className={"pad-center" + (shot && shot.result === undefined ? " targeted" : "")}>
        <Board cards={board} />
        <p className="pad-big">{news.big ?? (mine.folded ? "Ausgestiegen" : "…")}</p>
        <p>{news.line}</p>
        {mine.folded && game.phase === "turn" && <p>Du bist in dieser Hand ausgestiegen. Die nächste kommt bestimmt.</p>}
      </div>
    );
  } else {
    // Setzen: Handkarten (Knopf = auf-/zudecken, antippen = zum Tauschen wählen) und Setzknöpfe.
    const value = hand.length ? evaluate([...hand.map((c) => ({ rank: c.rank as TableRank, suit: c.suit! })), ...board]) : undefined;
    const canSwap = myTurn && !!legal?.swap && enabled;
    body = (
      <>
        <Board cards={board} />
        <Fan
          hand={hand}
          open={open}
          setOpen={setOpen}
          selected={selected}
          enabled={canSwap}
          toggle={(id) => setSelected((s) => (s.includes(id) ? [] : [id]))}
          hint={value ? "Du hast: " + handName(value) : undefined}
          pick="Antippen zum Tauschen"
        />
        {myTurn && legal ? (
          <div className="pad-actions poker-actions">
            <div className="call-row">
              <button
                className="play"
                disabled={!enabled}
                onClick={() => send({ type: legal.check ? "check" : "call" })}
              >
                {legal.check ? "Schieben" : "Mitgehen · " + bet}
              </button>
              {legal.raise && (
                <button className="raise" disabled={!enabled} onClick={() => send({ type: "raise" })}>
                  Erhöhen · {bet + 1}
                </button>
              )}
            </div>
            <div className="call-row">
              {legal.allin && bet + 1 < maxBullets && (
                <button className="liar allin" disabled={!enabled} onClick={() => send({ type: "allin" })}>
                  ALL-IN · 6
                </button>
              )}
              <Hold
                key={game.turn}
                enabled={enabled}
                risk={legal.fold + " zu 6"}
                fire={() => send({ type: "fold" })}
              />
            </div>
            {(legal.coward || legal.swap) && (
              <div className="call-row">
                {legal.coward && (
                  <button className="coward" disabled={!enabled} onClick={() => send({ type: "coward" })}>
                    Feige raus (1×)
                  </button>
                )}
                {legal.swap && (
                  <button
                    className="swap"
                    disabled={!enabled || selected.length !== 1}
                    onClick={() => selected[0] && send({ type: "swap", card: selected[0] })}
                  >
                    {selected.length ? "Karte tauschen" : "Karte wählen …"}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="pad-actions">
            <button className="play" disabled>
              {game.phase === "turn" && game.actors.length ? seatName(game, game.actors[0]) + " ist dran" : "Karten kommen …"}
            </button>
          </div>
        )}
      </>
    );
  }

  const last = poker?.last;
  return (
    <div className={"bar-pad poker-pad" + (myTurn ? " my-turn" : "")} style={style}>
      <div className="pad-head">
        <div className="pad-me">
          <Avatar id={mine.character} seat={mine.seat} />
          <div>
            <b>{mine.name}</b>
            <small>
              {!mine.alive ? "erschossen" : mine.folded ? "ausgestiegen" : "Einsatz " + bullets(mine.stake ?? 0)}
            </small>
          </div>
          <Drum pulls={0} loaded={mine.alive ? (mine.stake ?? 0) : 0} dead={!mine.alive} />
        </div>
        <div className="pad-table" aria-label={"Höchsteinsatz " + bullets(bet)}>
          <small>{poker ? shortStreet[poker.street] : "Hand"}</small>
          <b>{bet} / 6</b>
        </div>
      </div>
      <p className="pad-status" aria-live="polite">
        {myTurn
          ? legal?.check
            ? "Du bist dran. Schieben, erhöhen oder aussteigen?"
            : last && last.seat !== seat && last.move !== "swap"
              ? seatName(game, last.seat) + " " + moveText(last.move, last.stake) + ". Mitgehen auf " + bet + "?"
              : "Höchsteinsatz " + bullets(bet) + " – mitgehen?"
          : news.line}
      </p>
      {myTurn && game.clock && (
        <div
          className="pad-clock"
          key={game.turn + ":" + game.clock.left}
          style={{ "--ms": game.clock.left + "ms", "--start": game.clock.left / game.clock.total } as CSSProperties}
        />
      )}
      {body}
      {game.paused && <div className="tavern-lost">Fernseher getrennt – Pause</div>}
    </div>
  );
}

const shortStreet = { preflop: "Preflop", flop: "Flop", turn: "Turn", river: "River", showdown: "Showdown" } as const;

// Fünf Plätze für die Gemeinschaftskarten; noch nicht aufgedeckte als Rückseite.
function Board({ cards }: { cards: { rank: TableRank; suit: Suit }[] }) {
  return (
    <div className="pad-board" aria-label={cards.length ? cards.length + " Gemeinschaftskarten" : "Noch keine Gemeinschaftskarten"}>
      {Array.from({ length: 5 }, (_, i) =>
        cards[i] ? <CardFace key={i} rank={cards[i].rank} suit={cards[i].suit} /> : <CardBack key={i} />,
      )}
    </div>
  );
}

// Aussteigen kostet einen Schuss: gedrückt halten wie beim Abzug, damit nichts aus Versehen passiert.
function Hold({ enabled, risk, fire }: { enabled: boolean; risk: string; fire: () => void }) {
  const [progress, setProgress] = useState(0);
  const start = useRef<number>(undefined);
  const frame = useRef(0);
  const fired = useRef(false);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function begin() {
    if (!enabled || fired.current) return;
    start.current = performance.now();
    navigator.vibrate?.(20);
    const step = () => {
      if (start.current === undefined) return;
      const p = Math.min(1, (performance.now() - start.current) / triggerHoldMs);
      setProgress(p);
      if (p >= 1) {
        start.current = undefined;
        fired.current = true;
        navigator.vibrate?.([40, 30, 80]);
        fire();
        return;
      }
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }
  function end() {
    start.current = undefined;
    cancelAnimationFrame(frame.current);
    if (!fired.current) setProgress(0);
  }
  return (
    <button
      className="fold-hold"
      disabled={!enabled}
      style={{ "--p": progress } as CSSProperties}
      aria-label={"Aussteigen, Risiko " + risk + " – gedrückt halten"}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        begin();
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) begin();
      }}
      onKeyUp={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      Aussteigen
      <small>{risk} · halten</small>
    </button>
  );
}
