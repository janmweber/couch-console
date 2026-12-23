import type { TableKind } from "../../../shared/casino/types.ts";
import { blackjackScene } from "./Blackjack.ts";
import { crashScene } from "./Crash.ts";
import { derbyScene } from "./Derby.ts";
import { rouletteScene } from "./Roulette.ts";
import type { SceneFactory } from "./stage.ts";

export const scenes: Record<TableKind, SceneFactory> = {
  roulette: rouletteScene,
  blackjack: blackjackScene,
  crash: crashScene,
  derby: derbyScene,
};
