import { useState } from "react";
import {
  colorOf,
  covers,
  numberOf,
  numberText,
  outsideSpots,
  spotName,
  spots,
  wheel,
  type RouletteColor,
} from "../../../shared/casino/roulette.ts";
import type { TableView } from "../../../shared/casino/types.ts";
import { money, seatColor, viewOf } from "../util.ts";
import type { HudProps, PadProps } from "./index.ts";
import { board, rectOf, stackAt } from "./rouletteBoard.ts";

export function rouletteOutcome(game: TableView) {
  const number = viewOf(game, "roulette")?.number;
  return number === undefined ? undefined : numberText(number);
}
export { spotName as rouletteSpotName };

// Die letzten Zahlen dieses Tischbesuchs.
export function RouletteInfo({ table }: HudProps) {
  const last = viewOf(table.game, "roulette")?.last;
  if (!last?.length) return null;
  return (
    <ol className="cs-last" data-solid aria-label="Letzte Zahlen, neueste zuerst">
      {last.map((n, i) => (
        <li key={i} data-color={colorOf(n)}>
          {n}
        </li>
      ))}
    </ol>
  );
}

// In `drop` kennt der Fernseher die Zahl schon, genannt wird sie erst, wenn die Kugel liegt.
export function RouletteHeadline({ table }: HudProps) {
  const view = viewOf(table.game, "roulette");
  if (!view) return null;
  const { number, beat } = view;
  if (table.stage === "play")
    return (
      <>
        <strong>Rien ne va plus</strong>
        <span>{beat?.name === "drop" ? "Die Kugel fällt …" : "Nichts geht mehr"}</span>
      </>
    );
  if (number === undefined) return null;
  return (
    <>
      <strong className="cs-number" data-color={colorOf(number)}>
        {number}
      </strong>
      <strong>{numberText(number).split(" · ").slice(1).join(" · ")}</strong>
    </>
  );
}

const fills: Record<RouletteColor, string> = { green: "#0f8a57", red: "#c0272d", black: "#15110f" };
const slice = (Math.PI * 2) / wheel.length;
const kettle = { x: -1.72, y: board.h / 2, r: 1.45, ring: 1.12, hub: 0.86 };
// Punkt im Kessel, Fach i liegt im Uhrzeigersinn, die 0 oben.
const onWheel = (i: number, r: number) => {
  const a = i * slice - Math.PI / 2;
  return [Math.cos(a) * r, Math.sin(a) * r] as const;
};
function wedge(i: number) {
  const [ax, ay] = onWheel(i - 0.5, kettle.r);
  const [bx, by] = onWheel(i + 0.5, kettle.r);
  const [cx, cy] = onWheel(i + 0.5, kettle.hub);
  const [dx, dy] = onWheel(i - 0.5, kettle.hub);
  return `M${ax} ${ay}A${kettle.r} ${kettle.r} 0 0 1 ${bx} ${by}L${cx} ${cy}A${kettle.hub} ${kettle.hub} 0 0 0 ${dx} ${dy}Z`;
}

// Flache Bühne: Kessel und Tableau als SVG. Die Zahl erscheint wie in 3D erst, wenn die Kugel liegt.
export function RouletteFlat({ game, table }: HudProps) {
  const view = viewOf(table.game, "roulette");
  if (!view) return null;
  const { beat, last } = view;
  const won = table.outcome === "played" ? view.number : undefined;
  const shown = won ?? last[0];
  const stacks = new Map<string, number[]>();
  for (const { seat, slip } of table.stakes ?? [])
    for (const { spot } of slip) stacks.set(spot, [...(stacks.get(spot) ?? []), seat]);
  const [bx, by] = onWheel(wheel.indexOf(shown ?? 0), (kettle.ring + kettle.hub) / 2);
  return (
    <>
      <RouletteInfo game={game} table={table} />
      <svg className="cs-felt" viewBox="-3.3 -0.2 9.7 3.1" role="img" aria-label="Kessel und Tableau">
        <g transform={`translate(${kettle.x} ${kettle.y})`}>
          <circle r={kettle.r + 0.07} fill="#5a2417" stroke="#d9b25f" strokeWidth="0.04" />
          {wheel.map((n, i) => {
            const [x, y] = onWheel(i, (kettle.r + kettle.ring) / 2);
            return (
              <g key={n}>
                <path d={wedge(i)} fill={fills[colorOf(n)]} stroke="#d9b25f" strokeWidth="0.012" />
                <text x={x} y={y} fontSize="0.17" transform={`rotate(${(i * 360) / wheel.length} ${x} ${y})`}>
                  {n}
                </text>
              </g>
            );
          })}
          <circle r={kettle.ring} fill="none" stroke="#d9b25f" strokeWidth="0.02" />
          <circle r={kettle.hub} fill="#5a2417" stroke="#d9b25f" strokeWidth="0.03" />
          {beat ? (
            <g className="cs-orbit" data-beat={beat.name}>
              <circle cx={0} cy={-1.3} r="0.075" fill="#fffaf0" />
            </g>
          ) : (
            <circle cx={bx} cy={by} r="0.075" fill="#fffaf0" stroke="#15110f" strokeWidth="0.015" />
          )}
          {won !== undefined && (
            <g>
              <circle r="0.62" fill={fills[colorOf(won)]} stroke="#d9b25f" strokeWidth="0.05" />
              <text fontSize="0.72">{won}</text>
            </g>
          )}
        </g>
        {spots.map((spot) => {
          const { x, y, w, h } = rectOf(spot);
          const n = numberOf(spot);
          const color = n === undefined ? (spot === "red" || spot === "black" ? spot : undefined) : colorOf(n);
          const hit = won !== undefined && covers(spot, won);
          const list = stacks.get(spot) ?? [];
          return (
            <g key={spot} opacity={won !== undefined && !hit ? 0.5 : 1}>
              <rect x={x} y={y} width={w} height={h} fill={color ? fills[color] : "#12734f"} stroke="#f7efdc" strokeWidth="0.02" />
              {hit && <rect x={x + 0.03} y={y + 0.03} width={w - 0.06} height={h - 0.06} fill="#ffd76a55" stroke="#ffd76a" strokeWidth="0.06" />}
              <text x={x + w / 2} y={y + h / 2} fontSize={n === undefined ? 0.23 : 0.3}>
                {n ?? spotName(spot)}
              </text>
              {list.map((seat, i) => {
                const { dx, dy, radius } = stackAt(i, list.length);
                return (
                  <circle
                    key={seat}
                    cx={x + w / 2 + dx}
                    cy={y + h / 2 + dy}
                    r={radius * 0.9}
                    fill={seatColor(seat)}
                    stroke="#f7efdc"
                    strokeWidth={radius * 0.28}
                    strokeDasharray={radius * 0.6}
                  />
                );
              })}
            </g>
          );
        })}
      </svg>
    </>
  );
}

const numbers = Array.from({ length: 37 }, (_, n) => "n" + n);
const tabs = [
  { name: "Außen", spots: outsideSpots },
  { name: "Zahlen", spots: numbers },
];

// Setzfeld in zwei Reitern, damit jedes Feld hochkant groß genug zum Treffen ist.
export function RoulettePad({ slip, place, blocked }: PadProps) {
  const [tab, setTab] = useState(0);
  const stakes = new Map(slip.map((bet) => [bet.spot, bet.amount]));
  return (
    <div className="cs-roulette">
      <div className="cs-tabs" role="tablist">
        {tabs.map(({ name, spots }, i) => (
          <button key={name} role="tab" aria-selected={tab === i} onClick={() => setTab(i)}>
            {name}
            {tab !== i && spots.some((spot) => stakes.has(spot)) && <span className="cs-dot" aria-label="Jetons gesetzt" />}
          </button>
        ))}
      </div>
      <div className={tab ? "cs-numbers" : "cs-outside"} role="tabpanel">
        {tabs[tab].spots.map((spot) => {
          const n = numberOf(spot);
          const stake = stakes.get(spot);
          return (
            <button
              key={spot}
              className="cs-field"
              data-spot={spot}
              data-color={n === undefined ? (spot === "red" || spot === "black" ? spot : undefined) : colorOf(n)}
              disabled={blocked(spot)}
              aria-label={spotName(spot) + (stake ? ", gesetzt " + money(stake) : "")}
              onClick={() => place(spot)}
            >
              {n ?? spotName(spot)}
              {stake !== undefined && <span className="cs-stake">{money(stake)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
