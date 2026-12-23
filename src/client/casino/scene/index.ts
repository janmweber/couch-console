import type { TableKind } from "../../../shared/casino/types.ts";
import { rouletteScene } from "./Roulette.ts";
import type { SceneFactory } from "./stage.ts";

export const scenes: Record<TableKind, SceneFactory> = { roulette: rouletteScene };
