// Augen auf!: Werkstatt für die Kulissen. Gemalte Oberflächen, Stoffe, Laub und weiche Kontaktschatten, alles aus Code.
// Was hier entsteht, gehört der Kulisse und wird mit ihr freigegeben (`drop` in scene.ts).
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Kit } from "../../hunt/models.ts";

type C = CanvasRenderingContext2D;
export type Random = () => number;

// Fester Zufall: Eine Kulisse sieht in jeder Runde gleich aus.
export function random(seed: number): Random {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Farbe heller (> 0) oder dunkler (< 0).
export function tone(color: string, by: number) {
  const c = new T.Color(color);
  return "#" + c.lerp(new T.Color(by > 0 ? "#ffffff" : "#2a1408"), Math.abs(by)).getHexString();
}

function paint(w: number, h: number, draw: (c: C) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}
export const painted = (w: number, h: number, draw: (c: C) => void) => new T.MeshLambertMaterial({ map: paint(w, h, draw) });
// Mit durchsichtigem Rand: Teppich, Teich, Lichtung.
export function cutout(w: number, h: number, draw: (c: C) => void) {
  const material = painted(w, h, draw);
  material.transparent = true;
  material.depthWrite = false;
  return material;
}

// Bemalte Fläche. `tile`: Kantenlänge des Musters in Metern, ohne Angabe füllt das Bild die Fläche einmal.
export function sheet(g: T.Object3D, m: T.Material, x: number, y: number, z: number, w: number, h: number, tile?: number, tileH = tile) {
  const geometry = new T.PlaneGeometry(w, h);
  if (tile) {
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, (uv.getY(i) * h) / tileH!);
  }
  const mesh = new T.Mesh(geometry, m);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}
export function floor(g: T.Object3D, m: T.Material, x: number, y: number, z: number, w: number, d: number, tile?: number) {
  const mesh = sheet(g, m, x, y, z, w, d, tile);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

// Eigene Form für `k.batch`, zählt danach zum selben Draw-Call wie der Rest.
const blank = new T.MeshBasicMaterial();
export function solid(g: T.Object3D, geometry: T.BufferGeometry, color: string, x = 0, y = 0, z = 0) {
  const mesh = new T.Mesh(geometry, blank);
  mesh.userData.tint = new T.Color(color);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}

// Hängender Stoff mit Falten. Der Ursprung liegt oben in der Mitte, `tie` rafft ihn auf halber Höhe zur Seite.
export function drape(w: number, h: number, folds: number, depth: number, tie = 0) {
  const geometry = new T.PlaneGeometry(w, h, Math.max(24, folds * 8), 14).translate(0, -h / 2, 0);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / w + 0.5;
    const v = -p.getY(i) / h;
    const angle = u * folds * Math.PI * 2;
    const deep = depth * (tie ? 1 : 0.25 + 0.75 * v);
    const pinch = tie ? Math.exp(-(((v - 0.62) / 0.2) ** 2)) : 0;
    p.setX(i, (u - 0.5) * w * (1 - 0.62 * pinch) + tie * w * 0.3 * pinch);
    p.setZ(i, deep * (Math.sin(angle) + 0.35 * Math.sin(angle * 0.5 + 1.3)));
    if (!tie) p.setY(i, p.getY(i) + 0.05 * h * v * Math.cos(angle));
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Laub: rundliche Büschel mit gemalten Blättern, alle einer Pflanzung in einem Mesh.
type Blob = [x: number, y: number, z: number, w: number, h: number, d: number];
const leafTile = 1.5;
export const leaves = (color: string) =>
  painted(512, 512, (c) => {
    const r = random(17);
    c.fillStyle = tone(color, -0.24);
    c.fillRect(0, 0, 512, 512);
    // Von dunkel nach hell geschichtet, an den Rändern der Kachel doppelt
    for (let i = 0; i < 1100; i++) {
      const x = r() * 512;
      const y = r() * 512;
      const size = 11 + r() * 8;
      const turn = r() * Math.PI * 2;
      c.fillStyle = tone(color, -0.17 + (i / 1100) * 0.24 + (r() - 0.5) * 0.12);
      for (const ox of [-512, 0, 512])
        for (const oy of [-512, 0, 512]) {
          if (Math.abs(x + ox - 256) > 280 || Math.abs(y + oy - 256) > 280) continue;
          c.save();
          c.translate(x + ox, y + oy);
          c.rotate(turn);
          c.beginPath();
          c.moveTo(-size, 0);
          c.quadraticCurveTo(0, -size * 0.85, size, 0);
          c.quadraticCurveTo(0, size * 0.85, -size, 0);
          c.fill();
          c.restore();
        }
    }
  });
export function canopy(g: T.Object3D, m: T.Material, blobs: readonly Blob[]) {
  const parts = blobs.map(([x, y, z, w, h, d], i) => {
    const part = new T.SphereGeometry(1, 20, 14);
    const uv = part.attributes.uv;
    for (let n = 0; n < uv.count; n++) uv.setXY(n, (uv.getX(n) * Math.PI * 2 * w) / leafTile + i * 0.37, (uv.getY(n) * Math.PI * h) / leafTile + i * 0.61);
    return part.scale(w, h, d).translate(x, y, z);
  });
  const mesh = new T.Mesh(mergeGeometries(parts), m);
  for (const part of parts) part.dispose();
  g.add(mesh);
  return mesh;
}
export function tree(k: Kit, g: T.Object3D, r: Random, x: number, y: number, z: number, trunk: number, size: number): Blob[] {
  k.tube(g, "#7a5034", x, y + trunk / 2, z, 0.17 * size, trunk, 0.1 * size, 8);
  for (const s of [-1, 1]) k.tube(g, "#7a5034", x + s * 0.2 * size, y + trunk * 0.95, z, 0.06 * size, 0.6 * size, 0.04 * size, 6).rotation.z = -s * 0.7;
  const top = y + trunk + 0.62 * size;
  const blobs: Blob[] = [[x, top, z, 0.72 * size, 0.66 * size, 0.55 * size]];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r() * 0.5;
    const s = size * (0.36 + 0.14 * r());
    blobs.push([x + 0.52 * size * Math.cos(a), top + 0.36 * size * Math.sin(a), z + 0.2 + 0.15 * r(), s, s * 0.88, s * 0.8]);
  }
  return blobs;
}

// Weicher dunkler Saum für Ecken und Standflächen, dort kommt kaum Himmelslicht hin.
export function gloom(color = "#3a1d12") {
  const make = (draw: (c: C) => void, opacity: number) =>
    new T.MeshBasicMaterial({ map: paint(128, 128, draw), transparent: true, opacity, depthWrite: false });
  const edge = make((c) => {
    const f = c.createLinearGradient(0, 0, 0, 128);
    f.addColorStop(0, color);
    f.addColorStop(0.35, color + "66");
    f.addColorStop(1, color + "00");
    c.fillStyle = f;
    c.fillRect(0, 0, 128, 128);
  }, 0.42);
  const spot = make((c) => {
    c.filter = "blur(13px)";
    c.fillStyle = color;
    c.fillRect(27, 27, 74, 74);
  }, 0.5);
  edge.map!.wrapT = T.ClampToEdgeWrapping;
  return {
    // Auf dem Boden vor einer Wand
    foot: (g: T.Object3D, x: number, z: number, w: number, d: number, y = 0.012) => floor(g, edge, x, y, z + d / 2, w, d),
    // An der Wand unter einer Kante
    under: (g: T.Object3D, x: number, y: number, z: number, w: number, h: number) => sheet(g, edge, x, y - h / 2, z, w, h),
    // Unter einem Möbel
    below: (g: T.Object3D, x: number, z: number, w: number, d: number, y = 0.014) => floor(g, spot, x, y, z, w * 1.5, d * 1.5),
  };
}

export const pick = <V>(r: Random, list: readonly V[]) => list[Math.floor(r() * list.length)];

// ---------- Oberflächen ----------

// Dielen in Blickrichtung mit Maserung und versetzten Stößen, 4 × 4 m.
export const planks = (colors: readonly string[]) =>
  painted(1024, 1024, (c) => {
    const r = random(5);
    const w = 1024 / 9;
    for (let i = 0; i < 9; i++) {
      const cut = r() * 1024;
      for (const [from, to] of [[0, cut], [cut, 1024]]) {
        c.fillStyle = tone(colors[i % colors.length], (r() - 0.5) * 0.1);
        c.fillRect(i * w, from, w + 1, to - from);
      }
      for (let n = 0; n < 16; n++) {
        const x = i * w + 6 + r() * (w - 12);
        c.strokeStyle = r() < 0.6 ? "#6b371a22" : "#ffe2b81c";
        c.lineWidth = 1 + r() * 3;
        c.beginPath();
        for (let y = 0; y <= 1024; y += 64) c.lineTo(x + 4 * Math.sin((y / 1024) * Math.PI * 4 + n), y);
        c.stroke();
      }
      for (let n = 0; n < 2; n++) {
        const x = i * w + w * (0.3 + 0.4 * r());
        const y = r() * 1024;
        c.strokeStyle = "#6b371a38";
        c.lineWidth = 2.5;
        for (const s of [4, 9, 15]) {
          c.beginPath();
          c.ellipse(x, y, s * 0.7, s * 1.7, 0, 0, 7);
          c.stroke();
        }
      }
      c.fillStyle = "#5a2c14b0";
      c.fillRect(i * w, 0, 4, 1024);
      c.fillRect(i * w, cut - 2, w, 4);
      c.fillStyle = "#ffe6c03c";
      c.fillRect(i * w + 4, 0, 3, 1024);
    }
  });

// Tapete mit Streifen und kleinem Zweig, 1,2 × 1,2 m.
export const paper = (base: string) =>
  painted(512, 512, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2; i++) {
      c.fillStyle = tone(base, 0.09);
      c.fillRect(i * 256, 0, 128, 512);
      c.fillStyle = tone(base, -0.07);
      c.fillRect(i * 256 + 134, 0, 4, 512);
      c.fillRect(i * 256 + 246, 0, 4, 512);
      for (let n = 0; n < 2; n++) {
        c.save();
        c.translate(i * 256 + 64, 128 + n * 256 + i * 128);
        c.fillStyle = tone(base, -0.1);
        for (let a = 0; a < 6; a++) {
          c.rotate(Math.PI / 3);
          c.beginPath();
          c.ellipse(0, -21, 8, 17, 0, 0, 7);
          c.fill();
        }
        c.fillStyle = tone(base, 0.35);
        c.beginPath();
        c.arc(0, 0, 7, 0, 7);
        c.fill();
        c.restore();
      }
    }
  });

// Putz mit leichten Wolken und ein paar freiliegenden Ziegeln, 4 × 4 m.
export const plaster = (base: string, brick: string, seed: number) =>
  painted(1024, 1024, (c) => {
    const r = random(seed);
    c.fillStyle = base;
    c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 260; i++) {
      c.fillStyle = tone(base, r() < 0.5 ? 0.25 : -0.12) + "16";
      c.beginPath();
      c.ellipse(120 + r() * 784, 120 + r() * 784, 30 + r() * 80, 20 + r() * 50, r() * 3, 0, 7);
      c.fill();
    }
    for (let n = 0; n < 4; n++) {
      const x = 90 + r() * 740;
      const y = 90 + n * 230 + r() * 80;
      for (let row = 0; row < 3; row++)
        for (let i = 0; i < 2 + (row % 2); i++) {
          c.fillStyle = tone(brick, (r() - 0.5) * 0.2) + "b0";
          c.beginPath();
          c.roundRect(x + i * 62 - (row % 2) * 30, y + row * 30, 56, 25, 5);
          c.fill();
        }
    }
  });

function stone(c: C, x: number, y: number, w: number, h: number, color: string) {
  c.fillStyle = tone(color, -0.2);
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(w, h) * 0.34);
  c.fill();
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x + 1, y + 1, w - 4, h - 5, Math.min(w, h) * 0.34);
  c.fill();
  c.fillStyle = tone(color, 0.18) + "90";
  c.beginPath();
  c.roundRect(x + w * 0.14, y + h * 0.13, w * 0.58, h * 0.3, h * 0.15);
  c.fill();
}
// Kopfsteinpflaster, 3 × 3 m.
export const cobbles = (joint: string, colors: readonly string[]) =>
  painted(1024, 1024, (c) => {
    const r = random(8);
    c.fillStyle = joint;
    c.fillRect(0, 0, 1024, 1024);
    const rows = 12;
    const h = 1024 / rows;
    for (let row = 0; row < rows; row++) {
      const cuts = [0];
      while (cuts.at(-1)! < 1024 - 150) cuts.push(cuts.at(-1)! + 84 + r() * 44);
      cuts.push(1024);
      const shift = r() * 1024;
      for (let i = 0; i + 1 < cuts.length; i++) {
        const color = tone(pick(r, colors), (r() - 0.5) * 0.1);
        const x = (cuts[i] + shift) % 1024;
        const w = cuts[i + 1] - cuts[i];
        for (const at of x + w > 1024 ? [x, x - 1024] : [x]) stone(c, at + 4, row * h + 4, w - 7, h - 7, color);
      }
    }
  });
// Rund aus Steinringen in der Platzmitte. Die Ringe folgen der Ellipse, damit die Steine nicht verzerrt sind.
export const rosette = (rx: number, rz: number, joint: string, colors: readonly string[]) => {
  const s = 230;
  return cutout(Math.round(rx * 2 * s), Math.round(rz * 2 * s), (c) => {
    const r = random(21);
    c.translate(rx * s, rz * s);
    c.fillStyle = joint;
    c.beginPath();
    c.ellipse(0, 0, rx * s, rz * s, 0, 0, 7);
    c.fill();
    const step = 0.27;
    let n = 0;
    for (; rz - (n + 1) * step > 0.12; n++) {
      const a = (rx - (n + 0.5) * step) * s;
      const b = (rz - (n + 0.5) * step) * s;
      const ring = n === 0 || n === 3 ? 1 : 0;
      let t = r() * 0.1;
      const end = t + Math.PI * 2;
      while (t < end - 0.01) {
        const speed = Math.hypot(a * Math.sin(t), b * Math.cos(t));
        const len = s * (0.29 + 0.1 * r());
        const dt = Math.min(len / speed, end - t);
        const m = t + dt / 2;
        const w = Math.hypot(a * Math.sin(m), b * Math.cos(m)) * dt;
        c.save();
        c.translate(a * Math.cos(m), b * Math.sin(m));
        c.rotate(Math.atan2(b * Math.cos(m), -a * Math.sin(m)));
        const color = tone(pick(r, colors), (r() - 0.5) * 0.06 - ring * 0.14);
        if (w > 14) {
          c.fillStyle = tone(color, -0.14);
          c.beginPath();
          c.roundRect(-w / 2 + 2, (-step * s) / 2 + 2, w - 4, step * s - 4, 12);
          c.fill();
          c.fillStyle = color;
          c.beginPath();
          c.roundRect(-w / 2 + 4, (-step * s) / 2 + 4, w - 8, step * s - 9, 12);
          c.fill();
        }
        c.restore();
        t += dt;
      }
    }
    // Der Rest in der Mitte ist eine schmale Linse, darin eine gerade Reihe.
    const a = (rx - n * step) * s;
    const b = (rz - n * step) * s;
    c.beginPath();
    c.ellipse(0, 0, a - 3, b - 3, 0, 0, 7);
    c.clip();
    for (let x = -a; x < a; x += 84) {
      c.fillStyle = tone(pick(r, colors), (r() - 0.5) * 0.06);
      c.beginPath();
      c.roundRect(x + 3, -b, 78, b * 2, 12);
      c.fill();
    }
  });
};

// Gemähte Wiese mit Halmen, 3 × 3 m, eine helle und eine dunklere Bahn.
export const grass = (base: string) =>
  painted(1024, 1024, (c) => {
    const r = random(3);
    c.fillStyle = base;
    c.fillRect(0, 0, 1024, 1024);
    c.fillStyle = tone(base, 0.14);
    c.fillRect(0, 0, 512, 1024);
    c.lineCap = "round";
    for (let i = 0; i < 5200; i++) {
      const x = r() * 1024;
      const y = r() * 1024;
      const bright = x < 512 ? 0.14 : 0;
      c.strokeStyle = tone(base, bright + (r() - 0.55) * 0.34);
      c.lineWidth = 2 + r() * 2.5;
      const dx = (r() - 0.5) * 12;
      const dy = -10 - r() * 18;
      for (const at of y < 30 ? [y, y + 1024] : [y]) {
        c.beginPath();
        c.moveTo(x, at);
        c.quadraticCurveTo(x + dx * 0.3, at + dy * 0.6, x + dx, at + dy);
        c.stroke();
      }
    }
  });
// Kurz getretene, helle Lichtung mit ausgefranstem Rand.
export const clearing = (color: string) =>
  cutout(1536, 720, (c) => {
    const r = random(12);
    c.translate(768, 360);
    c.filter = "blur(14px)";
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(0, 0, 690, 300, 0, 0, 7);
    c.fill();
    c.filter = "none";
    c.lineCap = "round";
    for (let i = 0; i < 2600; i++) {
      const a = r() * Math.PI * 2;
      const at = Math.sqrt(r()) * 1.03;
      const x = Math.cos(a) * 700 * at;
      const y = Math.sin(a) * 310 * at;
      c.strokeStyle = tone(color, (r() - 0.5) * 0.22) + "b0";
      c.lineWidth = 2 + r() * 2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 8, y - 7 - r() * 11);
      c.stroke();
    }
  });
// Teich mit Sandufer, Tiefe und Lichtkringeln.
export const pond = () =>
  cutout(1280, 1280, (c) => {
    const r = random(31);
    const wobble = [0, 1, 2, 3].map(() => r() * 6);
    const shore = (size: number) => {
      c.beginPath();
      for (let i = 0; i <= 90; i++) {
        const a = (i / 90) * Math.PI * 2;
        const d = size * (1 + 0.022 * Math.sin(a * 3 + wobble[0]) + 0.014 * Math.sin(a * 5 + wobble[1]));
        c.lineTo(640 + d * Math.cos(a), 640 + d * Math.sin(a));
      }
      c.closePath();
    };
    c.fillStyle = "#cdb987";
    shore(612);
    c.fill();
    c.fillStyle = "#ecdcae";
    shore(602);
    c.fill();
    for (let i = 0; i < 420; i++) {
      const a = r() * 6.3;
      const d = 555 + r() * 42;
      c.fillStyle = pick(r, ["#d3bf8c", "#f7ebc6", "#c2b394"]);
      c.beginPath();
      c.ellipse(640 + d * Math.cos(a), 640 + d * Math.sin(a), 3 + r() * 6, 3 + r() * 4, 0, 0, 7);
      c.fill();
    }
    c.fillStyle = "#b9a673";
    shore(552);
    c.fill();
    const deep = c.createRadialGradient(640, 600, 80, 640, 640, 555);
    deep.addColorStop(0, "#2f9ccd");
    deep.addColorStop(0.7, "#4bb4dd");
    deep.addColorStop(1, "#8fd6e6");
    c.fillStyle = deep;
    shore(541);
    c.fill();
    c.save();
    shore(536);
    c.clip();
    c.lineCap = "round";
    for (let i = 0; i < 70; i++) {
      const y = 130 + r() * 1020;
      const x = 120 + r() * 1040;
      const w = 30 + r() * 85;
      c.strokeStyle = r() < 0.65 ? "#c9f1fa66" : "#1f86b83c";
      c.lineWidth = 4 + r() * 4;
      c.beginPath();
      c.moveTo(x - w, y);
      c.quadraticCurveTo(x - w / 2, y - 13, x, y);
      c.quadraticCurveTo(x + w / 2, y + 13, x + w, y);
      c.stroke();
    }
    c.restore();
  });

// Teppich mit Bordüre und Fransen. Die Mitte bleibt ruhig, dort sitzen die Tiere.
export const rug = (w: number, d: number) => {
  const s = 180;
  return cutout(w * s, d * s, (c) => {
    const W = w * s;
    const D = d * s;
    c.lineWidth = 5;
    for (let y = 26; y < D - 20; y += 13) {
      c.strokeStyle = y % 2 ? "#f6e7c4" : "#e6d2a4";
      for (const x of [4, W - 44]) {
        c.beginPath();
        c.moveTo(x, y + 3);
        c.lineTo(x + 40, y);
        c.stroke();
      }
    }
    const field = (inset: number, color: string, radius: number) => {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(40 + inset, 14 + inset, W - 80 - 2 * inset, D - 28 - 2 * inset, radius);
      c.fill();
    };
    field(0, "#b9714a", 34);
    field(9, "#d99a5b", 28);
    field(62, "#b9714a", 20);
    field(68, "#f3e2bd", 18);
    field(84, "#e2bd86", 14);
    field(89, "#f1dfb8", 12);
    const lozenge = (x: number, y: number, size: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x, y - size);
      c.lineTo(x + size, y);
      c.lineTo(x, y + size);
      c.lineTo(x - size, y);
      c.fill();
    };
    const across = Math.round((W - 200) / 52);
    for (let i = 0; i <= across; i++)
      for (const y of [48, D - 48]) {
        const x = 100 + (i * (W - 200)) / across;
        lozenge(x, y, 17, "#f3e2bd");
        lozenge(x, y, 9, "#b9714a");
      }
    const down = Math.round((D - 180) / 52);
    for (let i = 1; i < down; i++)
      for (const x of [74, W - 74]) {
        const y = 90 + (i * (D - 180)) / down;
        lozenge(x, y, 17, "#f3e2bd");
        lozenge(x, y, 9, "#b9714a");
      }
    for (let y = 150, row = 0; y < D - 130; y += 62, row++)
      for (let x = 190 + (row % 2) * 62; x < W - 170; x += 124) lozenge(x, y, 13, "#e9d3a5");
    // Webstruktur
    c.fillStyle = "#7a4a2a0d";
    for (let y = 16; y < D - 16; y += 5) c.fillRect(40, y, W - 80, 2);
  });
};

// Dachziegel, 1 × 1 m.
export const tiles = (color: string) =>
  painted(256, 256, (c) => {
    const r = random(4);
    c.fillStyle = tone(color, -0.25);
    c.fillRect(0, 0, 256, 256);
    for (let row = 3; row >= 0; row--)
      for (let i = -1; i < 5; i++) {
        c.fillStyle = tone(color, (r() - 0.5) * 0.16);
        c.beginPath();
        c.roundRect(i * 64 + (row % 2) * 32 + 2, row * 64 - 20, 60, 78, [0, 0, 26, 26]);
        c.fill();
      }
  });

// Gestreifter Stoff, zwei Bahnen je Kachel.
export const stripes = (a: string, b: string) =>
  painted(256, 64, (c) => {
    c.fillStyle = a;
    c.fillRect(0, 0, 128, 64);
    c.fillStyle = b;
    c.fillRect(128, 0, 128, 64);
    c.fillStyle = "#5a2c1410";
    for (const x of [0, 128]) for (const dx of [0, 10, 114, 124]) c.fillRect(x + dx, 0, 4, 64);
  });
// Hängende Stoffbahn mit Muster, `tile` in Metern.
export function hang(g: T.Object3D, m: T.Material, x: number, y: number, z: number, w: number, h: number, folds: number, depth: number, tile: number) {
  const cloth = drape(w, h, folds, depth);
  const uv = cloth.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tile, ((uv.getY(i) - 1) * h) / tile);
  const mesh = new T.Mesh(cloth, m);
  mesh.position.set(x, y, z);
  g.add(mesh);
  return mesh;
}

// Karostoff, zwei Karos je Kachel und Richtung.
export const checks = (a: string, b: string) =>
  painted(128, 128, (c) => {
    c.fillStyle = b;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = a;
    c.fillRect(0, 0, 64, 64);
    c.fillRect(64, 64, 64, 64);
    c.fillStyle = "#7a1d1410";
    for (let i = 0; i < 128; i += 8) {
      c.fillRect(i, 0, 3, 128);
      c.fillRect(0, i, 128, 3);
    }
  });

// Himmel mit Wolken, Dunst und fernem Horizont. Unbeleuchtet, steht hinter allem.
export function sky(g: T.Object3D, top: string, low: string, ridge: readonly string[], seed: number) {
  const map = paint(2048, 512, (c) => {
    const r = random(seed);
    const f = c.createLinearGradient(0, 0, 0, 380);
    f.addColorStop(0, top);
    f.addColorStop(1, low);
    c.fillStyle = f;
    c.fillRect(0, 0, 2048, 512);
    for (let i = 0; i < 7; i++) {
      const x = 60 + i * 300 + r() * 130;
      const y = 90 + r() * 130;
      const s = 0.6 + r() * 0.5;
      for (const [color, dy] of [["#d9ecf8", 6], ["#f5fbff", 0]] as const) {
        c.fillStyle = color;
        c.beginPath();
        for (const [dx, up, size] of [[-62, 0, 22], [-30, 15, 32], [10, 22, 38], [48, 8, 28], [78, 0, 17]]) {
          c.moveTo(x + dx * s + size * s, y - up * s + dy);
          c.arc(x + dx * s, y - up * s + dy, size * s, 0, 7);
        }
        c.rect(x - 62 * s, y - 2 + dy, 140 * s, 20 * s);
        c.fill();
      }
    }
    ridge.forEach((color, n) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, 512);
      for (let x = 0; x <= 2048; x += 16)
        c.lineTo(x, 292 + n * 34 - 26 * Math.sin(x / (150 - n * 25) + n * 2 + seed) - 11 * Math.sin(x / 57 + n));
      c.lineTo(2048, 512);
      c.fill();
    });
  });
  return sheet(g, new T.MeshBasicMaterial({ map, toneMapped: false }), 0, 4, -18, 44, 11);
}
