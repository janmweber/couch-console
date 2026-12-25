export const categories = [
  "Geografie",
  "Tierwelt",
  "Wissenschaft",
  "Kultur",
  "Sport",
  "Küche",
] as const;
export type Category = (typeof categories)[number];
import type { HuntCommand, HuntView } from "./hunt.ts";
import type { BombAction, BombMove, BombView } from "./bomb.ts";
import type { HeistCommand, HeistView } from "./heist.ts";
import type { MansionCommand, MansionView } from "./mansion.ts";
import type { CahAction, CahView } from "./cah.ts";
import type { KniffelAction, KniffelView } from "./kniffel.ts";
import type { DrawAction, DrawView } from "./draw.ts";
import type { EyesAction, EyesView } from "./eyes.ts";
import type { PinAction, PinView } from "./pinpoint.ts";
import type { ScribbleAction, ScribbleView } from "./scribble.ts";
import type { IceCommand, IceView } from "./ice.ts";
import type { PotatoAction, PotatoView } from "./potato.ts";
import type { PartyAction, PartyView } from "./party.ts";
import type { ScaleAction, ScaleView } from "./scale.ts";
import type { CasinoAction, CasinoView } from "./casino/types.ts";
import type { TavernAction, TavernView } from "./tavern/types.ts";
export const characters = [
  "Fuchs",
  "Panda",
  "Hase",
  "Katze",
  "Koala",
  "Frosch",
  "Bär",
  "Pinguin",
] as const;
export function isCharacter(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < characters.length
  );
}
export type Action =
  | { type: "create" }
  | { type: "join"; character?: number; code: string; name: string }
  | { type: "resume"; token: string };
export type Player = {
  character: number;
  name: string;
  online: boolean;
  seat: number;
  bot?: true;
};
// Tempo der Bots: „fast“ verkürzt nur ihre Denkzeit.
export type BotPace = "normal" | "fast";
export type BotCommand =
  | { type: "add" }
  | { type: "remove"; name?: string } // ohne Name: der letzte Bot
  | { type: "pace"; pace: BotPace };
export type View = {
  bomb?: BombView;
  heist?: HeistView;
  mansion?: MansionView;
  hunt?: HuntView;
  code: string;
  bots?: number[]; // Plätze der Bots, fehlt ohne Bots
  duel?: DuelState;
  quiz?: QuizState;
  tavern?: TavernView;
  cah?: CahView;
  kniffel?: KniffelView;
  scale?: ScaleView;
  casino?: CasinoView;
  draw?: DrawView;
  scribble?: ScribbleView;
  ice?: IceView;
  eyes?: EyesView;
  potato?: PotatoView;
  pinpoint?: PinView;
  party?: PartyView;
} & (
  | {
      role: "host";
      link: string;
      alternatives?: string[];
      players: Player[];
      botPace?: BotPace; // fehlt, wenn Bots abgeschaltet sind
    }
  | { role: "player"; player: Player; count: number }
);
export type Reply = { error: string } | { token: string; view: View };
export interface ClientEvents {
  hunt: (id: string, round: number, cmd: HuntCommand) => void;
  // Stick der Lampionjagd: volatile, höchstens 20 Hz. x nach rechts, y nach unten.
  huntStick: (id: string, round: number, x: number, y: number) => void;
  character: (value: number) => void;
  start: (
    previousId: string | null,
    kind?: "hunt" | "estimate" | "quiz" | "duel" | "bomb" | "tavern" | "heist" | "ghost-mansion" | "cah" | "kniffel" | "scale-guess" | "casino" | "draw" | "scribble" | "ice" | "eyes" | "potato" | "pinpoint" | "party" | "lobby",
  ) => void;
  // Nur Host, nur in der Vorphase von Quizduell, Schätzspiel, Reaktionsduell und Bombe.
  quiz: (id: string, action: QuizAction) => void;
  duel: (id: string, action: DuelAction) => void;
  bomb: (id: string, action: BombAction) => void;
  // Nur Host: laufendes Spiel (Spiel-ID) vorzeitig beenden, zurück zur Spielauswahl.
  leave: (id: string) => void;
  // Nur Host. Bots kommen und gehen nur ohne laufendes Spiel.
  bot: (cmd: BotCommand) => void;
  defuse: (id: string, stage: number, move: BombMove) => void;
  heist: (id: string, round: number, cmd: HeistCommand) => void;
  mansion: (id: string, round: number, cmd: MansionCommand) => void;
  // Stick der Spukvilla: volatile, höchstens 20 Hz. x nach rechts, y nach unten (Handy oben = Norden = −z).
  mansionStick: (id: string, round: number, x: number, y: number) => void;
  tavern: (id: string, turn: number, action: TavernAction) => void;
  cah: (id: string, step: number, action: CahAction) => void;
  kniffel: (id: string, step: number, action: KniffelAction) => void;
  scale: (id: string, step: number, action: ScaleAction) => void;
  casino: (id: string, step: number, action: CasinoAction) => void;
  draw: (id: string, step: number, action: DrawAction) => void;
  eyes: (id: string, step: number, action: EyesAction) => void;
  potato: (id: string, step: number, action: PotatoAction) => void;
  pinpoint: (id: string, step: number, action: PinAction) => void;
  party: (id: string, step: number, action: PartyAction) => void;
  // Uhrenabgleich für Punktlandung: antwortet nur mit der Serverzeit in ms.
  pinpointSync: (id: string, reply: (now: number) => void) => void;
  scribble: (id: string, step: number, action: ScribbleAction) => void;
  ice: (id: string, round: number, cmd: IceCommand) => void;
  // Stick der Eisschollen-Arena: volatile, höchstens 20 Hz. x nach rechts, y nach unten.
  iceStick: (id: string, round: number, x: number, y: number) => void;
  answer: (id: string, round: number, choice: number) => void;
  press: (id: string, round: number) => void;
  enter: (action: Action, reply: (result: Reply) => void) => void;
}
export interface ServerEvents {
  view: (view: View) => void;
}

export const rounds = 5; // Fragen in Quizduell und Schätzspiel
export const duelRounds: number = 1;
export const duelGrace = 2000; // Reaktionsduell: so lange dürfen die anderen nach dem ersten Treffer noch drücken
export const minPlayers = 2; // Quizduell, Schätzspiel, Reaktionsduell und Bombe
export type DuelState = {
  id: string;
  round: number;
  phase: "setup" | "waiting" | "go" | "result" | "finished";
  scores: { seat: number; name: string; points: number; early: boolean; ms?: number }[]; // ms: eigene Reaktionszeit
  winner?: number;
  elapsedMs?: number; // läuft ab dem Signal, steht ab dem ersten Treffer
};
export type DuelAction = { type: "begin" };

export type QuizState = {
  category?: Category;
  mode: "quiz" | "estimate";
  id: string;
  round: number;
  phase: "setup" | "question" | "reveal" | "finished";
  topics?: readonly Category[]; // nur setup: gewählte Themen, leer heißt gemischt
  question: string;
  options: string[];
  seconds: number;
  choice?: number;
  correct?: number;
  scores: {
    seat: number;
    name: string;
    points: number;
    answered: boolean;
    guess?: number;
    right?: boolean;
  }[];
};
export type QuizAction =
  | { type: "setup"; topics: Category[] } // leer: alle Themen gemischt
  | { type: "begin" };
