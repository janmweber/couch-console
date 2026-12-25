import type { PartyView } from "../../../shared/party.ts";
import { suggest } from "../../party/auto.ts";
import type { TurnAdapter } from "../types.ts";

// Ebbe & Flut: würfelt zügig, nimmt den günstigeren Weg zur Perle und kauft sie immer. Zoll, Risiko-Pfad und Gipfel-Preis
// wägt `suggest` ab. Am Schatz-Hafen läuft der Bot zum lohnendsten Turm, überbietet dort knapp oder füllt den eigenen genau bis
// zur nächsten Stufe und behält sein Geld sonst. Grundlage ist allein die Ansicht seines Platzes.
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
