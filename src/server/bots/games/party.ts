import { miniOf, type MiniKind, type PartyView } from "../../../shared/party.ts";
import { suggest } from "../../party/auto.ts";
import type { BotContext, GameAction, LiveAdapter, TurnAdapter } from "../types.ts";
import { balloon } from "./balloon.ts";
import { blast } from "./blast.ts";
import { flags } from "./flags.ts";
import { ice } from "./ice.ts";
import { lookaway } from "./lookaway.ts";
import { potato } from "./potato.ts";
import { slice } from "./slice.ts";
import { stopwatch } from "./stopwatch.ts";

// Die Bot-Adapter der Minispiele, unverändert. Gedächtnis und Ansicht kennt nur der jeweilige, deshalb `any`.
const minis: Record<MiniKind, TurnAdapter<any, any> | LiveAdapter<any, any>> = {
  flags,
  lookaway,
  balloon,
  stopwatch,
  blast,
  slice,
  ice,
  potato,
};

type Memory = { id?: string; mini?: unknown }; // Gedächtnis des laufenden Minispiels

// Das laufende Minispiel aus Sicht seines eigenen Adapters: Er bekommt nur die eingebettete Ansicht dieses Platzes.
function embedded(ctx: BotContext<PartyView, Memory>) {
  const { game, seat, memory, rng, pace } = ctx;
  const play = miniOf(game);
  if (!play || game.paused || play.view.phase === "finished") return;
  const adapter = minis[play.kind];
  const { id } = play.view;
  if (memory.id !== id) Object.assign(memory, { id, mini: adapter.memory() });
  const context = {
    game: play.view,
    seat,
    memory: memory.mini,
    rng,
    pace,
    // Bumper Balls zeigt die Scholle nur am Fernseher.
    get screen() {
      return ctx.screen?.bonus?.game.view;
    },
  };
  return { adapter, id, context };
}

// Die Aktion eines Minispiels als Eingabe `bonus` der Partie
function relay(game: PartyView, id: string, step: number, action: unknown): GameAction {
  return ["party", game.id, game.step, { type: "bonus", input: { id, step, action } }];
}

// Ein Takt-Spiel darf Stick und Rempler zugleich senden. Die Partie nimmt nur eine Aktion an, also gehen beide in eine.
function live(game: PartyView, sent: readonly GameAction[]) {
  const [first, second] = sent;
  if (!first) return;
  if (first[0] === "iceStick") {
    const [, id, round, x, y] = first;
    return relay(game, id, round, { type: "stick", x, y, dash: !!second });
  }
  const [, id, step, action] = first as [string, string, number, unknown];
  return relay(game, id, step, action);
}

// Ebbe & Flut: Alle Entscheidungen auf dem Brett fallen in `suggest`, allein aus der Ansicht des eigenen Platzes: Weg,
// Perle und Türme, Gegenstände, Shop, Klau-Stand, Ereignisse und Duell. Hier steht nur, wie lange der Bot überlegt.
// Im Minispiel entscheidet dessen Adapter, hier wird seine Aktion nur als `bonus` verpackt.
export const party: TurnAdapter<PartyView, Memory> = {
  memory: () => ({}),
  cue(ctx) {
    const { game } = ctx;
    // Die Partie zählt Bots selbst als bereit. Das hier greift nur, wo sie nicht als Bot gemeldet sind.
    if (game.phase === "ready")
      return !game.paused && game.role === "pad" && !game.ready!.includes(ctx.seat) ? { key: String(game.step), delay: "tap" } : undefined;
    if (game.phase === "bonus") {
      const mini = embedded(ctx);
      if (!mini) return;
      // Ein Takt-Spiel läuft hier als Kette gleich langer Denkzeiten.
      if ("every" in mini.adapter) return { key: mini.id, delay: mini.adapter.every };
      const cue = mini.adapter.cue(mini.context);
      return cue && { key: `${mini.id}:${cue.key}`, delay: cue.delay };
    }
    const ask = game.me?.ask;
    if (game.paused || !ask) return;
    // Wo es nichts zu wählen gibt, geht es flott.
    const plain = ask.kind === "draw" || (ask.kind === "roll" && !ask.uses.length);
    return { key: String(game.step), delay: plain ? "tap" : "think" };
  },
  act(ctx) {
    const { game } = ctx;
    if (game.phase === "ready") return game.paused ? undefined : ["party", game.id, game.step, { type: "ready" }];
    if (game.phase === "bonus") {
      const mini = embedded(ctx);
      if (!mini) return;
      if ("every" in mini.adapter) return live(game, mini.adapter.act(mini.context));
      const sent = mini.adapter.act(mini.context);
      if (!sent) return;
      // Alle Zug-Minispiele senden [Event, Partie-ID, Schritt, Aktion].
      const [, id, step, action] = sent as [string, string, number, unknown];
      return relay(game, id, step, action);
    }
    const action = game.paused ? undefined : suggest(game);
    return action && ["party", game.id, game.step, action];
  },
};
