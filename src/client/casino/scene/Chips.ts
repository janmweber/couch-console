import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { palette } from "./textures.ts";
import { noise } from "./stage.ts";

const height = 0.3; // Dicke eines Jetons mit Radius 1

// Jetons nach Betrag gestaffelt. Die Höhe ist ein Eindruck, den Betrag nennt das HUD.
const steps = [10, 50, 100, 250, 500, 1000, 2500];
export const chipCount = (amount: number) => 1 + steps.filter((s) => amount > s).length;

// Alle Jetons einer Szene in zwei Zeichenaufrufen: Rand in Platzfarbe, Streifen und Mitte in Elfenbein.
export function chipPile(capacity: number) {
  const body = new T.CylinderGeometry(1, 1, height, 18);
  const marks: T.BufferGeometry[] = [new T.CylinderGeometry(0.56, 0.56, height * 1.03, 14)];
  for (let i = 0; i < 6; i++) {
    const mark = new T.BoxGeometry(0.2, height * 1.02, 0.3);
    mark.translate(0.915, 0, 0).rotateY((i / 6) * Math.PI * 2);
    marks.push(mark);
  }
  const inlay = mergeGeometries(marks);
  marks.forEach((g) => g.dispose());
  const colored = new T.InstancedMesh(body, new T.MeshLambertMaterial({ toneMapped: false }), capacity);
  const ivory = new T.InstancedMesh(
    inlay,
    new T.MeshLambertMaterial({ color: palette.ivory, toneMapped: false }),
    capacity,
  );
  const root = new T.Group();
  root.add(colored, ivory);
  const color = new T.Color("white");
  // Farbpuffer sofort anlegen, sonst baut three das Material später noch einmal.
  colored.setColorAt(0, color);
  for (const mesh of [colored, ivory]) {
    mesh.count = 0;
    mesh.frustumCulled = false; // die Instanzen wandern, die gemerkte Hülle stimmt nicht
  }
  const matrix = new T.Matrix4();
  const at = new T.Vector3();
  const size = new T.Vector3();
  const turn = new T.Quaternion();
  const up = new T.Vector3(0, 1, 0);
  let used = 0;
  return {
    root,
    clear() {
      used = 0;
    },
    // Setzt Jeton `i` eines Stapels, `lift` hebt ihn für den Fall über seine Ruhelage.
    add(x: number, y: number, z: number, radius: number, tint: string, i: number, seed: number, lift = 0) {
      if (used >= capacity) return;
      const wobble = radius * 0.09;
      at.set(
        x + (noise(seed + i * 3) - 0.5) * wobble,
        y + (i + 0.5) * height * radius + lift,
        z + (noise(seed + i * 7) - 0.5) * wobble,
      );
      turn.setFromAxisAngle(up, noise(seed + i) * Math.PI * 2);
      matrix.compose(at, turn, size.setScalar(radius));
      colored.setMatrixAt(used, matrix);
      ivory.setMatrixAt(used, matrix);
      colored.setColorAt(used++, color.set(tint));
    },
    commit() {
      colored.count = ivory.count = used;
      colored.instanceMatrix.needsUpdate = ivory.instanceMatrix.needsUpdate = true;
      colored.instanceColor!.needsUpdate = true;
    },
    // Nur die Instanzpuffer, Geometrie und Material räumt disposeTree ab.
    dispose() {
      colored.dispose();
      ivory.dispose();
    },
  };
}
export type ChipPile = ReturnType<typeof chipPile>;
