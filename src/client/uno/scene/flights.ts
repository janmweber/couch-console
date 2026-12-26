// UNO: welche Karten gerade fliegen. Alles entsteht aus Unterschieden zwischen zwei Ansichten, nie beim ersten Bild.
import type { UnoEvent, UnoView } from "../../../shared/uno.ts";
import { clamp01, drawGapS, drawS, playS } from "../motion.ts";

const most = 12; // so viele Karten fliegen beim Ziehen höchstens einzeln

export function createFlights(first: UnoView) {
  let heard = first.log.at(-1)?.n ?? 0;
  let laid = first.top?.n ?? 0;
  const plays = new Map<number, { seat?: number; start: number }>(); // je Ablagenummer
  let draws: { seat: number; start: number }[] = [];
  return {
    // Übernimmt eine neue Ansicht und liefert die neuen Ereignisse.
    read({ log, discard, top }: UnoView, time: number, moving: boolean): UnoEvent[] {
      const fresh = log.filter((event) => event.n > heard);
      heard = log.at(-1)?.n ?? heard;
      for (const { n } of discard) if (n > laid && moving) plays.set(n, { seat: top?.seat, start: time });
      laid = top?.n ?? laid;
      for (const [n, { start }] of plays) if (time - start > 2) plays.delete(n);
      draws = draws.filter((d) => time - d.start < drawS);
      if (moving)
        for (const { kind, seat, amount = 0 } of fresh)
          if (kind === "draw" || kind === "penalty" || kind === "caught")
            for (let i = 0; i < Math.min(most, amount); i++) draws.push({ seat, start: time + i * drawGapS });
      return fresh;
    },
    // Fortschritt einer abgelegten Karte, `since` zählt ab der Landung weiter.
    play(n: number, time: number) {
      const flight = plays.get(n);
      return flight && { seat: flight.seat, p: clamp01((time - flight.start) / playS), since: time - flight.start - playS };
    },
    drawing: (time: number) =>
      draws.filter((d) => time >= d.start && time < d.start + drawS).map((d) => ({ seat: d.seat, p: (time - d.start) / drawS })),
    // Karten, die der Server schon zur Hand zählt, die aber noch unterwegs sind
    pending: (seat: number, time: number) => draws.filter((d) => d.seat === seat && time < d.start + drawS).length,
  };
}
