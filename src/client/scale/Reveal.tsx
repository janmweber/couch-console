import { useId } from "react";
import { box, fit, revealLead, revealStep, type ScalePair, type ScaleReveal, type ScaleView } from "../../shared/scale.ts";
import { objectOf, type ScaleId } from "../../shared/scaleCatalog.ts";
import { Artwork, findBelow, Finder, Silhouette } from "./Stage.tsx";
import { calm, deviation, deviationText, gridPaths, isCentered, lengthText, nameOf, ratioText, seatColor, spot, useBeat } from "./util.ts";

// Zeichenfläche in Bildpunkten eines 1280 × 720 großen Fernsehers. Rechts bleibt eine Spalte für die Schildchen frei.
const view = { w: 1220, h: 452 };
const labels = { x: 850, w: 366, h: 46 };
const area = { x: 52, y: 14, w: 764, h: 388 };
const gap = 76;
const growMs = 380;
const cameraMs = 700;
const measureMs = 500;

const part = (time: number, from: number, duration: number) => Math.max(0, Math.min(1, (time - from) / duration));
const ease = (p: number) => 1 - (1 - p) ** 3;
const blend = (a: number, b: number, p: number) => a * (b / a) ** p;

type Box = { x: number; y: number; width: number; height: number };

// Maßlinie mit Endstrichen entlang der Bezugsachse, wächst aus der Mitte.
function Measure({ id, at, p }: { id: ScaleId; at: Box; p: number }) {
  if (!p) return null;
  const upright = objectOf(id).axis === "height";
  const [x, y] = upright ? [at.x - 18, at.y + at.height / 2] : [at.x + at.width / 2, at.y + at.height + 20];
  const half = ((upright ? at.height : at.width) / 2) * p;
  return (
    <path
      className="sg-measure"
      d={
        upright
          ? `M${x} ${y - half}V${y + half}M${x - 10} ${y - half}h20M${x - 10} ${y + half}h20`
          : `M${x - half} ${y}H${x + half}M${x - half} ${y - 10}v20M${x + half} ${y - 10}v20`
      }
    />
  );
}

export function Reveal({ game, pair, reveal }: { game: ScaleView; pair: ScalePair; reveal: ScaleReveal }) {
  const time = useBeat(game, cameraMs + measureMs);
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
  const measured = move(part(time, snapAt + cameraMs, measureMs));

  // Bei 0 % steht „Punktlandung!“ schon im Wert selbst.
  const stamped = (tip: ScaleReveal["tips"][number]) => tip.bullseye && deviation(tip.factor, ratio) > 0;

  const shown = tips.map((tip, i) => ({
    tip,
    p: part(time, revealLead + i * revealStep(tips.length), growMs),
    at: lay(tip.factor),
  }));

  // Schildchen auf Höhe ihrer Silhouette, bei Gedränge auseinandergeschoben.
  const tags = shown
    .filter(({ p }) => p > 0)
    .map(({ tip, at }) => ({ tip, from: Math.max(8, at.y), y: Math.max(labels.h / 2, at.y) }))
    .sort((m, n) => m.y - n.y || n.tip.factor - m.tip.factor);
  const step = Math.min(labels.h + 6, (view.h - labels.h) / Math.max(1, tags.length - 1));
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
            <g opacity={still ? 1 : part(time, snapAt, 200)} transform={lay(ratio * Math.max(0.02, grown)).transform}>
              <Artwork id={pair.target} />
            </g>
          )}
          {[...shown]
            .filter(({ p }) => p > 0)
            .sort((m, n) => n.tip.factor - m.tip.factor)
            .map(({ tip, p }) => (
              <g key={tip.seat} opacity={p} transform={lay(tip.factor * Math.max(0.02, move(p))).transform}>
                <Silhouette id={pair.target} color={seatColor(tip.seat)} filled={!snapped} />
              </g>
            ))}
        </g>
        {tags.map(({ tip, from, y }) => (
          <path
            key={tip.seat}
            className="sg-lead"
            d={`M${Math.min(labels.x - 20, middle)} ${from}L${labels.x - 14} ${y}H${labels.x}`}
          />
        ))}
        <Measure id={pair.ref} at={ref} p={measured} />
        <Measure id={pair.target} at={truth} p={measured} />
        {unit < tiny && <Finder id={pair.ref} x={ref.x + ref.width / 2} y={ref.y} width={labels.x} size={24} />}
        {snapped && unit * ratio < tiny && (
          <Finder id={pair.target} x={middle} y={truth.y} width={labels.x} size={24} />
        )}
        {tags.map(({ tip, y }) => (
          <g key={tip.seat} transform={`translate(${labels.x} ${y - labels.h / 2})`}>
            <rect className="sg-tag" width={labels.w} height={labels.h} rx={8} data-hit={(snapped && tip.bullseye) || undefined} />
            <circle className="sg-tag-dot" cx={22} cy={labels.h / 2} r={10} fill={seatColor(tip.seat)} />
            <text className="sg-tag-name" x={42} y={31}>
              {shorten(nameOf(game, tip.seat))}
            </text>
            {snapped && (
              <text className="sg-tag-value" x={labels.w - 12} y={stamped(tip) ? 21 : 31} textAnchor="end">
                {deviationText(tip.factor, ratio)}
              </text>
            )}
            {snapped && stamped(tip) && (
              <text className="sg-tag-stamp" x={labels.w - 12} y={40} textAnchor="end">
                Punktlandung!
              </text>
            )}
          </g>
        ))}
        {!tips.length && (
          <text className="sg-tag-name" x={labels.x} y={60}>
            Niemand hat getippt.
          </text>
        )}
      </svg>
      <div className="sg-facts" aria-live="polite">
        <Fact id={pair.ref} size={snapped ? lengthText(reveal.refMm, reveal.refApprox) : undefined} />
        <strong className="sg-ratio">{snapped ? ratioText(ratio) : "…"}</strong>
        <Fact id={pair.target} size={snapped ? lengthText(reveal.targetMm, reveal.targetApprox) : undefined} />
      </div>
    </div>
  );
}

const shorten = (name: string) => (name.length > 11 ? name.slice(0, 10) + "…" : name);

function Fact({ id, size }: { id: ScaleId; size?: string }) {
  return (
    <div className="sg-fact">
      <span>{objectOf(id).name}</span>
      <strong>{size ?? "?"}</strong>
    </div>
  );
}
