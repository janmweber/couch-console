import { ledges, boxes, blockRow, ledgeRow } from "../shared/platformer.ts";
import { key, spawn, tile, world, neutralize, type Runner } from "../shared/platformer.ts";

export function createRunner() {
  return {
    x: spawn.x * tile, y: spawn.y * tile, vx: 0, vy: 0,
    grounded: true, mask: 0, leftAt: -Infinity, pressedAt: -Infinity,
    jumps: 0,
  };
}
export type Body = ReturnType<typeof createRunner>;

function jump(b: Body) {
  b.vy = b.mask & key.jump ? -260 : -120;
  b.grounded = false;
  b.leftAt = b.pressedAt = -Infinity;
  b.jumps++;
}

// Flanken sofort in Eingangsreihenfolge auswerten, auch zwischen zwei Schritten.
export function input(b: Body, bits: number, now: number) {
  const previous = b.mask;
  b.mask = neutralize(bits);
  if (!(previous & key.jump) && b.mask & key.jump) {
    b.pressedAt = now;
    if (b.grounded || now - b.leftAt <= 90) jump(b);
  }
  if (!(b.mask & key.jump)) b.vy = Math.max(b.vy, -120);
}

export function resetInput(b: Body) {
  b.mask = 0;
  b.pressedAt = -Infinity;
}

// Bei höchstens 5,34 px pro Schritt wird je Achse höchstens eine neue
// Tilegrenze erreicht. Rechte und untere Kante sind exklusiv.
function blocked(b: Runner, grid: string[]) {
  for (let y = Math.floor((b.y - 15) / tile); y < b.y / tile; y++) {
    for (let x = Math.floor((b.x - 6) / tile); x < (b.x + 6) / tile; x++) {
      if (x < 0 || x >= grid[0].length || grid[y]?.[x] === "#") return true;
    }
  }
  return false;
}

export function step(b: Body, now: number, grid = world.grid) {
  const dir = b.mask & key.left ? -1 : b.mask & key.right ? 1 : 0;
  const target = dir * (b.mask & key.run ? 160 : 96);
  const accel = !b.grounded ? 300 : !dir ? 420 : b.vx * dir < 0 ? 900 : 560;
  b.vx += Math.max(-accel / 60, Math.min(accel / 60, target - b.vx));
  b.x += b.vx / 60;
  if (blocked(b, grid)) {
    b.x = b.vx > 0
      ? Math.floor((b.x + 6) / tile) * tile - 6
      : Math.ceil((b.x - 6) / tile) * tile + 6;
    b.vx = 0;
  }

  const supported = b.grounded;
  b.grounded = false;
  b.vy = Math.min(320, b.vy + 640 / 60);
  const before = b.y;
  b.y += b.vy / 60;
  let hit: number | undefined;
  if (grid === world.grid) {
    const overlaps = (col: number, width: number) =>
      b.x + 6 > col * tile && b.x - 6 < (col + width) * tile;
    const top = ledgeRow * tile;
    const bottom = (blockRow + 1) * tile;
    if (before <= top && b.y > top && ledges.some(col => overlaps(col, 3))) {
      b.y = top;
      b.vy = 0;
      b.grounded = true;
    }
    if (before - 15 >= bottom && b.y - 15 < bottom) {
      hit = boxes.find(col => overlaps(col, 1));
      if (hit !== undefined) {
        b.y = bottom + 15;
        b.vy = 0;
      }
    }
  }
  if (blocked(b, grid)) {
    if (b.vy > 0) {
      b.y = Math.floor(b.y / tile) * tile;
      b.grounded = true;
    } else {
      b.y = Math.ceil((b.y - 15) / tile) * tile + 15;
    }
    b.vy = 0;
  }
  if (supported && !b.grounded) b.leftAt = now;
  if (b.grounded && now - b.pressedAt <= 100) jump(b);
  return hit;
}
