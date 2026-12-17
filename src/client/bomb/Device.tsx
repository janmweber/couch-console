import { bars, lit } from "../duel/Clock.tsx";
import { secondsFor, type BombView } from "../../shared/bomb.ts";

const ink = "#221c34";
// Zündschnur als quadratische Bézierkurve: der Funke wandert zur Bombe.
const fuse = [
  [282, 76],
  [322, 4],
  [392, 34],
] as const;
function at(t: number) {
  const u = 1 - t;
  return [0, 1].map(
    (k) => u * u * fuse[0][k] + 2 * u * t * fuse[1][k] + t * t * fuse[2][k],
  );
}

export function Digits({ text, label }: { text: string; label: string }) {
  return (
    <svg
      className="digits"
      viewBox={"0 0 " + (text.length * 38 + 4) + " 72"}
      role="img"
      aria-label={label}
    >
      {Array.from(text, (digit, i) => (
        <g key={i} transform={`translate(${i * 38 + 4} 4)`}>
          {Object.entries(bars).map(([bar, points]) => (
            <polygon
              key={bar}
              points={points}
              fill={lit[+digit]?.includes(bar) ? "currentColor" : "#3a2d55"}
            />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function Device({ game }: { game: BombView }) {
  const total = secondsFor(game.hard, game.stage);
  const share = Math.max(0, Math.min(1, game.seconds / total));
  const done = game.phase === "finished";
  const safe = game.outcome === "defused" || game.phase === "cleared";
  const exploded = game.outcome === "exploded";
  const mood = safe ? "happy" : share > 0.5 ? "calm" : share > 0.2 ? "worried" : "panic";
  const burning = !done && game.phase !== "cleared";
  const spark = at(share);
  const points = Array.from({ length: 24 }, (_, i) =>
    at((share * i) / 23).join(","),
  ).join(" ");
  if (exploded)
    return (
      <svg className="bomb-art" viewBox="0 0 400 380" aria-hidden="true">
        <polygon
          className="burst"
          points={Array.from({ length: 24 }, (_, i) => {
            const r = i % 2 ? 92 : 178;
            const a = (i * Math.PI) / 12;
            return 200 + r * Math.cos(a) + "," + (200 + r * Math.sin(a) * 0.9);
          }).join(" ")}
          fill="#ffd43b"
          stroke={ink}
          strokeWidth="7"
          strokeLinejoin="round"
        />
        <circle cx="200" cy="200" r="70" fill="#ff7b54" stroke={ink} strokeWidth="6" />
        <text x="200" y="218" textAnchor="middle" fontSize="50" fontWeight="950" fill={ink}>
          ✦✦✦
        </text>
      </svg>
    );
  return (
    <svg
      className={"bomb-art " + mood}
      viewBox="0 0 400 380"
      role="img"
      aria-label={safe ? "Entschärfte Bombe" : "Tickende Bombe"}
    >
      <ellipse cx="190" cy="356" rx="122" ry="14" fill="#0000002e" />
      <g stroke={ink} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        {burning && share > 0 && <polyline points={points} fill="none" stroke="#c9a37a" strokeWidth="9" />}
        <rect
          x="236"
          y="64"
          width="62"
          height="46"
          rx="10"
          fill="#9aa4c7"
          transform="rotate(35 267 87)"
        />
        <circle cx="190" cy="218" r="134" fill="#3b2f6b" />
        <ellipse
          cx="128"
          cy="158"
          rx="40"
          ry="22"
          fill="#ffffff33"
          stroke="none"
          transform="rotate(-38 128 158)"
        />
        {[150, 230].map((x) =>
          mood === "happy" ? (
            <path key={x} d={`M${x - 20} 214Q${x} 192 ${x + 20} 214`} fill="none" stroke="#fff6dc" />
          ) : (
            <g key={x}>
              <ellipse cx={x} cy="208" rx="21" ry={mood === "panic" ? 27 : 24} fill="#fff6dc" />
              <circle cx={x + (mood === "worried" ? -5 : 3)} cy={mood === "panic" ? 204 : 212} r="9" fill={ink} stroke="none" />
            </g>
          ),
        )}
        <circle cx="122" cy="252" r="13" fill="#ff8fa8" stroke="none" opacity=".75" />
        <circle cx="258" cy="252" r="13" fill="#ff8fa8" stroke="none" opacity=".75" />
        {mood === "happy" || mood === "calm" ? (
          <path d="M160 258Q190 290 220 258" fill={mood === "happy" ? "#ff6b7d" : "none"} stroke="#fff6dc" />
        ) : mood === "worried" ? (
          <path d="M160 268Q175 258 190 268T220 268" fill="none" stroke="#fff6dc" />
        ) : (
          <ellipse cx="190" cy="270" rx="16" ry="20" fill={ink} stroke="#fff6dc" />
        )}
        {mood === "panic" && (
          <path d="M300 150q12 18 0 26q-12-8 0-26Z" fill="#8fd8ff" strokeWidth="4" />
        )}
      </g>
      {burning && share > 0 && (
        <g className="spark" transform={`translate(${spark[0]} ${spark[1]})`}>
          <circle r="20" fill="#ffd43b55" />
          <polygon
            points="0,-18 5,-5 18,0 5,5 0,18 -5,5 -18,0 -5,-5"
            fill="#ffd43b"
            stroke="#ff7b2c"
            strokeWidth="3"
          />
        </g>
      )}
    </svg>
  );
}
