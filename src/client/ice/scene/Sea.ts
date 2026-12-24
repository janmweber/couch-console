// Eisschollen-Arena: Meer mit Wellenringen und ferne Eisberge (Spec 3.2). Himmel und Polarlicht folgen mit M3.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const seaY = -0.42;
export const haze = "#a9d8ea";
const maxRings = 8,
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
  uniform vec4 rings[${maxRings}]; // x, z, Alter in s, Stärke
  varying vec3 world;
  varying float crest;
  void main() {
    float glint = sin(world.x * 2.3 + time * 1.3 + sin(world.z * 1.9 - time)) * sin(world.z * 2.9 - time * 1.1 + sin(world.x * 1.3));
    vec3 c = mix(deep, light, smoothstep(-0.9, 1.1, crest) * 0.75);
    c = mix(c, sky, smoothstep(0.72, 0.98, glint) * 0.45);
    // Schaumsaum um die Scholle
    float r = length(world.xz);
    float wobble = 0.12 * sin(atan(world.z, world.x) * 17.0 + time * 1.6);
    float foam = edge > 0.05 ? 1.0 - smoothstep(0.1, 0.75, r - edge + wobble) : 0.0;
    c = mix(c, vec3(0.93, 0.99, 1.0), foam * 0.6);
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
    c = mix(c, sky, smoothstep(30.0, 62.0, far) * 0.8);
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

function berg(x: number, z: number, size: number, seed: number) {
  const geo = new T.IcosahedronGeometry(1, 1);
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
  return geo;
}

export function createSea() {
  const root = new T.Group();
  const rings = Array.from({ length: maxRings }, () => new T.Vector4(0, 0, 0, 0));
  const water = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    toneMapped: false,
    uniforms: {
      time: { value: 0 },
      edge: { value: 0 },
      deep: { value: new T.Color("#0c4a78") },
      light: { value: new T.Color("#2f8fb8") },
      sky: { value: new T.Color(haze) },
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
  ];
  const bergs = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshLambertMaterial({ color: "#e6f6fd", flatShading: true, toneMapped: false }),
  );
  for (const p of parts) p.dispose();
  root.add(bergs);

  let next = 0;
  return {
    root,
    ripple(x: number, z: number, strength: number) {
      rings[next].set(x, z, 0, strength);
      next = (next + 1) % maxRings;
    },
    update(t: number, dt: number, edge: number, moving: boolean) {
      if (moving) water.uniforms.time.value = t;
      water.uniforms.edge.value = edge;
      for (const r of rings) {
        if (r.w <= 0) continue;
        r.z += dt;
        if (r.z >= ringS) r.w = 0;
      }
    },
  };
}
