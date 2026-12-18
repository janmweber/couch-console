// Spukvilla: Effekte am TV – Blitz-Helligkeit, Blitz-Silhouette, Leuchtspur der Auflösung.
// Alles entsteht nur aus bereits gesendeten öffentlichen Daten (Spec 2.6.9).
import * as T from "three";
import { glowTexture } from "../heist/Museum.ts";
import { windows } from "./Villa.ts";

// Helligkeit des Blitzes über die Zeit seit Beginn (s): eine Hauptspitze und ein schwaches Nachleuchten,
// also höchstens zwei Spitzen pro Sekunde. Reduzierte Bewegung: eine einzige weiche Aufhellung.
export function flashLevel(age: number, reduced: boolean) {
  if (age < 0 || age > 0.6) return 0;
  if (reduced) return 0.55 * Math.sin((Math.PI * Math.min(age, 0.5)) / 0.5);
  const main = Math.max(0, 1 - age / 0.22) ** 2;
  const after = 0.3 * Math.max(0, 1 - Math.abs(age - 0.36) / 0.12);
  return Math.max(main, after);
}

export function createFx(scene: T.Scene) {
  // Lang gezogener Schatten am Boden, vom nächsten Fenster weg.
  const shade = glowTexture("rgba(6,3,14,0.92)");
  const shadowMat = new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, opacity: 0 });
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 1;
  shadow.visible = false;
  scene.add(shadow);
  // Leuchtspur der Auflösung.
  const trailMat = new T.LineBasicMaterial({ color: "#b9a4ff", transparent: true, opacity: 0.9 });
  let trail: T.Line | undefined;
  return {
    silhouette(x: number, z: number, strength: number) {
      shadow.visible = strength > 0.01;
      if (!shadow.visible) return;
      const w = windows.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
      const dir = Math.atan2(z - w.z, x - w.x);
      const len = 2.6;
      shadow.position.set(x + Math.cos(dir) * len * 0.45, 0.012, z + Math.sin(dir) * len * 0.45);
      shadow.rotation.set(-Math.PI / 2, 0, -dir);
      shadow.scale.set(len, 0.8, 1);
      shadowMat.opacity = strength;
    },
    trail(points: { x: number; z: number }[] | undefined) {
      if (!points || points.length < 2) {
        if (trail) trail.visible = false;
        return;
      }
      if (trail && trail.userData.count === points.length) {
        trail.visible = true;
        return;
      }
      if (trail) {
        scene.remove(trail);
        trail.geometry.dispose();
      }
      trail = new T.Line(
        new T.BufferGeometry().setFromPoints(points.map((p) => new T.Vector3(p.x, 0.06, p.z))),
        trailMat,
      );
      trail.userData.count = points.length;
      scene.add(trail);
    },
    dispose() {
      shade.dispose();
      shadowMat.dispose();
      shadow.geometry.dispose();
      trailMat.dispose();
      trail?.geometry.dispose();
    },
  };
}
