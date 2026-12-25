// Ebbe & Flut: Regeln des Schatz-Hafens – vier Türme, in die alle einzahlen. Hier liegen nur die Einsätze, wem ein Turm gehört
// und was er bringt, rechnen `investIn` und `raidIn`.
import { freshTowers, investIn, pearlsIn, raidIn, towerAt, type HarborTower, type TowerId } from "../../../shared/partyBoards/harbor.ts";
import { pick, type Rng } from "../../tavern/rng.ts";
import type { BoardRules } from "./rules.ts";

export function harborRules(rng: Rng): BoardRules {
  let towers = freshTowers();
  const change = (id: TowerId, next: (tower: HarborTower) => HarborTower) => {
    const before = towers.find((t) => t.id === id)!;
    const after = next(before);
    towers = towers.map((t) => (t === before ? after : t)); // Schon verschickte Ansichten bleiben, wie sie waren.
    return { before, after };
  };
  return {
    price: 0,
    towers: {
      at: towerAt,
      invest: (seat, id, coins) => change(id, (tower) => investIn(tower, seat, coins)),
      raid: (id, coins) => change(id, (tower) => raidIn(tower, coins)),
      pearls: (seat) => pearlsIn(towers, seat),
    },
    state: () => ({ id: "harbor", towers }),
    toll: () => 0,
    sold: () => undefined,
    event: () => (rng.int(2) ? pick(rng, ["grant", "bonus", "tax"] as const) : undefined),
    roundOver: () => false,
  };
}
