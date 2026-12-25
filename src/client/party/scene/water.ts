// Ebbe & Flut: Meer für alle Bretter. Ein Shader liest die Tiefe aus dem Gelände: durchsichtig über Untiefen, sattes Blau
// draußen, Schaum genau an der Uferlinie, auch wenn der Pegel steigt. Teiche und Wasserfall gehören dazu.
import * as T from "three";
import { noiseGlsl } from "./craft.ts";
import type { Depths } from "./relief.ts";

// Farben von der Uferlinie hinaus aufs Meer, Glanz der Sonne und Dunst zum oberen Bildrand hin
export type SeaLook = Record<"edge" | "shoal" | "mid" | "blue" | "deep" | "glint" | "haze", string>;
export const tropics: SeaLook = {
  edge: "#96f6e2",
  shoal: "#3ad6d0",
  mid: "#14a4c8",
  blue: "#0d6ab0",
  deep: "#094e96",
  glint: "#ffe8b0",
  haze: "#5cbee2",
};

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
uniform float pond; // 1: Teich, 0: Meer
uniform float waves; // 0: glatte Dünung, 1: feine, ständig wandernde Wellen
uniform vec2 away; // Richtung zum Horizont
uniform float calm; // 1: weicher Glanz und Schaum nur am Ufer, 0: glitzernde Brandung
uniform vec3 edge, shoal, mid, blue, deep, glint, haze;
varying vec3 vAt;
${noiseGlsl}
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
float bed(vec2 uv) { vec4 h = texture2D(map, uv); return mix(h.r, h.g, pond); }
// Helles Netz, wie Licht auf Sandgrund
float net(vec2 p) {
  float a = noise2(p + vec2(time * 0.22, time * 0.13)), b = noise2(p * 1.3 - vec2(time * 0.17, -time * 0.2) + 9.0);
  return smoothstep(0.88, 1.0, 1.0 - abs(a - b) * 1.7);
}
// Kleine Wellen aus drei gegeneinander laufenden Lagen, 0..1
float chop(vec2 p) {
  float a = noise2(vec2(p.x * 1.1 + p.y * 0.5, p.y * 2.3 - p.x * 0.7) + vec2(time * 0.32, -time * 0.4));
  float b = noise2(vec2(p.x * 2.6 - p.y * 1.4, p.y * 3.9 + p.x * 1.2) - vec2(time * 0.46, time * 0.3));
  float c = noise2(p * vec2(6.2, 7.4) + vec2(-time * 0.6, time * 0.5));
  return 0.5 * a + 0.33 * b + 0.17 * c;
}
void main() {
  vec2 at = vAt.xz;
  vec2 uv = (at - area.xy) / area.zw;
  float depth = vAt.y - bed(uv);
  if (depth < 0.0) discard;
  float slope = length(vec2(bed(uv + vec2(texel.x, 0)) - bed(uv - vec2(texel.x, 0)), bed(uv + vec2(0, texel.y)) - bed(uv - vec2(0, texel.y)))) / 0.3;
  float shore = depth / max(slope, 0.13); // ungefähr Meter bis zur Uferlinie
  float slow = noise2(at * 0.32 + time * 0.03), ruffle = noise2(at * 1.1 - time * 0.09);
  float d = depth * (0.9 + 0.2 * slow) + 0.08 * (ruffle - 0.5) * smoothstep(0.3, 1.2, depth);

  vec3 color = mix(edge, shoal, smoothstep(0.02, 0.55, d));
  color = mix(color, mid, smoothstep(0.5, 1.35, d));
  color = mix(color, blue, smoothstep(1.2, 2.3, d));
  color = mix(color, deep, smoothstep(2.2, 3.0, d) * (0.55 + 0.45 * slow));
  float alpha = mix(0.3, 0.6, smoothstep(0.0, 0.5, d));
  alpha = mix(alpha, mix(0.97, 1.0, calm), smoothstep(0.45, mix(1.5, 1.0, calm), d)); // calm: früh ganz deckend, sonst zeichnet sich der Rand des Meeresbodens ab

  // Dünung: breite helle und dunkle Bahnen statt gemalter Striche
  float swell = noise2(vec2(at.x * 0.35 + at.y * 0.12, at.y * 1.05 - time * 0.24)) - 0.5;
  color *= 1.0 + 0.16 * swell * smoothstep(0.4, 1.6, depth);
  if (waves > 0.0) {
    // Zur Sonne geneigte Flanken sind heller, auf den Kämmen spiegelt sich der Himmel, in breiten Bahnen glitzert die Sonne.
    float crown = chop(at), far = smoothstep(0.15, 0.8, depth) * waves;
    vec2 lean = vec2(chop(at + vec2(0.08, 0.0)) - crown, chop(at + vec2(0.0, 0.08)) - crown) / 0.08;
    float flank = dot(lean, vec2(0.54, -0.84));
    color *= 1.0 + far * clamp(0.42 * flank, -0.26, 0.42);
    color = mix(color, haze, far * 0.3 * smoothstep(0.5, 0.78, crown));
    float lane = smoothstep(0.46, 0.72, noise2(vec2(dot(at, vec2(0.83, -0.56)) * 0.16, dot(at, vec2(0.56, 0.83)) * 0.07) + 4.0 + time * 0.012));
    color += glint * far * (0.05 + 0.95 * lane) * 0.5 * smoothstep(0.8, 1.45, flank) * smoothstep(0.5, 0.7, crown);
  }
  float light = net(at * 1.15) * smoothstep(0.03, 0.2, depth) * (1.0 - smoothstep(0.7, 1.7, depth)) * (1.0 - 0.75 * calm);
  color += srgb(255.0, 246.0, 200.0) * light * 0.2;
  alpha = min(1.0, alpha + light * 0.12);

  // Sonne: warme Glanzpunkte auf den Wellenkämmen
  float a = noise2(at * vec2(1.3, 3.2) + vec2(time * 0.5, -time * 0.42)), b = noise2(at * vec2(1.7, 4.1) - vec2(time * 0.36, time * 0.3) + 21.0);
  float spark = smoothstep(0.62, 0.86, a * b * 1.2) * smoothstep(0.52, 0.78, noise2(at * 0.24 - time * 0.05 + 3.0));
  // Ruhiges Abendmeer: feine, weiche Kräuselung in breiten Lichtbahnen, nirgends harte Flecken
  float crest = 0.6 * noise2(at * vec2(0.8, 3.4) + vec2(time * 0.1, -time * 0.16)) + 0.4 * noise2(at * vec2(1.7, 6.8) - vec2(time * 0.14, time * 0.12));
  float sheen = smoothstep(0.4, 0.95, crest) * (0.25 + 0.75 * smoothstep(0.3, 0.8, noise2(at * vec2(0.12, 0.2) + time * 0.02)));
  spark = mix(spark, 0.3 * sheen, calm);
  color += glint * spark * mix(0.42, 0.25, pond) * smoothstep(0.15, 0.6, depth);

  // Brandung: fester Saum am Ufer und eine Welle, die atmend hinausläuft
  float wobble = 0.16 * (noise2(at * 2.4 + time * 0.12) - 0.5) + 0.07 * (noise2(at * 7.0 - time * 0.2) - 0.5);
  float beat = 0.5 + 0.5 * sin(time * 0.95 + 2.6 * noise2(at * 0.35));
  float line = shore + wobble;
  float surf = 1.0 - smoothstep(0.1 + 0.1 * beat, 0.2 + 0.12 * beat, line);
  float run = 0.36 + 0.42 * beat;
  float trail = smoothstep(run - 0.1, run, line) * (1.0 - smoothstep(run + 0.02, run + 0.1, line)) * (0.75 - 0.5 * beat);
  float lace = smoothstep(0.42, 0.62, noise2(at * 5.0 + time * 0.1));
  float foam = max(surf, trail * (0.55 + 0.45 * lace));
  // Dünne Schaumschleier treiben über die überflutete Sandbank
  float veil = (1.0 - smoothstep(0.12, 0.3, depth)) * smoothstep(0.5, 0.62, noise2(at * vec2(1.3, 2.6) + vec2(time * 0.2, sin(time * 0.4) * 0.3)));
  foam = mix(foam, max(surf * 0.8, trail * 0.4 * lace), calm);
  foam = clamp(max(foam, veil * 0.5 * lace * (1.0 - calm)), 0.0, 1.0) * mix(1.0, 0.55, pond);
  color = mix(color, mix(srgb(255.0, 253.0, 244.0), srgb(255.0, 226.0, 204.0), calm), foam * 0.94);
  alpha = max(alpha, foam * 0.95) * smoothstep(0.0, 0.02, depth);
  // Zum oberen Bildrand hin wird es dunstig heller.
  color = mix(color, haze, 0.45 * smoothstep(9.0, 40.0, dot(at, away)));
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

// waves: Stärke der feinen Wellen, away: Blickrichtung am Boden, shadow: Farbe der Schatten, die Bauten aufs Wasser werfen
export type Swell = { waves: number; away: readonly [x: number, z: number]; shadow: string };

export function createWater({ map, area }: Depths, look: SeaLook, level: number, calm = 0, swell?: Swell) {
  const root = new T.Group();
  const time = { value: 0 };
  const tones = Object.fromEntries(Object.entries(look).map(([name, tone]) => [name, { value: new T.Color(tone) }]));
  const surface = (pond: number) =>
    new T.ShaderMaterial({
      uniforms: {
        map: { value: map },
        area: { value: new T.Vector4(area.x, area.z, area.w, area.d) },
        texel: { value: new T.Vector2(0.15 / area.w, 0.15 / area.d) },
        time,
        pond: { value: pond },
        calm: { value: calm },
        waves: { value: swell?.waves ?? 0 },
        away: { value: new T.Vector2(...(swell?.away ?? [0, -1])) },
        ...tones,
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
  const sea = sheet(220, 160, surface(0), 0, level, -30, -3);
  // Der Wassershader kennt keine Lichter, deshalb liegen die Schatten als eigene Haut knapp darüber.
  const veil = swell && sheet(area.w, area.d, new T.ShadowMaterial({ color: swell.shadow, opacity: 0.5, depthWrite: false }), area.x + area.w / 2, level, area.z + area.d / 2, -2);
  if (veil) veil.receiveShadow = true;
  let still: T.Material | undefined;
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
    pond(x: number, y: number, z: number, w: number, d: number) {
      sheet(w, d, (still ??= surface(1)), x, y, z, -2);
    },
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
    update(t: number, height: number, moving: boolean) {
      if (moving) time.value = t % 3600;
      sea.position.y = height + (moving ? 0.018 * Math.sin(t * 1.1) : 0);
      if (veil) veil.position.y = sea.position.y + 0.012;
      return sea.position.y;
    },
  };
}
