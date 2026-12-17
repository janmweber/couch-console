import * as T from "three";
import type { Kit } from "../../hunt/models.ts";
import { tableRadius, tableTop } from "./layout.ts";
import { beam, floorPlanks, glow, tableWood } from "./Textures.ts";

// Die Spelunke: runder Tisch, Hängelampe mit warmem Lichtkegel, Raum im Dunkel.
export function buildBar(scene: T.Scene, k: Kit) {
  scene.background = new T.Color("#070403");
  scene.fog = new T.FogExp2("#070403", 0.06);

  // Grundlicht sehr dunkel, kaltes Gegenlicht für Silhouetten, schwaches Frontlicht für Gesichter.
  scene.add(new T.HemisphereLight("#5a4a66", "#1a0d06", 0.55));
  const rim = new T.DirectionalLight("#7f9cff", 1.1);
  rim.position.set(0, 5, -9);
  scene.add(rim);
  const fill = new T.DirectionalLight("#ffcf9a", 0.38);
  fill.position.set(0, 4, 10);
  scene.add(fill);

  // Hängelampe
  const lampY = 6.2;
  const lamp = new T.Group();
  lamp.position.set(0, lampY, 0);
  scene.add(lamp);
  const spot = new T.SpotLight("#ffb46b", 5.2, 0, 0.66, 0.55, 0);
  spot.position.set(0, lampY - 0.2, 0);
  spot.target.position.set(0, 0, 0.2);
  scene.add(spot, spot.target);
  const shade = new T.Mesh(
    new T.CylinderGeometry(0.22, 0.95, 0.55, 28, 1, true),
    new T.MeshLambertMaterial({ color: "#2f3b2a", side: T.DoubleSide }),
  );
  lamp.add(shade);
  const inner = new T.Mesh(
    new T.CylinderGeometry(0.2, 0.92, 0.5, 28, 1, true),
    new T.MeshBasicMaterial({ color: "#ffcf8a", side: T.BackSide }),
  );
  lamp.add(inner);
  const bulb = new T.Mesh(new T.SphereGeometry(0.16, 16, 12), new T.MeshBasicMaterial({ color: "#fff1c9" }));
  bulb.position.y = -0.2;
  lamp.add(bulb);
  const cord = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 4, 6), new T.MeshBasicMaterial({ color: "#0d0a08" }));
  cord.position.y = 2.2;
  lamp.add(cord);

  // Sichtbarer Lichtkegel (additiv, sehr dezent)
  const cone = new T.Mesh(
    new T.CylinderGeometry(0.9, 3.6, lampY - tableTop - 0.3, 40, 1, true),
    new T.MeshBasicMaterial({
      map: beam(),
      transparent: true,
      opacity: 0.16,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  );
  cone.position.y = (lampY + tableTop) / 2 - 0.15;
  scene.add(cone);

  // Boden
  const floor = new T.Mesh(new T.PlaneGeometry(40, 40), new T.MeshLambertMaterial({ map: floorPlanks() }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  // Tisch: Platte mit Maserung, dunkle Kante, Mittelfuß
  const wood = tableWood();
  const table = new T.Mesh(new T.CylinderGeometry(tableRadius, tableRadius - 0.06, 0.16, 72), [
    new T.MeshLambertMaterial({ color: "#2c190c" }),
    new T.MeshLambertMaterial({ map: wood }),
    new T.MeshLambertMaterial({ color: "#1b0f07" }),
  ]);
  table.position.y = tableTop - 0.08;
  scene.add(table);
  const rimRing = new T.Mesh(
    new T.TorusGeometry(tableRadius, 0.07, 8, 72),
    new T.MeshLambertMaterial({ color: "#3b2311" }),
  );
  rimRing.rotation.x = Math.PI / 2;
  rimRing.position.y = tableTop - 0.02;
  scene.add(rimRing);
  const foot = new T.Group();
  k.tube(foot, "#24150b", 0, 0.55, 0, 0.32, 1.1, 0.22, 16);
  k.tube(foot, "#1c1008", 0, 0.06, 0, 1.1, 0.12, 1.0, 20);
  scene.add(k.batch(foot));
  const shadow = new T.Mesh(
    new T.CircleGeometry(tableRadius * 1.25, 40),
    new T.MeshBasicMaterial({ map: glow("rgba(0,0,0,0.85)", "rgba(0,0,0,0)"), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  scene.add(shadow);

  // Raum im Schatten: Regal mit Flaschen, Fässer, Tür mit Lichtschlitz.
  const room = new T.Group();
  for (const y of [1.2, 2.2, 3.2]) k.box(room, "#2a1a0e", 0, y, -8.6, 7, 0.12, 0.7);
  k.box(room, "#1a0f08", 0, 2.4, -9.0, 7.4, 3.6, 0.2);
  const bottleColors = ["#3d6b3a", "#6b3a1d", "#2c4a63", "#7a5a1c", "#4b2a4f"];
  for (let i = 0; i < 24; i++) {
    const shelf = [1.2, 2.2, 3.2][i % 3];
    const x = -3.1 + ((i * 0.83) % 6.2);
    k.tube(room, bottleColors[i % 5], x, shelf + 0.32, -8.55, 0.11, 0.5, 0.1, 8);
    k.tube(room, bottleColors[i % 5], x, shelf + 0.66, -8.55, 0.04, 0.2, 0.04, 6);
  }
  for (const [x, z] of [
    [-6.5, -4],
    [-7.2, -1.8],
    [6.8, -3.4],
  ]) {
    k.tube(room, "#3a2212", x, 0.75, z, 0.7, 1.5, 0.62, 14);
    k.tube(room, "#15100c", x, 0.4, z, 0.73, 0.08, 0.73, 14);
    k.tube(room, "#15100c", x, 1.1, z, 0.73, 0.08, 0.73, 14);
  }
  scene.add(k.batch(room));
  const slit = new T.Mesh(new T.PlaneGeometry(0.08, 3), new T.MeshBasicMaterial({ color: "#ffb35c" }));
  slit.position.set(7.9, 1.6, -6);
  slit.rotation.y = -Math.PI / 2.4;
  scene.add(slit);

  // Staub im Lichtkegel
  const count = 260;
  const dust = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt(Math.random()) * 2.6,
      a = Math.random() * Math.PI * 2;
    dust[i * 3] = Math.cos(a) * r;
    dust[i * 3 + 1] = tableTop + 0.3 + Math.random() * 4.2;
    dust[i * 3 + 2] = Math.sin(a) * r;
    seeds[i] = Math.random() * 100;
  }
  const dustGeo = new T.BufferGeometry();
  dustGeo.setAttribute("position", new T.BufferAttribute(dust, 3));
  const particles = new T.Points(
    dustGeo,
    new T.PointsMaterial({
      size: 0.035,
      color: "#ffd9a0",
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(particles);

  const warm = new T.Color("#ffb46b"),
    warmInner = new T.Color("#ffcf8a"),
    warmBulb = new T.Color("#fff1c9"),
    hell = new T.Color("#ff2a1a"),
    hellBulb = new T.Color("#ff8a70"),
    white = new T.Color("#ffffff");
  return {
    spot,
    lamp,
    cone,
    // `mood.red` färbt die Lampe für den Teufel rot, `mood.flicker` lässt sie im Chaos unruhig flackern und pendeln.
    update(t: number, motion: boolean, tint: number, mood = { red: 0, flicker: 0 }) {
      // Leichtes Pendeln und seltenes Flackern; `tint` dunkelt den Raum bei Spannung ab.
      const swing = 0.025 + mood.flicker * 0.09;
      const sway = motion ? Math.sin(t * (0.7 + mood.flicker * 1.6)) * swing : 0;
      lamp.rotation.z = sway;
      lamp.rotation.x = motion ? Math.sin(t * 1.3) * swing * 0.5 * mood.flicker : 0;
      const rare = Math.sin(t * 13.1) * Math.sin(t * 7.3) > 0.97;
      const wild = Math.sin(t * 31.7) * Math.sin(t * 17.9) > 0.35 - mood.flicker * 0.5;
      const flicker = motion && (rare || (mood.flicker > 0.05 && wild)) ? 0.82 - mood.flicker * 0.45 : 1;
      spot.color.lerpColors(warm, hell, mood.red);
      (inner.material as T.MeshBasicMaterial).color.lerpColors(warmInner, hell, mood.red);
      (bulb.material as T.MeshBasicMaterial).color.lerpColors(warmBulb, hellBulb, mood.red);
      (cone.material as T.MeshBasicMaterial).color.lerpColors(white, hell, mood.red);
      spot.intensity = 5.2 * flicker * (1 - tint * 0.15) * (1 + mood.red * 0.3);
      (cone.material as T.MeshBasicMaterial).opacity = 0.16 * flicker * (1 + mood.red);
      fill.intensity = 0.38 * (1 - tint * 0.8);
      if (!motion) return;
      const p = dustGeo.attributes.position as T.BufferAttribute;
      for (let i = 0; i < count; i++) {
        let y = p.getY(i) + 0.0025;
        if (y > tableTop + 4.5) y = tableTop + 0.3;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t * 0.5 + seeds[i]) * 0.0015);
      }
      p.needsUpdate = true;
    },
  };
}
