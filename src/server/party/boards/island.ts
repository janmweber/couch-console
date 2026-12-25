// Ebbe & Flut: Regeln der Sonnen-Insel – Gezeiten, Zoll und eine Perlmuschel, die nach jedem Kauf umzieht.
import { zoneOf, type PartyTide } from "../../../shared/party.ts";
import { pearlSpots, shoreOf, startToll, tideRounds } from "../../../shared/partyBoards/island.ts";
import { pick, type Rng } from "../../tavern/rng.ts";
import type { BoardRules } from "./rules.ts";

export function islandRules(rng: Rng): BoardRules {
  const toll = startToll;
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
    event: () => undefined, // Ereignisse der Insel kommen mit M2.
    roundOver: () => --tideLeft === 0,
    shift(midRound) {
      tide = tide === "ebb" ? "flood" : "ebb";
      tideLeft = tideRounds + (midRound ? 1 : 0);
      return { kind: "tide", push: (at) => (tide === "flood" ? shoreOf(at) : undefined) };
    },
  };
}
