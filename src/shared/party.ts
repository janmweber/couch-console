// Ebbe & Flut: Typen, Spielwerte und Zugriff auf die Bretter (docs/party-board-spec.md). Server, Bots, Fernseher und Handy
// lesen denselben Graphen. Was nur ein Brett betrifft, steht in partyBoards/.
import type { BalloonView } from "./balloon.ts";
import type { BlastView } from "./blast.ts";
import type { FlagsView } from "./flags.ts";
import type { IceView } from "./ice.ts";
import type { LookView } from "./lookaway.ts";
import type { PotatoView } from "./potato.ts";
import type { SliceView } from "./slice.ts";
import type { SwView } from "./stopwatch.ts";
import { harbor, towerIds, towerSpots, type HarborState, type TowerId, type TowerLevel } from "./partyBoards/harbor.ts";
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
export const cursedMax = 3; // höchster Wurf unter dem Schnecken-Fluch
export const wishMax = 6;
export const rushRounds = 3; // Endspurt: In den letzten Runden zählen Blau und Rot doppelt.

/* Klau-Stand, Duell und Ereignisse */

export const lootCoins = { min: 6, max: 10 } as const;
export const pearlFee = 40; // Perle klauen
export const raidFee = 25; // Turm sabotieren
export const raidCoins = 15; // so viel Einsatz verliert der Turm dabei höchstens
export const duelStakes = [5, 10] as const;
export const bankStake = 3; // Hat jemand nichts, stiftet die Bank den Einsatz.
export const tollSteps = [0, 5, 10] as const;
export const rainCoins = { all: 3, own: 6 } as const;
export const grantCoins = 5; // Hafen-Zuschuss
export const dueCoins = 3; // Hafen-Bonus und Hafen-Steuer, je Turm
export const prizes = [10, 5, 2] as const; // Rundenbonus nach Platz

export const roundMs = 1_800;
export const rushMs = 3_200; // Ansage des Endspurts
export const loadMs = 8_000; // so lange wartet der Start höchstens auf die Szene am Fernseher
export const rollMs = 1_300;
export const secondMs = 600; // so viel später rollt beim Doppelfass das zweite Fass
export const itemMs = 1_700;
export const whirlMs = 2_300;
export const swapMs = 2_100;
export const shopMs = 1_200; // gekauft
export const clashMs = 2_900; // Auflösung des Duells
export const botStartMs = 2_000; // ohne verbundene Menschen startet das Minispiel so bald
export const payoutMs = 3_000; // Plätze und Münzen danach
export const awardMs = 2_700; // je Bonus-Perle
export const hopMs = 300;
export const towerMs = 1_900; // eingezahlt, der Turm wächst oder wechselt die Fahne
export const fieldMs = 1_200;
export const eventMs = 2_300; // Ereignis oder Klau, dort gibt es mehr zu lesen
export const pearlMs = 2_600; // Kauf, danach zieht die Perle um oder wechselt den Preis
export const flyMs = 2_400; // vom Gipfel zurück zum Start
export const shiftMs = 2_600; // Gezeitenwechsel oder Vulkan-Grollen
// Entscheidungen auf dem Brett haben keine Frist. Nur wer gefragt und getrennt ist, bekommt diese Schonfrist.
export const graceMs = 12_000; // dann übernimmt der Autopilot
export const stuckMs = 10_000; // Notbremse für einen Bot, der nicht handelt
export const autoMs = 1_000; // so lange lässt er jede Frage mindestens stehen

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

/* Gegenstände */

export const itemKinds = ["double", "wish", "whirl", "curse", "swap", "shield"] as const;
export type PartyItem = (typeof itemKinds)[number];
export const pocketMax = 3;
export const startItems: readonly PartyItem[] = ["double"];
const itemPrices: Record<Exclude<PartyItem, "whirl">, number> = { double: 5, wish: 8, curse: 5, swap: 8, shield: 6 };
// Auf dem Vulkan erspart der Strudel den ganzen Aufstieg, am Hafen nur den Weg zum nächsten von vier Türmen.
const whirlPrices: Record<BoardId, number> = { island: 18, volcano: 25, harbor: 15 };
export const priceOf = (board: BoardId, item: PartyItem) => (item === "whirl" ? whirlPrices[board] : itemPrices[item]);
export const cheapest = Math.min(...Object.values(itemPrices));

// Wohin der Strudel trägt: auf das Feld direkt vor der Leuchtperle, am Hafen vor einen der vier Türme.
export function whirlSpots(board: BoardId, pearl?: PartyNode): { node: PartyNode; tower?: TowerId }[] {
  const before = (goal: PartyNode) => [...boards[board].fields.values()].find((f) => f.next[0] === goal && !f.zone)!.id;
  return pearl ? [{ node: before(pearl) }] : towerIds.map((tower) => ({ tower, node: before(towerSpots[tower].node) }));
}

export type PartyPhase =
  | "setup"
  | "loading" // der Fernseher baut das Brett auf
  | "round" // Ansage der Runde
  | "turn" // wartet auf den Wurf
  | "item" // Gegenstand eingesetzt, danach folgt der Wurf
  | "roll"
  | "move"
  | "ask" // wartet auf eine Auswahl, siehe `PartyAsking`
  | "shop" // gekauft
  | "duel" // beide stoßen ihr Fass an
  | "clash" // Auflösung des Duells
  | "pearl" // gekauft
  | "tower" // eingezahlt
  | "fly" // vom Gipfel zurück zum Start
  | "field"
  | "shift" // das Brett ändert sich: Gezeiten oder Vulkan-Grollen
  | "ready" // das nächste Minispiel steht an, alle lesen die Regel
  | "bonus" // Minispiel am Rundenende
  | "payout" // Plätze und Prämien des Rundenbonus
  | "awards" // Siegerehrung, je Bonus-Perle ein Schritt
  | "finished";

// distance: Felder bis zur Perle oder, falls genannt, bis zum nächsten Turm auf diesem Weg
// risk: so viele Risiko-Felder liegen am Anfang dieses Wegs
export type PartyPath = { to: PartyNode; toll?: number; risk?: number; tower?: TowerId; distance: number };
// Was sich mit einem Gegenstand gerade anstellen lässt. Mit einer Liste muss genau ein Wert daraus gewählt werden.
export type PartyUse = { item: PartyItem; targets?: number[]; values?: number[]; towers?: TowerId[] };
export type PartyRival = { seat: number; stakes: number[]; bank?: true }; // bank: Der Einsatz kommt aus der Bank.
export type PartyAsk =
  | { kind: "roll"; uses: PartyUse[]; spent: boolean } // spent: In diesem Zug war schon ein Gegenstand dran.
  | { kind: "shop"; offers: { item: PartyItem; price: number }[] }
  // coins und pearls: wer etwas hat. raids: Türme der anderen. Ob das Geld für die Gebühr reicht, steht im eigenen Bestand.
  | { kind: "steal"; coins: number[]; pearls: number[]; raids: TowerId[]; fee: number }
  | { kind: "versus"; rivals: PartyRival[] }
  | { kind: "draw" } // Duell: Fass anstoßen
  | { kind: "toll" }
  | { kind: "grant" } // Hafen-Zuschuss: Turm wählen
  | { kind: "path"; options: PartyPath[] }
  | { kind: "pearl" }
  | { kind: "tower"; tower: TowerId; options: number[] }; // options: bezahlbare Beträge, auslassen geht immer

export type PartyAsking = Exclude<PartyAsk["kind"], "roll" | "draw">;

export type PartyMove = { seat: number; from: PartyNode; to: PartyNode };
// Einzahlung in einen Turm. was und level: Stufe davor und danach, taken: neu übernommen, from: wer ihn bis eben besaß
export type PartyInvest = { kind: "tower"; seat: number; tower: TowerId; amount: number; was: TowerLevel; level: TowerLevel; taken: boolean; from?: number };
// Sabotage: `from` gehörte der Turm bis eben, `taken` meldet, dass er ihn verloren hat.
export type PartyRaid = { kind: "raid"; seat: number; from: number; tower: TowerId; amount: number; was: TowerLevel; level: TowerLevel; taken: boolean; blocked: boolean };
// Letztes Ergebnis, für Banner, Bühne und Ton. blocked: Ein Schutzschild hat es abgewehrt und ist verbraucht.
export type PartyEffect =
  | { kind: "coins"; seat: number; amount: number }
  | { kind: "toll"; seat: number; amount: number }
  | { kind: "price"; seat: number } // `?` am Gipfel, der neue Preis steht in der Ansicht
  | ({ kind: "pearl" } & PartyMove) // from und to: Platz der Perle vor und nach dem Kauf
  | ({ kind: "fly"; bought: boolean } & PartyMove)
  | PartyInvest
  | { kind: "buy"; seat: number; item: PartyItem }
  | { kind: "shut"; seat: number; why: "full" | "broke" } // Shop ohne Kauf: Tasche voll oder zu wenig Münzen
  | { kind: "shield"; seat: number }
  | { kind: "curse"; seat: number; target: number; blocked: boolean }
  | ({ kind: "whirl"; tower?: TowerId } & PartyMove)
  | { kind: "swap"; seat: number; moved: PartyMove[]; event: boolean } // event: durch ein Ereignisfeld
  | { kind: "rain"; seat: number }
  | { kind: "gift"; seat: number; item: PartyItem }
  | { kind: "tariff"; seat: number; value: number } // neuer Zoll
  | { kind: "dues"; seat: number; good: boolean; paid: { seat: number; amount: number }[] } // Hafen-Bonus oder -Steuer
  | { kind: "steal"; seat: number; from: number; loot: "coins" | "pearl"; amount: number; blocked: boolean }
  | PartyRaid
  | { kind: "tide" | "rumble"; moved: PartyMove[] }; // weggespült oder abgerutscht

export type PartyAction =
  | { type: "setup"; board?: BoardId; rounds?: PartyRounds; seats?: number[] } // nur Host
  | { type: "begin" } // nur Host
  | { type: "sceneReady" } // nur Fernseher: Das Brett ist aufgebaut.
  | { type: "start" } // nur Host: Minispiel sofort starten
  | { type: "ready" } // bereit für das Minispiel
  | { type: "roll" }
  | { type: "path"; to: PartyNode }
  | { type: "pearl"; buy: boolean }
  | { type: "invest"; amount: number } // 0: weiter, sonst einer der angebotenen Beträge
  | { type: "item"; item: PartyItem; target?: number; value?: number; tower?: TowerId }
  | { type: "shop"; item?: PartyItem } // ohne item: weiter
  | { type: "steal"; loot: "coins" | "pearl"; target: number }
  | { type: "raid"; tower: TowerId }
  | { type: "skip" } // Klau-Stand auslassen
  | { type: "versus"; target: number; stake: number }
  | { type: "draw" }
  | { type: "toll"; value: number }
  | { type: "grant"; tower: TowerId }
  | { type: "bonus"; input: unknown }; // geht ungeprüft an den Rundenbonus, siehe server/party/bonus.ts

export type PartySeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  auto?: true; // getrennt, der Autopilot spielt für diesen Platz
  at: PartyNode; // während `move` noch das Feld, auf dem der Weg beginnt
  coins: number;
  pearls: number; // directPearls + towerPearls, danach richtet sich die Rangfolge
  directPearls: number; // gekauft oder gewonnen, gehören der Person fest
  towerPearls: number; // aus Türmen, die ihr gerade gehören
  items: PartyItem[]; // höchstens `pocketMax`
  shield: boolean; // wehrt den nächsten Klau oder Fluch ab
  cursed: boolean; // würfelt beim nächsten Mal höchstens `cursedMax`
  wins: number; // gewonnene Duelle und Rundenboni
};

/* Duell, Rundenbonus und Siegerehrung */

export type PartyDuel = {
  seats: [number, number]; // wer herausfordert, wer antwortet
  stake: number;
  bank: boolean; // Einsatz aus der Bank, verlieren kostet dann nichts
  ready: number[]; // hat das Fass schon angestoßen
  rolls?: [number, number]; // erst in der Auflösung
  winner?: number; // fehlt bei Gleichstand
};
// Die Minispiele am Rundenende. Ihre Ansichten reicht die Partie unverändert durch, je Platz die eigene.
export const miniKinds = ["flags", "lookaway", "balloon", "stopwatch", "blast", "slice", "ice", "potato"] as const;
export type MiniKind = (typeof miniKinds)[number];
export type MiniViews = {
  flags: FlagsView;
  lookaway: LookView;
  balloon: BalloonView;
  stopwatch: SwView;
  blast: BlastView;
  slice: SliceView;
  ice: IceView;
  potato: PotatoView;
};
export type MiniPlay = { [K in MiniKind]: { kind: K; view: MiniViews[K] } }[MiniKind];
// view fehlt, solange das Minispiel noch nicht läuft.
export type RoundBonusView = { [K in MiniKind]: { kind: K; view?: MiniViews[K] } }[MiniKind];
// Eingabe eines Handys, als `input` der Aktion `bonus`: Partie-ID, Schritt und Aktion des Minispiels
export type MiniInput = { id: string; step: number; action: unknown };
// Das gerade laufende Minispiel. Solange es läuft, verdeckt es das Brett.
export const miniOf = ({ phase, bonus }: Pick<PartyView, "phase" | "bonus">) =>
  phase === "bonus" && bonus?.game.view ? (bonus.game as MiniPlay) : undefined;
export type BonusRank = { seat: number; score: number; place: number; coins: number };
export const awardKinds = ["steps", "items", "wins"] as const;
export type AwardKind = (typeof awardKinds)[number];
export type PartyAward = { kind: AwardKind; value: number; seats: number[] }; // seats: Bei Gleichstand bekommen alle eine Perle.

export type PartyView = {
  id: string;
  step: number;
  phase: PartyPhase;
  role: "tv" | "pad" | "watch";
  rounds: PartyRounds;
  round: number; // ab 1
  rush: boolean; // Endspurt
  board: BoardState;
  pearl?: PartyNode; // Feld, an dem es die Leuchtperle gibt. Am Hafen kommen Perlen nur aus Türmen.
  price: number; // was sie gerade kostet, ohne Leuchtperle 0
  seats: PartySeat[]; // Mitspieler nach Platz
  order: number[]; // Zugfolge
  active?: number;
  asking?: PartyAsking;
  roll?: number;
  dice?: number[]; // die einzelnen Würfe, beim Doppelfass zwei
  left?: number; // Schritte, die nach dem laufenden Weg noch übrig sind
  walk?: { seat: number; path: PartyNode[] };
  effect?: PartyEffect;
  duel?: PartyDuel;
  bonus?: { game: RoundBonusView; ranks?: BonusRank[] }; // ranks: ab der Auszahlung, nach Platz
  awards?: PartyAward[]; // schon verliehene Bonus-Perlen
  ready?: number[]; // Phase `ready`: wer bereit ist, Bots sofort
  elapsed: number; // ms in dieser Phase
  paused?: true; // Fernseher getrennt
  candidates?: { seat: number; name: string; character: number; online: boolean }[]; // nur Host im Setup
  picked?: number[]; // Setup: gewählte Plätze
  me?: { ask?: PartyAsk };
};

// Rangfolge: Perlen, dann Münzen, dann Siege. Gleiche teilen sich den Platz.
export function ranking<T extends Pick<PartySeat, "coins" | "pearls" | "wins">>(seats: readonly T[]): { place: number; who: T }[] {
  const ahead = (a: T, b: T) => b.pearls - a.pearls || b.coins - a.coins || b.wins - a.wins;
  return [...seats].sort(ahead).map((who) => ({ who, place: 1 + seats.filter((other) => ahead(other, who) < 0).length }));
}
