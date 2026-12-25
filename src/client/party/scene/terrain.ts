// Ebbe & Flut: Gelände der Sonnen-Insel als ein Höhenfeld (Spec 4.1). `heightAt` ist die einzige Stelle, die sagt, wie
// hoch der Boden liegt: Deko, Pfeile und Perlpodest stehen darauf, und das Wasser liest daraus seine Tiefe.
import * as T from "three";
import { board, fieldOf, isBridge, isSand } from "../../../shared/party.ts";
import { clamp, groundOf, smooth } from "../motion.ts";
import { mix, noise, noiseGlsl, profile } from "./craft.ts";

export const centers = [-7.6, 7.6] as const;
export const lagoonLevel = 0.08;
export const beacon = { x: 13.1, z: -5.7 }; // Felsen des Leuchtturms

type Spot = { x: number; z: number; r: number };
// Grasflecken am Strand, dort wachsen Palmen und Büsche
export const groves: readonly Spot[] = [
  { x: -12.9, z: -4.75, r: 1.35 },
  { x: -14.7, z: 0.6, r: 1.0 },
  { x: -7.4, z: -6.0, r: 0.75 },
  { x: -13.6, z: 4.2, r: 0.75 },
  { x: 14.7, z: 0.9, r: 1.0 },
  { x: 13.3, z: 4.4, r: 0.85 },
];

const shore = [[0.3, 0.03], [-0.25, -0.17], [-0.65, -0.4], [-1.2, -0.88], [-2.9, -1.45], [-6, -3.1]] as const;
const bank = [[0.15, -0.25], [-0.25, -0.42], [-0.75, -0.9], [-2.4, -1.45], [-5.5, -3.1]] as const;
const reef = [[0.7, 0.1], [-0.1, -0.42], [-0.9, -0.95], [-3, -1.6], [-6, -3.1]] as const;

const bump = (a: number, at: number, width: number) => Math.exp(-((Math.atan2(Math.sin(a - at), Math.cos(a - at)) / width) ** 2));

// Meter bis zur Kante des Strandplateaus, innen positiv. Zur Brücke hin glatt und steil, sonst wellig mit Buchten.
function isleEdge(x: number, z: number, i: number) {
  const dx = x - centers[i],
    out = i ? dx : -dx; // nach außen positiv
  const a = Math.atan2(z / 5.45, out / 6.45);
  const inner = smooth((-Math.cos(a) - 0.62) / 0.3);
  const wobble = 0.045 + 0.03 * Math.sin(3 * a + 1.3 + i * 2) + 0.022 * Math.sin(5 * a + i * 1.9) + 0.012 * Math.sin(9 * a + i);
  const lobes = i
    ? 0.13 * bump(a, 0.12, 0.32) + 0.1 * bump(a, 0.72, 0.2)
    : 0.2 * bump(a, -0.78, 0.3) + 0.12 * bump(a, 0.08, 0.3) + 0.12 * bump(a, 0.75, 0.2) + 0.08 * bump(a, -1.62, 0.2);
  const r = Math.hypot(out / 6.45, z / 5.45);
  const d = Math.hypot(out, z);
  const edge = d < 0.01 ? 5 : (1 + (wobble + lobes) * (1 - inner) - 0.035 * inner - r) * (d / r);
  if (edge > 0.25) return edge;
  const shift = edge + 0.5 * (noise(x * 0.75 + 5, z * 0.75) - 0.5) * smooth((0.25 - edge) / 0.5);
  return shift < 0 ? shift * (1 + 1.6 * inner) : shift;
}

// Größtes von beiden, mit ausgerundeter Kehle
const blend = (a: number, b: number, k: number) => Math.max(a, b) + Math.max(0, k - Math.abs(a - b)) ** 2 / (4 * k);

type Line = readonly [ax: number, az: number, bx: number, bz: number];
function toLine(x: number, z: number, [ax, az, bx, bz]: Line) {
  const ux = bx - ax,
    uz = bz - az;
  const k = clamp(((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz));
  return Math.hypot(x - ax - ux * k, z - az - uz * k);
}
const lines = [...board.values()].flatMap((f) =>
  f.next.map((to) => {
    const b = fieldOf(to);
    return { a: f.id, b: to, line: [f.x, f.z, b.x, b.z] as Line };
  }),
);
const ways = lines.filter(({ a, b }) => a[0] === b[0] && !isSand(a)).map(({ line }) => line); // die beiden Ringe
const spit = lines.filter(({ a, b }) => isSand(a) || isSand(b)).map(({ line }) => line);

const near = (x: number, z: number, all: readonly Line[]) => {
  let best = 99;
  for (const line of all) best = Math.min(best, toLine(x, z, line));
  return best;
};
// Welliges Oval, innen positiv
function oval(x: number, z: number, cx: number, cz: number, rx: number, rz: number, seed: number, wave: number) {
  const dx = x - cx,
    dz = z - cz,
    a = Math.atan2(dz / rz, dx / rx);
  const r = Math.hypot(dx / rx, dz / rz),
    d = Math.hypot(dx, dz);
  return d < 0.01 ? Math.min(rx, rz) : (1 + wave * (Math.sin(2 * a + seed) + 0.7 * Math.sin(3 * a + seed * 2.3) + 0.4 * Math.sin(5 * a)) - r) * (d / r);
}
export const lagoonEdge = (x: number, z: number) => Math.max(oval(x, z, -7.7, -0.15, 2.3, 1.45, 0.6, 0.07), oval(x, z, 8.35, 1.5, 1.05, 0.62, 2, 0.05));

// Alles über einen Punkt: Höhe, Wasserbett der Lagune, Rasen und Pfad (jeweils Meter bis zur Kante, innen positiv)
export function survey(x: number, z: number) {
  const isle = Math.max(isleEdge(x, z, 0), isleEdge(x, z, 1));
  const n = noise(x * 0.55 + 40, z * 0.55 + 40);
  const fromSpit = near(x, z, spit);
  let height = Math.max(
    -3.1 + 0.35 * n,
    blend(profile(shore, isle), profile(bank, 1.08 + 0.3 * noise(x * 0.8, z * 0.8 + 7) - fromSpit), 0.34),
    profile(reef, 1.75 + 0.3 * n - Math.hypot(x - beacon.x, z - beacon.z)),
  );
  const path = Math.max(1.04 - near(x, z, ways), 0.58 - fromSpit); // breiter als die Platten, so liegen sie auf einer Straße
  // Rasen: beide Inselherzen und die Haine am Strand
  let grass = Math.max(...centers.map((cx, i) => oval(x, z, cx, 0, 4.1, 3.05, 1.7 + i, 0.022)));
  for (const g of groves) grass = Math.max(grass, g.r - Math.hypot(x - g.x, z - g.z) + 0.35 * (noise(x * 1.6, z * 1.6) - 0.5));
  const lagoon = lagoonEdge(x, z);
  grass = Math.min(grass, -0.16 - lagoon, -0.03 - path, (height + 0.24) * 4);
  height += 0.03 * (n - 0.5) * smooth(isle);
  height += (0.15 + 0.1 * noise(x * 0.7 + 3, z * 0.7)) * smooth((grass + 0.05) / 0.32);
  height -= 0.035 * smooth(path / 0.2) * smooth(isle / 0.3);
  // Unter jeder Platte liegt eine flache Mulde, sonst sticht der Boden durch die vertiefte Mitte.
  for (const f of board.values()) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < 1.2 && !isBridge(f.id)) height = Math.min(height, groundOf(f.id) - 0.11 + 0.5 * smooth((d - 0.82) / 0.5));
  }
  // Die Lagune ist ins Land gegraben. Das Meer kennt sie nicht, sonst stünde sein Spiegel darin.
  const bed = lagoon > -0.3 ? mix(Math.max(height, lagoon > -0.16 ? 0.1 : height), -0.42, smooth((lagoon + 0.12) / 0.62)) : height;
  return { height, bed, grass, path };
}
export const heightAt = (x: number, z: number) => survey(x, z).bed;

const area = { x: -21, z: -14.5, w: 42, d: 26.6 };
const cells = { x: 280, z: 178 };

// `stones` ragen aus dem Wasser: Sie bekommen Schaum, obwohl sie nicht zum Gelände gehören. `shades` sind weiche
// Kontaktschatten unter allem, was steht.
export function createTerrain(stones: readonly Spot[], shades: readonly Spot[]) {
  const count = (cells.x + 1) * (cells.z + 1);
  const position = new Float32Array(count * 3),
    zone = new Float32Array(count * 3),
    depth = new Uint16Array(count * 4);
  const half = T.DataUtils.toHalfFloat;
  let i = 0;
  for (let row = 0; row <= cells.z; row++)
    for (let col = 0; col <= cells.x; col++, i++) {
      const x = area.x + (col / cells.x) * area.w,
        z = area.z + (row / cells.z) * area.d;
      const { height, bed, grass, path } = survey(x, z);
      position.set([x, bed, z], i * 3);
      let shade = 0;
      for (const s of shades) {
        const d = Math.hypot(x - s.x, z - s.z) / s.r;
        if (d < 1) shade = Math.max(shade, (1 - d * d) ** 2);
      }
      zone.set([grass, path, shade], i * 3);
      let sea = height;
      for (const s of stones) sea = Math.max(sea, 0.3 - Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r) * 5);
      depth.set([half(sea), half(bed), 0, half(1)], i * 4);
    }
  const index: number[] = [];
  const line = cells.x + 1;
  for (let row = 0; row < cells.z; row++)
    for (let col = 0; col < cells.x; col++) {
      const a = row * line + col;
      index.push(a, a + line, a + 1, a + 1, a + line, a + line + 1);
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(position, 3));
  geometry.setAttribute("zone", new T.BufferAttribute(zone, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const tide = { value: 0 }; // Wasserstand, darüber liegt ein nasser Saum
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.tide = tide;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 zone;\nvarying vec3 vZone;\nvarying vec3 vGround;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvZone = zone;\nvGround = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float tide;\nvarying vec3 vZone;\nvarying vec3 vGround;\n" + noiseGlsl)
      .replace("#include <color_fragment>", ground);
  };
  const mesh = new T.Mesh(geometry, material);
  mesh.receiveShadow = true;

  const map = new T.DataTexture(depth, cells.x + 1, cells.z + 1, T.RGBAFormat, T.HalfFloatType);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return { mesh, map, area, tide };
}
export type Terrain = ReturnType<typeof createTerrain>;

// Farben sind linear gerechnet, das erledigt `srgb`.
const ground = /* glsl */ `
#include <color_fragment>
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
{
  vec2 at = vGround.xz;
  float h = vGround.y;
  float broad = noise2(at * 0.9), fine = noise2(at * 7.0), grain = noise2(at * 34.0);
  // Sand: hell und trocken oben, dunkler am Ufer, unter Wasser wieder hell
  vec3 sand = mix(srgb(228.0, 182.0, 108.0), srgb(240.0, 201.0, 132.0), broad * 0.7 + fine * 0.3);
  sand *= 0.95 + 0.09 * grain;
  float ripple = sin(at.y * 11.0 + 3.0 * noise2(at * 1.3) + at.x * 2.0);
  sand *= 1.0 + 0.025 * ripple * (1.0 - smoothstep(-0.1, 0.0, h));
  vec3 wet = srgb(190.0, 138.0, 78.0) * (0.94 + 0.1 * fine);
  sand = mix(sand, wet, 0.62 * (1.0 - smoothstep(-0.24, -0.02, h + 0.07 * (broad - 0.5))));
  float rim = h - tide - 0.05 * (broad - 0.5);
  sand = mix(sand, srgb(158.0, 108.0, 62.0), 0.6 * (1.0 - smoothstep(0.03, 0.13, rim)));
  sand = mix(sand, srgb(246.0, 226.0, 176.0), 0.75 * (1.0 - smoothstep(-0.3, -0.02, rim)));
  // Pfad: festgetretener heller Kies mit Steinchen am Rand
  float way = vZone.y + 0.1 * (fine - 0.5);
  float path = smoothstep(-0.03, 0.05, way);
  vec3 gravel = srgb(246.0, 216.0, 160.0) * (0.93 + 0.1 * fine + 0.05 * grain);
  vec2 g = at * 5.5, id = floor(g);
  vec2 off = vec2(cell2(id), cell2(id + 17.0)) * 0.5 + 0.25;
  float pebble = 1.0 - smoothstep(0.16, 0.22, distance(fract(g), off) + 0.12 * cell2(id + 5.0));
  gravel = mix(gravel, mix(srgb(214.0, 184.0, 138.0), srgb(255.0, 252.0, 236.0), cell2(id + 3.0)), pebble * 0.75);
  sand = mix(sand, sand * 0.76, smoothstep(-0.13, -0.01, way) * (1.0 - path));
  sand = mix(sand, gravel, path);
  // Rasen mit welliger Kante, dunklem Saum und weichen Flecken
  float turf = vZone.x + 0.16 * (noise2(at * 3.2) - 0.5) + 0.05 * (fine - 0.5);
  vec3 grass = mix(srgb(66.0, 150.0, 44.0), srgb(118.0, 190.0, 56.0), smoothstep(0.35, 0.62, noise2(at * 1.25 + 4.0)));
  grass = mix(grass, srgb(156.0, 210.0, 74.0), 0.45 * smoothstep(0.62, 0.8, fine));
  grass *= 0.94 + 0.1 * grain;
  grass = mix(srgb(52.0, 120.0, 40.0), grass, smoothstep(0.0, 0.16, turf));
  sand = mix(sand, sand * 0.74, smoothstep(-0.1, 0.0, turf));
  diffuseColor.rgb = mix(sand, grass, smoothstep(-0.012, 0.012, turf)) * (1.0 - 0.42 * vZone.z);
}`;
