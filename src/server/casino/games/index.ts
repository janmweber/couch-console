import type { TableKind } from "../../../shared/casino/types.ts";
import { blackjack } from "./blackjack.ts";
import { crash } from "./crash.ts";
import { derby } from "./derby.ts";
import { roulette } from "./roulette.ts";
import type { TableModule } from "./types.ts";

export const tableModules: Record<TableKind, TableModule> = { roulette, blackjack, crash, derby };
export const isTable = (kind: unknown): kind is TableKind =>
  typeof kind === "string" && Object.hasOwn(tableModules, kind);
