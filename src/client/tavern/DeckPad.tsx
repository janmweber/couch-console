import { useEffect, useState, type CSSProperties } from "react";
import type { TavernAction, TavernView } from "../../shared/tavern/types.ts";
import type { TableRank } from "../../shared/tavern/deck.ts";
import { count as amount, rankLetters, rankNames, title } from "../../shared/tavern/text.ts";
import { Avatar } from "../Character.tsx";
import { CardFace } from "./Cards.tsx";
import { Drum } from "./Drum.tsx";
import { AimPad } from "./AimPad.tsx";
import { Fan, useOpenHand } from "./Peek.tsx";
import { TriggerPad } from "./TriggerPad.tsx";
import { fullTableLine, headline, seatColor, seatName, tableWord, useFresh } from "./util.ts";

export function DeckPad({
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
  const [selected, setSelected] = useState<string[]>([]);
  const [said, setSaid] = useState<TableRank>(); // Lügen: Ansage beim Eröffnen
  const [open, setOpen] = useOpenHand();
  const legal = me.legal;
  const myTurn = game.phase === "turn" && game.actors[0] === seat;
  const enabled = online && !game.paused;
  const lies = game.deck?.lies;
  const ranks = legal.play?.ranks; // nur beim Eröffnen im Lügen-Modus
  useEffect(() => {
    setSelected([]);
    setSaid(undefined);
  }, [game.turn]);
  useFresh(myTurn ? game.turn : undefined, () => {
    if (myTurn) navigator.vibrate?.(60);
  });
  // Vibration (nur Android) für Momente, die das Handy direkt betreffen.
  const targetedBy = game.deck?.shots?.find(
    (s) => game.phase === "resolve" && s.result === undefined && s.target === seat && s.shooter !== seat,
  );
  useFresh(targetedBy ? game.beat?.n : undefined, () => {
    if (targetedBy && game.beat?.kind === "aim") navigator.vibrate?.([30, 60, 30, 60, 30]);
  });
  useFresh(mine?.alive, () => {
    if (mine && !mine.alive) navigator.vibrate?.([300, 100, 600]);
  });
  useFresh(game.phase === "aim" && legal.aim ? game.turn : undefined, () => {
    if (game.phase === "aim" && legal.aim) navigator.vibrate?.([80, 40, 80]);
  });
  const style = { "--hue": seatColor(game, seat) } as CSSProperties;
  const news = headline(game);

  if (me.spectator || !mine)
    return (
      <div className="bar-pad spectator" style={style}>
        <h1>{title}</h1>
        <p className="pad-big">Du schaust zu</p>
        <p>Bei der nächsten Partie bist du dabei.</p>
        {game.deck && <p className="chip">{game.deck.full ? fullTableLine(game) : "Tisch: " + tableWord(game)}</p>}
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
  else if (!mine.alive)
    body = (
      <div className="pad-center">
        <p className="pad-big">Du bist raus.</p>
        <p>{mine.out === "forfeit" ? "Aufgegeben." : "Der Revolver hat entschieden."} Schau weiter zu!</p>
      </div>
    );
  else if (game.phase === "trigger" && game.deck?.shots?.some((s) => s.shooter === seat))
    body = legal.trigger ? (
      <>
        {game.deck.reveal?.effect === "devil" && (
          <p className="pad-warn">Der Teufel verlangt es: alle außer {seatName(game, game.deck.reveal?.seat)} drücken ab.</p>
        )}
        <TriggerPad key={game.turn} pulls={mine.pulls} enabled={enabled} fire={() => send({ type: "trigger" })} />
      </>
    ) : (
      <div className="pad-center">
        <p className="pad-big">Abgedrückt.</p>
        <p>Schau zum Fernseher.</p>
      </div>
    );
  else if (game.phase === "aim" && legal.aim)
    body = (
      <AimPad
        key={game.turn}
        game={game}
        targets={legal.aim}
        pulls={mine.pulls}
        enabled={enabled}
        fire={(target) => send({ type: "aim", target })}
      />
    );
  else if (game.phase === "aim")
    body = (
      <div className="pad-center">
        <p className="pad-big">{me.aim !== undefined ? "Ziel: " + seatName(game, me.aim) : "Ziele werden gewählt …"}</p>
        <p>{me.aim !== undefined ? "Nur du weißt es. Schau zum Fernseher." : news.line}</p>
      </div>
    );
  else if (game.phase === "reveal" || game.phase === "resolve") {
    const reveal = game.deck?.reveal;
    const aimed = game.deck?.shots?.find((s) => s.result === undefined && s.target === seat && s.shooter !== seat);
    body = (
      <div className={"pad-center" + (aimed ? " targeted" : "")}>
        {aimed && <p className="pad-warn">{seatName(game, aimed.shooter)} zielt auf dich!</p>}
        {reveal?.cards && (
          <div className="revealed">
            {reveal.cards.map((r, i) => (
              <CardFace key={i} rank={r} suit={reveal.suits?.[i]} />
            ))}
          </div>
        )}
        <p className="pad-big">{news.big ?? "Aufdecken …"}</p>
        <p>{news.line}</p>
      </div>
    );
  } else {
    const hand = me.hand ?? [];
    const count = selected.length;
    const canPlay =
      myTurn && !!legal.play && count >= legal.play.min && count <= legal.play.max && enabled && (!ranks || !!said);
    body = (
      <>
        <Fan
          hand={hand}
          open={open}
          setOpen={setOpen}
          selected={selected}
          enabled={myTurn && !!legal.play && enabled}
          table={game.deck?.full || lies ? game.deck?.tableRank : undefined}
          toggle={(id) =>
            setSelected((s) => {
              if (s.includes(id)) return s.filter((x) => x !== id);
              // Teufelskarte: der Teufel geht nur allein – Auswahl wechselt statt zu wachsen.
              const devil = (x: string) => hand.find((c) => c.id === x)?.rank === "devil";
              if (legal.play?.devilAlone && (devil(id) || s.some(devil))) return [id];
              if (legal.play?.max === 1) return [id];
              return s.length < (legal.play?.max ?? 0) ? [...s, id] : s;
            })
          }
        />
        {ranks && (
          <div
            className="rank-pick"
            role="group"
            aria-label="Wert ansagen"
            style={{ "--cols": ranks.length > 8 ? 7 : ranks.length } as CSSProperties}
          >
            {ranks.map((r) => (
              <button key={r} aria-label={rankNames[r]} aria-pressed={said === r} disabled={!enabled} onClick={() => setSaid(r)}>
                {rankLetters[r]}
              </button>
            ))}
          </div>
        )}
        <div className="pad-actions">
          {legal.liar && (
            <button className="liar" disabled={!enabled} onClick={() => send({ type: "liar" })}>
              LÜGNER!{legal.forcedLiar ? " (Pflicht)" : ""}
            </button>
          )}
          {!legal.forcedLiar && (
            <button
              className="play"
              disabled={!canPlay}
              onClick={() => {
                send({ type: "play", cards: selected, ...(ranks && { rank: said }) });
                setSelected([]);
              }}
            >
              {myTurn
                ? ranks && count
                  ? said
                    ? count + " × " + rankNames[said].toUpperCase() + " ansagen"
                    : "Wert ansagen"
                  : count
                  ? count + (count === 1 ? " Karte" : " Karten") + " als " + tableWord(game) + " legen"
                  : legal.play?.max === 1
                    ? "1 Karte wählen"
                    : "1–" + (legal.play?.max ?? 3) + " Karten wählen"
                : seatName(game, game.actors[0]) + " ist dran"}
            </button>
          )}
        </div>
      </>
    );
  }

  const last = game.deck?.last;
  return (
    <div className={"bar-pad" + (myTurn ? " my-turn" : "") + (ranks ? " opening" : "")} style={style}>
      <div className="pad-head">
        <div className="pad-me">
          <Avatar id={mine.character} seat={mine.seat} />
          <div>
            <b>{mine.name}</b>
            <small>{lies ? amount(mine.cards, "Karte", "Karten") : "Kammer " + Math.min(6, mine.pulls + 1) + "/6"}</small>
          </div>
          {!lies && <Drum pulls={mine.pulls} dead={!mine.alive} />}
        </div>
        {game.deck && (
          <div className="pad-table" aria-label={(lies ? "Ansage " : "Tischkarte ") + (game.deck.tableRank ? rankNames[game.deck.tableRank] : "offen")}>
            <small>{lies ? "Stapel " + game.deck.pile : "Tisch"}</small>
            <b>{tableWord(game) || "OFFEN"}</b>
          </div>
        )}
      </div>
      <p className="pad-status" aria-live="polite">
        {myTurn
          ? legal.forcedLiar
            ? "Nur du hast noch Karten – du musst anklagen!"
            : last
              ? seatName(game, last.seat) + " legte " + last.count + " × " + tableWord(game) + ". Glauben oder LÜGNER?"
              : ranks
                ? "Du eröffnest: Karten wählen und einen Wert ansagen."
                : lies
                  ? "Leg verdeckt nach: " + tableWord(game) + "."
                  : "Du eröffnest die Runde."
          : news.line}
      </p>
      {myTurn && game.clock && (
        <div className="pad-clock" key={game.turn + ":" + game.clock.left} style={{ "--ms": game.clock.left + "ms", "--start": game.clock.left / game.clock.total } as CSSProperties} />
      )}
      {body}
      {game.paused && <div className="tavern-lost">Fernseher getrennt – Pause</div>}
    </div>
  );
}
