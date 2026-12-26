import type { SceneLooks } from "../../mii/appearance.ts";
import type * as T from "three";
import type { CasinoView } from "../../../shared/casino/types.ts";
import type { Shot } from "../../tavern/scene/Camera.ts";
import type { Frame } from "../../three/loop.ts";

// Schnittstelle zwischen Halle und Tischszene. Szenen lesen nur die Host-Ansicht und halten keinen Spielzustand.
export type SceneInput = { view: CasinoView; at: number }; // at = clock.now() beim Eintreffen der Ansicht
export type SceneCtx = {
  avatars: SceneLooks;
  own<R extends { dispose(): void }>(resource: R): R; // wird mit dem Tisch freigegeben
  // Weltpunkt eines HUD-Schilds für dieses Bild. Schilder ohne Punkt sind unsichtbar.
  anchor(key: string, x: number, y: number, z: number): void;
};
export type TableScene = {
  readonly root: T.Group;
  update(input: SceneInput, frame: Frame): Look; // frame.now läuft auf derselben Uhr und steht in der Pause
};
export type Look = {
  shot: Shot;
  shake?: number;
  hall: boolean; // Halle sichtbar
  sky?: { color: T.ColorRepresentation; haze: number }; // eigene Kulisse: Farbe und Dichte des Dunstes. Licht und Himmel bringt sie mit.
  side?: number; // rückt die Bühne nach rechts neben eine HUD-Tafel, in Bildpunkten bei 1280 × 720
  follow?: boolean; // Ziel wandert stetig mit, die Kamera läuft dann ohne zusätzliche Dämpfung nach
  cut?: string; // ein neuer Wert ist ein harter Schnitt
};
export type SceneFactory = (ctx: SceneCtx) => TableScene;

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const ease = (x: number) => ((x = clamp01(x)), x * x * (3 - 2 * x));

// Fester Zufall aus einer Zahl, damit ein Wiederaufbau der Szene dieselbe Lage zeigt.
export function noise(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Beginn eines Abschnitts auf der lokalen Uhr. Spätere Ansichten desselben Abschnitts verschieben ihn nur bei großer
// Abweichung, sonst ruckte die Bewegung um Takt und Netzlaufzeit. Ohne `resync` zählt nur die erste Ansicht.
export function sectionClock(resync = true) {
  let key = "";
  let start = 0;
  return (next: string, elapsed: number, { at }: SceneInput) => {
    const measured = at - elapsed;
    if (next !== key || (resync && Math.abs(measured - start) > 400)) start = measured;
    key = next;
    return start;
  };
}
