// Kritzel-Bluff: gemeinsame Typen und reine Regeln für Server, TV und Handy (Spec docs/draw-bluff-spec.md).
import { cleanText } from "./cah.ts";

export const minPlayers = 3;
export const maxDouble = 4; // zwei Bilder je Spieler nur bis zu dieser Gruppengröße
export const maxTitle = 60;
export const bluffMs = 45_000;
export const voteMs = 30_000;
export const rushMs = 10_000; // ab hier drängen Musik und Uhrfarbe
export const replayMs = 2000; // so lange zeichnet sich ein Bild am TV selbst nach

// Punkte. Gewertet wird nur am Server; der Fernseher beschriftet damit, was ein Takt gerade aufdeckt.
export const foundPoints = 1000;
export const trapPoints = 500;
export const artistPoints = 500;
export const laughPoints = 100;

export const langs = ["de", "en"] as const;
export type DrawLang = (typeof langs)[number];
export const times = [45, 60, 75] as const;
export type DrawTime = (typeof times)[number];

// ---------- Zeichnung ----------
export const grid = 1000; // quadratisches Papier, Koordinaten ganzzahlig 0..1000
export const brushes = [10, 32] as const;
export const maxStrokes = 200;
export const maxStrokePoints = 300;
export const maxPoints = 4000;

export type DrawStroke = {
  c: 0 | 1 | 2 | 3; // Farbe in der Palette des Bildes
  w: 0 | 1; // dünn oder dick
  p: number[]; // x0, y0, x1, y1, …
};

export type DrawPalette = { paper: string; colors: readonly [string, string, string, string] };

// Je Bild wird eine Palette zugelost. Die erste Farbe ist immer die dunkle Konturfarbe, die drei bunten liegen
// in der Helligkeit klar auseinander und halten mindestens 3:1 Kontrast zum Papier.
export const palettes: readonly DrawPalette[] = [
  { paper: "#fbf6ea", colors: ["#1f1b2e", "#c42d2d", "#225198", "#42974f"] },
  { paper: "#fdf3e3", colors: ["#33203a", "#e25b22", "#6c389d", "#1b7878"] },
  { paper: "#f7f5ee", colors: ["#16263d", "#d02253", "#6a510e", "#248dca"] },
  { paper: "#fcf4ec", colors: ["#2b1a12", "#8d3c1a", "#629420", "#bd3882"] },
  { paper: "#f4f7f2", colors: ["#10302b", "#109872", "#c33e28", "#4d39ce"] },
  { paper: "#fdf5f0", colors: ["#3a1022", "#a51547", "#e45a1a", "#3a7489"] },
  { paper: "#f6f4fa", colors: ["#1b1746", "#3c3fcd", "#bb3591", "#3f9743"] },
  { paper: "#fbf7e6", colors: ["#22261a", "#7e8e19", "#b74b19", "#2e5386"] },
];

const isInt = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;

// Prüft einen Strich und baut ihn feldweise neu auf, damit nichts Fremdes mitkommt. Gilt für Handy und Server.
export function readStroke(value: unknown): DrawStroke | undefined {
  if (!value || typeof value !== "object") return;
  const { c, w, p } = value as Record<string, unknown>;
  if (!isInt(c, 3) || !isInt(w, 1) || !Array.isArray(p)) return;
  if (p.length < 2 || p.length % 2 || p.length > maxStrokePoints * 2) return;
  const points: number[] = [];
  for (const n of p as unknown[]) {
    if (!isInt(n, grid)) return;
    points.push(n);
  }
  return { c: c as DrawStroke["c"], w: w as DrawStroke["w"], p: points };
}

export const pointsOf = (strokes: readonly DrawStroke[]) =>
  strokes.reduce((sum, s) => sum + s.p.length / 2, 0);

// ---------- Titel ----------
export function cleanTitle(input: unknown): string | undefined {
  const text = cleanText(input);
  return text !== undefined && [...text].length <= maxTitle ? text : undefined;
}

// Vergleichsschlüssel: Schreibweise, Umlaute, Satzzeichen und führender Artikel zählen nicht.
export function titleKey(text: string): string {
  const key = text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  // Ohne Buchstaben und Ziffern (z. B. nur Emojis) zählt der Text selbst, sonst wären alle solchen Titel gleich.
  return key.replace(/^(der|die|das|den|ein|eine|einen|the|a|an) (?=.)/, "") || text.trim();
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(
        Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)),
      );
    row = next;
  }
  return row[b.length];
}

// Gleicher Titel, höchstens vertippt.
export function tooClose(a: string, b: string): boolean {
  const [x, y] = [titleKey(a), titleKey(b)];
  if (x === y) return true;
  const length = Math.min(x.length, y.length);
  return length >= 8 && distance(x, y) <= (length >= 15 ? 2 : 1);
}

// Unbestimmter Artikel am Anfang. Je Sprache getrennt: „An der Bar“ ist deutsch und bleibt ganz.
export const article: Record<DrawLang, RegExp> = {
  de: /^(ein|eine|einen) (?=\S)/i,
  en: /^(a|an) (?=\S)/i,
};

// Einheitliche Anzeige aller Titel in der Abstimmung: Großbuchstaben, ohne Anführung, Schlusszeichen und
// unbestimmten Artikel. Sonst verriete schon die Schreibweise, was vom Handy kommt.
export function display(text: string, lang: DrawLang): string {
  const bare = text
    .replace(/^["'„“”‚‘’«»\s]+|["'„“”‚‘’«»\s]+$/g, "")
    .replace(/[.!?…\s]+$/, "")
    .replace(article[lang], "")
    .replace(/['‘’‚`´]/g, "’"); // Handytastaturen setzen andere Apostrophe als die Packs
  return (bare || text).toLocaleUpperCase(lang);
}

// ---------- Protokoll ----------
export type DrawSetup = {
  lang: DrawLang;
  rounds: 1 | 2; // Bilder je Person; ab fünf Personen spielt der Server immer mit einem
  seconds: DrawTime;
  packs: string[];
  laughs: boolean;
};
export type DrawPackInfo = { id: string; title: string; note: string; count: number };

export type DrawAction =
  // Host
  | { type: "setup"; setup: DrawSetup }
  | { type: "begin" }
  | { type: "close" } // draw, bluff, vote: ohne Nachzügler weiter
  | { type: "next" } // reveal: nächster Takt bzw. nächstes Bild
  // Spieler in draw
  | { type: "strokes"; from: number; strokes: DrawStroke[] } // from = Index des ersten Strichs
  | { type: "undo" } // einmal pro Bild
  | { type: "done" }
  // Alle außer dem Künstler
  | { type: "lie"; text: string }
  | { type: "vote"; option: string; laugh?: string }; // Stimme und Lacher gemeinsam, nie auf die eigene Lüge

export type DrawPhase = "setup" | "draw" | "bluff" | "vote" | "reveal" | "finished";
export type DrawBeat = "trap" | "truth" | "laughs" | "scores";
export type DrawAuthor = number | "house";
// Warum das Handy eine Lüge zurückbekommt: zu nah am Original oder schon von jemand anderem abgegeben.
export type DrawRejection = "original" | "taken";

export type DrawSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  drawn?: boolean; // nur in draw
};

export type DrawOption = {
  id: string;
  text: string; // vereinheitlicht; beim Original ab „truth“ in echter Schreibweise
  // Erst in reveal, sobald der Takt diesen Titel aufdeckt:
  isReal?: boolean;
  authors?: DrawAuthor[];
  voters?: number[];
  laughs?: number; // ab „laughs“
};

export type DrawPicture = { title: string; artist: number; palette: number; strokes: DrawStroke[] };

export type DrawView = {
  id: string;
  lang: DrawLang;
  phase: DrawPhase;
  step: number; // gegen Doppelklicks und verspätete Aktionen
  paused: boolean; // Fernseher getrennt: Uhren und Aktionen ruhen
  waiting: boolean; // es fehlen Mitspieler: Uhr bzw. Wechsel zum nächsten Bild stehen, bis jemand zurückkommt
  round: number;
  rounds: 1 | 2;
  laughs: boolean; // Lacher eingeschaltet
  clock?: { left: number; total: number }; // ms; läuft auf den Clients lokal weiter
  seats: DrawSeat[];
  progress?: { done: number; total: number }; // bluff, vote: nur Zahlen, nie wer
  picture?: {
    index: number;
    count: number;
    palette: number;
    strokes?: DrawStroke[]; // nur TV
    artist?: number; // erst ab „truth“
  };
  options?: DrawOption[]; // ab vote, Reihenfolge = A, B, C …
  reveal?: { beat: DrawBeat; option?: string; gains?: { seat: number; points: number }[] };
  champions?: number[]; // finished
  jokers?: { seats: number[]; laughs: number }; // finished: „Meiste Lacher“
  gallery?: DrawPicture[]; // finished, nur TV
  exhibited?: { title: string; artist: number }[]; // nur Zuschauer: am TV bereits aufgelöste Bilder, ohne Striche
  setup?: DrawSetup & { available: DrawPackInfo[]; problem?: string };
  // Nur am eigenen Handy; fehlt bei Zuschauern:
  me?: {
    role?: "artist" | "guesser"; // bluff, vote, reveal
    prompt?: string; // in draw der eigene Titel, danach nur beim Künstler
    palette?: number; // die folgenden vier nur in draw
    strokes?: DrawStroke[];
    undo?: boolean;
    done?: boolean;
    lie?: string;
    rejected?: { n: number; reason: DrawRejection }; // zählt abgelehnte Versuche in diesem Bild
    own?: string; // ID der eigenen Lüge ab vote
    voted?: string;
    laughed?: string;
  };
};
