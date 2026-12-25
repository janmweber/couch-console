// Ebbe & Flut: Untergrund der 2D-Karte je Brett.
import type { ReactNode } from "react";
import type { BoardId, PartyView } from "../../shared/party.ts";
import { coinText, tideName } from "./parts.tsx";

type Part = (props: { game: PartyView }) => ReactNode;
type GroundLook = { box: string; label: (game: PartyView) => string; Ground: Part; Top?: Part };

function IslandGround({ game: { board } }: { game: PartyView }) {
  const flood = board.id === "island" && board.tide === "flood";
  return (
    <>
      <g fill="#f3d9a0" stroke="#fff6dd" strokeWidth="0.25">
        <path
          d="M-5.2-4.4C-4-7.6 3-8 8-7.9q4 .4 2.6 3.6"
          fill="none"
          stroke={flood ? "#8fdde0" : "#e8c98a"}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <ellipse cx="-7.6" cy="0" rx="6.3" ry="5.4" />
        <ellipse cx="7.6" cy="0" rx="6.3" ry="5.4" />
      </g>
      <ellipse cx="-7.6" cy="0" rx="3.9" ry="2.9" fill="#7ccb5a" />
      <ellipse cx="7.6" cy="0" rx="3.9" ry="2.9" fill="#7ccb5a" />
      <rect x="-1.8" y="-1.9" width="3.6" height="3.8" rx="0.3" fill="#a8713c" />
    </>
  );
}

// Felsstufe: helle Decke, darunter die dunkle Wand
function Terrace({ cx, cy, rx, ry, wall, top, side }: { cx: number; cy: number; rx: number; ry: number; wall: number; top: string; side: string }) {
  return (
    <>
      <path d={`M${cx - rx} ${cy}v${wall}a${rx} ${ry} 0 0 0 ${2 * rx} 0v${-wall}z`} fill={side} />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={top} />
    </>
  );
}

function VolcanoGround({ game }: { game: PartyView }) {
  const awake = game.board.id === "volcano" && game.board.rumbleLeft === 1;
  const lava = awake ? "#ffb52e" : "#ff8a2b";
  return (
    <>
      <ellipse cx="0" cy="0.1" rx="13.7" ry="7.7" fill="#f3d9a0" stroke="#fff6dd" strokeWidth="0.25" />
      <Terrace cx={0.8} cy={-1.5} rx={11.9} ry={6.5} wall={0.6} top="#a48d78" side="#6d5a50" />
      {/* Lavarinne am Fuß der Steilwand */}
      <Terrace cx={-0.5} cy={-3.2} rx={10} ry={4.9} wall={1.7} top="#8d7a70" side="#584a48" />
      <g fill="none" stroke={lava} strokeLinecap="round">
        <path d="M3 3.4Q.4 4.2-1.6 4.15T-5.4 3.6" strokeWidth="0.7" />
        <path d="M-1.25 2.2v1.8M1.2 2.6v1.3" strokeWidth="0.6" />
      </g>
      <ellipse cx="6.5" cy="-1.95" rx="2.5" ry="1.15" fill={lava} stroke="#5a3a34" strokeWidth="0.25" />
      <ellipse cx="-4.8" cy="-3.85" rx="1.9" ry="1.05" fill={lava} stroke="#5a3a34" strokeWidth="0.25" />
      <Terrace cx={0.3} cy={-3.15} rx={3.9} ry={2.1} wall={0.7} top="#79696a" side="#4c4144" />
      <ellipse cx="-2" cy="-3.6" rx="1.15" ry="0.8" fill={lava} stroke="#4a3a3c" strokeWidth="0.35" />
      <rect x="-0.3" y="-4.7" width="3.8" height="2.1" rx="0.25" fill="#c99b4a" />
      <rect x="-0.1" y="-4.85" width="3.4" height="2" rx="0.2" fill="#f2dcae" />
    </>
  );
}

// Warnschilder an den Risiko-Pfaden und der Preis neben dem Tempel
function VolcanoTop({ game }: { game: PartyView }) {
  return (
    <>
      {[
        [4.2, 2.8],
        [-3.7, -6],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path d="M0-.75L.8.6H-.8z" fill="#ffd23f" stroke="#c9301f" strokeWidth="0.2" strokeLinejoin="round" />
          <path d="M0-.3v.42M0 .36v.02" stroke="#3a1a10" strokeWidth="0.18" strokeLinecap="round" />
        </g>
      ))}
      <g transform="translate(5.35 -4.45)">
        <rect x="-1.75" y="-0.62" width="3.5" height="1.24" rx="0.62" fill="#3a2320" stroke="#ffd23f" strokeWidth="0.14" />
        <text y="0.27" textAnchor="middle" fontSize="0.74" fontWeight="900" fill="#ffd23f">
          {coinText(game.price)}
        </text>
      </g>
    </>
  );
}

export const grounds: Record<BoardId, GroundLook> = {
  island: {
    box: "-14.6 -8.4 29.2 15",
    label: ({ board }) => "Sonnen-Insel" + (board.id === "island" ? " bei " + tideName[board.tide] : ""),
    Ground: IslandGround,
  },
  volcano: {
    box: "-14.6 -9.3 29.2 17.6",
    label: ({ price }) => `Vulkan-Gipfel, die Perle kostet ${coinText(price)}`,
    Ground: VolcanoGround,
    Top: VolcanoTop,
  },
};
