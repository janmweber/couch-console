// Heiße Kartoffel: Typen und Spielwerte für Server und Client (Spec docs/hot-potato-spec.md).

export const minPlayers = 2;
export type PotatoMode = "single" | "ko"; // eine Explosion oder bis eine Person übrig ist
export const modes: readonly PotatoMode[] = ["single", "ko"];
export const countdownMs = 3_000;
export const boomMs = 3_500; // K.O.: zwischen zwei Kartoffeln
export const flightMs = 400;
export const graceMs = 3_000; // so lange am Stück getrennt, dann übernimmt der Autopilot
export const autoMs = 4_000; // so lange braucht er bis zum Wurf
export const lockMs = 400; // Sperre nach einem Fehler

export type Heat = 0 | 1 | 2 | 3;
export const heatNames = ["Warm", "Heiß", "Sehr heiß", "Kritisch"] as const satisfies Record<Heat, string>;

// Rot und Orange sowie Rosa und Lila kommen nie zusammen vor (`rivals`).
export const paints = {
  rot: { name: "Rot", hex: "#e5383b" },
  blau: { name: "Blau", hex: "#2b6fe8" },
  gelb: { name: "Gelb", hex: "#ffd23f" },
  gruen: { name: "Grün", hex: "#2fae5a" },
  lila: { name: "Lila", hex: "#8a4fd8" },
  orange: { name: "Orange", hex: "#ff8a1f" },
  rosa: { name: "Rosa", hex: "#ff8fc4" },
  braun: { name: "Braun", hex: "#8a5a3a" },
} as const;
export type ColorId = keyof typeof paints;
export const rivals: readonly (readonly [ColorId, ColorId])[] = [
  ["rot", "orange"],
  ["rosa", "lila"],
];

// Balken: Der Marker läuft gleichmäßig zwischen 0 und 1 hin und her und startet links.
export const bar = {
  sweep: 1_100, // ms je Richtung
  width: 0.24,
  slack: 0.04, // Puffer auf jeder Seite der Zone
  late: 400, // so weit darf die Uhr des Handys zurückliegen (WLAN)
  early: 50,
} as const;
export function barAt(t: number) {
  const way = (Math.max(0, t) / bar.sweep) % 2;
  return way <= 1 ? way : 2 - way;
}

// Wischen: Handy und Server lesen die Richtung gleich. Zu kurz oder zu schräg ist keine Richtung und kein Fehler.
export const dirs = ["up", "down", "left", "right"] as const;
export type Dir = (typeof dirs)[number];
export const swipe = { least: 48, enough: 96, limit: 5_000, slant: Math.tan(Math.PI / 6) } as const; // CSS-Pixel
export function swipeDir(dx: number, dy: number): Dir | undefined {
  const [x, y] = [Math.abs(dx), Math.abs(dy)];
  if (Math.hypot(x, y) < swipe.least || Math.min(x, y) > swipe.slant * Math.max(x, y)) return;
  return x > y ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
}

export const symbols = {
  blitz: "Blitz",
  mond: "Mond",
  sonne: "Sonne",
  wolke: "Wolke",
  herz: "Herz",
  stern: "Stern",
  tropfen: "Tropfen",
  blatt: "Blatt",
} as const;
export type SymbolId = keyof typeof symbols;

// Bewusst ohne Paare, die sich als kleines Bild ähneln.
export const items = {
  regenschirm: "Regenschirm",
  gitarre: "Gitarre",
  rakete: "Rakete",
  schluessel: "Schlüssel",
  banane: "Banane",
  fahrrad: "Fahrrad",
  brille: "Brille",
  kaktus: "Kaktus",
  anker: "Anker",
  trommel: "Trommel",
  leiter: "Leiter",
  schere: "Schere",
  teekanne: "Teekanne",
  schneemann: "Schneemann",
  ballon: "Heißluftballon",
  pilz: "Fliegenpilz",
  wecker: "Wecker",
  segelboot: "Segelboot",
  zylinder: "Zylinder",
  kamera: "Kamera",
  hammer: "Hammer",
  donut: "Donut",
  zahnbuerste: "Zahnbürste",
  eistuete: "Eistüte",
} as const;
export type ItemId = keyof typeof items;

export const taskKinds = ["color", "math", "swipe", "order", "bar", "item"] as const;
export type TaskKind = (typeof taskKinds)[number];
// Was das Handy des Besitzers sieht. Die Lösung einer Rechnung bleibt am Server.
export type PotatoTask =
  | { kind: "color"; want: ColorId; tiles: ColorId[] }
  | { kind: "math"; text: string; options: number[] }
  | { kind: "swipe"; want: Dir[] }
  | { kind: "order"; want: SymbolId[]; keys: SymbolId[] }
  | { kind: "bar"; from: number; to: number }
  | { kind: "item"; want: ItemId; tiles: ItemId[] };

export type PotatoPhase = "setup" | "countdown" | "solve" | "aim" | "flight" | "boom" | "finished";

export type PotatoAction =
  | { type: "setup"; mode: PotatoMode } // nur Host, nur setup
  | { type: "begin" } // nur Host, nur setup
  | { type: "tap"; at: number; pick: number } // at: Schritt, für den der Tipp gedacht ist
  | { type: "swipe"; at: number; dx: number; dy: number } // CSS-Pixel, y nach unten
  | { type: "stop"; t: number } // ms seit Beginn von solve, wie am Handy gezeigt
  | { type: "throw"; to: number };

export type PotatoSeat = { seat: number; name: string; character: number; online: boolean; throws: number };

export type PotatoView = {
  id: string;
  step: number; // steigt bei jedem Phasenwechsel, jede Aktion nennt ihn
  mode: PotatoMode;
  phase: PotatoPhase;
  paused?: "tv" | "players"; // Fernseher oder alle Mitspieler getrennt
  auto?: true; // Autopilot ist am Zug
 
  elapsed: number; // Spielzeit seit Beginn der Phase in ms
  heat: Heat;
  holder?: number; // countdown, solve, aim; in boom und finished: wen es erwischt hat
  flight?: { from: number; to: number };
  doing?: { kind: TaskKind; done: number; total: number; misses: number }; // solve, für alle
  seats: PotatoSeat[];
  guests: number;
  out: number[]; // wen es erwischt hat, in dieser Reihenfolge
  // Nur eigenes Handy, fehlt bei Zuschauern.
  me?: { task?: PotatoTask; targets?: number[] };
};
