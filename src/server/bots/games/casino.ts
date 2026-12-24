import { dealerStands, handValue } from "../../../shared/casino/blackjack.ts";
import { flightMs } from "../../../shared/casino/crash.ts";
import { derbySpots } from "../../../shared/casino/derby.ts";
import { outsideSpots, spots } from "../../../shared/casino/roulette.ts";
import {
  minStake,
  roomFor,
  slipSum,
  type CasinoAction,
  type CasinoTable,
  type CasinoView,
  type TableKind,
} from "../../../shared/casino/types.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { TurnAdapter, BotCue, GameAction } from "../types.ts";

// Je Setzphase: wie viele Einsätze noch kommen. `target`: Ausstieg der Rakete in Hundertsteln.
type Memory = { round: number; bets: number; target: number };

function spotFor(kind: TableKind, rng: Rng) {
  if (kind === "blackjack") return "hand";
  if (kind === "crash") return "rocket";
  const list = kind === "derby" ? derbySpots : rng.int(100) < 70 ? outsideSpots : spots;
  return list[rng.int(list.length)];
}

// 2 bis 10 % des Guthabens, auf die Schrittweite gerundet.
function amountFor(chips: number, room: number, rng: Rng) {
  const wish = Math.floor((chips * (2 + rng.int(9))) / 100 / minStake) * minStake;
  return Math.min(room, Math.max(minStake, wish));
}

function playing(table: CasinoTable, seat: number): BotCue | undefined {
  const { game, stakes } = table;
  if (!stakes?.some((s) => s.seat === seat)) return;
  if (game.kind === "blackjack" && game.turn?.seat === seat) return { key: "hand" + game.turn.n, delay: "think" };
}

export const casino: TurnAdapter<CasinoView, Memory> = {
  memory: () => ({ round: -1, bets: 0, target: 0 }),
  cue({ game, seat, memory, rng }) {
    const { me, table, phase } = game;
    if (!me || game.paused || (phase !== "lounge" && phase !== "table")) return;
    if (me.spectator) return { key: "join", delay: "think" };
    if (me.canCredit) return { key: "credit", delay: "think" };
    if (!table) return;
    if (table.stage === "bet") {
      if (memory.round !== game.step) {
        memory.round = game.step;
        memory.bets = table.game.kind === "roulette" ? 1 + rng.int(2) : 1;
        memory.target = 120 + rng.int(181);
      }
      return table.ready.includes(seat) ? undefined : { key: "bet" + game.step, delay: "think" };
    }
    if (table.stage !== "play") return;
    const { game: round } = table;
    if (round.kind !== "crash") return playing(table, seat);
    const flying = round.beat?.name === "flight" && table.stakes?.some((s) => s.seat === seat);
    if (flying && !round.outs.some((o) => o.seat === seat))
      return { key: "flight" + game.step, delay: flightMs(memory.target) - round.beat!.elapsed };
  },
  act({ game, seat, memory, rng }) {
    const { me, table } = game;
    const send = (action: CasinoAction): GameAction => ["casino", game.id, game.step, action];
    if (!me) return;
    if (me.spectator) return send({ type: "join" });
    if (me.canCredit) return send({ type: "credit" });
    if (!table) return;
    if (table.stage === "bet") {
      const chips = game.accounts.find((a) => a.seat === seat)?.chips ?? 0;
      const room = roomFor(chips, table.limit, slipSum(me.slip ?? []));
      // Gezählt wird der Versuch: Auch wenn ein Einsatz abgelehnt wird, folgt am Ende „Bereit“.
      if (memory.bets-- > 0 && room >= minStake)
        return send({ type: "place", spot: spotFor(table.game.kind, rng), amount: amountFor(chips, room, rng) });
      return send({ type: "ready", ready: true });
    }
    const { game: round } = table;
    if (round.kind === "crash") return send({ type: "play", move: { type: "cashout" } });
    if (round.kind !== "blackjack" || !round.turn) return;
    const cards = round.hands.find((h) => h.seat === seat)?.cards ?? [];
    const type = handValue(cards).sum < dealerStands ? "hit" : "stand";
    return send({ type: "play", move: { type, turn: round.turn.n } });
  },
};
