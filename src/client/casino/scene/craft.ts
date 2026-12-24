import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp01, ease, noise } from "./stage.ts";
import { canvas } from "./textures.ts";

// Werkzeug für die Außenkulissen (Rakete und Derby): prozedurale Oberflächen, geformte Körper, weiche Schwaden, Himmel.
// Alles hängt als Geometrie, Material oder Textur (`map`, `alphaMap`, `bumpMap`) im Szenenbaum, disposeTree räumt es ab.

type Pen = CanvasRenderingContext2D;
export type P3 = readonly [x: number, y: number, z: number];

// Fester Zufall für Texturen, damit sie bei jedem Aufbau gleich aussehen.
export function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

/* Oberflächen */

export function tile(size: number, repeat: readonly [number, number], draw: (c: Pen) => void) {
  const map = canvas(size, size, draw);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(...repeat);
  return map;
}

// Graustufen als Deckkraft. Anders als durchsichtige Farbpixel gibt das an weichen Rändern keinen dunklen Saum.
function mask(w: number, h: number, draw: (c: Pen) => void) {
  const map = canvas(w, h, (c) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, w, h);
    draw(c);
  });
  map.colorSpace = T.NoColorSpace;
  return map;
}

// Körnung über das ganze Bild, von selbst kachelbar.
export function grain(c: Pen, strength: number, seed = 5) {
  const image = c.getImageData(0, 0, c.canvas.width, c.canvas.height);
  const { data } = image;
  const r = rand(seed);
  for (let i = 0; i < data.length; i += 4) {
    const f = 1 + (r() - 0.5) * strength;
    data[i] *= f;
    data[i + 1] *= f;
    data[i + 2] *= f;
  }
  c.putImageData(image, 0, 0);
}

// Weiche Flecken, kachelbar. `tones` als #rrggbb.
export function mottle(c: Pen, tones: string[], count: number, min: number, max: number, alpha: number, seed = 9) {
  const { width, height } = c.canvas;
  const r = rand(seed);
  const strong = Math.round(alpha * 255).toString(16).padStart(2, "0");
  for (let i = 0; i < count; i++) {
    const [x, y, q] = [r() * width, r() * height, min + r() * (max - min)];
    const tone = tones[i % tones.length];
    for (const ox of [x - width, x, x + width])
      for (const oy of [y - height, y, y + height]) {
        if (ox + q < 0 || ox - q > width || oy + q < 0 || oy - q > height) continue;
        const g = c.createRadialGradient(ox, oy, 0, ox, oy, q);
        g.addColorStop(0, tone + strong);
        g.addColorStop(1, tone + "00");
        c.fillStyle = g;
        c.fillRect(ox - q, oy - q, q * 2, q * 2);
      }
  }
}

export type Stops = readonly (readonly [at: number, color: string])[];
// Senkrechter Verlauf, 0 = oben.
export const gradient = (stops: Stops, h = 1024) =>
  canvas(8, h, (c) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    for (const [at, color] of stops) g.addColorStop(at, color);
    c.fillStyle = g;
    c.fillRect(0, 0, 8, h);
  });

// Maserung mit Brettfugen quer zur Bildhöhe.
export function planks(base: string, dark: string, light: string, repeat: readonly [number, number], boards = 4) {
  return tile(256, repeat, (c) => {
    const r = rand(17);
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    const h = 256 / boards;
    for (let b = 0; b < boards; b++) {
      c.fillStyle = r() > 0.5 ? light : dark;
      c.globalAlpha = 0.1 + r() * 0.12;
      c.fillRect(0, b * h, 256, h);
      for (let i = 0; i < 13; i++) {
        c.globalAlpha = 0.12 + r() * 0.22;
        c.fillStyle = r() > 0.45 ? dark : light;
        c.fillRect(0, b * h + 3 + r() * (h - 6), 256, 0.6 + r() * 1.6);
      }
      c.globalAlpha = 0.75;
      c.fillStyle = dark;
      c.fillRect(0, b * h, 256, 2.5);
      c.fillRect(Math.floor(r() * 250), b * h, 2, h);
    }
    c.globalAlpha = 1;
    grain(c, 0.12);
  });
}

export function concrete(repeat: readonly [number, number]) {
  return tile(256, repeat, (c) => {
    c.fillStyle = "#a59c92";
    c.fillRect(0, 0, 256, 256);
    mottle(c, ["#7d746c", "#c9bfb2", "#8b8078"], 46, 14, 60, 0.28);
    grain(c, 0.2);
    c.fillStyle = "rgba(60,50,44,.45)";
    c.fillRect(0, 0, 256, 3);
    c.fillRect(0, 0, 3, 256);
  });
}

export function foliage(repeat: readonly [number, number]) {
  return tile(256, repeat, (c) => {
    c.fillStyle = "#b9c79a";
    c.fillRect(0, 0, 256, 256);
    const r = rand(23);
    for (let i = 0; i < 1500; i++) {
      c.fillStyle = ["#6f8a55", "#eef4cf", "#8fa86c", "#4f6a40", "#d3e0a8"][i % 5];
      c.globalAlpha = 0.5;
      c.beginPath();
      c.ellipse(r() * 256, r() * 256, 2 + r() * 5, 1 + r() * 2.4, r() * 3, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    grain(c, 0.16);
  });
}

/* Himmel und Gelände */

export const skyRadius = 80; // samt Kameraabstand unter der Sichtweite von 120

export function dome(stops: Stops, veil = false) {
  const mesh = new T.Mesh(
    new T.SphereGeometry(skyRadius, 32, 32),
    new T.MeshBasicMaterial({
      map: gradient(stops),
      side: T.BackSide,
      depthWrite: false,
      transparent: veil,
      fog: false,
      toneMapped: false,
    }),
  );
  mesh.renderOrder = veil ? -2 : -3;
  return mesh;
}

const drift = (x: number, seed: number) => {
  const i = Math.floor(x);
  const [a, b] = [noise(i + seed), noise(i + 1 + seed)];
  return a + (b - a) * ease(x - i);
};

// Gebirgszug quer zum Blick: Grat hinten, Hang nach vorn. Farbe vom Fuß zum Grat, die Tiefe staffelt der Dunst.
export function ridge(o: {
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  foot: number;
  low: string;
  high: string;
  seed: number;
}) {
  const cols = 72;
  const rows = 6;
  const [position, uv, color, index]: number[][] = [[], [], [], []];
  const [low, high, mix] = [new T.Color(o.low), new T.Color(o.high), new T.Color()];
  for (let i = 0; i <= cols; i++) {
    const x = (i / cols - 0.5) * o.width;
    const peaks = 1 - Math.abs(2 * drift(x * 0.13, o.seed) - 1);
    const crest = o.height * (0.36 + 0.44 * peaks + 0.2 * drift(x * 0.45, o.seed + 40));
    for (let r = 0; r <= rows; r++) {
      const down = r / rows;
      const rough = r && r < rows ? (noise(i * 7 + r * 31 + o.seed) - 0.5) * 0.24 : 0;
      const y = Math.max(0, (1 - down) ** 1.25 + rough) * crest;
      position.push(o.x + x + rough * 3, o.foot + y, o.z + down * o.depth + rough * 2);
      uv.push(x / 7, down * 1.6);
      mix.copy(low).lerp(high, clamp01((y / o.height) * 1.25 - 0.1));
      color.push(mix.r, mix.g, mix.b);
      if (i < cols && r < rows) {
        const a = i * (rows + 1) + r;
        const b = a + rows + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  }
  return finish(position, uv, color, index);
}

function finish(position: number[], uv: number[], color: number[], index: number[]) {
  const g = new T.BufferGeometry();
  g.setIndex(index);
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Float32BufferAttribute(color, 3));
  g.computeVertexNormals();
  return g;
}

/* Körper */

// Ring einer geformten Haut: Mitte in der xy-Ebene, Halbachse quer zur Mittellinie (a) und in z (b).
export type Station = readonly [x: number, y: number, a: number, b: number];
// `t` läuft von 0 bis 1 entlang der Mittellinie, `side` von 0 (Oberseite) bis π (Unterseite).
type Paint = string | ((t: number, side: number) => string);

// Spannt eine glatte Haut über die Ringe. Laufen die Ringe nach +x, liegt die Oberseite bei +y.
export function loft(line: readonly Station[], segs: number, paint: Paint, z = 0) {
  const [position, uv, color, index]: number[][] = [[], [], [], []];
  const tint = new T.Color();
  let along = 0;
  line.forEach(([x, y, a, b], i) => {
    const from = line[Math.max(0, i - 1)];
    const to = line[Math.min(line.length - 1, i + 1)];
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const [tx, ty] = [(to[0] - from[0]) / len, (to[1] - from[1]) / len];
    if (i) along += Math.hypot(x - from[0], y - from[1]);
    for (let j = 0; j <= segs; j++) {
      const angle = (j / segs) * Math.PI * 2 - Math.PI; // Naht an der Unterseite
      const up = Math.cos(angle) * a;
      position.push(x - ty * up, y + tx * up, z + Math.sin(angle) * b);
      uv.push(j / segs, along);
      tint.set(typeof paint === "string" ? paint : paint(i / (line.length - 1), Math.abs(angle)));
      color.push(tint.r, tint.g, tint.b);
      if (i < line.length - 1 && j < segs) {
        const p = i * (segs + 1) + j;
        const q = p + segs + 1;
        index.push(p, p + 1, q, p + 1, q + 1, q);
      }
    }
  });
  const g = finish(position, uv, color, index);
  // Beide Kanten der Naht bekommen dieselbe Normale.
  const { normal } = g.attributes;
  const [n, m] = [new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < line.length; i++) {
    const p = i * (segs + 1);
    n.fromBufferAttribute(normal, p).add(m.fromBufferAttribute(normal, p + segs)).normalize();
    normal.setXYZ(p, n.x, n.y, n.z);
    normal.setXYZ(p + segs, n.x, n.y, n.z);
  }
  return g;
}

// Einfarbiger Anstrich als Eckenfarbe, damit viele Teile in einem Netz liegen können.
export function tinted<G extends T.BufferGeometry>(g: G, color: string) {
  const { r, g: green, b } = new T.Color(color);
  const { count } = g.attributes.position;
  const list = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) list.set([r, green, b], i * 3);
  g.setAttribute("color", new T.BufferAttribute(list, 3));
  return g;
}

// Quader mit Texturmaß in Metern statt je Seite.
export function block(w: number, h: number, d: number, x: number, y: number, z: number) {
  const g = new T.BoxGeometry(w, h, d);
  const { uv } = g.attributes;
  const sizes = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = sizes[Math.floor(i / 4)];
    uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  }
  return g.translate(x, y, z);
}

const upright = new T.Vector3(0, 1, 0);
// Runder Stab von a nach b, Radius `r` bei a und `end` bei b.
export function strut(a: P3, b: P3, r: number, end = r, sides = 6) {
  const dir = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const length = dir.length();
  return new T.CylinderGeometry(end, r, length, sides)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(upright, dir.normalize()))
    .translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
}

export const orb = (x: number, y: number, z: number, w: number, h = w, d = w, segs = 10) =>
  new T.SphereGeometry(1, segs, Math.ceil(segs * 0.7)).scale(w, h, d).translate(x, y, z);

// Ein Netz aus vielen Teilen. Eckenfarben bleiben nur, wenn alle Teile welche haben.
export function join(parts: T.BufferGeometry[]) {
  const colored = parts.every((g) => g.attributes.color);
  const flat = parts.map((part) => {
    const g = part.index ? part.toNonIndexed() : part;
    for (const name of Object.keys(g.attributes))
      if (!["position", "normal", "uv"].includes(name) && !(colored && name === "color")) g.deleteAttribute(name);
    return g;
  });
  return mergeGeometries(flat);
}

/* Weiche Schwaden */

// Flauschiger Fleck aus vielen kleinen, nach außen ganz durchsichtig.
const fluff = () =>
  mask(128, 128, (c) => {
    const r = rand(11);
    for (let i = 0; i < 26; i++) {
      const [w, d, q] = [r() * Math.PI * 2, Math.sqrt(r()) * 30, 16 + r() * 18];
      const [x, y] = [64 + Math.cos(w) * d, 64 + Math.sin(w) * d];
      const g = c.createRadialGradient(x, y, 0, x, y, q);
      g.addColorStop(0, "rgba(255,255,255,.3)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }
    const edge = c.createRadialGradient(64, 64, 26, 64, 64, 63);
    edge.addColorStop(0, "rgba(0,0,0,0)");
    edge.addColorStop(0.6, "rgba(0,0,0,.55)");
    edge.addColorStop(1, "#000");
    c.fillStyle = edge;
    c.fillRect(0, 0, 128, 128);
  });

// Lichtpunkt mit hellem Kern.
export const spark = () =>
  mask(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 31);
    g.addColorStop(0, "#fff");
    g.addColorStop(0.18, "#b4b4b4");
    g.addColorStop(0.5, "#303030");
    g.addColorStop(1, "#000");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });

// Viele weiche, zur Kamera gedrehte Bildchen in einem Zeichenaufruf, jedes mit eigener Größe, Farbe und Deckkraft.
// `glow` leuchtet additiv. Die Blickrichtung kommt über `face` aus der Kameraeinstellung der Szene.
export function billows(capacity: number, { glow = false, fog = false } = {}) {
  const position = new T.BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(T.DynamicDrawUsage);
  const color = new T.BufferAttribute(new Float32Array(capacity * 16), 4).setUsage(T.DynamicDrawUsage);
  const [uv, index]: number[][] = [[], []];
  for (let i = 0; i < capacity; i++) {
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute("position", position);
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", color);
  geometry.setDrawRange(0, 0);
  const material = new T.MeshBasicMaterial({
    alphaMap: glow ? spark() : fluff(),
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    fog,
    toneMapped: false,
    blending: glow ? T.AdditiveBlending : T.NormalBlending,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const right = new T.Vector3(1, 0, 0);
  const up = new T.Vector3(0, 1, 0);
  const tint = new T.Color();
  let used = 0;
  return {
    mesh,
    material,
    face(azimuth: number, elevation: number) {
      const [s, c] = [Math.sin(azimuth), Math.cos(azimuth)];
      right.set(c, 0, -s);
      up.set(-s * Math.sin(elevation), Math.cos(elevation), -c * Math.sin(elevation));
    },
    clear() {
      used = 0;
    },
    // `w` und `h` sind halbe Kantenlängen, `spin` dreht im Bild.
    add(x: number, y: number, z: number, w: number, h: number, spin: number, shade: T.ColorRepresentation, alpha: number) {
      if (used >= capacity || alpha <= 0.004) return;
      const [cos, sin] = [Math.cos(spin), Math.sin(spin)];
      tint.set(shade);
      for (let i = 0; i < 4; i++) {
        const a = (i === 1 || i === 2 ? 1 : -1) * w;
        const b = (i > 1 ? 1 : -1) * h;
        const [r, u] = [a * cos - b * sin, a * sin + b * cos];
        const at = used * 4 + i;
        position.setXYZ(at, x + right.x * r + up.x * u, y + right.y * r + up.y * u, z + right.z * r + up.z * u);
        color.setXYZW(at, tint.r, tint.g, tint.b, alpha);
      }
      used++;
    },
    commit() {
      mesh.visible = used > 0;
      geometry.setDrawRange(0, used * 6);
      position.needsUpdate = color.needsUpdate = true;
    },
  };
}
export type Billows = ReturnType<typeof billows>;

// Lang gezogene Haufenwolke: unten Schatten, oben Licht.
export function cloud(to: Billows, x: number, y: number, z: number, size: number, seed: number, lit: string, shade: string, alpha = 0.5) {
  for (let i = 0; i < 9; i++) {
    const at = (i / 8) * 2 - 1;
    const high = i % 2;
    const q = size * (0.5 + 0.3 * noise(seed + i)) * (1 - 0.45 * Math.abs(at));
    to.add(
      x + at * size * 1.5,
      y + (high ? 0.2 : -0.08) * size + (noise(seed + i + 50) - 0.5) * 0.16 * size,
      z + i * 0.02,
      q * 1.45,
      q * (high ? 0.72 : 0.5),
      0,
      high ? lit : shade,
      alpha,
    );
  }
}
