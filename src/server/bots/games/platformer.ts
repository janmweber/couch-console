import { key, tile, world, type PlatformerView, type Runner } from "../../../shared/platformer.ts";
import type { LiveAdapter } from "../types.ts";

type Memory = { jump: boolean };

const solid = (col: number, row: number) => world.grid[row]?.[col] === "#";

// Steht in den nächsten Pixeln eine Stufe im Weg oder fehlt der Boden? Eine tiefere Ebene ist keine Lücke.
function blocked({ x, y }: Runner) {
  const col = Math.floor((x + 6 + 12) / tile);
  const feet = Math.floor(y / tile);
  if (solid(col, feet - 1)) return true;
  return !world.grid.slice(feet).some((row) => row[col] === "#");
}

// Sprungwerk: läuft nach rechts, ohne Rennen, und hält jeden Sprung bis zur Landung.
export const platformer: LiveAdapter<PlatformerView, Memory> = {
  every: 100,
  memory: () => ({ jump: false }),
  act({ game, memory }) {
    if (game.phase !== "running" || game.paused || !game.runner) {
      memory.jump = false;
      return [];
    }
    // Ein Sprung braucht einen neuen Druck, nach der Landung wird die Taste also erst losgelassen.
    memory.jump = game.runner.grounded ? !memory.jump && blocked(game.runner) : memory.jump;
    return [["platformerInput", game.id, game.attemptId, key.right | (memory.jump ? key.jump : 0)]];
  },
};
