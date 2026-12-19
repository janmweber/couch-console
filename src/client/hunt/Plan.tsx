// Lampionjagd: SVG-Karte für Läufer- und Zuschauer-Handy, Setup-Vorschau und Auflösung (Spec 3.8).
// Die Fänger bekommen sie nie zu sehen; der Läufer erscheint nur über `self` (eigenes Handy) oder `route` (Auflösung).
import { memo } from "react";
import {
  arrows,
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
  type HuntGrid,
  type LandmarkKey,
  type StarState,
  type Zone,
} from "../../shared/hunt.ts";
import { marks } from "./marks.ts";

// Klasse einer Kachel in den SVG-Karten: Wand, Fels oder Boden mit Zonenfarbe samt Wirkung (Wasser, Turbo, Rutsche).
export function tileClass(g: HuntGrid, col: number, row: number, gates = false) {
  const t = tile(g, col, row);
  if (t === "#") return "hu-wall";
  if (t === "o") return "hu-rock";
  if (t === "G") return gates ? "hu-gate" : "hu-floor " + zoneOf(col, row);
  return "hu-floor " + zoneOf(col, row) + (t === "w" ? " hu-water" : t === "=" ? " hu-turbo" : arrows[t] ? " hu-slide" : "");
}
// Pfeile auf den Rutschen: ein Dreieck je Kachel in Fahrtrichtung.
export function slideArrows(g: HuntGrid) {
  return g.slides.flatMap((s) =>
    s.cells.map((c) => (
      <path
        key={c.col + ":" + c.row}
        className="hu-arrow"
        d="M-.28-.3.3 0-.28.3-.1 0Z"
        transform={`translate(${c.col + 0.5} ${c.row + 0.5}) rotate(${(Math.atan2(s.dr, s.dc) * 180) / Math.PI})`}
      />
    )),
  );
}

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
const landmarkPaths: Record<LandmarkKey, string> = {
  fliegenpilz: "M-.62.05a.62.55 0 0 1 1.24 0ZM-.2.15h.4v.5h-.4Z",
  bienenkorb: "M-.5.58C-.5-.2-.25-.62 0-.62S.5-.2.5.58Z",
  moorfrosch: "M-.62.4C-.62-.1-.3-.3 0-.3S.62-.1.62.4ZM-.45-.2a.17.17 0 1 0 .34 0 .17.17 0 1 0-.34 0ZM.11-.2a.17.17 0 1 0 .34 0 .17.17 0 1 0-.34 0Z",
  wasserrad: "M0-.62a.62.62 0 1 1 0 1.24.62.62 0 1 1 0-1.24ZM0-.4a.4.4 0 1 0 0 .8.4.4 0 1 0 0-.8Z",
  leuchtturm: "M-.25.6-.14-.35h.28L.25.6ZM-.2-.45h.4L0-.68Z",
  hafenkran: "M-.45.6V-.5h.14V.6ZM-.45-.5H.6v.14H-.45ZM.35-.36h.06V.1H.35ZM.2.1h.36v.3H.2Z",
  tanne: "M0-.68.45-.1H.2L.55.35H.1V.6H-.1V.35H-.55L-.2-.1H-.45Z",
  schneemann: "M0-.6a.22.22 0 1 0 0 .44.22.22 0 1 0 0-.44ZM0-.1a.34.34 0 1 0 0 .68.34.34 0 1 0 0-.68Z",
  bojen: "M0-.5a.5.5 0 1 1 0 1 .5.5 0 1 1 0-1Z",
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
      cells.push(<rect key={col + ":" + row} x={col} y={row} width={1.02} height={1.02} className={tileClass(g, col, row, gates)} />);
    }
  return (
    <g>
      {cells}
      {slideArrows(g)}
      {(Object.keys(label) as (keyof typeof label)[]).map((z) => (
        <Glyph key={z} mark={zones[z].mark} x={label[z][0]} y={label[z][1]} size={2.4} className={"hu-zonemark " + z} />
      ))}
      {g.def.landmarks.map((l) => (
        <g key={l.key} className={"hu-landmark " + zoneOf(l.col, l.row)} transform={`translate(${l.col + 1} ${l.row + 1})`}>
          <circle r={0.9} />
          <path d={landmarkPaths[l.key]} fillRule="evenodd" />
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
