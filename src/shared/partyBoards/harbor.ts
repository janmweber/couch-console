// Ebbe & Flut: Brett „Schatz-Hafen“ (Spec 1.11). Ein fast quadratischer Rundkurs auf dem Kai um das Hafenbecken, darüber zwei
// schlanke Holzstege, einer je Richtung. Statt einer Leuchtperle stehen vier Türme am Weg, in die alle einzahlen: Wer am meisten drin hat, besitzt sie.
import type { BoardLayout, FieldKind, FieldZone, PartyField, PartyNode } from "../party.ts";

/* Graph */

const kinds: Partial<Record<FieldKind, readonly PartyNode[]>> = {
  red: ["q3", "q7", "q12", "q17", "q21"],
  event: ["q10", "q25", "u2", "d2"],
  shop: ["q8", "q22"],
  steal: ["q11", "q24"],
  versus: ["q6", "q20"],
  tower: ["q4", "q13", "q18", "q27"],
};
// Rundkurs gegen den Uhrzeigersinn: vorn nach Osten, hinten zurück nach Westen. `q0` ist der Start am Bootssteg.
// An jeder Ecke liegt ein Feld, vor den Stegen ist eine breitere Lücke.
const quay: readonly (readonly [x: number, z: number])[] = [
  [-3.6, 6.6], [-1.65, 6.6], [1.65, 6.6], [3.6, 6.6], [5.55, 6.6], [7.5, 6.6],
  [7.5, 4.71], [7.5, 2.83], [7.5, 0.94], [7.5, -0.94], [7.5, -2.83], [7.5, -4.71],
  [7.5, -6.6], [5.55, -6.6], [3.6, -6.6], [1.65, -6.6], [-1.65, -6.6], [-3.6, -6.6], [-5.55, -6.6], [-7.5, -6.6],
  [-7.5, -4.71], [-7.5, -2.83], [-7.5, -0.94], [-7.5, 0.94], [-7.5, 2.83], [-7.5, 4.71],
  [-7.5, 6.6], [-5.55, 6.6],
];
// Die Stege verkürzen den Kurs in beide Richtungen: `u` führt nach Norden, `d` nach Süden.
const forks: Record<PartyNode, PartyNode> = { q1: "u1", q15: "d1" };
const landY = 0.08;

function build() {
  const all = new Map<PartyNode, PartyField>();
  const add = (id: PartyNode, x: number, y: number, z: number, next: PartyNode, zone?: FieldZone) => {
    const kind = (Object.keys(kinds) as FieldKind[]).find((k) => kinds[k]!.includes(id)) ?? "blue";
    all.set(id, { id, x, y, z, kind, zone, next: forks[id] ? [next, forks[id]] : [next] });
  };
  quay.forEach(([x, z], i) => add("q" + i, x, landY, z, "q" + ((i + 1) % quay.length)));
  add("u1", -1.65, 0.23, 3.3, "u2", "bridge");
  add("u2", -1.65, 0.26, 0, "u3", "bridge");
  add("u3", -1.65, 0.23, -3.3, "q16", "bridge");
  add("d1", 1.65, 0.23, -3.3, "d2", "bridge");
  add("d2", 1.65, 0.26, 0, "d3", "bridge");
  add("d3", 1.65, 0.23, 3.3, "q2", "bridge");
  return all;
}
export const harbor: BoardLayout = { id: "harbor", name: "Schatz-Hafen", start: "q0", fields: build() };

/* Türme */

export const towerIds = ["A", "B", "C", "D"] as const;
export type TowerId = (typeof towerIds)[number];
export type TowerLevel = 0 | 1 | 2 | 3; // so viele Perlen bringt der Turm
export type TowerStake = { seat: number; coins: number };
// owner: wer am meisten eingezahlt hat. Bei Gleichstand bleibt es, wer den Turm schon hatte.
export type HarborTower = { id: TowerId; stakes: readonly TowerStake[]; owner?: number; level: TowerLevel };
export type HarborState = { id: "harbor"; towers: readonly HarborTower[] };

// An jeder Ecke des Kais einer: A und B hinten, C links außen, D innen am Becken. Vor dem Kai würde D Felder verdecken.
export const towerSpots: Record<TowerId, { node: PartyNode; x: number; z: number }> = {
  A: { node: "q18", x: -5.7, z: -9 },
  B: { node: "q13", x: 5.9, z: -9 },
  C: { node: "q27", x: -9.9, z: 5.5 },
  D: { node: "q4", x: 5.15, z: 4.2 },
};
export const towerAt = (node: PartyNode) => towerIds.find((id) => towerSpots[id].node === node);

export const stakeSteps = [5, 10, 15, 20] as const; // höchstens 20 je Besuch
export const stakeUnit = stakeSteps[0];
export const stakeMost = stakeSteps[stakeSteps.length - 1];
export const levelCosts = [10, 30, 50] as const; // Einsatz des Besitzers für Stufe 1, 2 und 3

export const levelOf = (coins: number) => levelCosts.filter((cost) => coins >= cost).length as TowerLevel;
export const stakeOf = (tower: HarborTower, seat?: number) => tower.stakes.find((s) => s.seat === seat)?.coins ?? 0;
export const topStake = (tower: HarborTower) => stakeOf(tower, tower.owner);
// So viel fehlt zum Übernehmen. Wer den Turm schon besitzt, braucht nichts.
export const takeoverCost = (tower: HarborTower, seat: number) =>
  tower.owner === seat ? 0 : topStake(tower) + stakeUnit - stakeOf(tower, seat);
// So viel fehlt der Person, damit ihr Einsatz für die nächste Stufe reicht. Ohne Wert ist sie ganz oben.
export function nextLevelCost(tower: HarborTower, seat: number) {
  const own = stakeOf(tower, seat);
  const cost = levelCosts.find((c) => c > own);
  return cost && cost - own;
}
export const pearlsIn = (towers: readonly HarborTower[], seat: number) =>
  towers.reduce((sum, t) => sum + (t.owner === seat ? t.level : 0), 0);

export const freshTowers = (): HarborTower[] => towerIds.map((id) => ({ id, stakes: [], level: 0 }));
// Einzige Rechnungen für Besitz und Stufe. Server, Bots und Handy-Vorschau nutzen sie gleich.
export function investIn(tower: HarborTower, seat: number, coins: number): HarborTower {
  const own = stakeOf(tower, seat) + coins;
  const stakes = [...tower.stakes.filter((s) => s.seat !== seat), { seat, coins: own }].sort((a, b) => b.coins - a.coins);
  const owner = tower.owner === undefined || own > topStake(tower) ? seat : tower.owner;
  return { id: tower.id, stakes, owner, level: levelOf(stakes.find((s) => s.seat === owner)!.coins) };
}
// Sabotage: Der Turm verliert Einsatz seines Besitzers. Liegt dann jemand anderes vorn, wechselt er sofort, bei Gleichstand nicht.
export function raidIn(tower: HarborTower, coins: number): HarborTower {
  const own = Math.max(0, topStake(tower) - coins);
  const stakes = tower.stakes
    .map((s) => (s.seat === tower.owner ? { seat: s.seat, coins: own } : s))
    .filter((s) => s.coins > 0)
    .sort((a, b) => b.coins - a.coins);
  const top = stakes[0];
  const owner = top && top.coins === own ? tower.owner : top?.seat;
  return { id: tower.id, stakes, owner, level: levelOf(top?.coins ?? 0) };
}
