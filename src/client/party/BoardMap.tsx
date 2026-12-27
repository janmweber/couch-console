// Ebbe & Flut: das Brett als 2D-Karte. Am Handy zur Übersicht, am Fernseher als Ersatz ohne WebGL. Felder, Wege und
// Figuren sind für alle Bretter gleich, nur der Untergrund kommt aus grounds.tsx.
import { useEffect, useState } from "react";
import { boards, cursedMax, fieldOf, hopMs, nextOf, zoneOf, type PartyNode, type PartyView } from "../../shared/party.ts";
import { Face } from "../Character.tsx";
import { fxOf } from "./fx.ts";
import { grounds } from "./grounds.tsx";
import { centerOf, flatOf, flatten, groundOf, pearlAt, shift } from "./motion.ts";
import { fieldLooks, seatColor, shellEdge, TreasureArt } from "./parts.tsx";

// Fassung der Felder und Farbe der Wege, je Brett
const trims = {
  island: { rim: "#fff", way: "#fff" },
  volcano: { rim: "#e3a94a", way: "#f2c66a" },
  harbor: { rim: "#e6cf9a", way: "#efe2c4" },
} as const;

// Umriss eines Felds, je Brett wie die Platten der 3D-Szene: Muschel am Strand, Basaltsäule am Vulkan, Fassdeckel im Hafen
const outline = (points: number, radius: (angle: number) => number) =>
  "M" +
  Array.from({ length: points }, (_, i) => {
    const a = (i / points) * 2 * Math.PI,
      r = radius(a);
    return `${(Math.cos(a) * r).toFixed(3)} ${(Math.sin(a) * r).toFixed(3)}`;
  }).join("L") +
  "Z";
const shapes = {
  island: outline(72, (a) => 0.78 * shellEdge(a)),
  volcano: outline(6, () => 0.84),
  harbor: outline(36, () => 0.76),
} as const;
const rivets = Array.from({ length: 8 }, (_, i) => ((i + 0.5) / 8) * 2 * Math.PI);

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
  return {
    spot: (seat: { seat: number; at: PartyNode }) => (walk?.seat === seat.seat ? walk.path[Math.min(i, walk.path.length - 1)] : seat.at),
    left: walk ? (game.left ?? 0) + Math.max(0, walk.path.length - 1 - i) : 0, // Schritte, die noch fehlen
  };
}

// tv: groß am Fernseher, dann mit Name und Restschritten an der Figur, die am Zug ist
export function BoardMap({ game, tv = false }: { game: PartyView; tv?: boolean }) {
  const { board } = game;
  const { spot, left } = useSpots(game);
  const { box, label, Ground, Top } = grounds[board.id];
  const trim = trims[board.id];
  // Was weiter vorn liegt, wird später gezeichnet.
  const fields = [...boards[board.id].fields.values()].map((f) => ({ ...f, at: flatOf(board.id, f.id) })).sort((a, b) => a.z - b.z);
  const open = (from: PartyNode, to: PartyNode) => nextOf(board, from).includes(to);
  const reachable = (id: PartyNode) => fieldOf(board.id, id).zone !== "sand" || board.id !== "island" || board.tide === "ebb";
  const figures = game.seats.map((s) => ({ ...s, on: spot(s) }));
  const ways = game.asking === "path" ? nextOf(board, figures.find((f) => f.seat === game.active)!.on) : [];
  const pearlSpot = (node: PartyNode) => ({ ...pearlAt(board.id, node), y: groundOf(board.id, node) });
  const pearl = game.pearl && flatten(pearlSpot(game.pearl));
  // Dieselben Ringe wie in der 3D-Szene, nur ohne Teilchen
  const { pulses } = fxOf(game, 0, { seat: (seat) => centerOf(board.id, figures.find((f) => f.seat === seat)!.on), pearl: pearlSpot }, true);
  return (
    <svg className="mp-map" data-board={board.id} viewBox={box} role="img" aria-label={label(game)}>
      <Ground game={game} />
      {fields.flatMap((f) =>
        f.next.map((to) => {
          const b = flatOf(board.id, to);
          const risk = f.zone === "risk" || zoneOf(board.id, to) === "risk";
          return (
            <line
              key={f.id + to}
              x1={f.at.x}
              y1={f.at.y}
              x2={b.x}
              y2={b.y}
              stroke={risk ? "#ffcf3f" : trim.way}
              strokeWidth={risk ? 0.3 : 0.22}
              strokeDasharray={risk ? "0.45 0.3" : undefined}
              opacity={open(f.id, to) && reachable(to) ? 0.8 : 0.2}
            />
          );
        }),
      )}
      {fields.map(({ id, at, kind, zone }) => {
        const look = fieldLooks[board.id][kind];
        const ink = look.ink ?? "#fff";
        const way = ways.includes(id);
        return (
          <g key={id} transform={`translate(${at.x} ${at.y})`} opacity={reachable(id) ? 1 : 0.35}>
            <path
              d={shapes[board.id]}
              fill={look.color}
              stroke={way ? "#ffd23f" : zone === "risk" ? "#ff7a2a" : trim.rim}
              strokeWidth={way ? 0.34 : zone === "risk" ? 0.24 : 0.14}
              strokeLinejoin="round"
            />
            {board.id === "harbor" && rivets.map((a) => <circle key={a} cx={Math.cos(a) * 0.76} cy={Math.sin(a) * 0.76} r="0.075" fill="#8a5a08" />)}
            {look.path && (
              <path
                transform="translate(-.56 -.56) scale(.0112)"
                d={look.path}
                fill="none"
                stroke={ink}
                strokeWidth={look.text ? 7 : 9}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
            {look.text && (
              // Mit Kranz darum bleibt für das Zeichen weniger Platz.
              <text y={look.path ? 0.23 : 0.32} textAnchor="middle" fontSize={look.path ? 0.66 : look.text.length > 1 ? 0.72 : 0.94} fontWeight="900" fill={ink}>
                {look.text}
              </text>
            )}
          </g>
        );
      })}
      {pearl && (
        <g transform={`translate(${pearl.x} ${pearl.y}) scale(.085) translate(-12 -12)`}>
          <TreasureArt board={board.id} />
        </g>
      )}
      {Top && <Top game={game} />}
      {pulses.map((p) => {
        const at = flatten(p);
        return <circle key={game.step + " " + p.x + " " + p.z} className="mp-pulse" cx={at.x} cy={at.y} r="1.7" fill="none" stroke={p.color} strokeWidth="0.4" />;
      })}
      {figures.map((f) => {
        const at = flatOf(board.id, f.on);
        const here = figures.filter((o) => o.on === f.on);
        const d = shift(here.indexOf(f), here.length);
        return (
          <g key={f.seat} className="mp-token" style={{ transform: `translate(${at.x + d.x * 1.5}px, ${at.y + d.z * 1.5 - 0.3}px)` }}>
            <circle r="0.98" fill="#fffaf0" stroke={seatColor(f.seat)} strokeWidth={f.seat === game.active ? 0.34 : 0.2} />
            <g transform="translate(-.8 -.84) scale(.016)">
              <Face id={f.character} seat={f.seat} />
            </g>
            {f.shield && <circle r="1.32" fill="#7fdcff30" stroke="#a9ebff" strokeWidth="0.16" />}
            {f.cursed && (
              <g transform="translate(.86 -.78)">
                <circle r="0.52" fill="#a65fd6" stroke="#fff" strokeWidth="0.12" />
                <text y="0.21" textAnchor="middle" fontSize="0.6" fontWeight="900" fill="#fff">
                  ≤{cursedMax}
                </text>
              </g>
            )}
            {tv && f.seat === game.active && (
              <text className="mp-name" y="-1.5" textAnchor="middle" fontSize="0.95" fontWeight="900" fill="#fff">
                {f.name}
                {left > 0 && <tspan fill="#ffd23f"> {left}</tspan>}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
