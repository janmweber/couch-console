// Heiße Kartoffel: die Kartoffel selbst, mit Schatten und Färbung je Hitzestufe.
import * as T from "three";
import type { Heat } from "../../../shared/potato.ts";
import { smooth } from "../motion.ts";

// Aussehen hängt nur an der Stufe, nie an der Zeit darin: Sonst wäre die Explosion abzulesen.
const looks: Record<Heat, { skin: string; glow: string; power: number; shake: number }> = {
  0: { skin: "#c08a4e", glow: "#000000", power: 0, shake: 0 },
  1: { skin: "#cf8a45", glow: "#ff8a1f", power: 0.22, shake: 0.12 },
  2: { skin: "#d97a35", glow: "#ff5a14", power: 0.5, shake: 0.45 },
  3: { skin: "#e2552b", glow: "#ff2410", power: 0.95, shake: 1 },
};

export function createPotato(shade: T.Texture) {
  const geometry = new T.SphereGeometry(0.36, 32, 24);
  const at = geometry.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const bump = 1 + 0.07 * Math.sin(x * 9 + 1) * Math.cos(y * 8) + 0.05 * Math.sin(z * 11 + x * 5);
    at.setXYZ(i, x * bump * 1.22, y * bump * 0.95, z * bump);
  }
  geometry.computeVertexNormals();
  const skin = new T.MeshStandardMaterial({ color: looks[0].skin, roughness: 0.75 });
  const body = new T.Mesh(geometry, skin);
  // Augen der Kartoffel
  const dot = new T.SphereGeometry(0.045, 8, 6),
    dark = new T.MeshLambertMaterial({ color: "#6b4220" });
  for (const [x, y, z] of [[0.27, 0.144, 0.27], [-0.252, 0.045, 0.306], [0.045, -0.18, 0.324], [-0.108, 0.27, 0.234], [0.18, 0.09, -0.324], [-0.27, -0.108, -0.243]]) {
    const mesh = new T.Mesh(dot, dark);
    mesh.position.set(x, y, z);
    mesh.scale.set(1.3, 0.7, 0.8);
    body.add(mesh);
  }
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  // Immer in der Szene, sonst müssten beim Einschalten alle Materialien neu übersetzt werden.
  const light = new T.PointLight("#ff3a1c", 0, 7, 1.6);
  light.position.set(0, 0.35, 0.5);
  const root = new T.Group();
  root.add(body, shadow, light);
  const color = new T.Color();
  return {
    root,
    body,
    update(heat: Heat, t: number, dt: number, moving: boolean, spin: number) {
      const look = looks[heat];
      const ease = moving ? 1 - Math.exp(-dt * 3) : 1;
      skin.color.lerp(color.set(look.skin), ease);
      skin.emissive.lerp(color.set(look.glow), ease);
      const power = look.power * (moving && heat === 3 ? 0.8 + 0.2 * Math.sin(t * 2 * Math.PI * 2) : 1); // 2 Hz, weich
      skin.emissiveIntensity += (power - skin.emissiveIntensity) * (moving ? 1 - Math.exp(-dt * 12) : 1);
      light.intensity = heat === 3 && root.visible ? skin.emissiveIntensity * 9 : 0;
      const shake = moving ? look.shake : 0;
      body.rotation.set(spin, moving ? 0.25 * Math.sin(t * 1.6) : 0, Math.sin(t * 27) * 0.14 * shake + (moving ? 0.08 * Math.sin(t * 2.4) : 0));
      body.scale.setScalar(1 + 0.05 * shake * Math.sin(t * 17));
      // Je höher, desto größer und blasser der Schatten
      const high = smooth(root.position.y / 5);
      shadow.position.y = 0.04 - root.position.y;
      shadow.scale.setScalar(1.1 + 1.2 * high);
      shadow.material.opacity = 0.5 - 0.35 * high;
    },
  };
}
