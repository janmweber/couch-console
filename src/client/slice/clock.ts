// Perfect Slice: Der Server schickt die Zeit nur bei Änderungen, dazwischen läuft sie hier weiter. Sie steht, wenn auch
// der Server anhält oder die Verbindung fehlt.
import { useEffect, useRef, useState } from "react";
import type { SliceView } from "../../shared/slice.ts";
import { createClock } from "../eyes/clock.ts";

// `elapsed`: ms seit Beginn der Phase, `left`: Restzeit in countdown und cut, `now`: dieselbe Uhr für jedes Einzelbild.
export function useTime(game: SliceView, online: boolean): { elapsed: number; left?: number; now: () => number } {
  const [clock] = useState(createClock);
  const seen = useRef<SliceView>(undefined);
  const { clock: given } = game;
  const start = given ? given.total - given.left : game.elapsed;
  if (start !== undefined && (seen.current !== game || !online)) {
    clock.set(String(game.step), online ? start : clock.now(), !!game.paused || !online);
    seen.current = game;
  }
  const running = start !== undefined && !game.paused && online;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);
  const elapsed = start === undefined ? 0 : clock.now();
  return { elapsed, left: given && Math.max(0, given.total - elapsed), now: clock.now };
}
