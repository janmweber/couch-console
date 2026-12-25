// Ebbe & Flut: alles, was am Vulkan glüht und raucht – Lava in Becken, Rinnen und Fällen, ihr Punktlicht, Rauch über dem
// Krater, Funken und die Steine, die beim Grollen herunterpoltern.
import * as T from "three";
import { texture } from "../../../hunt/models.ts";
import { clamp, smooth } from "../../motion.ts";
import { chunk, hash, noiseGlsl } from "../craft.ts";
import { crater, falls, pools, runs, type Pool, type Run } from "./layout.ts";

/* Oberfläche */

const vertex = /* glsl */ `
attribute vec3 flow; // Lage quer und längs in m, Fließtempo
attribute float bank; // 0 am Ufer bis 1 in der Mitte
varying vec3 vFlow;
varying float vBank;
varying vec3 vAt;
void main() {
  vFlow = flow;
  vBank = bank;
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// Zähe Glut: helle Adern fließen zwischen dunkleren Schollen, am Ufer kühlt sie ab. Ohne Tonwertkurve, sonst verblasst sie.
const fragment = /* glsl */ `
uniform float time;
uniform float heat;
varying vec3 vFlow;
varying float vBank;
varying vec3 vAt;
${noiseGlsl}
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
void main() {
  vec2 q = vec2(vFlow.x, vFlow.y - time * vFlow.z);
  vec2 warp = vec2(noise2(q * 1.1 + time * 0.05), noise2(q * 1.1 + 5.0 - time * 0.04)) - 0.5;
  float a = noise2(q * vec2(1.9, 1.3) + warp * 1.6), b = noise2(q * vec2(4.6, 3.1) - warp * 2.2 + 7.0);
  float swell = 0.5 + 0.5 * sin(time * 0.8 + 5.0 * noise2(vAt.xz * 0.5));
  float glow = a * 0.65 + b * 0.35 + 0.1 * swell + 0.2 * heat;
  vec3 color = mix(srgb(226.0, 66.0, 14.0), srgb(255.0, 138.0, 28.0), smoothstep(0.3, 0.52, glow));
  color = mix(color, srgb(255.0, 206.0, 78.0), smoothstep(0.54, 0.78, glow));
  color = mix(color, srgb(255.0, 243.0, 176.0), smoothstep(0.82, 1.0, glow));
  float crust = smoothstep(0.6, 0.7, noise2(q * vec2(1.5, 1.1) + warp * 0.8 + 21.0)) * (1.0 - 0.7 * heat);
  color = mix(color, srgb(134.0, 44.0, 22.0), crust * 0.7 * (1.0 - min(1.0, vFlow.z * 0.8)));
  float edge = smoothstep(0.02, 0.24, vBank + 0.14 * (b - 0.5));
  color = mix(srgb(120.0, 34.0, 16.0), color, edge);
  gl_FragColor = vec4(min(color * (1.0 + 0.25 * heat), vec3(1.0)), 1.0);
  #include <colorspace_fragment>
}`;

function surface(rows: readonly { at: readonly T.Vector3[]; flow: readonly [number, number][]; bank: readonly number[] }[], speed: number) {
  const position: number[] = [],
    flow: number[] = [],
    bank: number[] = [],
    index: number[] = [];
  const wide = rows[0].at.length;
  for (const row of rows)
    row.at.forEach((p, i) => {
      position.push(p.x, p.y, p.z);
      flow.push(...row.flow[i], speed);
      bank.push(row.bank[i]);
    });
  for (let r = 0; r + 1 < rows.length; r++)
    for (let i = 0; i + 1 < wide; i++) {
      const a = r * wide + i,
        c = a + wide;
      index.push(a, a + 1, c, a + 1, c + 1, c);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("flow", new T.Float32BufferAttribute(flow, 3));
  g.setAttribute("bank", new T.Float32BufferAttribute(bank, 1));
  g.setIndex(index);
  return g;
}

// Band entlang einer Linie, quer dazu waagerecht und in der Mitte leicht gewölbt
function ribbon({ points, half }: Run, speed: number, spread: number) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, "centripetal");
  const long = curve.getLength(),
    steps = Math.max(8, Math.round(long / 0.12));
  const across = [-1, -0.55, 0, 0.55, 1];
  const rows = Array.from({ length: steps + 1 }, (_, i) => {
    const p = curve.getPointAt(i / steps),
      dir = curve.getTangentAt(i / steps).setY(0).normalize();
    const side = new T.Vector3(-dir.z, 0, dir.x),
      width = half + spread;
    return {
      at: across.map((s) => p.clone().addScaledVector(side, s * width).add(new T.Vector3(0, 0.05 * (1 - s * s), 0))),
      flow: across.map((s): [number, number] => [s * width, (i / steps) * long]),
      bank: across.map((s) => 1 - Math.abs(s)),
    };
  });
  return surface(rows, speed);
}

function lake({ x, y, z, rx, rz }: Pool) {
  const rings = 7,
    around = 40;
  const rows = Array.from({ length: rings + 1 }, (_, r) => {
    const s = (r / rings) * 1.12; // reicht unter das Ufer
    const spots = Array.from({ length: around + 1 }, (_, i) => {
      const a = (i / around) * 2 * Math.PI;
      return new T.Vector3(x + Math.cos(a) * rx * s, y, z + Math.sin(a) * rz * s);
    });
    return { at: spots, flow: spots.map((p): [number, number] => [p.x, p.z]), bank: spots.map(() => clamp(1.12 - s) * 2) };
  });
  return surface(rows, 0.06);
}

/* Weiche Punkte für Rauch, Funken und Schein */

const soft = (stops: readonly (readonly [number, string])[]) =>
  texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, tone] of stops) g.addColorStop(at, tone);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });

const puffs = 14,
  sparks = 22;
const lamps = [
  { x: -1.2, y: 1.25, z: 4.75, power: 4.5, far: 5.5 },
  { x: 6.2, y: 1.9, z: -1.3, power: 5, far: 5.5 },
  { x: -4.8, y: 3.2, z: -2.3, power: 4, far: 4.5 },
  { x: -2.0, y: 5.3, z: -1.0, power: 4.5, far: 5 },
] as const;

export function createLava() {
  const root = new T.Group();
  const time = { value: 0 },
    heat = { value: 0.2 };
  const melt = new T.ShaderMaterial({ uniforms: { time, heat }, vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide });
  const crown: Pool = { x: crater.x, y: crater.y, z: crater.z, rx: crater.lake, rz: crater.lake };
  for (const shape of [
    ...[...pools, crown].map(lake),
    ...runs.map((run) => ribbon(run, 0.28, 0.12)),
    ...falls.map((run) => ribbon(run, 1.1, 0)),
  ])
    root.add(new T.Mesh(shape, melt));

  const lights = lamps.map(({ x, y, z, power, far }) => {
    const light = new T.PointLight("#ff8436", power, far, 1.7);
    light.position.set(x, y, z);
    root.add(light);
    return light;
  });

  const cloud = soft([[0, "#ffffffd0"], [0.45, "#ffffff70"], [1, "#ffffff00"]]);
  const smoke = Array.from({ length: puffs }, () => {
    const puff = new T.Sprite(new T.SpriteMaterial({ map: cloud, transparent: true, depthWrite: false, opacity: 0 }));
    puff.renderOrder = 2;
    root.add(puff);
    return puff;
  });
  const dot = soft([[0, "#fff2b8"], [0.3, "#ffb03c"], [1, "#ff6a0000"]]);
  // Funken steigen aus dem Krater, aus der Rinne und aus den beiden Becken.
  const sources = [[crater.x, crater.y, crater.z, 0.5], [-1.25, 0.4, 4.3, 0.5], [6.0, 0.9, -1.2, 1.4], [-4.8, 2.3, -2.4, 1.1]] as const;
  const embers = Array.from({ length: sparks }, () => {
    const ember = new T.Sprite(new T.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    ember.renderOrder = 3;
    root.add(ember);
    return ember;
  });
  const cold = new T.Color("#efe3dc"),
    warm = new T.Color("#ffb98a");

  return {
    root,
    heat,
    // `quake`: 0 ruhig bis 1 mitten im Grollen, `near`: Der Berg bebt nach dieser Runde.
    update(t: number, moving: boolean, quake: number, near: boolean) {
      if (moving) time.value = t % 3600;
      const beat = moving ? 0.5 + 0.5 * Math.sin(t * (near ? 2.6 : 1.1)) : 0.5;
      heat.value = Math.min(1, (near ? 0.3 : 0.16) + (near ? 0.2 : 0.09) * beat + 0.8 * quake);
      lights.forEach((light, i) => (light.intensity = lamps[i].power * (0.75 + 0.9 * heat.value + 0.08 * Math.sin(t * 2.3 + i * 2))));
      smoke.forEach((puff, i) => {
        const age = ((moving ? t * 0.085 : 0) + i / puffs) % 1,
          turn = i * 2.4;
        const drift = age * age;
        puff.position.set(
          crater.x + 0.45 * Math.sin(turn) * (1 - age * 0.4) + 1.1 * drift + 0.12 * Math.sin(t * 0.5 + i),
          crater.y + 0.25 + 2.3 * age,
          crater.z + 0.35 * Math.cos(turn) - 0.3 * drift,
        );
        puff.scale.setScalar(0.7 + 1.5 * age + 0.5 * quake);
        puff.material.rotation = turn + age * 1.2;
        puff.material.opacity = (0.3 + 0.25 * quake) * smooth(age / 0.18) * smooth((1 - age) / 0.55);
        puff.material.color.copy(warm).lerp(cold, smooth(age * 2.2));
      });
      embers.forEach((ember, i) => {
        const [x, y, z, wide] = sources[i % sources.length];
        const age = ((moving ? t * (0.2 + 0.12 * hash(i)) : 0.3) + i * 0.618) % 1;
        ember.position.set(x + (hash(i + 5) - 0.5) * 2 * wide + 0.2 * Math.sin(t * 1.4 + i), y + (1.1 + 0.9 * quake) * age, z + (hash(i + 9) - 0.5) * wide);
        ember.scale.setScalar((0.1 + 0.09 * quake) * Math.sin(Math.PI * age));
      });
    },
  };
}

/* Steinschlag */

// Aus dem Hang in die Lava: Start und Ziel je Brocken
const tumbles = [
  [-3.4, 4.0, -0.9, -4.6, 2.3, -2.4], [-3.0, 4.2, -2.0, -5.4, 2.3, -2.7], [-3.6, 3.9, -0.6, -4.1, 2.3, -1.9], [-1.6, 3.8, 3.3, -1.9, 0.3, 4.4],
  [0.8, 3.9, 3.3, 0.5, 0.4, 4.3], [-3.7, 3.7, 3.2, -3.9, 0.1, 4.0], [4.0, 3.9, -0.8, 5.9, 0.9, -1.3], [4.1, 3.7, -1.9, 6.9, 0.9, -1.8], [4.0, 3.9, -0.2, 5.6, 0.9, -0.9],
] as const;

export function createBoulders(material: T.Material) {
  const shape = chunk(3, 1, 0.4);
  const count = shape.attributes.position.count;
  const tone = new T.Color("#6f5f5c");
  shape.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: count }, () => tone.toArray()).flat(), 3));
  const mesh = new T.InstancedMesh(shape, material, tumbles.length);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.visible = false;
  const matrix = new T.Matrix4(),
    place = new T.Vector3(),
    spin = new T.Quaternion(),
    lean = new T.Euler(),
    size = new T.Vector3();
  return {
    mesh,
    // k: 0 bis 1 über das ganze Grollen, sonst undefined
    update(k: number | undefined) {
      mesh.visible = k !== undefined;
      if (k === undefined) return;
      tumbles.forEach(([ax, ay, az, bx, by, bz], i) => {
        const u = clamp((k - 0.05 - 0.05 * i) / 0.45);
        const fall = u * u;
        place.set(ax + (bx - ax) * u, ay + (by - ay) * fall + 0.45 * Math.abs(Math.sin(u * 9.4)) * (1 - u), az + (bz - az) * u);
        lean.set(u * 9 + i, i * 2, u * 7);
        const s = u > 0 && u < 1 ? 0.2 + 0.1 * hash(i) : 0;
        mesh.setMatrixAt(i, matrix.compose(place, spin.setFromEuler(lean), size.setScalar(s)));
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose: () => mesh.dispose(),
  };
}
