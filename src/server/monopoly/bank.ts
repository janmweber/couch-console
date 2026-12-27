// Monopoly: Konten, Besitz und Topf. Nur diese Klasse ändert Geld und Grundstücke, jede Buchung gelingt ganz oder gar nicht.
import {
  buildBlock,
  houseCost,
  houseRefund,
  isProperty,
  mortgageBlock,
  mortgageOf,
  ownedBy,
  redeemBlock,
  redeemCost,
  sellBlock,
  type Bundle,
  type Deed,
  type PublicEdition,
} from "../../shared/monopoly.ts";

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

  // `price` weicht nur in der Auktion und bei geschenkten Straßen vom Kaufpreis ab.
  buy(seat: number, index: number, price?: number): boolean {
    const tile = this.#edition.tiles[index];
    if (!isProperty(tile) || this.deeds[index] || !this.pay(seat, price ?? tile.price, "bank")) return false;
    this.deeds[index] = { owner: seat, level: 0 };
    return true;
  }

  // Bauen und Rückbau um genau eine Stufe. `to` nennt das Ziel, ein zweiter gleicher Befehl passt dann nicht mehr.
  build(seat: number, index: number, to: number): boolean {
    if (buildBlock(this.#edition, this.deeds, seat, this.cash(seat), index)) return false;
    const deed = this.deeds[index];
    if (to !== deed.level + 1 || !this.pay(seat, houseCost(this.#edition, index), "bank")) return false;
    deed.level = to;
    return true;
  }

  sell(seat: number, index: number, to: number): boolean {
    if (sellBlock(this.#edition, this.deeds, seat, index)) return false;
    const deed = this.deeds[index];
    if (to !== deed.level - 1) return false;
    deed.level = to;
    this.#add(seat, houseRefund(this.#edition, index));
    return true;
  }

  mortgage(seat: number, index: number): boolean {
    if (mortgageBlock(this.#edition, this.deeds, seat, index)) return false;
    this.deeds[index].mortgaged = true;
    this.#add(seat, mortgageOf(this.#edition, index));
    return true;
  }

  redeem(seat: number, index: number): boolean {
    if (redeemBlock(this.#edition, this.deeds, seat, this.cash(seat), index)) return false;
    if (!this.pay(seat, redeemCost(this.#edition, index), "bank")) return false;
    delete this.deeds[index].mortgaged;
    return true;
  }

  // Tausch zwischen zwei Plätzen. Geprüft hat ihn vorher `tradeProblem`; Hypotheken wandern mit.
  swap(from: number, to: number, give: Bundle, get: Bundle) {
    this.#add(from, get.cash - give.cash);
    this.#add(to, give.cash - get.cash);
    for (const index of give.tiles) this.deeds[index].owner = to;
    for (const index of get.tiles) this.deeds[index].owner = from;
  }

  // Leert den Topf auf dem Parkfeld.
  empty(seat: number): number {
    const amount = this.#pot;
    this.#pot = 0;
    this.#add(seat, amount);
    return amount;
  }

  // Bankrott: Ein Spieler bekommt alles, Gebäude als Erlös aus dem Rückbau. An die Bank fallen die Grundstücke frei und
  // ohne Hypothek zurück.
  liquidate(seat: number, to: Payee) {
    const heir = typeof to === "number" ? to : undefined;
    let estate = this.cash(seat);
    for (const index of ownedBy(this.deeds, seat)) {
      const deed = this.deeds[index];
      estate += deed.level * houseRefund(this.#edition, index);
      if (heir === undefined) delete this.deeds[index];
      else Object.assign(deed, { owner: heir, level: 0 });
    }
    this.#cash.set(seat, 0);
    if (heir !== undefined) this.#add(heir, estate);
  }
}
