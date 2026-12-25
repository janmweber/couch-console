// Ebbe & Flut: Regeln des Vulkan-Gipfels – fester Perlen-Platz im Tempel, schwankender Preis und das Grollen, das alle vom
// Risiko-Pfad holt.
import { priceEvent, priceSteps, refugeOf, rumbleRounds, startPrice, summit } from "../../../shared/partyBoards/volcano.ts";
import { pick, type Rng } from "../../tavern/rng.ts";
import type { BoardRules } from "./rules.ts";

export function volcanoRules(rng: Rng): BoardRules {
  let price: number = startPrice,
    rumbleLeft = rumbleRounds;
  // Immer ein anderer Preis, sonst sähe der Wechsel nach nichts aus.
  const reprice = () => {
    price = pick(
      rng,
      priceSteps.filter((step) => step !== price),
    );
  };
  return {
    pearl: summit,
    get price() {
      return price;
    },
    state: () => ({ id: "volcano", rumbleLeft }),
    toll: () => 0,
    sold: reprice,
    event(at) {
      if (at !== priceEvent) {
        if (!rng.int(2)) return;
        if (rng.int(3)) return "shift";
      }
      reprice();
      return "price";
    },
    roundOver: () => --rumbleLeft === 0,
    shift(midRound) {
      rumbleLeft = rumbleRounds + (midRound ? 1 : 0);
      return { kind: "rumble", push: refugeOf };
    },
  };
}
