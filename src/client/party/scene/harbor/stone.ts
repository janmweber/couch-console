// Ebbe & Flut: Werkstoffe des Schatz-Hafens – graubrauner Naturstein, Pflaster, Putz und Dachziegel als gezeichnete Texturen samt
// Relief, dazu ein Baukasten für Flächen mit Texturkoordinaten.
import * as T from "three";
import { texture } from "../../../hunt/models.ts";
import { hash, type P3 } from "../craft.ts";

/* Gezeichnete Steine */

type Block = { x: number; y: number; w: number; h: number; seed: number };
type Course = {
  size: number;
  rows: number;
  wide: readonly [number, number]; // Breite der Steine in Pixeln
  gap: number;
  round: number;
  tones: readonly string[];
  grout: string;
  seed: number;
};
// Steine in versetzten Reihen. Die Reihen gehen am Rand nahtlos ineinander über.
function courses({ size, rows, wide, seed }: Course) {
  const blocks: Block[] = [];
  const h = size / rows;
  for (let r = 0; r < rows; r++) {
    const widths: number[] = [];
    for (let sum = 0, i = 0; sum < size - wide[0] * 0.6; i++) {
      const w = wide[0] + (wide[1] - wide[0]) * hash(seed + r * 31 + i * 1.7);
      widths.push(w);
      sum += w;
    }
    const fit = size / widths.reduce((a, b) => a + b, 0);
    let x = size * hash(seed + r * 5.3);
    widths.forEach((w, i) => {
      const block = { x: x % size, y: r * h, w: w * fit, h, seed: seed + r * 97 + i * 13 };
      blocks.push(block);
      if (block.x + block.w > size) blocks.push({ ...block, x: block.x - size });
      x += w * fit;
    });
  }
  return blocks;
}

// Farbe und Relief aus denselben Steinen, damit Fugen und Schatten zusammenpassen
function stones(course: Course, sharp: number) {
  const { size, gap, round, tones, grout } = course;
  const blocks = courses(course);
  const outline = (c: CanvasRenderingContext2D, { x, y, w, h, seed }: Block, inset: number) => {
    // Jede Kante sitzt ein wenig anders, sonst wirkt es wie Fliesen.
    const j = (n: number) => gap * 0.5 * (hash(seed + n) - 0.5);
    c.beginPath();
    c.roundRect(x + gap / 2 + inset + j(1), y + gap / 2 + inset + j(2), w - gap - 2 * inset + j(3), h - gap - 2 * inset + j(4), round * (0.7 + 0.6 * hash(seed + 5)));
  };
  const map = texture(size, (c) => {
    c.fillStyle = grout;
    c.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = i % 2 ? "#00000016" : "#ffffff18";
      c.fillRect(hash(i) * size, hash(i + 0.5) * size, 2 + 3 * hash(i + 0.2), 2);
    }
    for (const b of blocks) {
      c.save();
      outline(c, b, 0);
      c.fillStyle = tones[Math.floor(hash(b.seed) * tones.length)];
      c.fill();
      c.clip();
      // Von oben links beleuchtet, unten rechts etwas dunkler
      const light = c.createLinearGradient(b.x, b.y, b.x + b.w * 0.35, b.y + b.h);
      light.addColorStop(0, "#fffaf03a");
      light.addColorStop(0.45, "#fffaf000");
      light.addColorStop(1, "#2c241a48");
      c.fillStyle = light;
      c.fillRect(b.x, b.y, b.w, b.h);
      // Poren, Flecken und hier und da ein Riss
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 3 ? "#3d332420" : "#fffaf02a";
        c.beginPath();
        c.ellipse(b.x + b.w * hash(b.seed + i), b.y + b.h * hash(b.seed + i + 0.4), 2 + 9 * hash(b.seed + i + 0.7), 1.5 + 5 * hash(b.seed + i + 0.9), i, 0, 2 * Math.PI);
        c.fill();
      }
      if (hash(b.seed + 0.33) > 0.8) {
        c.strokeStyle = "#3d332470";
        c.lineWidth = 1.6;
        c.beginPath();
        const from = b.x + b.w * (0.25 + 0.5 * hash(b.seed + 2));
        c.moveTo(from, b.y);
        c.lineTo(from + b.w * 0.08, b.y + b.h * 0.4);
        c.lineTo(from - b.w * 0.04, b.y + b.h * 0.72);
        c.stroke();
      }
      c.restore();
      outline(c, b, 1.5);
      c.strokeStyle = "#2c241a52";
      c.lineWidth = 3;
      c.stroke();
    }
  });
  const bump = texture(size / 2, (c) => {
    c.scale(0.5, 0.5);
    c.fillStyle = "#1c1c1c";
    c.fillRect(0, 0, size, size);
    for (const b of blocks)
      for (const [inset, base] of [[0, 90], [2.5, 150], [6, 190]]) {
        const v = Math.round(base + 40 * hash(b.seed + 0.6));
        outline(c, b, inset);
        c.fillStyle = `rgb(${v} ${v} ${v})`;
        c.fill();
      }
  });
  bump.colorSpace = T.NoColorSpace;
  for (const t of [map, bump]) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = sharp;
  }
  return { map, bumpMap: bump };
}

// Dachziegel: Reihen aus halbrunden Pfannen, jede Reihe liegt über der nächsten
function tiles(sharp: number) {
  const rows = 6,
    across = 8;
  const map = texture(512, (c) => {
    const w = 512 / across,
      h = 512 / rows;
    c.fillStyle = "#7c2f16";
    c.fillRect(0, 0, 512, 512);
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < across; i++) {
        const seed = r * 17 + i;
        const x = i * w,
          y = r * h;
        const pan = c.createLinearGradient(x, 0, x + w, 0);
        const tone = ["#cf6a3c", "#c65c32", "#d97a48", "#bd5230"][Math.floor(hash(seed) * 4)];
        pan.addColorStop(0, "#8c3a1c");
        pan.addColorStop(0.3, tone);
        pan.addColorStop(0.5, "#eb9a68");
        pan.addColorStop(0.72, tone);
        pan.addColorStop(1, "#7f3218");
        c.fillStyle = pan;
        c.beginPath();
        c.moveTo(x + 2, y);
        c.lineTo(x + w - 2, y);
        c.lineTo(x + w - 2, y + h * 0.72);
        c.quadraticCurveTo(x + w / 2, y + h * 1.08, x + 2, y + h * 0.72);
        c.fill();
        const under = c.createLinearGradient(0, y, 0, y + h * 0.3);
        under.addColorStop(0, "#3a120688"); // Schatten der Reihe darüber
        under.addColorStop(1, "#3a120600");
        c.fillStyle = under;
        c.fillRect(x, y, w, h * 0.3);
      }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = sharp;
  return map;
}

// Kalkputz: fast weiß, damit die Farbe je Ecke wirkt, mit Kellenspuren, Flecken und Regenstreifen
function plaster(sharp: number) {
  const map = texture(512, (c) => {
    c.fillStyle = "#f6f2ea";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) {
      const [x, y, r] = [512 * hash(i), 512 * hash(i + 0.4), 24 + 70 * hash(i + 0.7)];
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const tone = i % 3 ? "#7d6a4e" : "#ffffff";
      g.addColorStop(0, tone + (i % 3 ? "1e" : "40"));
      g.addColorStop(1, tone + "00");
      c.fillStyle = g;
      c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    for (let i = 0; i < 420; i++) {
      c.strokeStyle = i % 2 ? "#6b5a4214" : "#ffffff2e";
      c.lineWidth = 2 + 3 * hash(i + 0.2);
      const [x, y, a] = [512 * hash(i + 3), 512 * hash(i + 3.6), 6 * hash(i + 0.9)];
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 14 * Math.cos(a), y + 14 * Math.sin(a), x + 26 * Math.cos(a + 0.5), y + 26 * Math.sin(a + 0.5));
      c.stroke();
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = sharp;
  return map;
}

// So viele Meter deckt eine Wiederholung ab.
export const span = { paving: 3.2, wall: 1.7, kerb: 2.6, roof: 1.05, plaster: 2.2 } as const;

export function createLooks(sharp: number) {
  const paving = stones(
    { size: 1024, rows: 11, wide: [70, 150], gap: 9, round: 18, tones: ["#a89d8b", "#998e7c", "#b4a996", "#8f8472", "#a39682", "#aca291"], grout: "#5b5245", seed: 3 },
    sharp,
  );
  const wall = stones(
    { size: 1024, rows: 5, wide: [200, 420], gap: 14, round: 16, tones: ["#b3a895", "#a29682", "#c0b5a2", "#968a76", "#ab9d86"], grout: "#3b342a", seed: 41 },
    sharp,
  );
  const kerb = stones({ size: 512, rows: 1, wide: [120, 190], gap: 9, round: 9, tones: ["#c4baa8", "#b5aa97", "#cfc5b4", "#aca08c"], grout: "#4d4538", seed: 77 }, sharp);
  return {
    paving: new T.MeshStandardMaterial({ ...paving, bumpScale: 1.8, roughness: 0.88 }),
    wall: new T.MeshStandardMaterial({ ...wall, bumpScale: 2.8, roughness: 0.86, vertexColors: true }),
    kerb: new T.MeshStandardMaterial({ ...kerb, bumpScale: 1.4, roughness: 0.78, vertexColors: true }),
    plaster: new T.MeshStandardMaterial({ map: plaster(sharp), roughness: 0.88, vertexColors: true }),
    roof: new T.MeshStandardMaterial({ map: tiles(sharp), roughness: 0.74, vertexColors: true, side: T.DoubleSide }),
  };
}
export type Looks = ReturnType<typeof createLooks>;

/* Flächen mit Texturkoordinaten */

// Sammelt Vierecke zu einer Geometrie. Ecken von vorn gesehen: unten links, unten rechts, oben rechts, oben links.
export function panels() {
  const position: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    color: number[] = [];
  const u = new T.Vector3(),
    v = new T.Vector3(),
    low = new T.Color(),
    high = new T.Color();
  type Corners = readonly [P3, P3, P3, P3];
  function face(corners: Corners, at: readonly (readonly [number, number])[], under: string, over: string) {
    const [a, b, , d] = corners;
    u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    v.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    u.cross(v).normalize();
    low.set(under);
    high.set(over);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      position.push(...corners[i]);
      normal.push(u.x, u.y, u.z);
      uv.push(...at[i]);
      const tint = i < 2 ? low : high;
      color.push(tint.r, tint.g, tint.b);
    }
  }
  const quad = (corners: Corners, [u0, u1, v0, v1]: readonly [number, number, number, number], under = "#ffffff", over = under) =>
    face(corners, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], under, over);
  const along = new T.Vector3(),
    up = new T.Vector3(),
    out = new T.Vector3();
  return {
    quad,
    // Schräge oder Wand, auf der die Textur unverzerrt entlang der Unterkante läuft. Oben darf sie spitz zulaufen.
    slope(corners: Corners, scale: number, under = "#ffffff", over = under) {
      const [a, b, , d] = corners;
      along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      up.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
      up.addScaledVector(along, -up.dot(along)).normalize();
      const uvOf = ([x, y, z]: P3): [number, number] => {
        out.set(x - a[0], y - a[1], z - a[2]);
        return [out.dot(along) / scale, out.dot(up) / scale];
      };
      face(corners, corners.map(uvOf), under, over);
    },
    // Vieleckiger Mantel, eine Seite zeigt genau zur Kamera (+z). Mit r1 = 0 wird daraus ein Dach.
    drum(x: number, z: number, sides: number, [r0, y0]: readonly [number, number], [r1, y1]: readonly [number, number], scale: number, under?: string, over?: string) {
      const edge = (i: number, r: number, y: number): P3 => {
        const a = ((i - 0.5) / sides) * 2 * Math.PI;
        return [x + Math.sin(a) * r, y, z + Math.cos(a) * r];
      };
      const chord = (2 * Math.sin(Math.PI / sides) * Math.max(r0, r1)) / scale,
        rise = Math.hypot(y1 - y0, r1 - r0) / scale;
      const steep = Math.abs(y1 - y0) > 0.6 * Math.abs(r1 - r0);
      const foot = steep && r1 ? y0 / scale : 0; // Steinreihen laufen über mehrere Trommeln durch
      for (let i = 0; i < sides; i++) quad([edge(i, r0, y0), edge(i + 1, r0, y0), edge(i + 1, r1, y1), edge(i, r1, y1)], [i * chord, (i + 1) * chord, foot, foot + rise], under, over);
    },
    build() {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
      geometry.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
      geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
      geometry.setAttribute("color", new T.Float32BufferAttribute(color, 3));
      return geometry;
    },
  };
}
export type Panels = ReturnType<typeof panels>;

// Legt die Mauertextur auf Körper aus dem Baukasten: Jedes Dreieck bekommt sie von der Seite, zu der es zeigt.
export function wrap(geometry: T.BufferGeometry, scale: number = span.wall) {
  const p = geometry.attributes.position;
  const uv = new Float32Array(p.count * 2);
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    const n = b.cross(c);
    const [nx, ny, nz] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    for (let k = i; k < i + 3; k++) {
      const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)];
      uv.set(ny > nx && ny > nz ? [x / scale, -z / scale] : nx > nz ? [z / scale, y / scale] : [x / scale, y / scale], k * 2);
    }
  }
  geometry.setAttribute("uv", new T.BufferAttribute(uv, 2));
  return geometry;
}
