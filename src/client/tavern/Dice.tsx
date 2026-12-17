import { startLives } from "../../shared/tavern/dice.ts";

// Augenpositionen auf einem 100er-Raster.
const pips: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};
const words = ["", "Eins", "Zwei", "Drei", "Vier", "Fünf", "Sechs"];

// Würfel als flaches SVG. `hit` hebt passende Würfel beim Zählen hervor, `joker` markiert Einsen als Joker.
export function Die({
  value,
  hit,
  joker,
  dim,
}: {
  value: number;
  hit?: boolean;
  joker?: boolean;
  dim?: boolean;
}) {
  return (
    <svg
      className={"die" + (hit ? " hit" : "") + (dim ? " dim" : "") + (joker ? " joker" : "")}
      viewBox="0 0 100 100"
      role="img"
      aria-label={words[value] + (hit ? ", zählt" : "")}
    >
      <rect x="4" y="4" width="92" height="92" rx="20" fill="#f3ead8" stroke={hit ? "#ffcf5a" : "#7a6a55"} strokeWidth={hit ? 8 : 4} />
      {(pips[value] ?? []).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={value === 1 ? 13 : 9.5} fill={value === 1 ? "#b8322a" : "#231c16"} />
      ))}
    </svg>
  );
}

// Lederbecher, umgestülpt. Für verdeckte eigene Würfel und Würfelanzahlen.
export function Cup({ lifted = false }: { lifted?: boolean }) {
  return (
    <svg className={"cup" + (lifted ? " lifted" : "")} viewBox="0 0 100 100" aria-hidden="true">
      <path d="M22 92 L30 14 Q50 6 70 14 L78 92 Z" fill="#6b3d22" stroke="#2e1a0e" strokeWidth="4" />
      <path d="M26 74 L74 74" stroke="#a8743f" strokeWidth="5" />
      <path d="M28 30 L72 30" stroke="#a8743f" strokeWidth="4" />
      <ellipse cx="50" cy="92" rx="30" ry="6" fill="#3a200f" />
    </svg>
  );
}

// Giftflaschen: volle Flaschen = verbleibende Leben. Leere sind gestrichelt.
export function Bottles({ lives, label = true }: { lives: number; label?: boolean }) {
  return (
    <span className="bottles" role={label ? "img" : undefined} aria-label={label ? lives + " von " + startLives + " Flaschen übrig" : undefined}>
      {Array.from({ length: startLives }, (_, i) => (
        <svg key={i} viewBox="0 0 40 70" className={"bottle" + (i < lives ? "" : " empty")} aria-hidden="true">
          <rect x="15" y="3" width="10" height="8" rx="2" fill="#5b3b22" />
          <path d="M16 11 L16 22 Q5 28 5 40 L5 62 Q5 67 10 67 L30 67 Q35 67 35 62 L35 40 Q35 28 24 22 L24 11 Z" fill="none" stroke="#9fd9a0" strokeWidth="3" />
          {i < lives && <path d="M8 40 Q20 35 32 40 L32 62 Q32 64 30 64 L10 64 Q8 64 8 62 Z" fill="#5be36a" opacity="0.85" />}
          <rect x="11" y="44" width="18" height="11" rx="2" fill="#efe2c0" opacity={i < lives ? 0.9 : 0.3} />
          <path d="M16 48 l8 4 M24 48 l-8 4" stroke="#3b2b1b" strokeWidth="1.6" />
        </svg>
      ))}
    </span>
  );
}
