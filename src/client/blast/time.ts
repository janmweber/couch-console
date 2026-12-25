// Uhr der laufenden Phase: rechnet zwischen zwei Ansichten weiter und steht in der Pause und ohne Verbindung.
import { useEffect, useRef, useState } from "react";
import type { BlastView } from "../../shared/blast.ts";
import { createClock, type Clock } from "../eyes/clock.ts";

export function useClock(game: BlastView, online: boolean): Clock {
  const [clock] = useState(createClock);
  const seen = useRef<BlastView>(undefined);
  if (seen.current !== game || !online) {
    clock.set(String(game.step), online ? game.elapsed : clock.now(), !!game.paused || !online);
    seen.current = game;
  }
  return clock;
}

// Restzeit des Zugs in ms, sonst undefined. Zeichnet zehnmal je Sekunde neu.
export function useLeft(game: BlastView, clock: Clock, online: boolean): number | undefined {
  const picking = game.phase === "pick";
  const running = picking && !game.paused && online;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);
  return picking && game.limit !== undefined ? Math.max(0, game.limit - clock.now()) : undefined;
}
