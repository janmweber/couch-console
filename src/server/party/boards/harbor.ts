// Ebbe & Flut: Regeln des Schatz-Hafens – vier Türme, in die alle einzahlen. Hier liegen nur die Einsätze, wem ein Turm gehört
// und was er bringt, rechnet `investIn`.
import { freshTowers, investIn, pearlsIn, towerAt } from "../../../shared/partyBoards/harbor.ts";
import type { BoardRules } from "./rules.ts";

export function harborRules(): BoardRules {
  let towers = freshTowers();
  return {
    price: 0,
    towers: {
      at: towerAt,
      invest(seat, id, coins) {
        const before = towers.find((t) => t.id === id)!;
        const after = investIn(before, seat, coins);
        towers = towers.map((t) => (t === before ? after : t)); // Schon verschickte Ansichten bleiben, wie sie waren.
        return { before, after };
      },
      pearls: (seat) => pearlsIn(towers, seat),
    },
    state: () => ({ id: "harbor", towers }),
    toll: () => 0,
    sold: () => undefined,
    event: () => undefined, // Ereignisse des Hafens kommen mit M2.
    roundOver: () => false,
  };
}
