import { useEffect, useRef, useState, type PointerEvent } from "react";
import { grid, maxPoints, maxStrokePoints, maxStrokes } from "../../shared/draw.ts";
import {
  applyInk,
  brushes,
  eraser,
  inks,
  maxInk,
  pointsOf,
  type Brush,
  type Ink,
  type ScribbleStroke,
  type ScribbleView,
} from "../../shared/scribble.ts";
import { fit, simplify } from "../draw/paint.ts";
import { text as i18n } from "./i18n.ts";
import { paint, paintStroke } from "./paint.ts";
import { Clock } from "./parts.tsx";
import { useClock, type Send } from "./util.ts";

const flushMs = 80; // so oft gehen neue Punkte an den Server
const minStep = 4; // Mindestabstand zweier Punkte in Rastereinheiten
const tolerance = 2;

type Live = {
  pointer: number;
  c: number;
  w: Brush;
  raw: number[]; // noch nicht gesendete Punkte
  tip: [number, number]; // letzter Punkt
  open: boolean; // der letzte Strich in `strokes` gehört zu diesem Finger
};

const copy = (strokes: readonly ScribbleStroke[] = []) =>
  strokes.map(({ c, w, p }) => ({ c, w, p: [...p] }));

// Zeichenfläche am Handy. `strokes` enthält genau, was gesendet wurde, und folgt denselben Regeln wie der Server.
// Dessen Stand gilt beim Einhängen und nach jeder Unterbrechung; dazwischen läuft er nur hinterher.
export function Sketch({ game, live, send }: { game: ScribbleView; live: boolean; send: Send }) {
  const t = i18n(game.lang);
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<ScribbleStroke[]>(undefined);
  strokes.current ??= copy(game.me?.strokes);
  const finger = useRef<Live>(undefined);
  const [color, setColor] = useState(0);
  const [erasing, erase] = useState(false);
  const [brush, setBrush] = useState<Brush>(0);
  const [asking, ask] = useState(false);
  const [, refresh] = useState(0);
  const left = useClock(game) ?? 0;
  const over = left <= 0;

  const all = strokes.current;
  const full = all.length >= maxStrokes || pointsOf(all) > maxPoints - maxInk;
  const locked = !live || over;

  const repaint = () => canvas.current && paint(canvas.current, strokes.current!);

  // Schickt, was seit dem letzten Mal dazukam. Jedes Stück wird für sich ausgedünnt, denn Gesendetes ändert sich nicht mehr.
  const flush = () => {
    const current = finger.current;
    if (!current?.raw.length) return;
    const { c, w, raw } = current;
    const list = strokes.current!;
    current.raw = [];
    let rest = current.open
      ? simplify([...list.at(-1)!.p.slice(-2), ...raw], tolerance).slice(2)
      : simplify(raw, tolerance);
    while (rest.length) {
      const last = current.open ? list.at(-1)! : undefined;
      const from = last ? last.p.length / 2 : 0;
      if (last && from >= maxStrokePoints) {
        // Strich voll: am letzten Punkt beginnt nahtlos ein neuer.
        current.open = false;
        rest = [...last.p.slice(-2), ...rest];
        continue;
      }
      const p = rest.slice(0, 2 * Math.min(maxInk, maxStrokePoints - from));
      const ink: Ink = { type: "ink", at: last ? list.length - 1 : list.length, from, c, w, p };
      if (!applyInk(list, ink)) {
        finger.current = undefined; // Budget leer
        repaint();
        refresh((n) => n + 1);
        return;
      }
      send(ink);
      current.open = true;
      rest = rest.slice(p.length);
    }
  };
  const commit = () => {
    if (!finger.current) return;
    flush();
    finger.current = undefined;
    repaint();
    refresh((n) => n + 1);
  };
  const latest = useRef({ flush, commit });
  latest.current = { flush, commit };

  useEffect(() => {
    const id = setInterval(() => latest.current.flush(), flushMs);
    return () => clearInterval(id);
  }, []);

  // Drehen oder andere Größe: Strich beenden und aus den Vektordaten neu zeichnen.
  useEffect(() => {
    const element = canvas.current!;
    const observer = new ResizeObserver(() => {
      latest.current.commit();
      fit(element);
      paint(element, strokes.current!);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Unterbrechung oder Pause: Was währenddessen entstand, kam nicht an. Danach gilt der Stand des Servers.
  useEffect(() => {
    finger.current = undefined;
    ask(false);
    if (!live) return;
    strokes.current = copy(game.me?.strokes);
    repaint();
    refresh((n) => n + 1);
  }, [live]);

  useEffect(() => {
    if (over) latest.current.commit();
  }, [over]);

  useEffect(() => {
    if (!asking) return;
    const id = setTimeout(() => ask(false), 3000);
    return () => clearTimeout(id);
  }, [asking]);

  const spot = (event: { clientX: number; clientY: number }): [number, number] => {
    const box = canvas.current!.getBoundingClientRect();
    const place = (value: number) => Math.min(grid, Math.max(0, Math.round(value * grid)));
    return [
      place((event.clientX - box.left) / box.width),
      place((event.clientY - box.top) / box.height),
    ];
  };

  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (locked || full || finger.current || (event.pointerType === "mouse" && event.button !== 0))
      return;
    event.currentTarget.setPointerCapture(event.pointerId);
    ask(false);
    const tip = spot(event);
    const c = erasing ? eraser : color;
    finger.current = { pointer: event.pointerId, c, w: brush, raw: [...tip], tip, open: false };
    const ctx = canvas.current!.getContext("2d");
    if (ctx) paintStroke(ctx, { c, w: brush, p: tip });
  };
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = finger.current;
    if (current?.pointer !== event.pointerId) return;
    const ctx = canvas.current!.getContext("2d");
    const merged = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const e of merged.length ? merged : [event.nativeEvent]) {
      const next = spot(e);
      const { c, w, tip } = current;
      if (Math.hypot(next[0] - tip[0], next[1] - tip[1]) < minStep) continue;
      if (ctx) paintStroke(ctx, { c, w, p: [...tip, ...next] });
      current.raw.push(...next);
      current.tip = next;
    }
  };
  const up = (event: PointerEvent<HTMLCanvasElement>) => {
    if (finger.current?.pointer === event.pointerId) commit();
  };

  const undo = () => {
    if (locked || finger.current || !strokes.current!.pop()) return;
    send({ type: "undo" });
    repaint();
    refresh((n) => n + 1);
  };
  const clear = () => {
    if (locked || finger.current) return;
    if (!asking) return ask(true);
    ask(false);
    strokes.current = [];
    send({ type: "clear" });
    repaint();
    refresh((n) => n + 1);
  };

  return (
    <div className="scribble-sketch" onContextMenu={(event) => event.preventDefault()}>
      <div className="scribble-bar">
        <h1>
          <small>{t.yourWord}</small> {game.me?.word}
        </h1>
        <Clock left={left} />
      </div>
      <canvas
        ref={canvas}
        className="scribble-paper"
        role="img"
        aria-label={t.drawingArea}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
      />
      <div className="scribble-tools">
        <div className="scribble-colors" role="group" aria-label={t.colors}>
          {inks.map(({ id, hex }, i) => (
            <button
              key={id}
              className="scribble-color"
              style={{ background: hex }}
              aria-label={t.color[id]}
              aria-pressed={!erasing && color === i}
              onClick={() => {
                setColor(i);
                erase(false);
              }}
            />
          ))}
        </div>
        <div className="scribble-row">
          {brushes.map((width, i) => (
            <button
              key={width}
              className="scribble-tool"
              aria-label={t.brush[i]}
              aria-pressed={brush === i}
              onClick={() => setBrush(i as Brush)}
            >
              <span
                className={"scribble-dot" + (erasing ? " empty" : "")}
                style={{
                  width: 6 + width / 2,
                  height: 6 + width / 2,
                  background: erasing ? undefined : inks[color].hex,
                }}
              />
            </button>
          ))}
          <button
            className="scribble-tool"
            aria-label={t.eraser}
            aria-pressed={erasing}
            onClick={() => erase(!erasing)}
          >
            <span className="scribble-rubber" />
          </button>
          <button
            className="scribble-tool"
            aria-label={t.undo}
            disabled={locked || !strokes.current.length}
            onClick={undo}
          >
            ↶
          </button>
          <button
            className={"scribble-tool" + (asking ? " sure" : "")}
            aria-label={asking ? t.clearSure : t.clear}
            disabled={locked || !strokes.current.length}
            onClick={clear}
          >
            {asking ? "✕?" : "✕"}
          </button>
        </div>
        <p className="scribble-note" role="status">
          {over ? t.timeUp : asking ? t.clearSure : full ? t.full : ""}
        </p>
      </div>
    </div>
  );
}
