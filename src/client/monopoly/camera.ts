// Monopoly: Kameraziele, rein aus der Ansicht (Spec 7.3). Die Szene folgt ihnen gefedert.
import type { LogKind, MonopolyView } from "../../shared/monopoly.ts";
import { cell, jailCorner, keepOut, tilePose, type Spot } from "./layout.ts";

const degrees = Math.PI / 180;

// Blickpunkt, Abstand und Winkel (Bogenmaß). azimuth 0 schaut von vorn, positiv von rechts.
export type Shot = { x: number; y: number; z: number; distance: number; elevation: number; azimuth: number };
export type ShotKind = "overview" | "center" | "follow" | "property" | "jail" | "finale";
// `key` bleibt gleich, solange es dieselbe Einstellung ist; nur ein neuer zählt als Schnitt.
export type Aim = { kind: ShotKind; key: string; shot: Shot };

export const minShotS = 1.2; // so lange bleibt jede Einstellung mindestens stehen
export const halfLifeS: Record<ShotKind, number> = { overview: 0.5, center: 0.4, follow: 0.35, property: 0.42, jail: 0.45, finale: 0.8 };

// 3/4-Ansicht: das ganze Brett zwischen den beiden Spalten der Spielerkarten.
export const overview: Shot = { x: 0, y: 0.1, z: 0.3, distance: 26.5, elevation: 52 * degrees, azimuth: 0 };

// Nach acht ruhigen Sekunden schwenkt die Übersicht kaum merklich. `rest`: Sekunden ohne Schnitt.
export function drift(shot: Shot, rest: number): Shot {
  const s = rest - 8;
  if (s <= 0) return shot;
  const ease = Math.min(1, s / 6);
  return { ...shot, azimuth: shot.azimuth + ease * 2.4 * degrees * Math.sin(s * 0.16) };
}

// Die Kamera schwenkt zur Seite mit, dreht aber nie ganz um das Brett, sonst ginge die Übersicht verloren.
const azimuthAt = (x: number) => (x / 5.3) * 32 * degrees;

// Hinter der Figur her
function follow({ x, z }: Spot): Shot {
  return {
    x: x * 0.88,
    y: 0.4,
    z: z * 0.88,
    distance: 14,
    elevation: (z < 0 ? 47 - z : 47) * degrees,
    azimuth: azimuthAt(x),
  };
}

// Punkt `drop` vor dem Bildmittelpunkt: Das Ziel steht tiefer im Bild, darüber ist Platz für das Overlay.
function lowered({ x, z }: Spot, drop: number, azimuth: number, rest: Pick<Shot, "distance" | "elevation">): Shot {
  return { x: x - Math.sin(azimuth) * drop, y: 0.1, z: z - Math.cos(azimuth) * drop, azimuth, ...rest };
}

const property = (index: number) => {
  const spot = tilePose(index);
  return lowered(spot, 2.7, azimuthAt(spot.x), { distance: 12, elevation: 46 * degrees });
};

const jail: Shot = {
  x: jailCorner.x + cell.size,
  y: 0.4,
  z: jailCorner.z - cell.size,
  distance: 13,
  elevation: 43 * degrees,
  azimuth: -20 * degrees,
};
// Siegerehrung vorn auf dem Würfelplatz. Die Rangliste nimmt die untere Bildhälfte ein.
const finale: Shot = { x: 0, y: 0.1, z: keepOut.dice.z + 4.1, distance: 15, elevation: 35 * degrees, azimuth: 0 };

// Ereignisse ohne eigenen Ort auf dem Brett
const placeless: ReadonlySet<LogKind> = new Set(["trade", "refuse", "withdraw", "void", "out", "each"]);

// `chased`: Figur, die gerade zieht. `aside`: Feld, auf dem eben gebaut oder verpfändet wurde.
export function aim(game: MonopolyView, chased?: Spot, aside?: number): Aim {
  const { phase, card, auction, notice, seats, actor, move } = game;
  const self = seats.find((s) => s.seat === actor);
  const at = (index: number): Aim => ({ kind: "property", key: "property" + index, shot: property(index) });
  switch (phase) {
    case "rolling": {
      const { x, z } = keepOut.dice;
      return { kind: "center", key: "dice", shot: { x, y: 0.2, z: z - 0.4, distance: 13, elevation: 50 * degrees, azimuth: 0 } };
    }
    case "card": {
      const pile = keepOut[card?.deck ?? "chance"];
      const shot = { x: pile.x * 0.55, y: 0.2, z: pile.z - 0.6, distance: 14, elevation: 50 * degrees, azimuth: azimuthAt(pile.x * 0.4) };
      return { kind: "center", key: "card" + card?.deck, shot };
    }
    case "moving":
      if (chased) return { kind: "follow", key: "follow" + move?.n, shot: follow(chased) };
      break;
    case "buy":
      if (self) return at(self.tile);
      break;
    case "auction":
      if (auction) return at(auction.tile);
      break;
    case "notice":
      if (notice && self && !placeless.has(notice.kind)) return at(notice.tile ?? self.tile);
      break;
    case "turn":
      if (self?.jail !== undefined) return { kind: "jail", key: "jail", shot: jail };
      break;
    case "finished":
      return { kind: "finale", key: "finale", shot: finale };
  }
  return aside === undefined ? { kind: "overview", key: "overview", shot: overview } : at(aside);
}
