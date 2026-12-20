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
// Klassik folgt mit Meilenstein 2.
export const playableModes: readonly KniffelMode[] = ["steal"];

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

export type Entry = { seat: number; points: number };
export type Sheet = Record<Category, Entry | null>;
export type OptionKind = "free" | "steal" | "crack" | "improve" | "low" | "sealed" | "dud";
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
  | { type: "enter"; category: Category };

export type KniffelPhase = "setup" | "turn" | "rolling" | "entry" | "finished";
export type KniffelSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  fields: number;
};
export type KniffelLast = {
  n: number;
  kind: "free" | "steal" | "crack" | "improve" | "dud";
  seat: number;
  category?: Category;
  points: number;
  from?: number; // Vorbesitzer
  old?: number; // dessen Punkte
};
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
  sheet: Sheet;
  options?: Options; // nur „turn“ ab dem ersten Wurf
  last?: KniffelLast;
  winners?: number[];
  me?: { seat: number; spectator: boolean };
};
