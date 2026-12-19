// Lampionjagd: 2D-Fallback ohne WebGL (Spec 3.6). Gleiche Kachelaufteilung wie in 3D, je Fänger ein mitgedrehter
// Ausschnitt von 8 m Radius. Hell ist nur, was die eigene Figur sieht; der Läufer erscheint nur in Kacheln aus `by`
// und nur innerhalb dieses Sichtfelds. Es gibt auch hier keine Gesamtkarte.
import {
  chaserLooks,
  depth,
  fan,
  grid,
  layout,
  opaque,
  runnerLook,
  star,
  tile,
  width,
  zoneOf,
  type Chaser,
  type HuntHostView,
} from "../../shared/hunt.ts";
import { Glyph, Plan, slideArrows, tileClass } from "./Plan.tsx";

const reach = 8;

function Dial({ game, me }: { game: HuntHostView; me: Chaser }) {
  const g = grid(game.arena);
  const solid = opaque(g, game.phase !== "brief");
  const id = "hu-sight-" + me.seat;
  const sight = fan({ x: me.x, z: me.z, angle: me.yaw }, solid, 48, reach, layout(game.chasers.length).hfov / 2);
  const cells: React.ReactElement[] = [];
  for (let row = Math.max(0, Math.floor(me.z - reach)); row < Math.min(depth, me.z + reach); row++)
    for (let col = Math.max(0, Math.floor(me.x - reach)); col < Math.min(width, me.x + reach); col++) {
      const t = tile(g, col, row);
      const wall = t === "o" ? "hu-rock" : t === "G" ? "hu-gate" : "hu-wall";
      const floor = tileClass(g, col, row);
      cells.push(
        <rect
          key={col + ":" + row}
          x={col}
          y={row}
          width={1.02}
          height={1.02}
          className={solid(col, row) ? wall : floor.startsWith("hu-floor") ? floor : "hu-floor " + zoneOf(col, row)}
        />,
      );
    }
  const runner = game.runner?.by.includes(me.seat) ? game.runner : undefined;
  return (
    <svg className="hu-radar" viewBox={`${-reach} ${-reach * 0.8} ${2 * reach} ${1.6 * reach}`} aria-hidden>
      <defs>
        <clipPath id={id}>
          <polygon points={[{ x: me.x, z: me.z }, ...sight].map((p) => p.x.toFixed(2) + "," + p.z.toFixed(2)).join(" ")} />
        </clipPath>
        <clipPath id={id + "-disc"}>
          <circle cx={me.x} cy={me.z} r={reach} />
        </clipPath>
      </defs>
      {/* Blickrichtung zeigt im Bild nach oben. */}
      <g transform={`rotate(${-90 - (me.yaw * 180) / Math.PI}) translate(${-me.x} ${-me.z})`}>
        <g clipPath={`url(#${id}-disc)`}>
          <g opacity={0.3}>{cells}{slideArrows(g)}</g>
          <g clipPath={`url(#${id})`}>
            {cells}
            {slideArrows(g)}
            {game.star.state === "on" && <Glyph mark="★" x={star.x} y={star.z} size={2} className="hu-radar-star" />}
            {runner && (
              <g transform={`translate(${runner.x} ${runner.z})`} fill={runnerLook.color} className="hu-radar-runner">
                <circle r={0.75} opacity={0.35} />
                <Glyph mark={runnerLook.mark} size={1.3} />
              </g>
            )}
          </g>
          {game.chasers.map((c) => (
            <g
              key={c.seat}
              transform={`translate(${c.x} ${c.z}) rotate(${(c.yaw * 180) / Math.PI})`}
              opacity={c.online ? 1 : 0.35}
              fill={chaserLooks[c.slot].color}
            >
              <path d="M.3-.45 1 0 .3.45Z" />
              <circle r={0.45} stroke="#1d1231" strokeWidth={0.12} />
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
}

export function Radar({ game }: { game: HuntHostView }) {
  if (game.phase === "result" || game.phase === "finished")
    return <Plan arena={game.arena} chasers={game.chasers} route={game.reveal} mode="tv" />;
  const { cols, rows } = layout(game.chasers.length);
  return (
    <div className="hu-grid" style={{ gridTemplate: `repeat(${rows}, minmax(0, 1fr)) / repeat(${cols}, minmax(0, 1fr))` }}>
      {game.chasers.map((c) => (
        <Dial key={c.seat} game={game} me={c} />
      ))}
    </div>
  );
}
