// UNO: welche Karten gerade fliegen. Alles entsteht aus Unterschieden zwischen zwei Ansichten, nie beim ersten Bild.
import { nextSeat, type UnoEvent, type UnoView } from "../../../shared/uno.ts";
import { clamp01, drawGapS, drawS, playS, swapS } from "../motion.ts";

const most = 12; // so viele Karten fliegen beim Ziehen höchstens einzeln

export function createFlights(first: UnoView) {
  let heard = first.log.at(-1)?.n ?? 0;
  let laid = first.top?.n ?? 0;
  const plays = new Map<number, { seat?: number; start: number }>(); // je Ablagenummer
  let draws: { seat: number; start: number }[] = [];
  // Wandernde Fächer. `high`: wie hoch der Bogen ist, damit sich zwei beim Tauschen nicht durchdringen.
  let hands: { from: number; to: number; count: number; start: number; high: number }[] = [];
  return {
    // Übernimmt eine neue Ansicht und liefert die neuen Ereignisse.
    read({ log, discard, top, seats, direction }: UnoView, time: number, moving: boolean): UnoEvent[] {
      const fresh = log.filter((event) => event.n > heard);
      heard = log.at(-1)?.n ?? heard;
      for (const { n } of discard) if (n > laid && moving) plays.set(n, { seat: top?.seat, start: time });
      laid = top?.n ?? laid;
      for (const [n, { start }] of plays) if (time - start > 2) plays.delete(n);
      draws = draws.filter((d) => time - d.start < drawS);
      hands = hands.filter((h) => time - h.start < swapS);
      // Gewandert ist, was die Zielperson jetzt hält.
      const send = (from: number, to: number, high: number) =>
        hands.push({ from, to, count: seats.find((s) => s.seat === to)?.handCount ?? 0, start: time, high });
      if (moving)
        for (const { kind, seat, other } of fresh)
          if (kind === "swap" && other !== undefined) {
            send(seat, other, 1.5);
            send(other, seat, 0.7);
          } else if (kind === "rotate") {
            const order = seats.map((s) => s.seat);
            for (const from of order) send(from, nextSeat(order, from, direction), 0.9);
          }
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
    carried: (time: number) =>
      hands.filter((h) => time - h.start < swapS).map((h) => ({ ...h, p: (time - h.start) / swapS })),
    // Karten, die der Server schon zur Hand zählt, die aber noch unterwegs sind
    pending: (seat: number, time: number) => draws.filter((d) => d.seat === seat && time < d.start + drawS).length,
  };
}
