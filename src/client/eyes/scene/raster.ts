// Augen auf!: kleiner Software-Renderer für Fernseher ohne WebGL. Rechnet Dreiecke mit Tiefenpuffer in eine
// 2D-Canvas: Farben je Ecke, gemalte Oberflächen, Durchsichtigkeit und einfaches Licht, keine Schatten.
import * as T from "three";

export const W = 1920;
export const H = 1080;
export type Sprite = { canvas: HTMLCanvasElement; x: number; y: number; depth: Float32Array };
export type View = { matrix: T.Matrix4; sun: T.Vector3 }; // Welt → Bild, Richtung zur Sonne
type Texels = { w: number; h: number; data: Uint8ClampedArray };
type Shell = {
  count: number;
  index: T.BufferAttribute | null;
  at: Float32Array; // x, y in Pixeln und Kehrwert der Tiefe
  light: Float32Array; // r, g, b linear
  uv?: Float32Array;
  image?: Texels;
  opacity: number;
  blend: boolean;
  flipped: boolean;
  both: boolean;
};

const linear = Float32Array.from({ length: 256 }, (_, i) => new T.Color().setRGB(i / 255, 0, 0, T.SRGBColorSpace).r);
const steps = 4095;
const encoded = Uint8ClampedArray.from({ length: steps + 1 }, (_, i) => {
  const v = i / steps;
  return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
});
const encode = (v: number) => encoded[v >= 1 ? steps : v <= 0 ? 0 : (v * steps) | 0];

// Bildpunkte einer Textur in halber Größe, das glättet zugleich ihr Muster.
const texels = new WeakMap<T.Texture, Texels>();
function readTexture(map: T.Texture): Texels {
  const known = texels.get(map);
  if (known) return known;
  const source = map.image as HTMLCanvasElement;
  const w = Math.max(1, source.width >> 1);
  const h = Math.max(1, source.height >> 1);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.drawImage(source, 0, 0, w, h);
  const read = { w, h, data: c.getImageData(0, 0, w, h).data };
  canvas.width = canvas.height = 0;
  texels.set(map, read);
  return read;
}

const full = new T.Matrix4();
const turn = new T.Matrix3();
const n = new T.Vector3();
function project(mesh: T.Mesh, view: View): Shell {
  const { position, normal, color, uv } = mesh.geometry.attributes;
  const m = mesh.material as T.MeshLambertMaterial | T.MeshBasicMaterial;
  const lit = m instanceof T.MeshLambertMaterial;
  const e = full.multiplyMatrices(view.matrix, mesh.matrixWorld).elements;
  turn.getNormalMatrix(mesh.matrixWorld);
  const at = new Float32Array(position.count * 3);
  const light = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    at[i * 3] = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w / 2 + 0.5) * W;
    at[i * 3 + 1] = (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w / 2) * H;
    at[i * 3 + 2] = 1 / w;
    let power = 1;
    if (lit && normal) {
      n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
      power = 0.62 + 0.12 * n.y + 0.42 * Math.max(0, n.dot(view.sun));
    }
    light[i * 3] = power * m.color.r * (m.vertexColors && color ? color.getX(i) : 1);
    light[i * 3 + 1] = power * m.color.g * (m.vertexColors && color ? color.getY(i) : 1);
    light[i * 3 + 2] = power * m.color.b * (m.vertexColors && color ? color.getZ(i) : 1);
  }
  const { index } = mesh.geometry;
  return {
    count: index?.count ?? position.count,
    index,
    at,
    light,
    ...(m.map && uv && { image: readTexture(m.map), uv: Float32Array.from({ length: uv.count * 2 }, (_, i) => (i % 2 ? uv.getY(i >> 1) : uv.getX(i >> 1))) }),
    opacity: m.transparent ? m.opacity : 1,
    blend: m.transparent,
    flipped: mesh.matrixWorld.determinant() < 0, // gespiegelt, etwa ein Fahrzeug in Gegenrichtung
    both: m.side === T.DoubleSide,
  };
}

const wrap = (v: number, size: number) => Math.min(size - 1, ((v >= 0 && v <= 1 ? v : v - Math.floor(v)) * size) | 0);

type Target = { x: number; y: number; w: number; h: number; data: Uint8ClampedArray; depth: Float32Array };
function fill(shell: Shell, to: Target, behind?: Float32Array) {
  const { index, at, light, uv, image, opacity, blend } = shell;
  const { data, depth } = to;
  for (let i = 0; i + 2 < shell.count; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    const [ia, ib, ic] = [at[a * 3 + 2], at[b * 3 + 2], at[c * 3 + 2]];
    if (ia <= 0 || ib <= 0 || ic <= 0) continue; // hinter der Kamera
    const [ax, ay] = [at[a * 3] - to.x, at[a * 3 + 1] - to.y];
    const [bx, by] = [at[b * 3] - to.x, at[b * 3 + 1] - to.y];
    const [cx, cy] = [at[c * 3] - to.x, at[c * 3 + 1] - to.y];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    // y zeigt im Bild nach unten: Vorderseiten haben hier eine negative Fläche.
    if (!area || (!shell.both && area > 0 !== shell.flipped)) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
    const x1 = Math.min(to.w - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
    const y1 = Math.min(to.h - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    const [ua, ub] = [(by - cy) / area, (cy - ay) / area]; // Zuwachs der Anteile von a und b je Pixel
    for (let y = y0; y <= y1; y++) {
      const [dx, dy] = [x0 + 0.5 - cx, y + 0.5 - cy];
      let ka = ua * dx + ((cx - bx) / area) * dy;
      let kb = ub * dx + ((ax - cx) / area) * dy;
      for (let x = x0; x <= x1; x++, ka += ua, kb += ub) {
        const kc = 1 - ka - kb;
        if (ka < 0 || kb < 0 || kc < 0) continue;
        const near = ka * ia + kb * ib + kc * ic;
        const o = y * to.w + x;
        if (near <= depth[o] || (behind && near <= behind[(y + to.y) * W + x + to.x])) continue;
        let r = ka * light[a * 3] + kb * light[b * 3] + kc * light[c * 3];
        let g = ka * light[a * 3 + 1] + kb * light[b * 3 + 1] + kc * light[c * 3 + 1];
        let l = ka * light[a * 3 + 2] + kb * light[b * 3 + 2] + kc * light[c * 3 + 2];
        let alpha = opacity;
        if (image && uv) {
          const u = (ka * ia * uv[a * 2] + kb * ib * uv[b * 2] + kc * ic * uv[c * 2]) / near;
          const v = (ka * ia * uv[a * 2 + 1] + kb * ib * uv[b * 2 + 1] + kc * ic * uv[c * 2 + 1]) / near;
          const p = (wrap(1 - v, image.h) * image.w + wrap(u, image.w)) * 4;
          r *= linear[image.data[p]];
          g *= linear[image.data[p + 1]];
          l *= linear[image.data[p + 2]];
          if (blend) alpha *= image.data[p + 3] / 255;
        }
        const q = o * 4;
        if (!blend) {
          depth[o] = near;
          data[q] = encode(r);
          data[q + 1] = encode(g);
          data[q + 2] = encode(l);
          data[q + 3] = 255;
        } else if (alpha > 0) {
          const under = (data[q + 3] / 255) * (1 - alpha);
          const sum = alpha + under;
          data[q] = (encode(r) * alpha + data[q] * under) / sum;
          data[q + 1] = (encode(g) * alpha + data[q + 1] * under) / sum;
          data[q + 2] = (encode(l) * alpha + data[q + 2] * under) / sum;
          data[q + 3] = sum * 255;
        }
      }
    }
  }
}

export function visibleMeshes(root: T.Object3D, found: T.Mesh[] = []) {
  if (!root.visible) return found;
  if (root instanceof T.Mesh) found.push(root);
  for (const child of root.children) visibleMeshes(child, found);
  return found;
}

// Zeichnet die Meshes in ein möglichst kleines Bild. `behind`: Tiefenpuffer der ganzen Kulisse, die sie verdecken darf.
// `back` füllt stattdessen das volle Bild mit einer Grundfarbe.
export function raster(meshes: readonly T.Mesh[], view: View, { behind, back }: { behind?: Float32Array; back?: string }): Sprite | undefined {
  const shells = meshes.map((mesh) => project(mesh, view));
  let [x0, y0, x1, y1] = back ? [0, 0, W, H] : [W, H, 0, 0];
  if (!back)
    for (const { at } of shells)
      for (let i = 0; i < at.length; i += 3) {
        x0 = Math.min(x0, at[i]);
        x1 = Math.max(x1, at[i]);
        y0 = Math.min(y0, at[i + 1]);
        y1 = Math.max(y1, at[i + 1]);
      }
  const x = Math.max(0, Math.floor(x0));
  const y = Math.max(0, Math.floor(y0));
  const w = Math.min(W, Math.ceil(x1)) - x;
  const h = Math.min(H, Math.ceil(y1)) - y;
  if (w <= 0 || h <= 0) return;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext("2d")!;
  if (back) {
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
  }
  const image = back ? c.getImageData(0, 0, w, h) : c.createImageData(w, h);
  const target: Target = { x, y, w, h, data: image.data, depth: new Float32Array(w * h) };
  // Erst alles Deckende, dann das Durchsichtige darüber.
  for (const blend of [false, true]) for (const shell of shells) if (shell.blend === blend) fill(shell, target, behind);
  c.putImageData(image, 0, 0);
  return { canvas, x, y, depth: target.depth };
}
