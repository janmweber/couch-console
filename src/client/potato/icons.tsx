import { paints, symbols, type ColorId, type Dir, type SymbolId } from "../../shared/potato.ts";

const ink = "#2a1208";
const heart = "M50 88C10 58 8 40 14 28C22 12 42 12 50 30C58 12 78 12 86 28C92 40 90 58 50 88Z";
const star = "M50 8L61 38L93 39L67 58L77 89L50 70L23 89L33 58L7 39L39 38Z";

// Festes Symbol je Farbe, damit die Aufgabe auch ohne Farbunterscheidung lösbar ist.
const shapes: Record<ColorId, string> = {
  rot: "M50 12A38 38 0 1 1 49.9 12Z",
  blau: "M16 16H84V84H16Z",
  gelb: "M50 12L90 84H10Z",
  gruen: "M50 8L88 50L50 92L12 50Z",
  lila: star,
  orange: "M37 12H63V37H88V63H63V88H37V63H12V37H37Z",
  rosa: heart,
  braun: "M50 8L86 29V71L50 92L14 71V29Z",
};

export function PaintShape({ id }: { id: ColorId }) {
  return (
    <svg className="pt-shape" viewBox="0 0 100 100" role="img" aria-label={paints[id].name}>
      <path d={shapes[id]} fill="#fff" stroke={ink} strokeWidth="7" strokeLinejoin="round" />
    </svg>
  );
}

const signs: Record<SymbolId, { fill: string; d: string; line?: string }> = {
  blitz: { fill: "#ffc52e", d: "M58 6L20 56H45L36 94L80 40H55Z" },
  mond: { fill: "#8f9bea", d: "M62 9A42 42 0 1 0 91 64A35 35 0 1 1 62 9Z" },
  sonne: {
    fill: "#ff9a2e",
    d: "M50 27A23 23 0 1 1 49.9 27Z",
    line: "M50 6V14M50 86V94M6 50H14M86 50H94M19 19L25 25M75 75L81 81M81 19L75 25M25 75L19 81",
  },
  wolke: { fill: "#a9dcff", d: "M28 78a19 19 0 0 1 1-38A25 25 0 0 1 77 42A18 18 0 0 1 75 78Z" },
  herz: { fill: "#e5383b", d: heart },
  stern: { fill: "#b06bff", d: star },
  tropfen: { fill: "#3b82e6", d: "M50 7Q82 46 82 64A32 29 0 0 1 18 64Q18 46 50 7Z" },
  blatt: { fill: "#36a85c", d: "M24 78Q8 16 90 12Q92 88 24 78Z", line: "M10 92L66 36" },
};

export function Sign({ id }: { id: SymbolId }) {
  const { fill, d, line } = signs[id];
  return (
    <svg className="pt-sign" viewBox="0 0 100 100" role="img" aria-label={symbols[id]}>
      <g stroke={ink} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        <path d={d} fill={fill} />
        {line && <path d={line} fill="none" />}
      </g>
    </svg>
  );
}

export const dirNames: Record<Dir, string> = { up: "hoch", down: "runter", left: "links", right: "rechts" };
const turns: Record<Dir, number> = { up: 0, right: 90, down: 180, left: 270 };

export function Arrow({ dir }: { dir: Dir }) {
  return (
    <svg className="pt-arrow" viewBox="0 0 100 100" role="img" aria-label={dirNames[dir]}>
      <path
        d="M50 6L90 50H66V94H34V50H10Z"
        transform={`rotate(${turns[dir]} 50 50)`}
        fill="#ffd23f"
        stroke={ink}
        strokeWidth="5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
