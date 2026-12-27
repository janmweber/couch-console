// UNO: 2D-Tisch für Fernseher ohne WebGL (Spec 5.2). Plätze kommen aus layout.ts und die Lage der Karten aus motion.ts,
// also sitzt jede Person dort, wo sie auch am 3D-Tisch säße. HUD, Banner und Uhr liegen wie immer darüber.
import { useRef, type CSSProperties } from "react";
import type { UnoEvent, UnoView } from "../../shared/uno.ts";
import { Avatar } from "../Character.tsx";
import { UnoBack, UnoCard } from "./Card.tsx";
import { angles } from "./layout.ts";
import { drawGapS, resting } from "./motion.ts";
import { paletteOf } from "./themes/types.ts";
import { cardsText, seatStyle } from "./util.ts";

// Maße in den Pixeln eines Bilds mit 1280 × 720
const table = { x: 640, y: 428, rx: 296, ry: 202 };
const seat = { rx: 358, ry: 244 };
const arrows = 12;
const mostDraws = 6; // so viele Karten fliegen beim Ziehen höchstens einzeln
const piles = { draw: -72, discard: 72 }; // Versatz zur Tischmitte

const spotOf = (angle: number) => ({ x: Math.sin(angle) * seat.rx, y: -Math.cos(angle) * seat.ry });
const taken: ReadonlySet<UnoEvent["kind"]> = new Set(["draw", "penalty", "caught"]);

export function Flat({ game }: { game: UnoView }) {
  const { edition, assets, seats, actor, color, direction, discard, pileCount, results, log } = game;
  const { felt, logo } = assets && "table" in assets ? assets.table : {};
  const palette = paletteOf(edition);
  const active = color ? edition.colors[color].hex : palette.accent;
  const spots = new Map(angles(seats.length).map((angle, i) => [seats[i].seat, spotOf(angle)]));
  // Was schon vor dem ersten Bild geschah, fliegt nicht mehr.
  const before = useRef({ laid: game.top?.n ?? 0, log: log.at(-1)?.n ?? 0 });
  const draw = log.filter((e) => taken.has(e.kind) && e.n > before.current.log).at(-1);
  const winners = new Set(results?.filter((r) => r.rank === 1).map((r) => r.seat));
  const paint = { "--felt": palette.felt, "--rim": palette.rim, "--room": palette.room, "--active": active };
  return (
    <div className="un-flat" data-light={edition.theme.lighting} style={paint as CSSProperties}>
      <svg viewBox="0 0 1280 720" aria-hidden="true">
        <ellipse className="un-flat-rim" cx={table.x} cy={table.y} rx={table.rx} ry={table.ry} />
        <ellipse className="un-flat-felt" cx={table.x} cy={table.y} rx={table.rx - 24} ry={table.ry - 20} />
        {felt && (
          <image className="un-flat-cloth" href={felt} x={table.x - 272} y={table.y - 182} width="544" height="364" preserveAspectRatio="none" />
        )}
        <g transform={`translate(${table.x} ${table.y}) scale(1 ${table.ry / table.rx})`}>
          <circle className="un-flat-band" r="196" />
          <g className="un-flat-ring" data-way={direction}>
            {Array.from({ length: arrows }, (_, i) => (
              <path
                key={i}
                d="M-13 -11H1L14 0L1 11H-13L-3 0Z"
                transform={`rotate(${(i / arrows) * 360}) translate(0 -196) scale(${direction} 1)`}
              />
            ))}
          </g>
        </g>
        {logo ? (
          <image href={logo} x={table.x - 70} y={table.y + 142} width="140" height="34" />
        ) : (
          <text className="un-flat-title" x={table.x} y={table.y + 166} textAnchor="middle">
            {edition.name}
          </text>
        )}
      </svg>

      {pileCount > 0 && (
        <div className="un-flat-pile" style={{ "--x": piles.draw } as CSSProperties}>
          {pileCount > 1 && <UnoBack edition={edition} />}
          <UnoBack edition={edition} />
          <strong>{pileCount}</strong>
        </div>
      )}
      <div className="un-flat-pile" style={{ "--x": piles.discard } as CSSProperties}>
        {discard.slice(-4).map(({ n, card, color }, i, shown) => {
          const from = i === shown.length - 1 && n > before.current.laid ? spots.get(game.top?.seat ?? 0) : undefined;
          const style = {
            "--turn": resting(n).turn + "rad",
            ...(from && { "--fx": from.x - piles.discard, "--fy": from.y }),
          } as CSSProperties;
          return (
            <div key={n} className="un-flat-laid" data-fresh={from ? true : undefined} style={style}>
              <UnoCard edition={edition} card={card} color={color} />
            </div>
          );
        })}
      </div>
      {draw &&
        Array.from({ length: Math.min(mostDraws, draw.amount ?? 0) }, (_, i) => {
          const to = spots.get(draw.seat);
          const style = { "--tx": to?.x, "--ty": to?.y, "--x": piles.draw, animationDelay: i * drawGapS + "s" } as CSSProperties;
          return (
            to && (
              <div key={`${draw.n}:${i}`} className="un-flat-drawn" style={style}>
                <UnoBack edition={edition} sharp={0.5} />
              </div>
            )
          );
        })}

      <ul className="un-flat-seats" aria-label="Plätze am Tisch">
        {seats.map((s) => {
          const { x, y } = spots.get(s.seat)!;
          return (
            <li
              key={s.seat}
              className="un-flat-seat"
              style={{ ...seatStyle(s.seat), "--x": x, "--y": y } as CSSProperties}
              data-active={s.seat === actor || undefined}
              data-off={!s.online || undefined}
              data-won={winners.has(s.seat) || undefined}
            >
              <Avatar id={s.character} seat={s.seat} />
              <strong aria-label={cardsText(s.handCount)}>{s.handCount}</strong>
              <span className="show-name">{s.name}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
