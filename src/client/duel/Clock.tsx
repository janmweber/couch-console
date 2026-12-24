import { useEffect, useState } from "react";
import type { DuelState } from "../../shared/protocol.ts";

export const lit = [
  "abcdef",
  "bc",
  "abged",
  "abgcd",
  "fgbc",
  "afgcd",
  "afgecd",
  "abc",
  "abcdefg",
  "abcdfg",
];
export const bars = {
  a: "4,0 28,0 31,3 27,7 5,7 1,3",
  b: "32,4 32,29 29,32 25,28 25,9",
  c: "32,35 32,60 25,55 25,36 29,33",
  d: "4,64 28,64 31,61 27,57 5,57 1,61",
  e: "0,35 3,33 7,36 7,55 0,60",
  f: "0,4 7,9 7,28 3,32 0,29",
  g: "5,29 27,29 30,32 27,35 5,35 2,32",
};
export function Clock({ game }: { game: DuelState }) {
  const [running, setRunning] = useState(0);
  const { phase, elapsedMs } = game;
  useEffect(() => {
    if (phase !== "go") return;
    const start = performance.now() - (elapsedMs ?? 0);
    const tick = () =>
      setRunning(Math.min(5000, Math.floor(performance.now() - start)));
    tick();
    const id = setInterval(tick, 32);
    return () => clearInterval(id);
  }, [phase, elapsedMs]);
  const ms =
    phase === "go"
      ? running
      : (phase === "result" || phase === "finished") && !game.winner
        ? game.scores.every((p) => p.early)
          ? null
          : 5000
        : (elapsedMs ?? 0);
  const digits = ms === null ? "----" : String(ms).padStart(4, "0");
  return (
    <svg
      className="digits"
      viewBox="0 0 190 72"
      role="img"
      aria-label={ms === null ? "Fehlstart" : ms + " Millisekunden"}
    >
      {Array.from(digits, (digit, i) => (
        <g key={i} transform={`translate(${i * 38 + (i ? 14 : 4)} 4)`}>
          {Object.entries(bars).map(([bar, points]) => (
            <polygon
              key={bar}
              points={points}
              fill={
                lit[+digit]?.includes(bar) || (digit === "-" && bar === "g")
                  ? "currentColor"
                  : "#2e2635"
              }
            />
          ))}
        </g>
      ))}
      <circle cx="44" cy="64" r="4" fill="currentColor" />
      <text x="168" y="67" fontSize="28" fill="currentColor" fontWeight="900">
        s
      </text>
    </svg>
  );
}

export function Wheel() {
  const shades = [
    "#ff5865",
    "#ffa038",
    "#ffda44",
    "#83de78",
    "#2ecfdc",
    "#528aff",
    "#9267f2",
    "#fa73ba",
  ];
  return (
    <svg className="wheel" viewBox="-500 -225 1000 450" aria-hidden="true">
      <ellipse rx="496" ry="220" fill="#db91ab" cy="4" />
      <ellipse rx="493" ry="216" fill="#fff1cd" stroke="#fff" strokeWidth="6" />
      <g transform="scale(1 .419)">
        {Array.from({ length: 24 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 15 - 7.5})`}>
            <path
              d="M0 0 L-62 -466 Q0 -475 62 -466Z"
              fill={shades[i % 8]}
              stroke="#fff6de"
              strokeWidth="5"
            />
            <path
              d="M-52 -389Q0 -396 52 -389L41 -307Q0 -312 -41 -307Z"
              fill="#ffffff49"
            />
          </g>
        ))}
      </g>
      {Array.from({ length: 54 }, (_, i) => {
        const a = (i * Math.PI) / 27;
        return (
          <circle
            key={i}
            cx={480 * Math.cos(a)}
            cy={205 * Math.sin(a)}
            r="5.6"
            fill={i % 2 ? "#fff" : "#ffce61"}
            stroke="#f8b969"
            strokeWidth="1.5"
          />
        );
      })}
    </svg>
  );
}
