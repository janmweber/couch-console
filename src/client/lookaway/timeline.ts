// Look Away: Abschnitte einer Phase als reine Funktion der Zeit, gleich für Fernseher und Handy (Spec 5.2 und 5.3).
import { useEffect, useRef, useState } from "react";
import { beatMs, chooseMs, foldAt, hitAt, leadOf, type LookPhase, type LookView } from "../../shared/lookaway.ts";

// choose: lead (Auftakt), pick, one, two, late (am Handy vorbei, der Server wartet noch auf langsames WLAN)
// reveal: snap (Köpfe), hit (Erwischte), fold (Boxen klappen) · sonst: rest
export type Beat = "lead" | "pick" | "one" | "two" | "late" | "snap" | "hit" | "fold" | "rest";

export function beatsOf(phase: LookPhase, takt: number): { at: number; beat: Beat }[] {
  if (phase === "choose") {
    const lead = leadOf(takt);
    return [
      { at: 0, beat: "lead" },
      { at: lead, beat: "pick" },
      { at: lead + beatMs, beat: "one" },
      { at: lead + 2 * beatMs, beat: "two" },
      { at: lead + chooseMs, beat: "late" },
    ];
  }
  if (phase === "reveal")
    return [
      { at: 0, beat: "snap" },
      { at: hitAt, beat: "hit" },
      { at: foldAt, beat: "fold" },
    ];
  return [{ at: 0, beat: "rest" }];
}

const driftMs = 120; // kleinere Abweichungen kommen vom WLAN und verschieben die Uhr nicht

// Aktueller Abschnitt. Die Uhr setzt je Schritt einmal auf `elapsed` auf und läuft dann lokal weiter.
export function useBeat(game: LookView, online: boolean): Beat {
  const { phase, takt, step, paused, elapsed } = game;
  const clock = useRef<{ game?: LookView; step: number; halted: boolean; start: number }>({ step: -1, halted: false, start: 0 });
  const [ticks, tick] = useState(0);
  const c = clock.current;
  if (c.game !== game) {
    const start = performance.now() - elapsed;
    const halted = !!paused;
    if (c.step !== step || c.halted !== halted || halted || Math.abs(start - c.start) > driftMs) c.start = start;
    Object.assign(c, { game, step, halted });
  }
  const spent = paused ? elapsed : performance.now() - c.start;
  const beats = beatsOf(phase, takt);
  const index = Math.max(0, beats.filter((b) => b.at <= spent).length - 1);
  const next = beats[index + 1]?.at;
  useEffect(() => {
    if (next === undefined || paused || !online) return;
    const id = setTimeout(() => tick((n) => n + 1), Math.max(0, clock.current.start + next - performance.now()) + 2);
    return () => clearTimeout(id);
  }, [game, next, paused, online, ticks]);
  return beats[index].beat;
}
