// Ebbe & Flut: alles, was am Vulkan glüht und raucht – Lava in Becken, Rinnen und Rinnsalen, ihr Punktlicht, Rauch über dem
// Krater, Funken und die Steine, die beim Grollen herunterpoltern.
import * as T from "three";
import { texture } from "../../../hunt/models.ts";
import { clamp, smooth } from "../../motion.ts";
import { chunk, hash, noise, noiseGlsl } from "../craft.ts";
import { crater, falls, lavaAt, pools, runs, type Pool, type Run } from "./layout.ts";

/* Oberfläche */

const vertex = /* glsl */ `
attribute vec3 flow; // Lage quer und längs in m, Fließtempo
attribute vec2 bank; // 0 am Ufer bis 1 in der Mitte, 1: zerfasertes Rinnsal am Hang
varying vec3 vFlow;
varying vec2 vBank;
varying vec3 vAt;
void main() {
  vFlow = flow;
  vBank = bank;
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
// Zähe Glut: helle Adern fließen zwischen dunkleren Schollen, am Ufer kühlt sie ab. Rinnsale reißen auf und lassen den Fels
// durchscheinen. Ohne Tonwertkurve, sonst verblasst die Farbe.
const fragment = /* glsl */ `
uniform float time;
uniform float heat;
varying vec3 vFlow;
varying vec2 vBank;
varying vec3 vAt;
${noiseGlsl}
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
void main() {
  vec2 q = vec2(vFlow.x, vFlow.y - time * vFlow.z);
  float torn = vBank.y * (0.62 * noise2(vec2(vAt.x * 5.0, vFlow.y * 1.6)) + 0.3 * noise2(vec2(q.x * 11.0, q.y * 2.6)));
  float inside = vBank.x - torn * (1.0 - 0.35 * heat);
  if (vBank.y > 0.5 && inside < 0.02) discard;
  vec2 warp = vec2(noise2(q * 1.1 + time * 0.05), noise2(q * 1.1 + 5.0 - time * 0.04)) - 0.5;
  float a = noise2(q * vec2(1.9, 1.3) + warp * 1.8), b = noise2(q * vec2(4.6, 3.1) - warp * 2.4 + 7.0);
  float swell = 0.5 + 0.5 * sin(time * 0.8 + 5.0 * noise2(vAt.xz * 0.5));
  // Dunkelrote Haut, durch die ein Netz heller Fugen bricht. Wo es fließt, reißt sie weiter auf.
  float quick = min(1.0, vFlow.z * 1.2);
  float seam = 1.0 - smoothstep(0.0, 0.1, abs(noise2(q * 1.9 + warp * 1.7 + 40.0) - 0.5));
  float vein = 1.0 - smoothstep(0.0, 0.13, abs(noise2(q * vec2(5.2, 3.8) + warp * 2.6 + 11.0) - 0.5));
  float glow = 0.12 + 0.34 * a + 0.16 * b + 0.36 * seam + 0.14 * vein + 0.05 * swell + 0.2 * heat + 0.16 * quick;
  vec3 color = mix(srgb(104.0, 20.0, 8.0), srgb(214.0, 48.0, 8.0), smoothstep(0.26, 0.44, glow));
  color = mix(color, srgb(255.0, 112.0, 18.0), smoothstep(0.42, 0.62, glow));
  color = mix(color, srgb(255.0, 178.0, 48.0), smoothstep(0.64, 0.86, glow));
  color = mix(color, srgb(255.0, 230.0, 140.0), smoothstep(0.92, 1.12, glow));
  float shore = smoothstep(0.02, 0.3, inside + 0.16 * (b - 0.5));
  color = mix(srgb(96.0, 20.0, 8.0), color, shore);
  gl_FragColor = vec4(min(color * (1.0 + 0.2 * heat), vec3(1.0)), 1.0);
  #include <colorspace_fragment>
}`;

type Row = { at: readonly T.Vector3[]; flow: readonly [number, number][]; bank: readonly number[] };
function surface(rows: readonly Row[], speed: number, torn: 0 | 1) {
  const position: number[] = [],
    flow: number[] = [],
    bank: number[] = [],
    index: number[] = [];
  const wide = rows[0].at.length;
  for (const row of rows)
    row.at.forEach((p, i) => {
      position.push(p.x, p.y, p.z);
      flow.push(...row.flow[i], speed);
      bank.push(row.bank[i], torn);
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
  g.setAttribute("bank", new T.Float32BufferAttribute(bank, 2));
  g.setIndex(index);
  return g;
}
// Flächen enden am gegrabenen Ufer, nicht am eigenen Rand. Der liegt unter dem Fels.
const bankAt = (p: T.Vector3) => clamp(-lavaAt(p.x, p.z).d / 0.34);

function ribbon({ points, half, face = [0, 1] }: Run, torn: boolean) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), false, "centripetal");
  const long = curve.getLength(),
    steps = Math.max(8, Math.round(long / 0.09));
  const across = [-1, -0.7, -0.35, 0, 0.35, 0.7, 1];
  const rows = Array.from({ length: steps + 1 }, (_, i): Row => {
    const p = curve.getPointAt(i / steps);
    // Rinnsale fallen fast senkrecht, ihre Breite liegt deshalb quer zur Wand. Sie wölben sich etwas aus ihr heraus.
    const dir = torn ? new T.Vector3(face[0], 0, face[1]) : curve.getTangentAt(i / steps).setY(0).normalize();
    const side = new T.Vector3(-dir.z, 0, dir.x);
    // Mal breit, mal fast abgeschnürt, unten läuft es in die Lava aus.
    const u = i / steps;
    const width = torn ? half * (0.5 + 1.0 * noise(u * long * 1.7 + points[0][0] * 9, half * 40) + 0.5 * smooth((u - 0.8) / 0.2)) : half * 1.5;
    const out = torn ? dir.multiplyScalar(0.07) : new T.Vector3(0, 0.03, 0);
    const at = across.map((s) => p.clone().addScaledVector(side, s * width).addScaledVector(out, 1 - s * s));
    return { at, flow: across.map((s): [number, number] => [s * width, u * long]), bank: torn ? across.map((s) => 1 - Math.abs(s)) : at.map(bankAt) };
  });
  return surface(rows, torn ? 0.75 : 0.26, torn ? 1 : 0);
}

function lake({ x, y, z, rx, rz }: Pool) {
  const rings = 9,
    around = 48;
  const rows = Array.from({ length: rings + 1 }, (_, r): Row => {
    const s = (r / rings) * 1.15;
    const at = Array.from({ length: around + 1 }, (_, i) => {
      const a = (i / around) * 2 * Math.PI;
      return new T.Vector3(x + Math.cos(a) * rx * s, y, z + Math.sin(a) * rz * s);
    });
    return { at, flow: at.map((p): [number, number] => [p.x, p.z]), bank: at.map(bankAt) };
  });
  return surface(rows, 0.06, 0);
}

/* Weiche Punkte für Rauch, Funken und Schein */

type Stops = readonly (readonly [number, string])[];
const blob = (c: CanvasRenderingContext2D, x: number, y: number, r: number, stops: Stops) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  for (const [at, tone] of stops) g.addColorStop(at, tone);
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
};
// Wölkchen aus mehreren Ballen, zum Rand hin ganz durchsichtig
const cloudlet = () =>
  texture(128, (c) => {
    for (const [x, y, r] of [[64, 66, 46], [44, 56, 30], [84, 54, 32], [58, 38, 28], [80, 78, 30], [42, 80, 28]])
      blob(c, x, y, r, [[0, "#ffffff5c"], [0.5, "#ffffff2c"], [1, "#ffffff00"]]);
  });

const puffs = 16;
// Lampen liegen unter der Höhe der nahen Felder: Sie färben die Felswände, nicht die Platten.
const lamps = [
  { x: -1.1, y: 1.15, z: 4.75, power: 6.5, far: 6 },
  { x: 1.7, y: 0.95, z: 4.45, power: 4, far: 4.5 },
  { x: 5.9, y: 1.45, z: -1.1, power: 8, far: 6 },
  { x: -4.7, y: 2.8, z: -2.2, power: 6, far: 5 },
  { x: -2.2, y: 5.0, z: -1.0, power: 8, far: 5.5 },
] as const;
// Woher die Funken steigen: Mitte, Streuung und Höhe. Die meisten kommen aus dem Krater.
const sources = [
  ...Array.from({ length: 10 }, () => [crater.x, crater.y, crater.z, 0.5, 2.1] as const),
  ...[[-1.2, 0.4, 4.3], [6.0, 0.9, -1.2], [-4.8, 2.3, -2.4]].flatMap(([x, y, z]) => Array.from({ length: 2 }, () => [x, y, z, 0.7, 1] as const)),
];

export function createLava() {
  const root = new T.Group();
  const time = { value: 0 },
    heat = { value: 0.2 };
  const melt = new T.ShaderMaterial({ uniforms: { time, heat }, vertexShader: vertex, fragmentShader: fragment, side: T.DoubleSide });
  const crown: Pool = { x: crater.x, y: crater.y, z: crater.z, rx: crater.lake * 1.2, rz: crater.lake * 1.2 };
  for (const shape of [...[...pools, crown].map(lake), ...runs.map((run) => ribbon(run, false)), ...falls.map((run) => ribbon(run, true))])
    root.add(new T.Mesh(shape, melt));

  const lights = lamps.map(({ x, y, z, power, far }) => {
    const light = new T.PointLight("#ff7a30", power, far, 1.6);
    light.position.set(x, y, z);
    root.add(light);
    return light;
  });

  const cloud = cloudlet();
  const smoke = Array.from({ length: puffs }, () => {
    const puff = new T.Sprite(new T.SpriteMaterial({ map: cloud, transparent: true, depthWrite: false, opacity: 0 }));
    puff.renderOrder = 2;
    root.add(puff);
    return puff;
  });
  const dot = texture(128, (c) => blob(c, 64, 64, 64, [[0, "#fff2b8"], [0.3, "#ffb03c"], [1, "#ff6a0000"]]));
  const embers = sources.map(() => {
    const ember = new T.Sprite(new T.SpriteMaterial({ map: dot, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
    ember.renderOrder = 3;
    root.add(ember);
    return ember;
  });
  const cold = new T.Color("#b9a6b4"),
    warm = new T.Color("#ff9a62");

  let clock = 0; // eigene Zeit: steht in der Pause und bei weniger Bewegung
  return {
    root,
    heat,
    time,
    // `calm`: weniger Bewegung gewünscht, `quake`: 0 ruhig bis 1 mitten im Grollen, `near`: Der Berg bebt nach dieser Runde.
    update(dt: number, calm: boolean, quake: number, near: boolean) {
      if (!calm) clock += dt;
      const t = clock;
      time.value = t % 3600;
      const beat = 0.5 + 0.5 * Math.sin(t * (near ? 2.6 : 1.1));
      heat.value = Math.min(1, (near ? 0.34 : 0.2) + (near ? 0.2 : 0.1) * beat + 0.75 * quake);
      lights.forEach((light, i) => (light.intensity = lamps[i].power * (0.7 + 0.9 * heat.value + 0.08 * Math.sin(t * 2.3 + i * 2))));
      smoke.forEach((puff, i) => {
        const age = (t * 0.075 + i / puffs) % 1,
          turn = i * 2.4;
        const drift = age * age;
        puff.position.set(
          crater.x + 0.42 * Math.sin(turn) * (1 - age * 0.4) + 1.3 * drift + 0.14 * Math.sin(t * 0.5 + i),
          crater.y + 0.3 + 2.3 * age,
          crater.z - 0.1 + 0.32 * Math.cos(turn) - 0.4 * drift,
        );
        puff.scale.setScalar(0.65 + 1.5 * age + 0.5 * quake);
        puff.material.rotation = turn + age * 1.1;
        puff.material.opacity = (0.42 + 0.3 * quake) * smooth(age / 0.2) * smooth((1 - age) / 0.6);
        puff.material.color.copy(warm).lerp(cold, smooth(age * 2));
      });
      embers.forEach((ember, i) => {
        ember.visible = !calm;
        const [x, y, z, wide, rise] = sources[i];
        const age = (t * (0.16 + 0.12 * hash(i)) + i * 0.618) % 1;
        ember.position.set(
          x + (hash(i + 5) - 0.5) * 2 * wide + 0.25 * age * Math.sin(t * 1.4 + i),
          y + 0.1 + (rise + 0.9 * quake) * age,
          z + (hash(i + 9) - 0.5) * wide,
        );
        ember.scale.setScalar((0.09 + 0.09 * quake) * Math.sin(Math.PI * age));
      });
    },
  };
}

/* Steinschlag */

// Aus dem Hang in die Lava: Start und Ziel je Brocken
const tumbles = [
  [-3.4, 4.0, -0.9, -4.6, 2.3, -2.4], [-3.0, 4.2, -2.0, -5.4, 2.3, -2.7], [-3.6, 3.9, -0.6, -4.1, 2.3, -1.9], [-1.6, 3.8, 3.3, -1.9, 0.3, 4.4],
  [0.8, 3.9, 3.3, 0.5, 0.4, 4.3], [-3.7, 3.7, 3.2, -3.9, 0.1, 4.0], [3.4, 3.9, -0.8, 5.9, 0.9, -1.3], [3.5, 3.7, -1.9, 6.9, 0.9, -1.8], [3.4, 3.9, -0.2, 5.6, 0.9, -0.9],
] as const;

export function createBoulders(material: T.Material) {
  const shape = chunk(3, 1, 0.4);
  const count = shape.attributes.position.count;
  const tone = new T.Color("#3d3433");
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
