// Ebbe & Flut: Vulkangestein – gemeinsame Fels-Textur als Shader, die Basaltsäulen, aus denen die Stufen bestehen, und
// alles andere aus Basalt: Felszacken, Brocken und die Absätze an den Wegkanten.
import * as T from "three";
import { clamp } from "../../motion.ts";
import { chunk, fade, hash, noise, noiseGlsl, type Builder } from "../craft.ts";
import { crater, lavaAt } from "./layout.ts";

// Dunkler, warmer Basalt: graubraun am Fuß, anthrazit zum Krater hin, dazu rostige und verkohlte Stellen. Wände zeigen
// waagerechte Schichten, Oberseiten sind etwas heller und staubig.
export const rockGlsl = /* glsl */ `
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
vec3 rockTone(vec3 p, float up) {
  float broad = noise2(p.xz * 0.55 + p.y * 0.3), fine = noise2(p.xz * 8.0 + p.y * 9.0), grain = noise2(p.xz * 31.0 + p.y * 27.0);
  vec3 tone = mix(srgb(90.0, 72.0, 62.0), srgb(60.0, 52.0, 55.0), smoothstep(0.2, 3.6, p.y + 1.6 * (broad - 0.5)));
  tone = mix(tone, srgb(108.0, 68.0, 50.0), 0.45 * smoothstep(0.58, 0.82, noise2(p.xz * 0.9 + 13.0)));
  tone = mix(tone, srgb(42.0, 38.0, 43.0), 0.55 * smoothstep(0.55, 0.8, noise2(p.xz * 0.7 + p.y * 0.5 + 41.0)));
  float layer = noise2(vec2(p.y * 4.6 + 0.8 * noise2(p.xz * 1.2), 3.7)), thin = noise2(vec2(p.y * 13.0 + noise2(p.xz * 2.0), 9.1));
  float wall = 1.0 - smoothstep(0.35, 0.8, up);
  tone *= mix(1.0, 0.62 + 0.5 * smoothstep(0.3, 0.7, layer) + 0.16 * thin, wall);
  tone *= 0.8 + 0.26 * fine + 0.16 * grain;
  // Risse
  float crack = abs(noise2(p.xz * 2.3 + p.y * 1.7) - 0.5);
  tone *= 0.55 + 0.45 * smoothstep(0.0, 0.04, crack);
  return mix(tone, tone * 1.2 + srgb(38.0, 32.0, 28.0), smoothstep(0.7, 0.97, up));
}
// Widerschein der Lava auf dem Fels, am stärksten knapp über ihrer Oberfläche. Die Körnung bleibt darin sichtbar.
vec3 lavaShine(vec3 p, float close, float rise, float heat) {
  float rough = 0.55 + 0.6 * noise2(p.xz * 5.0 + p.y * 6.0);
  return srgb(255.0, 92.0, 24.0) * close * rough * exp(-max(0.0, rise) * 1.5) * (0.18 + 0.42 * heat);
}
// Glühende Spalten: laufen vom Krater strahlig und verästelt den Hang hinab, zum Fuß hin dünner und seltener.
vec3 fissures(vec3 p, float time, float heat) {
  vec2 q = p.xz - vec2(${crater.x.toFixed(2)}, ${crater.z.toFixed(2)});
  float r = length(q);
  // Die Höhe verschiebt das Muster, sonst zöge es sich an Steilwänden zu senkrechten Strichen.
  vec2 at = p.xz + p.y * vec2(0.55, -0.8);
  vec2 bend = vec2(noise2(at * 1.3 + 4.0), noise2(at * 1.3 + 17.0)) - 0.5;
  vec2 ray = q / max(r, 0.01) * 3.4 + vec2(r * 0.3, -r * 0.22) + p.y * vec2(0.5, 0.35) + bend * 0.9;
  float vein = abs(noise2(ray) - 0.5), twig = abs(noise2(at * 1.05 + bend * 1.6 + 60.0) - 0.5);
  float fades = 1.0 - smoothstep(1.4, 6.4, r);
  float open = smoothstep(0.42, 0.62, noise2(at * 0.5 + 31.0) + 0.22 * fades);
  float wide = mix(0.02, 0.055, fades) * (0.35 + 1.2 * noise2(at * 3.1 + 8.0));
  float gap = min(vein, twig * mix(5.0, 1.7, fades));
  float core = (1.0 - smoothstep(wide * 0.4, wide, gap)) * open, halo = (1.0 - smoothstep(0.0, wide * 3.0, gap)) * open;
  float beat = 0.75 + 0.25 * sin(time * 0.9 + 6.0 * noise2(p.xz * 0.4));
  return (mix(srgb(255.0, 84.0, 18.0), srgb(255.0, 190.0, 70.0), core * core) * core * 1.25 + srgb(255.0, 70.0, 16.0) * halo * halo * 0.4) * beat * (0.75 + 0.9 * heat) * sqrt(fades);
}`;

export type Glow = { heat: { value: number }; time: { value: number } };

// Werkstoff für alles aus Basalt. Das Attribut `shine` trägt die Nähe zur Lava 0..1 und deren Höhe, die Farbe der Ecken
// oder Instanzen hellt nur auf oder dunkelt ab.
function basaltLook({ heat, time }: Glow, instanced: boolean) {
  const material = new T.MeshLambertMaterial({ vertexColors: !instanced });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { heat, time });
    const varying = "varying vec3 vGround;\nvarying vec3 vTilt;\nvarying vec2 vShine;";
    const place = instanced
      ? "vGround = (instanceMatrix * vec4(position, 1.0)).xyz;\nvTilt = mat3(instanceMatrix) * normal;"
      : "vGround = position;\nvTilt = normal;";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec2 shine;\n${varying}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${place}\nvShine = shine;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float heat;\nuniform float time;\n${varying}\n${noiseGlsl}\n${rockGlsl}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
        float up = normalize(vTilt).y;
        vec3 tone = rockTone(vGround, up);
        // Gebrochene Kanten fangen das Licht.
        ${instanced ? "float worn = smoothstep(0.25, 0.5, up) * (1.0 - smoothstep(0.93, 0.975, up));\n        tone = mix(tone, tone * 1.6 + srgb(56.0, 45.0, 37.0), worn * (0.55 + 0.45 * noise2(vGround.xz * 4.0)));" : ""}
        diffuseColor.rgb *= tone;
        totalEmissiveRadiance += lavaShine(vGround, vShine.x, vGround.y - vShine.y, heat) + fissures(vGround, time, heat)${instanced ? " * 0.45" : ""};
        }`,
      );
  };
  material.customProgramCacheKey = () => "basalt" + instanced;
  return material;
}
// Wie stark die Lava in `d` Metern Abstand noch auf den Fels scheint
export const nearness = (d: number) => clamp(1 - (d - 0.1) / 1.7) ** 2;

/* Säulen */

// top: Oberkante, r: Umkreis, tint: 0..1
export type Column = { x: number; z: number; top: number; r: number; tint: number };
const reach = 5.2; // so tief reicht jede Säule, der untere Teil steckt im Berg

export function createColumns(columns: readonly Column[], glow: Glow) {
  const outline = [[1, -reach], [1, -0.2], [0.965, -0.085], [0.82, 0], [0, 0]].map(([r, y]) => new T.Vector2(r, y));
  const lathe = new T.LatheGeometry(outline, 6);
  const geometry = lathe.toNonIndexed(); // harte Kanten
  geometry.deleteAttribute("uv");
  geometry.computeVertexNormals();
  const shine = new Float32Array(columns.length * 2);
  columns.forEach(({ x, z }, i) => {
    const { d, y } = lavaAt(x, z);
    shine.set([nearness(d), y], i * 2);
  });
  geometry.setAttribute("shine", new T.InstancedBufferAttribute(shine, 2));

  const mesh = new T.InstancedMesh(geometry, basaltLook(glow, true), columns.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const matrix = new T.Matrix4(),
    spin = new T.Quaternion(),
    lean = new T.Euler(),
    place = new T.Vector3(),
    size = new T.Vector3(),
    tint = new T.Color();
  columns.forEach(({ x, z, top, r, tint: shade }, i) => {
    lean.set(0.13 * (shade - 0.5), i * 0.37, 0.13 * (((i * 0.618) % 1) - 0.5));
    mesh.setMatrixAt(i, matrix.compose(place.set(x, top, z), spin.setFromEuler(lean), size.set(r, 1, r * (0.85 + 0.3 * hash(i)))));
    const light = 0.72 + 0.5 * shade;
    mesh.setColorAt(i, tint.setRGB(light * 1.04, light, light * (0.94 + 0.08 * ((i * 0.37) % 1)), T.LinearSRGBColorSpace));
  });
  return mesh;
}

/* Zacken, Brocken und Absätze */

// Aufhellung vom Fuß zur Kante, die Farbe selbst kommt aus der Fels-Textur
export const basalt = [["#a39a97", "#ffffff"], ["#958c8c", "#efe8e6"], ["#ada09a", "#fff4ec"]] as const;

// Schlanker, kantiger Felszacken, oben schräg abgebrochen
export function crag(b: Builder, x: number, z: number, top: number, r: number, seed: number, lean = 0.12) {
  const foot = b.ground(x, z) - 0.35,
    tall = Math.max(0.3, top - foot);
  const g = new T.CylinderGeometry(r * 0.5, r, tall, 5 + (Math.floor(seed) % 2), 4);
  const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [px, py, pz] = [at.getX(i), at.getY(i), at.getZ(i)];
    const u = py / tall + 0.5;
    const s = 1 + 0.6 * (noise(px * 2.4 + seed * 3.7, pz * 2.4 + py * 1.3 + seed) - 0.45);
    // Die Spitze bricht zu einer Seite hin ab.
    const chip = clamp((u - 0.7) / 0.3) * (0.95 * (px * Math.cos(seed) + pz * Math.sin(seed)) + 0.5 * r * (noise(px * 9 + seed, pz * 9) - 0.5));
    at.setXYZ(i, px * s, py + chip, pz * s);
  }
  const [low, high] = basalt[Math.floor(seed) % 3];
  b.add(g, fade(low, high, -tall / 2, tall / 2), {
    at: [x, foot + tall / 2, z],
    turn: [lean * Math.sin(seed * 2.1), seed * 1.7, lean * Math.cos(seed * 1.3)],
    facet: true,
  });
}

// Flacher, kantiger Block, längs zu einem Weg
export function ledge(b: Builder, x: number, y: number, z: number, long: number, tall: number, wide: number, turn: number, seed: number) {
  const [low, high] = basalt[Math.floor(seed) % 3];
  b.add(chunk(Math.floor(seed), 0, 0.5), fade(low, high, -0.6, 0.7), {
    at: [x, y, z],
    turn: [0.14 * (hash(seed) - 0.5), turn + 0.5 * (hash(seed + 1) - 0.5), 0.2 * (hash(seed + 2) - 0.5)],
    scale: [wide, tall, long],
    facet: true,
  });
}

// Ein Körper aus allem, was `b` aus Basalt gesammelt hat. Er kennt an jeder Ecke die Nähe zur Lava.
export function basaltMesh(b: Builder, glow: Glow) {
  const geometry = b.build();
  const at = geometry.attributes.position;
  const shine = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    const { d, y } = lavaAt(at.getX(i), at.getZ(i));
    shine.set([nearness(d), y], i * 2);
  }
  geometry.setAttribute("shine", new T.BufferAttribute(shine, 2));
  const mesh = new T.Mesh(geometry, basaltLook(glow, false));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
