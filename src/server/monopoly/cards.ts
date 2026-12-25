// Monopoly: Kartenstapel mit Ablage und fertige Kartentexte. Die Reihenfolge verlässt diese Klasse nie.
import { boardSize, money, type Card, type PublicEdition } from "../../shared/monopoly.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";

export class Deck {
  #pile: Card[]; // das Ende liegt oben
  readonly #used: Card[] = [];
  readonly #rng: Rng;

  constructor(cards: readonly Card[], rng: Rng) {
    this.#rng = rng;
    this.#pile = shuffle(rng, cards);
  }

  // Ist der Stapel leer, wird die Ablage neu gemischt. Liegt auch dort nichts, gibt es keine Karte.
  draw(): Card | undefined {
    if (!this.#pile.length) this.#pile = shuffle(this.#rng, this.#used.splice(0));
    return this.#pile.pop();
  }

  discard(card: Card) {
    this.#used.push(card);
  }

  // Zurückgegebene Frei-Karten kommen unter den Stapel.
  bury(card: Card) {
    this.#pile.unshift(card);
  }
}

// Platzhalter {amount}, {house}, {hotel} und {tile} folgen Währung und Feldnamen der Edition.
export function cardText(edition: PublicEdition, { text, effect }: Card): string {
  const values = effect as unknown as Record<string, number>;
  return text.replace(/\{(amount|house|hotel|tile)\}/g, (found, key: string) => {
    const value = values[key === "tile" ? "to" : key];
    if (typeof value !== "number") return found;
    return key === "tile" ? edition.tiles[value].name : money(edition, Math.abs(value));
  });
}

// Nächstes Feld dieser Art nach `from`, auch wenn man schon auf einem steht.
export function nextOf(edition: PublicEdition, type: "station" | "utility", from: number): number {
  for (let n = 1; n < boardSize; n++) {
    const index = (from + n) % boardSize;
    if (edition.tiles[index].type === type) return index;
  }
  return from;
}
