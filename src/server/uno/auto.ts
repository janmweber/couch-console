// UNO: ein vernünftiger Zug, allein aus der Ansicht eines Platzes (Spec 4.5). Für abgelaufene Fristen und als Grundlage
// der Bots. `roll` entscheidet nur Gleichstände, ohne ihn gewinnt der erste.
import {
  colorIds,
  effect,
  effectsFor,
  nextSeat,
  sortHand,
  type ColorId,
  type HandCard,
  type UnoAction,
  type UnoView,
} from "../../shared/uno.ts";

const countOf = (hand: readonly HandCard[], color?: ColorId) => hand.filter((c) => c.color === color).length;

// Alle mit dem besten Wert, davon der per `roll` gewählte
function best<T>(items: readonly T[], value: (item: T) => number, roll: number): T {
  const top = Math.max(...items.map(value));
  const ties = items.filter((item) => value(item) === top);
  return ties[roll % ties.length];
}

export const favorite = (hand: readonly HandCard[], roll = 0): ColorId => best(colorIds, (color) => countOf(hand, color), roll);

const handOf = ({ seats }: UnoView, seat: number) => seats.find((s) => s.seat === seat)?.handCount ?? 0;

// Was ein Handtausch oder Karussell bringt: positiv, wenn die Hand, die man bekäme, kleiner ist als die eigene danach.
function trade(view: UnoView, card: HandCard): number {
  const { me, edition, rules, seats, direction } = view;
  const { seat, hand } = me!;
  const effects = { effects: effectsFor(edition.cards[card.card], rules) };
  const kept = hand.length - 1;
  if (!kept) return 0; // die letzte Karte gewinnt, getauscht wird dann nicht
  if (effect(effects, "swapHand")) return kept - Math.min(...seats.filter((s) => s.seat !== seat).map((s) => s.handCount));
  if (effect(effects, "rotateHands")) return kept - handOf(view, nextSeat(seats.map((s) => s.seat), seat, direction, -1));
  return 0;
}

// Diese Karte würde die eigene Hand vergrößern. Dann lieber ziehen.
export const unwise = (view: UnoView, card: HandCard) => trade(view, card) < 0;

export function suggest(view: UnoView, roll = 0): UnoAction | undefined {
  const { me, top, edition, rules, seats, direction, penalty } = view;
  if (!me || !top) return;
  const { can, hand, seat } = me;
  if (can.colors) return { type: "color", color: favorite(hand, roll) };
  // Tauschen oder ziehen lassen: immer die Person mit den wenigsten Karten
  if (can.targets?.length) return { type: "target", seat: best(can.targets, (other) => -handOf(view, other), roll) };

  const options = sortHand(edition, hand).filter((c) => can.play.includes(c.id));
  // Kontern: immer, mit der kleinsten passenden Ziehkarte, farbige vor wild.
  if (penalty && options.length) {
    const cost = (c: HandCard) => (effect(edition.cards[c.card], "draw")?.amount ?? 0) * 2 + (c.color ? 0 : 1);
    return { type: "play", card: best(options, (c) => -cost(c), 0).id, on: top.n };
  }
  // Wer gleich gewinnen kann, wird gebremst.
  const urgent = handOf(view, nextSeat(seats.map((s) => s.seat), seat, direction)) <= 2;
  // Sonst die häufigste eigene Farbe zuerst, darin die meisten Punkte. wild bleibt bis zuletzt.
  const rank = (c: HandCard) => {
    const effects = { effects: effectsFor(edition.cards[c.card], rules) };
    const stops = effect(effects, "draw") || effect(effects, "targetDraw") || effect(effects, "skip") || effect(effects, "reverse");
    let value = c.color ? 1_000 * countOf(hand, c.color) + edition.cards[c.card].points : -1;
    if (effect(effects, "discardColor")) value += 2_000 * countOf(hand, c.color);
    if (trade(view, c) > 0) value += 50_000;
    if (urgent && stops) value += 100_000;
    return value;
  };
  // Ein schlechter Tausch wird nur gelegt, wenn es sonst nichts mehr zu tun gibt.
  const escape = can.keep || (can.draw ?? 0) > 0;
  const wise = options.filter((c) => !unwise(view, c));
  const choice = wise.length || escape ? wise : options;
  if (choice.length) return { type: "play", card: best(choice, rank, 0).id, on: top.n };
  if (can.keep) return { type: "keep" };
  if (can.draw !== undefined) return { type: "draw" };
}
