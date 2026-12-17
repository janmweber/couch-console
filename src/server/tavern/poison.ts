import { startLives } from "../../shared/tavern/dice.ts";

// Gift ist deterministisch: jede getrunkene Flasche kostet ein Leben, bei 0 ist man raus.
export type Poison = { lives: number };

export function bottles(): Poison {
  return { lives: startLives };
}

export function drink(p: Poison): "survive" | "dead" {
  p.lives = Math.max(0, p.lives - 1);
  return p.lives === 0 ? "dead" : "survive";
}
