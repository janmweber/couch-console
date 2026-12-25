// Ebbe & Flut: Gelände als Höhenfeld. Jedes Brett liefert eine Funktion, die zu jedem Punkt Höhe und Zonen kennt, und
// einen Shader-Abschnitt, der daraus Farben macht. Die Tiefe unter dem Meeresspiegel liest das Wasser aus `map`.
import * as T from "three";
import { noiseGlsl } from "./craft.ts";

export type Patch = { x: number; z: number; r: number };
export type Area = { x: number; z: number; w: number; d: number };
// height: Höhe, wie das Meer sie kennt, bed: sichtbarer Boden mit allem, was hineingegraben ist
export type Sample = { height: number; bed: number; zone: readonly number[] };
export type Depths = { map: T.Texture; area: Area };

type Options = {
  area: Area;
  cells: { x: number; z: number };
  sample: (x: number, z: number) => Sample;
  zones: number; // Länge von `zone`. Im Shader folgt der Kontaktschatten als letzter Wert von `vZone`.
  stones: readonly Patch[]; // ragen aus dem Wasser und bekommen Schaum, obwohl sie nicht zum Gelände gehören
  shades: readonly Patch[]; // weiche Kontaktschatten unter allem, was steht
  head?: string; // eigene Shader-Funktionen
  paint: string; // setzt diffuseColor aus vGround, vTilt, vZone und tide
  uniforms?: Record<string, { value: unknown }>;
};

export function createRelief({ area, cells, sample, zones, stones, shades, head = "", paint, uniforms = {} }: Options) {
  const count = (cells.x + 1) * (cells.z + 1),
    size = zones + 1;
  const position = new Float32Array(count * 3),
    zone = new Float32Array(count * size),
    depth = new Uint16Array(count * 4);
  const half = T.DataUtils.toHalfFloat;
  let i = 0;
  for (let row = 0; row <= cells.z; row++)
    for (let col = 0; col <= cells.x; col++, i++) {
      const x = area.x + (col / cells.x) * area.w,
        z = area.z + (row / cells.z) * area.d;
      const at = sample(x, z);
      position.set([x, at.bed, z], i * 3);
      let shade = 0;
      for (const s of shades) {
        const d = Math.hypot(x - s.x, z - s.z) / s.r;
        if (d < 1) shade = Math.max(shade, (1 - d * d) ** 2);
      }
      zone.set(at.zone, i * size);
      zone[i * size + zones] = shade;
      let sea = at.height;
      for (const s of stones) sea = Math.max(sea, 0.3 - Math.max(0, Math.hypot(x - s.x, z - s.z) - s.r) * 5);
      depth.set([half(sea), half(at.bed), 0, half(1)], i * 4);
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
  geometry.setAttribute("zone", new T.BufferAttribute(zone, size));
  geometry.setIndex(index);
  geometry.computeVertexNormals();

  const tide = { value: 0 }; // Wasserstand, darüber liegt ein nasser Saum
  const varying = `varying vec${size} vZone;\nvarying vec3 vGround;\nvarying vec3 vTilt;`;
  const declared = Object.keys(uniforms).map((name) => `uniform float ${name};\n`);
  const material = new T.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { tide });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nattribute vec${size} zone;\n${varying}`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvZone = zone;\nvGround = position;\nvTilt = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform float tide;\n${declared.join("")}${varying}\n${noiseGlsl}\n${head}`)
      .replace("#include <color_fragment>", paint);
  };
  const mesh = new T.Mesh(geometry, material);
  mesh.receiveShadow = true;

  const map = new T.DataTexture(depth, cells.x + 1, cells.z + 1, T.RGBAFormat, T.HalfFloatType);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return { mesh, map, area, tide };
}
export type Relief = ReturnType<typeof createRelief>;
