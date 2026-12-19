// Lampionjagd: SVG-Karte für Läufer- und Zuschauer-Handy, Setup-Vorschau und Auflösung (Spec 3.8).
// Die Fänger bekommen sie nie zu sehen; der Läufer erscheint nur über `self` (eigenes Handy) oder `route` (Auflösung).
import { memo } from "react";
import {
  chaserLooks,
  depth,
  fan,
  grid,
  layout,
  opaque,
  star,
  tile,
  width,
  zoneOf,
  zones,
  type Chaser,
  type HuntArena,
  type StarState,
  type Zone,
} from "../../shared/hunt.ts";
import { marks } from "./marks.ts";

// Symbol als Pfad in einem bestehenden SVG, mittig auf (x, y).
export function Glyph({ mark, x = 0, y = 0, size, className }: { mark: string; x?: number; y?: number; size: number; className?: string }) {
  return (
    <path
      className={className}
      d={marks[mark]}
      transform={`translate(${x - size / 2} ${y - size / 2}) scale(${size / 24})`}
    />
  );
}
// Symbol im Textfluss, für HUD und Handys.
export function Mark({ mark }: { mark: string }) {
  return (
    <svg className="hu-mark" viewBox="0 0 24 24" aria-hidden>
      <path d={marks[mark]} />
    </svg>
  );
}

const sight = 12; // Länge der gezeichneten Blickkegel in Metern
const label: Record<Exclude<Zone, "mitte">, [number, number]> = {
  rot: [5.5, 5.6],
  gelb: [26.5, 5.6],
  gruen: [5.5, 16.4],
  blau: [26.5, 16.4],
};
const landmarkPaths = {
  pagode: "M-.62.1 0-.6.62.1ZM-.42.5v-.4h.84v.4Z",
  sonnenblume: "M0-.66l.17.34.36-.1-.1.36.34.17-.34.17.1.36-.36-.1L0 .65l-.17-.34-.36.1.1-.36-.34-.17.34-.17-.1-.36.36.1Z",
  froschbrunnen: "M-.6.1a.2.2 0 0 1 .05-.4.26.26 0 1 1 .4-.1h.3a.26.26 0 1 1 .4.1.2.2 0 0 1 .05.4A.62.5 0 0 1-.6.1Z",
  koi: "M-.6 0C-.2-.5.2-.4.35 0L.65-.3v.6L.35 0C.2.4-.2.5-.6 0Z",
};

const Ground = memo(function Ground({ arena, gates }: { arena: HuntArena; gates: boolean }) {
  const g = grid(arena);
  const cells: React.ReactElement[] = [];
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      const t = tile(g, col, row);
      const cls =
        t === "#" ? "hu-wall" : t === "o" ? "hu-rock" : t === "G" && gates ? "hu-gate" : "hu-floor " + zoneOf(col, row);
      cells.push(<rect key={col + ":" + row} x={col} y={row} width={1.02} height={1.02} className={cls} />);
    }
  return (
    <g>
      {cells}
      {(Object.keys(label) as (keyof typeof label)[]).map((z) => (
        <Glyph key={z} mark={zones[z].mark} x={label[z][0]} y={label[z][1]} size={2.4} className={"hu-zonemark " + z} />
      ))}
      {g.def.landmarks.map((l) => (
        <g key={l.key} className={"hu-landmark " + zoneOf(l.col, l.row)} transform={`translate(${l.col + 1} ${l.row + 1})`}>
          <circle r={0.9} />
          <path d={landmarkPaths[l.key]} />
        </g>
      ))}
    </g>
  );
});

const degrees = (yaw: number) => (yaw * 180) / Math.PI;

export function Plan({
  arena,
  chasers = [],
  self,
  route,
  gates = false,
  shine,
  mode,
  className = "",
}: {
  arena: HuntArena;
  chasers?: Chaser[];
  self?: { x: number; z: number; yaw: number };
  route?: { x: number; z: number }[];
  gates?: boolean; // Gatter noch geschlossen
  shine?: StarState; // Lampion-Stern in der Mitte
  mode: "phone" | "thumb" | "tv";
  className?: string;
}) {
  const solid = opaque(grid(arena), !gates);
  const half = layout(chasers.length).hfov / 2;
  const end = route?.at(-1);
  return (
    <svg
      className={`hu-plan ${mode} ${className}`}
      viewBox={`0 0 ${width} ${depth}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={"Karte " + grid(arena).def.name}
    >
      <Ground arena={arena} gates={gates} />
      {shine && (shine.state === "soon" || shine.state === "on") && (
        <g className={"hu-star " + shine.state} transform={`translate(${star.x} ${star.z})`}>
          <circle r={star.reach} />
          <Glyph mark="★" size={2} />
        </g>
      )}
      {!gates &&
        !route &&
        chasers.map((c) =>
          c.online ? (
            <polygon
              key={"k" + c.seat}
              className="hu-cone"
              style={{ "--look": chaserLooks[c.slot].color } as React.CSSProperties}
              points={[{ x: c.x, z: c.z }, ...fan({ x: c.x, z: c.z, angle: c.yaw }, solid, 28, sight, half)]
                .map((p) => p.x.toFixed(2) + "," + p.z.toFixed(2))
                .join(" ")}
            />
          ) : null,
        )}
      {route && <polyline className="hu-route" pathLength={1} points={route.map((p) => p.x + "," + p.z).join(" ")} />}
      {chasers.map((c) => (
        <g
          key={c.seat}
          className={"hu-chaser " + c.pose + (c.online ? "" : " off")}
          style={{ "--look": chaserLooks[c.slot].color } as React.CSSProperties}
          transform={`translate(${c.x} ${c.z})`}
        >
          <path className="nose" d="M.6-.5 1.25 0 .6.5Z" transform={`rotate(${degrees(c.yaw)})`} />
          <circle r={0.75} />
          <Glyph mark={chaserLooks[c.slot].mark} size={0.95} />
        </g>
      ))}
      {end && <Glyph mark="◆" x={end.x} y={end.z} size={1.7} className="hu-self" />}
      {self && (
        <g className="hu-self" transform={`translate(${self.x} ${self.z})`}>
          <path d="M.6-.5 1.35 0 .6.5Z" transform={`rotate(${degrees(self.yaw)})`} />
          <Glyph mark="◆" size={1.7} />
        </g>
      )}
    </svg>
  );
}
