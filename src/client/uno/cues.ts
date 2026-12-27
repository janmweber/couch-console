// UNO: Welche Klänge gehören zu einem Übergang der Host-Ansicht? Reine Funktion ohne Web Audio (Spec 5.3).
import type { audioSlots, UnoEvent, UnoView } from "../../shared/uno.ts";
import { drawGapS } from "./motion.ts";

export type Sfx = Exclude<(typeof audioSlots)[number], "music">;
// `shuffle` hat keinen eigenen Dateinamen, es ist immer prozedural.
export type Sound = Sfx | "shuffle";
export type Cue = { sound: Sound; at: number; level?: number }; // at: ms ab jetzt, level: Höhe des Zieh-Stapels

const mostDraws = 8; // mehr Karten klingen nicht einzeln
const dealt = 8; // Klänge beim Austeilen
const byEvent: Partial<Record<UnoEvent["kind"], Sound>> = {
  play: "play",
  jump: "jump",
  skip: "skip",
  reverse: "reverse",
  color: "wild",
  swap: "swap",
  rotate: "swap",
  discard: "play",
  uno: "uno",
  caught: "catch",
  shuffle: "shuffle",
  win: "win",
};

export function unoCues(last: UnoView, now: UnoView): Cue[] {
  if (now.paused) return [];
  const cues: Cue[] = [];
  if (now.phase === "deal" && (last.phase !== "deal" || last.id !== now.id))
    return Array.from({ length: dealt }, (_, i) => ({ sound: "draw", at: 120 + i * 210 }));
  if (last.id !== now.id) return [];

  const seen = last.log.at(-1)?.n ?? 0;
  const fresh = now.log.filter((e) => e.n > seen);
  // Die Ziehkarte klingt beim Ablegen, je höher der Stapel, desto wuchtiger. Genommen wird die Strafe nur noch gezogen.
  const added = now.penalty - last.penalty;
  if (added > 0) cues.push({ sound: added >= 4 ? "plus4" : "plus2", at: 120, level: now.penalty });

  const heard = new Set<Sound>();
  const draw = (amount: number, at: number) => {
    for (let i = 0; i < Math.min(mostDraws, amount); i++) cues.push({ sound: "draw", at: at + i * drawGapS * 1000 });
  };
  for (const { kind, amount = 0 } of fresh) {
    if (kind === "draw" || kind === "caught") draw(amount, kind === "caught" ? 450 : 0);
    if (kind === "penalty") {
      // Ohne offene Strafe davor: gezieltes Ziehen, das hat noch nicht geklungen.
      const aimed = !last.penalty && added <= 0;
      if (aimed) cues.push({ sound: amount >= 4 ? "plus4" : "plus2", at: 0, level: amount });
      draw(amount, aimed ? 350 : 0);
    }
    const sound = byEvent[kind];
    // Jeder Klang höchstens einmal, dicht Aufeinanderfolgendes leicht versetzt.
    if (!sound || heard.has(sound)) continue;
    heard.add(sound);
    cues.push({ sound, at: (heard.size - 1) * 200 });
  }
  // Blockiert endet ohne „fertig“-Ereignis.
  if (now.phase === "finished" && last.phase !== "finished" && now.reason === "blocked") cues.push({ sound: "win", at: 0 });
  return cues;
}
