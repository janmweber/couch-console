// Eisschollen-Arena: Kulisse rund um das Spielfeld (Spec 3.2). Pinguine auf eigenen Schollen feuern an, dazu Iglu, Robbe,
// Bojen, Treibeis und leichter Schneefall. Alles liegt außerhalb der Startscholle und ist reine Zierde.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { radii } from "../../../shared/ice.ts";
import { texture } from "../../hunt/models.ts";
import { seaY } from "./Sea.ts";

const wave = (i: number, k: number) => Math.sin(i * k) * 0.5 + 0.5; // 0..1, feste Streuung ohne Zufall
const scarves = ["#ff5d6c", "#ffc93c", "#2fd39a", "#4a8dff", "#c07bff", "#ff8a3d"];
const isleTop = -0.06;

function dyed(geometry: T.BufferGeometry, color: string) {
  const { r, g, b } = new T.Color(color);
  const plain = geometry.index ? geometry.toNonIndexed() : geometry;
  plain.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: plain.attributes.position.count }, () => [r, g, b]).flat(), 3));
  return plain;
}
const blob = (color: string, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) =>
  dyed(new T.SphereGeometry(1, w > 0.2 ? 14 : 8, w > 0.2 ? 10 : 6).scale(w, h, d).rotateZ(tilt).translate(x, y, z), color);

// Pinguin, 1,1 m hoch, Blick nach +z
function penguin() {
  const dark = "#27345a",
    white = "#fffaf0",
    beak = "#ff9a2e";
  const parts = [blob(dark, 0, 0.45, 0, 0.31, 0.42, 0.28), blob(white, 0, 0.42, 0.08, 0.235, 0.345, 0.235), blob(dark, 0, 0.9, 0, 0.235, 0.22, 0.22)];
  for (const s of [-1, 1])
    parts.push(
      blob(white, s * 0.075, 0.89, 0.11, 0.1, 0.13, 0.125),
      blob("#14192e", s * 0.085, 0.92, 0.225, 0.026, 0.036, 0.02),
      blob(beak, s * 0.13, 0.04, 0.13, 0.11, 0.045, 0.16),
      blob(dark, s * 0.33, 0.55, 0, 0.055, 0.25, 0.13, s * 0.5),
    );
  parts.push(dyed(new T.ConeGeometry(0.055, 0.15, 8).rotateX(Math.PI / 2).translate(0, 0.85, 0.28), beak));
  return mergeGeometries(parts);
}

function seal() {
  const skin = "#8b9bb8";
  return mergeGeometries([
    blob(skin, 0, 0.26, -0.25, 0.36, 0.28, 0.75),
    blob(skin, 0, 0.5, 0.42, 0.25, 0.36, 0.24),
    blob(skin, 0, 0.82, 0.52, 0.21, 0.2, 0.22),
    blob("#c9d3e4", 0, 0.76, 0.68, 0.12, 0.085, 0.09),
    blob("#1b2238", 0, 0.8, 0.765, 0.035, 0.028, 0.025),
    blob("#1b2238", -0.09, 0.89, 0.69, 0.028, 0.034, 0.022),
    blob("#1b2238", 0.09, 0.89, 0.69, 0.028, 0.034, 0.022),
    blob(skin, -0.38, 0.1, 0.3, 0.2, 0.05, 0.13, 0.3),
    blob(skin, 0.38, 0.1, 0.3, 0.2, 0.05, 0.13, -0.3),
    blob(skin, -0.16, 0.12, -1.05, 0.13, 0.05, 0.24),
    blob(skin, 0.16, 0.12, -1.05, 0.13, 0.05, 0.24),
  ]);
}

// Flache Scholle mit unregelmäßigem Rand
function isle(r: number, seed: number) {
  const geo = new T.CylinderGeometry(r, r * 0.92, 0.6, 13, 1).toNonIndexed();
  const p = geo.attributes.position;
  const top = new T.Color("#f7fcff"),
    low = new T.Color("#58b8da");
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const angle = Math.atan2(p.getZ(i), p.getX(i));
    const chip = 1 + 0.07 * Math.sin(angle * 3 + seed) + 0.05 * Math.sin(angle * 5 + seed * 2);
    p.setX(i, p.getX(i) * chip);
    p.setZ(i, p.getZ(i) * chip);
    const c = p.getY(i) > 0 ? top : low;
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo.translate(0, isleTop - 0.3, 0);
}

function igloo() {
  const bricks = texture(512, (c) => {
    c.fillStyle = "#f6fbff";
    c.fillRect(0, 0, 512, 512);
    c.strokeStyle = "#9fcfe6";
    c.lineWidth = 7;
    for (let row = 0; row < 11; row++) {
      const y = 256 - row * 32;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(512, y);
      for (let n = 0; n < 12; n++) {
        const x = n * 42.67 + (row % 2) * 21;
        c.moveTo(x, y);
        c.lineTo(x, y - 32);
      }
      c.stroke();
    }
  });
  const snow = new T.MeshLambertMaterial({ map: bricks }),
    plain = new T.MeshLambertMaterial({ color: "#eef7fc" });
  const g = new T.Group();
  const add = (geometry: T.BufferGeometry, material: T.Material, x: number, y: number, z: number) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    g.add(mesh);
    return mesh;
  };
  add(new T.SphereGeometry(0.95, 28, 14, 0, 2 * Math.PI, 0, Math.PI / 2), snow, 0, 0, 0);
  add(new T.CylinderGeometry(0.45, 0.45, 0.75, 20, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), plain, 0, 0, 0.95).material.side = T.DoubleSide;
  add(new T.TorusGeometry(0.42, 0.075, 8, 20, Math.PI), plain, 0, 0, 1.32);
  add(new T.CircleGeometry(0.4, 20, 0, Math.PI), new T.MeshBasicMaterial({ color: "#ffb84d", toneMapped: false }), 0, 0, 1.0);
  add(new T.CylinderGeometry(0.02, 0.02, 0.7, 6), new T.MeshLambertMaterial({ color: "#7d4e22" }), 0, 1.25, 0);
  const flag = add(new T.PlaneGeometry(0.42, 0.24).translate(0.21, 0, 0), new T.MeshLambertMaterial({ color: "#ff5d6c", side: T.DoubleSide }), 0, 1.45, 0);
  return { g, flag };
}

function buoy() {
  const parts = ["#ff4d4f", "#fff8ee", "#ff4d4f"].map((tone, i) => dyed(new T.CylinderGeometry(0.34 - i * 0.075, 0.42 - i * 0.075, 0.32, 18).translate(0, 0.1 + i * 0.32, 0), tone));
  parts.push(dyed(new T.TorusGeometry(0.46, 0.13, 10, 24).rotateX(Math.PI / 2).translate(0, 0, 0), "#27345a"));
  return mergeGeometries(parts);
}

export function createShore(start: number) {
  const root = new T.Group();
  const matrix = new T.Matrix4(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    euler = new T.Euler(),
    turn = new T.Quaternion(),
    tint = new T.Color();
  const dyes = new T.MeshLambertMaterial({ vertexColors: true }),
    frost = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, toneMapped: false });
  // Bei kleiner Startscholle steht die Kamera näher, die Kulisse rückt deshalb mit heran.
  const near = radii[0] - start;
  const isles = (
    [
      { x: -11.4, z: -5.6, r: 2.1, crew: 6 },
      { x: -4.9, z: -10.7, r: 2.2, crew: 2 },
      { x: 3.4, z: -10.9, r: 1.9, crew: 5 },
      { x: 11.4, z: 5.4, r: 1.8, crew: 1 },
      { x: -12.2, z: 2.6, r: 1.7, crew: 4 },
      { x: 12.3, z: -3.4, r: 1.8, crew: 4 },
    ] as const
  ).map(({ x, z, r, crew }, i) => {
    const pull = 1 - near / Math.hypot(x, z);
    const group = new T.Group();
    const ground = new T.Mesh(isle(r, i * 1.7), frost);
    ground.receiveShadow = true;
    group.add(ground);
    group.position.set(x * pull, 0, z * pull);
    root.add(group);
    return { group, r, crew, x: x * pull, z: z * pull };
  });

  const house = igloo();
  house.g.position.set(-0.55, isleTop, -0.35);
  house.g.rotation.y = 0.35;
  isles[1].group.add(house.g);
  const lazy = new T.Mesh(seal(), dyes);
  lazy.position.set(0.25, isleTop, 0);
  lazy.rotation.y = -1.1;
  isles[3].group.add(lazy);

  // Publikum: je Scholle ein Bogen am Rand zum Spielfeld hin
  const crowd = isles.flatMap(({ r, crew, x, z }, n) => {
    const toward = Math.atan2(-z, -x);
    return Array.from({ length: crew }, (_, i) => {
      const spread = n === 1 ? 0.55 + i * 0.5 : n === 3 ? -1.2 : (i - (crew - 1) / 2) * 0.62;
      const inset = r * (i % 2 ? 0.45 : 0.72);
      const angle = toward + spread;
      const id = n * 7 + i;
      return { isle: n, x: Math.cos(angle) * inset, z: Math.sin(angle) * inset, yaw: Math.PI / 2 - toward + 0.5 * (wave(id, 3.1) - 0.5), big: 0.86 + 0.3 * wave(id, 5.3), beat: 5 + 3 * wave(id, 1.7), shift: id * 2.1 };
    });
  });
  const birds = new T.InstancedMesh(penguin(), dyes, crowd.length);
  const wraps = new T.InstancedMesh(new T.TorusGeometry(0.2, 0.065, 6, 14).rotateX(Math.PI / 2).translate(0, 0.72, 0), new T.MeshLambertMaterial(), crowd.length);
  crowd.forEach((_, i) => wraps.setColorAt(i, tint.set(scarves[i % scarves.length])));

  // Treibeis
  const lumps = Array.from({ length: 34 }, (_, i) => {
    const angle = i * 2.39996,
      r = start + 2 + 8 * wave(i, 8.7);
    return { x: Math.cos(angle) * r, z: Math.sin(angle) * r * 0.9, w: 0.16 + 0.34 * wave(i, 4.1), i };
  }).filter((l) => isles.every((s) => Math.hypot(l.x - s.x, l.z - s.z) > s.r + 0.5));
  const lumpMesh = new T.InstancedMesh(new T.DodecahedronGeometry(1), new T.MeshLambertMaterial({ flatShading: true, toneMapped: false }), lumps.length);
  lumps.forEach((_, i) => lumpMesh.setColorAt(i, tint.set(i % 3 ? "#d8f0fa" : "#b7e1f2")));

  const floats = new T.InstancedMesh(buoy(), dyes, 2);
  const moored = [
    { x: -(start + 3.1), z: 6.2 },
    { x: start + 2.6, z: 1.2 },
  ];
  const pools = [birds, wraps, lumpMesh, floats];
  for (const mesh of pools) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
  }

  // Schneefall, ganz im Shader
  const flakes = new T.BufferGeometry();
  flakes.setAttribute("position", new T.Float32BufferAttribute(Array.from({ length: 260 }, () => [(Math.random() - 0.5) * 30, Math.random() * 10, (Math.random() - 0.6) * 24]).flat(), 3));
  const snow = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { time: { value: 0 }, dot: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float dot;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * (0.7 + fract(p.x * 7.3) * 0.6), 10.0) - 0.4;
        p.x += 0.5 * sin(time * 0.8 + p.z * 3.0);
        vec4 v = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * v;
        gl_PointSize = dot * (0.045 + 0.06 * fract(p.z * 5.1)) / -v.z;
      }`,
    fragmentShader: /* glsl */ `
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(1.0, 1.0, 1.0, 0.85 * (1.0 - smoothstep(0.2, 0.5, d)));
      }`,
  });
  const fall = new T.Points(flakes, snow);
  fall.frustumCulled = false;
  fall.renderOrder = 8;
  root.add(fall);

  let hype = 0; // 0..1, klingt ab
  return {
    root,
    isles: isles.map(({ x, z, r }) => new T.Vector3(x, z, r)),
    cheer(k: number) {
      hype = Math.max(hype, Math.min(1, k));
    },
    // tall: Höhe der Canvas in Bildpunkten, für gleich große Flocken in jeder Auflösung
    update(t: number, dt: number, moving: boolean, party: boolean, tall: number) {
      hype = party ? 1 : Math.max(0, hype - dt * 0.7);
      const s = moving ? t : 0;
      snow.uniforms.time.value = s;
      snow.uniforms.dot.value = tall * 1.75;
      isles.forEach(({ group }, i) => {
        group.position.y = 0.05 * Math.sin(s * 0.9 + i * 1.8);
        group.rotation.z = 0.012 * Math.sin(s * 0.7 + i);
      });
      crowd.forEach((c, i) => {
        const home = isles[c.isle];
        const hop = moving ? (0.03 + 0.42 * hype) * Math.abs(Math.sin(t * c.beat + c.shift)) : 0;
        const sway = moving ? (0.05 + 0.12 * hype) * Math.sin(t * c.beat * 0.5 + c.shift) : 0;
        matrix.compose(at.set(home.x + c.x, home.group.position.y + isleTop + hop, home.z + c.z), turn.setFromEuler(euler.set(0, c.yaw, sway)), size.setScalar(c.big));
        birds.setMatrixAt(i, matrix);
        wraps.setMatrixAt(i, matrix);
      });
      lumps.forEach(({ x, z, w, i }, n) => {
        const drift = 0.35 * Math.sin(s * 0.12 + i);
        matrix.compose(at.set(x + drift, seaY + 0.05 * Math.sin(s * 1.3 + i), z), turn.setFromEuler(euler.set(0.1 * Math.sin(s + i), i, 0.1 * Math.cos(s * 0.8 + i))), size.set(w, w * 0.55, w * 0.85));
        lumpMesh.setMatrixAt(n, matrix);
      });
      moored.forEach(({ x, z }, i) => {
        matrix.compose(at.set(x, seaY + 0.1 + 0.07 * Math.sin(s * 1.5 + i * 2), z), turn.setFromEuler(euler.set(0.12 * Math.sin(s * 1.1 + i), 0, 0.14 * Math.sin(s * 1.4 + i * 3))), size.setScalar(1));
        floats.setMatrixAt(i, matrix);
      });
      for (const mesh of pools) mesh.instanceMatrix.needsUpdate = true;
      house.flag.rotation.y = moving ? 0.35 * Math.sin(t * 2.2) : 0;
      lazy.rotation.z = 0.04 * Math.sin(s * 1.2);
    },
    dispose() {
      for (const mesh of pools) mesh.dispose(); // Instanzpuffer kennt disposeTree nicht
    },
  };
}
