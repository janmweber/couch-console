import type { CSSProperties } from "react";
import { heatNames, type PotatoView } from "../../shared/potato.ts";
import { colors } from "../duel/Booths.tsx";
import { Flame } from "./PotatoArt.tsx";

export const seatColor = (seat: number) => colors[(seat - 1) % colors.length];
export const seatStyle = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;
export const seatOf = (game: PotatoView, seat?: number) => game.seats.find((s) => s.seat === seat);

export function HeatMeter({ game }: { game: PotatoView }) {
  return (
    <div className="pt-heat" role="img" aria-label={"Hitze: " + heatNames[game.heat]}>
      {heatNames.map((name, level) => (
        <span key={name} data-on={level <= game.heat || undefined}>
          <Flame />
        </span>
      ))}
      <strong>{heatNames[game.heat]}</strong>
    </div>
  );
}

// Eine Person hat gewonnen: im K.O. immer, sonst nur zu zweit.
export function winnerOf(game: PotatoView) {
  if (game.phase !== "finished" || (game.mode === "single" && game.seats.length > 2)) return;
  return game.seats.find((s) => !game.out.includes(s.seat));
}

// Schlagzeile des Endstands, gleich auf Fernseher und Handy.
export function verdict(game: PotatoView): string {
  const winner = winnerOf(game);
  return winner ? winner.name + " gewinnt!" : "Erwischt: " + seatOf(game, game.holder)?.name + "!";
}

// Platz im K.O. für jemanden, den es schon erwischt hat.
export const placeOf = (game: PotatoView, seat: number) => game.seats.length - game.out.indexOf(seat);
