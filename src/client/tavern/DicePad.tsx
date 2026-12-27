import { useEffect, useRef, useState, type CSSProperties } from "react";
import { bidText, higher, matchesFace, minCount, type Bid } from "../../shared/tavern/dice.ts";
import { title } from "../../shared/tavern/text.ts";
import type { DiceVariant, TavernAction, TavernView } from "../../shared/tavern/types.ts";
import { Avatar } from "../Character.tsx";
import { Bottles, Cup, Die } from "./Dice.tsx";
import { headline, seatColor, seatName, useFresh } from "./util.ts";

// Handy im Würfelbluff: Becher spicken, Gebot zusammenstellen, anzweifeln.
export function DicePad({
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
  const legal = me.legal;
  const table = game.dice;
  const myTurn = game.phase === "turn" && game.actors[0] === seat;
  const enabled = online && !game.paused;
  const variant = game.variant as DiceVariant;
  const [draft, setDraft] = useState<Bid | undefined>(legal.bid?.min);
  useEffect(() => setDraft(legal.bid?.min), [game.turn]);
  const drinkers = table?.reveal?.drinkers;
  useFresh(myTurn ? game.turn : undefined, () => {
    if (myTurn) navigator.vibrate?.(60);
  });
  useFresh(drinkers?.includes(seat) ? game.turn : undefined, () => {
    if (drinkers?.includes(seat)) navigator.vibrate?.([40, 60, 40, 60, 200]);
  });
  useFresh(mine?.alive, () => {
    if (mine && !mine.alive) navigator.vibrate?.([300, 100, 600]);
  });
  const style = { "--hue": seatColor(game, seat) } as CSSProperties;
  const news = headline(game);

  if (me.spectator || !mine)
    return (
      <div className="bar-pad spectator" style={style}>
        <h1>{title}</h1>
        <p className="pad-big">Du schaust zu</p>
        <p>Bei der nächsten Partie bist du dabei.</p>
        {table?.bid && <p className="chip">Gebot: {bidText(table.bid)}</p>}
        <p aria-live="polite">{news.big ? news.big + " · " : ""}{news.line}</p>
      </div>
    );

  let body;
  if (game.phase === "finished")
    body = (
      <div className="pad-center">
        <p className="pad-big">{game.winner === seat ? "Du hast gewonnen!" : news.big}</p>
        <p>Der Gastgeber startet die Revanche.</p>
      </div>
    );
  else if (!mine.alive && game.phase !== "reveal" && game.phase !== "resolve")
    body = (
      <div className="pad-center">
        <p className="pad-big">Du bist raus.</p>
        <p>{mine.out === "forfeit" ? "Aufgegeben." : "Das Gift hat entschieden."} Schau weiter zu!</p>
      </div>
    );
  else if ((game.phase === "reveal" || game.phase === "resolve") && table?.reveal) {
    const r = table.reveal;
    const mineDrinks = r.drinkers?.includes(seat);
    body = (
      <div className={"pad-center" + (mineDrinks ? " targeted" : "")}>
        {mineDrinks && <p className="pad-warn">{mine.lives === 1 && game.phase === "reveal" ? "Letzte Flasche – du trinkst!" : "Du trinkst!"}</p>}
        <p className="pad-big">{news.big ?? (r.dice ? "Zählen …" : "Becher hoch …")}</p>
        <p>{news.line}</p>
        {r.dice && (
          <div className="pad-reveal" aria-label="Alle Würfel">
            {r.dice.map((d) => (
              <div key={d.seat} className="pad-reveal-row" style={{ "--hue": seatColor(game, d.seat) } as CSSProperties}>
                <b>{seatName(game, d.seat)}</b>
                <span>
                  {d.faces.map((f, i) => (
                    <Die
                      key={i}
                      value={f}
                      hit={matchesFace(f, r.bid.face, variant)}
                      joker={variant === "traditional" && f === 1 && r.bid.face !== 1}
                      dim={!matchesFace(f, r.bid.face, variant)}
                    />
                  ))}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  } else {
    const dice = me.dice ?? [];
    const bid = table?.bid;
    const valid = !!draft && !!legal.bid && higher(draft, bid) && draft.count <= legal.bid.maxCount;
    body = (
      <>
        <CupPeek dice={dice} face={myTurn ? draft?.face : bid?.face} variant={variant} />
        {myTurn && legal.bid && draft && !legal.forcedLiar && (
          <div className="bid-box" role="group" aria-label="Gebot zusammenstellen">
            <div className="bid-count">
              <button
                aria-label="Ein Würfel weniger"
                disabled={!enabled || draft.count <= minCount(draft.face, bid)}
                onClick={() => setDraft({ ...draft, count: draft.count - 1 })}
              >
                −
              </button>
              <b aria-live="polite">{draft.count} ×</b>
              <button
                aria-label="Ein Würfel mehr"
                disabled={!enabled || draft.count >= legal.bid.maxCount}
                onClick={() => setDraft({ ...draft, count: draft.count + 1 })}
              >
                +
              </button>
            </div>
            <div className="bid-faces">
              {[1, 2, 3, 4, 5, 6].map((f) => {
                const need = minCount(f, bid);
                return (
                  <button
                    key={f}
                    className="bid-face"
                    aria-pressed={draft.face === f}
                    disabled={!enabled || need > legal.bid!.maxCount}
                    onClick={() => setDraft({ face: f, count: Math.max(draft.count, need) })}
                  >
                    <Die value={f} />
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="pad-actions">
          {myTurn && !legal.forcedLiar && (
            <button
              className="play"
              disabled={!enabled || !valid}
              onClick={() => draft && send({ type: "bid", count: draft.count, face: draft.face })}
            >
              {draft ? "Bieten: " + bidText(draft) : "Bieten"}
            </button>
          )}
          {myTurn && legal.liar && (
            <div className="call-row">
              <button className="liar" disabled={!enabled} onClick={() => send({ type: "liar" })}>
                LÜGNER!{legal.forcedLiar ? " (Pflicht)" : ""}
              </button>
              {legal.spotOn && (
                <button className="spot" disabled={!enabled} onClick={() => send({ type: "spotOn" })}>
                  PUNKTGENAU!
                </button>
              )}
            </div>
          )}
          {!myTurn && game.phase === "turn" && (
            <button className="play" disabled>
              {game.actors.length ? seatName(game, game.actors[0]) + " ist dran" : "Gebot steht …"}
            </button>
          )}
        </div>
      </>
    );
  }

  const bid = table?.bid;
  return (
    <div className={"bar-pad dice-pad" + (myTurn ? " my-turn" : "")} style={style}>
      <div className="pad-head">
        <div className="pad-me">
          <Avatar id={mine.character} seat={mine.seat} />
          <div>
            <b>{mine.name}</b>
            <small>{mine.alive ? (mine.dice ?? 0) + " Würfel" : "vergiftet"}</small>
          </div>
          <Bottles lives={mine.lives ?? 0} />
        </div>
        <div className="pad-table" aria-label={bid ? "Gebot " + bidText(bid) : "Noch kein Gebot"}>
          <small>{bid ? "Gebot" : "Würfel"}</small>
          <b className="pad-bid">
            {bid ? (
              <>
                {bid.count} × <Die value={bid.face} />
              </>
            ) : (
              table?.total ?? 0
            )}
          </b>
        </div>
      </div>
      <p className="pad-status" aria-live="polite">
        {myTurn
          ? legal.forcedLiar
            ? "Höher geht es nicht – du musst anzweifeln!"
            : bid
              ? seatName(game, bid.seat) + " bietet " + bidText(bid) + ". Höher oder LÜGNER?"
              : "Du eröffnest. Wie viele gleiche Augen liegen unter allen Bechern?"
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

// Hold-to-Peek für den Becher: Würfel nur sichtbar, solange ein Finger aufliegt.
// Beim Bieten werden passende eigene Würfel (inkl. Joker) hervorgehoben.
function CupPeek({ dice, face, variant }: { dice: number[]; face?: number; variant: DiceVariant }) {
  const [open, setOpen] = useState(false);
  const pointer = useRef<number>(undefined);
  useEffect(() => {
    const hide = () => setOpen(false);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("blur", hide);
    };
  }, []);
  const close = () => {
    pointer.current = undefined;
    setOpen(false);
  };
  const hits = face ? dice.filter((d) => matchesFace(d, face, variant)).length : 0;
  return (
    <div
      className={"cup-peek" + (open ? " open" : "")}
      role="button"
      tabIndex={0}
      aria-label={open ? "Deine Würfel: " + dice.join(", ") : "Becher gedrückt halten, um deine Würfel zu sehen"}
      onPointerDown={(e) => {
        pointer.current = e.pointerId;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setOpen(true);
      }}
      onPointerUp={close}
      onPointerCancel={close}
      onKeyDown={(e) => {
        if (e.key === " " || e.key === "Enter") setOpen(true);
      }}
      onKeyUp={close}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="cup-dice">
        {open
          ? dice.map((d, i) => (
              <Die
                key={i}
                value={d}
                hit={!!face && matchesFace(d, face, variant)}
                joker={variant === "traditional" && d === 1 && !!face && face !== 1}
              />
            ))
          : null}
      </div>
      <Cup lifted={open} />
      <p className="fan-hint" aria-hidden="true">
        {open
          ? face
            ? "Davon passen " + hits + (variant === "traditional" && face !== 1 ? " (Einsen zählen mit)" : "")
            : "Loslassen deckt den Becher zu"
          : "Becher gedrückt halten zum Ansehen"}
      </p>
    </div>
  );
}
