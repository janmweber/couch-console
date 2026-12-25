// Ebbe & Flut: Zeichen an den Figuren (Schutzblase und Fluch-Schnecke) und der goldene Strudel. Alles hängt im Szenenbaum und
// wird mit ihm freigegeben, Geometrien und Materialien teilen sich alle Figuren.
import * as T from "three";
import { smooth, type Spot } from "../motion.ts";
import { figureHeight } from "./Figures.ts";

export function createCharms() {
  const bubble = new T.SphereGeometry(0.86, 28, 20);
  const film = new T.MeshBasicMaterial({ color: "#7fdcff", transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false });
  const hoop = new T.TorusGeometry(0.87, 0.022, 8, 56);
  const edge = new T.MeshBasicMaterial({ color: "#c8f3ff", transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false });
  const slime = new T.MeshStandardMaterial({ color: "#9bd45f", roughness: 0.45 }),
    shell = new T.MeshStandardMaterial({ color: "#a65fd6", roughness: 0.4, emissive: "#5a2a86", emissiveIntensity: 0.35 });
  const foot = new T.CapsuleGeometry(0.075, 0.34, 4, 10).rotateX(Math.PI / 2),
    house = new T.SphereGeometry(0.17, 18, 14),
    coil = new T.TorusGeometry(0.1, 0.035, 8, 22).rotateY(Math.PI / 2),
    horn = new T.CylinderGeometry(0.014, 0.014, 0.16, 6);

  return {
    // Ein Satz je Figur, unsichtbar bis zum ersten Einsatz
    guest() {
      const root = new T.Group();
      const guard = new T.Group();
      const ring = new T.Mesh(hoop, edge);
      guard.add(new T.Mesh(bubble, film), ring);
      guard.position.y = figureHeight * 0.52;
      const snail = new T.Group();
      const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number, tilt = 0) => {
        const mesh = new T.Mesh(geometry, material);
        mesh.position.set(x, y, z);
        mesh.rotation.x = tilt;
        mesh.castShadow = true;
        snail.add(mesh);
      };
      add(foot, slime, 0, 0.07, 0);
      add(house, shell, 0, 0.22, -0.04);
      add(coil, slime, 0.14, 0.22, -0.04);
      add(coil, slime, -0.14, 0.22, -0.04);
      for (const x of [-0.045, 0.045]) add(horn, slime, x, 0.17, 0.24, 0.35);
      root.add(guard, snail);
      let safe = 0,
        slow = 0;
      return {
        root,
        update(at: T.Vector3, lift: number, shield: boolean, cursed: boolean, t: number, dt: number, moving: boolean) {
          const ease = moving ? 1 - Math.exp(-dt * 9) : 1;
          safe += ((shield ? 1 : 0) - safe) * ease;
          slow += ((cursed ? 1 : 0) - slow) * ease;
          root.position.set(at.x, at.y + lift, at.z);
          guard.visible = safe > 0.02;
          guard.scale.setScalar(Math.max(0.01, safe) * (moving ? 1 + 0.025 * Math.sin(t * 2.6) : 1));
          ring.rotation.set(1.2, moving ? t * 0.8 : 0.4, 0);
          // Die Schnecke kriecht der Figur um die Füße.
          snail.visible = slow > 0.02;
          const a = moving ? t * 0.55 : 0.8;
          snail.position.set(Math.sin(a) * 0.62, 0.02, Math.cos(a) * 0.62);
          snail.rotation.y = a + Math.PI / 2;
          snail.scale.setScalar(Math.max(0.01, slow));
        },
      };
    },
  };
}

// Goldener Strudel: Ringe, die sich nach unten verjüngen, am Startfeld und am Ziel
export function createWhirl() {
  const root = new T.Group();
  const look = new T.MeshBasicMaterial({ color: "#ffc845", transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const arc = new T.TorusGeometry(1, 0.07, 8, 48, Math.PI * 1.55).rotateX(Math.PI / 2);
  const rings = Array.from({ length: 5 }, (_, i) => {
    const mesh = new T.Mesh(arc, look);
    mesh.scale.setScalar(0.35 + i * 0.13);
    root.add(mesh);
    return mesh;
  });
  root.visible = false;
  return {
    root,
    // open: 0 zu bis 1 offen
    update(at: Spot | undefined, open: number, t: number) {
      root.visible = !!at && open > 0.02;
      if (!at || !root.visible) return;
      root.position.set(at.x, at.y + 0.05, at.z);
      root.scale.setScalar(smooth(open));
      rings.forEach((mesh, i) => {
        mesh.position.y = 0.06 + i * 0.13 + 0.03 * Math.sin(t * 5 + i);
        mesh.rotation.y = t * (9 - i) + i * 1.3;
      });
    },
  };
}
