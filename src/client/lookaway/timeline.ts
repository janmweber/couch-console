// Look Away: Abschnitte einer Phase als reine Funktion der Zeit, gleich für Fernseher und Handy (Spec 5.2 und 5.3).
import { useCallback, useEffect, useRef, useState } from "react";
import { beatMs, chooseMs, dirs, foldAt, hitAt, leadOf, openCount, type LookPhase, type LookView } from "../../shared/lookaway.ts";
import { ease, mix } from "../pinpoint/stage/craft.ts";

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

// --- Licht am Fernseher, gezeichnet in Lights.tsx (Spec 5.4) ---
// Wohin ein Scheinwerfer zeigt: auf die Bühne, in die Kulisse über seiner Lampe oder auf die Box eines Platzes.
export type Spot = "stage" | "wings" | number;
export type Beam = { from: Spot; to: Spot; move: number; red: number }; // move 0…1: Weg von `from` nach `to`

const swingMs = 700; // im Auftakt zur Bühne
const strikeMs = 280; // bei Treffern zu den Boxen

export function beamsOf({ phase, look, catcher }: LookView, time: number): Beam[] {
  if (phase === "reveal") {
    // Bis zu den Treffern bleibt es bei zwei Lichtern, sonst verriete ihre Zahl das Ergebnis schon bei „3!“.
    const caught = (time >= hitAt && look?.seats.filter((l) => l.caught).map((l) => l.seat)) || [];
    const move = caught.length ? ease((time - hitAt) / strikeMs) : 0;
    return Array.from({ length: Math.max(2, caught.length) }, (_, i) => ({
      from: "stage",
      to: caught.length ? caught[i % caught.length] : "stage",
      move,
      red: move,
    }));
  }
  // Einen neuen Fänger holen beide Lichter aus seiner Box auf die Bühne.
  const beam: Beam = { from: catcher ?? "wings", to: "stage", move: ease(time / swingMs), red: 0 };
  return [beam, beam];
}

// pulse: Nachleuchten des letzten der drei Schläge · warm: Bühnenlicht, sobald Richtungen gesperrt sind
export function glowOf(phase: LookPhase, takt: number, time: number) {
  const lead = leadOf(takt);
  const hits = phase === "choose" ? [lead + beatMs, lead + 2 * beatMs] : phase === "reveal" ? [0] : [];
  const last = hits.filter((at) => at <= time).at(-1);
  const heat = (n: number) => (openCount(n) < dirs.length ? 1 : 0);
  return {
    pulse: last === undefined ? 0 : Math.exp((last - time) / 260),
    warm: phase === "choose" ? mix(heat(takt - 1), heat(takt), ease(time / lead)) : heat(takt),
  };
}

const driftMs = 120; // kleinere Abweichungen kommen vom WLAN und verschieben die Uhr nicht

// Aktueller Abschnitt, dazu `time` für die Zeichenschleife: ms seit Beginn der Phase.
// Die Uhr setzt je Schritt einmal auf `elapsed` auf und läuft dann lokal weiter. In der Pause und ohne Verbindung steht sie.
export function useBeat(game: LookView, online: boolean): { beat: Beat; time: () => number } {
  const { phase, takt, step, paused, elapsed } = game;
  const clock = useRef<{ game?: LookView; step: number; halted: boolean; start: number; held?: number }>({
    step: -1,
    halted: false,
    start: 0,
  });
  const [ticks, tick] = useState(0);
  const c = clock.current;
  if (c.game !== game) {
    const start = performance.now() - elapsed;
    const halted = !!paused;
    if (c.step !== step || c.halted !== halted || halted || Math.abs(start - c.start) > driftMs) c.start = start;
    Object.assign(c, { game, step, halted });
  }
  if (online) c.held = undefined;
  else c.held ??= performance.now() - c.start;
  const time = useCallback(() => {
    const { game, held, start } = clock.current;
    return game?.paused ? game.elapsed : (held ?? performance.now() - start);
  }, []);
  const spent = time();
  const beats = beatsOf(phase, takt);
  const index = Math.max(0, beats.filter((b) => b.at <= spent).length - 1);
  const next = beats[index + 1]?.at;
  useEffect(() => {
    if (next === undefined || paused || !online) return;
    const id = setTimeout(() => tick((n) => n + 1), Math.max(0, clock.current.start + next - performance.now()) + 2);
    return () => clearTimeout(id);
  }, [game, next, paused, online, ticks]);
  return { beat: beats[index].beat, time };
}
