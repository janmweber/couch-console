// Lampionjagd: pixelgenaue Verdeckung des Läufers (Spec 3.5, dritte Schicht).
// Alle Materialien der Läuferfigur werden geklont und verfolgen im Fragment-Shader die Strecke von der Fängerfigur
// zum Fragment (nur x/z) durch eine 32 × 22-Textur der undurchsichtigen Kacheln – dieselbe Rastertraversierung wie
// clearLine() am Server. Was die Fängerfigur nicht sieht, erscheint auch nicht, selbst wenn die Kamera es könnte.
import * as T from "three";
import type { Kit } from "./models.ts";
import { depth, opaque, width, type HuntGrid } from "../../shared/hunt.ts";

const pars = /* glsl */ `
varying vec2 vHuntXZ;
uniform highp sampler2D huntWalls;
uniform highp vec2 huntEye;
uniform bool huntCover;
bool huntSolid(ivec2 c) {
  if (c.x < 0 || c.y < 0 || c.x >= ${width} || c.y >= ${depth}) return true;
  return texelFetch(huntWalls, c, 0).r > 0.5;
}
bool huntHidden(highp vec2 a, highp vec2 b) {
  ivec2 c = ivec2(floor(a)), e = ivec2(floor(b));
  highp vec2 d = b - a;
  ivec2 s = ivec2(sign(d));
  highp vec2 td = vec2(d.x != 0.0 ? abs(1.0 / d.x) : 1e9, d.y != 0.0 ? abs(1.0 / d.y) : 1e9);
  highp vec2 tm = vec2(
    d.x != 0.0 ? (s.x > 0 ? float(c.x + 1) - a.x : a.x - float(c.x)) * td.x : 1e9,
    d.y != 0.0 ? (s.y > 0 ? float(c.y + 1) - a.y : a.y - float(c.y)) * td.y : 1e9);
  for (int i = 0; i < ${width + depth + 2}; i++) {
    if (c == e || min(tm.x, tm.y) > 1.0) return false;
    if (abs(tm.x - tm.y) < 1e-6) {
      if (huntSolid(c + ivec2(s.x, 0)) || huntSolid(c + ivec2(0, s.y))) return true;
      c += s;
      tm += td;
    } else if (tm.x < tm.y) {
      c.x += s.x;
      tm.x += td.x;
    } else {
      c.y += s.y;
      tm.y += td.y;
    }
    if (huntSolid(c)) return true;
  }
  return false;
}
`;

export function createCover(g: HuntGrid) {
  const solid = opaque(g, true);
  const data = new Uint8Array(width * depth);
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) data[row * width + col] = solid(col, row) ? 255 : 0;
  const walls = new T.DataTexture(data, width, depth, T.RedFormat, T.UnsignedByteType);
  walls.magFilter = walls.minFilter = T.NearestFilter;
  walls.unpackAlignment = 1;
  walls.needsUpdate = true;
  const uniforms = {
    huntWalls: { value: walls },
    huntEye: { value: new T.Vector2() },
    huntCover: { value: true },
  };
  return {
    // Standpunkt der Fängerfigur, deren Kachel gerade gezeichnet wird.
    eye(x: number, z: number) {
      uniforms.huntEye.value.set(x, z);
      uniforms.huntCover.value = true;
    },
    // Auflösung: Gesamtkarte ohne Verdeckung.
    off() {
      uniforms.huntCover.value = false;
    },
    // Muss für jedes Mesh der Läuferfigur gelten. Das Klonen ist nötig, weil kit() seine Materialien mit allen
    // anderen Figuren teilt.
    apply(root: T.Object3D, kit: Kit) {
      const clones = new Map<T.Material, T.Material>();
      root.traverse((o) => {
        const mesh = o as T.Mesh;
        if (!mesh.isMesh) return;
        const source = mesh.material as T.Material;
        let m = clones.get(source);
        if (!m) {
          kit.own(source);
          m = source.clone();
          m.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, uniforms);
            shader.vertexShader =
              "varying vec2 vHuntXZ;\n" +
              shader.vertexShader.replace(
                "#include <project_vertex>",
                "#include <project_vertex>\n  vHuntXZ = (modelMatrix * vec4(transformed, 1.0)).xz;",
              );
            shader.fragmentShader =
              pars +
              shader.fragmentShader.replace(
                "#include <clipping_planes_fragment>",
                "#include <clipping_planes_fragment>\n  if (huntCover && huntHidden(huntEye, vHuntXZ)) discard;",
              );
          };
          m.customProgramCacheKey = () => "hunt-cover";
          clones.set(source, m);
        }
        mesh.material = m;
      });
    },
    dispose() {
      walls.dispose();
    },
  };
}
export type Cover = ReturnType<typeof createCover>;
