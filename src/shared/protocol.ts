export const categories = [
  "Geografie",
  "Tierwelt",
  "Wissenschaft",
  "Kultur",
  "Sport",
  "Küche",
] as const;
export type Category = (typeof categories)[number];
import type { MiiConfig } from "./mii.ts";
import type { HuntCommand, HuntView } from "./hunt.ts";
import type { BombAction, BombMove, BombView } from "./bomb.ts";
import type { HeistCommand, HeistView } from "./heist.ts";
import type { MansionCommand, MansionView } from "./mansion.ts";
import type { BlastAction, BlastView } from "./blast.ts";
import type { CahAction, CahView } from "./cah.ts";
import type { KniffelAction, KniffelView } from "./kniffel.ts";
import type { DrawAction, DrawView } from "./draw.ts";
import type { EyesAction, EyesView } from "./eyes.ts";
import type { PinAction, PinView } from "./pinpoint.ts";
import type { SwAction, SwView } from "./stopwatch.ts";
import type { SliceAction, SliceView } from "./slice.ts";
import type { MonopolyAction, MonopolyView } from "./monopoly.ts";
import type { UnoAction, UnoView } from "./uno.ts";
import type { FlagsAction, FlagsView } from "./flags.ts";
import type { LookAction, LookView } from "./lookaway.ts";
import type { BalloonAction, BalloonView } from "./balloon.ts";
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
  | { type: "join"; character?: number; mii?: MiiConfig; code: string; name: string }
  | { type: "resume"; token: string };
export type Player = {
  character: number;
  mii?: MiiConfig;
  name: string;
  online: boolean;
  seat: number;
  bot?: true;
  deputy?: true; // hat die Host-Rechte: steuert den Raum vom Handy aus
};
// Tempo der Bots: „fast“ verkürzt nur ihre Denkzeit.
export type BotPace = "normal" | "fast";
export type BotCommand =
  | { type: "add" }
  | { type: "remove"; name?: string } // ohne Name: der letzte Bot
  | { type: "pace"; pace: BotPace };
// Ein Mitspieler, wie ihn Fernseher oder Handy gerade zeigen. Der Name schützt vor einem Platz, der inzwischen
// jemand anderem gehört.
export type Who = { seat: number; name: string };
export type SoundLevels = { volume: number; muted: boolean; musicVolume: number; musicMuted: boolean };

// Events, die nur dem Host zustehen. Das Handy mit den Host-Rechten schickt sie als `remote`.
export const hostEvents = ["start", "leave", "bot", "kick", "deputy", "quiz", "duel", "bomb"] as const;
type OrderEvent =
  | (typeof hostEvents)[number]
  | "sound"
  | "hunt"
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
  | "flags"
  | "lookaway"
  | "balloon"
  | "party"
  | "monopoly"
  | "uno";
export type HostOrder = { [K in OrderEvent]: [event: K, ...args: Parameters<ClientEvents[K]>] }[OrderEvent];

// Steuerung des laufenden Spiels am Handy mit den Host-Rechten: dieselben Knöpfe wie am Fernseher, zusammengestellt
// in `server/desk.ts`.
export type DeskButton = {
  label: string;
  note?: string;
  on?: boolean; // gewählt (Einstellungen)
  off?: boolean; // gesperrt
  ask?: string; // Rückfrage vor dem Ausführen
  order: HostOrder;
};
export type Desk = {
  id: string;
  title: string;
  open?: true; // hier wartet das Spiel auf eine Auswahl: am Handy gleich aufklappen
  groups: { title: string; options: DeskButton[] }[];
  problem?: string; // warum es nicht weitergeht
  main?: DeskButton; // der nächste Schritt
  more: DeskButton[];
  leave: DeskButton;
};
export type Remote = {
  tv: boolean; // Fernseher verbunden
  players: Player[];
  botPace?: BotPace;
  sound?: SoundLevels; // wie am Fernseher eingestellt
  desk?: Desk; // fehlt in der Spielauswahl
};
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
  stopwatch?: SwView;
  blast?: BlastView;
  slice?: SliceView;
  monopoly?: MonopolyView;
  uno?: UnoView;
  flags?: FlagsView;
  lookaway?: LookView;
  balloon?: BalloonView;
  party?: PartyView;
} & (
  | {
      role: "host";
      link: string;
      alternatives?: string[];
      players: Player[];
      botPace?: BotPace; // fehlt, wenn Bots abgeschaltet sind
    }
  | {
      role: "player";
      player: Player;
      count: number;
      remote?: Remote; // nur mit Host-Rechten
      miis?: Partial<Record<number, MiiConfig>>; // bereits sichtbare Mitspieler im Spiel
    }
);
export type Reply = { error: string } | { token: string; view: View };
export type AvatarReply = { ok: true } | { error: string; retryAfterMs?: number };
export interface ClientEvents {
  hunt: (id: string, round: number, cmd: HuntCommand) => void;
  // Stick der Lampionjagd: volatile, höchstens 20 Hz. x nach rechts, y nach unten.
  huntStick: (id: string, round: number, x: number, y: number) => void;
  character: (value: number, reply?: (result: AvatarReply) => void) => void;
  mii: (value: MiiConfig, reply?: (result: AvatarReply) => void) => void;
  start: (
    previousId: string | null,
    kind?: "hunt" | "estimate" | "quiz" | "duel" | "bomb" | "tavern" | "heist" | "ghost-mansion" | "cah" | "kniffel" | "scale-guess" | "casino" | "draw" | "scribble" | "ice" | "eyes" | "potato" | "pinpoint" | "stopwatch" | "blast" | "slice" | "flags" | "lookaway" | "balloon" | "party" | "monopoly" | "uno" | "lobby",
  ) => void;
  // Nur Host, nur in der Vorphase von Quizduell, Schätzspiel, Reaktionsduell und Bombe.
  quiz: (id: string, action: QuizAction) => void;
  duel: (id: string, action: DuelAction) => void;
  bomb: (id: string, action: BombAction) => void;
  // Nur Host: laufendes Spiel (Spiel-ID) vorzeitig beenden, zurück zur Spielauswahl.
  leave: (id: string) => void;
  // Nur Host. Bots kommen und gehen nur ohne laufendes Spiel.
  bot: (cmd: BotCommand) => void;
  // Nur Host, nur ohne laufendes Spiel: jemanden aus dem Raum entfernen.
  kick: (who: Who) => void;
  // Nur Host: Host-Rechte an ein Handy geben, null nimmt sie zurück. Höchstens eines hat sie.
  deputy: (who: Who | null) => void;
  // Vom Fernseher: seine Lautstärke. Als `remote`: Der Fernseher soll sie so einstellen.
  sound: (levels: SoundLevels) => void;
  // Nur das Handy mit den Host-Rechten: Der Server führt den Befehl aus, als käme er vom Fernseher.
  remote: (order: HostOrder) => void;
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
  blast: (id: string, step: number, action: BlastAction) => void;
  slice: (id: string, step: number, action: SliceAction) => void;
  monopoly: (id: string, step: number, action: MonopolyAction) => void;
  uno: (id: string, step: number, action: UnoAction) => void;
  flags: (id: string, step: number, action: FlagsAction) => void;
  lookaway: (id: string, step: number, action: LookAction) => void;
  party: (id: string, step: number, action: PartyAction) => void;
  // Uhrenabgleich für Punktlandung: antwortet nur mit der Serverzeit in ms.
  pinpointSync: (id: string, reply: (now: number) => void) => void;
  stopwatch: (id: string, step: number, action: SwAction) => void;
  // Dasselbe für die Blinde Stoppuhr.
  stopwatchSync: (id: string, reply: (now: number) => void) => void;
  balloon: (id: string, step: number, action: BalloonAction) => void;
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
  kicked: () => void; // der Host hat dieses Handy entfernt, die Sitzung ist gelöscht
  sound: (levels: SoundLevels) => void; // nur an den Fernseher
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
