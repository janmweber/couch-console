// Monopoly: Konten, Besitz und Topf. Nur diese Klasse ändert Geld und Grundstücke, jede Buchung gelingt ganz oder gar nicht.
import { isProperty, type Deed, type PublicEdition } from "../../shared/monopoly.ts";

export type Payee = number | "bank" | "pot"; // Platz, Bank oder (nur mit Hausregel) der Topf auf dem Parkfeld

export class Bank {
  readonly deeds: Record<number, Deed> = {};
  #pot = 0;
  readonly #cash = new Map<number, number>();
  readonly #edition: PublicEdition;

  constructor(edition: PublicEdition, seats: readonly number[]) {
    this.#edition = edition;
    for (const seat of seats) this.#cash.set(seat, edition.rules.cash);
  }

  cash(seat: number) {
    return this.#cash.get(seat) ?? 0;
  }

  #add(seat: number, amount: number) {
    this.#cash.set(seat, this.cash(seat) + amount);
  }

  // Geld von der Bank
  grant(seat: number, amount: number) {
    this.#add(seat, amount);
  }

  pay(seat: number, amount: number, to: Payee): boolean {
    if (this.cash(seat) < amount) return false;
    this.#add(seat, -amount);
    if (typeof to === "number") this.#add(to, amount);
    else if (to === "pot" && this.#edition.rules.parkingPot) this.#pot += amount;
    return true;
  }

  buy(seat: number, index: number): boolean {
    const tile = this.#edition.tiles[index];
    if (!isProperty(tile) || this.deeds[index] || !this.pay(seat, tile.price, "bank")) return false;
    this.deeds[index] = { owner: seat, level: 0 };
    return true;
  }

  // Leert den Topf auf dem Parkfeld.
  empty(seat: number): number {
    const amount = this.#pot;
    this.#pot = 0;
    this.#add(seat, amount);
    return amount;
  }

  // Bankrott: an einen Spieler geht alles, sonst werden die Grundstücke frei.
  liquidate(seat: number, to: Payee) {
    if (typeof to === "number") this.#add(to, this.cash(seat));
    this.#cash.set(seat, 0);
    for (const [index, deed] of Object.entries(this.deeds))
      if (deed.owner === seat) {
        if (typeof to === "number") deed.owner = to;
        else delete this.deeds[Number(index)];
      }
  }
}
