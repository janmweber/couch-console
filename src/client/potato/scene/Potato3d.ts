// Heiße Kartoffel: die Kartoffel selbst, mit Gesicht, Blättern, Schatten und Färbung je Hitzestufe.
import * as T from "three";
import type { Heat } from "../../../shared/potato.ts";
import { texture } from "../../hunt/models.ts";
import { faces, paint } from "../face.ts";
import { smooth } from "../motion.ts";

// Aussehen hängt nur an der Stufe, nie an der Zeit darin: Sonst wäre die Explosion abzulesen.
const looks: Record<Heat, { skin: string; glow: string; power: number; shake: number }> = {
  0: { skin: "#c08a4e", glow: "#000000", power: 0, shake: 0 },
  1: { skin: "#cf8a45", glow: "#ff8a1f", power: 0.25, shake: 0.12 },
  2: { skin: "#d97a35", glow: "#ff5a14", power: 0.7, shake: 0.45 },
  3: { skin: "#dd4f2a", glow: "#ff3a14", power: 1.25, shake: 1 },
};
const radius = 0.37;
const speck = (i: number, k: number) => Math.abs(Math.sin(i * k) * 43758.5453) % 1; // feste Streuung ohne Zufall

// Beulen, gleich für Schale und Gesicht
function lumpy(geometry: T.BufferGeometry, grow = 1) {
  const at = geometry.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const bump = grow * (1 + 0.06 * Math.sin(x * 9 + 1) * Math.cos(y * 8) + 0.04 * Math.sin(z * 11 + x * 5));
    // Links dicker als rechts und leicht gekrümmt, damit es keine Kugel wird
    const fat = 1 - 0.3 * x;
    at.setXYZ(i, x * bump * 1.36, y * bump * fat * 0.93 + 0.22 * x * x, z * bump * fat);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function createPotato(shade: T.Texture) {
  const peel = texture(512, (c) => {
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = i % 3 ? "#7a4a2230" : "#ffffff50";
      c.beginPath();
      c.ellipse(speck(i, 12.9) * 512, speck(i, 78.2) * 512, 2 + 7 * speck(i, 3.7), 2 + 3 * speck(i, 9.1), speck(i, 5.3) * 3, 0, 7);
      c.fill();
    }
  });
  // Glutrisse: Nur sie und ein Hauch der Fläche leuchten, das Gesicht bleibt lesbar.
  const cracks = texture(512, (c) => {
    c.fillStyle = "#3c3c3c";
    c.fillRect(0, 0, 512, 512);
    c.lineCap = c.lineJoin = "round";
    for (const [width, tone] of [[13, "#8a8a8a"], [5, "#ffffff"]] as const) {
      c.lineWidth = width;
      c.strokeStyle = tone;
      for (let i = 0; i < 16; i++) {
        let x = speck(i, 23.1) * 512,
          y = 90 + speck(i, 61.7) * 340;
        c.beginPath();
        c.moveTo(x, y);
        for (let s = 0; s < 4; s++) c.lineTo((x += (speck(i * 9 + s, 17.3) - 0.5) * 90), (y += (speck(i * 7 + s, 31.9) - 0.35) * 60));
        c.stroke();
      }
    }
  });
  const skin = new T.MeshStandardMaterial({ color: looks[0].skin, map: peel, emissiveMap: cracks, roughness: 0.6 });
  const body = new T.Mesh(lumpy(new T.SphereGeometry(radius, 40, 28)), skin);
  body.castShadow = true;

  const masks = ([0, 1, 2, 3] as const).map((heat) =>
    texture(512, (c) => {
      c.scale(512 / 84, 512 / 74);
      c.translate(-18, -17);
      paint(c, faces[heat]);
    }),
  );
  for (const mask of masks) mask.anisotropy = 4;
  const mien = new T.MeshBasicMaterial({ map: masks[0], transparent: true, depthWrite: false, toneMapped: false });
  const span = (108 * Math.PI) / 180,
    tall = (96 * Math.PI) / 180;
  const face = new T.Mesh(
    lumpy(new T.SphereGeometry(radius, 28, 24, (Math.PI - span) / 2, span, (Math.PI - tall) / 2, tall), 1.012),
    mien,
  );
  body.add(face);

  const green = [new T.MeshLambertMaterial({ color: "#5fb44c" }), new T.MeshLambertMaterial({ color: "#86d163" })];
  const leaf = new T.SphereGeometry(1, 12, 8);
  green.forEach((material, i) => {
    const side = i ? 1 : -1;
    const mesh = new T.Mesh(leaf, material);
    mesh.scale.set(0.04, 0.095, 0.025);
    mesh.position.set(0.04 + side * 0.055, radius + 0.03, 0);
    mesh.rotation.z = -side * 0.7;
    mesh.castShadow = true;
    body.add(mesh);
  });

  const shadow = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false, toneMapped: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  // Immer in der Szene, sonst müssten beim Einschalten alle Materialien neu übersetzt werden.
  const light = new T.PointLight("#ff5a1c", 0, 8, 1.6);
  light.position.set(0, 0.35, 0.6);
  const root = new T.Group();
  root.add(body, shadow, light);
  const color = new T.Color();
  return {
    root,
    masks, // die drei gerade nicht gezeigten findet das Aufräumen nicht im Szenenbaum
    // spin: Überschlag im Flug, um die Querachse
    update(heat: Heat, t: number, dt: number, moving: boolean, spin: number) {
      const look = looks[heat];
      const ease = moving ? 1 - Math.exp(-dt * 3) : 1;
      skin.color.lerp(color.set(look.skin), ease);
      skin.emissive.lerp(color.set(look.glow), ease);
      mien.map = masks[heat];
      const power = look.power * (moving && heat === 3 ? 0.8 + 0.2 * Math.sin(t * 2 * Math.PI * 2) : 1); // 2 Hz, weich
      skin.emissiveIntensity += (power - skin.emissiveIntensity) * (moving ? 1 - Math.exp(-dt * 12) : 1);
      light.intensity = heat >= 2 && root.visible ? skin.emissiveIntensity * 7 : 0;
      const shake = moving ? look.shake : 0;
      // Leicht nach oben gedreht, damit das Gesicht in die Kamera schaut
      body.rotation.set(-0.38 + spin, moving ? 0.18 * Math.sin(t * 1.6) : 0, Math.sin(t * 27) * 0.12 * shake + (moving ? 0.07 * Math.sin(t * 2.4) : 0));
      const puff = 0.05 * shake * Math.sin(t * 17);
      body.scale.set(1 + puff, 1 - puff, 1 + puff);
      // Je höher, desto größer und blasser der Schatten
      const high = smooth(root.position.y / 5);
      shadow.position.y = 0.04 - root.position.y;
      shadow.scale.setScalar(1.1 + 1.2 * high);
      shadow.material.opacity = 0.45 - 0.3 * high;
    },
  };
}
