// Eisschollen-Arena: Meer mit Wellenringen, Eisberge, Himmelskuppel und Polarlicht (Spec 3.2). Himmel und ferne Eisberge
// sind nur auf den Kamerafahrten im Bild, im Kampf bleibt vom Polarlicht der Schimmer auf dem Wasser.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const seaY = -0.42;
export const haze = "#ffd8cc"; // Abendlicht am Horizont
const maxRings = 8,
  maxIsles = 6,
  ringS = 2.2;

const vertex = /* glsl */ `
  uniform float time;
  varying vec3 world;
  varying float crest;
  void main() {
    vec3 p = position;
    float w = sin(p.x * 0.55 + time * 0.9) * 0.5 + sin(p.z * 0.8 - time * 1.1 + p.x * 0.3) * 0.35
      + sin((p.x + p.z) * 1.4 + time * 1.7) * 0.15;
    crest = w;
    p.y += w * 0.13;
    world = (modelMatrix * vec4(p, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }`;
const fragment = /* glsl */ `
  uniform float time;
  uniform float edge;
  uniform vec3 deep;
  uniform vec3 light;
  uniform vec3 sky;
  uniform vec3 aurora;
  uniform vec3 shallow;
  uniform float dusk; // 0 = Tag, 1 = Nacht
  uniform vec3 isles[${maxIsles}]; // x, z, Radius
  uniform vec4 rings[${maxRings}]; // x, z, Alter in s, Stärke
  varying vec3 world;
  varying float crest;
  void main() {
    float glint = sin(world.x * 2.3 + time * 1.3 + sin(world.z * 1.9 - time)) * sin(world.z * 2.9 - time * 1.1 + sin(world.x * 1.3));
    vec3 c = mix(deep, light, smoothstep(-0.9, 1.1, crest) * 0.75);
    c = mix(c, vec3(0.78, 0.96, 1.0), smoothstep(0.86, 1.0, glint) * 0.4);
    // Feine Lichtadern
    float vein = abs(sin(world.x * 1.1 + 1.7 * sin(world.z * 0.9 + time * 0.4)) + sin(world.z * 1.3 - time * 0.5 + 1.5 * sin(world.x * 0.7)));
    c = mix(c, shallow, (1.0 - smoothstep(0.0, 0.22, vein)) * 0.22);
    // Polarlicht spiegelt sich im hinteren Wasser
    float veil = 0.5 + 0.5 * sin(world.x * 0.35 + 1.4 * sin(world.z * 0.6 + time * 0.25) + time * 0.15);
    c = mix(c, aurora, veil * (1.0 - smoothstep(-15.0, -4.0, world.z)) * (0.16 + 0.4 * dusk));
    // Schaumsaum um die Scholle
    float r = length(world.xz);
    c = mix(c, shallow, edge > 0.05 ? 0.6 * (1.0 - smoothstep(0.0, 2.4, r - edge)) : 0.0);
    float wobble = 0.12 * sin(atan(world.z, world.x) * 17.0 + time * 1.6);
    float foam = edge > 0.05 ? 1.0 - smoothstep(0.1, 0.75, r - edge + wobble) : 0.0;
    for (int i = 0; i < ${maxIsles}; i++) {
      float near = length(world.xz - isles[i].xy) - isles[i].z + wobble * 0.6;
      c = mix(c, shallow, 0.55 * (1.0 - smoothstep(0.0, 1.3, near)));
      foam = max(foam, 1.0 - smoothstep(0.05, 0.45, near));
    }
    c = mix(c, vec3(0.93, 0.99, 1.0), foam * 0.6);
    c = mix(c, c * vec3(0.42, 0.5, 0.78), dusk * 0.6);
    for (int i = 0; i < ${maxRings}; i++) {
      vec4 k = rings[i];
      if (k.w <= 0.0) continue;
      float d = length(world.xz - k.xy);
      float fade = 1.0 - k.z / ${ringS.toFixed(1)};
      float front = k.z * 2.3;
      float a = (d - front) * 3.2;
      float b = (d - front * 0.55) * 3.6;
      float band = exp(-a * a) + 0.6 * exp(-b * b);
      c = mix(c, vec3(1.0), clamp(band * fade * k.w, 0.0, 0.85));
    }
    // Zum Horizont hin im Dunst
    float far = distance(world, cameraPosition);
    c = mix(c, sky, smoothstep(30.0, 60.0, far));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

// Himmel vom Dunst am Horizont bis ins tiefe Blau, darüber einzelne Sterne
const skyVertex = /* glsl */ `
  varying vec3 dir;
  void main() {
    dir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const skyFragment = /* glsl */ `
  uniform vec3 low;
  uniform vec3 middle;
  uniform vec3 high;
  varying vec3 dir;
  void main() {
    vec3 d = normalize(dir);
    vec3 c = mix(low, middle, smoothstep(0.0, 0.17, d.y));
    c = mix(c, high, smoothstep(0.1, 0.42, d.y));
    vec2 cell = vec2(atan(d.z, d.x) * 48.0, d.y * 60.0);
    float luck = fract(sin(dot(floor(cell), vec2(127.1, 311.7))) * 43758.5453);
    float star = step(0.93, luck) * (1.0 - smoothstep(0.03, 0.13, length(fract(cell) - 0.5)));
    c += star * smoothstep(0.12, 0.3, d.y) * 0.8;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

// Polarlicht: Vorhang aus senkrechten Strahlen, unten grün, oben violett
const veilVertex = /* glsl */ `
  uniform float time;
  varying vec2 at;
  void main() {
    at = uv;
    vec3 p = position;
    p.y += 2.0 * sin(uv.x * 11.0 + time * 0.35);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;
const veilFragment = /* glsl */ `
  uniform float time;
  uniform vec3 foot;
  uniform vec3 crown;
  varying vec2 at;
  void main() {
    float rays = 0.6 + 0.4 * sin(at.x * 95.0 + 3.0 * sin(at.x * 21.0 + time * 0.4) + time * 0.5);
    float drift = 0.55 + 0.45 * sin(at.x * 9.0 - time * 0.3);
    float tall = smoothstep(0.0, 0.14, at.y) * pow(1.0 - at.y, 1.4);
    float ends = smoothstep(0.0, 0.15, at.x) * (1.0 - smoothstep(0.85, 1.0, at.x));
    gl_FragColor = vec4(mix(foot, crown, smoothstep(0.15, 0.8, at.y)), rays * drift * tall * ends);
    #include <colorspace_fragment>
  }`;

// Gewelltes Band im Bogen um die Szene, `turn` ist die Richtung seiner Mitte (0 = nach hinten).
function ribbon(radius: number, foot: number, height: number, turn: number, arc: number) {
  const geo = new T.PlaneGeometry(1, 1, 90, 1);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i) + 0.5;
    const angle = turn + u * arc;
    const r = radius + 5 * Math.sin(u * 14);
    p.setXYZ(i, Math.sin(angle) * r, foot + 2.5 * Math.sin(u * 9 + turn) + v * height, -Math.cos(angle) * r);
  }
  return geo;
}

function berg(x: number, z: number, size: number, seed: number) {
  const geo = new T.IcosahedronGeometry(1, 2);
  const p = geo.attributes.position;
  const v = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Aus der Lage berechnet, damit doppelte Ecken zusammenbleiben.
    const n = Math.sin(v.x * 5.1 + seed) * Math.cos(v.z * 4.3 + seed * 2) + Math.sin(v.y * 6.7 + seed * 3);
    v.multiplyScalar(1 + 0.16 * n);
    p.setXYZ(i, v.x * size, Math.max(-0.5, v.y * size * 1.25), v.z * size * 0.8);
  }
  geo.rotateY(seed);
  geo.translate(x, seaY + size * 0.15, z);
  // Schneekappe oben, blaues Eis unten; je weiter weg, desto mehr Dunst
  const far = Math.min(0.75, Math.max(0, (Math.hypot(x, z) - 22) / 30));
  const cap = new T.Color("#fffdfa"),
    foot = new T.Color("#7cc4e6"),
    mist = new T.Color("#c9b6e6"),
    tint = new T.Color();
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const high = (p.getY(i) - seaY) / size;
    tint.copy(foot).lerp(cap, Math.min(1, Math.max(0, (high - 0.25) / 0.55))).lerp(mist, far);
    colors.push(tint.r, tint.g, tint.b);
  }
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  return geo;
}

export function createSea(isles: T.Vector3[]) {
  const root = new T.Group();
  const rings = Array.from({ length: maxRings }, () => new T.Vector4(0, 0, 0, 0));
  const water = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    toneMapped: false,
    uniforms: {
      time: { value: 0 },
      edge: { value: 0 },
      deep: { value: new T.Color("#0d4384") },
      light: { value: new T.Color("#259ac4") },
      shallow: { value: new T.Color("#6fe3e6") },
      dusk: { value: 0 },
      isles: { value: isles },
      sky: { value: new T.Color(haze) },
      aurora: { value: new T.Color("#4fe3b0") },
      rings: { value: rings },
    },
  });
  const plane = new T.PlaneGeometry(120, 90, 96, 72);
  plane.rotateX(-Math.PI / 2);
  const sea = new T.Mesh(plane, water);
  sea.position.y = seaY;
  root.add(sea);

  // Nah genug, dass sie trotz steiler Kamera in den oberen Bildecken stehen.
  const parts = [
    berg(-13.5, -10.5, 2.5, 1),
    berg(-17.5, -7, 1.7, 2.3),
    berg(-9.5, -13, 1.5, 3.1),
    berg(12.5, -11.5, 2.2, 4.4),
    berg(17, -9, 2.8, 5.2),
    berg(-19, 3, 1.3, 6.5),
    berg(18.5, 2.5, 1.1, 7.7),
    // Am Horizont, nur auf den Kamerafahrten zu sehen
    berg(-27, -36, 5, 8.4),
    berg(-7, -42, 3.2, 9.2),
    berg(11, -40, 4.2, 10.6),
    berg(31, -34, 5.6, 11.3),
  ];
  const bergs = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: "#23456e", toneMapped: false }),
  );
  for (const p of parts) p.dispose();
  root.add(bergs);

  const dome = new T.Mesh(
    new T.SphereGeometry(100, 32, 20),
    new T.ShaderMaterial({
      vertexShader: skyVertex,
      fragmentShader: skyFragment,
      side: T.BackSide,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        low: { value: new T.Color(haze) },
        middle: { value: new T.Color("#9a7fd0") },
        high: { value: new T.Color("#1a2260") },
      },
    }),
  );
  dome.renderOrder = -1;
  const veil = new T.ShaderMaterial({
    vertexShader: veilVertex,
    fragmentShader: veilFragment,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    toneMapped: false,
    uniforms: {
      time: { value: 0 },
      foot: { value: new T.Color("#5dffb4") },
      crown: { value: new T.Color("#a06bff") },
    },
  });
  const bands = [ribbon(82, 13, 20, -0.12, 1.5), ribbon(74, 21, 17, 0.3, 1.2)].map((geo) => new T.Mesh(geo, veil));
  // Die Wellen im Shader kennt die Hüllkugel nicht.
  for (const m of [dome, ...bands]) m.frustumCulled = false;
  root.add(dome, ...bands);

  let next = 0;
  return {
    root,
    ripple(x: number, z: number, strength: number) {
      rings[next].set(x, z, 0, strength);
      next = (next + 1) % maxRings;
    },
    update(t: number, dt: number, edge: number, moving: boolean, dusk: number) {
      water.uniforms.dusk.value = dusk;
      if (moving) water.uniforms.time.value = veil.uniforms.time.value = t;
      water.uniforms.edge.value = edge;
      for (const r of rings) {
        if (r.w <= 0) continue;
        r.z += dt;
        if (r.z >= ringS) r.w = 0;
      }
    },
  };
}
