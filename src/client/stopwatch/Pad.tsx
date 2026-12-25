// Blinde Stoppuhr am Handy: ein einziger Buzzer (Spec Kapitel 5). Hier läuft nie eine Uhr, und die eigene Zeit kommt erst
// mit der Auflösung am Fernseher.
import { useEffect, useState, type KeyboardEvent, type SyntheticEvent } from "react";
import type { Player } from "../../shared/protocol.ts";
import { offText, timeText, type SwAction, type SwPadView } from "../../shared/stopwatch.ts";
import { BotTag } from "../BotTag.tsx";
import type { Clock } from "../pinpoint/clock.ts";
import { champions, hue, PadHead, Ranks, Wait } from "../show/parts.tsx";
import { Results } from "./Results.tsx";

// Warum gerade nichts läuft und wie es danach weitergeht.
function haltText({ paused, phase }: SwPadView) {
  const why = paused === "tv" ? "Der Fernseher ist getrennt." : "Kein Mitspieler ist verbunden.";
  return `${why} ${phase === "countdown" || phase === "run" ? "Danach beginnt die Runde neu." : "Danach geht es hier weiter."}`;
}

const confirmMs = 1_000; // so lange wartet die Sperre auf die Bestätigung des Servers

function Buzzer({
  game,
  stopped,
  online,
  clock,
  send,
}: {
  game: SwPadView;
  stopped: boolean;
  online: boolean;
  clock: Clock;
  send: (action: SwAction) => void;
}) {
  const { phase, blind, paused } = game;
  const live = online && !paused && phase === "run" && !!blind && !stopped;
  const [pressed, setPressed] = useState(false);
  // Kommt keine Bestätigung oder reißt die Verbindung ab, wird der Buzzer wieder frei.
  useEffect(() => {
    if (!pressed) return;
    if (!live) return setPressed(false);
    const timer = setTimeout(() => setPressed(false), confirmMs);
    return () => clearTimeout(timer);
  }, [pressed, live]);
  const stop = (e: SyntheticEvent) => {
    if (!live || pressed) return;
    setPressed(true);
    navigator.vibrate?.(30);
    send({ type: "stop", at: clock.of(e) });
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (!e.repeat) stop(e);
  };
  const over = phase === "reveal";
  const label = stopped
    ? "GESTOPPT!"
    : over
      ? "ZEIT UM!"
      : !online
        ? "OFFLINE"
        : paused
          ? "PAUSE"
          : phase === "countdown"
            ? "GLEICH …"
            : blind
              ? "STOPP!"
              : "MITZÄHLEN …";
  const hint = !online
    ? "Verbindung unterbrochen"
    : paused
      ? haltText(game)
      : stopped
        ? "Deine Zeit siehst du gleich am Fernseher."
        : over
          ? "Schau auf den Fernseher!"
          : phase === "countdown"
            ? "Merk dir die Zielzeit und schau auf den Fernseher!"
            : blind
              ? "Ein Tipp, kein Zurück."
              : "Noch läuft die Uhr am Fernseher.";
  return (
    <>
      <button
        className="sw-buzzer"
        aria-disabled={!live || pressed}
        data-state={stopped ? "done" : pressed ? "pressed" : live ? "ready" : "locked"}
        onPointerDown={(e) => e.isPrimary && e.button === 0 && stop(e)}
        onKeyDown={key}
      >
        {label}
      </button>
      <p className="show-status sw-hint" role="status">
        {hint}
      </p>
    </>
  );
}

// Zuschauer: Zielzeit, wer schon gestoppt hat, der Punktestand und nach der Auflösung alle Ergebnisse. Bei einer
// Einzelrunde ist der Stand vorher überall 0 und nachher gleich dem Ergebnis, er entfällt dann.
function Watch({ game }: { game: SwPadView }) {
  const { phase, seats, results, paused, rounds } = game;
  const news = paused
    ? "Pause"
    : phase === "countdown"
      ? "Gleich geht’s los"
      : phase === "run"
        ? `${seats.filter((s) => s.stopped).length} von ${seats.length} haben gestoppt`
        : results
          ? "So ist es ausgegangen"
          : "Auflösung am Fernseher …";
  return (
    <Wait title={news} text="Du schaust zu und bist bei der nächsten Partie dabei.">
      {results ? (
        <>
          <Results results={results} seats={seats} />
          {rounds > 1 && (
            <>
              <h2 className="sw-label">Gesamtstand</h2>
              <Ranks scores={seats} />
            </>
          )}
        </>
      ) : (
        <ul className="show-ranks" aria-label="Mitspieler">
          {seats.map((s) => (
            <li key={s.seat} style={hue(s.seat)}>
              <span className="show-name">{s.name}</span>
              <BotTag seat={s.seat} />
              {phase === "run" && <span className="sw-crew">{s.stopped ? "gestoppt" : s.online ? "zählt …" : "offline"}</span>}
              {rounds > 1 && <strong>{s.points}</strong>}
            </li>
          ))}
        </ul>
      )}
    </Wait>
  );
}

export function StopwatchPad({
  game,
  player,
  online,
  clock,
  send,
}: {
  game: SwPadView;
  player: Player;
  online: boolean;
  clock: Clock;
  send: (action: SwAction) => void;
}) {
  const { phase, playing, seats, results, rounds, round, targetMs } = game;
  const own = playing ? seats.find((s) => s.seat === player.seat) : undefined;
  const mine = own && results?.find((r) => r.seat === player.seat);
  const face = () => {
    if (phase === "setup")
      return <Wait title="Blinde Stoppuhr" text="Zähl im Kopf weiter, wenn die Uhr verschwindet. Gleich startet der Gastgeber." />;
    if (phase === "finished") {
      const first = champions(seats);
      const won = first.some((s) => s.seat === player.seat);
      return (
        <Wait
          title={!won ? "Das war’s!" : first.length > 1 ? "Geteilter Sieg!" : "Du hast gewonnen!"}
          text={playing ? "Der Endstand" : "Bei der nächsten Partie bist du dabei."}
        >
          {rounds === 1 && results ? <Results results={results} seats={seats} /> : <Ranks scores={seats} />}
        </Wait>
      );
    }
    if (!own) return <Watch game={game} />;
    if (!mine) return <Buzzer key={game.step} game={game} stopped={own.stopped} online={online} clock={clock} send={send} />;
    const place = 1 + results!.filter((r) => r.points > mine.points).length;
    return (
      <Wait
        title={mine.stoppedMs === undefined ? offText(mine) : timeText(mine.stoppedMs)}
        text={mine.winner ? "Platz 1: Niemand war näher dran!" : mine.points ? `Platz ${place} in dieser Runde` : "Das gibt keine Punkte."}
      >
        {mine.stoppedMs !== undefined && <p className="sw-own">{offText(mine)}</p>}
        {mine.exact && <p className="sw-exact">Punktlandung!</p>}
        <div className="sw-gain">+{mine.points}</div>
      </Wait>
    );
  };
  return (
    <div className="sw-pad">
      <div className="sw-info">
        <PadHead player={player} points={own && phase !== "setup" ? own.points : undefined} />
        {targetMs !== undefined && phase !== "finished" && (
          <p className="sw-target">
            <span>{rounds > 1 ? `Runde ${round}/${rounds} · Ziel` : "Ziel"}</span>
            <strong>{timeText(targetMs)}</strong>
          </p>
        )}
      </div>
      {/* Der Buzzer nennt den Grund selbst. */}
      {game.paused && online && (!own || mine) && (
        <p className="sw-halt" role="status">
          {haltText(game)}
        </p>
      )}
      {face()}
    </div>
  );
}
