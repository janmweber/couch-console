import type { CSSProperties } from "react";
import { symbols, toneColors, tones, type Badge } from "../../shared/bomb.ts";

const ink = "#221c34";
// Gut lesbare Schrift- und Symbolfarbe auf jeder Plakettenfarbe.
export const onTone = ["#fff", "#fff", ink, ink, "#fff"];
export const toneStyle = (tone: number) =>
  ({ "--tone": toneColors[tone], "--on-tone": onTone[tone] }) as CSSProperties;

const star = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 4.6 : 11;
  const a = ((i * 36 - 90) * Math.PI) / 180;
  return (r * Math.cos(a)).toFixed(2) + "," + (r * Math.sin(a) + 1).toFixed(2);
}).join(" ");
const shapes = [
  <polygon points={star} />,
  <path d="M0 10C-14 0-9-11 0-4 9-11 14 0 0 10Z" />,
  <path d="M4-9.2A10 10 0 1 0 4 9.2 11 11 0 0 1 4-9.2Z" />,
  <polygon points="2,-11 -7,2 -1,2 -3,11 7,-2 1,-2" />,
  <circle r="9.5" />,
  <polygon points="0,-10 10.5,8.5 -10.5,8.5" />,
  <rect x="-8.5" y="-8.5" width="17" height="17" rx="1.5" />,
  <polygon points="-3.5,-10 3.5,-10 3.5,-3.5 10,-3.5 10,3.5 3.5,3.5 3.5,10 -3.5,10 -3.5,3.5 -10,3.5 -10,-3.5 -3.5,-3.5" />,
];

export function Glyph({ id }: { id: number }) {
  return (
    <svg
      className="glyph"
      viewBox="-12 -12 24 24"
      role="img"
      aria-label={symbols[id]}
    >
      <g fill="currentColor" stroke="none">
        {shapes[id]}
      </g>
    </svg>
  );
}

// Kleine Plakette für die Zeile eines Bots am Fernseher.
export function BadgeChip({ badge }: { badge: Badge }) {
  return (
    <span className="badge-chip" style={toneStyle(badge.tone)}>
      <Glyph id={badge.symbol} />
      <span className="badge-chip-text">
        {badge.number} · {tones[badge.tone]}
      </span>
    </span>
  );
}

export function BadgeCard({
  badge,
  title = "Deine Plakette",
}: {
  badge: Badge;
  title?: string;
}) {
  return (
    <div className="badge-card" style={toneStyle(badge.tone)}>
      <div className="badge-tile">
        <Glyph id={badge.symbol} />
      </div>
      <div className="badge-text">
        <small>{title}</small>
        <strong>
          {tones[badge.tone]} · {symbols[badge.symbol]}
        </strong>
      </div>
      <b className="badge-number">{badge.number}</b>
    </div>
  );
}
