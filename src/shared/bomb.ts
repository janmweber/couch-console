// Mini-Bombenentschärfung: gemeinsame Typen und Regeltexte für Server, TV und Handy.
export const symbols = [
  "Stern",
  "Herz",
  "Mond",
  "Blitz",
  "Kreis",
  "Dreieck",
  "Quadrat",
  "Kreuz",
] as const;
export const tones = ["Rot", "Blau", "Gelb", "Weiß", "Schwarz"] as const;
export const toneColors = ["#ff4b5c", "#3d7bff", "#ffd43b", "#fffdf6", "#2b2540"];
// Zeit je Zünder: Namensregeln und Merkmalregeln (Profi) getrennt, Restzeit verfällt.
export const stageSeconds = {
  names: [45, 35, 30],
  traits: [45, 35, 25],
} as const;
export const stageCount = 3;
export const secondsFor = (hard: boolean, stage: number) =>
  stageSeconds[hard ? "traits" : "names"][stage - 1];
// Regeltexte müssen mit Namen dieser Länge ins HUD passen (Prüfung G10).
export const maxRuleText = 80;
export const sampleName = "Xxxxxxxx";
export const maxStrikes = 3;
export const penaltyMs = 5000;
export const introMs = 3000;
export const clearedMs = 2500;
export const graceMs = 5000;
export const holdMs = 2000;
export const cooldownMs = 600;

export type Badge = { tone: number; symbol: number; number: number };
// Verweis auf eine Plakette: per Name, eigene, oder per Merkmal (Profi-Regeln).
export type Ref =
  | { by: "seat"; seat: number }
  | { by: "self" }
  | { by: "symbol"; symbol: number }
  | { by: "number"; number: number }
  | { by: "max" }
  | { by: "min" };
export type Rule =
  | { module: "wires"; match: "tone" | "number"; ref: Ref; otherwise?: Ref }
  | { module: "switches"; match: "symbol" | "tone"; refs: Ref[] }
  | { module: "code"; refs: Ref[]; sorted: boolean }
  | { module: "keypad"; refs: Ref[]; order: "number" | "listed" };
export type Wire = { tone: number; tag: number; cut: boolean };
export type Switch = { symbol: number; tone: number; up: boolean };
export type Module =
  | { kind: "wires"; wires: Wire[] }
  | { kind: "switches"; switches: Switch[] }
  | { kind: "code"; digits: number[] }
  // keys: Symbol je Taste (2 × 2), pressed: zuletzt bestätigte Folge als Tastenindizes.
  | { kind: "keypad"; keys: number[]; pressed: number[] };
export type BombMove =
  | { kind: "cut"; wire: number }
  | { kind: "switches"; up: boolean[] }
  | { kind: "code"; digits: number[] }
  | { kind: "keys"; order: number[] }
  | { kind: "hold"; down: boolean };
// Nur Host, nur in der Vorphase. `hard`: Regeln nennen Merkmale statt Namen.
export type BombAction = { type: "setup"; hard: boolean } | { type: "begin" };
// Öffentlicher Zustand eines Moduls für den TV: Farben ja, Nummern und Symbole nie.
export type Shape = {
  size: number;
  tones?: number[];
  cut?: number[];
  up?: boolean[];
  code?: number[];
  keys?: number[];
};
export type BombView = {
  id: string;
  hard: boolean;
  stage: number;
  phase: "setup" | "intro" | "armed" | "cleared" | "finale" | "finished";
  outcome?: "defused" | "exploded";
  seconds: number;
  paused: false | "host" | "team";
  strikes: number;
  hold: number; // Finale-Fortschritt 0 bis 1
  team: {
    seat: number;
    name: string;
    kind: Module["kind"];
    solved: boolean;
    bypassed: boolean;
    holding: boolean;
    online: boolean;
    shape: Shape;
  }[];
  flash?: {
    kind: "strike" | "solved";
    seat: number;
    n: number;
    move: Exclude<BombMove["kind"], "hold">;
  };
  // Nur Host:
  rules?: { seat: number; rule: Rule }[];
  open?: { seat: number; badge: Badge }[];
  solutions?: { seat: number; move: BombMove }[];
  // Nur Spieler, jeweils die eigenen:
  module?: Module;
  badge?: Badge;
};

export const moduleNames = {
  wires: "Kabel",
  switches: "Schalter",
  code: "Code-Schloss",
  keypad: "Tastenfeld",
} as const;

// Liefert „von …“, damit alle Regeln gleich gebaut sind.
function from(ref: Ref, name: (seat: number) => string) {
  switch (ref.by) {
    case "seat":
      return "von " + name(ref.seat);
    case "self":
      return "von dir";
    case "symbol":
      return "vom " + symbols[ref.symbol];
    case "number":
      return "von der " + ref.number;
    case "max":
      return "von der höchsten Zahl";
    case "min":
      return "von der kleinsten Zahl";
  }
}
function list(items: string[]) {
  items = items.map((t, i) => (i && t.startsWith("von ") ? t.slice(4) : t));
  return items.length < 2
    ? items.join("")
    : items.slice(0, -1).join(", ") + " und " + items[items.length - 1];
}
function digit(ref: Ref, name: (seat: number) => string) {
  if (ref.by === "max") return "höchste Zahl";
  if (ref.by === "min") return "kleinste Zahl";
  return "Zahl " + from(ref, name);
}

export function ruleText(rule: Rule, name: (seat: number) => string): string {
  if (rule.module === "wires") {
    if (rule.otherwise)
      return (
        "Kabel in der Farbe " +
        from(rule.ref, name) +
        "? Schneiden! Sonst das mit der Zahl " +
        from(rule.otherwise, name) +
        "."
      );
    if (rule.match === "tone")
      return "Schneide das Kabel in der Farbe " + from(rule.ref, name) + ".";
    if (rule.ref.by === "max" || rule.ref.by === "min")
      return (
        "Schneide das Kabel mit der " +
        (rule.ref.by === "max" ? "höchsten" : "kleinsten") +
        " Plakettenzahl."
      );
    return "Schneide das Kabel mit der Zahl " + from(rule.ref, name) + ".";
  }
  if (rule.module === "switches") {
    if (rule.match === "tone")
      return (
        "Alle Schalter in der Farbe " +
        from(rule.refs[0], name) +
        " nach oben, Rest nach unten."
      );
    return (
      "Nur Schalter mit " +
      (rule.refs.length > 1 ? "den Symbolen " : "dem Symbol ") +
      list(rule.refs.map((r) => from(r, name))) +
      " nach oben."
    );
  }
  if (rule.module === "keypad") {
    if (rule.order === "listed")
      return (
        "Drücke das Symbol " +
        rule.refs.map((r) => from(r, name)).join(", dann das ") +
        "."
      );
    return (
      "Drücke die Symbole " +
      list(rule.refs.map((r) => from(r, name))) +
      (rule.refs.length > 2 ? ", kleinste" : ", kleinere") +
      " Zahl zuerst."
    );
  }
  if (rule.sorted)
    return (
      "Code: Zahlen " +
      list(rule.refs.map((r) => from(r, name))) +
      ", kleinste zuerst."
    );
  return "Code: " + rule.refs.map((r) => digit(r, name)).join(", dann ") + ".";
}
