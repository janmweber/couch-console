import { type CSSProperties } from "react";
import type { DrawView } from "../../shared/draw.ts";
import { Avatar } from "../Character.tsx";
import { text as i18n } from "./i18n.ts";
import { seatColor } from "./util.ts";
import { BotTag } from "../BotTag.tsx";

export const hue = (seat: number) => ({ "--hue": seatColor(seat) }) as CSSProperties;

// Platz in der Rangliste; bei Gleichstand geteilt.
export const rankOf = (game: DrawView, points: number) =>
  1 + game.seats.filter((p) => p.points > points).length;
export const ranked = (game: DrawView) => [...game.seats].sort((a, b) => b.points - a.points);

// Rangliste für Endstand und Handy. In `draw` zeigt sie zusätzlich, wer fertig ist: Das ist öffentlich.
export function Ranks({ game, seats = ranked(game) }: { game: DrawView; seats?: DrawView["seats"] }) {
  const t = i18n(game.lang);
  if (!seats.length) return null;
  return (
    <ol className="draw-ranks" aria-label={t.standings}>
      {seats.map((p) => (
        <li key={p.seat} className={p.online ? "" : "off"} style={hue(p.seat)}>
          <span className="draw-place">{rankOf(game, p.points)}.</span>
          <Avatar id={p.character} seat={p.seat} />
          <span className="draw-name">
            {p.name}
            <BotTag seat={p.seat} />
          </span>
          {(!p.online || p.drawn) && (
            <span className="draw-mark">{p.online ? "✓ " + t.done : t.offline}</span>
          )}
          <strong>{p.points}</strong>
        </li>
      ))}
    </ol>
  );
}
