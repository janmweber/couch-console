// Ebbe & Flut: Typen, Spielwerte und Brett der Sonnen-Insel (docs/party-board-spec.md). Server, Bots, Fernseher und
// Handy lesen denselben Graphen.
export const minPlayers = 2;
export const maxPlayers = 4;
export const roundOptions = [5, 10, 15] as const;
export type PartyRounds = (typeof roundOptions)[number];

export const startCoins = 15;
export const pearlPrice = 20;
export const fieldCoins = 3; // Blau plus, Rot minus
export const bankCoins = 5; // Muschelbank auf der Sandbank
export const startToll = 5;
export const tideRounds = 3; // so viele volle Runden hält ein Wasserstand
export const barrelMax = 10;

export const roundMs = 1_800;
export const turnMs = 12_000;
export const rollMs = 1_300;
export const hopMs = 300;
export const askMs = 8_000;
export const fieldMs = 1_200;
export const pearlMs = 2_600; // Kauf und Umzug der Perlmuschel
export const tideMs = 2_600;
export const idleMs = 3_000; // Frist für alle, die zweimal hintereinander nichts getan haben

export type PartyTide = "ebb" | "flood";
export type PartyNode = string; // w0–w13, e0–e13, b1, b2, s1–s4
export type FieldKind = "blue" | "red" | "event" | "shop" | "steal" | "versus" | "bank";
export type PartyField = { id: PartyNode; x: number; z: number; kind: FieldKind; next: readonly PartyNode[] };

const ring = 14;
const kinds: Record<Exclude<FieldKind, "blue">, readonly PartyNode[]> = {
  red: ["w2", "w7", "w13", "e1", "e6", "e13"],
  event: ["w3", "e4", "e9", "b1"],
  shop: ["w5", "e8"],
  steal: ["w12", "e3"],
  versus: ["w9", "e12"],
  bank: ["s2"],
};
const forks: Record<PartyNode, PartyNode> = { w8: "s1", w10: "b1", e11: "b2" };

function build() {
  const all = new Map<PartyNode, PartyField>();
  const add = (id: PartyNode, x: number, z: number, next: PartyNode) => {
    const kind = (Object.keys(kinds) as (keyof typeof kinds)[]).find((k) => kinds[k].includes(id)) ?? "blue";
    all.set(id, { id, x, z, kind, next: forks[id] ? [next, forks[id]] : [next] });
  };
  // Zwei gegenläufige Ringe: An der Brücke laufen beide nach Süden.
  for (let i = 0; i < ring; i++) {
    const t = (i * 2 * Math.PI) / ring;
    add("w" + i, -7.6 - 5.2 * Math.sin(t), 4.2 * Math.cos(t), "w" + ((i + 1) % ring));
    add("e" + i, 7.6 + 5.2 * Math.sin(t), 4.2 * Math.cos(t), "e" + ((i + 1) % ring));
  }
  add("b1", 0, -0.9, "e10");
  add("b2", 0, 0.9, "w11");
  add("s1", -2.6, -5.6, "s2");
  add("s2", 0.9, -6.5, "s3");
  add("s3", 4.4, -6.7, "s4");
  add("s4", 7.7, -6.5, "e6");
  return all;
}
export const board: ReadonlyMap<PartyNode, PartyField> = build();
export const startNode: PartyNode = "w0";
export const pearlSpots: readonly PartyNode[] = ["w1", "w6", "w11", "e2", "e7", "e13"];

export const fieldOf = (id: PartyNode) => board.get(id)!;
export const isSand = (id: PartyNode) => id[0] === "s";
export const isBridge = (id: PartyNode) => id[0] === "b";

// Wege von einem Feld aus. Bei Flut fehlt der Einstieg auf die Sandbank.
export const nextOf = (id: PartyNode, tide: PartyTide) =>
  fieldOf(id).next.filter((to) => tide === "ebb" || !isSand(to) || isSand(id));

// Nächstes Ufer für alle, die bei Flut auf der Sandbank stehen.
export const shoreOf = (id: PartyNode): PartyNode => (id === "s1" || id === "s2" ? "w9" : "e6");

// Felder von einem Punkt zum anderen, auf dem kürzesten Weg.
export function distance(from: PartyNode, to: PartyNode, tide: PartyTide): number {
  const steps = new Map([[from, 0]]);
  for (const id of steps.keys()) {
    const n = steps.get(id)!;
    if (id === to) return n;
    for (const next of nextOf(id, tide)) if (!steps.has(next)) steps.set(next, n + 1);
  }
  return Infinity;
}

export type PartyPhase =
  | "setup"
  | "round" // Ansage der Runde
  | "turn" // wartet auf den Wurf
  | "roll"
  | "move"
  | "ask" // Abzweigung oder Perle
  | "pearl" // gekauft, die Muschel zieht um
  | "field"
  | "tide"
  | "finished";

export type PartyPath = { to: PartyNode; toll?: number; distance: number }; // distance: Felder bis zur Perle
export type PartyAsk = { kind: "roll" } | { kind: "path"; options: PartyPath[] } | { kind: "pearl" };

// Letztes Ergebnis, für Banner und Bühne.
export type PartyEffect =
  | { kind: "coins"; seat: number; amount: number }
  | { kind: "toll"; seat: number; amount: number }
  | { kind: "pearl"; seat: number; from: PartyNode; to: PartyNode }
  | { kind: "tide"; washed: { seat: number; from: PartyNode; to: PartyNode }[] };

export type PartyAction =
  | { type: "setup"; rounds?: PartyRounds; seats?: number[] } // nur Host
  | { type: "begin" } // nur Host
  | { type: "roll" }
  | { type: "path"; to: PartyNode }
  | { type: "pearl"; buy: boolean };

export type PartySeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  at: PartyNode; // während `move` noch das Feld, auf dem der Weg beginnt
  coins: number;
  pearls: number;
};

export type PartyView = {
  id: string;
  step: number;
  phase: PartyPhase;
  role: "tv" | "pad" | "watch";
  rounds: PartyRounds;
  round: number; // ab 1
  tide: PartyTide;
  tideLeft: number; // Runden bis zum Wechsel, die laufende zählt mit
  toll: number;
  pearl?: PartyNode;
  seats: PartySeat[]; // Mitspieler nach Platz
  order: number[]; // Zugfolge
  active?: number;
  asking?: "path" | "pearl";
  roll?: number;
  left?: number; // Schritte, die nach dem laufenden Weg noch übrig sind
  walk?: { seat: number; path: PartyNode[] };
  effect?: PartyEffect;
  clock?: { left: number; total: number }; // ms, nur wenn jemand am Zug ist
  elapsed: number; // ms in dieser Phase
  paused?: true; // Fernseher getrennt
  candidates?: { seat: number; name: string; character: number; online: boolean }[]; // nur Host im Setup
  picked?: number[]; // Setup: gewählte Plätze
  me?: { ask?: PartyAsk };
};

// Rangfolge: Perlen, dann Münzen. Gleiche teilen sich den Platz.
export function ranking<T extends Pick<PartySeat, "coins" | "pearls">>(seats: readonly T[]): { place: number; who: T }[] {
  const ahead = (a: T, b: T) => b.pearls - a.pearls || b.coins - a.coins;
  return [...seats].sort(ahead).map((who) => ({ who, place: 1 + seats.filter((other) => ahead(other, who) < 0).length }));
}
