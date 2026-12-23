import { useId } from "react";
import { box, fit, revealLead, revealStep, type ScalePair, type ScaleReveal, type ScaleView } from "../../shared/scale.ts";
import { objectOf, type ScaleId } from "../../shared/scaleCatalog.ts";
import { Artwork, findBelow, Finder, Silhouette } from "./Stage.tsx";
import { calm, deviation, deviationText, gridPaths, isCentered, lengthText, nameOf, ratioText, seatColor, spot, useBeat } from "./util.ts";

// Zeichenfläche in Bildpunkten eines 1280 × 720 großen Fernsehers. Rechts bleibt eine Spalte für die Schildchen frei.
const view = { w: 1220, h: 452 };
const labels = { x: 842, w: 376, h: 54 };
const area = { x: 52, y: 14, w: 764, h: 388 };
const gap = 76;
const growMs = 380;
const cameraMs = 700;
const measureMs = 500;
const clickMs = 220; // Endstriche rasten ein
const stampAt = 500; // nach dem Einrasten
const stampMs = 320;
const burstAt = 450;
const burstMs = 1_000;
const settleMs = cameraMs + measureMs + clickMs + burstMs;

const part = (time: number, from: number, duration: number) => Math.max(0, Math.min(1, (time - from) / duration));
const ease = (p: number) => 1 - (1 - p) ** 3;
const blend = (a: number, b: number, p: number) => a * (b / a) ** p;

type Box = { x: number; y: number; width: number; height: number };

// Maßband: wird von unten bzw. links ausgezogen, mit Zehntelstrichen, dann rasten die Endstriche ein.
function Measure({ id, at, p, click, still }: { id: ScaleId; at: Box; p: number; click: number; still: boolean }) {
  if (!p) return null;
  const upright = objectOf(id).axis === "height";
  const full = upright ? at.height : at.width;
  const length = still ? full : full * ease(p);
  const x = upright ? at.x - 18 : at.x;
  const y = upright ? at.y + at.height : at.y + at.height + 20;
  const cap = still || !click ? 11 : 11 + 9 * (1 - ease(click));
  const mark = (way: number, half: number) =>
    upright ? `M${x - half} ${y - way}h${2 * half}` : `M${x + way} ${y - half}v${2 * half}`;
  let d = (upright ? `M${x} ${y}v${-length}` : `M${x} ${y}h${length}`) + mark(0, cap) + mark(length, cap);
  if (full >= 90) for (let i = 1; i < 10 && (full * i) / 10 < length; i++) d += mark((full * i) / 10, i === 5 ? 7 : 4);
  return (
    <g opacity={still ? p : 1}>
      <path className="sg-measure-halo" d={d} />
      <path className="sg-measure" d={d} />
    </g>
  );
}

// Punktlandung: Ring und Strahlen um die eingerastete Wahrheit.
function Burst({ at, p }: { at: Box; p: number }) {
  if (!p || p >= 1) return null;
  const x = at.x + at.width / 2;
  const y = at.y + at.height / 2;
  const r = Math.min(190, Math.max(46, Math.hypot(at.width, at.height) / 2)) * (0.75 + 0.45 * ease(p));
  let rays = "";
  for (let i = 0; i < 16; i++) {
    const [c, n] = [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)];
    rays += `M${x + c * (r + 10)} ${y + n * (r + 10)}L${x + c * (r + 34)} ${y + n * (r + 34)}`;
  }
  return (
    <g className="sg-burst" opacity={1 - p ** 2}>
      <circle cx={x} cy={y} r={r} />
      <path d={rays} />
    </g>
  );
}

export function Reveal({ game, pair, reveal }: { game: ScaleView; pair: ScalePair; reveal: ScaleReveal }) {
  const time = useBeat(game, settleMs);
  const window = useId();
  const { tips, ratio } = reveal;
  const snapAt = game.beat?.snapAt ?? 0;
  const snapped = time >= snapAt;
  const still = calm();
  const move = (p: number) => (still ? Number(p > 0) : ease(p));

  // Kamera: bis zum Einrasten nur Referenz und Tipps, sonst verriete der freie Platz die Wahrheit. Danach Referenz,
  // Wahrheit und alle Tipps bis Faktor 3. Wer weiter danebenliegt, wird angeschnitten.
  const before = tips.length ? Math.max(...tips.map((t) => t.factor)) : 1;
  const after = Math.max(ratio, ...tips.map((t) => t.factor).filter((f) => f <= 3 * ratio));
  const reach = blend(before, after, move(part(time, snapAt, cameraMs)));
  const a = box(objectOf(pair.ref));
  const b = box(objectOf(pair.target));
  const unit = fit(area, gap, a, b, reach);
  const centered = isCentered(pair.ref, pair.target);
  const base = area.y + (centered ? area.h / 2 : area.h);
  const left = area.x + (area.w - gap - unit * (a.w + reach * b.w)) / 2;
  const edge = left + unit * a.w;
  const middle = edge + gap + (unit * reach * b.w) / 2;
  const lay = (f: number) => spot(pair.target, middle - (unit * f * b.w) / 2, base, centered, unit * f);

  const ref = spot(pair.ref, left, base, centered, unit);
  const truth = lay(ratio);
  const grid = gridPaths(labels.x - 10, view.h, unit, left, base);
  const tiny = 2 * findBelow; // am Fernseher aus drei Metern Abstand
  const grown = move(part(time, snapAt, 450));
  const measured = part(time, snapAt + cameraMs, measureMs);
  const clicked = part(time, snapAt + cameraMs + measureMs, clickMs);
  const stamp = part(time, snapAt + stampAt, stampMs);
  const measuring = time >= snapAt + cameraMs;

  const shown = tips.map((tip, i) => ({
    tip,
    p: part(time, revealLead + i * revealStep(tips.length), growMs),
    at: lay(tip.factor),
  }));

  // Der zuletzt aufgedeckte Tipp ist hervorgehoben, bis die Wahrheit einrastet.
  const newest = snapped ? undefined : [...shown].reverse().find(({ p }) => p > 0)?.tip.seat;

  // Schildchen auf Höhe ihrer Silhouette, bei Gedränge auseinandergeschoben.
  const tags = shown
    .filter(({ p }) => p > 0)
    .map(({ tip, at, p }) => ({ tip, p, from: Math.max(8, at.y), y: Math.max(labels.h / 2, at.y) }))
    .sort((m, n) => m.y - n.y || n.tip.factor - m.tip.factor);
  const step = Math.min(labels.h + 5, (view.h - labels.h) / Math.max(1, tags.length - 1));
  tags.forEach((tag, i) => {
    if (i) tag.y = Math.max(tag.y, tags[i - 1].y + step);
  });
  for (let i = tags.length - 1; i >= 0; i--)
    tags[i].y = Math.min(tags[i].y, i === tags.length - 1 ? view.h - labels.h / 2 : tags[i + 1].y - step);

  return (
    <div className="sg-reveal">
      <svg className="sg-board" viewBox={`0 0 ${view.w} ${view.h}`} aria-hidden="true">
        <clipPath id={window}>
          <rect x={edge + gap / 3} y={0} width={Math.max(0, labels.x - 10 - edge - gap / 3)} height={view.h} />
        </clipPath>
        <path className="sg-grid" d={grid.major} />
        <path className="sg-grid" d={grid.minor} opacity={grid.fade} />
        {!centered && <path className="sg-ground" d={`M0 ${base}H${labels.x - 10}`} />}
        <g transform={ref.transform}>
          <Artwork id={pair.ref} />
        </g>
        <g clipPath={`url(#${window})`}>
          {snapped && (
            <g opacity={part(time, snapAt, still ? 400 : 200)} transform={lay(ratio * Math.max(0.02, grown)).transform}>
              <Artwork id={pair.target} />
            </g>
          )}
          {[...shown]
            .filter(({ p }) => p > 0)
            .sort((m, n) => n.tip.factor - m.tip.factor)
            .map(({ tip, p }) => (
              <g key={tip.seat} opacity={p} transform={lay(tip.factor * Math.max(0.02, move(p))).transform}>
                <Silhouette id={pair.target} color={seatColor(tip.seat)} filled={!snapped} focus={tip.seat === newest} />
              </g>
            ))}
        </g>
        {tags.map(({ tip, p, from, y }) => (
          <path
            key={tip.seat}
            className="sg-lead"
            opacity={p}
            d={`M${Math.min(labels.x - 20, middle)} ${from}L${labels.x - 14} ${y}H${labels.x}`}
          />
        ))}
        <Measure id={pair.ref} at={ref} p={measured} click={clicked} still={still} />
        <Measure id={pair.target} at={truth} p={measured} click={clicked} still={still} />
        {!still && tips.some((t) => t.bullseye) && <Burst at={truth} p={part(time, snapAt + burstAt, burstMs)} />}
        {unit < tiny && <Finder id={pair.ref} x={ref.x + ref.width / 2} y={ref.y} width={labels.x} size={24} />}
        {snapped && unit * ratio < tiny && (
          <Finder id={pair.target} x={middle} y={truth.y} width={labels.x} size={24} />
        )}
        {tags.map(({ tip, p, y }) => {
          // Ein Abzeichen braucht eine zweite Zeile: oben Name und Zahl, darunter der Stempel.
          const hit = snapped && tip.bullseye;
          const value = !snapped ? "" : deviation(tip.factor, ratio) ? deviationText(tip.factor, ratio) : "0 %";
          const line = hit ? 23 : labels.h / 2 + 8;
          return (
            <g
              key={tip.seat}
              opacity={p}
              transform={`translate(${labels.x + (still ? 0 : (1 - ease(p)) * 40)} ${y - labels.h / 2})`}
            >
              <rect
                className="sg-tag"
                width={labels.w}
                height={labels.h}
                rx={8}
                data-hit={hit || undefined}
                style={tip.seat === newest ? { stroke: seatColor(tip.seat), strokeWidth: 6 } : undefined}
              />
              <circle className="sg-tag-dot" cx={22} cy={line - 8} r={10} fill={seatColor(tip.seat)} />
              <text className="sg-tag-name" x={42} y={line}>
                {shorten(nameOf(game, tip.seat), value.length > 13 ? 9 : 11)}
              </text>
              <text className="sg-tag-value" x={labels.w - 12} y={line} textAnchor="end">
                {value}
              </text>
              {hit && stamp > 0 && (
                <g
                  className="sg-tag-stamp"
                  opacity={stamp}
                  transform={`translate(128 39) rotate(-3) scale(${still ? 1 : 2.2 - 1.2 * ease(stamp)})`}
                >
                  <rect x={-86} y={-12} width={172} height={24} rx={4} />
                  <text y={8} textAnchor="middle">
                    Punktlandung!
                  </text>
                </g>
              )}
            </g>
          );
        })}
        {!tips.length && (
          <text className="sg-tag-name" x={labels.x} y={60}>
            Niemand hat getippt.
          </text>
        )}
      </svg>
      <div className="sg-facts" aria-live="polite">
        <Fact id={pair.ref} size={measuring ? lengthText(reveal.refMm, reveal.refApprox) : undefined} />
        <strong className="sg-ratio" data-in={measured === 1 || undefined}>
          {measured === 1 ? ratioText(ratio) : "…"}
        </strong>
        <Fact id={pair.target} size={measuring ? lengthText(reveal.targetMm, reveal.targetApprox) : undefined} />
      </div>
    </div>
  );
}

const shorten = (name: string, max: number) => (name.length > max ? name.slice(0, max - 1) + "…" : name);

function Fact({ id, size }: { id: ScaleId; size?: string }) {
  return (
    <div className="sg-fact">
      <span>{objectOf(id).name}</span>
      <strong data-in={size ? true : undefined}>{size ?? "?"}</strong>
    </div>
  );
}
