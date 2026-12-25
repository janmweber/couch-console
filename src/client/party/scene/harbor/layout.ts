// Ebbe & Flut: Maße des Schatz-Hafens – Kai, Becken, Stege, Blickrichtung und Meeresboden. Mauern, Wasser und Bauten lesen alle
// hier, damit der Schaum genau an der Mauer liegt und nichts in der Luft steht. Das Kaipflaster liegt auf Höhe 0.
import { harbor, type TowerId } from "../../../../shared/partyBoards/harbor.ts";
import type { PartyNode } from "../../../../shared/party.ts";
import { waterLevel } from "../../motion.ts";
import { noise, profile } from "../craft.ts";

export type P2 = readonly [x: number, z: number];

export const sea = waterLevel.harbor;
export const fields = [...harbor.fields.values()];
export const at = (id: PartyNode) => harbor.fields.get(id)!;
export const plateR = 0.8; // Radius der Felder am Hafen, etwas kleiner als auf den Inseln

/* Blick: Die Kamera steht im Südosten, die Ecke zwischen Süd- und Ostkai zeigt nach vorn. */

export const view = { fov: 30, elevation: 39, azimuth: 34 } as const;
export const facing = (view.azimuth * Math.PI) / 180; // Drehung, mit der etwas zur Kamera schaut
export const rightward: P2 = [Math.cos(facing), -Math.sin(facing)]; // im Bild nach rechts

/* Umrisse: in Leserichtung der Karte im Uhrzeigersinn, x nach rechts und z nach unten */

// Südkai mit breiter Treppe zum Wasser, im Westen und Norden Platz für die Häuser, im Nordosten ein vorspringender Kai
export const flight = { x: 3.62, half: 0.95, z: 7.72 } as const; // Treppe: Mitte, halbe Breite, oberste Stufe
const south = 8.5;
export const quayEdge: readonly P2[] = [
  [9.6, 7.3], [8.4, south],
  [flight.x + flight.half, south], [flight.x + flight.half, flight.z], [flight.x - flight.half, flight.z], [flight.x - flight.half, south],
  [-11.9, south], [-13.1, 7.3],
  [-13.1, -7.6], [-8.3, -12.4],
  [12.4, -12.4],
  [12.4, -7.9], [9.6, -7.9],
];
// Rund um Turm D und die Marktbude springt der Kai ins Becken vor, ebenso im Westen vor den beiden Ständen.
export const basin = { x: 6.2, z: 5.3 } as const;
const { x: bx, z: bz } = basin;
export const landing = { x: -4.1, half: 0.75, z: -bz } as const; // kleine Treppe im Becken an der Nordmauer
export const treads = { flight: 0.31, landing: 0.27, steps: 7 } as const; // Tiefe der Stufen und ihre Zahl
// Höhe der Treppen, wo sie vor der Mauer liegen. Das Wasser zieht daran seinen Schaum.
export function stepAt(x: number, z: number) {
  for (const [{ x: cx, half, z: from }, tread] of [[flight, treads.flight], [landing, treads.landing]] as const) {
    const k = (z - from) / (tread * treads.steps);
    if (Math.abs(x - cx) < half && k > 0 && k < 0.9) return -0.12 + ((sea + 0.12) * k) / 0.8; // trifft knapp hinter der letzten trockenen Stufe aufs Wasser
  }
  return -Infinity;
}
export const basinEdge: readonly P2[] = [
  [bx, -0.65], [4.4, -0.65], [4.4, 2.8], [3.75, 3.45], [3.75, bz],
  [1 - bx, bz], [-bx, bz - 1],
  [-bx, 3.75], [-4.2, 3.75], [-4.2, -1.45], [-bx, -1.45],
  [-bx, 1 - bz], [1 - bx, -bz],
  [bx - 2, -bz], [bx - 2, -2.75], [bx, -2.75],
];

// Teilt lange Kanten, damit Farbe und Moos entlang der Mauer wechseln können.
export function split(edge: readonly P2[], longest = 0.9): P2[] {
  return edge.flatMap(([x, z], i) => {
    const [nx, nz] = edge[(i + 1) % edge.length];
    const count = Math.max(1, Math.ceil(Math.hypot(nx - x, nz - z) / longest));
    return Array.from({ length: count }, (_, n): P2 => [x + ((nx - x) * n) / count, z + ((nz - z) * n) / count]);
  });
}

/* Stege: zwei schlanke Holzstege über das Becken, jeder trägt eine Spur */

export const pier = { x: Math.abs(at("u2").x), half: 0.94, long: bz + 0.32, arch: bz } as const; // Mitte, halbe Breite, halbe Länge, halbe Länge des Bogens
// Oberkante der Bohlen: ein flacher Bogen, damit die Felder nicht in ihn einsinken. An beiden Enden liegt er auf dem Randstein.
export const deckAt = (z: number) => 0.08 + 0.12 * Math.max(0, 1 - (z / pier.arch) ** 2);
export const onPier = (x: number, z: number) => Math.abs(Math.abs(x) - pier.x) < pier.half && Math.abs(z) < pier.long;

/* Türme */

// Wohin die Tür zeigt: C steht westlich vom Weg, alle anderen haben ihr Feld im Süden.
export const towerTurn: Record<TowerId, number> = { A: 0, B: 0, C: Math.PI / 2, D: 0 };
export const towerBase = 1.02; // halbe Breite des Sockels

/* Meeresboden */

// Abstand zu einem Vieleck, innen negativ
function outlineAt(x: number, z: number, edge: readonly P2[]) {
  let near = Infinity,
    within = false;
  for (let i = 0, j = edge.length - 1; i < edge.length; j = i++) {
    const [ax, az] = edge[i],
      [cx, cz] = edge[j];
    const ex = cx - ax,
      ez = cz - az;
    const k = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez)));
    near = Math.min(near, Math.hypot(x - ax - ex * k, z - az - ez * k));
    if (az > z !== cz > z && x < ax + (ex * (z - az)) / ez) within = !within;
  }
  return within ? -near : near;
}
// Meter vom Wasser bis zur Mauer, auf dem Kai negativ. inside: im Hafenbecken
export function waterAt(x: number, z: number) {
  const out = outlineAt(x, z, quayEdge),
    pool = -outlineAt(x, z, basinEdge);
  return { d: Math.max(out, pool), inside: pool > out };
}
// Schon am Mauerfuß ist es gut einen Meter tief. So bleibt vom hellen Ufer nur ein schmaler Schimmer, dahinter kommt gleich das Blau.
const open = [[0, -1.95], [-0.45, -2.2], [-1.1, -2.85], [-2.2, -3.6], [-4, -4.3], [-8, -4.7]] as const;
const sheltered = [[0, -1.9], [-0.5, -2.15], [-1.3, -2.7], [-2.6, -3.25]] as const;
export function floorAt(x: number, z: number) {
  const { d, inside } = waterAt(x, z);
  if (d < 0) return -1.9; // unter dem Kai
  const wave = 0.5 * (noise(x * 0.7 + 7, z * 0.7 + 3) - 0.5) * Math.min(1, d);
  return profile(inside ? sheltered : open, -Math.max(0, d - 0.15 + wave)) + 0.16 * (noise(x * 1.4, z * 1.4 + 11) - 0.5);
}
// Worauf etwas steht: Bohlen, Pflaster oder Meeresgrund
export function heightAt(x: number, z: number) {
  if (onPier(x, z)) return deckAt(z);
  return waterAt(x, z).d > 0 ? floorAt(x, z) : 0;
}
