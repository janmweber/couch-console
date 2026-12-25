// Perfect Slice am Handy: genau ein Fingerstrich (Spec 5). Nach dem Einloggen bleibt der Schnitt verdeckt.
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { field, readLine, type SliceAction, type SliceFigure, type SliceLine, type SliceView } from "../../shared/slice.ts";
import type { Player } from "../../shared/protocol.ts";
import { BotTag } from "../BotTag.tsx";
import { champions, hue, PadHead, Ranks, Wait } from "../show/parts.tsx";
import { useTime } from "./clock.ts";
import { fieldIn } from "./paint.ts";
import { calm, Figure, roundOf, seatColor, verdictOf } from "./parts.tsx";
import { createScene, type Scene } from "./scene.ts";

const edge = 24; // px am Bildschirmrand: Dort löst iOS die Zurück-Geste aus
const flashMs = 450; // so lange ist der eigene Hieb zu sehen

type Send = (action: SliceAction) => void;

function Cutter({
  figure,
  color,
  online,
  locked,
  left,
  send,
}: {
  figure: SliceFigure;
  color: string;
  online: boolean;
  locked: boolean;
  left: number;
  send: Send;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene>(undefined);
  const stroke = useRef<{ pointer: number; line: SliceLine }>(undefined);
  const struck = useRef(0); // Zeitpunkt des eigenen Hiebs
  const [sent, setSent] = useState<SliceLine>(); // unterwegs zum Server
  const [flash, setFlash] = useState(false);
  const over = left <= 0;
  const live = online && !locked && !sent && !over;

  const draw = () => {
    if (sent) return scene.current?.cut(sent, "cut", calm() ? Infinity : performance.now() - struck.current);
    const line = stroke.current?.line;
    if (line && (line[0] !== line[2] || line[1] !== line[3])) scene.current?.preview(line, !readLine(line));
    else scene.current?.whole();
  };
  const latest = useRef(draw);
  latest.current = draw;
  const drop = () => {
    stroke.current = undefined;
    latest.current();
  };
  const commit = () => {
    const line = stroke.current && readLine(stroke.current.line);
    drop();
    // Zu kurz war ein versehentlicher Tipp, ohne Verbindung käme der Schnitt verspätet an: Der Versuch bleibt frei.
    if (!line || !online || locked || sent) return;
    send({ type: "cut", line });
    navigator.vibrate?.(40);
    struck.current = performance.now();
    setSent(line);
    setFlash(true);
  };

  const spot = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const { size, x, y } = fieldIn(box.width, box.height);
    return [((e.clientX - box.left - x) / size) * field, ((e.clientY - box.top - y) / size) * field] as const;
  };
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!live || stroke.current || !e.isPrimary || e.button !== 0) return;
    if (e.pointerType === "touch" && (e.clientX < edge || e.clientX > window.innerWidth - edge)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = spot(e);
    stroke.current = { pointer: e.pointerId, line: [...at, ...at] };
  };
  const follow = (e: PointerEvent<HTMLCanvasElement>) => {
    const now = stroke.current;
    if (now?.pointer !== e.pointerId) return false;
    now.line = [now.line[0], now.line[1], ...spot(e)];
    return true;
  };
  const cancel = (e: PointerEvent<HTMLCanvasElement>) => {
    if (stroke.current?.pointer === e.pointerId) drop();
  };

  // Größe oder Ausrichtung geändert: Ein laufender Strich passt nicht mehr zum Bild. Der erste Aufruf kommt sofort.
  const { shape, angle } = figure;
  useEffect(() => {
    // Festgehalten, weil der Beobachter beim Phasenwechsel noch feuern kann, wenn die Referenz schon leer ist.
    const element = canvas.current!;
    const observer = new ResizeObserver(() => {
      scene.current = createScene(element, { shape, angle }, color);
      drop();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [shape, angle, color]);
  // Zeit um: Der angefangene Strich zählt so, wie er liegt, der Nachlauf am Server fängt die Laufzeit auf.
  useEffect(() => {
    if (over) commit();
  }, [over]);
  // Nach einer Trennung zählt allein der Server. Kam der Schnitt nicht an, ist der Versuch wieder frei.
  useEffect(() => {
    drop();
    setSent(undefined);
  }, [online]);
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(false), flashMs);
    let frame = requestAnimationFrame(function run() {
      latest.current();
      frame = requestAnimationFrame(run);
    });
    return () => {
      clearTimeout(id);
      cancelAnimationFrame(frame);
    };
  }, [flash]);

  const hidden = (locked || sent) && !flash;
  const hint = !online
    ? "Verbindung unterbrochen"
    : locked
      ? "Schau auf den Fernseher!"
      : sent
        ? "Schnitt wird übertragen …"
        : over
          ? "Zeit um!"
          : "Zieh einen Strich durch die Figur.";
  return (
    <div className="sl-stage">
      {/* Die Fläche bleibt gemountet, sonst ginge ein laufender Strich verloren. */}
      <canvas
        ref={canvas}
        className="sl-pull"
        data-hidden={hidden || undefined}
        role="img"
        aria-label="Figur zum Durchschneiden"
        onPointerDown={down}
        onPointerMove={(e) => follow(e) && latest.current()}
        onPointerUp={(e) => follow(e) && commit()}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
      />
      {hidden && (
        <div className="sl-lid">
          <h1>{locked ? "Geschnitten!" : "Zack!"}</h1>
        </div>
      )}
      <p className="show-status sl-hint" role="status">
        {hint}
      </p>
    </div>
  );
}

function Results({ game }: { game: SliceView }) {
  return (
    <ol className="show-ranks" aria-label="Schnitte dieser Runde">
      {[...(game.results ?? [])]
        .sort((a, b) => b.points - a.points || a.seat - b.seat)
        .map((r) => (
          <li key={r.seat} className={r.winner ? "first" : ""} style={hue(r.seat)}>
            <span className="show-name">{game.seats.find((s) => s.seat === r.seat)?.name}</span>
            <BotTag seat={r.seat} />
            <span className="sl-value">{verdictOf(r)}</span>
            <strong>+{r.points}</strong>
          </li>
        ))}
    </ol>
  );
}

function Watch({ game }: { game: SliceView }) {
  const { phase, seats, figure, results } = game;
  const ready = seats.filter((s) => s.locked).length;
  const news =
    phase === "countdown"
      ? "Gleich geht’s los"
      : phase === "cut"
        ? `${ready} von ${seats.length} haben geschnitten`
        : phase === "roundEnd"
          ? "Zwischenstand"
          : results
            ? "So wurde geschnitten"
            : "Schau auf den Fernseher!";
  return (
    <Wait title={news} text="Du schaust zu und bist bei der nächsten Partie dabei.">
      {phase === "cut" && figure && <Figure figure={figure} className="sl-small" />}
      {phase === "reveal" && results && <Results game={game} />}
      {phase === "roundEnd" && <Ranks scores={seats} />}
    </Wait>
  );
}

export function SlicePad({ game, player, online, send }: { game: SliceView; player: Player; online: boolean; send: Send }) {
  const { phase, me, seats, figure, results } = game;
  const { left = 0 } = useTime(game, online);
  const own = seats.find((s) => s.seat === player.seat);
  const seconds = Math.ceil(left / 1000);

  const body = () => {
    if (phase === "setup")
      return <Wait title="Perfect Slice" text="Ein Strich, zwei gleiche Hälften. Sobald der Gastgeber startet, geht es los." />;
    if (game.paused) return <Wait title="Pause" text={game.paused === "tv" ? "Der Fernseher ist getrennt. Gleich geht es weiter." : "Kein Mitspieler ist verbunden."} />;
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
    if (phase === "countdown") return <Wait title="Gleich geht’s los" text="Ein Strich, zwei gleiche Hälften. Du hast nur einen Versuch!" />;
    if (phase === "cut" && figure)
      return (
        <Cutter
          key={game.step}
          figure={figure}
          color={seatColor(player.seat)}
          online={online}
          locked={me.locked}
          left={left}
          send={send}
        />
      );
    const mine = results?.find((r) => r.seat === player.seat);
    if (phase === "roundEnd")
      return (
        <Wait title="Zwischenstand" text={`Gleich kommt Runde ${game.round + 1} von ${game.rounds}.`}>
          <Ranks scores={seats} />
        </Wait>
      );
    if (!mine || !figure) return <Wait title="Schau auf den Fernseher!" text="Gleich fällt die Klinge." />;
    // Gehen alle leer aus, stünden sonst alle auf Platz 1.
    const rank = 1 + results!.filter((r) => r.points > mine.points).length;
    return (
      <Wait
        title={verdictOf(mine)}
        text={mine.perfect ? "Perfekter Schnitt!" : mine.winner ? "Niemand war genauer." : mine.outcome !== "cut" ? "Diesmal gibt es keine Punkte." : `Platz ${rank} in dieser Runde`}
      >
        <Figure figure={figure} result={mine} color={seatColor(player.seat)} className="sl-small" />
        <strong className="sl-gain">+{mine.points}</strong>
      </Wait>
    );
  };

  return (
    <>
      <div className="sl-top">
        <PadHead player={player} points={me && phase !== "setup" ? own?.points : undefined} />
        {phase !== "setup" && phase !== "finished" && (
          <p className="sl-now">
            <span>{roundOf(game)}</span>
            {phase === "cut" && !game.paused && (
              <span className={"show-clock" + (seconds <= 3 ? " low" : "")} role="timer">
                0:{String(seconds).padStart(2, "0")}
              </span>
            )}
          </p>
        )}
      </div>
      {body()}
    </>
  );
}
