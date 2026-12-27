// Ebbe & Flut: Untergrund der 2D-Karte je Brett.
import type { ReactNode } from "react";
import type { BoardId, PartyView } from "../../shared/party.ts";
import { topStake, towerSpots, type TowerId } from "../../shared/partyBoards/harbor.ts";
import { coinText, seatColor, tideName, towerStand, TreasureArt } from "./parts.tsx";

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
      {/* Erstarrte Lava statt Strand */}
      <ellipse cx="0" cy="0.1" rx="13.7" ry="7.7" fill="#3a2a2a" stroke="#a8441f" strokeWidth="0.25" />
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

// Umrisse wie im 3D-Hafen (scene/harbor/layout.ts), nur hinter den Häusern etwas gekürzt. Handys laden die 3D-Dateien nicht.
const quay = "M9.6 7.3L8.4 8.5H4.57V7.72H2.67V8.5H-11.9L-13.1 7.3V-6.4L-8.3-11.2H12.4V-7.9H9.6z";
const basin = "M6.2-.65H4.4V2.8L3.75 3.45V5.3H-5.2L-6.2 4.3V3.75H-4.2V-1.45H-6.2V-4.3L-5.2-5.3H4.2V-2.75H6.2z";
const houses = [
  [-9.2, -8.6, "#e7b690"], [-10.5, -6.4, "#e8cf9e"], [-10.5, -4.25, "#cd7850"], [-10.5, -2.1, "#d98a76"], [-10.5, 0.05, "#f0e1c2"], [-10.5, 2.2, "#deab5c"],
  [-3, -9.6, "#d98a76"], [-0.9, -9.6, "#f0e1c2"], [1.2, -9.6, "#deab5c"], [3.3, -9.6, "#cd7850"], [8.6, -9.6, "#e8cf9e"], [10.8, -9.6, "#d98a76"],
] as const;
const stands = [[5.3, 0.42, "#e0a53a"], [-5.1, -0.5, "#3d7690"], [5.3, -3.6, "#6d4299"], [-5.3, 2.68, "#6d4299"]] as const;
function HarborGround() {
  return (
    <>
      <path d={quay} transform="translate(0 .55)" fill="#6f6351" />
      <path d={quay} fill="#c9bda8" stroke="#efe6d6" strokeWidth="0.26" strokeLinejoin="round" />
      {/* Treppe und Bootssteg am Start */}
      <rect x="2.67" y="7.72" width="1.9" height="1.6" fill="#a4977f" />
      <path d="M2.67 8.1h1.9M2.67 8.5h1.9M2.67 8.9h1.9" stroke="#6f6351" strokeWidth="0.09" />
      <rect x="-4.2" y="8.3" width="1.2" height="1.4" fill="#96693e" />
      {houses.map(([x, z, wall]) => (
        <g key={x + " " + z} transform={`translate(${x} ${z})`}>
          <rect x="-0.92" y="-0.35" width="1.84" height="1.2" fill={wall} />
          <path d="M-.55-.05h.36v.42h-.36zM.19-.05h.36v.42H.19z" fill="#41719a" />
          <path d="M-1.06-.3L-.72-1.1H.72L1.06-.3z" fill="#c4562f" />
        </g>
      ))}
      <path d={basin} fill="#1f6a92" stroke="#85785f" strokeWidth="0.34" strokeLinejoin="round" />
      {[-1.65, 1.65].map((x) => (
        <g key={x}>
          <path d={`M${x}-5.62V5.62`} stroke="#6b4a2b" strokeWidth="2.08" />
          <path d={`M${x}-5.62V5.62`} stroke="#a87a4c" strokeWidth="1.88" strokeDasharray=".62 .08" />
        </g>
      ))}
      {stands.map(([x, z, tone]) => (
        <g key={x + " " + z} transform={`translate(${x} ${z})`}>
          <rect x="-0.75" y="-0.5" width="1.5" height="1" rx="0.12" fill="#fff6e6" />
          <path d="M-.56-.5v1M0-.5v1M.56-.5v1" stroke={tone} strokeWidth="0.3" />
        </g>
      ))}
    </>
  );
}
// Türme mit Buchstabe in Besitzerfarbe, darüber Einsatz und Stufe. Bei C und D rückt das Schild nach links, rechts liegen Felder.
const aside: Partial<Record<TowerId, number>> = { C: -0.4, D: -0.65 };
function HarborTop({ game: { board } }: { game: PartyView }) {
  if (board.id !== "harbor") return null;
  return board.towers.map((tower) => {
    const { x, z } = towerSpots[tower.id];
    const color = tower.owner === undefined ? "#fff6e0" : seatColor(tower.owner);
    return (
      <g key={tower.id} transform={`translate(${x} ${z})`}>
        <circle r="1.1" fill={tower.level ? color : "#fff6e0"} stroke={tower.level ? "#08304d" : "#8a6f48"} strokeWidth="0.18" />
        <text y="0.5" textAnchor="middle" fontSize="1.4" fontWeight="900" fill="#08304d">
          {tower.id}
        </text>
        <g transform={`translate(${aside[tower.id] ?? 0} -1.75)`}>
          <rect x="-1.9" y="-0.68" width="3.8" height="1.36" rx="0.68" fill="#08304d" stroke={color} strokeWidth="0.16" />
          {tower.owner === undefined ? (
            <text y="0.4" textAnchor="middle" fontSize="1.1" fontWeight="800" fill="#fff">
              frei
            </text>
          ) : (
            <>
              <text x="0.5" y="0.4" textAnchor="end" fontSize="1.1" fontWeight="800" fill="#fff">
                {topStake(tower)}·{tower.level}
              </text>
              <g transform="translate(.6 -.52) scale(.044)">
                <TreasureArt board="harbor" />
              </g>
            </>
          )}
        </g>
      </g>
    );
  });
}

export const grounds: Record<BoardId, GroundLook> = {
  island: {
    box: "-14.6 -8.4 29.2 15",
    label: ({ board }) => "Sonnen-Insel" + (board.id === "island" ? " bei " + tideName[board.tide] : ""),
    Ground: IslandGround,
  },
  volcano: {
    box: "-14.6 -9.3 29.2 17.6",
    label: ({ price }) => `Vulkan-Gipfel, der Feuerkristall kostet ${coinText(price)}`,
    Ground: VolcanoGround,
    Top: VolcanoTop,
  },
  harbor: {
    box: "-13.6 -11.9 26.6 21.3",
    label: ({ board, seats }) =>
      "Schatz-Hafen" +
      (board.id === "harbor"
        ? board.towers.map((t) => `, Turm ${t.id} ${seats.find((s) => s.seat === t.owner)?.name ?? ""} ${towerStand(t)}`).join("")
        : ""),
    Ground: HarborGround,
    Top: HarborTop,
  },
};
