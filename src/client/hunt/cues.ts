// Lampionjagd: Welche Klänge gehören zu einer Ansicht? (Spec 3.7) Reine Funktionen ohne Web Audio, damit Tests prüfen
// können, dass jeder Auslöser aus der Host-Ansicht stammt. Wer den Läufer nicht sieht, hört auch nichts von ihm:
// Seine Schritte gibt es nur in Takten, in denen der Server `runner` sendet.
import { finalSeconds, tps, type HuntHostView, type Zone } from "../../shared/hunt.ts";

export type Cue =
  | { kind: "schlag"; last: boolean } // Countdown im Vorsprung und in den letzten 10 s
  | { kind: "los" | "stern" | "sternfang" | "sternende" | "fehlsprung" | "wand" | "boing" | "endspurt" | "sprung" }
  | { kind: "hier"; slot: number }
  | { kind: "zone"; zone: Zone }
  | { kind: "schritt"; slot: number }
  | { kind: "laeuferschritt" }
  | { kind: "gefangen" | "entkommen" };

export const bpmCalm = 112,
  bpmFinal = 140;

// Musik und Trommeln: Phase, Uhr, Stern und die Meterzahlen, die ohnehin am Fernseher stehen.
export function mood(g: HuntHostView) {
  const playing = g.phase === "chase" && !g.paused;
  const near = playing ? Math.min(99, ...(g.meters ?? []).map((m) => m.m)) : 99;
  return {
    playing,
    star: playing && g.star.state === "held",
    bpm: g.phase === "chase" && g.seconds <= finalSeconds ? bpmFinal : bpmCalm,
    toms: near <= 8 ? (9 - near) / 8 : 0, // 0 = still … 1 = ganz nah
  };
}

const period = (speed: number) => Math.max(4, Math.round((1.1 * tps) / speed)); // Takte je Schritt

// Klänge beim Übergang von `prev` zu `g`. Ereignisse bleiben 3 s in der Liste, spielen aber nur beim ersten Auftauchen.
export function cues(prev: HuntHostView | undefined, g: HuntHostView): Cue[] {
  const out: Cue[] = [];
  // Erste Ansicht (auch nach dem Neuladen): nichts nachholen.
  if (!prev || prev.id !== g.id || prev.round !== g.round) return out;
  const slot = (seat?: number) => g.chasers.find((c) => c.seat === seat)?.slot ?? 0;
  for (const e of g.events) {
    if (prev.events.some((p) => p.id === e.id)) continue;
    if (e.kind === "hier") out.push({ kind: "hier", slot: slot(e.seat) });
    else if (e.kind === "zone") e.zone && out.push({ kind: "zone", zone: e.zone });
    else if (e.kind === "abprall") out.push({ kind: "boing" });
    else out.push({ kind: e.kind });
  }
  if (g.outcome && !prev.outcome && g.outcome !== "aborted") out.push({ kind: g.outcome });
  if (g.paused) return out;
  if (g.seconds !== prev.seconds && ((g.phase === "brief" && g.seconds <= 3) || (g.phase === "chase" && g.seconds <= 10)))
    out.push({ kind: "schlag", last: g.seconds <= 3 });
  if (g.phase !== "chase" || g.tick === prev.tick) return out;
  for (const c of g.chasers) {
    const before = prev.chasers.find((x) => x.seat === c.seat);
    if (c.pose === "leap" && before?.pose !== "leap") out.push({ kind: "sprung" });
    if (c.online && c.pose === "run" && c.speed > 0.8 && (g.tick + c.slot * 2) % period(c.speed) === 0)
      out.push({ kind: "schritt", slot: c.slot });
  }
  if (g.runner && g.runner.speed > 0.8 && g.tick % period(g.runner.speed) === 0) out.push({ kind: "laeuferschritt" });
  return out;
}
