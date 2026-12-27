// Monopoly: 2D-Brett für Fernseher ohne WebGL (Spec 7.4). Ein Raster mit 11 × 11 Zellen in denselben Maßen wie das
// 3D-Brett; Stellplätze und Wege der Figuren kommen aus layout.ts und motion.ts.
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { hotelLevel, isProperty, money, type Dice, type MonopolyView } from "../../shared/monopoly.ts";
import { Avatar } from "../Character.tsx";
import { edge, figureScale, isCorner } from "./layout.ts";
import { progress, standing, strideAt, type Stride } from "./motion.ts";
import { DicePair } from "./parts.tsx";
import { paletteOf } from "./themes/types.ts";
import { colorOf, seatColor, seatStyle, seatOf } from "./util.ts";

const icons: Partial<Record<string, string>> = {
  go: "⬅",
  tax: "💰",
  station: "🚉",
  utility: "💡",
  chance: "?",
  chest: "🎁",
  jail: "⛓",
  parking: "🌳",
  gotojail: "🚓",
};

// Los liegt rechts unten, gezogen wird im Uhrzeigersinn.
function gridArea(index: number) {
  const k = index % 10;
  const [row, column] = [
    [11, 11 - k],
    [11 - k, 1],
    [1, 1 + k],
    [1 + k, 11],
  ][Math.floor(index / 10)];
  return `${row} / ${column}`;
}

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Plan({ game, at }: { game: MonopolyView; at: number }) {
  const { edition, assets, phase, auction, actor } = game;
  const palette = paletteOf(edition);
  // Worum es gerade geht: das Feld im Angebot oder in der Auktion
  const focus = phase === "auction" ? auction?.tile : phase === "buy" ? seatOf(game, actor)?.tile : undefined;
  const picture = (url?: string) => (url ? { backgroundImage: `url("${url}")` } : undefined);
  const paint = { "--paper": palette.tile, "--print": palette.ink, "--rim": palette.frame, "--green": palette.board, "--accent": palette.accent };
  return (
    <div className="mn-plan" data-light={edition.theme.lighting} style={paint as CSSProperties}>
      <ol className="mn-grid" aria-label="Spielbrett">
        {edition.tiles.map((_, index) => (
          <Cell key={index} game={game} index={index} focus={index === focus} image={assets?.tiles[index]} />
        ))}
      </ol>
      <div className="mn-mid" style={picture(assets?.board.center)}>
        {assets?.board.logo ? (
          <img src={assets.board.logo} alt={edition.title} />
        ) : (
          <strong className="mn-mid-title">{edition.title}</strong>
        )}
        {(["chance", "chest"] as const).map((deck) => (
          <span key={deck} className="mn-pile" data-deck={deck} style={picture(assets?.cards[deck])}>
            {!assets?.cards[deck] && edition.labels[deck]}
          </span>
        ))}
        {phase === "rolling" && game.dice && <Rolling key={game.step} game={game} at={at} dice={game.dice} />}
      </div>
      <Pieces game={game} at={at} />
    </div>
  );
}

function Cell({ game, index, focus, image }: { game: MonopolyView; index: number; focus: boolean; image?: string }) {
  const { edition, deeds } = game;
  const tile = edition.tiles[index];
  const deed = deeds[index];
  const owner = seatOf(game, deed?.owner);
  const level = deed?.level ?? 0;
  const { labels } = edition;
  return (
    <li
      className="mn-cell"
      style={{ gridArea: gridArea(index), ...(deed && seatStyle(deed.owner)), "--pip": isProperty(tile) ? colorOf(edition, tile) : undefined } as CSSProperties}
      data-side={isCorner(index) ? "corner" : Math.floor(index / 10)}
      data-street={tile.type === "street" || undefined}
      data-owned={!!deed || undefined}
      data-pledged={deed?.mortgaged}
      data-focus={focus || undefined}
    >
      <span className="mn-cell-bar">
        {level >= hotelLevel ? (
          <span className="mn-cell-hotel" role="img" aria-label={labels.hotel} />
        ) : (
          Array.from({ length: level }, (_, i) => (
            <span key={i} className="mn-cell-house" role={i ? undefined : "img"} aria-label={i ? undefined : `${level} × ${labels.house}`} />
          ))
        )}
      </span>
      <span className="mn-cell-face">
        <span className="mn-cell-name" lang="de">
          {tile.short}
        </span>
        {deed?.mortgaged ? (
          <span className="mn-cell-pledge">{labels.mortgage}</span>
        ) : image ? (
          <img src={image} alt="" />
        ) : (
          tile.type !== "street" && (
            <span className="mn-cell-icon" aria-hidden="true">
              {tile.icon ?? icons[tile.type]}
            </span>
          )
        )}
        {!deed && isProperty(tile) && <small>{money(edition, tile.price)}</small>}
        {tile.type === "tax" && <small>{money(edition, tile.amount)}</small>}
      </span>
      {owner && (
        <span className="mn-cell-own" role="img" aria-label={`gehört ${owner.name}`}>
          <Avatar id={owner.character} seat={owner.seat} />
        </span>
      )}
    </li>
  );
}

// Zeichnet in jedem Bild neu, solange `running` gilt.
function useFrames(running: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running || still()) return;
    let id = requestAnimationFrame(function step() {
      tick((n) => n + 1);
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [running]);
}

function Pieces({ game, at }: { game: MonopolyView; at: number }) {
  const moving = game.phase === "moving" && !game.paused;
  useFrames(moving);
  // Wo die ziehende Figur losging: Sie stand vielleicht nicht in der Mitte des Felds.
  const last = useRef(new Map<number, { x: number; z: number }>());
  const start = useRef<{ n: number; x: number; z: number }>(undefined);
  const p = still() ? 1 : progress(game, at, performance.now());
  return (
    <div className="mn-pieces">
      {game.seats.map((s) => {
        if (s.out !== undefined) return null;
        const { spot, count, going } = standing(game, s);
        let here: { x: number; z: number; y?: number } = spot;
        if (going) {
          if (start.current?.n !== going.n) start.current = { n: going.n, ...(last.current.get(s.seat) ?? standing(game, { ...s, tile: going.from }).spot) };
          const stride: Stride = strideAt(going, start.current, spot, p);
          here = stride;
        }
        last.current.set(s.seat, { x: here.x, z: here.z });
        const share = (v: number) => `${((v + edge / 2) / edge) * 100}%`;
        return (
          <span
            key={s.seat}
            className="mn-piece"
            data-active={game.actor === s.seat || undefined}
            data-moving={!!going || undefined}
            data-off={!s.online || undefined}
            data-jailed={s.jail !== undefined || undefined}
            role="img"
            aria-label={s.name}
            style={
              {
                "--hue": seatColor(s.seat),
                "--size": figureScale(count) / figureScale(1),
                left: share(here.x),
                top: share(here.z),
                translate: `-50% calc(-50% - ${(here.y ?? 0).toFixed(3)} * var(--unit))`,
              } as CSSProperties
            }
          >
            <Avatar id={s.character} seat={s.seat} />
          </span>
        );
      })}
    </div>
  );
}

const faces = [1, 5, 3, 6, 2, 4];

// Die Augen wechseln, bis die Würfel liegen. Das Ergebnis steht seit Beginn der Phase fest.
function Rolling({ game, at, dice }: { game: MonopolyView; at: number; dice: Dice }) {
  useFrames(!game.paused);
  const p = still() ? 1 : progress(game, at, performance.now());
  const n = Math.floor(p * 18);
  const shown: Dice = p > 0.78 ? dice : [faces[n % 6], faces[(n * 5 + 2) % 6]];
  return (
    <span className="mn-roll" data-landed={p > 0.78 || undefined}>
      <DicePair dice={shown} />
    </span>
  );
}
