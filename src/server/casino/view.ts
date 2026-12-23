import { slipSum, type CasinoAccount, type CasinoMe, type CasinoTable, type CasinoView } from "../../shared/casino/types.ts";
import type { Casino, Table } from "./casino.ts";
import { net, totalCredit } from "./ledger.ts";
import { merge, slipKey, type Slips } from "./slips.ts";

// Einzige Stelle, die aus dem Kern Ansichten macht. Jedes Feld wird einzeln aufgebaut. In `bet` verrät keine Ansicht
// fremde Einsätze, sondern nur, wer bereit ist.
export function project(game: Casino, seat: number, slips: Slips): CasinoView {
  return {
    id: game.id,
    step: game.step,
    phase: game.phase,
    paused: game.paused,
    setup: {
      credit: game.setup.credit,
      extra: game.setup.extra,
      interest: game.setup.interest,
      auto: game.setup.auto,
    },
    accounts: accounts(game),
    credit: credit(game),
    table: game.table && table(game, game.table, seat),
    summary: game.phase === "summary" ? game.ledger.summary() : undefined,
    me: seat ? me(game, seat, slips) : undefined,
  };
}

function credit({ lastCredit }: Casino) {
  return lastCredit && { n: lastCredit.n, seat: lastCredit.seat, amount: lastCredit.amount };
}

function accounts(game: Casino): CasinoAccount[] {
  const people = new Map(game.roster().map((p) => [p.seat, p]));
  return game.ledger.accounts.map((a) => ({
    seat: a.seat,
    name: people.get(a.seat)?.name ?? "",
    character: people.get(a.seat)?.character ?? 0,
    online: game.online(a.seat),
    chips: a.chips,
    inPlay: a.inPlay,
    startingCredit: a.startingCredit,
    extraCreditTaken: a.extraCreditTaken,
    creditCount: a.creditCount,
    totalCredit: totalCredit(a),
    net: net(a),
    roundsPlayed: a.roundsPlayed,
    biggestWin: a.biggestWin,
    totalWagered: a.totalWagered,
  }));
}

function table(game: Casino, t: Table, seat: number): CasinoTable {
  return {
    round: t.round,
    stage: t.stage,
    clock: t.left === undefined ? undefined : { left: Math.max(0, t.left), total: t.total },
    ready: [...t.ready].sort((a, b) => a - b),
    limit: game.limit,
    exit: t.exit,
    voidable: t.stage === "play" && t.game.voidable,
    stakes: t.stakes?.map((s) => ({ seat: s.seat, slip: s.slip.map(({ spot, amount }) => ({ spot, amount })) })),
    outcome: t.outcome,
    results: t.results?.map(({ seat, stake, payout }) => ({ seat, stake, payout })),
    game: t.game.view(seat, t.stage),
  };
}

function me(game: Casino, seat: number, slips: Slips): CasinoMe {
  const t = game.table;
  const spectator = !game.ledger.has(seat);
  const canCredit = game.ledger.canCredit(seat);
  if (!t || spectator || t.stage !== "bet") return { seat, spectator, canCredit };
  const last = slips.last.get(slipKey(t.module.kind, seat));
  return {
    seat,
    spectator,
    canCredit,
    slip: merge(slips.open.get(seat) ?? []),
    repeat: last && slipSum(last),
  };
}
