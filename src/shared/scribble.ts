// skribbl.io: gemeinsame Typen und reine Regeln für Server, TV und Handy (Spec docs/scribble-spec.md).
import { grid, maxPoints, maxStrokePoints, maxStrokes, titleKey } from "./draw.ts";

export const minPlayers = 2;
export const chooseMs = 10_000;
export const paintMs = 80_000;
export const revealMs = 4_000;
export const rushMs = 10_000; // ab hier drängen Musik und Uhrfarbe
export const guessPauseMs = 1_000; // Mindestabstand zweier Tipps je Platz
export const maxGuess = 40;
export const choices = 3; // Wörter zur Auswahl

export const langs = ["de", "en"] as const;
export type ScribbleLang = (typeof langs)[number];

// ---------- Zeichnung ----------
export const paper = "#ffffff";
export const inks = [
  { id: "black", hex: "#1c1c22" },
  { id: "gray", hex: "#8b919c" },
  { id: "brown", hex: "#8a5230" },
  { id: "red", hex: "#e0312f" },
  { id: "orange", hex: "#ff8a1f" },
  { id: "yellow", hex: "#ffd62e" },
  { id: "lime", hex: "#7ed348" },
  { id: "green", hex: "#1f8a46" },
  { id: "sky", hex: "#4fc3f7" },
  { id: "blue", hex: "#2455d6" },
  { id: "purple", hex: "#8d3fd1" },
  { id: "pink", hex: "#ff7eb9" },
] as const;
export type InkId = (typeof inks)[number]["id"];
export const eraser = inks.length; // zeichnet in Papierfarbe
export const colorOf = (c: number): string => inks[c]?.hex ?? paper;

export const brushes = [8, 20, 48] as const;
export type Brush = 0 | 1 | 2;
export const maxInk = 60; // Punkte je Aktion

export type ScribbleStroke = {
  c: number; // Index in `inks`, `eraser` für Papierfarbe
  w: Brush;
  p: number[]; // x0, y0, x1, y1, … ganzzahlig 0..1000
};
// Ein Stück des laufenden Strichs: `at` = Index des Strichs, `from` = Index des ersten Punkts darin.
export type Ink = { type: "ink"; at: number; from: number } & ScribbleStroke;

const isInt = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;

// Einzige Prüfung eines Strichstücks. Baut es feldweise neu auf, damit nichts Fremdes mitkommt.
export function readInk(value: unknown): Ink | undefined {
  if (!value || typeof value !== "object") return;
  const { at, from, c, w, p } = value as Record<string, unknown>;
  if (!isInt(at, maxStrokes) || !isInt(from, maxStrokePoints)) return;
  if (!isInt(c, eraser) || !isInt(w, brushes.length - 1) || !Array.isArray(p)) return;
  if (p.length < 2 || p.length % 2 || p.length > maxInk * 2) return;
  const points: number[] = [];
  for (const n of p as unknown[]) {
    if (!isInt(n, grid)) return;
    points.push(n);
  }
  return { type: "ink", at, from, c, w: w as Brush, p: points };
}

export const pointsOf = (strokes: readonly ScribbleStroke[]) =>
  strokes.reduce((sum, s) => sum + s.p.length / 2, 0);

// Hängt ein Stück an: als neuen Strich oder genau ans Ende des letzten. Handy und Server rechnen damit gleich,
// ihre Zeichnungen bleiben also ohne Abgleich dieselben. `false` heißt: verworfen, nichts geändert.
export function applyInk(strokes: ScribbleStroke[], { at, from, c, w, p }: Ink): boolean {
  if (pointsOf(strokes) + p.length / 2 > maxPoints) return false;
  if (at === strokes.length && from === 0) {
    if (at >= maxStrokes) return false;
    strokes.push({ c, w, p: [...p] });
    return true;
  }
  const last = strokes.at(-1);
  if (!last || at !== strokes.length - 1 || last.c !== c || last.w !== w) return false;
  if (from !== last.p.length / 2 || from + p.length / 2 > maxStrokePoints) return false;
  last.p.push(...p);
  return true;
}

// ---------- Wort und Tipps ----------
export type ScribbleMask = (string | null)[]; // null = verdeckter Buchstabe

const isLetter = (char: string) => /\p{L}/u.test(char);

// Stellen der Buchstaben im Wort. Leerzeichen und Bindestriche stehen immer offen da.
export const letterSpots = (word: string) =>
  [...word].flatMap((char, i) => (isLetter(char) ? [i] : []));

export const maskOf = (word: string, shown: ReadonlySet<number> = new Set()): ScribbleMask =>
  [...word].map((char, i) => (isLetter(char) && !shown.has(i) ? null : char));

// So viele Buchstaben stehen bei dieser Restzeit offen: ab der Hälfte die ersten, ab einem Viertel alle, zusammen
// höchstens 40 % des Worts.
export function hintsAt(word: string, left: number, total: number): number {
  const most = Math.floor(letterSpots(word).length * 0.4);
  return left <= total / 4 ? most : left <= total / 2 ? Math.ceil(most / 2) : 0;
}

// Zwei Schreibweisen je Text: „Känguru“ als „kaenguru“ und als „kanguru“.
function forms(text: string): string[] {
  const bare = text.normalize("NFC").toLowerCase();
  const plain = bare.replace(/ä/g, "a").replace(/ö/g, "o").replace(/ü/g, "u");
  return [bare, plain].map(titleKey);
}
const tight = (text: string) => text.replace(/ /g, "");
export const keysOf = (text: string) => [...new Set(forms(text).map(tight))];

export type ScribbleResult = "hit" | "near" | "miss";

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}

// Einzige Wertung eines Tipps. `near` erfährt nur das eigene Handy: Ein Tippfehler oder ein Tipp, in dem die
// Lösung steckt („großer Hund“), verriete sie sonst im Ticker.
export function judge(guess: string, word: string): ScribbleResult {
  const pairs = forms(guess).flatMap((g) => forms(word).map((w) => [g, w] as const));
  if (pairs.some(([g, w]) => tight(g) === tight(w))) return "hit";
  const letters = letterSpots(word).length;
  const typos = letters >= 8 ? 2 : letters >= 5 ? 1 : 0;
  if (typos && pairs.some(([g, w]) => distance(tight(g), tight(w)) <= typos)) return "near";
  const inside = pairs.some(([g, w]) =>
    tight(w).length >= 4 ? tight(g).includes(tight(w)) : ` ${g} `.includes(` ${w} `),
  );
  return inside ? "near" : "miss";
}

// ---------- Punkte ----------
export const drawerMax = 500;
// Je nach Restzeit 100 bis 500, in Zehnerschritten.
export const guessPoints = (left: number, total: number) =>
  100 + 10 * Math.round(40 * Math.min(1, Math.max(0, left / total)));
// Anteil der Treffer; `open` = verbundene Rater ohne Treffer.
export const drawerPoints = (solved: number, open: number) =>
  solved ? 10 * Math.round((drawerMax / 10) * (solved / (solved + open))) : 0;

// ---------- Protokoll ----------
export type ScribbleSetup = {
  lang: ScribbleLang;
  packs: string[];
  rounds: 1 | 2; // jeder zeichnet einmal pro Runde
};
export type ScribblePackInfo = { id: string; title: string; note: string; count: number };
export type ScribbleProblem = "players" | "words"; // warum „Los geht’s“ gesperrt ist

export type ScribbleAction =
  // Host
  | { type: "setup"; setup: ScribbleSetup }
  | { type: "begin" }
  | { type: "skip" } // choose: nächster Zug, paint: Auflösung, reveal: weiter
  // Zeichner
  | { type: "choose"; index: number }
  | Ink
  | { type: "undo" }
  | { type: "clear" }
  // Rater
  | { type: "guess"; text: string };

export type ScribblePhase = "setup" | "choose" | "paint" | "reveal" | "finished";

export type ScribbleSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  solved?: boolean; // paint, reveal
};
export type ScribbleTick = { n: number; seat: number; text?: string }; // ohne text = Treffer
export type ScribbleLast = { n: number; result: ScribbleResult; text: string; points?: number };

export type ScribbleView = {
  id: string;
  lang: ScribbleLang;
  phase: ScribblePhase;
  step: number; // steigt mit jeder Phase, gegen Doppelklicks und verspätete Aktionen
  paused: boolean; // Fernseher getrennt
  waiting: boolean; // weniger als zwei Mitspieler verbunden
  turn: number;
  turns: number;
  clock?: { left: number; total: number }; // ms; läuft auf den Clients lokal weiter
  seats: ScribbleSeat[];
  drawer?: number; // choose, paint, reveal
  mask?: ScribbleMask; // paint
  strokes?: ScribbleStroke[]; // paint, reveal; nur TV
  ticker?: ScribbleTick[]; // paint; nur TV
  reveal?: { word: string; gains: { seat: number; points: number }[] };
  champions?: number[]; // finished
  setup?: ScribbleSetup & { available: ScribblePackInfo[]; problem?: ScribbleProblem };
  // Nur am eigenen Handy; fehlt bei Zuschauern:
  me?: {
    options?: string[]; // choose, nur Zeichner
    word?: string; // paint, nur Zeichner
    strokes?: ScribbleStroke[]; // paint, nur Zeichner
    last?: ScribbleLast; // paint, nur Rater: der letzte eigene Tipp
  };
};
