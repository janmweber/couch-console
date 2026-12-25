// Ebbe & Flut: Vulkangestein – gemeinsame Fels-Textur als Shader und die Basaltsäulen, aus denen die Stufen bestehen.
import * as T from "three";
import { noiseGlsl } from "../craft.ts";

// Warmes Graubraun am Fuß, dunkler zum Krater hin. Wände zeigen waagerechte Schichten, Oberseiten sind heller und staubig.
export const rockGlsl = /* glsl */ `
#define srgb(r, g, b) pow(vec3(r, g, b) / 255.0, vec3(2.2))
vec3 rockTone(vec3 p, float up) {
  float broad = noise2(p.xz * 0.55 + p.y * 0.3), fine = noise2(p.xz * 8.0 + p.y * 9.0), grain = noise2(p.xz * 31.0 + p.y * 27.0);
  vec3 tone = mix(srgb(176.0, 146.0, 118.0), srgb(122.0, 104.0, 104.0), smoothstep(0.3, 4.3, p.y + 1.3 * (broad - 0.5)));
  tone = mix(tone, srgb(158.0, 116.0, 88.0), 0.55 * smoothstep(0.55, 0.8, noise2(p.xz * 0.9 + 13.0)));
  float layer = noise2(vec2(p.y * 4.6 + 0.8 * noise2(p.xz * 1.2), 3.7)), thin = noise2(vec2(p.y * 13.0 + noise2(p.xz * 2.0), 9.1));
  float wall = 1.0 - smoothstep(0.35, 0.8, up);
  tone *= mix(1.0, 0.68 + 0.42 * smoothstep(0.3, 0.7, layer) + 0.12 * thin, wall);
  tone *= 0.88 + 0.16 * fine + 0.1 * grain;
  // Risse
  float crack = abs(noise2(p.xz * 2.3 + p.y * 1.7) - 0.5);
  tone *= 0.72 + 0.28 * smoothstep(0.0, 0.035, crack);
  return mix(tone, tone * 1.18 + srgb(52.0, 40.0, 26.0), smoothstep(0.7, 0.97, up));
}
// Widerschein der Lava, am stärksten knapp über ihrer Oberfläche
vec3 lavaShine(float close, float rise, float heat) {
  return srgb(255.0, 112.0, 30.0) * close * exp(-max(0.0, rise) * 1.25) * (0.36 + 0.7 * heat);
}`;

// top: Oberkante, r: Umkreis, close: Nähe zur Lava 0..1, level: deren Höhe
export type Column = { x: number; z: number; top: number; r: number; close: number; level: number; tint: number };
const reach = 4.6; // so tief reicht jede Säule, der untere Teil steckt im Berg

export function createColumns(columns: readonly Column[], heat: { value: number }) {
  const outline = [[1, -reach], [1, -0.13], [0.95, -0.045], [0.84, 0], [0, 0]].map(([r, y]) => new T.Vector2(r, y));
  const lathe = new T.LatheGeometry(outline, 6);
  const geometry = lathe.toNonIndexed(); // harte Kanten
  geometry.deleteAttribute("uv");
  geometry.computeVertexNormals();
  const shine = new Float32Array(columns.length * 2);
  columns.forEach(({ close, level }, i) => shine.set([close, level], i * 2));
  geometry.setAttribute("shine", new T.InstancedBufferAttribute(shine, 2));

  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.heat = heat;
    const varying = "varying vec3 vGround;\nvarying vec3 vTilt;\nvarying vec2 vShine;";
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec2 shine;\n${varying}`)
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvGround = (instanceMatrix * vec4(position, 1.0)).xyz;\nvTilt = mat3(instanceMatrix) * normal;\nvShine = shine;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float heat;\n${varying}\n${noiseGlsl}\n${rockGlsl}`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float up = normalize(vTilt).y;
        diffuseColor.rgb *= rockTone(vGround, up);
        totalEmissiveRadiance += lavaShine(vShine.x, vGround.y - vShine.y, heat);`,
      );
  };
  const mesh = new T.InstancedMesh(geometry, material, columns.length);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const matrix = new T.Matrix4(),
    spin = new T.Quaternion(),
    lean = new T.Euler(),
    place = new T.Vector3(),
    size = new T.Vector3(),
    tint = new T.Color();
  columns.forEach(({ x, z, top, r, tint: shade }, i) => {
    lean.set(0.07 * (shade - 0.5), i * 0.37, 0.07 * (((i * 0.618) % 1) - 0.5));
    mesh.setMatrixAt(i, matrix.compose(place.set(x, top, z), spin.setFromEuler(lean), size.set(r, 1, r)));
    const light = 0.84 + 0.3 * shade;
    mesh.setColorAt(i, tint.setRGB(light * 1.03, light, light * (0.95 + 0.06 * ((i * 0.37) % 1)), T.LinearSRGBColorSpace));
  });
  return mesh;
}
