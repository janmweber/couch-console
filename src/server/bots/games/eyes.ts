import type { EyesView } from "../../../shared/eyes.ts";
import type { TurnAdapter } from "../types.ts";

// Augen auf!: tippt nach einer Lesepause eine der vier Antworten. Der Bot kennt nur seine Handy-Ansicht, also weder die
// Szene noch die Lösung, und liegt deshalb im Schnitt bei jeder vierten Frage richtig (Spec 3.6).
export const eyes: TurnAdapter<EyesView> = {
  memory: () => undefined,
  // `me` fehlt bei Zuschauern.
  cue({ game }) {
    if (game.phase === "answer" && !game.paused && game.ask && game.me && !game.me.locked)
      return { key: String(game.step), delay: "read" };
  },
  act({ game, rng }) {
    if (game.ask) return ["eyes", game.id, game.step, { type: "lock", choice: rng.int(game.ask.options.length) }];
  },
};
