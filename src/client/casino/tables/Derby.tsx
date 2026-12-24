import type { CSSProperties } from "react";
import {
  derbySpots,
  oddsText,
  raceMs,
  runnerAt,
  runnerName,
  runnerOf,
  runners,
  type DerbyView,
} from "../../../shared/casino/derby.ts";
import type { TableView } from "../../../shared/casino/types.ts";
import { hue, money, nameOf, useElapsed, viewOf } from "../util.ts";
import type { HudProps, PadProps } from "./index.ts";
import { playbackDelay } from "./derbyTiming.ts";

export const derbySpotName = (spot: string) => runnerName(runnerOf(spot));
export function derbyOutcome(game: TableView) {
  const winner = viewOf(game, "derby")?.winner;
  return winner === undefined ? undefined : `${runnerName(winner)} gewinnt`;
}

function Badge({ runner }: { runner: number }) {
  return (
    <span className="cs-runner" style={{ background: runners[runner].color }} data-light={runner > 2 && runner !== 4 || undefined}>
      {runner + 1}
    </span>
  );
}

// Ort je Läufer (0 bis 1) und Reihenfolge im Rennen, vorn zuerst. Vor dem Start nach Nummer.
function useRace(round: number, view?: DerbyView) {
  const racing = view?.beat?.name === "race" ? view.beat : undefined;
  const ms = useElapsed(String(round), racing);
  const order = runners.map((_, i) => i);
  const track = view?.track;
  if (!track) return { x: runners.map(() => 0), order, ranked: false };
  const at = racing ? Math.max(0, ms - playbackDelay) : raceMs;
  const x = track.map((points) => runnerAt(points, at));
  // Direkt nach dem Start wechselte die Reihenfolge nur nervös.
  const ranked = at >= 700;
  if (ranked) order.sort((a, b) => x[b] - x[a]);
  return { x, order, ranked };
}

// Wer auf einen Läufer gesetzt hat, sichtbar ab Rennbeginn.
function Bettors({ game, table, runner }: HudProps & { runner: number }) {
  return (
    <span className="cs-bettors">
      {table.stakes
        ?.filter(({ slip }) => slip.some((bet) => runnerOf(bet.spot) === runner))
        .map(({ seat }) => (
          <span key={seat} className="cs-name" style={hue(seat)}>
            {nameOf(game, seat)}
          </span>
        ))}
    </span>
  );
}

function LastWinners({ last }: { last: number[] }) {
  if (!last.length) return null;
  return (
    <ol className="cs-last" data-solid aria-label="Letzte Sieger, neueste zuerst">
      {last.map((runner, i) => (
        <li key={i}>
          <Badge runner={runner} />
        </li>
      ))}
    </ol>
  );
}

export function DerbyInfo({ game, table }: HudProps) {
  const view = viewOf(table.game, "derby");
  const { order } = useRace(table.round, view);
  if (!view) return null;
  const { beat, odds, last } = view;
  return (
    <>
      <ol className="cs-panel cs-board" data-solid>
        {order.map((runner) => (
          <li key={runner} data-won={view.winner === runner || undefined}>
            <Badge runner={runner} />
            <span className="cs-name">{runners[runner].name}</span>
            <strong>{oddsText(odds[runner])}</strong>
            <Bettors game={game} table={table} runner={runner} />
          </li>
        ))}
      </ol>
      {!table.stakes && <LastWinners last={last} />}
      {beat?.name === "photo" && (
        // Blitz und Bildrahmen kommen mit dem Einlauf, den die Bühne leicht verzögert zeigt.
        <div className="cs-photo" style={{ "--wait": playbackDelay - beat.elapsed + "ms" } as CSSProperties}>
          <div className="cs-frame" />
          <div className="cs-flash" />
        </div>
      )}
    </>
  );
}

// Flache Bühne: sechs Bahnen mit Balken statt Pferden.
export function DerbyFlat({ game, table }: HudProps) {
  const view = viewOf(table.game, "derby");
  const { x, order, ranked } = useRace(table.round, view);
  if (!view) return null;
  return (
    <>
      {!table.stakes && <LastWinners last={view.last} />}
      <ol className="cs-felt cs-lanes">
        {runners.map(({ name, color }, i) => (
          <li key={i} data-won={view.winner === i || undefined}>
            <Badge runner={i} />
            <span className="cs-name">{name}</span>
            <strong>{oddsText(view.odds[i])}</strong>
            <Bettors game={game} table={table} runner={i} />
            <div className="cs-lane">
              <div style={{ "--x": Math.min(1, x[i]), background: color } as CSSProperties}>
                <Badge runner={i} />
              </div>
            </div>
            <strong className="cs-place">{ranked ? order.indexOf(i) + 1 + "." : ""}</strong>
          </li>
        ))}
      </ol>
    </>
  );
}

// Schmale Nummern über den Köpfen der Jockeys. Gleichauf liegende Pferde stehen im Bild 32 px auseinander.
export function DerbyLabels() {
  return runners.map((_, i) => (
    <div
      key={i}
      className="cs-label cs-tag"
      style={{ background: runners[i].color }}
      data-light={(i > 2 && i !== 4) || undefined}
      data-anchor={"runner:" + i}
      data-mid
    >
      {i + 1}
    </div>
  ));
}

export function DerbyHeadline({ table }: HudProps) {
  const view = viewOf(table.game, "derby");
  if (!view) return null;
  const { beat, winner, odds } = view;
  if (table.stage === "payout" && winner !== undefined)
    return (
      <>
        <Badge runner={winner} />
        <strong>{runners[winner].name} gewinnt!</strong>
        <span>zahlt {oddsText(odds[winner])}</span>
      </>
    );
  return (
    <strong>
      {beat?.name === "gate" ? "An die Startboxen!" : beat?.name === "photo" ? "Zielfoto!" : "Und sie laufen!"}
    </strong>
  );
}

// Geheime Siegwette: ein Läufer je Person, ein anderer ersetzt den bisherigen Zettel.
export function DerbyPad({ table, slip, place, blocked }: PadProps) {
  const view = viewOf(table.game, "derby");
  if (!view) return null;
  return (
    <div className="cs-derby">
      {derbySpots.map((spot, i) => {
        const stake = slip.find((bet) => bet.spot === spot)?.amount;
        return (
          <button
            key={spot}
            aria-pressed={!!stake}
            aria-label={`${runnerName(i)}, Quote ${oddsText(view.odds[i])}${stake ? ", gesetzt " + money(stake) : ""}`}
            disabled={blocked(spot)}
            onClick={() => place(spot)}
          >
            <Badge runner={i} />
            <span className="cs-name">{runners[i].name}</span>
            {stake !== undefined && <span className="cs-bet">{money(stake)}</span>}
            <strong>{oddsText(view.odds[i])}</strong>
          </button>
        );
      })}
    </div>
  );
}
