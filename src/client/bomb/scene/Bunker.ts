import * as T from "three";
import type { Kit } from "../../hunt/models.ts";
import { benchWood, concrete, softShadow } from "./Textures.ts";

export const floorY = -2.4;
// Lampe hoch genug, dass sie auch bei acht Schächten (Kamera weiter weg) nicht ins Bild ragt.
const lampLift = 1.6;
const wallZ = -4.4;

// Dunkler Bunker: Betonwand mit Rohren, Werkbank mit Werkzeug, Gitterlampe, Staub im Licht.
export function buildBunker(scene: T.Scene, k: Kit) {
  scene.background = new T.Color("#090b10");
  scene.fog = new T.FogExp2("#090b10", 0.05);

  // Licht: sehr dunkle Grundhelligkeit, warmer Spot über der Bank, kaltes Gegenlicht.
  const hemi = new T.HemisphereLight("#6d7c99", "#15110c", 0.55);
  const spot = new T.SpotLight("#ffe2b8", 3.4, 0, 0.62, 0.6, 0);
  spot.position.set(0, lampLift + 4.6, 0.5);
  spot.target.position.set(0, 0, -0.1);
  const rim = new T.DirectionalLight("#7f9cff", 0.9);
  rim.position.set(0, 5, -8);
  const fill = new T.DirectionalLight("#cfd8ff", 0.32);
  fill.position.set(0, 4, 9);
  scene.add(hemi, spot, spot.target, rim, fill);
  const lights: [T.Light, number][] = [hemi, spot, rim, fill].map((l) => [l, l.intensity]);

  // Wand und Boden
  const wallTex = concrete();
  wallTex.repeat.set(5, 2);
  const wall = new T.Mesh(new T.PlaneGeometry(36, 12), new T.MeshLambertMaterial({ map: wallTex }));
  wall.position.set(0, floorY + 6, wallZ);
  const floorTex = concrete();
  floorTex.repeat.set(6, 3);
  const floor = new T.Mesh(
    new T.PlaneGeometry(36, 16),
    new T.MeshLambertMaterial({ map: floorTex, color: "#9aa0a8" }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, floorY, 2);
  scene.add(wall, floor);

  // Werkbank: Holzplatte (Oberkante y = 0) auf Stahlgestell.
  const top = new T.Mesh(
    new T.BoxGeometry(11, 0.18, 4.4),
    new T.MeshLambertMaterial({ map: benchWood() }),
  );
  top.position.set(0, -0.09, -0.2);
  scene.add(top);
  const steel = new T.Group();
  k.box(steel, "#2c3036", 0, -0.3, 1.9, 10.8, 0.22, 0.12);
  k.box(steel, "#2c3036", 0, -0.3, -2.3, 10.8, 0.22, 0.12);
  for (const x of [-5.2, 5.2])
    for (const z of [1.85, -2.25]) k.box(steel, "#2c3036", x, (floorY - 0.18) / 2, z, 0.16, -floorY - 0.18, 0.16);
  k.box(steel, "#23272c", 0, floorY + 0.5, -0.2, 10.4, 0.1, 3.9);

  // Rohre, Kabelkanal und Tür an der Wand
  const wallStuff = new T.Group();
  for (const [y, r, c] of [
    [3.1, 0.16, "#59606a"],
    [3.55, 0.1, "#7a4a32"],
    [2.75, 0.07, "#3f6a52"],
  ] as const) {
    const pipe = k.tube(wallStuff, c, 0, y, wallZ + 0.35, r, 36);
    pipe.rotation.z = Math.PI / 2;
    for (let x = -14; x <= 14; x += 3.5) k.box(wallStuff, "#2a2e33", x, y, wallZ + 0.22, 0.12, r * 2.6, 0.26);
  }
  k.box(wallStuff, "#262a2f", -2.5, 2.2, wallZ + 0.12, 9, 0.24, 0.2);
  k.box(wallStuff, "#1b1e22", -7.2, floorY + 1.6, wallZ + 0.05, 2, 3.4, 0.12);
  k.box(wallStuff, "#3a3f46", -7.2, floorY + 1.6, wallZ + 0.1, 1.7, 3.2, 0.1);
  k.box(wallStuff, "#a9b0b8", -6.55, floorY + 1.55, wallZ + 0.18, 0.08, 0.3, 0.08);
  // Sicherungskasten
  k.box(wallStuff, "#4d5a3c", 4.8, 1.5, wallZ + 0.15, 1.2, 1.5, 0.25);
  k.box(wallStuff, "#22261f", 4.8, 1.5, wallZ + 0.29, 1.0, 1.3, 0.02);
  scene.add(k.batch(wallStuff), k.batch(steel));

  // Werkzeug auf der Bank (nur Deko, keine Spielinfos)
  const tools = new T.Group();
  // Zange
  for (const s of [-1, 1]) {
    const arm = k.box(tools, "#9aa3ad", -3.7, 0.03, 0.9, 0.06, 0.05, 0.85);
    arm.rotation.y = s * 0.16;
    const grip = k.box(tools, "#d23b3b", -3.7 + s * 0.12, 0.04, 1.35, 0.1, 0.07, 0.45, true);
    grip.rotation.y = s * 0.2;
  }
  // Schraubendreher
  const blade = k.tube(tools, "#b8bec6", -3.1, 0.03, 0.35, 0.02, 0.7);
  blade.rotation.set(Math.PI / 2, 0, 0.5);
  const handle = k.tube(tools, "#ffb020", -3.27, 0.06, 0.06, 0.06, 0.4);
  handle.rotation.set(Math.PI / 2, 0, 0.5);
  // Multimeter
  k.box(tools, "#e8b62c", 3.7, 0.09, 0.7, 0.7, 0.18, 1.0, true);
  k.box(tools, "#2a2e33", 3.7, 0.19, 0.5, 0.5, 0.02, 0.36);
  k.tube(tools, "#2a2e33", 3.7, 0.2, 0.95, 0.12, 0.04);
  // Kabelrolle, Thermoskanne, Notizblock
  k.tube(tools, "#3b3f45", 3.8, 0.25, -1.2, 0.45, 0.5);
  k.tube(tools, "#c8582c", 3.8, 0.25, -1.2, 0.36, 0.52);
  k.tube(tools, "#4d6a7a", -3.9, 0.5, -1.4, 0.2, 1.0);
  k.tube(tools, "#2a2e33", -3.9, 1.05, -1.4, 0.16, 0.14);
  k.box(tools, "#efe6cf", 3.3, 0.015, 1.55, 0.8, 0.03, 0.6);
  const pencil = k.tube(tools, "#ffd43b", 3.3, 0.05, 1.55, 0.025, 0.6);
  pencil.rotation.set(Math.PI / 2, 0, 1.1);
  scene.add(k.batch(tools));

  // Gitterlampe über der Bank
  const lamp = new T.Group();
  k.tube(lamp, "#15171a", 0, 6.4, 0.5, 0.02, 3.6);
  k.tube(lamp, "#2c3036", 0, 4.75, 0.5, 0.2, 0.18, 0.12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.box(lamp, "#3a3f46", Math.cos(a) * 0.19, 4.5, 0.5 + Math.sin(a) * 0.19, 0.025, 0.35, 0.025);
  }
  const bulbGroup = new T.Group();
  k.ball(bulbGroup, "#fff1c9", 0, 4.5, 0.5, 0.13);
  for (const g of [k.batch(lamp), k.batch(bulbGroup, true)]) {
    g.position.y = lampLift;
    scene.add(g);
  }

  // Kontaktschatten unter dem Koffer
  const shadowTex = softShadow();
  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  scene.add(shadow);

  // Staub im Lichtkegel
  const count = 260;
  const seedPos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 2.2;
    seedPos.set([Math.cos(a) * r, 0.3 + Math.random() * 4, 0.4 + Math.sin(a) * r], i * 3);
  }
  const dustGeo = new T.BufferGeometry();
  dustGeo.setAttribute("position", new T.Float32BufferAttribute(seedPos.slice(), 3));
  const dust = new T.Points(
    dustGeo,
    new T.PointsMaterial({ color: "#ffe9c0", size: 0.028, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  scene.add(dust);

  return {
    // Größe des Kontaktschattens an den Koffer anpassen.
    shadow(w: number, d: number) {
      shadow.scale.set(w * 1.35, d * 1.6, 1);
    },
    update(t: number, moving: boolean, dim: number) {
      for (const [l, base] of lights) l.intensity = base * dim;
      dust.visible = moving;
      if (!moving) return;
      const pos = dustGeo.attributes.position as T.BufferAttribute;
      for (let i = 0; i < count; i++) {
        const y = seedPos[i * 3 + 1] + ((t * 0.05 + i * 0.37) % 4);
        pos.setXYZ(
          i,
          seedPos[i * 3] + Math.sin(t * 0.3 + i) * 0.08,
          0.3 + (y % 4),
          seedPos[i * 3 + 2] + Math.cos(t * 0.25 + i) * 0.08,
        );
      }
      pos.needsUpdate = true;
    },
  };
}
