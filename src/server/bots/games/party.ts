import type { PartyView } from "../../../shared/party.ts";
import { suggest } from "../../party/auto.ts";
import type { TurnAdapter } from "../types.ts";

// Ebbe & Flut: würfelt zügig, läuft auf dem kürzeren Weg zur Perle und kauft sie immer.
export const party: TurnAdapter<PartyView> = {
  memory: () => undefined,
  cue({ game }) {
    if (!game.paused && game.me?.ask) return { key: String(game.step), delay: "think" };
  },
  act({ game }) {
    const action = game.paused ? undefined : suggest(game);
    return action && ["party", game.id, game.step, action];
  },
};
