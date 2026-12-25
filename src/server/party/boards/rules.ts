// Ebbe & Flut: Was ein Brett über den gemeinsamen Zugablauf hinaus regelt. `party.ts` kennt nur diese Schnittstelle,
// Münzen und Positionen ändert weiterhin nur `party.ts`.
import type { BoardId, BoardState, PartyNode } from "../../../shared/party.ts";
import type { HarborTower, TowerId } from "../../../shared/partyBoards/harbor.ts";
import type { Rng } from "../../tavern/rng.ts";
import { harborRules } from "./harbor.ts";
import { islandRules } from "./island.ts";
import { volcanoRules } from "./volcano.ts";

export type BoardShift = {
  kind: "tide" | "rumble";
  push(at: PartyNode): PartyNode | undefined; // wohin es die Figur auf diesem Feld verschlägt
};
// Türme am Weg, in die alle einzahlen. Ihre Perlen gehören immer dem gerade gültigen Besitzer.
export type TowerRules = {
  at(node: PartyNode): TowerId | undefined;
  invest(seat: number, id: TowerId, coins: number): { before: HarborTower; after: HarborTower };
  raid(id: TowerId, coins: number): { before: HarborTower; after: HarborTower }; // trifft den Einsatz des Besitzers
  pearls(seat: number): number;
};
// shift: Das Brett wechselt sofort. price: Der Preis ist schon neu. toll: Zoll wählen lassen. grant: Zuschuss für einen Turm.
// bonus und tax: Hafen-Bonus und Hafen-Steuer je Turm.
export type BoardEvent = "shift" | "price" | "toll" | "grant" | "bonus" | "tax";
export type BoardRules = {
  readonly pearl?: PartyNode; // fehlt auf Brettern mit Türmen
  readonly price: number;
  readonly towers?: TowerRules;
  state(): BoardState; // öffentlicher Stand
  toll(to: PartyNode): number; // fällig beim Betreten
  sold(): void; // nach dem Kauf: neuer Platz oder neuer Preis
  setToll?(value: number): void;
  event(at: PartyNode): BoardEvent | undefined; // Ereignis des Bretts. Ohne Ergebnis zieht `party.ts` ein allgemeines.
  roundOver(): boolean; // zählt die Runde und meldet, ob das Brett jetzt wechselt
  // Nur auf Brettern, die über `event` oder `roundOver` wechseln. Mitten in der Runde gilt der neue Stand für ihren Rest
  // und drei volle Runden.
  shift?(midRound: boolean): BoardShift;
};

export const createRules: Record<BoardId, (rng: Rng) => BoardRules> = {
  island: islandRules,
  volcano: volcanoRules,
  harbor: harborRules,
};
