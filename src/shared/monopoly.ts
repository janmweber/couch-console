// Monopoly: Typen, Fristen und reine Regeln für Server, Bot und Anzeige (Spec docs/monopoly-spec.md).
export const minPlayers = 2;
export const maxPlayers = 6;
export const boardSize = 40;
export const jailTile = 10;
export const jailTries = 3;

export const modes = ["classic", "turbo"] as const;
export type MonopolyMode = (typeof modes)[number];

// Fristen in Spielzeit (ms). Läuft eine ab, handelt der Server für die Person am Zug.
export const phaseMs = { turn: 45_000, rolling: 1_800, card: 6_000, notice: 1_800, buy: 30_000, manage: 40_000 } as const;
export const jailMs = 1_400;
export const walkMs = (fields: number) => Math.min(2_800, fields * 220);

// ---------- Editionen ----------
type Hex = string; // "#rrggbb"
export const groupIds = ["g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8"] as const;
export type GroupId = (typeof groupIds)[number];
export type Group = { name: string; color: Hex; house: number };

export const defaultLabels = {
  house: "Haus",
  houses: "Häuser",
  hotel: "Hotel",
  go: "Los",
  jail: "Gefängnis",
  visit: "Nur zu Besuch",
  pardon: "Gefängnis-Frei-Karte",
  chance: "Ereignis",
  chest: "Gemeinschaft",
  rent: "Miete",
  station: "Bahnhof",
  utility: "Werk",
  mortgage: "Hypothek",
  bank: "Bank",
};
// Frei umbenennbar. Sätze verwenden diese Wörter nur im Nominativ, damit Editionen keine Grammatikregeln brauchen.
export type Labels = typeof defaultLabels;

export type Rents = [number, number, number, number, number, number]; // leer, 1–4 Häuser, Hotel
type Named = { name: string; short: string; icon?: string }; // short: für Brett und Handy
export type Property = Named & { price: number; mortgage: number } & (
    | { type: "street"; group: GroupId; rent: Rents }
    | { type: "station" }
    | { type: "utility" }
  );
export type PublicTile =
  | Property
  | (Named & { type: "tax"; amount: number })
  | (Named & { type: "chance" | "chest" | "go" | "jail" | "parking" | "gotojail" });

export type Effect =
  | { type: "money"; amount: number } // + von der Bank, − an die Bank
  | { type: "each"; amount: number } // + von jedem, − an jeden Mitspieler
  | { type: "move"; to: number } // vorwärts, über Los gibt es Gehalt
  | { type: "steps"; by: number } // rückwärts ohne Gehalt
  | { type: "nearest"; kind: "station" | "utility"; rent: number } // rent: Mietfaktor
  | { type: "repairs"; house: number; hotel: number }
  | { type: "jail" }
  | { type: "pardon" }; // Gefängnis-Frei-Karte, behält man
export type Card = { id: string; text: string; effect: Effect };
export type DeckId = "chance" | "chest";

export type Rules = {
  cash: number;
  salary: number;
  bail: number;
  stationRent: [number, number, number, number];
  utilityFactor: [number, number];
  bidSteps: number[];
  doubleSalaryOnGo: boolean;
  parkingPot: boolean;
  turboDeal: number;
  turboRoundLimit: number; // nach so vielen Runden wertet Turbo aus, 0 = ohne Limit
};

export type Token = { id: string; name: string } & (
  | { type: "cast" }
  | { type: "glb"; file: string; height?: number; yaw?: number; base?: boolean; icon?: string }
  | { type: "standee"; file: string; height?: number }
);
export type TokenSetup = { assign?: "choose" | "seat"; list: Token[] };

export type Palette = Record<"board" | "tile" | "ink" | "frame" | "accent" | "table", Hex>;
export type Lighting = "day" | "sunset" | "night";
export type BoardStyle = "classic" | "wood" | "dark";
export type EditionTheme = { plugin?: string; palette: Partial<Palette>; lighting: Lighting; boardStyle: BoardStyle };

// Was alle Ansichten bekommen: die fertige Edition ohne Kartentexte.
export type PublicEdition = {
  id: string;
  rev: string; // ändert sich mit dem Inhalt; Clients hängen abgeleitete Dinge daran
  title: string;
  note: string;
  currency: { symbol: string; before?: boolean };
  labels: Labels;
  groups: Record<GroupId, Group>;
  tiles: PublicTile[];
  rules: Rules;
  tokens: "cast" | TokenSetup;
  theme: EditionTheme;
};

export const boardSlots = ["center", "table", "frame", "logo"] as const;
export const modelSlots = ["diorama", "house", "hotel", "jail"] as const;
export const audioSlots = [
  "music",
  "roll",
  "hop",
  "buy",
  "rent",
  "build",
  "sell",
  "card",
  "jail",
  "auction",
  "trade",
  "bankrupt",
  "win",
] as const;
// Fertige URLs aller Dateien, die der Server wirklich ausliefert. Der Client lädt nur, was hier steht.
export type AssetManifest = {
  board: Partial<Record<(typeof boardSlots)[number], string>>;
  tiles: Record<number, string>;
  cards: Partial<Record<DeckId, string>>;
  models: Partial<Record<(typeof modelSlots)[number], string>>;
  tokens: Record<string, string>; // Token-ID → URL
  audio: Partial<Record<(typeof audioSlots)[number], string>>;
};

// ---------- Partie ----------
export type MonopolyPhase =
  | "setup"
  | "turn"
  | "rolling"
  | "moving"
  | "card"
  | "notice"
  | "buy"
  | "manage"
  | "finished";

export type MonopolyAction =
  | { type: "setup"; edition: string; mode: MonopolyMode } // Host, setup
  | { type: "begin" } // Host, setup
  | { type: "evaluate" } // Host, jederzeit
  | { type: "roll" } // turn
  | { type: "bail" } // turn, im Gefängnis
  | { type: "pardon" } // turn, im Gefängnis
  | { type: "buy" } // buy
  | { type: "decline" } // buy
  | { type: "next" } // card
  | { type: "end" }; // manage

export type Deed = { owner: number; level: number; mortgaged?: true }; // level: 0–4 Häuser, 5 = Hotel
export type Deeds = Readonly<Record<number, Deed>>;
export type Dice = [number, number];
export type Move = { n: number; seat: number; from: number; to: number; kind: "walk" | "back" | "jail"; ms: number };

export type LogKind =
  | "salary" // Gehalt über Los
  | "buy"
  | "decline" // abgelehnt, das Feld bleibt frei
  | "short" // zu wenig Geld, das Feld bleibt frei
  | "rent"
  | "tax"
  | "gain" // Karte: Geld von der Bank
  | "fee" // Karte: Geld an die Bank
  | "each" // Karte: amount von jedem (+) oder an jeden (−)
  | "pot"
  | "jail"
  | "stuck" // kein Pasch, amount = Versuch
  | "free" // Pasch im Gefängnis
  | "bail"
  | "pardon" // Karte eingesetzt
  | "keep" // Karte erhalten
  | "out";
export type LogEntry = { n: number; kind: LogKind; seat: number; other?: number; tile?: number; amount?: number };

export type Seat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  tile: number; // beim Ziehen schon das Ziel
  cash: number;
  worth: number;
  pardons: number;
  jail?: number; // Fehlversuche, fehlt außerhalb des Gefängnisses
  out?: number; // als Wievielte ausgeschieden
};
// Was dieser Platz gerade darf. Dieselbe Prüfung entscheidet am Server über jede Aktion.
export type Can = Partial<Record<"roll" | "bail" | "pardon" | "buy" | "decline" | "next" | "end", true>>;
export type EndReason = "last" | "evaluated" | "rounds";

export type MonopolyView = {
  id: string;
  step: number;
  paused: boolean;
  phase: MonopolyPhase;
  setup: { edition: string; mode: MonopolyMode };
  editions?: { id: string; title: string; note: string }[]; // nur setup
  edition: PublicEdition;
  assets?: AssetManifest; // nur Fernseher
  round: number;
  rounds?: number;
  lastRound?: true;
  actor?: number;
  doubles: number;
  again: boolean; // der laufende Wurf ist ein weiterer nach einem Pasch
  dice?: Dice | null; // rolling: am Handy null
  clock?: { left: number; total: number };
  seats: Seat[];
  deeds: Record<number, Deed>;
  move?: Move;
  card?: { n: number; deck: DeckId; text: string; seat: number };
  log: LogEntry[];
  results?: { seat: number; rank: number; worth: number }[];
  reason?: EndReason;
  me?: { seat: number; spectator: boolean; can: Can }; // nur Handy und Bots
};

// ---------- Reine Regeln ----------
export function money({ currency }: Pick<PublicEdition, "currency">, n: number) {
  const digits = Math.abs(n).toLocaleString("de-DE");
  return (n < 0 ? "−" : "") + (currency.before ? currency.symbol + digits : digits + " " + currency.symbol);
}

export const isProperty = (tile: PublicTile): tile is Property => "price" in tile;

// Alle Felder derselben Farbgruppe, alle Bahnhöfe oder alle Werke.
export function family({ tiles }: Pick<PublicEdition, "tiles">, index: number): number[] {
  const tile = tiles[index];
  if (!isProperty(tile)) return [];
  return tiles.flatMap((t, i) =>
    t.type === tile.type && (t.type !== "street" || tile.type !== "street" || t.group === tile.group) ? [i] : [],
  );
}

// Miete dieses Felds, wenn jemand anderes darauf landet. `sum`: Augen des letzten Wurfs, `factor` aus Karten.
export function rentOf(edition: PublicEdition, deeds: Deeds, index: number, sum: number, factor = 1): number {
  const tile = edition.tiles[index];
  const deed = deeds[index];
  if (!deed || deed.mortgaged || !isProperty(tile)) return 0;
  const all = family(edition, index);
  const owned = all.filter((i) => deeds[i]?.owner === deed.owner).length;
  if (tile.type === "station") return edition.rules.stationRent[owned - 1] * factor;
  if (tile.type === "utility") return edition.rules.utilityFactor[owned - 1] * sum * factor;
  const base = tile.rent[deed.level];
  return base * (deed.level === 0 && owned === all.length ? 2 : 1) * factor;
}

// Gesamtvermögen: Geld, Grundstücke zum Preis (mit Hypothek die Hälfte) und Baukosten.
export function worth(edition: PublicEdition, deeds: Deeds, seat: number, cash: number): number {
  return Object.entries(deeds).reduce((sum, [index, deed]) => {
    const tile = edition.tiles[Number(index)];
    if (deed.owner !== seat || !isProperty(tile)) return sum;
    const land = deed.mortgaged ? Math.floor(tile.price / 2) : tile.price;
    return sum + land + (tile.type === "street" ? deed.level * edition.groups[tile.group].house : 0);
  }, cash);
}
