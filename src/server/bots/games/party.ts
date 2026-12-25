import type { PartyView } from "../../../shared/party.ts";
import { suggest } from "../../party/auto.ts";
import type { TurnAdapter } from "../types.ts";

// Ebbe & Flut: Alle Entscheidungen fallen in `suggest`, allein aus der Ansicht des eigenen Platzes: Weg, Perle und Türme,
// Gegenstände, Shop, Klau-Stand, Ereignisse und Duell. Hier steht nur, wie lange der Bot überlegt.
export const party: TurnAdapter<PartyView> = {
  memory: () => undefined,
  cue({ game }) {
    const ask = game.me?.ask;
    if (game.paused || !ask) return;
    // Wo es nichts zu wählen gibt, geht es flott.
    const plain = ask.kind === "draw" || (ask.kind === "roll" && !ask.uses.length);
    return { key: String(game.step), delay: plain ? "tap" : "think" };
  },
  act({ game }) {
    const action = game.paused ? undefined : suggest(game);
    return action && ["party", game.id, game.step, action];
  },
};
