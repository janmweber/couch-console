import type { PerspectiveCamera } from "three";
import { aim, viewOffset, type Region } from "./layout.ts";

// Erhöhte 3/4-Schrägansicht: Kamera vor der Werkbank, 40° nach unten,
// Bildmittelpunkt in der freien Fläche links neben der Regelliste.
export function frame(
  camera: PerspectiveCamera,
  count: number,
  width: number,
  height: number,
  region: Region,
  push = 0, // 0..1: langsames Heranschieben in den letzten Sekunden
) {
  const a = aim(count, region);
  const k = 1 - 0.05 * push;
  camera.position.set(
    a.target[0] + (a.position[0] - a.target[0]) * k,
    a.target[1] + (a.position[1] - a.target[1]) * k,
    a.target[2] + (a.position[2] - a.target[2]) * k,
  );
  camera.lookAt(a.target[0], a.target[1], a.target[2]);
  const v = viewOffset(width, height, region);
  camera.aspect = v.fullW / v.fullH;
  camera.fov = (2 * Math.atan(v.fullH / 2 / a.focal) * 180) / Math.PI;
  camera.setViewOffset(v.fullW, v.fullH, v.x, v.y, width, height);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
