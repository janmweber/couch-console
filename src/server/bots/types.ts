import type { Badge } from "../../shared/bomb.ts";
import type { BotPace, ClientEvents, View } from "../../shared/protocol.ts";
import type { Rng } from "../tavern/rng.ts";

// Felder der Ansicht, unter denen ein laufendes Spiel steht. Quizduell und Schätzspiel teilen sich `quiz`.
export type GameField =
  | "bomb"
  | "heist"
  | "mansion"
  | "tavern"
  | "cah"
  | "kniffel"
  | "scale"
  | "casino"
  | "draw"
  | "scribble"
  | "ice"
  | "eyes"
  | "potato"
  | "pinpoint"
  | "stopwatch"
  | "blast"
  | "slice"
  | "monopoly"
  | "uno"
  | "flags"
  | "lookaway"
  | "balloon"
  | "party"
  | "hunt"
  | "quiz"
  | "duel";
export type GameOf<F extends GameField> = NonNullable<View[F]>;

// Aktionen, die ein Handy im Spiel senden kann. Raum- und Host-Events fehlen absichtlich: Bots sind nie Host.
export const gameEvents = [
  "hunt",
  "huntStick",
  "answer",
  "heist",
  "mansion",
  "mansionStick",
  "defuse",
  "tavern",
  "cah",
  "kniffel",
  "scale",
  "casino",
  "draw",
  "scribble",
  "ice",
  "iceStick",
  "eyes",
  "potato",
  "pinpoint",
  "stopwatch",
  "blast",
  "slice",
  "monopoly",
  "uno",
  "flags",
  "lookaway",
  "balloon",
  "party",
  "press",
] as const satisfies readonly (keyof ClientEvents)[];
type GameEvent = (typeof gameEvents)[number];
export type GameAction = { [K in GameEvent]: [event: K, ...args: Parameters<ClientEvents[K]>] }[GameEvent];

// Alles, was ein Adapter sieht: fertige Projektionen, nie eine Spielinstanz.
export type BotContext<G, M> = {
  game: G;
  seat: number;
  memory: M; // je Bot und Partie
  rng: Rng;
  pace: BotPace;
  // Fernsehbild, nur in den Spielen aus `tvFields`. Erst beim Zugriff berechnet.
  readonly screen?: G;
  // Bombe: Plaketten aller Plätze. Menschen am Tisch rufen sie sich zu.
  readonly spoken?: ReadonlyMap<number, Badge>;
};

// Hier steht ein Teil der Information für alle nur am Fernseher (Spec 1.4). `party` wegen Bumper Balls als Minispiel.
export const tvFields: ReadonlySet<GameField> = new Set(["bomb", "ice", "hunt", "mansion", "pinpoint", "party"]);

export type BotDelay = "tap" | "think" | "read" | "solve";
// Ein neuer Schlüssel startet die Denkzeit, derselbe Schlüssel lässt sie weiterlaufen.
// Eine Zahl ist eine feste Wartezeit in ms, unabhängig vom Tempo.
export type BotCue = { key: string; delay: BotDelay | number };

// Zug-Spiele: Eine neue Ansicht löst eine Denkzeit aus, danach folgt höchstens eine Aktion.
export type TurnAdapter<G, M = undefined> = {
  memory(): M;
  // Ist gerade etwas zu tun? Wird bei jeder neuen Ansicht gefragt und darf sich höchstens im Gedächtnis etwas merken.
  cue(ctx: BotContext<G, M>): BotCue | undefined;
  // Nach der Denkzeit, mit frischer Ansicht.
  act(ctx: BotContext<G, M>): GameAction | undefined;
};
// Takt-Spiele: alle `every` ms ein Aufruf je Bot, unabhängig von den Ansichten, die der Server verschickt.
export type LiveAdapter<G, M = undefined> = {
  every: number;
  memory(): M;
  act(ctx: BotContext<G, M>): readonly GameAction[]; // z. B. Stick plus Sprung
};
export type BotAdapter<G, M = undefined> = TurnAdapter<G, M> | LiveAdapter<G, M>;
