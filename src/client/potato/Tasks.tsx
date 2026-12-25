// Heiße Kartoffel: die Aufgaben am Handy (Spec 2). Gewertet wird nur am Server.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  bar,
  barAt,
  items,
  lockMs,
  paints,
  swipe,
  swipeDir,
  type Dir,
  type PotatoAction,
  type PotatoTask,
  type PotatoView,
} from "../../shared/potato.ts";
import { createClock } from "../eyes/clock.ts";
import { Arrow, dirNames, PaintShape, Sign } from "./icons.tsx";
import { ItemArt } from "./items.tsx";

const guardMs = 250; // so lange nach dem Erscheinen zählt kein Tipp

type Props = { game: PotatoView; usable: boolean; send: (action: PotatoAction) => void };

// Sperrt kurz nach dem Erscheinen. Die Ansicht muss dafür mit dem Schritt neu eingehängt werden (key).
export function useGuard() {
  const until = useRef(0);
  useLayoutEffect(() => void (until.current = performance.now() + guardMs), []);
  return until;
}

export function Task({ game, usable, send }: Props) {
  const task = game.me!.task!;
  const { done, total, misses } = game.doing!;
  const until = useGuard();
  const seen = useRef(misses);
  useLayoutEffect(() => {
    if (misses > seen.current) until.current = performance.now() + lockMs;
    seen.current = misses;
  }, [misses]);
  const act = (action: PotatoAction) => {
    if (usable && performance.now() >= until.current) send(action);
  };
  return (
    // Zwei gleiche Animationen im Wechsel, damit jeder Fehler neu schüttelt, ohne die Aufgabe neu einzuhängen.
    <div className="pt-task" data-miss={misses ? misses % 2 : undefined}>
      <div className="pt-ask">
        <h1>
          <Ask task={task} />
        </h1>
        {task.kind === "order" ? (
          <p className="pt-order">
            {task.want.map((id, i) => (
              <span key={id} data-done={i < done || undefined} data-now={i === done || undefined}>
                <Sign id={id} />
              </span>
            ))}
          </p>
        ) : total > 1 && (
          <p className="pt-dots" role="img" aria-label={`${done + 1} von ${total}`}>
            {Array.from({ length: total }, (_, i) => (
              <span key={i} data-done={i < done || undefined} data-now={i === done || undefined} />
            ))}
          </p>
        )}
        <p className="pt-miss" role="status">
          {misses > 0 && "Daneben! Nochmal."}
        </p>
      </div>
      {task.kind === "bar" ? (
        <Bar game={game} task={task} usable={usable} stop={(t) => act({ type: "stop", t })} />
      ) : task.kind === "swipe" ? (
        <Swipe want={task.want} done={done} usable={usable} send={(dx, dy) => act({ type: "swipe", at: done, dx, dy })} />
      ) : (
        <Tiles task={task} usable={usable} tap={(pick) => act({ type: "tap", at: done, pick })} />
      )}
    </div>
  );
}

function Ask({ task }: { task: PotatoTask }) {
  if (task.kind === "math") return task.text;
  if (task.kind === "bar") return "Stoppe im grünen Bereich!";
  if (task.kind === "swipe") return task.want.length > 1 ? "Wische nacheinander!" : "Wische!";
  if (task.kind === "order") return "Tippe in dieser Reihenfolge!";
  if (task.kind === "item") return <>Finde: {items[task.want]}</>;
  return (
    <>
      Tippe auf {paints[task.want].name} <PaintShape id={task.want} />
    </>
  );
}

type Choice = Extract<PotatoTask, { kind: "color" | "math" | "order" | "item" }>;
function tilesOf(task: Choice): { face: ReactNode; style?: CSSProperties }[] {
  if (task.kind === "color")
    return task.tiles.map((id) => ({ face: <PaintShape id={id} />, style: { background: paints[id].hex } }));
  if (task.kind === "order") return task.keys.map((id) => ({ face: <Sign id={id} /> }));
  if (task.kind === "item") return task.tiles.map((id) => ({ face: <ItemArt id={id} /> }));
  return task.options.map((n) => ({ face: n }));
}

function Tiles({
  task,
  usable,
  tap,
}: {
  task: Choice;
  usable: boolean;
  tap: (pick: number) => void;
}) {
  const tiles = tilesOf(task);
  return (
    <div className="pt-tiles" data-kind={task.kind} data-size={tiles.length}>
      {tiles.map(({ face, style }, i) => (
        <button
          key={i}
          type="button"
          disabled={!usable}
          style={style}
          onPointerDown={(e) => e.button === 0 && tap(i)}
          onClick={(e) => e.detail === 0 && tap(i)}
        >
          {face}
        </button>
      ))}
    </div>
  );
}

const keys: Record<string, [number, number]> = {
  ArrowUp: [0, -swipe.enough],
  ArrowDown: [0, swipe.enough],
  ArrowLeft: [-swipe.enough, 0],
  ArrowRight: [swipe.enough, 0],
};

function Swipe({
  want,
  done,
  usable,
  send,
}: {
  want: Dir[];
  done: number;
  usable: boolean;
  send: (dx: number, dy: number) => void;
}) {
  const from = useRef<{ id: number; x: number; y: number }>(undefined);
  const [unclear, setUnclear] = useState(false);
  // Je Berührung höchstens eine Bewegung: gesendet wird unterwegs, sobald sie deutlich ist, sonst beim Loslassen.
  const read = (e: React.PointerEvent, last: boolean) => {
    const start = from.current;
    if (!start || start.id !== e.pointerId) return;
    const dx = Math.round(e.clientX - start.x),
      dy = Math.round(e.clientY - start.y);
    const clear = !!swipeDir(dx, dy);
    if (!last && !(clear && Math.hypot(dx, dy) >= swipe.enough)) return;
    from.current = undefined;
    setUnclear(!clear);
    if (clear) send(dx, dy);
  };
  return (
    <div
      className="pt-swipe"
      role="button"
      tabIndex={0}
      aria-label={"Nach " + dirNames[want[done]] + " wischen"}
      aria-disabled={!usable}
      onPointerDown={(e) => {
        if (!usable || from.current) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => read(e, false)}
      onPointerUp={(e) => read(e, true)}
      onPointerCancel={() => (from.current = undefined)}
      onKeyDown={(e) => keys[e.key] && send(...keys[e.key])}
    >
      {want.map((dir, i) => (
        <span key={i} data-dir={dir} data-now={i === done || undefined} data-done={i < done || undefined}>
          <Arrow dir={dir} />
        </span>
      ))}
      <p role="status">{unclear && "Deutlicher wischen"}</p>
    </div>
  );
}

function Bar({
  game,
  task,
  usable,
  stop,
}: {
  game: PotatoView;
  task: Extract<PotatoTask, { kind: "bar" }>;
  usable: boolean;
  stop: (t: number) => void;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  const [clock] = useState(createClock);
  // Läuft ab dem Stand des Servers lokal weiter, auch nach dem Wiederverbinden an der richtigen Stelle.
  useLayoutEffect(() => clock.set(String(game.step), game.elapsed, !usable), [game, usable]);
  useEffect(() => {
    let id = requestAnimationFrame(function frame() {
      marker.current?.style.setProperty("left", barAt(clock.now()) * 100 + "%");
      id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, []);
  const press = () => stop(Math.round(clock.now()));
  return (
    <div className="pt-bar">
      <div className="pt-track" aria-hidden="true">
        <span className="pt-zone" style={{ left: task.from * 100 + "%", width: bar.width * 100 + "%" }} />
        <span className="pt-marker" ref={marker} />
      </div>
      <button
        type="button"
        className="pt-stop"
        disabled={!usable}
        onPointerDown={(e) => e.button === 0 && press()}
        onClick={(e) => e.detail === 0 && press()}
      >
        STOPP!
      </button>
    </div>
  );
}
