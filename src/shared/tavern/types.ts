// Zur letzten Kugel: gemeinsame Typen für Server, TV und Handy.
import { fullSeats, type DeckCards, type DeckRank, type Suit, type TableRank } from "./deck.ts";
import type { Bid } from "./dice.ts";
import type { PlayingCard, Street } from "./poker.ts";

export type TavernMode = "deck" | "dice" | "poker" | "slots";
export type DeckVariant = "basic" | "devil" | "chaos" | "lies";
export type DiceVariant = "basic" | "traditional";
export type PokerVariant = "holdem";
export type TavernVariant = DeckVariant | DiceVariant | PokerVariant;
export type ClockSetting = 0 | 20 | 30 | 45; // Sekunden pro Zug, 0 = ohne Uhr
export const clockSettings: readonly ClockSetting[] = [20, 30, 45, 0];

export type TavernSetup = {
  mode: TavernMode;
  variant: TavernVariant;
  seats: number[];
  clock: ClockSetting;
  // Kartenbluff Klassisch: optional echtes 52er-Deck (Standard „classic“), dazu optional zwei Joker.
  // Lügen ohne Revolver: „classic“ ist das Skatblatt (32), „full“ das 52er-Blatt.
  cards?: DeckCards;
  jokers?: boolean;
};

// Gilt das echte Deck? Nur im klassischen Kartenbluff.
export function fullDeckOn(setup: Pick<TavernSetup, "mode" | "variant" | "cards">) {
  return setup.mode === "deck" && setup.variant === "basic" && setup.cards === "full";
}

// Klassisches Lügen ohne Revolver?
export function liesOn(setup: Pick<TavernSetup, "mode" | "variant">) {
  return setup.mode === "deck" && setup.variant === "lies";
}
// Gültige Deckwahl: Wo es nur ein Deck gibt, gilt der Standard.
export function deckCards(setup: Pick<TavernSetup, "mode" | "variant" | "cards">): DeckCards {
  return fullDeckOn(setup) || (liesOn(setup) && setup.cards === "full") ? "full" : "classic";
}

// Was in diesem Stand spielbar ist. Alles andere zeigt die Auswahl als „Bald“.
export const playable: readonly { mode: TavernMode; variant: string }[] = [
  { mode: "deck", variant: "basic" },
  { mode: "deck", variant: "devil" },
  { mode: "deck", variant: "chaos" },
  { mode: "deck", variant: "lies" },
  { mode: "dice", variant: "basic" },
  { mode: "dice", variant: "traditional" },
  { mode: "poker", variant: "holdem" },
];
export function isPlayable(mode: unknown, variant: unknown) {
  return playable.some((p) => p.mode === mode && p.variant === variant);
}

// Tischgrößen je Modus (Spec 2.4). Würfelbluff skaliert bis sechs.
export const seatLimits: Record<TavernMode, { min: number; max: number }> = {
  deck: { min: 2, max: 4 },
  dice: { min: 2, max: 6 },
  poker: { min: 2, max: 6 },
  slots: { min: 2, max: 4 },
};
// Tischgröße für eine konkrete Einstellung: Das echte Deck und das Lügen reichen für sechs.
export function tableLimit(setup: Pick<TavernSetup, "mode" | "variant" | "cards">) {
  return fullDeckOn(setup) || liesOn(setup) ? fullSeats : seatLimits[setup.mode];
}

export type TavernAction =
  | { type: "setup"; setup: TavernSetup }
  | { type: "begin" }
  | { type: "back" }
  | { type: "forfeit"; seat: number }
  | { type: "play"; cards: string[]; rank?: TableRank } // rank: Ansage beim Eröffnen (nur Lügen ohne Revolver)
  | { type: "liar" }
  | { type: "trigger" }
  | { type: "aim"; target: number } // Chaos: Ziel wählen und zugleich abdrücken
  | { type: "bid"; count: number; face: number } // Würfelbluff
  | { type: "spotOn" } // Würfelbluff Traditionell: PUNKTGENAU!
  // Kugelpoker
  | { type: "check" } // Schieben
  | { type: "call" } // Mitgehen
  | { type: "raise" } // um eine Kugel erhöhen
  | { type: "allin" } // auf sechs Kugeln
  | { type: "fold" } // aussteigen und mit dem eigenen Einsatz abdrücken
  | { type: "coward" } // Feiglingsausstieg: einmal pro Partie, ohne Schuss
  | { type: "swap"; card: string }; // eine Handkarte gegen die oberste Deckkarte

export type TavernPhase =
  | "setup"
  | "deal"
  | "turn"
  | "reveal"
  | "trigger"
  | "aim"
  | "resolve"
  | "roundEnd"
  | "finished";

export type BeatKind =
  | "deal"
  | "play"
  | "accuse"
  | "flip"
  | "verdict"
  | "devil"
  | "chaos"
  | "aim"
  | "roll"
  | "bid"
  | "lift"
  | "count"
  | "drink"
  | "survive"
  | "poisoned"
  | "spin"
  | "suspense"
  | "click"
  | "bang"
  | "bet" // Kugelpoker: Setzaktion
  | "board" // Kugelpoker: Gemeinschaftskarten
  | "fold" // Kugelpoker: Aussteigen (auch feige)
  | "load" // Kugelpoker: Trommel wird mit dem Einsatz geladen
  | "roundEnd"
  | "take" // Lügen: Stapel aufnehmen
  | "set" // Lügen: Quartett ablegen
  | "victory";

export type Beat = {
  n: number; // fortlaufend; neues n = neue Animation
  kind: BeatKind;
  seat?: number; // Hauptperson, Kameraziel
  ms: number;
  elapsed: number; // beim Senden bereits vergangen
};

export type TavernSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  alive: boolean;
  out?: "shot" | "poison" | "forfeit";
  pulls: number; // bisherige Abzüge am eigenen Revolver (Würfelbluff: 0)
  cards: number; // Handkartenanzahl (Würfelbluff: 0)
  lives?: number; // Würfelbluff: verbleibende Flaschen bis zum Ausscheiden (2 → 0)
  dice?: number; // Würfelbluff: Würfel unter dem Becher
  stake?: number; // Kugelpoker: eigener Einsatz in Kugeln (1–6)
  folded?: boolean; // Kugelpoker: in dieser Hand ausgestiegen
  coward?: boolean; // Kugelpoker: Feiglingsausstieg schon verbraucht
  swapped?: boolean; // Kugelpoker: in dieser Hand schon getauscht
};

export type Card = { id: string; rank: DeckRank; suit?: Suit }; // suit nur im echten Deck

export type DeckEffect = "devil" | "master" | "chaos";

export type Shot = {
  shooter: number;
  // Ziel: beim Selbstschuss sofort öffentlich, beim Schuss auf Gegner erst ab Beat „aim“ der Auflösung.
  target?: number;
  result?: "click" | "bang";
  chamber?: number; // 1–6, nur bei „bang“
  bullets?: number; // Kugelpoker: frisch geladene Kugeln für diesen Schuss
};

export type DeckTable = {
  tableRank?: TableRank; // fehlt nur beim Lügen, solange noch nichts angesagt ist
  pile: number; // verdeckt liegende Karten dieser Runde, inklusive letztem Zug
  full?: { hits: number; jokers: number }; // nur im echten Deck: echte Treffer und Joker im Spiel
  last?: { seat: number; count: number };
  reveal?: {
    seat: number;
    accuser: number;
    forced: boolean;
    count: number;
    cards?: DeckRank[]; // ab Beat „flip“
    suits?: (Suit | null)[]; // echtes Deck: Farben passend zu `cards` (Joker: null)
    truthful?: boolean; // ab Beat „verdict“ (nicht bei Sonderkarten)
    effect?: DeckEffect; // ab Beat „flip“: aufgedeckte Sonderkarte
  };
  shots?: Shot[];
  // Nur beim Lügen ohne Revolver:
  lies?: {
    gone: TableRank[]; // abgelegte Quartette
    take?: { seat: number; count: number }; // nimmt gerade den Stapel
    set?: { seat: number; ranks: TableRank[] }; // legt gerade Quartette ab
  };
};

export type DiceTable = {
  total: number; // Würfel im Spiel
  bid?: Bid & { seat: number };
  history: (Bid & { seat: number })[]; // Gebote dieser Runde
  reveal?: {
    call: "liar" | "spotOn";
    caller: number;
    bid: Bid & { seat: number };
    dice?: { seat: number; faces: number[] }[]; // erst ab Beat „lift“
    counted?: number; // läuft mit den Beats „count“ hoch
    result?: number; // Endzählung, ab Beat „verdict“
    drinkers?: number[]; // ab Beat „verdict“
  };
};

export type PokerMove = "check" | "call" | "raise" | "allin" | "fold" | "coward" | "swap";
export type PokerTable = {
  street: Street;
  board: PlayingCard[]; // nur bereits aufgedeckte Gemeinschaftskarten
  bet: number; // Höchsteinsatz in Kugeln
  last?: { seat: number; move: PokerMove; stake: number }; // letzte Aktion
  showdown?: {
    // ab Beat „flip“: Hände aller, die noch in der Hand sind
    hands?: { seat: number; cards: PlayingCard[]; name: string; best: number[] }[]; // best: Indizes in [Hand…, Board…]
    winners?: number[]; // ab Beat „verdict“
  };
  winners?: number[]; // Handgewinner ohne Showdown (alle anderen ausgestiegen)
  shots?: Shot[];
};

export type Legal = {
  play?: { min: number; max: number; devilAlone?: boolean; ranks?: TableRank[] }; // ranks: Eröffnen, Ansage nötig
  liar?: boolean;
  forcedLiar?: boolean;
  trigger?: boolean;
  aim?: number[]; // Chaos: erlaubte Ziele
  bid?: { min: Bid; maxCount: number }; // Würfelbluff: kleinstes gültiges Gebot
  spotOn?: boolean;
  poker?: {
    check: boolean;
    call: boolean;
    raise: boolean;
    allin: boolean;
    fold: number; // Kugeln beim Aussteigen
    coward: boolean;
    swap: boolean;
  };
};

export type TavernView = {
  id: string;
  mode: TavernMode;
  variant: TavernVariant;
  phase: TavernPhase;
  round: number;
  turn: number;
  paused: boolean;
  seats: TavernSeat[];
  actors: number[];
  clock?: { left: number; total: number };
  autopilot?: number;
  beat?: Beat;
  deck?: DeckTable;
  dice?: DiceTable;
  poker?: PokerTable;
  winner?: number | null;
  forfeitable?: number[]; // nur Host: dürfen aufgeben gelassen werden
  setup?: TavernSetup & {
    candidates: { seat: number; name: string; character: number; online: boolean }[];
  };
  // Nur am Handy, nur die eigenen Daten:
  me?: {
    seat: number;
    spectator: boolean;
    hand?: Card[];
    legal: Legal;
    aim?: number; // eigenes gewähltes Ziel (nur für den Schützen sichtbar)
    dice?: number[]; // Würfelbluff: eigene Augen unter dem Becher
  };
};
