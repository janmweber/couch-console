// Ebbe & Flut: Was ein Brett über den gemeinsamen Zugablauf hinaus regelt. `party.ts` kennt nur diese Schnittstelle,
// Münzen und Positionen ändert weiterhin nur `party.ts`.
import type { BoardId, BoardState, PartyNode } from "../../../shared/party.ts";
import type { Rng } from "../../tavern/rng.ts";
import { islandRules } from "./island.ts";
import { volcanoRules } from "./volcano.ts";

export type BoardShift = {
  kind: "tide" | "rumble";
  push(at: PartyNode): PartyNode | undefined; // wohin es die Figur auf diesem Feld verschlägt
};
export type BoardRules = {
  readonly pearl: PartyNode;
  readonly price: number;
  state(): BoardState; // öffentlicher Stand
  toll(to: PartyNode): number; // fällig beim Betreten
  sold(): void; // nach dem Kauf: neuer Platz oder neuer Preis
  // Ereignisfeld: `shift` lässt das Brett sofort wechseln, `price` hat den Preis schon geändert. Ohne Ergebnis zählt es
  // wie Blau.
  event(at: PartyNode): "shift" | "price" | undefined;
  roundOver(): boolean; // zählt die Runde und meldet, ob das Brett jetzt wechselt
  shift(midRound: boolean): BoardShift; // Mitten in der Runde gilt der neue Stand für ihren Rest und drei volle Runden.
};

export const createRules: Record<BoardId, (rng: Rng) => BoardRules> = { island: islandRules, volcano: volcanoRules };
