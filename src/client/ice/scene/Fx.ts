// Eisschollen-Arena: Splitter, Wasserspritzer, Schneestaub und Kamerawackeln (Spec 2.4, 3.2). Alle Teilchen liegen in festen
// Pools: Im Spiel entsteht keine neue Geometrie, ein Rundenwechsel leert die Pools nur. Freigegeben wird beim Verlassen.
import * as T from "three";
import { seaY } from "./Sea.ts";

const gravity = 14,
  maxShards = 90,
  maxDrops = 220,
  maxCrowns = 8,
  crownS = 0.75,
  hard = 4, // ab dieser Annäherung in m/s fliegen Splitter
  fewer = 0.3; // Anteil der Teilchen bei reduzierter Bewegung

type Bit = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  spin: number;
  tint: T.Color;
};
const spread = (n: number) => (Math.random() * 2 - 1) * n;
const pick = <V>(list: V[]) => list[Math.floor(Math.random() * list.length)];
const tints = (...list: string[]) => list.map((c) => new T.Color(c));
// Blautöne, weil Weiß auf dem hellen Eis untergeht
const icy = tints("#ffffff", "#a5dcf5", "#4aa6d2"),
  foam = tints("#ffffff", "#d4f2ff", "#9bd9f2"),
  powder = tints("#ffffff", "#b9e2f3");

// Fester Vorrat an Teilchen; ist er voll, ersetzt das neueste das älteste.
function pool(geometry: T.BufferGeometry, material: T.Material, max: number, bouncy: boolean) {
  const mesh = new T.InstancedMesh(geometry, material, max);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  for (let i = 0; i < max; i++) mesh.setColorAt(i, icy[0]); // legt den Farbpuffer schon vor dem ersten Bild an
  mesh.count = 0;
  const bits = Array.from(
    { length: max },
    (): Bit => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, size: 0, spin: 0, tint: icy[0] }),
  );
  let next = 0;
  const matrix = new T.Matrix4(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    euler = new T.Euler(),
    turn = new T.Quaternion();
  return {
    mesh,
    add(part: Omit<Bit, "age">) {
      Object.assign(bits[next], part, { age: 0 });
      next = (next + 1) % max;
    },
    clear() {
      for (const b of bits) b.life = 0;
      mesh.count = 0;
    },
    // Auf dem Eis springen Splitter noch einmal, Tropfen vergehen dort. Im Meer verschwindet beides.
    update(dt: number, safe: number) {
      let n = 0;
      for (const b of bits) {
        if (b.age >= b.life) continue;
        b.age += dt;
        b.vy -= gravity * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        if (b.y < 0 && b.vy < 0 && Math.hypot(b.x, b.z) < safe) {
          if (!bouncy) b.life = 0;
          b.y = 0;
          b.vy *= -0.35;
          b.vx *= 0.6;
          b.vz *= 0.6;
        } else if (b.y < seaY && b.vy < 0) b.life = 0;
        if (b.age >= b.life) continue;
        const turned = b.spin * b.age;
        turn.setFromEuler(euler.set(turned, turned * 0.7, 0));
        size.setScalar(b.size * Math.min(1, (1 - b.age / b.life) * 3));
        mesh.setMatrixAt(n, matrix.compose(at.set(b.x, b.y, b.z), turn, size));
        mesh.setColorAt(n, b.tint);
        n++;
      }
      mesh.count = n;
      if (!n) return;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    },
  };
}

// Wasserkrone: offener Kelch mit gezacktem Rand, 1 m hoch. Größe und Höhe kommen je Instanz dazu.
function crownShape() {
  const around = 20;
  const geo = new T.CylinderGeometry(1, 0.55, 1, around, 2, true).translate(0, 0.5, 0);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < 0.99) continue;
    const step = i % (around + 1);
    p.setY(i, step % 2 ? 1.15 : 0.7);
  }
  return geo;
}

export function createFx() {
  const root = new T.Group();
  const shards = pool(
    new T.TetrahedronGeometry(1),
    new T.MeshLambertMaterial({ flatShading: true, emissive: "#1c4f6e", toneMapped: false }),
    maxShards,
    true,
  );
  const drops = pool(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial({ toneMapped: false }), maxDrops, false);

  const crowns = new T.InstancedMesh(
    crownShape(),
    new T.MeshBasicMaterial({
      color: "#e4f7ff",
      transparent: true,
      opacity: 0.72,
      side: T.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
    maxCrowns,
  );
  crowns.frustumCulled = false;
  crowns.count = 0;
  crowns.renderOrder = 6;
  const rising = Array.from({ length: maxCrowns }, () => ({ x: 0, z: 0, age: crownS }));
  let nextCrown = 0;
  root.add(shards.mesh, drops.mesh, crowns);

  const matrix = new T.Matrix4(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    straight = new T.Quaternion();
  let trauma = 0; // 0..1, klingt ab; das Wackeln wächst mit dem Quadrat

  const amount = (n: number, moving: boolean) => Math.round(moving ? n : n * fewer);
  function spray(x: number, y: number, z: number, out: number, up: number, tint: T.Color, big: number) {
    const angle = Math.random() * 2 * Math.PI,
      speed = out * (0.35 + 0.65 * Math.random());
    return {
      x,
      y,
      z,
      vx: Math.cos(angle) * speed,
      vy: up * (0.45 + 0.55 * Math.random()),
      vz: Math.sin(angle) * speed,
      life: 0.7 + Math.random() * 0.5,
      size: big * (0.6 + 0.8 * Math.random()),
      spin: spread(14),
      tint,
    };
  }

  return {
    root,
    // Zusammenstoß oder Pfeiler: je kräftiger, desto mehr Splitter.
    hit(x: number, z: number, power: number, moving: boolean) {
      if (power < hard) return;
      const k = Math.min(1, power / 13);
      for (let n = amount(4 + 16 * k, moving); n > 0; n--)
        shards.add(spray(x + spread(0.15), 0.35 + Math.random() * 0.5, z + spread(0.15), 1.5 + 4 * k, 2 + 3 * k, pick(icy), 0.09));
      for (let n = amount(10 * k, moving); n > 0; n--) drops.add(spray(x, 0.3, z, 2 + 2 * k, 2.2, pick(powder), 0.05));
    },
    // Schneestaub hinter einem Dash
    dash(x: number, z: number, yaw: number, moving: boolean) {
      for (let n = amount(9, moving); n > 0; n--) {
        const bit = spray(x, 0.08, z, 0.8, 2, pick(powder), 0.055);
        drops.add({ ...bit, vx: bit.vx - Math.cos(yaw) * 1.8, vz: bit.vz - Math.sin(yaw) * 1.8 });
      }
    },
    // Ein Ring bricht: Splitter auf der Bruchkante, Gischt über dem abtreibenden Eis
    shatter(inner: number, outer: number, moving: boolean) {
      const spot = () => {
        const angle = Math.random() * 2 * Math.PI,
          r = inner + (outer - inner) * Math.random();
        return [Math.cos(angle) * r, Math.sin(angle) * r] as const;
      };
      for (let n = amount(6 + inner * 4, moving); n > 0; n--) {
        const [x, z] = spot();
        shards.add(spray(x, 0.05, z, 1.2, 4, pick(icy), 0.11));
      }
      for (let n = amount(12 + inner * 8, moving); n > 0; n--) {
        const [x, z] = spot();
        drops.add(spray(x, 0, z, 1.1, 4.2, pick(foam), 0.07));
      }
    },
    splash(x: number, z: number, moving: boolean) {
      for (let n = amount(30, moving); n > 0; n--) drops.add(spray(x, seaY + 0.05, z, 2.6, 6.6, pick(foam), 0.09));
      if (!moving) return;
      Object.assign(rising[nextCrown], { x, z, age: 0 });
      nextCrown = (nextCrown + 1) % maxCrowns;
    },
    // Stärke 0..1. Mehrere Stöße zugleich addieren sich nicht.
    jolt(k: number) {
      trauma = Math.max(trauma, Math.min(1, k));
    },
    // Versetzt die fertig ausgerichtete Kamera. Ohne Bewegung (reduced motion) bleibt sie ganz ruhig.
    sway(camera: T.Camera, t: number, dt: number, moving: boolean) {
      trauma = moving ? Math.max(0, trauma - dt * 2.4) : 0;
      if (!trauma) return;
      const reach = 0.32 * trauma * trauma;
      camera.translateX(reach * Math.sin(t * 83));
      camera.translateY(reach * Math.sin(t * 97 + 1.7));
      camera.rotateZ(reach * 0.05 * Math.sin(t * 71 + 0.6));
    },
    clear() {
      shards.clear();
      drops.clear();
      for (const c of rising) c.age = crownS;
      crowns.count = 0;
      trauma = 0;
    },
    update(dt: number, safe: number) {
      shards.update(dt, safe);
      drops.update(dt, safe);
      let n = 0;
      for (const c of rising) {
        if (c.age >= crownS) continue;
        c.age += dt;
        const k = Math.min(1, c.age / crownS);
        const wide = 0.32 + 0.75 * k;
        size.set(wide, Math.max(0.001, 1.5 * Math.sin(Math.PI * k)), wide);
        crowns.setMatrixAt(n++, matrix.compose(at.set(c.x, seaY - 0.05, c.z), straight, size));
      }
      crowns.count = n;
      if (n) crowns.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      for (const mesh of [shards.mesh, drops.mesh, crowns]) mesh.dispose(); // Instanzpuffer kennt disposeTree nicht
    },
  };
}
