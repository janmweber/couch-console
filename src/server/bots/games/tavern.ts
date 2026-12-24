import type { DiceVariant, TavernAction, TavernView } from "../../../shared/tavern/types.ts";
import {
  aimAutopilot,
  deckAutopilot,
  diceAutopilot,
  liesAutopilot,
  pokerAutopilot,
} from "../../tavern/autopilot.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { TurnAdapter } from "../types.ts";

const chance = (rng: Rng, percent: number) => rng.int(100) < percent;

// Der Autopilot der Kneipe spielt nur auf Nummer sicher. Hier kommen Zweifel, Erhöhen und Aussteigen dazu.
function choose({ me, mode, variant, deck, dice }: TavernView, rng: Rng): TavernAction | undefined {
  if (!me) return;
  const { legal, hand = [] } = me;
  if (legal.trigger) return { type: "trigger" };
  if (legal.aim?.length) return { type: "aim", target: aimAutopilot(legal.aim, rng) };
  if (legal.poker) {
    const { check, call, raise, coward, swap } = legal.poker;
    if (swap && hand.length && chance(rng, 10)) return { type: "swap", card: hand[rng.int(hand.length)].id };
    if (call && coward && chance(rng, 15)) return { type: "coward" };
    if (call && chance(rng, 10)) return { type: "fold" };
    if (raise && chance(rng, 15)) return { type: "raise" };
    return pokerAutopilot(check);
  }
  if (mode === "dice" && dice && (legal.bid || legal.liar)) {
    if (legal.spotOn && chance(rng, 5)) return { type: "spotOn" };
    const move = diceAutopilot(me.dice ?? [], dice.bid, dice.total, variant as DiceVariant);
    return move.type === "liar" ? move : { type: "bid", ...move.bid };
  }
  if (!deck || (!legal.play && !legal.liar)) return;
  if (legal.liar && (legal.forcedLiar || chance(rng, 20))) return { type: "liar" };
  if (variant === "lies") return liesAutopilot(hand, deck.tableRank, deck.last?.count ?? 0, rng);
  return deck.tableRank && deckAutopilot(hand, deck.tableRank, false, rng, !!legal.liar);
}

export const tavern: TurnAdapter<TavernView> = {
  memory: () => undefined,
  // Ohne Zugrecht ist `legal` leer, auch in der Pause.
  cue({ game }) {
    if (game.me && Object.values(game.me.legal).some(Boolean)) return { key: game.phase + game.turn, delay: "think" };
  },
  act({ game, rng }) {
    const action = choose(game, rng);
    return action && ["tavern", game.id, game.turn, action];
  },
};
