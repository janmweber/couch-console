// Eisschollen-Arena: Bumper, Kristall und Polarwind in 3D (Spec 1.7, 3.2). Reine Anzeige, alle Orte kommen vom Server.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bumper } from "../../../shared/ice.ts";
import { texture } from "../../hunt/models.ts";
import type { Frame } from "../motion.ts";

export const crystalColor = "#d62bff"; // hebt sich vom Eis und von allen Platzfarben ab
const sinkS = 0.45,
  punchS = 0.45,
  streaks = 80,
  flakes = 110,
  field = 11; // halbe Kantenlänge des Schneetreibens in Metern

type Timing = { dt: number; moving: boolean };

// Pfeiler aus drei Zacken. Am Fuß ist er genau so breit wie der Stoßkreis am Server.
function pillar() {
  const spike = (r: number, h: number, x: number, z: number, turn: number) => {
    const geo = new T.CylinderGeometry(r * 0.16, r, h, 7, 3);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / h + 0.5;
      const chip = 1 - 0.14 * Math.abs(Math.sin(y * 9 + Math.atan2(p.getZ(i), p.getX(i)) * 3)) * Math.min(1, y * 4);
      p.setX(i, p.getX(i) * chip);
      p.setZ(i, p.getZ(i) * chip);
    }
    geo.rotateY(turn);
    geo.translate(x, h / 2 - 0.05, z);
    return geo;
  };
  const parts = [spike(bumper.radius, 1.75, 0, 0, 0.3), spike(0.3, 1.05, 0.27, 0.12, 1), spike(0.26, 0.8, -0.24, 0.2, 2)];
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return geo;
}

// Drei Winkel hintereinander, Spitze nach +x.
function arrows() {
  const shape = new T.Shape(
    [
      [0.45, 0],
      [-0.1, 0.9],
      [-0.5, 0.9],
      [0.05, 0],
      [-0.5, -0.9],
      [-0.1, -0.9],
    ].map(([x, y]) => new T.Vector2(x, y)),
  );
  const parts = [-1.1, 0, 1.1].map((x) => new T.ShapeGeometry(shape).translate(x, 0, 0));
  const geo = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return geo.rotateX(-Math.PI / 2);
}

export function createMods() {
  const root = new T.Group();
  const glass = (options: T.MeshBasicMaterialParameters) =>
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...options });

  // --- Eisberg-Bumper ---
  const spire = pillar();
  const foot = new T.RingGeometry(bumper.radius - 0.06, bumper.radius + 0.12, 40).rotateX(-Math.PI / 2);
  const footMat = glass({ color: "#155a94", opacity: 0.85 });
  const posts = [0, 1].map((i) => {
    const group = new T.Group();
    const material = new T.MeshLambertMaterial({ color: "#9fdcf7", emissive: "#1c6fb5", flatShading: true, toneMapped: false });
    const body = new T.Mesh(spire, material);
    body.rotation.y = i * 2.1;
    const ring = new T.Mesh(foot, footMat);
    ring.position.y = 0.02;
    ring.renderOrder = 3;
    group.add(body, ring);
    group.visible = false;
    root.add(group);
    return { group, body, material, sunk: Infinity, hit: punchS }; // sunk: Sekunden seit dem Bruch, Infinity = steht oder fehlt
  });

  // --- Schwergewicht-Kristall ---
  const gem = new T.Group();
  const stone = new T.Mesh(
    new T.OctahedronGeometry(0.36),
    new T.MeshLambertMaterial({ color: crystalColor, emissive: crystalColor, emissiveIntensity: 0.55, flatShading: true, toneMapped: false }),
  );
  stone.scale.y = 1.5;
  const halo = new T.Mesh(
    new T.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2),
    glass({
      map: texture(128, (c) => {
        const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
        g.addColorStop(0, crystalColor + "dd");
        g.addColorStop(0.45, crystalColor + "66");
        g.addColorStop(1, crystalColor + "00");
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }),
    }),
  );
  halo.position.y = 0.024;
  halo.renderOrder = 3;
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.1, 0.34, 2.8, 16, 1, true).translate(0, 1.4, 0),
    glass({ color: crystalColor, opacity: 0.22, side: T.DoubleSide }),
  );
  beam.renderOrder = 6;
  gem.add(stone, halo, beam);
  gem.visible = false;
  root.add(gem);
  let born = 0; // Sekunden, seit der Kristall liegt

  // --- Polarwind: Die Gruppe zeigt mit +x in Windrichtung. ---
  const windy = new T.Group();
  const gale = glass({}),
    pointer = glass({ color: "#0f4c80" });
  const cloud = (geometry: T.BufferGeometry, count: number, tints: string[]) => {
    const mesh = new T.InstancedMesh(geometry, gale, count);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    const colors = tints.map((c) => new T.Color(c));
    const bits = Array.from({ length: count }, (_, i) => {
      mesh.setColorAt(i, colors[i % colors.length]);
      return {
        along: Math.random(),
        across: (Math.random() * 2 - 1) * field,
        y: 0.2 + Math.random() * 2.4,
        pace: 0.75 + Math.random() * 0.6,
        size: 0.6 + Math.random() * 0.8,
      };
    });
    windy.add(mesh);
    return { mesh, bits };
  };
  // Weiß ist vor dem Meer zu sehen, Blau vor dem hellen Eis.
  const lines = cloud(new T.BoxGeometry(1.7, 0.035, 0.05), streaks, ["#ffffff", "#3d8fc7"]);
  const snow = cloud(new T.IcosahedronGeometry(0.065, 0), flakes, ["#ffffff", "#7dbde2"]);
  const arrow = new T.Mesh(arrows(), pointer);
  arrow.position.y = 0.03;
  arrow.renderOrder = 3;
  windy.add(arrow);
  windy.visible = false;
  root.add(windy);
  let level = 0, // Stärke des Treibens, 0..1
    travel = 0; // zurückgelegter Weg in Feldlängen
  const matrix = new T.Matrix4(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    straight = new T.Quaternion();

  let round = -1,
    clock = 0;

  function updatePosts(frame: Frame, fresh: boolean, { dt, moving }: Timing) {
    posts.forEach((p, i) => {
      const spot = frame.bumpers?.[i];
      if (spot) {
        p.sunk = Infinity;
        p.group.visible = true;
        p.group.position.set(spot.x, 0, spot.z);
      } else if (fresh) p.group.visible = false;
      else if (p.group.visible) {
        p.sunk = p.sunk === Infinity ? 0 : p.sunk + dt;
        const gone = moving ? p.sunk / sinkS : 1;
        p.group.visible = gone < 1;
        p.group.position.y = -2.4 * gone * gone;
      }
      // Beim Abprall staucht der Pfeiler kurz und leuchtet auf.
      p.hit = Math.min(punchS, p.hit + dt);
      const left = 1 - p.hit / punchS;
      p.material.emissiveIntensity = 0.35 + 1.4 * left;
      const squash = moving ? 0.2 * left * Math.cos(p.hit * 34) : 0;
      p.body.scale.set(1 + squash, 1 - squash * 0.8, 1 + squash);
    });
  }

  function updateGem(frame: Frame, { dt, moving }: Timing) {
    const spot = frame.crystal;
    if (!spot) {
      gem.visible = false;
      return;
    }
    if (!gem.visible || gem.position.x !== spot.x || gem.position.z !== spot.z) born = 0;
    born += dt;
    gem.visible = true;
    gem.position.set(spot.x, 0, spot.z);
    gem.scale.setScalar(moving ? Math.max(0.01, Math.min(1, born / 0.3)) : 1);
    stone.position.y = 0.85 + (moving ? 0.12 * Math.sin(clock * 3) : 0);
    stone.rotation.y = moving ? clock * 1.8 : 0.5;
    halo.material.opacity = moving ? 0.8 + 0.2 * Math.sin(clock * 5) : 1;
  }

  function updateWind(frame: Frame, fresh: boolean, { dt, moving }: Timing) {
    const { wind } = frame;
    const target = !wind ? 0 : wind.blowing ? 1 : 0.35;
    level = fresh ? 0 : moving ? level + (target - level) * (1 - Math.exp(-dt * 6)) : target;
    windy.visible = level > 0.02;
    if (!windy.visible) return;
    if (wind) windy.rotation.y = -Math.atan2(wind.z, wind.x);
    arrow.visible = !!wind;
    arrow.scale.setScalar(Math.max(0.3, Math.min(1, frame.floe.safe / 4.5)));
    pointer.opacity = moving ? 0.5 + 0.25 * Math.sin(clock * 11) : 0.65;
    gale.opacity = 0.9 * level;
    travel += dt * (0.15 + 0.65 * level);
    for (const { mesh, bits } of [lines, snow]) {
      bits.forEach((b, i) => {
        const along = (b.along + travel * b.pace) % 1;
        at.set((along * 2 - 1) * field, b.y + 0.1 * Math.sin(along * 20 + i), b.across);
        size.set(mesh === lines.mesh ? b.size * (0.4 + 0.8 * level) : b.size, b.size, b.size);
        mesh.setMatrixAt(i, matrix.compose(at, straight, size));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    root,
    bump(post: number) {
      if (posts[post]) posts[post].hit = 0;
    },
    // `dt` ist in der Pause 0; ohne Bewegung (reduced motion) bleiben Schnee und Kristall stehen.
    update(frame: Frame, timing: Timing) {
      const fresh = frame.round !== round;
      round = frame.round;
      clock += timing.moving ? timing.dt : 0;
      const still = timing.moving ? timing : { ...timing, dt: 0 };
      updatePosts(frame, fresh, timing);
      updateGem(frame, still);
      updateWind(frame, fresh, still);
    },
    dispose() {
      lines.mesh.dispose(); // Instanzpuffer kennt disposeTree nicht
      snow.mesh.dispose();
    },
  };
}
