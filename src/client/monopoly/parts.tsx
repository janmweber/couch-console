// Monopoly: Bausteine, die Fernseher und Handy teilen.
import { useMemo, type CSSProperties } from "react";
import { isProperty, money, type Bundle, type Dice, type MonopolyView, type Property, type PublicEdition } from "../../shared/monopoly.ts";
import { Die } from "../tavern/Dice.tsx";
import { bundleRows, colorOf, deciding, families, inkOn, rentRows, useClock } from "./util.ts";

// Restzeit der Entscheidung, sonst nichts
export function Timer({ game }: { game: MonopolyView }) {
  const clock = useClock(game);
  if (!clock || !deciding(game)) return null;
  return (
    <span className="mp-timer" role="timer" data-low={clock.seconds <= 10 || undefined}>
      {clock.seconds}
    </span>
  );
}

export function DicePair({ dice }: { dice: Dice }) {
  return (
    <span className="mp-dice">
      <Die value={dice[0]} />
      <Die value={dice[1]} />
    </span>
  );
}

// Farbtupfer eines Grundstücks
export function Swatch({ edition, tile }: { edition: PublicEdition; tile: number }) {
  const property = edition.tiles[tile];
  return isProperty(property) ? <span className="mp-swatch" style={{ background: colorOf(edition, property) }} /> : null;
}

// Eine Seite eines Tauschs
export function BundleList({ game, bundle }: { game: MonopolyView; bundle: Bundle }) {
  return (
    <ul className="mp-bundle">
      {bundleRows(game, bundle).map(({ text, tile }) => (
        <li key={text}>
          {tile !== undefined && <Swatch edition={game.edition} tile={tile} />}
          <span>{text}</span>
        </li>
      ))}
    </ul>
  );
}

// Besitz je Gruppe: Rahmen = fehlt, gefüllt = im Besitz, Punkt = bebaut
export function Pips({ game, seat }: { game: MonopolyView; seat: number }) {
  const { edition, deeds } = game;
  const groups = useMemo(() => families(edition), [edition.rev]);
  const mine = (index: number) => deeds[index]?.owner === seat;
  const count = groups.reduce((sum, { tiles }) => sum + tiles.filter(mine).length, 0);
  return (
    <span className="mp-pips" role="img" aria-label={count + (count === 1 ? " Grundstück" : " Grundstücke")}>
      {groups.map(({ color, tiles }) => (
        <span key={tiles[0]} style={{ "--pip": color } as CSSProperties}>
          {tiles.map((index) => (
            <span
              key={index}
              data-own={mine(index) || undefined}
              data-built={(mine(index) && deeds[index].level > 0) || undefined}
            />
          ))}
        </span>
      ))}
    </span>
  );
}

// Grundstückskarte. `short` zeigt nur, was am Handy für die Entscheidung zählt.
export function DeedCard({ edition, tile, short = false }: { edition: PublicEdition; tile: Property; short?: boolean }) {
  const color = colorOf(edition, tile);
  const rows = rentRows(edition, tile);
  return (
    <div className="mp-deed" data-short={short || undefined}>
      <div className="mp-deed-head" style={{ background: color, color: inkOn(color) }}>
        <span>{tile.type === "street" ? edition.groups[tile.group].name : edition.labels[tile.type]}</span>
        <strong>{tile.name}</strong>
      </div>
      <dl>
        {(short && tile.type === "street" ? rows.slice(0, 2) : rows).map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {!short && <p>{money(edition, tile.price)}</p>}
    </div>
  );
}
