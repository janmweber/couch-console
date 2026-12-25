// classic-city: Holztisch mit kleiner Spielzeugstadt in der Brettmitte. Standard-Theme und Ersatz für alle anderen.
// Meilenstein 1 kennt nur das Tageslicht; `lighting` wirkt ab Meilenstein 3.
import { drawTile } from "./classic-city/faces.ts";
import { boardFrame, environment } from "./classic-city/room.ts";
import { gameBuilding, town } from "./classic-city/town.ts";
import type { MonopolyThemePlugin } from "./types.ts";

export default (): MonopolyThemePlugin => ({
  id: "classic-city",
  buildEnvironment: environment,
  buildBoardFrame: boardFrame,
  renderTileFace: drawTile,
  buildCenterpiece: town,
  buildBuilding: gameBuilding,
  // Texturen laufen über ctx.own, alles Übrige hängt in den Teilbäumen.
  dispose() {},
});
