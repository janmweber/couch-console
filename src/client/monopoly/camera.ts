// Monopoly: Kameraziele, rein aus Phase und Figur. Die Szene folgt ihnen gefedert.
import type { MonopolyPhase } from "../../shared/monopoly.ts";
import type { Spot } from "./layout.ts";

const degrees = Math.PI / 180;

// Blickpunkt, Abstand und Winkel (Bogenmaß). azimuth 0 schaut von vorn, positiv von rechts.
export type Shot = { x: number; y: number; z: number; distance: number; elevation: number; azimuth: number };
export type ShotKind = "overview" | "follow";

export const minShotS = 1.2; // so lange bleibt jede Einstellung mindestens stehen

// 3/4-Ansicht: das ganze Brett zwischen den beiden Spalten der Spielerkarten.
export const overview: Shot = { x: 0, y: 0.1, z: 0.3, distance: 26.5, elevation: 52 * degrees, azimuth: 0 };

export const shotKind = (phase: MonopolyPhase): ShotKind => (phase === "moving" ? "follow" : "overview");

// Hinter der Figur her. Die Kamera schwenkt mit, dreht aber nie ganz um das Brett, sonst ginge die Übersicht verloren.
export function follow({ x, z }: Spot): Shot {
  return {
    x: x * 0.88,
    y: 0.4,
    z: z * 0.88,
    distance: 14,
    elevation: (z < 0 ? 47 - z : 47) * degrees,
    azimuth: (x / 5.3) * 32 * degrees,
  };
}
