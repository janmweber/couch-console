// Monopoly: Typen, Fristen und reine Regeln für Server, Bot und Anzeige (Spec docs/monopoly-spec.md).
export const minPlayers = 2;
export const maxPlayers = 6;
export const boardSize = 40;
export const jailTile = 10;
export const jailTries = 3;

export const modes = ["turbo", "classic"] as const; // die erste ist die Vorgabe im Setup
export type MonopolyMode = (typeof modes)[number];

// Fristen in Spielzeit (ms). Läuft eine ab, handelt der Server für die Person am Zug.
export const phaseMs = {
  intro: 6_000,
  turn: 45_000,
  rolling: 1_800,
  card: 6_000,
  notice: 1_800,
  buy: 30_000,
  auction: 12_000,
  trade: 30_000,
  debt: 90_000,
  manage: 40_000,
} as const;
export const bidMs = 6_000; // jedes Gebot stellt die Auktionsuhr darauf
export const awayMs = 10_000; // so lange getrennt (Spielzeit), dann entscheidet der Autopilot
export const pilotMs = 1_500; // seine Bedenkzeit, damit man am Fernseher mitkommt
export const hotelLevel = 5;
export const maxOffers = 3; // Handelsangebote je Zug oder Schuld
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
  turboStartingProperties: number; // so viele Straßen bekommt jede Person in Turbo geschenkt
  turboRoundLimit: number; // nach so vielen Runden wertet Turbo aus, 0 = ohne Limit
};

export type Token = { id: string; name: string } & (
  | { type: "cast" }
  | { type: "glb"; file: string; height?: number; yaw?: number; base?: boolean; icon?: string }
  | { type: "standee"; file: string; height?: number }
);
export type TokenSetup = { assign?: "choose" | "seat"; list: Token[] };
// Eine Kachel der Figurenwahl am Handy. `cast` ist die eigene Figur, nur sie ist mehrfach frei.
export type TokenChoice = { id: string; name: string; cast?: true; image?: string; icon?: string; takenBy?: number; mine?: true };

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
  | "intro" // Turbo: die zugelosten Straßen
  | "turn"
  | "rolling"
  | "moving"
  | "card"
  | "notice"
  | "buy"
  | "auction"
  | "trade"
  | "debt"
  | "manage"
  | "finished";

// Eine Seite eines Tauschs
export type Bundle = { tiles: number[]; cash: number; pardons: number };

export type MonopolyAction =
  | { type: "setup"; edition: string; mode: MonopolyMode } // Host, setup
  | { type: "begin" } // Host, setup
  | { type: "evaluate" } // Host, jederzeit
  | { type: "token"; token: string } // Handy, setup
  | { type: "roll" } // turn
  | { type: "bail" } // turn, im Gefängnis
  | { type: "pardon" } // turn, im Gefängnis
  | { type: "buy" } // buy
  | { type: "decline" } // buy
  | { type: "next" } // card
  | { type: "end" } // manage
  | { type: "bid"; n: number; to: number } // auction, `to` ist der Zielbetrag
  | { type: "pass"; n: number } // auction
  | { type: "build" | "sell"; tile: number; to: number } // `to` ist die Zielstufe, ein Doppeltipp bleibt wirkungslos
  | { type: "mortgage" | "redeem"; tile: number }
  | { type: "offer"; to: number; give: Bundle; get: Bundle } // turn, manage, debt
  | { type: "answer"; n: number; accept: boolean } // trade
  | { type: "withdraw"; n: number } // trade
  | { type: "pay" } // debt
  | { type: "bankrupt" }; // debt

export type Deed = { owner: number; level: number; mortgaged?: true }; // level: 0–4 Häuser, 5 = Hotel
export type Deeds = Readonly<Record<number, Deed>>;
export type Dice = [number, number];
export type Move = { n: number; seat: number; from: number; to: number; kind: "walk" | "back" | "jail"; ms: number };

export type LogKind =
  | "salary" // Gehalt über Los
  | "buy"
  | "decline" // abgelehnt, das Feld wird versteigert
  | "short" // zu wenig Geld, das Feld wird versteigert
  | "won" // Zuschlag in der Auktion
  | "unsold" // niemand hat geboten
  | "build" // amount = Baukosten, level = neue Stufe
  | "sell"
  | "mortgage"
  | "redeem"
  | "trade" // seat hat angeboten, other hat angenommen
  | "refuse"
  | "withdraw"
  | "void" // passte beim Annehmen nicht mehr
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
export type LogEntry = { n: number; kind: LogKind; seat: number; other?: number; tile?: number; amount?: number; level?: number };

export type Seat = {
  seat: number;
  name: string;
  character: number;
  token?: string; // Figur aus edition.tokens, fehlt bei der eigenen Figur
  online: boolean;
  auto?: true; // getrennt, der Autopilot entscheidet
  tile: number; // beim Ziehen schon das Ziel
  cash: number;
  worth: number;
  pardons: number;
  jail?: number; // Fehlversuche, fehlt außerhalb des Gefängnisses
  out?: number; // als Wievielte ausgeschieden
};
// Was dieser Platz gerade darf. Dieselbe Prüfung entscheidet am Server über jede Aktion.
export type Ask =
  | "roll"
  | "bail"
  | "pardon"
  | "buy"
  | "decline"
  | "next"
  | "end"
  | "pass"
  | "answer"
  | "withdraw"
  | "pay"
  | "bankrupt";
export type Can = Partial<Record<Ask, true>> & {
  bids?: number[]; // Zielbeträge der Knöpfe, die das Bargeld noch hergibt
  partners?: number[]; // mit diesen Plätzen darf gehandelt werden
  build: number[];
  sell: number[];
  mortgage: number[];
  redeem: number[];
};
export type Auction = {
  n: number;
  tile: number;
  price: number; // 0 = noch kein Gebot
  leader?: number;
  active: number[]; // können noch überbieten, samt der führenden Person
  passed: number[];
};
export type Trade = { n: number; from: number; to: number; give: Bundle; get: Bundle }; // aus Sicht von `from`
export type Debt = { seat: number; to?: number; amount: number; kind: LogKind; tile?: number }; // ohne `to` an die Bank
export type EndReason = "last" | "evaluated" | "rounds";

export type MonopolyView = {
  id: string;
  step: number;
  paused: boolean;
  phase: MonopolyPhase;
  setup: { edition: string; mode: MonopolyMode };
  editions?: { id: string; title: string; note: string }[]; // nur setup
  tokens?: TokenChoice[]; // nur setup, nur wenn es etwas zu wählen gibt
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
  notice?: LogEntry; // was die Phase `notice` zeigt; `log` kann schon weiter sein
  auction?: Auction;
  trade?: Trade;
  debt?: Debt;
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

// ---------- Bauen und Hypotheken ----------

type Board = Pick<PublicEdition, "tiles" | "groups">;
// Warum etwas gerade nicht geht. `tile` nennt das Feld, das im Weg steht.
export type Block = {
  why: "other" | "group" | "built" | "mortgaged" | "even" | "full" | "empty" | "cash" | "clear";
  tile?: number;
};

export const houseCost = ({ tiles, groups }: Board, index: number) => {
  const tile = tiles[index];
  return tile.type === "street" ? groups[tile.group].house : 0;
};
export const houseRefund = (board: Board, index: number) => Math.floor(houseCost(board, index) / 2);
export const mortgageOf = ({ tiles }: Pick<PublicEdition, "tiles">, index: number) => {
  const tile = tiles[index];
  return isProperty(tile) ? tile.mortgage : 0;
};
// Hypothek plus 10 % Zinsen, aufgerundet
export const redeemCost = (edition: Pick<PublicEdition, "tiles">, index: number) => {
  const sum = mortgageOf(edition, index);
  return sum + Math.ceil(sum / 10);
};

export const ownsFamily = (edition: Pick<PublicEdition, "tiles">, deeds: Deeds, seat: number, index: number) =>
  family(edition, index).every((i) => deeds[i]?.owner === seat);

export function buildBlock(edition: Board, deeds: Deeds, seat: number, cash: number, index: number): Block | undefined {
  const deed = deeds[index];
  if (deed?.owner !== seat || edition.tiles[index].type !== "street") return { why: "other" };
  const all = family(edition, index);
  const foreign = all.find((i) => deeds[i]?.owner !== seat);
  if (foreign !== undefined) return { why: "group", tile: foreign };
  const pledged = all.find((i) => deeds[i].mortgaged);
  if (pledged !== undefined) return { why: "mortgaged", tile: pledged };
  if (deed.level >= hotelLevel) return { why: "full" };
  const behind = all.find((i) => deeds[i].level < deed.level);
  if (behind !== undefined) return { why: "even", tile: behind };
  if (cash < houseCost(edition, index)) return { why: "cash" };
}

export function sellBlock(edition: Board, deeds: Deeds, seat: number, index: number): Block | undefined {
  const deed = deeds[index];
  if (deed?.owner !== seat) return { why: "other" };
  if (!deed.level) return { why: "empty" };
  const ahead = family(edition, index).find((i) => (deeds[i]?.level ?? 0) > deed.level);
  if (ahead !== undefined) return { why: "even", tile: ahead };
}

export function mortgageBlock(edition: Board, deeds: Deeds, seat: number, index: number): Block | undefined {
  const deed = deeds[index];
  if (deed?.owner !== seat) return { why: "other" };
  if (deed.mortgaged) return { why: "mortgaged", tile: index };
  const built = family(edition, index).find((i) => deeds[i]?.level);
  if (built !== undefined) return { why: "built", tile: built };
}

export function redeemBlock(edition: Board, deeds: Deeds, seat: number, cash: number, index: number): Block | undefined {
  const deed = deeds[index];
  if (deed?.owner !== seat) return { why: "other" };
  if (!deed.mortgaged) return { why: "clear" };
  if (cash < redeemCost(edition, index)) return { why: "cash" };
}

export const ownedBy = (deeds: Deeds, seat: number) =>
  Object.keys(deeds).map(Number).filter((index) => deeds[index].owner === seat);

// So viel Geld bringen Rückbau und Hypotheken zusammen höchstens.
export function raisable(edition: Board, deeds: Deeds, seat: number): number {
  return ownedBy(deeds, seat).reduce((sum, index) => {
    const { level, mortgaged } = deeds[index];
    return sum + level * houseRefund(edition, index) + (mortgaged ? 0 : mortgageOf(edition, index));
  }, 0);
}

const usualRoll = 7;
export type Relief = { type: "sell"; tile: number; to: number; amount: number } | { type: "mortgage"; tile: number; amount: number };

// Nächster Schritt, um Geld zu beschaffen: Hypotheken außerhalb kompletter Gruppen, dann Gebäude mit dem kleinsten
// Mietverlust je Betrag, zuletzt alle übrigen Hypotheken. Findet immer etwas, solange `raisable` über null liegt.
export function nextRelief(edition: PublicEdition, deeds: Deeds, seat: number): Relief | undefined {
  const mine = ownedBy(deeds, seat);
  const least = (list: number[], loss: (index: number) => number) =>
    list.reduce<number | undefined>((best, i) => (best === undefined || loss(i) < loss(best) ? i : best), undefined);
  const pledge = (list: number[]): Relief | undefined => {
    const open = list.filter((i) => !mortgageBlock(edition, deeds, seat, i) && mortgageOf(edition, i) > 0);
    const tile = least(open, (i) => rentOf(edition, deeds, i, usualRoll) / mortgageOf(edition, i));
    return tile === undefined ? undefined : { type: "mortgage", tile, amount: mortgageOf(edition, tile) };
  };
  const loose = pledge(mine.filter((i) => !ownsFamily(edition, deeds, seat, i)));
  if (loose) return loose;
  const tile = least(
    mine.filter((i) => !sellBlock(edition, deeds, seat, i)),
    (i) => {
      const { level } = deeds[i];
      const lower = rentOf(edition, { ...deeds, [i]: { owner: seat, level: level - 1 } }, i, usualRoll);
      return (rentOf(edition, deeds, i, usualRoll) - lower) / Math.max(1, houseRefund(edition, i));
    },
  );
  if (tile !== undefined) return { type: "sell", tile, to: deeds[tile].level - 1, amount: houseRefund(edition, tile) };
  return pledge(mine);
}

// ---------- Handel ----------

// Straßen einer Gruppe mit Gebäuden bleiben, wo sie sind.
export const tradable = (edition: Pick<PublicEdition, "tiles">, deeds: Deeds, index: number) =>
  !!deeds[index] && family(edition, index).every((i) => !deeds[i]?.level);

export type TradeSide = Pick<Seat, "seat" | "cash" | "pardons" | "out">;
// Was gegen diesen Tausch spricht. `indebted`: Wer Schulden hat, darf kein Geld weggeben.
export function tradeProblem(
  edition: Pick<PublicEdition, "tiles">,
  deeds: Deeds,
  from: TradeSide | undefined,
  to: TradeSide | undefined,
  give: Bundle,
  get: Bundle,
  indebted = false,
): string | undefined {
  if (!from || !to || from.seat === to.seat || from.out !== undefined || to.out !== undefined) return "Mitspieler wählen";
  const sides = [
    [from, give],
    [to, get],
  ] as const;
  for (const [side, { tiles, cash, pardons }] of sides) {
    if (new Set(tiles).size !== tiles.length || tiles.some((i) => deeds[i]?.owner !== side.seat)) return "Ein Feld hat den Besitzer gewechselt";
    if (tiles.some((i) => !tradable(edition, deeds, i))) return "In dieser Gruppe stehen Gebäude";
    if (cash > side.cash) return "So viel Geld ist nicht da";
    if (pardons > side.pardons) return "Diese Karte ist nicht mehr da";
  }
  if (indebted && give.cash) return "Mit Schulden kannst du kein Geld anbieten";
  if (sides.some(([, { tiles, cash, pardons }]) => !tiles.length && !cash && !pardons)) return "Beide Seiten müssen etwas geben";
}
