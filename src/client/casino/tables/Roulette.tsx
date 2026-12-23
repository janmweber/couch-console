import { useState } from "react";
import { colorOf, numberOf, numberText, outsideSpots, spotName } from "../../../shared/casino/roulette.ts";
import type { CasinoTable, TableView } from "../../../shared/casino/types.ts";
import { money } from "../util.ts";
import type { PadProps } from "./index.ts";

export const rouletteOutcome = (game: TableView) => (game.number === undefined ? undefined : numberText(game.number));
export { spotName as rouletteSpotName };

// Die letzten Zahlen dieses Tischbesuchs.
export function RouletteInfo({ table }: { table: CasinoTable }) {
  const { last } = table.game;
  if (!last.length) return null;
  return (
    <ol className="cs-last" aria-label="Letzte Zahlen, neueste zuerst">
      {last.map((n, i) => (
        <li key={i} data-color={colorOf(n)}>
          {n}
        </li>
      ))}
    </ol>
  );
}

// In `drop` kennt der Fernseher die Zahl schon, genannt wird sie erst, wenn die Kugel liegt.
export function RouletteHeadline({ table }: { table: CasinoTable }) {
  const { number, beat } = table.game;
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
              disabled={blocked}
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
