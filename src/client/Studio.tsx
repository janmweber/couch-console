import { useContext } from "react";
import { miiPalettes } from "../shared/miiCatalog.ts";
import { AvatarLooks, Face, shirts } from "./Character.tsx";
import { fabricColor, Shirt } from "./mii/svgParts.tsx";
import { colors } from "./duel/Booths.tsx";
import type { Player, QuizState } from "../shared/protocol.ts";

function Moderator() {
  return (
    <g
      transform="translate(600 26)"
      stroke="#17112f"
      strokeWidth="4"
      strokeLinejoin="round"
    >
      <ellipse cy="235" rx="109" ry="15" fill="#100b2e" opacity=".7" />
      <g className="owl">
        <path d="M-65 178Q-68 89 0 89T65 178" fill="#493886" />
        <path d="M-34 96L0 159L34 96" fill="#fff3cd" />
        <path
          d="M-60 61L-66 6L-32 19Q0 6 32 19L66 6L60 61Q65 110 0 111T-60 61Z"
          fill="#a16b58"
        />
        <path
          d="M-53 48Q-40 23 0 46Q40 23 53 48Q62 102 0 102T-53 48"
          fill="#fff2d5"
          stroke="none"
        />
        {[-27, 27].map((x) => (
          <g key={x}>
            <circle cx={x} cy="60" r="24" fill="#fff8e4" />
            <circle
              cx={x}
              cy="60"
              r="21"
              fill="none"
              stroke="#f4b751"
              strokeWidth="3"
            />
            <ellipse cx={x} cy="60" rx="8" ry="11" fill="#24183d" />
            <circle cx={x + 3} cy="56" r="3" stroke="none" fill="white" />
          </g>
        ))}
        <path d="M-11 73L0 66L11 73L0 86Z" fill="#ffb632" />
        <path d="M-21 103L21 123V103L-21 123Z" fill="#ff6086" />
        <g transform="rotate(-10 -45 133)">
          <rect x="-76" y="115" width="57" height="38" rx="5" fill="#ffc652" />
          <path
            d="M-53 128a6 6 0 1 1 9 6l-3 3m0 7v.1"
            fill="none"
            strokeLinecap="round"
          />
        </g>
        <ellipse cx="-74" cy="146" rx="15" ry="11" fill="#a16b58" />
        <ellipse cx="57" cy="146" rx="20" ry="11" fill="#a16b58" />
      </g>
      <path d="M-85 157H85L64 232H-64Z" fill="url(#desk)" />
      <rect x="-95" y="151" width="190" height="15" rx="7" fill="#ffc650" />
      <path
        d="M0 173L8 189L26 192L13 205L16 222L0 214L-16 222L-13 205L-26 192L-8 189Z"
        fill="#ffdc72"
      />
    </g>
  );
}

function Seat({ player, flip }: { player: Player; flip: boolean }) {
  const { character: id, seat } = player;
  const mii = useContext(AvatarLooks)[seat];
  const shirt = mii ? fabricColor(mii.outfit.outfitPrimary) : shirts[id];
  return (
    <g transform={flip ? "scale(-1 1)" : ""} stroke="#16132e" strokeWidth="3">
      <ellipse cy="140" rx="53" ry="7" fill="#10082d" opacity=".7" />
      <path d="M-8 104H8V133L32 137V142H-32V137L-8 133Z" fill="#9cacec" />
      <path
        d="M-54 42Q-56 26-38 26H15Q29 26 29 44L27 83H42V113H-39Q-54 113-54 98Z"
        fill="#4a3081"
      />
      <rect x="-48" y="32" width="64" height="62" rx="14" fill="#8751cb" />
      {mii ? (
        <g transform="translate(2 54) scale(1.32 .74) translate(-50 -80)">
          <Shirt mii={mii} />
        </g>
      ) : (
        <>
          <path d="M-28 92Q-26 49 4 49T32 92" fill={shirt} />
          <path d="M-17 68L8 84L27 69" stroke="white" fill="none" opacity=".7" />
        </>
      )}
      <g className="head">
        <g transform="translate(-47 -24)">
          <Face id={id} seat={seat} side />
        </g>
      </g>
      <rect x="-40" y="90" width="78" height="18" rx="8" fill="#7651b5" />
      {[0, 23].map((x) => (
        <g key={x} transform={"translate(" + x + " 0)"}>
          <path d="M-5 86Q15 79 21 94L22 114H5L0 104H-6Z" fill={mii ? fabricColor(mii.outfit.pantsColor) : "#312752"} />
          <rect x="4" y="108" width="27" height="14" rx="7" fill={mii ? fabricColor(mii.outfit.shoeColor) : "#faf6ec"} />
        </g>
      ))}
      <path
        d="M-24 72Q-20 89 6 85"
        fill="none"
        stroke={shirt}
        strokeWidth="13"
        strokeLinecap="round"
      />
      <circle cx="7" cy="85" r="7" fill={mii ? miiPalettes.skin.find((c) => c.id === mii.skin)?.hex : "#fff1d2"} />
      <rect x="-51" y="85" width="47" height="17" rx="7" fill="#b188fa" />
    </g>
  );
}

export function Studio({
  game,
  players,
}: {
  game: QuizState;
  players: Player[];
}) {
  const done = game.phase === "finished";
  const high = Math.max(...game.scores.map((s) => s.points));
  return (
    <svg
      className="quiz-stage"
      viewBox="0 0 1200 322"
      role="img"
      aria-label="Quizstudio mit Moderator und Kandidaten"
    >
      <defs>
        <radialGradient id="hall">
          <stop stopColor="#714deb" />
          <stop offset="1" stopColor="#140e3d" />
        </radialGradient>
        <linearGradient id="desk">
          <stop stopColor="#36217e" />
          <stop offset=".5" stopColor="#754fe6" />
          <stop offset="1" stopColor="#382977" />
        </linearGradient>
        <linearGradient id="beam" x2="0" y2="1">
          <stop stopColor="#aceaff" stopOpacity=".55" />
          <stop offset="1" stopColor="#b09bff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="1200" height="322" fill="url(#hall)" />
      {Array.from({ length: 61 }, (_, i) => (
        <path
          key={i}
          d={"M" + i * 20 + " 0v210"}
          stroke="#ac8bff"
          opacity=".12"
          strokeWidth="6"
        />
      ))}
      {[0, 1].map((i) => (
        <g key={i} transform={i ? "translate(1200 0) scale(-1 1)" : ""}>
          <path
            d="M0 15Q260 127 600 63M0 34Q260 146 600 82"
            fill="none"
            stroke="#9382ff"
            strokeWidth="3"
          />
          <path
            d="M0 23Q260 135 600 71"
            fill="none"
            stroke="#ffdf8a"
            strokeWidth="5"
            strokeDasharray="5 13"
          />
          {[100, 330, 500].map((x, j) => (
            <g key={x} transform={"translate(" + x + " 0)"}>
              <path
                d={
                  "M-15 0H15L" +
                  (300 - j * 65) +
                  " 265H" +
                  (-100 - j * 65) +
                  "Z"
                }
                fill="url(#beam)"
              />
              <ellipse rx="20" ry="7" fill="#e1fcff" />
            </g>
          ))}
        </g>
      ))}
      <ellipse
        cx="600"
        cy="311"
        rx="820"
        ry="139"
        fill="#201348"
        stroke="#9676ff"
        strokeWidth="5"
      />
      <ellipse
        cx="600"
        cy="280"
        rx="573"
        ry="94"
        fill="url(#desk)"
        stroke="#67e6ff"
        strokeWidth="3"
      />
      <ellipse
        cx="600"
        cy="254"
        rx="260"
        ry="49"
        fill="#30236e"
        stroke="#ecacf7"
        strokeWidth="3"
      />
      <Moderator />
      {game.scores.map((s, i) => {
        const player = players[s.seat - 1];
        const right = i % 2 === 1;
        const index = Math.floor(i / 2);
        const size = Math.ceil(game.scores.length / 2);
        const scale = [1, 1.3, 1.18, 1.08, 1][size];
        const dist =
          size === 1
            ? 290
            : size === 2
              ? 205 + index * 220
              : size === 3
                ? 165 + index * 160
                : 148 + index * (380 / 3);
        const x = 600 + (right ? dist : -dist);
        const y = 114 - index * 13 - (scale - 1) * 200;
        const win = done ? s.points === high : s.right;
        const status = !player.online
          ? "Offline"
          : done
            ? win
              ? "★"
              : ""
            : game.phase === "reveal"
              ? s.right
                ? "+1"
                : "–"
              : s.answered
                ? "✓"
                : "…";
        return (
          <g
            key={s.seat}
            transform={"translate(" + x + " " + y + ") scale(" + scale + ")"}
            className={win ? "happy" : ""}
            opacity={player.online ? 1 : 0.65}
          >
            <title>
              {s.name} · {s.points} Punkte · {status}
            </title>
            <Seat player={player} flip={right} />
            <rect
              x="-60"
              y="146"
              width="120"
              height="53"
              rx="13"
              fill="#120b30"
              stroke={win ? "#ffd23f" : colors[(s.seat - 1) % colors.length]}
              strokeWidth="3"
            />
            <g textAnchor="middle" fill="white" fontWeight="800" fontSize="17">
              <text y="167">
                {s.name.length > 9
                  ? Array.from(s.name).slice(0, 8).join("") + "…"
                  : s.name}
              </text>
              <text y="188" fill={win ? "#ffd23f" : "#cbbff2"}>
                {s.points} {status}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
