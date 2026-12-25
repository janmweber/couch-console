import { dirs, leadOf, type LookDir, type LookView } from "../../../shared/lookaway.ts";
import type { Rng } from "../../tavern/rng.ts";
import type { TurnAdapter } from "../types.ts";

const announcer = 0; // Schlüssel des Ansagers im Gedächtnis, Platz 0 ist der Fernseher
const recall = 3; // so viele Blicke je Platz merkt sich ein Bot

type Memory = { step: number; looks: Map<number, LookDir[]> };

function weighted(rng: Rng, options: readonly LookDir[], weight: (dir: LookDir) => number) {
  const weights = options.map((d) => Math.max(1, Math.round(100 * weight(d))));
  let rest = rng.int(weights.reduce((a, b) => a + b, 0));
  return options[weights.findIndex((w) => (rest -= w) < 0)];
}

// Merkt sich je Auflösung einmal, wohin alle geschaut haben. Vorher steht in keiner Ansicht eine Richtung.
function watch({ look, step, catcher = announcer }: LookView, memory: Memory) {
  if (!look || memory.step === step) return;
  memory.step = step;
  for (const { seat, dir } of [...look.seats, { seat: catcher, dir: look.caller }])
    memory.looks.set(seat, [...(memory.looks.get(seat) ?? []), dir].slice(-recall));
}

// Look Away: sieht nur, was alle sehen, und schließt wie ein Mensch aus den letzten Blicken auf den nächsten.
export const lookaway: TurnAdapter<LookView, Memory> = {
  memory: () => ({ step: -1, looks: new Map() }),
  cue({ game, seat, memory, rng, pace }) {
    watch(game, memory);
    if (game.phase !== "choose" || game.paused) return;
    const me = game.seats.find((s) => s.seat === seat);
    if (!me?.alive || me.locked) return;
    // Rest des Auftakts, dann kurz zögern. Beides endet sicher vor „3!“.
    const wait = Math.max(0, leadOf(game.takt) - game.elapsed);
    return { key: String(game.step), delay: wait + (pace === "fast" ? 100 + rng.int(400) : 300 + rng.int(1_900)) };
  },
  act({ game, seat, memory, rng }) {
    const open = dirs.filter((d) => !game.blocked.includes(d));
    const past = (who: number) => memory.looks.get(who) ?? [];
    let weight: (dir: LookDir) => number;
    if (rng.int(4) === 0) weight = () => 1; // damit sich Bots nicht ausrechnen lassen
    else if (seat === game.catcher) {
      // Fänger: dorthin, wo zuletzt die meisten Überlebenden hingeschaut haben.
      const last = game.seats.filter((s) => s.alive && s.seat !== seat).map((s) => past(s.seat).at(-1));
      weight = (dir) => 1 + 0.5 * last.filter((d) => d === dir).length;
    } else {
      // Ausweicher: weg von den Lieblingsrichtungen des Fängers und nicht gleich noch einmal dieselbe.
      const feared = past(game.catcher ?? announcer);
      const own = past(seat).at(-1);
      weight = (dir) => (dir === own ? 0.6 : 1) / (1 + feared.filter((d) => d === dir).length);
    }
    return ["lookaway", game.id, game.step, { type: "look", dir: weighted(rng, open, weight) }];
  },
};
