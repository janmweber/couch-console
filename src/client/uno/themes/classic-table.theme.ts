// classic-table: runder Filztisch im hellen Spielzimmer. Standard-Theme und Ersatz für alle anderen.
import * as cards from "./classic-table.cards.ts";
import { effectOf } from "./classic-table/effects.ts";
import { directionRing } from "./classic-table/ring.ts";
import { room } from "./classic-table/room.ts";
import { table } from "./classic-table/table.ts";
import type { UnoThemePlugin } from "./types.ts";

export default (): UnoThemePlugin => ({
  id: "classic-table",
  ...cards,
  buildEnvironment: room,
  buildTable: table,
  buildDirectionRing: directionRing,
  onCardEffect: effectOf,
  // Texturen laufen über ctx.own, alles Übrige hängt in den Teilbäumen.
  dispose() {},
});
