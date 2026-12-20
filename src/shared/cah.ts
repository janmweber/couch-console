// Kein Anstand / No Decency: gemeinsame Typen und Helfer für Server, TV und Handy (Spec docs/cah-party-spec.md).
// Stand M3 + Englisch-Modus: Sprache (DE/EN), Zar- und Demokratie-Modus, Rando, Joker, Hand-Reset, Insider, Timer, Reaktionen.
export const minPlayers = 3;
export const handSize = 8;
export const targets = [5, 7, 10] as const;
export type CahTarget = (typeof targets)[number];
export const langs = ["de", "en"] as const;
export type CahLang = (typeof langs)[number];

export type CahBlack = { id: string; pick: 1 | 2; text: string };
export type CahCard = { id: string; text: string };
export type CahPackInfo = {
  id: string;
  lang?: CahLang;
  title: string;
  note: string;
  black: number;
  white: number;
};

export const clocks = [0, 45, 60] as const;
export type CahClock = (typeof clocks)[number];
export type CahMode = "czar" | "vote";
export const maxText = 120; // Freitext: Blanko-Joker und Insider-Karten
export const maxInsider = 3;
export const reactionMs = 2000; // Cooldown je Platz, am Server erzwungen

export type CahSetup = {
  lang: CahLang;
  mode: CahMode;
  target: CahTarget;
  clock: CahClock; // Sekunden für Auswahl und Abstimmung, 0 = aus
  decks: string[];
  blanks: 0 | 1 | 2; // Blanko-Joker je Spieler und Partie
  rando: boolean;
  pairs: boolean; // Karten mit zwei Lücken
  mulligan: boolean; // Hand-Reset, einmal je Spieler
  insider: boolean;
};

// Eine Antwort: Handkarte oder Blanko-Joker mit Freitext. Reihenfolge = Lücke 1, 2.
export type CahPick = { card: string } | { blank: string };
export type CahReaction = "bodenlos" | "autsch" | "hahaha";
export const reactions: readonly CahReaction[] = ["bodenlos", "autsch", "hahaha"];

export type CahAction =
  // Host
  | { type: "setup"; setup: CahSetup }
  | { type: "begin" }
  | { type: "close" } // Nachzügler überspringen / Abstimmung schließen
  | { type: "skip" } // Kür ohne Wertung, nur wenn der Zar offline ist
  // Zar; im Demokratie-Modus der Host, sonst der Host nur bei Zar offline
  | { type: "reveal" }
  // Host oder Zar
  | { type: "next" }
  // Spieler
  | { type: "insider"; texts: string[] } // Setup: ersetzt die eigenen Karten, 0–3
  | { type: "submit"; cards: CahPick[] }
  | { type: "mulligan" }
  | { type: "pick"; submission: string } // Zar kürt bzw. Stimme abgeben
  | { type: "react"; kind: CahReaction };

export type CahPhase =
  | "setup"
  | "select"
  | "reveal"
  | "judge"
  | "result"
  | "finished";

export type CahAuthor = number | "rando";

export type CahSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  done: boolean; // hat in dieser Runde abgegeben bzw. abgestimmt
};

export type CahSubmission = {
  id?: string; // erst nach dem Aufdecken
  texts?: string[]; // erst nach dem Aufdecken
  author?: CahAuthor; // erst ab „result“
  votes?: number; // erst ab „result“ (Demokratie)
};

export type CahView = {
  id: string;
  lang: CahLang;
  phase: CahPhase;
  round: number;
  step: number; // gegen Doppelklicks und verspätete Aktionen
  paused: boolean; // Fernseher getrennt
  waiting: boolean; // zu wenige online für die nächste Runde
  mode: CahMode;
  target: CahTarget;
  czar?: number;
  black?: { text: string; pick: 1 | 2 };
  clock?: { left: number; total: number };
  seats: CahSeat[];
  rando?: { points: number };
  submissions: CahSubmission[];
  winners?: string[]; // Einreichungs-IDs, ab „result“
  champions?: CahAuthor[]; // „finished“
  setup?: CahSetup & { packs: CahPackInfo[]; insiderCount: number; problem?: string };
  reactions?: { n: number; kind: CahReaction }[]; // nur Host, die letzten 8
  // Nur am Handy, nur eigene Daten:
  me?: {
    hand: CahCard[];
    blanks: number; // übrige Blanko-Joker
    mulligan: boolean; // Hand-Reset jetzt möglich
    insider?: string[]; // eigene Insider-Karten im Setup
    submitted?: string[];
    own?: string; // ID der eigenen Einreichung, sobald aufgedeckt
    voted?: string;
  };
};

// Freitext säubern: NFC, Steuer-, Zero-Width- und Bidi-Zeichen weg, Leerraum zusammenfassen.
// Gibt undefined zurück, wenn nichts Brauchbares übrig bleibt (leer, zu lang, enthält eine Lücke).
// Kein HTML-Escaping: React escaped beim Anzeigen.
export function cleanText(input: unknown): string | undefined {
  if (typeof input !== "string") return;
  const text = input
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const length = [...text].length;
  if (length < 1 || length > maxText || text.includes("___")) return;
  return text;
}

export const gaps = (text: string) => text.split("___").length - 1;

export const capital = (text: string) =>
  text.replace(/^(\P{L}*)(\p{L})/u, (_, lead: string, letter: string) =>
    lead + letter.toUpperCase(),
  );

// Schwarze Karte als Textstücke, Lücken mit den Antworten gefüllt. Leere Lücken haben den Text "".
export function fill(black: string, answers: readonly string[] = []) {
  const parts: { text: string; gap: boolean }[] = [];
  let before = "";
  black.split("___").forEach((text, i) => {
    if (i > 0) {
      const answer = answers[i - 1] ?? "";
      const start = /(^|[.!?])\s*$/.test(before);
      parts.push({ text: start ? capital(answer) : answer, gap: true });
    }
    if (text) parts.push({ text, gap: false });
    before = text;
  });
  return parts;
}
