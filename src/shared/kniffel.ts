// Klau-Kniffel (Spec: docs/kniffel-tavern-spec.md): Typen, Konstanten und reine Regeln.
// `options` ist die einzige Wertung: Server, Autopilot, Handy-Vorschau und TV-Block nutzen dasselbe Ergebnis.

export const minSeats = 2;
export const maxSeats = 6;
export const diceCount = 5;
export const maxRolls = 3;

export const rollMs = 1_500; // Würfel rollen
export const entryMs = 1_600; // Eintrag zeigen
export const stealMs = 2_600; // geklaut oder geknackt
export const dudMs = 1_800; // Niete

export const categories = [
  "ones",
  "twos",
  "threes",
  "fours",
  "fives",
  "sixes",
  "three",
  "four",
  "house",
  "small",
  "large",
  "kniffel",
  "chance",
] as const;
export type Category = (typeof categories)[number];

export const categoryNames: Record<Category, string> = {
  ones: "Einser",
  twos: "Zweier",
  threes: "Dreier",
  fours: "Vierer",
  fives: "Fünfer",
  sixes: "Sechser",
  three: "Dreierpasch",
  four: "Viererpasch",
  house: "Full House",
  small: "Kleine Straße",
  large: "Große Straße",
  kniffel: "Kniffel",
  chance: "Chance",
};

// Fixwert-Felder: nach dem Eintragen versiegelt.
export const fixed: Partial<Record<Category, number>> = { house: 25, small: 30, large: 40, kniffel: 50 };

export const clocks = [0, 30, 45] as const;
export const lengths = ["short", "standard"] as const;
export const modes = ["steal", "classic"] as const;
export const playableModes: readonly KniffelMode[] = modes;

// Klassik (Spec 1.5): eigener Block je Spieler, Bonus ab 63 (Kurz: 42) im oberen Teil, Kniffel-Bonus.
export const upperBonus = 35;
export const kniffelBonus = 50;
export const upperNeeded = { standard: 63, short: 42 } as const;
export const classicTurns = { standard: 13, short: 7 } as const;
export const upperCategories: readonly Category[] = categories.slice(0, 6);

// Ausfälle (Spec 1.6): So lange wartet der Server auf den offline gegangenen aktiven Spieler.
export const awayMs = 10_000;

// Reaktionen der Couch (Spec 4.4): Pause je Platz, am Server erzwungen.
export const reactionMs = 2_000;
export const reactionKeep = 8;
export const reactions = ["mies", "glueck", "respekt"] as const;
export type KniffelReaction = (typeof reactions)[number];
export const reactionLabels: Record<KniffelReaction, string> = {
  mies: "Wie mies!",
  glueck: "Nur Glück!",
  respekt: "Respekt!",
};

export type KniffelMode = (typeof modes)[number];
export type KniffelLength = (typeof lengths)[number];
export type KniffelSetup = {
  mode: KniffelMode;
  clock: (typeof clocks)[number];
  length: KniffelLength;
  seats: number[];
};

// Züge je Spieler nach Spielerzahl (Index = Spieler).
const turns: Record<KniffelLength, readonly number[]> = {
  standard: [0, 0, 10, 7, 5, 4, 4],
  short: [0, 0, 7, 5, 4, 3, 3],
};
export const turnsFor = (length: KniffelLength, players: number) =>
  turns[length][Math.max(minSeats, Math.min(maxSeats, players))];
// Züge je Spieler im gewählten Modus.
export const roundsFor = (mode: KniffelMode, length: KniffelLength, players: number) =>
  mode === "classic" ? classicTurns[length] : turnsFor(length, players);
// Grobe Dauer in Minuten bei etwa 20 s je Zug (Kalkulation, keine Messung).
export const minutesFor = (mode: KniffelMode, length: KniffelLength, players: number) =>
  Math.round((roundsFor(mode, length, Math.max(minSeats, players)) * Math.max(minSeats, players) * 20) / 60);

export type Entry = { seat: number; points: number };
export type Sheet = Record<Category, Entry | null>;
export type OptionKind = "free" | "steal" | "crack" | "improve" | "low" | "sealed" | "dud" | "strike" | "taken";
// `from` = bisheriger Besitzer, `old` = dessen Punkte.
export type Option = { points: number; kind: OptionKind; from?: number; old?: number };
export type Options = Record<Category, Option>;

const record = <T>(value: (c: Category) => T) =>
  Object.fromEntries(categories.map((c) => [c, value(c)])) as Record<Category, T>;

export const emptySheet = (): Sheet => record(() => null);

export function score(category: Category, dice: readonly number[]): number {
  const counts = [1, 2, 3, 4, 5, 6].map((n) => dice.filter((d) => d === n).length);
  const sum = dice.reduce((a, b) => a + b, 0);
  const most = Math.max(...counts);
  const run = (length: number) =>
    counts.some((_, i) => i + length <= 6 && counts.slice(i, i + length).every((n) => n > 0));
  switch (category) {
    case "three":
      return most >= 3 ? sum : 0;
    case "four":
      return most >= 4 ? sum : 0;
    case "house":
      // Fünf gleiche zählen auch als Full House.
      return most === 5 || (counts.includes(3) && counts.includes(2)) ? fixed.house! : 0;
    case "small":
      return run(4) ? fixed.small! : 0;
    case "large":
      return run(5) ? fixed.large! : 0;
    case "kniffel":
      return most === 5 ? fixed.kniffel! : 0;
    case "chance":
      return sum;
    default: {
      const face = categories.indexOf(category) + 1;
      return counts[face - 1] * face;
    }
  }
}

export function options(dice: readonly number[], sheet: Sheet, seat: number): Options {
  const five = score("kniffel", dice) > 0;
  return record((c): Option => {
    const points = score(c, dice);
    const entry = sheet[c];
    if (!entry) return { points, kind: points ? "free" : "dud" };
    const owner = { from: entry.seat, old: entry.points };
    if (fixed[c])
      return five && entry.seat !== seat
        ? { points: fixed[c], kind: "crack", ...owner }
        : { points, kind: "sealed", ...owner };
    if (!points) return { points, kind: "dud", ...owner };
    if (points <= entry.points) return { points, kind: "low", ...owner };
    return { points, kind: entry.seat === seat ? "improve" : "steal", ...owner };
  });
}

export const usable = (option: Option) =>
  option.kind === "free" || option.kind === "steal" || option.kind === "crack" || option.kind === "improve";
// Eintragbar: nutzbar, in Klassik zusätzlich Streichen (0 Punkte in einem leeren Feld).
export const enterable = (option: Option) => usable(option) || option.kind === "strike";

// Vorsprungsgewinn eines Eintrags: eigene Punkte plus das, was ein Gegner verliert.
export function gain({ kind, points, old = 0 }: Option) {
  if (kind === "free") return points;
  if (kind === "improve") return points - old;
  if (kind === "steal" || kind === "crack") return points + old;
  return 0;
}

// Bester Eintrag für den Autopiloten; undefined, wenn nur eine Niete bleibt.
export function bestOption(all: Options): Category | undefined {
  let best: Category | undefined;
  for (const c of categories) if (usable(all[c]) && (!best || gain(all[c]) > gain(all[best]))) best = c;
  return best;
}

// ---------- Klassik ----------
export type ClassicSheet = Record<Category, number | null>;
export const emptyClassic = (): ClassicSheet => record(() => null);

// Gleiche Wertung wie `options`, aber nur auf dem eigenen Block: Leere Felder bringen Punkte oder werden gestrichen.
export function classicOptions(dice: readonly number[], sheet: ClassicSheet): Options {
  return record((c): Option => {
    const taken = sheet[c];
    if (taken !== null) return { points: taken, kind: "taken" };
    const points = score(c, dice);
    return { points, kind: points ? "free" : "strike" };
  });
}

// Bester Eintrag für den Autopiloten: meiste Punkte, sonst das erste freie Feld streichen.
export function bestClassic(all: Options): Category | undefined {
  let best: Category | undefined;
  for (const c of categories) if (all[c].kind === "free" && (!best || all[c].points > all[best].points)) best = c;
  return best ?? categories.find((c) => all[c].kind === "strike");
}

// Punkte eines Klassik-Blocks, immer aus dem Block und der Zahl der Kniffel-Boni berechnet.
export function classicTotals(sheet: ClassicSheet, extras: number, length: KniffelLength) {
  const filled = categories.filter((c) => sheet[c] !== null);
  const sum = filled.reduce((total, c) => total + (sheet[c] ?? 0), 0);
  const upper = upperCategories.reduce((total, c) => total + (sheet[c] ?? 0), 0);
  const upperPoints = upper >= upperNeeded[length] ? upperBonus : 0;
  const kniffelPoints = extras * kniffelBonus;
  return {
    points: sum + upperPoints + kniffelPoints,
    fields: filled.length,
    bonus: upperPoints + kniffelPoints,
    upper,
    upperPoints,
    kniffelPoints,
  };
}

// Punkte und Felder eines Platzes, immer aus dem Block berechnet.
export function totals(sheet: Sheet, seat: number) {
  const mine = Object.values(sheet).filter((e) => e?.seat === seat) as Entry[];
  return { points: mine.reduce((sum, e) => sum + e.points, 0), fields: mine.length };
}

export type KniffelAction =
  | { type: "setup"; setup: KniffelSetup }
  | { type: "begin" }
  | { type: "hold"; die: number }
  | { type: "roll" }
  | { type: "enter"; category: Category }
  | { type: "react"; kind: KniffelReaction };

export type KniffelPhase = "setup" | "turn" | "rolling" | "entry" | "finished";
export type KniffelSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  fields: number;
  bonus?: number; // Klassik: Oberteil-Bonus plus Kniffel-Boni
};
export type KniffelLast = {
  n: number;
  kind: "free" | "steal" | "crack" | "improve" | "dud" | "strike";
  seat: number;
  category?: Category;
  points: number;
  from?: number; // Vorbesitzer
  old?: number; // dessen Punkte
  kniffel?: boolean; // fünf gleiche gewürfelt und eingetragen
  bonus?: { upper?: number; kniffel?: number }; // Klassik: durch diesen Eintrag neu verdiente Boni
};
export type KniffelShout = { n: number; seat: number; kind: KniffelReaction; name?: string; character?: number };
export type KniffelView = {
  id: string;
  step: number; // steigt bei jedem Wurf und Zugende, nicht beim Sperren
  phase: KniffelPhase;
  paused: boolean;
  setup: KniffelSetup;
  candidates?: { seat: number; name: string; character: number; online: boolean }[]; // nur Vorphase
  seats: KniffelSeat[]; // in Tischreihenfolge
  actor?: number;
  round: number;
  rounds: number;
  rolls: number; // schon gemachte Würfe
  dice: { value: number | null; held: boolean }[];
  clock?: { left: number; total: number }; // läuft nur in der Phase „turn“
  autopilot: boolean;
  beat?: { n: number; ms: number; elapsed: number }; // „rolling“ und „entry“
  sheet: Sheet; // Klau; in Klassik leer
  sheets?: Record<number, ClassicSheet>; // Klassik, je Platz
  options?: Options; // nur „turn“ ab dem ersten Wurf
  last?: KniffelLast;
  reactions?: KniffelShout[]; // nur Host, die letzten 8
  winners?: number[];
  me?: { seat: number; spectator: boolean };
};
