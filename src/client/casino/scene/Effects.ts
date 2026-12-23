import * as T from "three";
import { colors } from "../../duel/Booths.tsx";
import { noise } from "./stage.ts";
import { blob } from "./textures.ts";

// Weiche Fleckschatten in einem Zeichenaufruf. Sie geben Karten, Jetons und Figuren Halt auf dem Boden.
export function shadePool(capacity: number) {
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false, fog: false }),
    capacity,
  );
  mesh.frustumCulled = false;
  mesh.count = 0;
  const matrix = new T.Matrix4();
  let used = 0;
  return {
    mesh,
    clear() {
      used = 0;
    },
    add(x: number, y: number, z: number, w: number, d = w) {
      if (used < capacity) mesh.setMatrixAt(used++, matrix.makeScale(w, 1, d).setPosition(x, y, z));
    },
    commit() {
      mesh.count = used;
      mesh.instanceMatrix.needsUpdate = true;
    },
    // Nur der Instanzpuffer, Geometrie und Material räumt disposeTree ab.
    dispose() {
      mesh.dispose();
    },
  };
}

const paperMs = 6_500;

// Konfetti als reine Funktion der Zeit seit dem Auslöser. Bei „Bewegung reduzieren“ nie aufrufen.
export function confetti(count = 130) {
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(0.16, 0.1),
    new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false, toneMapped: false }),
    count,
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  const tint = new T.Color();
  for (let i = 0; i < count; i++) mesh.setColorAt(i, tint.set(i % 3 ? colors[i % colors.length] : "#f2d488"));
  const pose = new T.Object3D();
  return {
    mesh,
    // `ms` unter 0 = aus. Fällt um den Punkt (x, y, z), der Boden der Bahn.
    update(ms: number, x: number, y: number, z: number, width: number, height: number) {
      mesh.visible = ms >= 0 && ms < paperMs;
      if (!mesh.visible) return;
      const sec = ms / 1000;
      for (let i = 0; i < count; i++) {
        const age = sec - noise(i + 17) * 1.4;
        const speed = 1.3 + noise(i + 31) * 0.9;
        const fall = height * (0.75 + 0.5 * noise(i + 5)) - speed * Math.max(0, age);
        pose.position.set(
          x + (noise(i) - 0.5) * width + 0.3 * Math.sin(age * 2.2 + i),
          y + Math.max(0.03, fall),
          z + (noise(i + 60) - 0.5) * width * 0.7,
        );
        pose.rotation.set(age * (2 + (i % 4)), i, age * (1.5 + (i % 3)));
        // Gelandete Schnipsel schrumpfen weg
        pose.scale.setScalar(age < 0 ? 0 : fall > 0 ? 1 : Math.max(0, 1 + fall));
        pose.updateMatrix();
        mesh.setMatrixAt(i, pose.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.dispose();
    },
  };
}
