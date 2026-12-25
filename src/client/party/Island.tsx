// Ebbe & Flut: die Insel als 2D-Karte. Am Handy zur Übersicht, am Fernseher als Ersatz ohne WebGL.
import { useEffect, useState } from "react";
import { board, fieldOf, hopMs, isBridge, isSand, nextOf, type PartyNode, type PartyView } from "../../shared/party.ts";
import { Face } from "../Character.tsx";
import { pearlAt, shift } from "./motion.ts";
import { fieldLooks, seatColor } from "./parts.tsx";

const fields = [...board.values()];

// Feld, auf dem eine Figur gerade zu sehen ist. Laufende Figuren rücken Feld für Feld vor.
function useSpots(game: PartyView) {
  const { walk, step, paused } = game;
  const [seen, setSeen] = useState({ step: -1, i: 0 });
  useEffect(() => {
    if (!walk || paused) return;
    const from = performance.now() - game.elapsed;
    const tick = () => setSeen({ step, i: Math.max(0, Math.floor((performance.now() - from) / hopMs)) });
    tick();
    const timer = setInterval(tick, 100);
    return () => clearInterval(timer);
  }, [step, paused]);
  const i = seen.step === step ? seen.i : 0;
  return (seat: { seat: number; at: PartyNode }) =>
    walk?.seat === seat.seat ? walk.path[Math.min(i, walk.path.length - 1)] : seat.at;
}

export function Island({ game }: { game: PartyView }) {
  const spot = useSpots(game);
  const flood = game.tide === "flood";
  const figures = game.seats.map((s) => ({ ...s, on: spot(s) }));
  const ways = game.asking === "path" ? nextOf(figures.find((f) => f.seat === game.active)!.on, game.tide) : [];
  const pearl = game.pearl && pearlAt(game.pearl);
  return (
    <svg className="mp-map" viewBox="-14.6 -8.4 29.2 15" role="img" aria-label={"Sonnen-Insel bei " + (flood ? "Flut" : "Ebbe")}>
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
      {fields.flatMap((f) =>
        f.next.map((to) => {
          const b = fieldOf(to);
          return (
            <line key={f.id + to} x1={f.x} y1={f.z} x2={b.x} y2={b.z} stroke="#fff" strokeWidth="0.22" opacity={flood && isSand(to) ? 0.2 : 0.75} />
          );
        }),
      )}
      {fields.map(({ id, x, z, kind }) => {
        const look = fieldLooks[kind];
        return (
          <g key={id} transform={`translate(${x} ${z})`} opacity={flood && isSand(id) ? 0.35 : 1}>
            <circle r="0.76" fill={look.color} stroke={ways.includes(id) ? "#ffd23f" : "#fff"} strokeWidth={ways.includes(id) ? 0.34 : 0.14} />
            {look.text ? (
              <text y="0.32" textAnchor="middle" fontSize={look.text.length > 1 ? 0.72 : 0.94} fontWeight="900" fill="#fff">
                {look.text}
              </text>
            ) : (
              <path transform="translate(-.56 -.56) scale(.0112)" d={look.path} fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </g>
        );
      })}
      {pearl && (
        <g transform={`translate(${pearl.x} ${pearl.z})`}>
          <circle r="0.95" fill="#ff9fb8" stroke="#b34468" strokeWidth="0.14" />
          <circle r="0.55" fill="#f2fffd" stroke="#4fbfb8" strokeWidth="0.12" />
        </g>
      )}
      {figures.map((f) => {
        const { x, z } = fieldOf(f.on);
        const here = figures.filter((o) => o.on === f.on);
        const d = shift(here.indexOf(f), here.length);
        const lift = isBridge(f.on) ? 0.1 : 0;
        return (
          <g key={f.seat} className="mp-token" style={{ transform: `translate(${x + d.x * 1.5}px, ${z + d.z * 1.5 - 0.3 - lift}px)` }}>
            <circle r="0.98" fill="#fffaf0" stroke={seatColor(f.seat)} strokeWidth={f.seat === game.active ? 0.34 : 0.2} />
            <g transform="translate(-.8 -.84) scale(.016)">
              <Face id={f.character} />
            </g>
          </g>
        );
      })}
    </svg>
  );
}
