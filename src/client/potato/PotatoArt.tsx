// Heiße Kartoffel: die Kartoffel als SVG, für Vorbereitung, Endkarte und Handy.
import { useId } from "react";
import type { Heat } from "../../shared/potato.ts";
import { faces, ink, outline, skins, spikes, sprout, type Mark } from "./face.ts";

const shape = ({ d, fill = "none", line, color = ink }: Mark, i: number) => (
  <path key={i} d={d} fill={fill} stroke={line ? color : "none"} strokeWidth={line} strokeLinecap="round" strokeLinejoin="round" />
);

export function PotatoArt({ heat }: { heat: Heat }) {
  const id = useId();
  return (
    <svg className="pt-art" viewBox="-14 -26 148 136" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx="0.36" cy="0.26" r="0.85">
          <stop offset="0" stopColor="#ffe9b8" stopOpacity="0.75" />
          <stop offset="0.45" stopColor="#ffe9b8" stopOpacity="0" />
          <stop offset="1" stopColor="#3a1204" stopOpacity="0.45" />
        </radialGradient>
      </defs>
      <g className="pt-art-body">
        {heat > 0 && (
          <g className="pt-steam" fill="none" stroke="#fff8ee" strokeWidth="5" strokeLinecap="round" opacity={0.35 + heat * 0.15}>
            <path d="M34 2Q26 -6 34 -13T33 -24" />
            <path d="M86 2Q94 -6 86 -13T87 -24" />
          </g>
        )}
        {sprout.map(shape)}
        <path d={outline} fill={skins[heat]} />
        <path d={outline} fill={`url(#${id})`} stroke={ink} strokeWidth="4" />
        <g fill={ink} opacity="0.28">
          <ellipse cx="24" cy="45" rx="3" ry="2" />
          <ellipse cx="101" cy="62" rx="3.5" ry="2.2" />
          <ellipse cx="40" cy="81" rx="3" ry="1.8" />
          <ellipse cx="90" cy="25" rx="2.6" ry="1.7" />
        </g>
        {faces[heat].map(shape)}
      </g>
    </svg>
  );
}

export function Burst() {
  return (
    <svg className="pt-burst" viewBox="-12 -26 144 144" aria-hidden="true">
      <path d={spikes} fill="#ff6a1f" stroke={ink} strokeWidth="3" strokeLinejoin="round" />
      <path d={spikes} fill="#ffc93c" transform="translate(60 46) rotate(13) scale(0.86) translate(-60 -46)" />
    </svg>
  );
}

export function Crown() {
  return (
    <svg className="pt-crown" viewBox="0 0 100 64" aria-hidden="true">
      <path d="M8 58L4 16L29 34L50 4L71 34L96 16L92 58Z" fill="#ffd23f" stroke={ink} strokeWidth="5" strokeLinejoin="round" />
      <path d="M12 48H88" stroke={ink} strokeWidth="4" />
    </svg>
  );
}

const flame = "M50 4C58 26 84 36 82 64C81 84 67 96 50 96C33 96 19 84 18 64C17 48 30 42 32 26C42 32 48 20 50 4Z";
export function Flame() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path className="pt-flame" d={flame} strokeWidth="7" strokeLinejoin="round" />
      <path className="pt-ember" d="M50 50C54 62 66 66 64 78C63 87 57 90 50 90C43 90 37 87 36 78C35 68 47 64 50 50Z" />
    </svg>
  );
}
