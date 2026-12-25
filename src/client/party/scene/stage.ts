// Ebbe & Flut: Was ein Brett der gemeinsamen Szene liefert (Spec 4.1). `scene.ts` kennt nur diese Schnittstelle.
import type * as T from "three";
import type { PartyNode, PartyView } from "../../../shared/party.ts";
import type { Spot } from "../motion.ts";

export type Eye = Spot & { d: number }; // Punkt, auf den die Kamera schaut, und ihr Abstand
export type StageFrame = {
  t: number; // durchlaufende Zeit in s
  dt: number; // 0 in der Pause
  since: number; // ms in der laufenden Phase
  moving: boolean; // false in der Pause und bei weniger Bewegung
  snap: boolean; // sofort der richtige Stand: erstes Bild und weniger Bewegung
  guests: readonly T.Vector3[]; // Standpunkte der Figuren
};
export type BoardStage = {
  root: T.Object3D;
  // Alles in Grad. azimuth dreht die Kamera um die Hochachse nach Osten, ohne Wert schaut sie genau nach Norden.
  lens: { fov: number; elevation: number; azimuth?: number };
  wide: Eye; // das ganze Brett
  follow(at: T.Vector3): Eye; // nah an der Figur, die am Zug ist
  // Eigene Einstellungen des Bretts, sonst gelten `follow` und `wide`
  shot(game: PartyView, since: number, own?: T.Vector3): Eye | undefined;
  shrine?(node: PartyNode): Spot; // Boden unter dem Perlen-Podest. Fehlt, wo es keine Leuchtperle gibt.
  pedestal?: string; // Stein des Podests, sonst heller Sandstein
  // Wo das Zahlenfass neben der Figur liegt und wohin sie dabei schaut
  barrel(node: PartyNode): { x: number; z: number; turn: number };
  shake(game: PartyView, since: number): number; // Wackeln der Kamera in m
  // Schilder, die die Szene über einem Punkt hält. `key` steht als `data-sign` an einem Element in Stage.tsx.
  signs?: readonly { key: string; at: T.Vector3 }[];
  update(game: PartyView, frame: StageFrame): void;
  dispose(): void; // alles, was nicht als Geometrie, Material oder `map` im Szenenbaum hängt
};
export type CreateStage = (renderer: T.WebGLRenderer, scene: T.Scene, sharp: number) => BoardStage;
