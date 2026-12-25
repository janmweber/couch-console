// Punktlandung am Handy: eine einzige große Fläche für einen Finger (Spec Kapitel 6). Sie zeigt nie an, wie lange schon
// gehalten wird. „Gedrückt“ kommt vom eigenen Finger, alles andere vom Server.
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { inputOf, pinDisciplines, pinTexts, valueText, type PinAction, type PinPadView } from "../../shared/pinpoint.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { champions, hue, PadHead, Ranks, Wait } from "../show/parts.tsx";
import { Icon } from "./Icon.tsx";
import { stampOf, type Clock } from "./clock.ts";

type Press = { at: number; pointer?: number };

function Touch({
  game,
  online,
  clock,
  send,
}: {
  game: PinPadView;
  online: boolean;
  clock: Clock;
  send: (action: PinAction) => void;
}) {
  const discipline = game.discipline!;
  const texts = pinTexts[discipline];
  const hold = inputOf[discipline] === "hold";
  const state = game.me?.state;
  const closed = state === "done" || state === "missed";
  const done = closed || game.phase === "reveal";
  const live = online && !game.paused && game.phase === "play" && !closed;
  const press = useRef<Press>(undefined);
  const [pressed, setPressed] = useState(false);

  const start = (at: number, pointer?: number) => {
    press.current = { at, pointer };
    setPressed(true);
    navigator.vibrate?.(15);
    send({ type: "down" });
  };
  const stop = (action?: PinAction) => {
    if (!press.current) return;
    press.current = undefined;
    setPressed(false);
    if (action) send(action);
  };
  const finger = (e: PointerEvent<HTMLButtonElement>) => {
    if (!live || !e.isPrimary || e.button !== 0 || press.current) return;
    if (!hold) return send({ type: "tap", at: clock.of(e) });
    e.currentTarget.setPointerCapture(e.pointerId);
    start(stampOf(e), e.pointerId);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    if (e.type === "keyup") {
      if (press.current && press.current.pointer === undefined)
        stop({ type: "up", holdMs: stampOf(e) - press.current.at });
    } else if (live && !e.repeat && !press.current) {
      if (hold) start(stampOf(e));
      else send({ type: "tap", at: clock.of(e) });
    }
  };

  // Der Server hat losgelassen, die Verbindung fehlt oder die Phase ist vorbei: Der Finger zählt nicht mehr.
  useEffect(() => {
    if (!live) stop();
  }, [live]);
  // Hält der Server einen Finger für gedrückt, den es hier nicht mehr gibt (Seite neu geladen), wird der Versuch frei.
  useEffect(() => {
    if (live && state === "holding" && !press.current) send({ type: "cancel" });
  }, [live, state]);
  const abort = useRef(() => {});
  abort.current = () => stop({ type: "cancel" });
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
  // Vibration beim Einloggen; auf iPhones gibt es sie nicht.
  const before = useRef(done);
  useEffect(() => {
    if (done && !before.current && state === "done") navigator.vibrate?.(40);
    before.current = done;
  }, [done, state]);

  const label = done ? (state === "done" ? texts.done : state === "missed" ? "ZU SPÄT!" : "VORBEI!") : pressed ? texts.pressed : texts.idle;
  const hint = !online
    ? "Verbindung unterbrochen"
    : game.paused === "tv"
      ? "Der Fernseher ist getrennt. Danach beginnt die Disziplin neu."
      : game.phase === "intro"
        ? texts.rule
        : done
          ? "Schau auf den Fernseher!"
          : texts.call;
  return (
    <>
      {/* Nicht `disabled`: Sonst käme das Loslassen nicht mehr an, wenn der Server zuerst sperrt. */}
      <button
        className="pp-touch"
        aria-disabled={!live}
        data-state={done ? "done" : pressed ? "pressed" : live ? "ready" : "locked"}
        onPointerDown={finger}
        onPointerUp={(e) => {
          if (press.current?.pointer === e.pointerId) stop({ type: "up", holdMs: stampOf(e) - press.current.at });
        }}
        onPointerCancel={(e) => press.current?.pointer === e.pointerId && stop({ type: "cancel" })}
        onKeyDown={key}
        onKeyUp={key}
      >
        <Icon kind={discipline} />
        <span>{label}</span>
        {game.phase === "intro" && !game.paused && <small>Gleich geht’s los. Schau auf den Fernseher!</small>}
      </button>
      <p className="show-status pp-hint" role="status">
        {hint}
      </p>
    </>
  );
}

// Alle Ergebnisse der Disziplin, die beste Leistung zuerst.
function Results({ game }: { game: PinPadView }) {
  const { discipline, results = [], seats } = game;
  if (!discipline) return null;
  return (
    <ol className="show-ranks" aria-label="Ergebnisse">
      {[...results]
        .sort((a, b) => b.points - a.points || a.seat - b.seat)
        .map((r) => (
          <li key={r.seat} className={r.winner ? "first" : ""} style={hue(r.seat)}>
            <span className="show-name">{seats.find((s) => s.seat === r.seat)?.name}</span>
            <BotTag seat={r.seat} />
            <span className="pp-value">{valueText(discipline, r)}</span>
            <strong>+{r.points}</strong>
          </li>
        ))}
    </ol>
  );
}

// Zuschauer: was gerade läuft, der Gesamtstand und nach der Auflösung alle Ergebnisse. Vorher nur „fertig“ (Spec 4.5).
function Watch({ game }: { game: PinPadView }) {
  const { phase, seats, results, paused } = game;
  const ready = seats.filter((s) => s.done).length;
  const news = paused
    ? "Pause"
    : phase === "intro"
      ? "Gleich geht’s los"
      : phase === "play"
        ? `${ready} von ${seats.length} sind fertig`
        : results
          ? "So ist es ausgegangen"
          : "Foto-Finish …";
  return (
    <Wait title={news} text="Du schaust zu und bist bei der nächsten Partie dabei.">
      {results && <Results game={game} />}
      <h2 className="pp-label">Gesamtstand</h2>
      <Ranks scores={seats} />
    </Wait>
  );
}

export function PinpointPad({
  game,
  player,
  online,
  clock,
  send,
}: {
  game: PinPadView;
  player: Player;
  online: boolean;
  clock: Clock;
  send: (action: PinAction) => void;
}) {
  const { phase, me, seats, discipline, results } = game;
  const own = seats.find((s) => s.seat === player.seat);
  const face = () => {
    if (phase === "setup")
      return (
        <Wait title="Punktlandung" text="Ein Finger genügt. Sobald der Gastgeber startet, geht es los.">
          <div className="pp-badges" aria-hidden="true">
            {pinDisciplines.map((d) => (
              <Icon key={d} kind={d} />
            ))}
          </div>
        </Wait>
      );
    if (phase === "finished") {
      const first = champions(seats);
      const won = first.some((s) => s.seat === player.seat);
      return (
        <Wait
          title={!won ? "Das war’s!" : first.length > 1 ? "Geteilter Sieg!" : "Du hast gewonnen!"}
          text={me ? "Der Endstand" : "Bei der nächsten Partie bist du dabei."}
        >
          <Ranks scores={seats} />
        </Wait>
      );
    }
    if (!me) return <Watch game={game} />;
    const mine = results?.find((r) => r.seat === player.seat);
    if (!mine || !discipline) return <Touch key={game.step} game={game} online={online} clock={clock} send={send} />;
    const rank = 1 + results!.filter((r) => r.points > mine.points).length;
    return (
      <Wait
        title={valueText(discipline, mine)}
        text={mine.bullseye ? "Punktlandung!" : mine.winner ? "Niemand war genauer." : `Platz ${rank} in dieser Disziplin`}
      >
        <div className="pp-gain">+{mine.points}</div>
        <p>
          Gesamt: Platz {1 + seats.filter((s) => s.points > (own?.points ?? 0)).length} von {seats.length}
        </p>
      </Wait>
    );
  };
  return (
    <>
      <div className="pp-top">
        <PadHead player={player} points={me && phase !== "setup" ? own?.points : undefined} />
        {discipline && (
          <p className="pp-now">
            <Icon kind={discipline} />
            {game.round}/{game.rounds} · {pinTexts[discipline].title}
          </p>
        )}
      </div>
      {face()}
    </>
  );
}
