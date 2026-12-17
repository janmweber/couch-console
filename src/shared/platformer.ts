import level from "./platformer/levels/1-1.json" with { type: "json" };

export const tile = 16;
export const stepMs = 1000 / 60;
export const key = { left: 1, right: 2, up: 4, down: 8, run: 16, jump: 32 };
export const world = level;
export const goal = level.entities[0];
export const spawn = level.spawns[0];

if (
  level.schemaVersion !== 1 || level.tileSize !== tile ||
  level.grid.length !== level.height ||
  level.grid.some(row => row.length !== level.width || /[^.#]/.test(row)) ||
  level.entities.length !== 1 || goal.type !== "goal" ||
  ![spawn, goal].every(({ x, y }) =>
    level.grid[y - 1]?.[x] === "." && level.grid[y]?.[x] === "#")
) throw Error("Ungültige Windwiese");

export function neutralize(bits: number) {
  if ((bits & 3) === 3) bits &= ~3;
  if ((bits & 12) === 12) bits &= ~12;
  return bits;
}

export type Runner = { x: number; y: number; vx: number; grounded: boolean };
export type PlatformerView = {
  id: string;
  level: string;
  seat: number;
  phase: "brief" | "running" | "retry" | "clear" | "finished";
  paused: boolean;
  attempt: number;
  attemptId: string;
  lives: number;
  seconds: number;
  score: number;
  reserve: boolean;
  drop?: { x: number; y: number };
  bump?: { x: number; tick: number };
  tick: number;
  time: number;
  jumps: number;
  runner?: Runner;
};

// Zusatzflächen der Windwiese. Koordinaten beziehen sich auf das Tile-Raster.
export const ledges = [21, 57, 82, 99];
export const boxes = [6, 7, 8, 36, 37, 38, 64, 65, 66];
export const blockRow = 9;
export const ledgeRow = 10;
