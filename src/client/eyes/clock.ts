import { useEffect, useRef, useState } from "react";
import type { EyesView } from "../../shared/eyes.ts";

const drift = 400; // ab dieser Abweichung zählt der Wert des Servers, sonst ruckte die Anzeige

// Läuft zwischen zwei Ansichten lokal weiter und steht, wenn auch der Server anhält.
export function createClock() {
  let key = "";
  let base = 0;
  let at = 0;
  let halted = false;
  const now = () => base + (halted ? 0 : performance.now() - at);
  return {
    now,
    set(next: string, elapsed: number, stop: boolean) {
      if (next === key && stop === halted && Math.abs(now() - elapsed) < drift) return;
      key = next;
      base = elapsed;
      at = performance.now();
      halted = stop;
    },
  };
}
export type Clock = ReturnType<typeof createClock>;

// Restzeit der Antwortphase in ms.
export function useLeft(game: EyesView, online: boolean): number | undefined {
  const [clock] = useState(createClock);
  const seen = useRef<EyesView>(undefined);
  const { clock: given } = game;
  if (given && (seen.current !== game || !online)) {
    clock.set(String(game.step), online ? given.total - given.left : clock.now(), !!game.paused || !online);
    seen.current = game;
  }
  const running = !!given && !game.paused && online;
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [running]);
  return given && Math.max(0, given.total - clock.now());
}
