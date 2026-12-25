// Ebbe & Flut: Regeln der Sonnen-Insel – Gezeiten, Zoll und eine Perlmuschel, die nach jedem Kauf umzieht.
import { zoneOf, type PartyTide } from "../../../shared/party.ts";
import { pearlSpots, shoreOf, startToll, tideRounds, tollHouse } from "../../../shared/partyBoards/island.ts";
import { pick, type Rng } from "../../tavern/rng.ts";
import type { BoardRules } from "./rules.ts";

export function islandRules(rng: Rng): BoardRules {
  let toll = startToll;
  let tide: PartyTide = "ebb",
    tideLeft = tideRounds;
  // Der Platz direkt hinter dem Start wäre für die Ersten geschenkt.
  let pearl = pick(rng, pearlSpots.slice(1));
  return {
    price: 20,
    get pearl() {
      return pearl;
    },
    state: () => ({ id: "island", tide, tideLeft, toll }),
    toll: (to) => (zoneOf("island", to) === "bridge" ? toll : 0),
    sold() {
      pearl = pick(
        rng,
        pearlSpots.filter((spot) => spot !== pearl),
      );
    },
    setToll(value) {
      toll = value;
    },
    event(at) {
      if (at === tollHouse) return "toll";
      return rng.int(2) ? pick(rng, ["shift", "shift", "toll"] as const) : undefined;
    },
    roundOver: () => --tideLeft === 0,
    shift(midRound) {
      tide = tide === "ebb" ? "flood" : "ebb";
      tideLeft = tideRounds + (midRound ? 1 : 0);
      return { kind: "tide", push: (at) => (tide === "flood" ? shoreOf(at) : undefined) };
    },
  };
}
