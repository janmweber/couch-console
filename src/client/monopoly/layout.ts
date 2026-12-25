// Monopoly: Maße und Lage aller Felder, rein und ohne `three`. Eine Einheit ist eine Feldbreite, y = 0 die Brettfläche.
// Los liegt vorn rechts, gezogen wird im Uhrzeigersinn. +z zeigt zum Betrachter.
import { jailTile } from "../../shared/monopoly.ts";

export const tileWidth = 1;
export const tileDepth = 1.6;
export const tileHeight = 0.08;
export const gap = 0.03; // Fuge zwischen zwei Feldern
export const edge = 12.2; // Kantenlänge des Spielfelds
export const centerSize = 9;
export const baseHeight = 0.35; // Sockel unter der Brettfläche

export type Circle = { x: number; z: number; r: number };
export type Rect = { x: number; z: number; w: number; d: number };
export type Spot = { x: number; z: number };

// Hier baut kein Theme höher als 0,05: Würfelplatz und Kartenstapel.
export const keepOut: { dice: Circle; chance: Rect; chest: Rect } = {
  dice: { x: 0, z: 2.9, r: 1.35 },
  chance: { x: -3.05, z: 2.75, w: 2, d: 2 },
  chest: { x: 3.05, z: 2.75, w: 2, d: 2 },
};

export const isCorner = (index: number) => index % 10 === 0;

// Mitte des Felds und Drehung um die Hochachse. Lokal zeigt +z nach außen, −x in Zugrichtung.
export function tilePose(index: number): Spot & { yaw: number } {
  const k = index % 10;
  const yaw = (-Math.floor(index / 10) * Math.PI) / 2;
  return { ...turned(k ? 5 - k : 5.3, 5.3, yaw), yaw };
}

function turned(x: number, z: number, yaw: number): Spot {
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  return { x: x * c + z * s, z: z * c - x * s };
}

// Punkt auf einem Feld, `u` quer und `v` nach außen.
export function onTile(index: number, u: number, v: number): Spot {
  const { x, z, yaw } = tilePose(index);
  const d = turned(u, v, yaw);
  return { x: x + d.x, z: z + d.z };
}

// Zelle in der inneren Ecke des Gefängnisfelds. Besuch steht auf dem Streifen außen herum.
export const cell = { u: -0.27, v: -0.27, size: 1.05 };

export const jailCorner = tilePose(jailTile);

// Siegerehrung vorn auf dem Würfelplatz, bei geteiltem Sieg nebeneinander.
export const podium = (place: number, count: number): Spot => ({ x: (place - (count - 1) / 2) * 1.7, z: keepOut.dice.z });
export const podiumScale = 0.72;

// Stellplätze für 1 bis 6 Figuren auf einem Feld.
const places: readonly (readonly [u: number, v: number])[][] = [
  [[0, 0.05]],
  [[-0.24, 0.05], [0.24, 0.05]],
  [[-0.24, -0.12], [0.24, -0.12], [0, 0.32]],
  [[-0.24, -0.16], [0.24, -0.16], [-0.24, 0.3], [0.24, 0.3]],
  [[-0.24, -0.36], [0.24, -0.36], [-0.24, 0.03], [0.24, 0.03], [0, 0.42]],
  [[-0.24, -0.36], [0.24, -0.36], [-0.24, 0.03], [0.24, 0.03], [-0.24, 0.42], [0.24, 0.42]],
];
const visitors: readonly (readonly [u: number, v: number])[] = [
  [-0.5, 0.56], [-0.02, 0.56], [0.56, 0.56], [0.56, 0.06], [0.56, -0.42], [-0.26, 0.56],
];

export function standAt(index: number, place: number, count: number, jailed: boolean): Spot {
  if (index === jailTile && !jailed) return onTile(index, ...visitors[place % visitors.length]);
  const [u, v] = places[Math.min(count, places.length) - 1][place % places.length] ?? [0, 0];
  if (jailed) return onTile(index, cell.u + u, cell.v + v * 0.75);
  return isCorner(index) ? onTile(index, u * 1.5, v * 1.2) : onTile(index, u, v);
}

// Ab vier Figuren auf einem Feld stehen sie kleiner.
export const figureScale = (count: number) => (count > 3 ? 0.24 : 0.3);
