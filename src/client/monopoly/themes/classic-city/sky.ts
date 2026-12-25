// classic-city: Kuppel um den Tisch. Die Kamera schaut meist nach unten, deshalb zählt vor allem der Teil unter dem
// Horizont: ein weicher Raum mit unscharfen Lichtern. Ganz ohne Textur, also auch ohne Grafikspeicher.
import * as T from "three";
import type { Palette } from "../../../../shared/monopoly.ts";
import type { Mood } from "./moods.ts";

const vertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragment = /* glsl */ `
  uniform vec3 top, mid, low, ground, light;
  uniform float power;
  varying vec3 vDir;

  float noise(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  // Eine Lage unscharfer Lichtscheiben, höchstens eine je Zelle
  float discs(vec2 p, float seed) {
    vec2 cell = floor(p);
    vec2 at = fract(p) - 0.5;
    float n = noise(cell + seed);
    float r = 0.1 + 0.14 * noise(cell + seed + 7.0);
    vec2 off = (vec2(noise(cell + seed + 13.0), noise(cell + seed + 29.0)) - 0.5) * 0.4;
    float d = length(at - off);
    float disc = 1.0 - smoothstep(r * 0.72, r, d);
    float rim = smoothstep(r * 0.5, r * 0.8, d) * disc;
    return step(0.52, n) * (0.55 * disc + 0.45 * rim) * (0.35 + 0.65 * n);
  }
  void main() {
    vec3 d = normalize(vDir);
    vec3 color = d.y > 0.0
      ? mix(mix(low, mid, smoothstep(0.0, 0.28, d.y)), top, smoothstep(0.2, 0.85, d.y))
      : mix(low, ground, smoothstep(0.0, 0.45, -d.y));
    float around = atan(d.x, d.z) / 6.2831853;
    float reach = (1.0 - smoothstep(0.05, 0.35, d.y)) * (1.0 - smoothstep(0.75, 1.0, -d.y));
    float lights = discs(vec2(around * 22.0, d.y * 7.0), 0.0) + 0.6 * discs(vec2(around * 38.0, d.y * 11.0), 41.0);
    color += light * lights * power * reach;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function sky({ sky: { top, mid, low, floor }, bokeh }: Mood, palette: Palette) {
  const color = (value: string) => ({ value: new T.Color(value) });
  // Boden und Lichter nehmen etwas Farbe der Edition an.
  const ground = new T.Color(floor).lerp(new T.Color(palette.table).multiplyScalar(0.6), 0.35);
  const light = new T.Color(bokeh.color).lerp(new T.Color(palette.accent), 0.35);
  const dome = new T.Mesh(
    new T.SphereGeometry(70, 48, 32),
    new T.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        top: color(top),
        mid: color(mid),
        low: color(low),
        ground: { value: ground },
        light: { value: light },
        power: { value: bokeh.power },
      },
      side: T.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  dome.renderOrder = -1;
  return dome;
}
