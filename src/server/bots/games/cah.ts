import type { CahAction, CahView } from "../../../shared/cah.ts";
import { shuffle, type Rng } from "../../tavern/rng.ts";
import type { TurnAdapter, BotDelay } from "../types.ts";

// Aufgedeckte Einreichungen, die dieser Platz wählen darf. Der Zar hat keine eigene.
const choices = (game: CahView) =>
  game.submissions.flatMap(({ id }) => (id && id !== game.me?.own ? [id] : []));

// Was dieser Platz gerade zu tun hat; Karten und Kür werden erst beim Handeln ausgelost.
function duty(game: CahView, seat: number, fast: boolean): { type: CahAction["type"]; delay: BotDelay } | undefined {
  const { me, phase } = game;
  if (!me || game.paused) return;
  const czar = game.czar === seat;
  if (phase === "select" && !czar && !me.submitted && me.hand.length >= game.black!.pick)
    return { type: "submit", delay: "think" };
  // Im Demokratie-Modus deckt der Host auf, dort ist niemand Zar.
  if (phase === "reveal" && czar) return { type: "reveal", delay: "read" };
  if (phase === "judge" && (game.mode === "vote" ? !me.voted : czar) && choices(game).length)
    return { type: "pick", delay: "think" };
  // Sonst läuft das Ergebnis von selbst weiter, damit alle es lesen können.
  if (phase === "result" && czar && fast) return { type: "next", delay: "read" };
}

function perform(type: CahAction["type"], game: CahView, rng: Rng): CahAction | undefined {
  if (type === "submit") {
    const cards = shuffle(rng, game.me!.hand).slice(0, game.black!.pick);
    return { type, cards: cards.map(({ id }) => ({ card: id })) };
  }
  if (type === "pick") {
    const ids = choices(game);
    return { type, submission: ids[rng.int(ids.length)] };
  }
  if (type === "reveal" || type === "next") return { type };
}

export const cah: TurnAdapter<CahView> = {
  memory: () => undefined,
  cue({ game, seat, pace }) {
    const due = duty(game, seat, pace === "fast");
    return due && { key: game.step + due.type, delay: due.delay };
  },
  act({ game, seat, pace, rng }) {
    const due = duty(game, seat, pace === "fast");
    const action = due && perform(due.type, game, rng);
    return action && ["cah", game.id, game.step, action];
  },
};
