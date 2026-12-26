// UNO: ein vernünftiger Zug, allein aus der Ansicht eines Platzes. Für abgelaufene Fristen und als Grundlage der Bots.
import { colorIds, sortHand, type ColorId, type HandCard, type UnoAction, type UnoView } from "../../shared/uno.ts";

const countOf = (hand: readonly HandCard[], color?: ColorId) => hand.filter((c) => c.color === color).length;

export const favorite = (hand: readonly HandCard[]): ColorId =>
  colorIds.reduce((best, color) => (countOf(hand, color) > countOf(hand, best) ? color : best));

export function suggest({ me, top, edition }: UnoView): UnoAction | undefined {
  if (!me || !top) return;
  const { can, hand } = me;
  if (can.colors) return { type: "color", color: favorite(hand) };
  // Die häufigste eigene Farbe zuerst, darin die meisten Punkte. wild bleibt bis zuletzt.
  const rank = (c: HandCard) => (c.color ? 1_000 * countOf(hand, c.color) + edition.cards[c.card].points : -1);
  const [best] = sortHand(edition, hand)
    .filter((c) => can.play.includes(c.id))
    .sort((a, b) => rank(b) - rank(a));
  if (best) return { type: "play", card: best.id, on: top.n };
  if (can.keep) return { type: "keep" };
  if (can.draw !== undefined) return { type: "draw" };
}
