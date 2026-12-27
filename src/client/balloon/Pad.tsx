// Balloon Burst am Handy: ein einziger großer Knopf (Spec Kapitel 6). Pulsieren und Vibration folgen nur der eigenen
// Haltedauer, nie der Grenze. Wer drüber ist, merkt davon bis zur Auflösung nichts.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import {
  balloons,
  holdMinMs,
  noWinner,
  overText,
  resultText,
  secondsText,
  type BalloonAction,
  type BalloonPadView,
} from "../../shared/balloon.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { Avatar } from "../Character.tsx";
import { stampOf } from "../pinpoint/clock.ts";
import { champions, hue, PadHead, Ranks, Wait } from "../show/parts.tsx";

type Finger = number | "key";

// Gefühlter Druck 0…1, für jeden Ballon dieselbe Kurve.
const pressureAt = (ms: number) => 1 - Math.exp(-ms / 3_500);

function Pump({ game, online, send }: { game: BalloonPadView; online: boolean; send: (action: BalloonAction) => void }) {
  const { phase, paused } = game;
  const state = game.me?.state;
  const live = online && !paused && phase === "pump" && state !== "done";
  const button = useRef<HTMLButtonElement>(null);
  const finger = useRef<Finger>(undefined); // liegt auf dem Knopf, auch schon im Countdown
  const press = useRef<number>(undefined); // Beginn des Pumpens
  const [pressed, setPressed] = useState(false);
  const [released, setReleased] = useState(false); // losgelassen, Bestätigung vom Server steht noch aus

  const start = (at: number) => {
    press.current = at;
    setPressed(true);
    send({ type: "down" });
  };
  const stop = (action?: BalloonAction) => {
    if (press.current === undefined) return;
    press.current = undefined;
    setPressed(false);
    if (action) send(action);
  };
  const lift = (at: number) => {
    finger.current = undefined;
    if (press.current === undefined) return;
    const holdMs = Math.max(0, at - press.current);
    if (holdMs >= holdMinMs) setReleased(true);
    stop({ type: "up", holdMs });
  };
  const abort = useRef(() => {});
  abort.current = () => {
    finger.current = undefined;
    stop({ type: "cancel" });
  };

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0 || finger.current !== undefined) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = e.pointerId;
    if (live && !released) start(stampOf(e));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.type === "keyup") {
      if (finger.current === "key") lift(stampOf(e));
    } else if (!e.repeat && finger.current === undefined) {
      finger.current = "key";
      if (live && !released) start(stampOf(e));
    }
  };

  // Wer den Finger schon im Countdown liegen hat, pumpt mit dem Start von selbst los. Nach einer Trennung nicht.
  const before = useRef(phase);
  useEffect(() => {
    const fresh = before.current === "countdown" && phase === "pump";
    before.current = phase;
    if (fresh && live && finger.current !== undefined && press.current === undefined) start(performance.now());
  }, [phase]);
  // Gesperrt, getrennt oder vorbei: Der Finger zählt nicht mehr.
  useEffect(() => {
    if (live) return;
    stop();
    setReleased(false);
  }, [live]);
  // Nach einer Trennung braucht es eine neue Berührung, auch wenn der Finger liegen geblieben ist.
  useEffect(() => {
    if (!online) finger.current = undefined;
  }, [online]);
  // Hält der Server einen Finger für gedrückt, den es hier nicht mehr gibt (Seite neu geladen), wird der Versuch frei.
  useEffect(() => {
    if (live && state === "holding" && press.current === undefined) send({ type: "cancel" });
  }, [live, state]);
  useEffect(() => {
    const leave = () => abort.current();
    const hide = () => document.hidden && abort.current();
    window.addEventListener("blur", leave);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("blur", leave);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);

  // Druckgefühl: Der Puls wird schneller und kräftiger.
  useEffect(() => {
    const el = button.current!;
    if (!pressed) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let id = 0,
      last = performance.now(),
      beat = 0;
    const from = press.current ?? last;
    navigator.vibrate?.(15);
    const frame = (now: number) => {
      id = requestAnimationFrame(frame);
      const pressure = pressureAt(Math.max(0, now - from));
      el.style.setProperty("--p", pressure.toFixed(3));
      if (!calm) {
        const next = beat + (now - last) / (900 - 650 * pressure);
        if (Math.floor(next) > Math.floor(beat)) navigator.vibrate?.(Math.round(10 + 15 * pressure));
        beat = next;
        el.style.setProperty("--beat", ((0.5 - 0.5 * Math.cos(beat * 2 * Math.PI)) * (0.3 + 0.7 * pressure)).toFixed(3));
      }
      last = now;
    };
    id = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(id);
      navigator.vibrate?.(0);
      el.style.removeProperty("--p");
      el.style.removeProperty("--beat");
    };
  }, [pressed]);

  const done = state === "done" || released;
  const over = phase === "reveal";
  const look = done || over ? "done" : pressed ? "pressed" : live ? "ready" : "locked";
  const label = done
    ? "GESTOPPT!"
    : over
      ? "VORBEI!"
      : pressed
        ? "PUMPT …"
        : phase === "countdown"
          ? "GLEICH GEHT’S LOS"
          : "GEDRÜCKT HALTEN ZUM PUMPEN!";
  const hint = !online
    ? "Verbindung unterbrochen"
    : paused === "tv"
      ? "Der Fernseher ist getrennt. Danach beginnt die Runde neu."
      : phase === "countdown" && game.balloon
        ? balloons[game.balloon].hint
        : done || over
          ? "Schau auf den Fernseher!"
          : pressed
            ? "Loslassen zum Stoppen"
            : "Einmal halten, einmal loslassen. Mehr gibt es nicht.";
  return (
    <>
      {/* Nicht `disabled`: Sonst käme das Loslassen nicht mehr an, wenn der Server zuerst sperrt. */}
      <button
        ref={button}
        className="bl-pump"
        aria-disabled={!live || released}
        data-state={look}
        onPointerDown={down}
        onPointerUp={(e) => finger.current === e.pointerId && lift(stampOf(e))}
        onPointerCancel={(e) => finger.current === e.pointerId && abort.current()}
        onKeyDown={key}
        onKeyUp={key}
      >
        <span>{label}</span>
      </button>
      <p className="show-status bl-hint" role="status">
        {hint}
      </p>
    </>
  );
}

// Alle Ergebnisse der Runde, die beste Leistung zuerst.
function Results({ game }: { game: BalloonPadView }) {
  return (
    <ol className="show-ranks" aria-label="Ergebnisse">
      {[...(game.results ?? [])]
        .sort((a, b) => b.points - a.points || a.seat - b.seat)
        .map((r) => (
          <li key={r.seat} className={r.winner ? "first" : ""} style={hue(r.seat)}>
            <span className="show-name">{game.seats.find((s) => s.seat === r.seat)?.name}</span>
            <BotTag seat={r.seat} />
            <span className="bl-value">{resultText(r)}</span>
            <strong>+{r.points}</strong>
          </li>
        ))}
    </ol>
  );
}

// Wer noch pumpt, steht genauso am Fernseher. Ob jemand gerade hält, weiß auch hier niemand.
function Crew({ game }: { game: BalloonPadView }) {
  return (
    <ol className="show-ranks bl-watch" aria-label="Mitspieler">
      {game.seats.map((s) => (
        <li key={s.seat} style={hue(s.seat)}>
          <Avatar id={s.character} seat={s.seat} />
          <span className="show-name">{s.name}</span>
          <BotTag seat={s.seat} />
          <span className="bl-value" data-done={s.done || undefined}>
            {s.done ? "Gestoppt!" : !s.online ? "Getrennt" : game.phase === "pump" ? "Pumpt…" : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

// Zuschauer sehen vor der Auflösung nur, wer schon gestoppt hat.
function Watch({ game }: { game: BalloonPadView }) {
  const { phase, seats, results, paused, burstMs } = game;
  const stopped = seats.filter((s) => s.done).length;
  const news = paused
    ? paused === "tv"
      ? "Der Fernseher ist getrennt"
      : "Pause"
    : phase === "countdown"
      ? "Gleich geht’s los"
      : phase === "pump"
        ? `${stopped} von ${seats.length} haben gestoppt`
        : results
          ? "So ist es ausgegangen"
          : "Schau auf den Fernseher!";
  return (
    <Wait title={news} text="Du bist bei der nächsten Partie dabei.">
      {results ? <Results game={game} /> : <Crew game={game} />}
      {burstMs !== undefined && <p>Grenze: {secondsText(burstMs)}</p>}
    </Wait>
  );
}

export function BalloonPad({
  game,
  player,
  online,
  send,
}: {
  game: BalloonPadView;
  player: Player;
  online: boolean;
  send: (action: BalloonAction) => void;
}) {
  const { phase, me, seats, results, rounds, round, balloon, burstMs } = game;
  const own = seats.find((s) => s.seat === player.seat);
  const mine = results?.find((r) => r.seat === player.seat);
  const face = () => {
    if (phase === "setup")
      return <Wait title="Balloon Burst" text="Ein Finger genügt. Sobald der Gastgeber startet, geht es los." />;
    if (phase === "finished") {
      const first = champions(seats);
      const won = first.some((s) => s.seat === player.seat);
      return (
        <Wait
          title={!first.length ? noWinner : !won ? "Das war’s!" : first.length > 1 ? "Geteilter Sieg!" : "Du hast gewonnen!"}
          text={me ? "Der Endstand" : "Du bist bei der nächsten Partie dabei."}
        >
          {rounds > 1 ? <Ranks scores={seats} /> : <Results game={game} />}
        </Wait>
      );
    }
    if (!me) return <Watch game={game} />;
    // Derselbe Knopf vom Countdown bis zur Auflösung, sonst ginge ein liegender Finger verloren.
    if (!mine) return <Pump key={round} game={game} online={online} send={send} />;
    const rank = 1 + results!.filter((r) => r.points > mine.points).length;
    return (
      <Wait
        title={resultText(mine)}
        text={
          mine.outcome === "bust"
            ? overText(mine.overMs!)
            : mine.outcome === "none"
              ? "Beim nächsten Mal den Knopf gedrückt halten."
              : mine.winner
                ? "Niemand war näher dran!"
                : `Platz ${rank} in dieser Runde`
        }
      >
        <div className="bl-gain" data-zero={!mine.points || undefined}>
          +{mine.points}
        </div>
        <p>
          {burstMs !== undefined && "Grenze: " + secondsText(burstMs)}
          {rounds > 1 && ` · Gesamt: Platz ${1 + seats.filter((s) => s.points > (own?.points ?? 0)).length} von ${seats.length}`}
        </p>
      </Wait>
    );
  };
  return (
    <>
      <div className="bl-top">
        <PadHead player={player} points={me && phase !== "setup" ? own?.points : undefined} />
        {balloon && phase !== "finished" && (
          <p className="bl-now">
            {round}/{rounds} · {balloons[balloon].title}
          </p>
        )}
      </div>
      {face()}
    </>
  );
}
