import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  grid,
  maxPoints,
  maxStrokePoints,
  maxStrokes,
  palettes,
  pointsOf,
  rushMs,
  type DrawStroke,
  type DrawView,
} from "../../shared/draw.ts";
import { text as i18n } from "./i18n.ts";
import { fit, paint, paintStroke, simplify } from "./paint.ts";
import { time, useClock, type Send } from "./util.ts";

const minStep = 4; // Mindestabstand zweier Punkte in Rastereinheiten
const tolerance = 2;

const equal = (a: DrawStroke, b: DrawStroke) =>
  a.c === b.c && a.w === b.w && a.p.join() === b.p.join();

type Live = { pointer: number; stroke: DrawStroke };

// Zeichenfläche am Handy. Jeder fertige Strich geht sofort an den Server und bleibt dort geheim;
// beim Neuladen kommt der eigene Entwurf über `me.strokes` zurück.
export function Sketch({ game, online, send }: { game: DrawView; online: boolean; send: Send }) {
  const t = i18n(game.lang);
  const me = game.me!;
  const palette = palettes[me.palette ?? 0];
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<DrawStroke[]>([...(me.strokes ?? [])]);
  const live = useRef<Live>(undefined);
  const [color, setColor] = useState<DrawStroke["c"]>(0);
  const [brush, setBrush] = useState<DrawStroke["w"]>(0);
  const [asking, ask] = useState(false);
  const [undone, setUndone] = useState(false); // sofort gesperrt, sonst nähme ein Doppeltipp zwei Striche zurück
  const [, refresh] = useState(0);
  const left = useClock(game) ?? 0;

  const full =
    strokes.current.length >= maxStrokes || pointsOf(strokes.current) >= maxPoints;
  const locked = !online || left <= 0 || full || asking;

  const repaint = () => {
    if (canvas.current) paint(canvas.current, strokes.current, palette);
  };

  // Laufenden Strich ausdünnen, bei Überlänge teilen, ins Budget einpassen und abschicken.
  const commit = () => {
    const current = live.current;
    if (!current) return;
    live.current = undefined;
    const { c, w, p } = current.stroke;
    const slim = simplify(p, tolerance);
    const from = strokes.current.length;
    let rest = maxPoints - pointsOf(strokes.current);
    // Teilstücke überlappen um einen Punkt, damit keine Lücke entsteht.
    for (let i = 0; i === 0 || i < slim.length - 2; i += (maxStrokePoints - 1) * 2) {
      if (rest <= 0 || strokes.current.length >= maxStrokes) break;
      const part = slim.slice(i, i + Math.min(maxStrokePoints, rest) * 2);
      strokes.current.push({ c, w, p: part });
      rest -= part.length / 2;
    }
    if (strokes.current.length > from)
      send({ type: "strokes", from, strokes: strokes.current.slice(from) });
    repaint();
    refresh((n) => n + 1);
  };
  const latest = useRef(commit);
  latest.current = commit;

  // Drehen oder andere Größe: Strich beenden und aus den Vektordaten neu zeichnen.
  useEffect(() => {
    const element = canvas.current!;
    const observer = new ResizeObserver(() => {
      latest.current();
      fit(element);
      paint(element, strokes.current, palette);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [palette]);

  // Nach einer Unterbrechung oder Pause mit dem Stand des Servers abgleichen und Fehlendes nachreichen.
  useEffect(() => {
    latest.current();
    if (!online) return;
    const known = game.me?.strokes ?? [];
    const mine = strokes.current;
    let same = 0;
    while (same < known.length && same < mine.length && equal(known[same], mine[same])) same++;
    const extra = known.length - same;
    if (extra > 1 || (extra && !game.me?.undo)) {
      // Lässt sich nicht angleichen: Es gilt der Server.
      strokes.current = [...known];
      repaint();
      refresh((n) => n + 1);
      return;
    }
    if (extra) send({ type: "undo" }); // „Zurück“ ging beim Abbruch verloren
    if (mine.length > same) send({ type: "strokes", from: same, strokes: mine.slice(same) });
    // Nur beim Wechsel des Verbindungsstatus: danach kommt jeder Strich einzeln an.
  }, [online]);

  // Zeit um: Den angefangenen Strich nimmt der Server im Nachlauf noch an.
  const over = left <= 0;
  useEffect(() => {
    if (over) latest.current();
  }, [over]);

  const spot = (event: { clientX: number; clientY: number }) => {
    const box = canvas.current!.getBoundingClientRect();
    const place = (value: number) => Math.min(grid, Math.max(0, Math.round(value * grid)));
    return [
      place((event.clientX - box.left) / box.width),
      place((event.clientY - box.top) / box.height),
    ] as const;
  };

  const down = (event: PointerEvent<HTMLCanvasElement>) => {
    if (locked || live.current || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const stroke: DrawStroke = { c: color, w: brush, p: [...spot(event)] };
    live.current = { pointer: event.pointerId, stroke };
    const ctx = canvas.current!.getContext("2d");
    if (ctx) paintStroke(ctx, stroke, palette);
  };
  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const current = live.current;
    if (current?.pointer !== event.pointerId) return;
    const ctx = canvas.current!.getContext("2d");
    const { c, w, p } = current.stroke;
    const merged = event.nativeEvent.getCoalescedEvents?.() ?? [];
    for (const e of merged.length ? merged : [event.nativeEvent]) {
      const [x, y] = spot(e);
      const [px, py] = p.slice(-2);
      if (Math.hypot(x - px, y - py) < minStep) continue;
      p.push(x, y);
      if (ctx) paintStroke(ctx, { c, w, p: [px, py, x, y] }, palette);
    }
  };
  const up = (event: PointerEvent<HTMLCanvasElement>) => {
    if (live.current?.pointer === event.pointerId) commit();
  };

  const canUndo = online && !over && !!me.undo && !undone && strokes.current.length > 0;
  const undo = () => {
    if (!canUndo) return;
    strokes.current.pop();
    setUndone(true);
    send({ type: "undo" });
    repaint();
    refresh((n) => n + 1);
  };

  return (
    <div className="draw-sketch" onContextMenu={(event) => event.preventDefault()}>
      <div className="draw-task">
        <span>{t.yourTitle}</span>
        <h1 className={(me.prompt?.length ?? 0) > 34 ? "long" : ""}>{me.prompt}</h1>
        <div className={"draw-clock" + (left <= rushMs ? " low" : "")} role="timer">
          {time(left)}
        </div>
      </div>
      <canvas
        ref={canvas}
        className="draw-paper"
        role="img"
        aria-label={t.paper}
        style={{ background: palette.paper }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
      />
      <div className="draw-tools">
        {asking ? (
          <div className="draw-ask" role="alertdialog" aria-label={t.finishAsk}>
            <p>{t.finishAsk}</p>
            <button
              className="draw-go"
              disabled={!online || over}
              onClick={() => send({ type: "done" })}
            >
              {t.finishYes}
            </button>
            <button className="draw-quiet" disabled={full} onClick={() => ask(false)}>
              {t.finishNo}
            </button>
          </div>
        ) : (
          <>
            <div className="draw-colors">
              {palette.colors.map((value, i) => (
                <button
                  key={value}
                  className="draw-color"
                  style={{ background: value, borderColor: palette.paper }}
                  aria-label={t.color(i + 1)}
                  aria-pressed={color === i}
                  onClick={() => setColor(i as DrawStroke["c"])}
                />
              ))}
            </div>
            <div className="draw-brushes">
              {([0, 1] as const).map((i) => (
                <button
                  key={i}
                  className="draw-brush"
                  aria-label={i ? t.thick : t.thin}
                  aria-pressed={brush === i}
                  onClick={() => setBrush(i)}
                >
                  <span
                    className={"draw-dot" + (i ? " thick" : "")}
                    style={{ background: palette.colors[color] }}
                  />
                </button>
              ))}
              <button className="draw-brush" aria-label={t.undo} disabled={!canUndo} onClick={undo}>
                {t.undoShort}
              </button>
            </div>
            <button
              className="draw-go"
              disabled={!online || over || !strokes.current.length}
              onClick={() => ask(true)}
            >
              {t.finish}
            </button>
          </>
        )}
        <p className="draw-note" role="status">
          {over ? t.timeUp : full ? t.empty : ""}
        </p>
      </div>
    </div>
  );
}
