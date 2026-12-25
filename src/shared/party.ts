// Ebbe & Flut: Typen, Spielwerte und Zugriff auf die Bretter (docs/party-board-spec.md). Server, Bots, Fernseher und Handy
// lesen denselben Graphen. Was nur ein Brett betrifft, steht in partyBoards/.
import { harbor, type HarborState, type TowerId, type TowerLevel } from "./partyBoards/harbor.ts";
import { floodedWay, island } from "./partyBoards/island.ts";
import { volcano } from "./partyBoards/volcano.ts";

export const minPlayers = 2;
export const maxPlayers = 4;
export const roundOptions = [5, 10, 15] as const;
export type PartyRounds = (typeof roundOptions)[number];

export const startCoins = 15;
export const fieldCoins = 3; // Blau plus, Rot minus
export const bankCoins = 5; // Muschelbank auf der Sandbank
export const barrelMax = 10;

export const roundMs = 1_800;
export const turnMs = 12_000;
export const rollMs = 1_300;
export const hopMs = 300;
export const askMs = 8_000;
export const investMs = 10_000; // Einzahlen am Turm, dort gibt es mehr zu lesen
export const towerMs = 1_900; // eingezahlt, der Turm wächst oder wechselt die Fahne
export const fieldMs = 1_200;
export const pearlMs = 2_600; // Kauf, danach zieht die Perle um oder wechselt den Preis
export const flyMs = 2_400; // vom Gipfel zurück zum Start
export const shiftMs = 2_600; // Gezeitenwechsel oder Vulkan-Grollen
export const idleMs = 3_000; // Frist für alle, die zweimal hintereinander nichts getan haben

export type PartyTide = "ebb" | "flood";
export type PartyNode = string; // nur zusammen mit dem Brett eindeutig
export type FieldKind = "blue" | "red" | "event" | "shop" | "steal" | "versus" | "bank" | "summit" | "tower";
// sand: nur bei Ebbe erreichbar, bridge: auf Bohlen, auf der Insel mit Zoll, risk: rutscht beim Vulkan-Grollen ab
export type FieldZone = "sand" | "bridge" | "risk";
// y: Oberkante der Platte. Ein Feld ohne `next` ist das Ziel, von dort geht es zurück zum Start.
export type PartyField = { id: PartyNode; x: number; y: number; z: number; kind: FieldKind; next: readonly PartyNode[]; zone?: FieldZone };

/* Bretter */

export const boardIds = ["island", "volcano", "harbor"] as const;
export type BoardId = (typeof boardIds)[number];
export type BoardLayout = { id: BoardId; name: string; start: PartyNode; fields: ReadonlyMap<PartyNode, PartyField> };

// Öffentlicher Stand der Brett-Regel. `…Left`: Runden bis zum Wechsel, die laufende zählt mit.
export type IslandState = { id: "island"; tide: PartyTide; tideLeft: number; toll: number };
export type VolcanoState = { id: "volcano"; rumbleLeft: number };
export type BoardState = IslandState | VolcanoState | HarborState;

export const boards: Record<BoardId, BoardLayout> = { island, volcano, harbor };
export const fieldOf = (board: BoardId, id: PartyNode) => boards[board].fields.get(id)!;
export const zoneOf = (board: BoardId, id: PartyNode) => fieldOf(board, id).zone;

// Wege, die von einem Feld aus gerade offen sind.
export const nextOf = (state: BoardState, id: PartyNode) =>
  fieldOf(state.id, id).next.filter((to) => state.id !== "island" || !floodedWay(state, id, to));

// Felder von einem Punkt zum anderen, auf dem kürzesten Weg.
export function distance(state: BoardState, from: PartyNode, to: PartyNode): number {
  const steps = new Map([[from, 0]]);
  for (const id of steps.keys()) {
    const n = steps.get(id)!;
    if (id === to) return n;
    for (const next of nextOf(state, id)) if (!steps.has(next)) steps.set(next, n + 1);
  }
  return Infinity;
}

export type PartyPhase =
  | "setup"
  | "round" // Ansage der Runde
  | "turn" // wartet auf den Wurf
  | "roll"
  | "move"
  | "ask" // Abzweigung, Perle oder Turm
  | "pearl" // gekauft
  | "tower" // eingezahlt
  | "fly" // vom Gipfel zurück zum Start
  | "field"
  | "shift" // das Brett ändert sich: Gezeiten oder Vulkan-Grollen
  | "finished";

// distance: Felder bis zur Perle oder, falls genannt, bis zum nächsten Turm auf diesem Weg
// risk: so viele Risiko-Felder liegen am Anfang dieses Wegs
export type PartyPath = { to: PartyNode; toll?: number; risk?: number; tower?: TowerId; distance: number };
export type PartyAsk =
  | { kind: "roll" }
  | { kind: "path"; options: PartyPath[] }
  | { kind: "pearl" }
  | { kind: "tower"; tower: TowerId; options: number[] }; // options: bezahlbare Beträge, auslassen geht immer

export type PartyMove = { seat: number; from: PartyNode; to: PartyNode };
// Einzahlung in einen Turm. was und level: Stufe davor und danach, taken: neu übernommen, from: wer ihn bis eben besaß
export type PartyInvest = { kind: "tower"; seat: number; tower: TowerId; amount: number; was: TowerLevel; level: TowerLevel; taken: boolean; from?: number };
// Letztes Ergebnis, für Banner und Bühne.
export type PartyEffect =
  | { kind: "coins"; seat: number; amount: number }
  | { kind: "toll"; seat: number; amount: number }
  | { kind: "price"; seat: number } // `?` am Gipfel, der neue Preis steht in der Ansicht
  | ({ kind: "pearl" } & PartyMove) // from und to: Platz der Perle vor und nach dem Kauf
  | ({ kind: "fly"; bought: boolean } & PartyMove)
  | PartyInvest
  | { kind: "tide" | "rumble"; moved: PartyMove[] }; // weggespült oder abgerutscht

export type PartyAction =
  | { type: "setup"; board?: BoardId; rounds?: PartyRounds; seats?: number[] } // nur Host
  | { type: "begin" } // nur Host
  | { type: "roll" }
  | { type: "path"; to: PartyNode }
  | { type: "pearl"; buy: boolean }
  | { type: "invest"; amount: number }; // 0: weiter, sonst einer der angebotenen Beträge

export type PartySeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  at: PartyNode; // während `move` noch das Feld, auf dem der Weg beginnt
  coins: number;
  pearls: number; // directPearls + towerPearls, danach richtet sich die Rangfolge
  directPearls: number; // gekauft oder gewonnen, gehören der Person fest
  towerPearls: number; // aus Türmen, die ihr gerade gehören
};

export type PartyView = {
  id: string;
  step: number;
  phase: PartyPhase;
  role: "tv" | "pad" | "watch";
  rounds: PartyRounds;
  round: number; // ab 1
  board: BoardState;
  pearl?: PartyNode; // Feld, an dem es die Leuchtperle gibt. Am Hafen kommen Perlen nur aus Türmen.
  price: number; // was sie gerade kostet, ohne Leuchtperle 0
  seats: PartySeat[]; // Mitspieler nach Platz
  order: number[]; // Zugfolge
  active?: number;
  asking?: "path" | "pearl" | "tower";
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
