import { field, posed, type SliceLine, type SliceView } from "../../../shared/slice.ts";
import type { Rng } from "../../tavern/rng.ts";
import { split } from "../../slice/geometry.ts";
import { spread } from "../nav.ts";
import type { TurnAdapter } from "../types.ts";

type Memory = { blur?: number };

const blurs = [25, 60] as const; // Streuung des Augenmaßes in Promille, vom besten bis zum schlechtesten Bot
const slip = 12; // bei jedem so vielten Schnitt rutscht die Hand aus und die Streuung verdoppelt sich
const half = 460; // halbe Länge des Strichs, ragt über jede Figur hinaus

// Annähernd normalverteilt mit Streuung 1.
const wobble = (rng: Rng) => Array.from({ length: 6 }, () => spread(rng, 1)).reduce((a, b) => a + b, 0) / Math.SQRT2;

// Strich in Richtung `turn`, um `offset` aus der Feldmitte gerückt.
function strike(turn: number, offset: number): SliceLine {
  const [dx, dy] = [Math.cos(turn), Math.sin(turn)];
  const [x, y] = [field / 2 - dy * offset, field / 2 + dx * offset];
  return [x - dx * half, y - dy * half, x + dx * half, y + dy * half];
}

// Perfect Slice: schätzt die Mitte der Figur, die auch auf jedem Handy zu sehen ist, und liegt dabei so daneben wie ein
// Mensch. Fremde Schnitte kommen in keiner Ansicht vor.
export const slice: TurnAdapter<SliceView, Memory> = {
  memory: () => ({}),
  // `me` fehlt bei Zuschauern. „solve“ passt nicht als Denkzeit, es reicht bis zum Ende der Schnittzeit.
  cue({ game, rng, pace }) {
    if (game.phase !== "cut" || game.paused || !game.figure || !game.me || game.me.locked) return;
    return { key: String(game.step), delay: pace === "fast" ? 400 + rng.int(600) : 2_500 + rng.int(4_500) };
  },
  act({ game, rng, memory }) {
    if (!game.figure) return;
    // Jeder Bot zieht einmal je Partie sein Können, sonst wären alle gleich gut.
    memory.blur ??= blurs[0] + rng.int(blurs[1] - blurs[0] + 1);
    const blur = memory.blur * (rng.int(slip) ? 1 : 2);
    const shape = posed(game.figure);
    const turn = (rng.int(3600) * Math.PI) / 1800;
    const goal = Math.min(800, Math.max(200, 500 + blur * wobble(rng)));
    // Der Anteil der positiven Seite sinkt, je weiter der Strich in ihre Richtung rückt.
    let low = -field / 2;
    let high = field / 2;
    for (let i = 0; i < 20; i++) {
      const mid = (low + high) / 2;
      if (split(shape, strike(turn, mid)) > goal) low = mid;
      else high = mid;
    }
    return ["slice", game.id, game.step, { type: "cut", line: strike(turn, (low + high) / 2) }];
  },
};
