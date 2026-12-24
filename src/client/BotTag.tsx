import { createContext, useContext } from "react";

// Plätze der Bots aus `view.bots`, gesetzt in main.tsx.
export const BotSeats = createContext<readonly number[]>([]);

// Kleines Kennzeichen neben dem Namen; bei Menschen bleibt es leer.
export function BotTag({ seat }: { seat: number }) {
  if (!useContext(BotSeats).includes(seat)) return null;
  return (
    <span className="bot-tag" role="img" aria-label="Bot">
      BOT
    </span>
  );
}
