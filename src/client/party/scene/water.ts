// Ebbe & Flut: Tropenmeer. Ein Shader liest die Tiefe aus dem Gelände: durchsichtiges Türkis über Untiefen, sattes Blau
// draußen, Schaum genau an der Uferlinie, auch wenn der Pegel steigt. Lagune und Wasserfall gehören dazu.
import * as T from "three";
import { waterLevel } from "../motion.ts";
import { noiseGlsl } from "./craft.ts";
import { lagoonLevel, type Terrain } from "./terrain.ts";

const vertex = /* glsl */ `
varying vec3 vAt;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vAt = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

const fragment = /* glsl */ `
uniform sampler2D map;
uniform vec4 area;
uniform vec2 texel;
uniform float time;
uniform float pond; // 1: Lagune, 0: Meer
varying vec3 vAt;
${noiseGlsl}
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
float bed(vec2 uv) { vec4 h = texture2D(map, uv); return mix(h.r, h.g, pond); }
// Helles Netz, wie Licht auf Sandgrund
float net(vec2 p) {
  float a = noise2(p + vec2(time * 0.22, time * 0.13)), b = noise2(p * 1.3 - vec2(time * 0.17, -time * 0.2) + 9.0);
  return smoothstep(0.88, 1.0, 1.0 - abs(a - b) * 1.7);
}
void main() {
  vec2 at = vAt.xz;
  vec2 uv = (at - area.xy) / area.zw;
  float depth = vAt.y - bed(uv);
  if (depth < 0.0) discard;
  float slope = length(vec2(bed(uv + vec2(texel.x, 0)) - bed(uv - vec2(texel.x, 0)), bed(uv + vec2(0, texel.y)) - bed(uv - vec2(0, texel.y)))) / 0.3;
  float shore = depth / max(slope, 0.13); // ungefähr Meter bis zur Uferlinie
  float slow = noise2(at * 0.32 + time * 0.03), mid = noise2(at * 1.1 - time * 0.09);
  float d = depth * (0.9 + 0.2 * slow) + 0.08 * (mid - 0.5) * smoothstep(0.3, 1.2, depth);

  vec3 color = mix(srgb(150.0, 246.0, 226.0), srgb(58.0, 214.0, 208.0), smoothstep(0.02, 0.55, d));
  color = mix(color, srgb(20.0, 164.0, 200.0), smoothstep(0.5, 1.35, d));
  color = mix(color, srgb(13.0, 106.0, 176.0), smoothstep(1.2, 2.3, d));
  color = mix(color, srgb(9.0, 78.0, 150.0), smoothstep(2.2, 3.0, d) * (0.55 + 0.45 * slow));
  float alpha = mix(0.3, 0.6, smoothstep(0.0, 0.5, d));
  alpha = mix(alpha, 0.97, smoothstep(0.45, 1.5, d));

  // Dünung: breite helle und dunkle Bahnen statt gemalter Striche
  float swell = noise2(vec2(at.x * 0.35 + at.y * 0.12, at.y * 1.05 - time * 0.24)) - 0.5;
  color *= 1.0 + 0.16 * swell * smoothstep(0.4, 1.6, depth);
  float light = net(at * 1.15) * smoothstep(0.03, 0.2, depth) * (1.0 - smoothstep(0.7, 1.7, depth));
  color += srgb(255.0, 246.0, 200.0) * light * 0.2;
  alpha = min(1.0, alpha + light * 0.12);

  // Sonne: warme Glanzpunkte auf den Wellenkämmen
  float a = noise2(at * vec2(1.3, 3.2) + vec2(time * 0.5, -time * 0.42)), b = noise2(at * vec2(1.7, 4.1) - vec2(time * 0.36, time * 0.3) + 21.0);
  float glint = smoothstep(0.62, 0.86, a * b * 1.2) * smoothstep(0.52, 0.78, noise2(at * 0.24 - time * 0.05 + 3.0));
  color += srgb(255.0, 232.0, 176.0) * glint * mix(0.42, 0.25, pond) * smoothstep(0.15, 0.6, depth);

  // Brandung: fester Saum am Ufer und eine Welle, die atmend hinausläuft
  float wobble = 0.16 * (noise2(at * 2.4 + time * 0.12) - 0.5) + 0.07 * (noise2(at * 7.0 - time * 0.2) - 0.5);
  float beat = 0.5 + 0.5 * sin(time * 0.95 + 2.6 * noise2(at * 0.35));
  float edge = shore + wobble;
  float surf = 1.0 - smoothstep(0.1 + 0.1 * beat, 0.2 + 0.12 * beat, edge);
  float run = 0.36 + 0.42 * beat;
  float trail = smoothstep(run - 0.1, run, edge) * (1.0 - smoothstep(run + 0.02, run + 0.1, edge)) * (0.75 - 0.5 * beat);
  float lace = smoothstep(0.42, 0.62, noise2(at * 5.0 + time * 0.1));
  float foam = max(surf, trail * (0.55 + 0.45 * lace));
  // Dünne Schaumschleier treiben über die überflutete Sandbank
  float veil = (1.0 - smoothstep(0.12, 0.3, depth)) * smoothstep(0.5, 0.62, noise2(at * vec2(1.3, 2.6) + vec2(time * 0.2, sin(time * 0.4) * 0.3)));
  foam = clamp(max(foam, veil * 0.5 * lace), 0.0, 1.0) * mix(1.0, 0.55, pond);
  color = mix(color, srgb(255.0, 253.0, 244.0), foam * 0.94);
  alpha = max(alpha, foam * 0.95) * smoothstep(0.0, 0.02, depth);
  // Zum oberen Bildrand hin wird es dunstig heller.
  color = mix(color, srgb(92.0, 190.0, 226.0), 0.45 * smoothstep(9.0, 40.0, -at.y));
  gl_FragColor = vec4(color, alpha);
  #include <colorspace_fragment>
}`;

const falling = /* glsl */ `
uniform float time;
varying vec2 vUv;
${noiseGlsl}
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
void main() {
  float streak = noise2(vec2(vUv.x * 9.0, vUv.y * 2.2 + time * 1.6)) * 0.65 + noise2(vec2(vUv.x * 22.0, vUv.y * 4.0 + time * 2.4)) * 0.35;
  float side = abs(vUv.x - 0.5) * 2.0;
  float white = smoothstep(0.45, 0.72, streak + 0.25 * side + 0.45 * (1.0 - smoothstep(0.0, 0.22, vUv.y)));
  vec3 color = mix(srgb(92.0, 222.0, 222.0), srgb(255.0, 255.0, 250.0), white);
  gl_FragColor = vec4(color, 0.92 * smoothstep(0.0, 0.09, vUv.y + 0.08 * (streak - 0.5)) * smoothstep(0.0, 0.07, 1.0 - vUv.y) * (1.0 - smoothstep(0.86, 1.0, side + 0.2 * (streak - 0.5))));
  #include <colorspace_fragment>
}`;

export function createWater({ map, area }: Terrain) {
  const root = new T.Group();
  const time = { value: 0 };
  const surface = (pond: number) =>
    new T.ShaderMaterial({
      uniforms: {
        map: { value: map },
        area: { value: new T.Vector4(area.x, area.z, area.w, area.d) },
        texel: { value: new T.Vector2(0.15 / area.w, 0.15 / area.d) },
        time,
        pond: { value: pond },
      },
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
    });
  const sheet = (w: number, d: number, material: T.Material, x: number, y: number, z: number, order: number) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), material);
    mesh.position.set(x, y, z);
    mesh.renderOrder = order;
    root.add(mesh);
    return mesh;
  };
  const sea = sheet(220, 160, surface(0), 0, waterLevel.ebb, -30, -3);
  const pond = surface(1);
  sheet(5.6, 3.8, pond, -7.7, lagoonLevel, -0.15, -2);
  sheet(2.8, 1.9, pond, 8.35, lagoonLevel, 1.5, -2);
  const fall = new T.ShaderMaterial({
    uniforms: { time },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: falling,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  });
  return {
    root,
    sea,
    // Band aus Wasser entlang einer Linie von oben nach unten
    cascade(points: readonly (readonly [number, number, number])[], width: number) {
      const steps = 14;
      const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
      const strip = new T.PlaneGeometry(1, 1, 4, steps);
      const at = strip.attributes.position;
      for (let i = 0; i < at.count; i++) {
        const p = curve.getPoint(0.5 - at.getY(i));
        at.setXYZ(i, p.x + at.getX(i) * width * (1 + 0.25 * (0.5 - at.getY(i))), p.y, p.z);
      }
      const mesh = new T.Mesh(strip, fall);
      mesh.renderOrder = -1;
      root.add(mesh);
    },
    update(t: number, level: number, moving: boolean) {
      if (moving) time.value = t % 3600;
      sea.position.y = level + (moving ? 0.018 * Math.sin(t * 1.1) : 0);
      return sea.position.y;
    },
  };
}
