// Ebbe & Flut: Brett „Vulkan-Gipfel“ (Spec 1.10). Eine Schraube vom Start-Camp zum Gipfel-Tempel, mit zwei Gabelungen in
// sichere Serpentine und kurzen Risiko-Pfad.
import type { BoardLayout, FieldKind, FieldZone, PartyField, PartyNode } from "../party.ts";

export const rumbleRounds = 3; // alle drei Runden bebt der Berg
export const priceSteps = [10, 20, 30] as const;
export const startPrice = 20;
export const summit: PartyNode = "top";

type Row = readonly [id: PartyNode, x: number, y: number, z: number, kind: FieldKind, next: readonly PartyNode[], zone?: FieldZone];
const rows: readonly Row[] = [
  // Vom Start-Camp nach Osten am Fuß entlang
  ["v0", -10.9, 0.1, 2.5, "blue", ["v1"]],
  ["v1", -9.2, 0.14, 4.0, "blue", ["v2"]],
  ["v2", -7.1, 0.22, 4.9, "steal", ["v3"]],
  ["v3", -4.8, 0.34, 5.6, "blue", ["v4"]],
  ["v4", -2.4, 0.48, 6.0, "event", ["v5"]],
  ["v5", 0, 0.64, 6.1, "blue", ["v6"]],
  ["v6", 2.4, 0.82, 5.9, "red", ["v7"]],
  ["v7", 4.7, 1.0, 5.2, "blue", ["a1", "g1"]],
  // Untere Serpentine um die Ostflanke
  ["a1", 7.0, 1.2, 4.35, "blue", ["a2"]],
  ["a2", 9.1, 1.42, 3.1, "shop", ["a3"]],
  ["a3", 10.4, 1.64, 1.1, "blue", ["a4"]],
  ["a4", 10.4, 1.86, -1.3, "blue", ["a5"]],
  ["a5", 9.0, 2.08, -3.3, "blue", ["v8"]],
  // Unterer Risiko-Pfad, g2 liegt auf der Hängebrücke
  ["g1", 6.1, 1.5, 2.0, "red", ["g2"], "risk"],
  ["g2", 6.7, 1.8, -1.4, "event", ["v8"], "risk"],
  // Rückseite nach Westen
  ["v8", 6.9, 2.3, -4.6, "blue", ["v9"]],
  ["v9", 4.6, 2.42, -5.3, "versus", ["v10"]],
  ["v10", 2.2, 2.54, -5.7, "red", ["v11"]],
  ["v11", -0.2, 2.66, -5.8, "blue", ["v12"]],
  ["v12", -2.6, 2.78, -5.7, "steal", ["v13"]],
  ["v13", -4.9, 2.9, -5.2, "blue", ["s1", "h1"]],
  // Obere Serpentine um die Westflanke
  ["s1", -7.1, 3.04, -4.4, "blue", ["s2"]],
  ["s2", -8.5, 3.18, -2.7, "blue", ["s3"]],
  ["s3", -8.6, 3.32, -0.5, "shop", ["s4"]],
  ["s4", -7.3, 3.46, 1.2, "blue", ["s5"]],
  ["s5", -5.2, 3.6, 2.1, "blue", ["v14"]],
  // Oberer Risiko-Pfad, h1 liegt auf der Hängebrücke
  ["h1", -4.8, 3.05, -2.4, "event", ["h2"], "risk"],
  ["h2", -4.3, 3.5, 0.1, "red", ["v14"], "risk"],
  // Letzte Kehre zum Tempel
  ["v14", -2.8, 3.74, 2.3, "blue", ["v15"]],
  ["v15", -0.3, 3.9, 2.5, "versus", ["v16"]],
  ["v16", 2.2, 4.1, 2.0, "blue", ["top"]],
  ["top", 0.9, 4.75, -0.6, "summit", []],
];
const fields = new Map<PartyNode, PartyField>(rows.map(([id, x, y, z, kind, next, zone]) => [id, { id, x, y, z, kind, next, zone }]));
export const volcano: BoardLayout = { id: "volcano", name: "Vulkan-Gipfel", start: "v0", fields };

// Sammelpunkt unter jedem Risiko-Pfad: drei Felder zurück vom ersten, vier vom zweiten Risiko-Feld.
const refuges: Record<PartyNode, PartyNode> = { g1: "v5", g2: "v5", h1: "v11", h2: "v11" };
export const refugeOf = (id: PartyNode): PartyNode | undefined => refuges[id];
export const refugeNodes: readonly PartyNode[] = [...new Set(Object.values(refuges))];
// Dieses `?` liegt am Gipfel und ändert den Preis, die übrigen wecken den Vulkan.
export const priceEvent: PartyNode = "h1";
