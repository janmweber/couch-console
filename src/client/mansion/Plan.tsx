// Spukvilla: SVG-Grundriss für den 2D-Fallback am TV, das Geist-Handy (Nachtsicht) und Zuschauer.
// Kegel kommen aus derselben fan()-Funktion wie am Server – nur aus öffentlichen Daten.
import { memo } from "react";
import {
  cone,
  depth,
  grid,
  ghostRules,
  opaque,
  width,
  type GhostSeen,
  type Hunter,
  type MansionEvent,
  type MansionMap,
  type MansionPack,
} from "../../shared/mansion.ts";
import { colors } from "../duel/Booths.tsx";

export type PlanMode = "tv" | "ghost" | "watch" | "thumb";

const tileIsFloor = (ch?: string) => ch !== undefined && ".HGBt".includes(ch);

const Walls = memo(function Walls({ map, mode }: { map: MansionMap; mode: PlanMode }) {
  const g = grid(map);
  const night = mode === "ghost";
  const cells: React.ReactElement[] = [];
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      const t = g.tiles[row * width + col];
      if (t === "#")
        cells.push(<rect key={col + ":" + row} x={col} y={row} width={1.02} height={1.02} className="mv-wall" />);
      else if (t === "o")
        cells.push(<circle key={col + ":" + row} cx={col + 0.5} cy={row + 0.5} r={0.36} className="mv-pillar" />);
      else if (t === ":") {
        // Spiegel: dünne Goldwand quer zur Gleitrichtung (Geist gleitet nach Osten/Westen bzw. Norden/Süden).
        const vertical = tileIsFloor(g.tiles[row * width + col - 1]) && tileIsFloor(g.tiles[row * width + col + 1]);
        cells.push(
          <rect
            key={col + ":" + row}
            x={vertical ? col + 0.3 : col}
            y={vertical ? row : row + 0.3}
            width={vertical ? 0.4 : 1}
            height={vertical ? 1 : 0.4}
            className="mv-mirror"
            data-mirror={col + ":" + row}
          />,
        );
      } else if (t === "t")
        cells.push(
          <rect key={col + ":" + row} x={col + 0.08} y={row + 0.12} width={0.84} height={0.76} rx={0.15} className="mv-furniture" />,
        );
    }
  return (
    <g className={night ? "night" : ""}>
      <rect x={0} y={0} width={width} height={depth} className="mv-floor" />
      {g.def.rooms.map((r) => (
        <rect key={r.name} x={r.c0} y={r.r0} width={r.c1 - r.c0 + 1} height={r.r1 - r.r0 + 1} className={"mv-room " + r.floor} />
      ))}
      {cells}
      {mode !== "thumb" &&
        g.def.rooms.map((r) => (
          <text key={"n" + r.name} x={(r.c0 + r.c1 + 1) / 2} y={r.r0 + 0.85} className="mv-room-name">
            {r.name}
          </text>
        ))}
    </g>
  );
});

export function Plan({
  map,
  hunters,
  ghost,
  self,
  flash = 0,
  mode,
  starts,
  corners,
  pick,
  reveal,
  packs,
  events,
  tick = 0,
  scare,
  mirrorReady,
  className = "",
}: {
  map: MansionMap;
  hunters: Hunter[];
  ghost?: GhostSeen;
  self?: { x: number; z: number; yaw: number; visible?: boolean };
  flash?: number;
  mode: PlanMode;
  starts?: boolean; // Jäger-Startplätze zeigen (Vorphase)
  corners?: { id: number; col: number; row: number }[];
  pick?: { chosen?: number; choose: (id: number) => void; disabled?: boolean };
  reveal?: { x: number; z: number }[];
  packs?: MansionPack[]; // Batterie-Packs (öffentlich)
  events?: MansionEvent[]; // für die Ektoplasma-Spur des Sprints (öffentlich, 0,5-m-Raster)
  tick?: number;
  scare?: { target: number; ticks: number };
  mirrorReady?: boolean; // nur Geist-Handy: Spiegelgleiten bereit (Abklingzeit 0)
  className?: string;
}) {
  const g = grid(map);
  const solid = opaque(g);
  const color = (seat: number) => colors[(seat - 1) % colors.length];
  return (
    <svg
      className={"mv-plan " + mode + " " + className}
      viewBox={`-0.2 -0.2 ${width + 0.4} ${depth + 0.4}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden={mode !== "ghost"}
      data-map={map}
    >
      <Walls map={map} mode={mode} />
      {starts &&
        g.hunters.map((c, i) => <circle key={"h" + i} cx={c.col + 0.5} cy={c.row + 0.5} r={0.22} className="mv-start" />)}
      {hunters.map((h) =>
        h.lamp === "on" && h.online ? (
          <polygon
            key={"c" + h.seat}
            className="mv-cone"
            style={{ "--seat": color(h.seat) } as React.CSSProperties}
            points={[{ x: h.x, z: h.z }, ...cone(h, solid, 16)].map((p) => p.x.toFixed(2) + "," + p.z.toFixed(2)).join(" ")}
          />
        ) : null,
      )}
      {reveal && reveal.length > 1 && (
        <polyline className="mv-reveal" points={reveal.map((p) => p.x + "," + p.z).join(" ")} />
      )}
      {g.mirrors.map((m) => (
        <g key={"m" + m.col + ":" + m.row} transform={`translate(${m.col + 0.5} ${m.row + 0.5})`} className="mv-mirror-mark">
          {mirrorReady && mode === "ghost" && <circle r={0.62} className="ready" />}
          {events?.some((e) => e.kind === "spiegel" && e.col === m.col && e.row === m.row && tick - e.tick < 24) && (
            <circle r={0.9} className="shimmer" />
          )}
        </g>
      ))}
      {packs?.map((p) => (
        <g key={"p" + p.id} transform={`translate(${p.col + 0.5} ${p.row + 0.5})`} className="mv-pack">
          <circle r={0.95} className="glow" />
          <rect x={-0.26} y={-0.26} width={0.52} height={0.52} rx={0.1} transform="rotate(45)" />
        </g>
      ))}
      {events
        ?.filter((e) => e.kind === "spur" && tick - e.tick < ghostRules.trailTicks)
        .map((e) => (
          <circle
            key={"s" + e.id}
            cx={e.x}
            cy={e.z}
            r={0.34}
            className="mv-spur"
            style={{ opacity: Math.max(0, 1 - (tick - e.tick) / ghostRules.trailTicks) * 0.8 }}
          />
        ))}
      {hunters.map((h) => (
        <g
          key={"h" + h.seat}
          transform={`translate(${h.x} ${h.z})`}
          className={
            "mv-hunter" +
            (h.online ? "" : " off") +
            (h.state !== "active" ? " " + h.state : "") +
            (h.shield ? " shield" : "") +
            (h.help ? " help" : "") +
            (scare?.target === h.seat ? " targeted" : "")
          }
          style={{ "--seat": color(h.seat) } as React.CSSProperties}
        >
          {h.state === "fainted" ? (
            // Ohnmächtig: liegende Figur mit Revive-Ring.
            <>
              <ellipse rx={0.6} ry={0.28} transform={`rotate(${(h.yaw * 180) / Math.PI})`} />
              <circle r={0.8} className="mv-revive-track" />
              <circle
                r={0.8}
                className="mv-revive"
                pathLength={1}
                strokeDasharray={`${h.revive} 1`}
                transform="rotate(-90)"
              />
            </>
          ) : (
            <>
              <circle r={0.42} />
              <line x1={0} y1={0} x2={Math.cos(h.yaw) * 0.62} y2={Math.sin(h.yaw) * 0.62} />
            </>
          )}
          {h.help && <circle r={1.1} className="mv-help" />}
          {h.shield && <circle r={0.62} className="mv-shield" />}
        </g>
      ))}
      {ghost && (
        <g transform={`translate(${ghost.x} ${ghost.z})`} className={"mv-ghost " + ghost.why + (scare ? " scaring" : "")}>
          <circle r={0.5} />
          <circle r={0.1} cx={-0.16} cy={-0.06} className="eye" />
          <circle r={0.1} cx={0.16} cy={-0.06} className="eye" />
        </g>
      )}
      {self && (
        <g transform={`translate(${self.x} ${self.z})`} className={"mv-self" + (self.visible ? " lit" : "")}>
          <circle r={0.46} />
          <line x1={0} y1={0} x2={Math.cos(self.yaw) * 0.7} y2={Math.sin(self.yaw) * 0.7} />
        </g>
      )}
      {corners?.map((c) => (
        <g key={"g" + c.id} transform={`translate(${c.col + 0.5} ${c.row + 0.5})`} className={"mv-corner" + (pick?.chosen === c.id ? " chosen" : "")}>
          <circle r={1.25} />
          <text y={0.35}>{c.id + 1}</text>
        </g>
      ))}
      {flash > 0 && <rect className="mv-flash" x={-1} y={-1} width={width + 2} height={depth + 2} />}
    </svg>
  );
}
