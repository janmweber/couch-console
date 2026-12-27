// UNO: Nachziehstapel und Ablage. Die Reihenfolge des Stapels verlässt diese Datei nie.
import { colorIds, type ColorId, type HandCard, type PublicEdition } from "../../shared/uno.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";

type Laid = { n: number; card: HandCard; color?: ColorId; seat?: number };

export class Deck {
  #pile: HandCard[];
  readonly discard: Laid[] = []; // die oberste zuletzt
  private readonly rng: Rng;
  private count = 0;
  private buried = 0;

  constructor(rng: Rng, { cards }: PublicEdition) {
    this.rng = rng;
    const all: HandCard[] = [];
    for (const { id, color, count } of Object.values(cards))
      for (const c of color === "each" ? colorIds : [color])
        for (let i = 0; i < count; i++) all.push({ id: all.length + 1, card: id, ...(c !== "wild" && { color: c }) });
    this.#pile = shuffle(rng, all);
    // Die Startkarte ist farbig und ohne Effekt. Sie wird vor dem Austeilen gezogen, damit sicher eine da ist.
    const first = this.#pile.findIndex((c) => c.color && !cards[c.card].effects.length);
    const [card] = this.#pile.splice(first, 1);
    this.#pile = shuffle(rng, this.#pile);
    this.lay(card);
  }

  get size() {
    return this.#pile.length;
  }
  // So viele Karten lassen sich noch ziehen, die Ablage unter der obersten Karte mitgezählt.
  get available() {
    return this.#pile.length + Math.max(0, this.discard.length - 1);
  }
  get top() {
    return this.discard[this.discard.length - 1];
  }

  lay(card: HandCard, seat?: number) {
    this.discard.push({ n: ++this.count, card, color: card.color, seat });
  }

  // Unter die Ablage, ohne die oberste Karte zu ändern (`discardColor`). Negative Nummern, damit am Tisch nichts fliegt.
  bury(cards: readonly HandCard[]) {
    this.discard.unshift(...cards.map((card) => ({ n: -++this.buried, card, color: card.color })));
  }

  // Eine Karte oder nichts. `mixed` meldet, dass die Ablage dafür neu gemischt wurde; wild verliert dabei seine Farbe,
  // weil die gewählte Farbe nur an der Ablage hängt.
  draw(mixed: () => void): HandCard | undefined {
    if (!this.#pile.length && this.discard.length > 1) {
      this.#pile = shuffle(this.rng, this.discard.splice(0, this.discard.length - 1).map((laid) => laid.card));
      mixed();
    }
    return this.#pile.pop();
  }
}
