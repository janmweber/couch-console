import type { CSSProperties } from "react";
import type { EyesOption, EyesView } from "../../shared/eyes.ts";
import { colorNames } from "../../shared/eyesSets.ts";
import { Avatar } from "../Character.tsx";
import { colors } from "../duel/Booths.tsx";

export const seatStyle = (seat: number) => ({ "--seat": colors[(seat - 1) % colors.length] }) as CSSProperties;

// Kacheln A bis D haben auf Fernseher und Handy dieselbe Farbe. Geht es um Farben, bleiben sie neutral, sonst stünde
// „Rot“ auf einer blauen Fläche.
export const tileOf = (index: number, options: readonly EyesOption[]) =>
  options.some((o) => o.color) ? "plain" : "abcd"[index];

// Ganze Sätze („Der Sonnenschirm hat eine andere Farbe“) brauchen kleinere Schrift.
export const isLong = (option: EyesOption) => option.text.length > 20 || undefined;

export function OptionFace({ option, index }: { option: EyesOption; index: number }) {
  return (
    <>
      <span className="ey-letter">{"ABCD"[index]}</span>
      {option.color && <span className="ey-swatch" style={{ background: colorNames[option.color].hex }} />}
      {option.character !== undefined && <Avatar id={option.character} />}
      <strong>{option.text}</strong>
    </>
  );
}

export const ranking = (game: EyesView) =>
  [...game.seats]
    .sort((a, b) => b.points - a.points || a.seat - b.seat)
    .map((s, _, all) => ({ ...s, place: all.findIndex((o) => o.points === s.points) + 1 }));
