import type { Side } from "../../shared/flags.ts";

// Farbe, Form und Zeichen gehören fest zur Seite, damit sich die Flaggen auch ohne Farbe unterscheiden (Spec 3.2).
export const flagColors: Record<Side, string> = { left: "#e5383b", right: "#2f6fed" };
export const sideTexts: Record<Side, { side: string; color: string }> = {
  left: { side: "LINKS", color: "ROT" },
  right: { side: "RECHTS", color: "BLAU" },
};

export function FlagArt({ side }: { side: Side }) {
  const left = side === "left";
  return (
    <svg className="fl-art" viewBox="0 0 100 100" aria-hidden="true">
      <g strokeLinejoin="round" strokeLinecap="round">
        <path d={left ? "M86 8V94" : "M14 8V94"} stroke="#fffaf0" strokeWidth="7" />
        <path
          d={left ? "M83 10L6 37L83 64Z" : "M17 10H94V64H17Z"}
          fill={flagColors[side]}
          stroke="#fffaf0"
          strokeWidth="4"
        />
        <path d={left ? "M42 37L66 24V50Z" : "M70 37L42 21V53Z"} fill="#fffaf0" />
      </g>
    </svg>
  );
}
