import { memo } from "react";
import {
  blocks,
  teams,
  width,
  depth,
  type HuntView,
} from "../../shared/fair.ts";

const Paper = memo(function Paper() {
  return (
    <>
      <defs>
        <pattern id="dots" width="1" height="1" patternUnits="userSpaceOnUse">
          <circle cx=".5" cy=".5" r=".055" fill="#cd976c" />
        </pattern>
      </defs>
      <rect
        x={-width}
        y={-depth}
        width={2 * width}
        height={2 * depth}
        fill="#ffdfaa"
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
        d="M-15.5 -13.5h31v27h-31z M-15.5 5.7h31 M-15.5 -4h31 M-4 -4v10 M4 -13v26"
        fill="none"
        stroke="#fff3cd"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      {blocks.map(({ x, z, w, d, kind, color }, i) => (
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
          {kind === "shop" ? (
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
      <path
        d="M-2 -11H2"
        stroke="#ad7622"
        strokeDasharray=".22 .28"
        strokeWidth=".18"
      />
      <text y="-11.7" textAnchor="middle" fill="#ac601c" fontSize="2.4">
        ★
      </text>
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
      <Paper />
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
