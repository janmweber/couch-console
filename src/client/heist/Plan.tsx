// 2D-Grundriss als SVG: Dieb-Blueprint, Leitstand der Sicherheit, Zuschauer und TV-Fallback.
import { useRef, type PointerEvent, type ReactNode } from "react";
import {
  depth,
  fan,
  grid,
  opaque,
  tile,
  tps,
  width,
  type HeistView,
} from "../../shared/heist.ts";

export type Tap = { col: number; row: number; x: number; z: number };
type Props = {
  game: HeistView;
  portrait?: boolean;
  className?: string;
  // Rückgabe in Kachelkoordinaten (x/z kontinuierlich).
  onDown?: (p: Tap, e: PointerEvent) => void;
  onMove?: (p: Tap, e: PointerEvent) => void;
  onUp?: (p: Tap, e: PointerEvent) => void;
  hideSelf?: boolean;
  children?: ReactNode;
};
const exhibitMarks = { krone: "♛", diamant: "◆", gemaelde: "▣", statue: "♜", vase: "⚱" };
const ringColor = { open: "", closing: "#ffb547", locked: "#ff4e5c", cooldown: "#ffd85a" };

export function closedDoors(game: HeistView) {
  return (i: number) => {
    const s = game.doors[i]?.state;
    return s === "closing" || s === "locked";
  };
}

export function Plan({
  game,
  portrait = false,
  className = "",
  onDown,
  onMove,
  onUp,
  hideSelf,
  children,
}: Props) {
  const ref = useRef<SVGGElement>(null);
  const g = grid(game.map);
  const solid = opaque(g, closedDoors(game));
  function point(e: PointerEvent): Tap | undefined {
    const m = ref.current?.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, z: p.y, col: Math.floor(p.x), row: Math.floor(p.y) };
  }
  const handler =
    (fn?: (p: Tap, e: PointerEvent) => void) => (e: PointerEvent) => {
      const p = fn && point(e);
      if (p) fn(p, e);
    };
  const thief = game.role === "thief" ? game : undefined;
  const self = thief?.self;
  const tiles: ReactNode[] = [];
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      const t = tile(g, col, row);
      if (t === "#") {
        tiles.push(<rect key={col + "-" + row} className="wall" x={col} y={row} width={1} height={1} />);
        continue;
      }
      tiles.push(
        <rect key={col + "-" + row} className={"floor" + (t === "~" ? " sensor" : "")} x={col} y={row} width={1} height={1} />,
      );
    }
  return (
    <svg
      className={"plan " + className}
      viewBox={portrait ? "-0.3 -0.3 16.6 24.6" : "-0.3 -0.3 24.6 16.6"}
      onPointerDown={handler(onDown)}
      onPointerMove={handler(onMove)}
      onPointerUp={handler(onUp)}
      onPointerCancel={handler(onUp)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <g ref={ref} transform={portrait ? "translate(16 0) rotate(90)" : undefined}>
        {tiles}
        {game.lights.map((l) => {
          const def = g.def.spotlights.find((s) => s.id === l.id)!;
          const pts = fan({ x: def.x, z: def.z, angle: l.angle }, solid, 16);
          return (
            <g key={l.id} className="beam">
              <polygon points={def.x + "," + def.z + " " + pts.map((p) => p.x + "," + p.z).join(" ")} />
              <circle cx={def.x} cy={def.z} r={0.42} />
              <text x={def.x} y={def.z + 0.14} transform={portrait ? `rotate(-90 ${def.x} ${def.z})` : undefined}>
                {l.id}
              </text>
            </g>
          );
        })}
        {g.vitrines.map((v, i) => (
          <g key={"v" + i} className={"vitrine" + (game.loot[i] ? " looted" : "")}>
            <rect x={v.col + 0.1} y={v.row + 0.1} width={0.8} height={0.8} rx={0.15} />
            <text x={v.col + 0.5} y={v.row + 0.78} transform={portrait ? `rotate(-90 ${v.col + 0.5} ${v.row + 0.5})` : undefined}>
              {game.loot[i] ? "✕" : exhibitMarks[g.def.exhibits[i]]}
            </text>
          </g>
        ))}
        {[...g.exits, ...g.entries].map((c, i) => {
          const exit = i < g.exits.length;
          const entry = i - g.exits.length;
          return (
            <g
              key={"s" + i}
              className={
                "vent" +
                (exit && game.exitOpen ? " open" : "") +
                (!exit && thief?.entry === entry ? " mine" : "")
              }
            >
              <rect x={c.col + 0.15} y={c.row + 0.15} width={0.7} height={0.7} rx={0.1} />
              <path d={`M${c.col + 0.28} ${c.row + 0.38}h0.44M${c.col + 0.28} ${c.row + 0.5}h0.44M${c.col + 0.28} ${c.row + 0.62}h0.44`} />
            </g>
          );
        })}
        {g.doors.map((d, i) => {
          const s = game.doors[i];
          const shut = s.state === "closing" || s.state === "locked";
          return (
            <g key={"d" + i} className={"door " + s.state}>
              <rect
                x={d.col + (shut ? 0.05 : 0.35)}
                y={d.row + (shut ? 0.05 : 0.35)}
                width={shut ? 0.9 : 0.3}
                height={shut ? 0.9 : 0.3}
              />
              {s.state !== "open" && (
                <circle cx={d.col + 0.5} cy={d.row + 0.5} r={0.62} stroke={ringColor[s.state]} />
              )}
            </g>
          );
        })}
        {game.pings.map((p) => {
          const age = Math.min(1, (game.tick - p.tick) / (6 * tps));
          return (
            <g key={"p" + p.id} className={"ping " + p.kind} opacity={1 - age * 0.85}>
              <circle cx={p.col + 0.5} cy={p.row + 0.5} r={0.35 + age * 0.9} />
              <circle cx={p.col + 0.5} cy={p.row + 0.5} r={0.18} className="dot" />
            </g>
          );
        })}
        {game.reveal && (
          <polyline className="reveal" points={game.reveal.map((c) => c.col + 0.5 + "," + (c.row + 0.5)).join(" ")} />
        )}
        {game.exposed && (
          <circle className="exposed" cx={game.exposed.x} cy={game.exposed.z} r={0.42} />
        )}
        {thief && self && !hideSelf && (
          <>
            <polyline
              className="route"
              points={[{ x: self.x, z: self.z }, ...thief.route.map((c) => ({ x: c.col + 0.5, z: c.row + 0.5 }))]
                .map((p) => p.x + "," + p.z)
                .join(" ")}
            />
            {thief.waypoints.map((w, i) => (
              <circle key={"w" + i} className="waypoint" cx={w.col + 0.5} cy={w.row + 0.5} r={0.22} />
            ))}
            <g className="self" transform={`translate(${self.x} ${self.z}) rotate(${(self.yaw * 180) / Math.PI})`}>
              <circle r={0.34} />
              <path d="M0.2 -0.2 L0.55 0 L0.2 0.2" />
            </g>
          </>
        )}
        {children}
      </g>
    </svg>
  );
}
