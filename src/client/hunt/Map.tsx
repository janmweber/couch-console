import { memo } from "react";
import {
  arenas,
  type Arena,
  teams,
  width,
  depth,
  type HuntView,
} from "../../shared/fair.ts";

const Paper = memo(function Paper({ arena }: { arena: Arena }) {
  const winter = arena === "harbor";
  return (
    <>
      <defs>
        <pattern id="dots" width="1" height="1" patternUnits="userSpaceOnUse">
          <circle
            cx=".5"
            cy=".5"
            r=".055"
            fill={winter ? "#78aecf" : "#cd976c"}
          />
        </pattern>
      </defs>
      <rect
        x={-width}
        y={-depth}
        width={2 * width}
        height={2 * depth}
        fill={winter ? "#c1e1f3" : "#ffdfaa"}
      />
      <rect
        x={-width}
        y={-depth}
        width={2 * width}
        height={2 * depth}
        fill="url(#dots)"
        stroke="#894431"
        strokeWidth=".35"
      />
      <path
        d={
          winter
            ? "M-15.5 -13.6h31v27.2h-31z M0 13.6V-1.4 M-15.5 5H1.5L3 6H9V1.6H15.5 M-3.4 -13.6V-1.4H3.4V-8.9H7.4V-11H15.5 M-15.5 -7H-8.5V-1.4H-3.4"
            : "M-15.5 -13.5h31v27h-31z M-15.5 5.7h31 M-15.5 -4h31 M-4 -4v10 M4 -13v26"
        }
        fill="none"
        stroke={winter ? "#faffff" : "#fff3cd"}
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      {arenas[arena].map(({ x, z, w, d, kind, color }, i) => (
        <g key={i} transform={"translate(" + x + " " + z + ")"}>
          <rect
            x={-w / 2}
            y={-d / 2 + 0.24}
            width={w}
            height={d}
            fill="#734839"
            opacity=".4"
          />
          <rect
            x={-w / 2}
            y={-d / 2}
            width={w}
            height={d}
            fill={color}
            stroke="#602d33"
            strokeWidth=".14"
          />
          {kind === "beacon" ? (
            <g fill="#fff6c4">
              <path d="M-.96 1.6L-.59 -.75H.59L.96 1.6Z M-1 -.8V-1.2L0 -1.85L1 -1.2V-.8Z" />
              <path stroke="#de3548" strokeWidth=".42" d="M-.74 .42H.74" />
            </g>
          ) : kind === "pine" ? (
            <path
              fill="white"
              d="M0 -1.31L-1 .26H-.6L-1.16 .92H-.18V1.25H.18V.92H1.16L.6 .26H1Z"
            />
          ) : kind === "snowman" ? (
            <g>
              <circle fill="white" r="1.26" />
              <circle cx="-.48" cy="-.18" r=".17" />
              <circle cx=".48" cy="-.18" r=".17" />
              <path fill="#ed7527" d="M-.13 .1V.58L.83 .37Z" />
            </g>
          ) : kind === "shop" ? (
            <g transform={w < d ? "rotate(90)" : ""}>
              {[-1, 0, 1].map((n) => (
                <rect
                  key={n}
                  x={((n - 0.24) * Math.max(w, d)) / 4}
                  width={Math.max(w, d) * 0.12}
                  y={-Math.min(w, d) / 2 + 0.09}
                  height={Math.min(w, d) - 0.18}
                  fill="#fff3cd"
                />
              ))}
              <path
                d={"M-" + Math.max(w, d) / 2 + " 0h" + Math.max(w, d)}
                stroke="#7b333e"
                strokeWidth=".14"
              />
            </g>
          ) : kind === "ride" ? (
            <>
              {Array.from({ length: 12 }, (_, j) => (
                <path
                  key={j}
                  d="M0 0L-.66 -2.44H.66Z"
                  transform={"rotate(" + 30 * j + ")"}
                  fill={j % 2 ? "#ffcd61" : "#a42b5e"}
                />
              ))}
              <circle r="1" fill="#fff6c1" stroke="#723052" strokeWidth=".2" />
            </>
          ) : kind === "fish" ? (
            <g fill="#eaffee">
              <ellipse rx="1.1" ry=".7" cx="-.3" />
              <path d="M.6 0L1.6 -.8V.8Z" />
              <circle cx="-.85" cy="-.12" r=".15" fill="#136772" />
            </g>
          ) : kind === "tent" ? (
            <path
              fill="#fff1d2"
              d="M0 -2L-2.6 .1V2H-1V.1L0 -2L1 .1V2H2.6V.1Z"
            />
          ) : null}
        </g>
      ))}
      {!winter && (
        <>
          {" "}
          <path
            d="M-2 -11H2"
            stroke="#ad7622"
            strokeDasharray=".22 .28"
            strokeWidth=".18"
          />
          <text y="-11.7" textAnchor="middle" fill="#ac601c" fontSize="2.4">
            ★
          </text>
        </>
      )}
      <text
        x="16.5"
        y="-13.7"
        textAnchor="middle"
        fontSize="1.2"
        fill="#70404b"
      >
        ↑
      </text>
    </>
  );
});
export function Plan({ game }: { game: HuntView }) {
  return (
    <svg
      className="fair-map"
      aria-label="Private Karte"
      viewBox="-18.9 -16.9 37.8 33.8"
    >
      <Paper arena={game.arena} />
      {[...game.bodies].reverse().map((p) => {
        const i = game.members.findIndex((m) => m.seat === p.seat);
        return (
          <g
            key={p.seat}
            style={{
              transform: "translate(" + p.x + "px," + p.z + "px)",
              transition: "transform 55ms linear",
            }}
          >
            <g transform={"rotate(" + (p.yaw * 180) / Math.PI + ")"}>
              <path
                d="M-.57 -.61L0 -1.84L.57 -.61"
                fill={teams[i].color}
                stroke="#19102e"
                strokeWidth=".18"
              />
            </g>
            <circle
              r={i ? 0.92 : 1.04}
              fill={teams[i].color}
              stroke="#201638"
              strokeWidth=".21"
            />
            <text textAnchor="middle" fontSize="1.38" y=".47" fill="#201638">
              {teams[i].mark}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
