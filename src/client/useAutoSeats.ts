import { useEffect } from "react";

// Vorphase am TV: Passen alle an den Tisch, gibt es nichts auszuwählen. Dann sitzen automatisch alle Verbundenen, damit
// weder ein getrenntes Handy den Start blockiert noch jemand nach einem Moduswechsel übrig bleibt.
// Ergebnis: true, wenn mehr Leute da sind als Plätze und der Host selbst wählen muss.
export function useAutoSeats(
  candidates: readonly { seat: number; online: boolean }[],
  seats: readonly number[],
  { min, max }: { min: number; max: number },
  online: boolean,
  assign: (seats: number[]) => void,
) {
  const crowded = candidates.length > max;
  const present = candidates.filter((c) => c.online).map((c) => c.seat);
  const wanted = present.join();
  const stale = online && !crowded && present.length >= min && wanted !== seats.join();
  useEffect(() => {
    if (stale) assign(present);
  }, [stale, wanted]);
  return crowded;
}
