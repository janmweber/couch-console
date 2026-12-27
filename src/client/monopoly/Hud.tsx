// Monopoly: HUD über dem Brett. Feldtexte sind aus drei Metern nicht lesbar, deshalb steht hier alles Spielwichtige.
import { useEffect, useRef, useState } from "react";
import { money, type LogKind, type MonopolyPhase, type MonopolyView, type Seat } from "../../shared/monopoly.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { smooth } from "./motion.ts";
import { DicePair, Pips, Timer } from "./parts.tsx";
import { logText, nameOf, seatStyle, statusOf } from "./util.ts";

// Diese Phasen zeigen mitten im Bild einen eigenen Countdown.
const ownCountdown: ReadonlySet<MonopolyPhase> = new Set(["auction", "trade", "debt"]);

export function Hud({ game, online, evaluate }: { game: MonopolyView; online: boolean; evaluate: () => void }) {
  const { seats, phase, dice, round, rounds, lastRound, actor } = game;
  const half = Math.ceil(seats.length / 2);
  // Die Augen erscheinen erst, wenn die Würfel auf dem Brett liegen.
  const landed = dice && phase !== "turn" && phase !== "rolling";
  return (
    <>
      <div className="mn-top" style={actor === undefined ? undefined : seatStyle(actor)}>
        <div className="mn-status">
          {landed && <DicePair dice={dice} />}
          <p role="status">{phase === "notice" ? nameOf(game, actor) + " ist am Zug" : statusOf(game)}</p>
          {!ownCountdown.has(phase) && <Timer game={game} />}
        </div>
        <p className="mn-round" data-last={lastRound}>
          {lastRound ? "Letzte Runde!" : "Runde " + round + (rounds ? "/" + rounds : "")}
        </p>
        <Ticker game={game} />
      </div>
      {[seats.slice(0, half), seats.slice(half)].map((side, i) => (
        <ul key={i} className="mn-side" data-side={i ? "right" : "left"}>
          {side.map((seat) => (
            <PlayerCard key={seat.seat} game={game} seat={seat} />
          ))}
        </ul>
      ))}
      <Evaluate online={online} evaluate={evaluate} />
    </>
  );
}

// Bauen und Hypotheken laufen neben dem Zug her und bekommen deshalb nur eine kurze Zeile statt eines Overlays.
const aside: ReadonlySet<LogKind> = new Set(["build", "sell", "mortgage", "redeem"]);

function Ticker({ game }: { game: MonopolyView }) {
  const last = game.log.at(-1);
  const first = useRef(last?.n); // was beim Verbinden schon da war, ist keine Neuigkeit
  if (!last || last.n === first.current || !aside.has(last.kind)) return null;
  const { title, sub } = logText(game, last);
  return (
    <p key={last.n} className="mn-ticker" style={seatStyle(last.seat)}>
      {title}
      {sub && <span> · {sub}</span>}
    </p>
  );
}

function PlayerCard({ game, seat }: { game: MonopolyView; seat: Seat }) {
  const { edition } = game;
  const active = game.actor === seat.seat;
  const out = seat.out !== undefined;
  const jailed = seat.jail !== undefined;
  // Wer gerade zieht, ist erst nach der Ankunft dort.
  const moving = game.phase === "moving" && active;
  const where = out ? "Bankrott" : seat.auto ? "Autopilot" : moving ? "unterwegs …" : jailed ? edition.labels.jail : edition.tiles[seat.tile].short;
  return (
    <li
      className="mn-card"
      data-active={active || undefined}
      data-out={out || undefined}
      data-off={(!seat.online && !out) || undefined}
      style={seatStyle(seat.seat)}
    >
      <Avatar id={seat.character} seat={seat.seat} />
      <div className="mn-who">
        <span className="show-name">{seat.name}</span>
        <BotTag seat={seat.seat} />
      </div>
      <Cash game={game} cash={seat.cash} />
      <p className="mn-where" data-jailed={jailed || undefined}>
        {jailed && "⛓ "}
        {where}
        {seat.pardons > 0 && <span title={edition.labels.pardon}> · 🗝{seat.pardons > 1 && seat.pardons}</span>}
        {!seat.online && !seat.auto && !out && " · offline"}
      </p>
      <Pips game={game} seat={seat.seat} />
    </li>
  );
}

// Kontostand zählt zum neuen Wert, die Änderung steigt daneben auf.
function Cash({ game, cash }: { game: MonopolyView; cash: number }) {
  const shown = useCount(cash);
  const before = useRef(cash);
  const [change, setChange] = useState<{ n: number; amount: number }>();
  useEffect(() => {
    const amount = cash - before.current;
    before.current = cash;
    if (amount) setChange((last) => ({ n: (last?.n ?? 0) + 1, amount }));
  }, [cash]);
  return (
    <div className="mn-cash">
      <strong>{money(game.edition, shown)}</strong>
      {change && (
        <span key={change.n} className="mn-change" data-plus={change.amount > 0 || undefined} aria-hidden="true">
          {(change.amount > 0 ? "+" : "") + money(game.edition, change.amount)}
        </span>
      )}
    </div>
  );
}

function useCount(goal: number) {
  const [shown, setShown] = useState(goal);
  const last = useRef(goal);
  useEffect(() => {
    const from = last.current;
    if (from === goal) return;
    const show = (value: number) => setShown((last.current = value));
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return show(goal);
    const start = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const p = (now - start) / 700;
      show(p < 1 ? Math.round(from + (goal - from) * smooth(p)) : goal);
      if (p < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [goal]);
  return shown;
}

// „Partie auswerten“ beendet alles, deshalb mit Rückfrage.
function Evaluate({ online, evaluate }: { online: boolean; evaluate: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking)
    return (
      <button className="mn-evaluate" disabled={!online} onClick={() => setAsking(true)}>
        Partie auswerten
      </button>
    );
  return (
    <div className="mn-ask" role="group" aria-label="Partie auswerten">
      <p>Jetzt auswerten? Es gewinnt das größte Vermögen.</p>
      <div>
        <button className="show-quiet" onClick={() => setAsking(false)}>
          Weiterspielen
        </button>
        <button className="show-go" disabled={!online} onClick={evaluate}>
          Auswerten
        </button>
      </div>
    </div>
  );
}
