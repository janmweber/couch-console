// UNO: Typen, Fristen und reine Regeln für Server, Bots und Anzeige (Spec docs/uno-spec.md). Die Funktionen hier sind die
// einzige Wertung, was passt, wer dran ist und was eine Karte zählt.
export const minPlayers = 2;
export const maxPlayers = 8;

// ---------- Edition ----------

export const colorIds = ["red", "yellow", "green", "blue"] as const;
export type ColorId = (typeof colorIds)[number];
// Karten aus classic.json. Erweiterungen ändern sie unter `cards`, alles Neue gehört nach `customCards`.
export const standardCards = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "skip", "reverse", "draw2", "wild", "wild4"] as const;

export type Effect =
  | { type: "draw"; amount: number }
  | { type: "skip"; count?: number }
  | { type: "reverse" }
  | { type: "wild" }
  | { type: "swapHand" }
  | { type: "rotateHands" }
  | { type: "discardColor" }
  | { type: "targetDraw"; amount: number };

export const defaultLabels = {
  uno: "UNO!",
  catch: "Erwischt!",
  skip: "Aussetzen",
  reverse: "Richtungswechsel",
  wild: "Farbwahl",
  pile: "Nachziehstapel",
  draw: "Ziehen",
  jump: "Zwischenwerfen",
  swap: "Handtausch",
  rotate: "Kartenkarussell",
};
export type Labels = typeof defaultLabels;

export type Mode = "chaos" | "classic";
export type Rules = {
  stacking: boolean;
  jumpIn: boolean;
  sevenSwap: boolean;
  zeroRotate: boolean;
  drawUntilPlayable: boolean;
  unoPenalty: number;
  startingHand: number;
};

export const paletteKeys = ["room", "felt", "rim", "accent", "cardBack", "ink"] as const;
export type Palette = Record<(typeof paletteKeys)[number], string>;
export type Lighting = "day" | "sunset" | "night";
export type TableStyle = "felt" | "wood" | "dark";

export type Token = { id: string; name: string } & (
  | { type: "cast" }
  | { type: "glb"; file: string; height?: number; yaw?: number; icon?: string }
  | { type: "standee"; file: string; height?: number }
);
export type TokenSetup = { assign?: "choose" | "seat"; list: Token[] };
// Eine Kachel der Figurenwahl am Handy. `cast` ist die eigene Figur, nur sie ist mehrfach frei.
export type TokenChoice = { id: string; name: string; cast?: true; image?: string; icon?: string; takenBy?: number; mine?: true };

export type PublicCard = {
  id: string;
  name: string;
  symbol?: string; // sonst zeigt die Karte das Icon ihres Effekts
  color: "each" | "wild" | ColorId;
  count: number; // bei „each“ je Farbe
  effects: Effect[];
  points: number;
  flavorText?: string;
  custom?: true;
};
export type PublicEdition = {
  id: string;
  rev: string; // ändert sich mit dem Inhalt
  name: string;
  subtitle: string;
  labels: Labels;
  colors: Record<ColorId, { name: string; hex: string; symbol: string }>;
  cards: Record<string, PublicCard>;
  rules: Record<Mode, Rules>;
  tokens: "cast" | TokenSetup;
  theme: { plugin?: string; palette: Partial<Palette>; lighting: Lighting; tableStyle: TableStyle };
};

// ---------- Dateiliste ----------

export const tableSlots = ["felt", "rim", "logo"] as const;
export const modelSlots = ["table", "room", "prop"] as const;
export const audioSlots = [
  "music", "play", "draw", "skip", "reverse", "plus2", "plus4", "wild", "swap", "jump", "uno", "catch", "win",
] as const;
export type AssetManifest = {
  cards: Record<string, string>; // „back“, „red_7“, „pizza“ → URL, auch fürs Handy
  table: Partial<Record<(typeof tableSlots)[number], string>>; // ab hier nur für den Fernseher
  models: Partial<Record<(typeof modelSlots)[number], string>>;
  tokens: Record<string, string>;
  audio: Partial<Record<(typeof audioSlots)[number], string>>;
};

// ---------- Spielstand ----------

export type UnoPhase = "setup" | "deal" | "turn" | "drawn" | "choose" | "settle" | "finished";
export type HandCard = { id: number; card: string; color?: ColorId }; // ohne Farbe: wild
export type Laid = { n: number; card: string; color?: ColorId }; // color: gespielte Farbe, bei wild erst nach der Wahl

export type Can = {
  play: number[];
  jump: number[]; // Zwischenwerfen: gleiche Karte, außer der Reihe
  draw?: number; // so viele Karten gibt es, 0 = nichts mehr da; bei offener Strafe höchstens diese
  keep?: true;
  colors?: true;
  targets?: number[]; // Plätze, unter denen nach Handtausch oder Zielziehen gewählt wird
  uno?: true;
  catch?: true;
};
export type UnoEvent = {
  n: number;
  kind:
    | "play" | "jump" | "draw" | "penalty" | "skip" | "reverse" | "color" | "swap" | "rotate" | "discard"
    | "uno" | "caught" | "shuffle" | "win";
  seat: number;
  other?: number;
  amount?: number;
  card?: string;
  color?: ColorId;
};
export type Seat = {
  seat: number;
  name: string;
  character: number;
  token?: string; // Figur aus edition.tokens, fehlt bei der eigenen Figur
  online: boolean;
  auto?: true; // getrennt, der Autopilot entscheidet
  handCount: number;
  uno?: true; // hat gerufen und hält genau eine Karte
};
export type Result = { seat: number; rank: number; points: number; cards: number };

export type UnoView = {
  id: string;
  step: number;
  paused: boolean;
  phase: UnoPhase;
  setup: { edition: string; mode: Mode };
  editions?: { id: string; name: string; subtitle: string }[]; // nur setup
  tokens?: TokenChoice[]; // nur setup, nur wenn es etwas zu wählen gibt
  edition: PublicEdition;
  rules: Rules;
  assets?: AssetManifest | Pick<AssetManifest, "cards">; // Fernseher alles, Handy nur Karten
  seats: Seat[]; // Reihenfolge am Tisch
  actor?: number;
  direction: 1 | -1;
  color?: ColorId;
  penalty: number;
  top?: Laid & { seat?: number };
  discard: Laid[]; // die letzten fünf
  pileCount: number;
  owed?: { seat: number; n: number; open: boolean }; // UNO-Ruf fehlt; open = erwischbar
  choosing?: "color" | "target";
  clock?: { left: number; total: number }; // in drawn nur für die eigene Person
  log: UnoEvent[];
  results?: Result[];
  reason?: "empty" | "blocked";
  me?: { seat: number; spectator: boolean; hand: HandCard[]; drawn?: number; called?: true; can: Can }; // nur Handy und Bots
};

export type UnoAction =
  | { type: "setup"; edition: string; mode: Mode }
  | { type: "begin" }
  | { type: "token"; token: string } // Handy, setup
  | { type: "play"; card: number; on: number } // on = Nummer der obersten Karte
  | { type: "draw" }
  | { type: "keep" }
  | { type: "color"; color: ColorId }
  | { type: "target"; seat: number }
  | { type: "uno" }
  | { type: "catch"; seat: number; n: number };

// Wählbare Modi, der erste ist der Standard.
export const modes: readonly Mode[] = ["chaos", "classic"];
export const modeNames: Record<Mode, string> = { chaos: "Chaos", classic: "Klassik" };

// ---------- Fristen in ms ----------

export const dealMs = 2_400;
export const turnMs = 20_000;
export const drawnMs = 8_000;
export const unplayableMs = 1_200; // gezogene Karte passt nicht
export const chooseMs = 12_000;
export const winMs = 1_400;
export const graceMs = 1_200; // so lange kann nur die Person selbst UNO rufen
export const owedMs = 2_400; // so lange bleibt das Fenster ohne Ruf mindestens offen
export const playMs = 650;
export const swapMs = 1_400; // Handtausch und Karussell: die Fächer wandern
export const drawMs = (cards: number) => Math.min(1_400, 350 + 90 * cards);
export const awayMs = 10_000; // so lange getrennt (Spielzeit), dann entscheidet der Autopilot
export const pilotMs = 1_500; // so lange lässt er jede Entscheidung stehen

// ---------- Regeln ----------

export const isColor = (value: unknown): value is ColorId => (colorIds as readonly unknown[]).includes(value);
export const isMode = (value: unknown): value is Mode => (modes as readonly unknown[]).includes(value);

export const rulesFor = (edition: PublicEdition, mode: Mode): Rules => edition.rules[mode];

export function effect<K extends Effect["type"]>(
  card: { effects: readonly Effect[] },
  type: K,
): Extract<Effect, { type: K }> | undefined {
  return card.effects.find((e): e is Extract<Effect, { type: K }> => e.type === type);
}

// Effekte einer Karte unter den geltenden Regeln: `7` tauscht die Hand, `0` lässt alle Hände wandern. Eine Edition, die
// diesen Karten schon eines von beidem gibt, behält ihres, denn beides zugleich geht nicht.
export function effectsFor(card: PublicCard, rules: Rules): readonly Effect[] {
  if (effect(card, "swapHand") || effect(card, "rotateHands")) return card.effects;
  if (card.id === "7" && rules.sevenSwap) return [...card.effects, { type: "swapHand" }];
  if (card.id === "0" && rules.zeroRotate) return [...card.effects, { type: "rotateHands" }];
  return card.effects;
}

// Gleiche Farbe, gleiche Karte oder wild. `+4` darf immer liegen (Entscheidung 2).
export const playable = (top: { card: string; color?: ColorId }, card: Omit<HandCard, "id">) =>
  card.color === undefined || card.color === top.color || card.card === top.card;

// Kontern geht mit gleicher oder höherer Zahl als die zuletzt gelegte Ziehkarte, die Farbe ist egal (Entscheidung 1).
export const stacks = (level: number, card: PublicCard) => (effect(card, "draw")?.amount ?? 0) >= level;

// Zwischenwerfen: dieselbe Karte in derselben Farbe wie die oberste. wild-Karten haben keine und sind damit ausgenommen.
export const jumps = (top: { card: string; color?: ColorId }, card: Omit<HandCard, "id">) =>
  card.color !== undefined && card.card === top.card && card.color === top.color;

// Platz, der `steps` Schritte weiter in Spielrichtung sitzt
export function nextSeat(seats: readonly number[], from: number, direction: 1 | -1, steps = 1): number {
  const at = seats.indexOf(from) + direction * steps;
  return seats[((at % seats.length) + seats.length) % seats.length];
}

export const pointsOf = (edition: PublicEdition, hand: readonly { card: string }[]) =>
  hand.reduce((sum, { card }) => sum + edition.cards[card].points, 0);

// Nach Farbe und Wert, wild am Ende
export function sortHand(edition: PublicEdition, hand: readonly HandCard[]): HandCard[] {
  const order = Object.keys(edition.cards);
  const place = (c: HandCard) => (c.color ? colorIds.indexOf(c.color) : colorIds.length);
  return [...hand].sort((a, b) => place(a) - place(b) || order.indexOf(a.card) - order.indexOf(b.card) || a.id - b.id);
}

// Wer fertig ist, führt. Danach zählen die Punkte der Restkarten, Gleichstand teilt den Rang.
export function ranking(hands: readonly Omit<Result, "rank">[]): Result[] {
  const score = (r: Omit<Result, "rank">) => (r.cards ? r.points : -1);
  return hands
    .map((r) => ({ ...r, rank: 1 + hands.filter((other) => score(other) < score(r)).length }))
    .sort((a, b) => a.rank - b.rank || a.seat - b.seat);
}
