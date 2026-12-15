// Boxkampf: gemeinsame Typen, Regelkonstanten und Eingabeprüfung für Server, TV und Handy.
export type PunchKind = "jab" | "hook" | "upper";
export type Hand = "left" | "right";
export type Zone = "head" | "body";
export type Lean = -1 | 0 | 1;
export type AiLevel = "easy" | "normal" | "hard";

export type BoxMove =
  | { t: "ready" }
  | { t: "punch"; hand: Hand; kind: PunchKind; zone: Zone }
  | { t: "guard"; on: boolean }
  | { t: "lean"; dir: Lean }
  | { t: "getup" }
  | { t: "cheer"; kind: "cheer" | "boo" | "bell" };

export type BoxingOptions = {
  rounds: 1 | 2 | 3; // Einzelkampf bzw. Turnierfinale
  prelimRounds: 1 | 2 | 3; // Turnier-Vorrunden und King of the Ring
  seconds: 60 | 90 | 120;
  ai: AiLevel; // nur bei einem Spieler
  multi: "cup" | "king"; // nur ab drei Spielern
};
export type BoxingCommand = "begin" | "pause" | "resume" | "skip" | "forfeit";

export const defaultOptions: BoxingOptions = {
  rounds: 3,
  prelimRounds: 1,
  seconds: 90,
  ai: "normal",
  multi: "cup",
};
export const aiNames: Record<AiLevel, string> = {
  easy: "Leicht",
  normal: "Normal",
  hard: "Schwer",
};
export const punchNames: Record<PunchKind, string> = {
  jab: "Gerade",
  hook: "Haken",
  upper: "Uppercut",
};

// Ausholen (Start → Impact), Erholung (Impact → Ende), Ausdauerkosten, Grundschaden,
// Taumeln bei Kopftreffer und Ausdauerabzug bei Körpertreffer.
export const timing: Record<
  PunchKind,
  {
    windup: number;
    recovery: number;
    cost: number;
    damage: number;
    stun: number;
    drain: number;
  }
> = {
  jab: { windup: 160, recovery: 220, cost: 6, damage: 5, stun: 120, drain: 8 },
  hook: { windup: 260, recovery: 320, cost: 10, damage: 9, stun: 250, drain: 12 },
  upper: { windup: 380, recovery: 420, cost: 16, damage: 14, stun: 400, drain: 16 },
};

// Wirkung gegen eine wirksame Deckung. `through`: zählt als Treffer (umgeht/durchbricht).
export const blockTable: Record<
  PunchKind,
  Record<
    Zone,
    { factor: number; meter: number; flat?: number; recoil?: number; through?: boolean }
  >
> = {
  jab: {
    head: { factor: 0, flat: 1, meter: 10, recoil: 100 },
    body: { factor: 0.4, meter: 25 },
  },
  hook: {
    head: { factor: 0.7, meter: 15, through: true },
    body: { factor: 0.4, meter: 35 },
  },
  upper: {
    head: { factor: 1.2, meter: 50, through: true },
    body: { factor: 0.6, meter: 50 },
  },
};

export const guardDelay = 80;
export const leanDelay = 90;
export const comboGap = 60;
export const bufferMs = 120;
export const bodyFactor = 0.6;
export const grazeFactor = 0.5;
export const tiredBelow = 25;
export const tiredWindup = 1.35;
export const tiredRecovery = 1.3;
export const tiredDamage = 0.6;
export const tiredMeter = 1.5;
export const regenPerSecond = 22;
export const regenDelay = 400;
export const guardRegenFactor = 0.5;
export const meterRegen = 15;
export const meterRegenGuard = 5;
export const gassedMs = 800;
export const spamLimit = 6;
export const spamCost = 4;
export const roundBonus = 15;
export const knockdownPenalty = 10;
export const phaseMs = {
  brief: 30000,
  intro: 4000,
  roundEnd: 8000,
  decision: 4000,
  result: 5000,
};
export const resumeMs = 3000;
export const forfeitMs = 45000;

export type Phase =
  | "brief"
  | "intro"
  | "fight"
  | "knockdown"
  | "roundEnd"
  | "decision"
  | "result"
  | "between"
  | "finished";

export type ActionView = {
  kind: PunchKind;
  hand: Hand;
  zone: Zone;
  start: number;
  impact: number;
  end: number;
};
export type FighterView = {
  seat: number; // -1 = KI
  name: string;
  character: number;
  online: boolean;
  ready: boolean;
  hp: number;
  stamina: number;
  guardMeter: number;
  guard: boolean;
  lean: Lean;
  action?: ActionView;
  stun: number; // Kampfuhr-Zeit, bis zu der der Boxer taumelt
  tired: boolean;
  rounds: number; // gewonnene Runden
  stats: { thrown: number; landed: number; counters: number; damage: number };
};
// `corner` ist die betroffene Ecke: bei hit/block/dodge der Verteidiger.
export type BoxEvent = {
  seq: number;
  at: number;
  kind: "hit" | "block" | "dodge" | "gassed" | "ko" | "bell" | "forfeit";
  corner: 0 | 1;
  punch?: PunchKind;
  hand?: Hand;
  zone?: Zone;
  damage?: number;
  graze?: boolean;
};
export type Outcome = {
  winner?: 0 | 1;
  method: "ko" | "points" | "draw" | "forfeit" | "aborted";
};
export type BoxingView = {
  id: string;
  bout: number;
  mode: "ai" | "duel" | "cup" | "king";
  phase: Phase;
  paused?: {
    reason: "offline" | "host";
    seat?: number;
    since: number;
    forfeitIn?: number; // Sekunden bis zur Aufgabewertung
    resumeIn?: number; // Sekunden bis zur Fortsetzung
  };
  now: number; // Kampfuhr beim Senden
  options: BoxingOptions;
  round: number;
  endsAt?: number; // Rundenuhr (Kampfuhr-Zeit)
  until?: number; // Ende der aktuellen Zwischenphase (Kampfuhr-Zeit)
  corners: [FighterView, FighterView];
  events: BoxEvent[];
  cards: (0 | 1 | -1)[]; // Rundensieger, -1 = geteilt
  outcome?: Outcome;
  bracket?: { rounds: { a?: number; b?: number; winner?: number }[][] };
  queue?: number[];
  streak?: { seat: number; wins: number };
  standings: { seat: number; name: string; character: number; wins: number }[];
  hype: [number, number]; // nur Optik, ohne Spieleffekt
  you?: {
    role: "fighter" | "spectator" | "waiting";
    corner?: 0 | 1;
    ready?: boolean;
    cheerAt?: number;
  };
};

const own = (o: object, keys: string[]) =>
  Object.keys(o).length === keys.length &&
  keys.every((k) => Object.hasOwn(o, k));

// Prüft eine untrusted Eingabe vollständig (keine zusätzlichen Felder).
export function isMove(value: unknown): value is BoxMove {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const m = value as Record<string, unknown>;
  switch (m.t) {
    case "ready":
    case "getup":
      return own(m, ["t"]);
    case "punch":
      return (
        own(m, ["t", "hand", "kind", "zone"]) &&
        (m.hand === "left" || m.hand === "right") &&
        (m.kind === "jab" || m.kind === "hook" || m.kind === "upper") &&
        (m.zone === "head" || m.zone === "body")
      );
    case "guard":
      return own(m, ["t", "on"]) && typeof m.on === "boolean";
    case "lean":
      return own(m, ["t", "dir"]) && (m.dir === -1 || m.dir === 0 || m.dir === 1);
    case "cheer":
      return (
        own(m, ["t", "kind"]) &&
        (m.kind === "cheer" || m.kind === "boo" || m.kind === "bell")
      );
  }
  return false;
}

export function isOptions(value: unknown): value is BoxingOptions {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const o = value as Record<string, unknown>;
  return (
    own(o, ["rounds", "prelimRounds", "seconds", "ai", "multi"]) &&
    [1, 2, 3].includes(o.rounds as number) &&
    [1, 2, 3].includes(o.prelimRounds as number) &&
    [60, 90, 120].includes(o.seconds as number) &&
    (o.ai === "easy" || o.ai === "normal" || o.ai === "hard") &&
    (o.multi === "cup" || o.multi === "king")
  );
}
