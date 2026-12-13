import * as T from "three";
import { walls, type Arena } from "../../shared/fair.ts";

// The ordinary depth buffer clips the fox against everything the camera sees.
// The camera sits behind the badger, so additionally mask only those fragments
// that the badger cannot see past a wall. Never mask a whole mesh by its origin.
export function foxCover(group: T.Group, arena: Arena) {
  const rectangles = walls(arena).map(
    ({ x, z, w, d }) =>
      new T.Vector4(x - w / 2, z - d / 2, x + w / 2, z + d / 2),
  );
  const hunter = new T.Vector2();
  const materials = new Map<T.Material, T.Material>();
  group.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh)) return;
    const source: T.Material = mesh.material;
    if (!materials.has(source)) {
      const mat = source.clone();
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.badger = { value: hunter };
        shader.uniforms.walls = { value: rectangles };
        shader.vertexShader =
          "varying vec2 worldXZ;\n" +
          shader.vertexShader.replace(
            "#include <project_vertex>",
            `#include <project_vertex>
      worldXZ = (modelMatrix * vec4(transformed, 1.)).xz;`,
          );
        shader.fragmentShader =
          `
     varying vec2 worldXZ;
     uniform vec2 badger;
     uniform vec4 walls[${rectangles.length}];
    ` +
          shader.fragmentShader.replace(
            "#include <clipping_planes_fragment>",
            `
     #include <clipping_planes_fragment>
     vec2 ray = worldXZ - badger;
     vec2 inv = mix(vec2(-1.),vec2(1.),step(vec2(0.),ray)) / max(abs(ray),vec2(.000001));
     for(int i=0;i<${rectangles.length};i++){
       vec2 a=(walls[i].xy-badger)*inv;
       vec2 b=(walls[i].zw-badger)*inv;
       vec2 entry=min(a,b), exitAt=max(a,b);
       if(max(0.,max(entry.x,entry.y)) <= min(1.,min(exitAt.x,exitAt.y))) discard;
     }
    `,
          );
      };
      materials.set(source, mat);
    }
    mesh.material = materials.get(source);
  });
  return hunter;
}
