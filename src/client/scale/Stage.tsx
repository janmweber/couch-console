import { memo, useEffect, useId, useRef, type RefObject } from "react";
import { box, factor, fit, type ScalePair, type ScaleWindow } from "../../shared/scale.ts";
import { objectOf, type ScaleId } from "../../shared/scaleCatalog.ts";
import { frame, tones } from "./art/draw.ts";
import { useArt } from "./art/load.ts";
import { gridPaths, isCentered, spot } from "./util.ts";

// Ein Objekt in seinem eigenen Koordinatensystem. Alles ist auf den Umriss beschnitten, auch die Kontur (doppelte
// Stärke, halb verdeckt): Ein Strich nach außen würde kleine Objekte sichtbar vergrößern.
export const Artwork = memo(function Artwork({ id }: { id: ScaleId }) {
  const clip = useId();
  const art = useArt();
  if (!art) return null;
  const { silhouette, base, layers } = art[id];
  return (
    <>
      <clipPath id={clip}>
        <path d={silhouette} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d={silhouette} fill={tones[base]} />
        {layers.map(({ d, tone, line }, i) =>
          line ? (
            <path key={i} d={d} fill="none" stroke={tones[tone]} strokeWidth={line} strokeLinecap="round" />
          ) : (
            <path key={i} d={d} fill={tones[tone]} />
          ),
        )}
        <path d={silhouette} fill="none" stroke={tones.ink} strokeWidth={4} vectorEffect="non-scaling-stroke" />
      </g>
    </>
  );
});

// Tipp einer Person in ihrer Farbe. Sobald das Original steht, bleibt nur die Kontur: Mehrere getönte Flächen
// übereinander würden es verdecken.
export const Silhouette = memo(function Silhouette({
  id,
  color,
  filled,
  focus,
}: {
  id: ScaleId;
  color: string;
  filled: boolean;
  focus?: boolean;
}) {
  const clip = useId();
  const art = useArt();
  if (!art) return null;
  const { silhouette } = art[id];
  return (
    <>
      <clipPath id={clip}>
        <path d={silhouette} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <path d={silhouette} fill={color} fillOpacity={filled ? (focus ? 0.4 : 0.16) : 0} />
        <path d={silhouette} fill="none" stroke={tones.ink} strokeWidth={10} vectorEffect="non-scaling-stroke" />
        <path d={silhouette} fill="none" stroke={color} strokeWidth={7} vectorEffect="non-scaling-stroke" />
      </g>
    </>
  );
});

// Karte ohne Größenhinweis: Die längere Seite ist bei jedem Objekt gleich lang.
export function Portrait({ id }: { id: ScaleId }) {
  const { width, height } = frame(objectOf(id).aspectRatio);
  return (
    <svg className="sg-portrait" viewBox={`${(width - 1000) / 2} ${(height - 1000) / 2} 1000 1000`} aria-hidden="true">
      <Artwork id={id} />
    </svg>
  );
}

// Fundpfeil für Objekte, die kaum noch zu sehen sind. Das Objekt selbst wird nie vergrößert.
export const findBelow = 14; // Achslänge in Pixeln
const arrow = "M0 0L-8 -13H-3V-30H3V-13H8Z";

export function Finder({ id, x, y, width, size }: { id: ScaleId; x: number; y: number; width: number; size?: number }) {
  return (
    <g className="sg-finder" transform={`translate(${x} ${y - 4})`}>
      <path d={arrow} />
      <text y={-36} textAnchor={anchorAt(x, width)} style={size ? { fontSize: size } : undefined}>
        {objectOf(id).name}
      </text>
    </g>
  );
}

// Am Rand wächst der Name nach innen.
const anchorAt = (x: number, width: number) => (x < width / 4 ? "start" : x > (3 * width) / 4 ? "end" : "middle");

const margin = 14;
const gap = 20;

// Bühne am Handy. Der Regler ändert nur `position.current` und ruft `redraw` auf, React rendert dabei nicht.
export function PadStage({
  pair,
  range,
  position,
  redraw,
}: {
  pair: ScalePair;
  range: ScaleWindow;
  position: RefObject<number>;
  redraw: RefObject<() => void>;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const major = useRef<SVGPathElement>(null);
  const minor = useRef<SVGPathElement>(null);
  const ref = useRef<SVGGElement>(null);
  const target = useRef<SVGGElement>(null);
  const refFinder = useRef<SVGGElement>(null);
  const targetFinder = useRef<SVGGElement>(null);
  const { fMin, fMax } = range;
  useEffect(() => {
    const element = svg.current!;
    let size = { w: 0, h: 0 };
    let frame = 0;
    const a = box(objectOf(pair.ref));
    const b = box(objectOf(pair.target));
    const centered = isCentered(pair.ref, pair.target);
    const draw = () => {
      frame = 0;
      const stage = { w: size.w - 2 * margin, h: size.h - 2 * margin };
      if (stage.w <= gap || stage.h <= 0) return;
      const f = factor(position.current, { fMin, fMax });
      const unit = fit(stage, gap, a, b, f);
      const left = margin + (stage.w - gap - unit * (a.w + f * b.w)) / 2;
      const base = margin + (centered ? stage.h / 2 : stage.h);
      const small = spot(pair.ref, left, base, centered, unit);
      const big = spot(pair.target, left + unit * a.w + gap, base, centered, unit * f);
      ref.current!.setAttribute("transform", small.transform);
      target.current!.setAttribute("transform", big.transform);
      point(refFinder.current!, small, unit);
      point(targetFinder.current!, big, unit * f);
      const grid = gridPaths(size.w, size.h, unit, left, base);
      major.current!.setAttribute("d", grid.major);
      minor.current!.setAttribute("d", grid.minor);
      minor.current!.setAttribute("opacity", grid.fade.toFixed(2));
    };
    const point = (finder: SVGGElement, at: { x: number; y: number; width: number }, length: number) => {
      if (length >= findBelow) return finder.setAttribute("display", "none");
      const x = at.x + at.width / 2;
      finder.removeAttribute("display");
      finder.setAttribute("transform", `translate(${x} ${at.y - 4})`);
      finder.lastElementChild!.setAttribute("text-anchor", anchorAt(x, size.w));
    };
    redraw.current = () => {
      frame ||= requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(([entry]) => {
      size = { w: entry.contentRect.width, h: entry.contentRect.height };
      draw();
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      redraw.current = () => {};
    };
  }, [pair.ref, pair.target, fMin, fMax, position, redraw]);
  return (
    <svg
      ref={svg}
      className="sg-stage"
      role="img"
      aria-label={`${objectOf(pair.ref).name} neben ${objectOf(pair.target).name}`}
    >
      <path ref={major} className="sg-grid" />
      <path ref={minor} className="sg-grid" />
      <g ref={ref}>
        <Artwork id={pair.ref} />
      </g>
      <g ref={target}>
        <Artwork id={pair.target} />
      </g>
      {[
        [refFinder, pair.ref] as const,
        [targetFinder, pair.target] as const,
      ].map(([node, id]) => (
        <g key={id} ref={node} className="sg-finder" display="none">
          <path d={arrow} />
          <text y={-36}>{objectOf(id).name}</text>
        </g>
      ))}
    </svg>
  );
}
