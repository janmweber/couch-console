// Ebbe & Flut: die Felder als Platten mit Sockelring und vertiefter Mitte, dazu Pfeile und Trittsteine am Boden. Jedes
// Brett hat seine Form: Muschelrand am Strand, sechseckige Basaltsäule mit Glutrissen am Vulkan, Fassdeckel mit
// Messingnieten im Hafen.
import * as T from "three";
import type { BoardId, FieldKind, PartyField } from "../../../shared/party.ts";
import { texture } from "../../hunt/models.ts";
import { fieldLooks, shellEdge, type FieldLook } from "../parts.tsx";
import { chunk } from "./craft.ts";

// Pfeil auf dem Weg von `a` nach `b`, s: Meter ab der Mitte von `a`
export type Mark = { a: PartyField; b: PartyField; s: number; x: number; z: number; dx: number; dz: number };
export type Floor = { y: number; tilt: number; tone: string };
export type Pebble = { x: number; y: number; z: number; s: number };

// Pfeile zwischen den Feldern zeigen die Laufrichtung, auf langen Strecken mehrere hintereinander.
export const marksOf = (fields: ReadonlyMap<string, PartyField>, radius = 0.9): Mark[] =>
  [...fields.values()].flatMap((a) =>
    a.next.flatMap((to) => {
      const b = fields.get(to)!;
      const long = Math.hypot(b.x - a.x, b.z - a.z),
        free = long - 2 * radius,
        count = free > 1.1 ? 2 : 1;
      const dx = (b.x - a.x) / long,
        dz = (b.z - a.z) / long;
      return Array.from({ length: count }, (_, i) => {
        const s = radius + (free * (i + 0.5)) / count;
        return { a, b, s, x: a.x + dx * s, z: a.z + dz * s, dx, dz };
      });
    }),
  );

// Feste Zufallszahlen von 0 bis 1, damit jede Platte gleich aussieht
const noise = (i: number) => {
  const v = Math.sin(i * 12.9898) * 43758.5453;
  return v - Math.floor(v);
};

// Oberfläche unter dem Zeichen: Sand und Muschelrippen, Basalt mit Glutrissen oder Holzplanken
const grounds: Record<BoardId, (c: CanvasRenderingContext2D) => void> = {
  island(c) {
    c.lineWidth = 10;
    c.strokeStyle = "#ffffff24";
    for (let i = -5; i <= 5; i++) {
      const a = -Math.PI / 2 + i * 0.24;
      c.beginPath();
      c.moveTo(256, 500);
      c.quadraticCurveTo(256 + 200 * Math.cos(a), 280, 256 + 520 * Math.cos(a), 500 + 520 * Math.sin(a));
      c.stroke();
    }
    for (let i = 0; i < 700; i++) {
      c.fillStyle = i % 3 ? "#fff0c866" : "#6b4a1a40";
      c.fillRect(512 * noise(i), 512 * noise(i + 0.5), 5, 5);
    }
  },
  volcano(c) {
    for (let i = 0; i < 420; i++) {
      c.fillStyle = i % 4 ? "#00000038" : "#ffffff1f";
      c.beginPath();
      c.arc(512 * noise(i), 512 * noise(i + 0.5), 3 + 7 * noise(i + 0.25), 0, 2 * Math.PI);
      c.fill();
    }
    // Risse vom Rand her, sie enden vor dem Zeichen
    c.lineJoin = c.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 2 * Math.PI + 0.45;
      c.beginPath();
      for (let j = 0; j < 4; j++) {
        const r = 256 - j * 27,
          b = a + (noise(i * 7 + j) - 0.5) * 0.34;
        c.lineTo(256 + r * Math.cos(b), 256 + r * Math.sin(b));
      }
      for (const [width, tone] of [[18, "#1a0c0a99"], [7, "#ffb23a"]] as const) {
        c.lineWidth = width;
        c.strokeStyle = tone;
        c.stroke();
      }
    }
  },
  harbor(c) {
    for (let x = 56; x < 512; x += 100) {
      c.fillStyle = "#00000052";
      c.fillRect(x, 0, 8, 512);
      c.fillStyle = "#ffffff30";
      c.fillRect(x + 8, 0, 4, 512);
    }
    c.lineWidth = 4;
    c.strokeStyle = "#0000002e";
    for (let i = 0; i < 40; i++) {
      const x = 512 * noise(i),
        y = 512 * noise(i + 0.5);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 9, y + 34, x, y + 40 + 60 * noise(i + 0.25));
      c.stroke();
    }
  },
};

function face({ color, ink = "#fffdf5", text, path }: FieldLook, board: BoardId, sharp: number) {
  const map = texture(512, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = color; // satter anlegen: Sonne und ACES hellen auf
    c.globalCompositeOperation = "multiply";
    c.globalAlpha = 0.45;
    c.fillRect(0, 0, 512, 512);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
    grounds[board](c);
    const light = c.createRadialGradient(200, 170, 20, 256, 256, 270);
    light.addColorStop(0, "#ffffff40");
    light.addColorStop(0.55, "#ffffff00");
    light.addColorStop(0.86, "#00000008");
    light.addColorStop(1, "#00000055"); // Schatten des Rings in der Vertiefung
    c.fillStyle = light;
    c.fillRect(0, 0, 512, 512);
    c.lineWidth = 7;
    c.strokeStyle = "#ffffff4d";
    c.beginPath();
    // Innerer Zierring, am Vulkan sechseckig wie die Platte
    if (board === "volcano") for (let i = 0; i < 6; i++) c.lineTo(256 + 214 * Math.cos((i * Math.PI) / 3), 256 + 214 * Math.sin((i * Math.PI) / 3));
    else c.arc(256, 256, 208, 0, 2 * Math.PI);
    c.closePath();
    c.stroke();
    // Zeichen mit weichem Schatten, wie eingelegt
    c.shadowColor = "#00000066";
    c.shadowBlur = 8;
    c.shadowOffsetY = 7;
    c.fillStyle = c.strokeStyle = ink;
    if (path) {
      const s = 3.9;
      c.save();
      c.translate(256 - 50 * s, 256 - 51 * s);
      c.scale(s, s);
      c.lineWidth = text ? 7 : 9.5;
      c.lineCap = c.lineJoin = "round";
      c.stroke(new Path2D(path));
      c.restore();
    }
    if (text) {
      // Mit Kranz darum bleibt für das Zeichen weniger Platz.
      c.font = `900 ${path ? 170 : text.length > 1 ? 216 : 318}px system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 256, path ? 266 : 274);
    }
  });
  map.anisotropy = sharp;
  return map;
}

// size: Maßstab der Platten, rim: Breite des hellen Rands, turn: Drehung der Zeichen zur Kamera, arrow: Maßstab der Pfeile
export type Plates = { size: number; rim: number; turn: number; arrow: number };
const usual: Plates = { size: 1, rim: 0.184, turn: 0, arrow: 0.92 };

type Options = {
  board: BoardId; // bestimmt Farben und Zeichen der Platten
  hoop?: string; // schmaler Metallreif innen am Sockel
  plates?: Plates;
  fields: readonly PartyField[];
  marks: readonly Mark[];
  floor: (mark: Mark) => Floor;
  rim: (field: PartyField) => string; // Farbe des Sockelrings
  pebbles: readonly Pebble[];
  toy: T.Material;
  sharp: number;
};

export function createFields({ board, hoop, plates = usual, fields, marks, floor, rim, pebbles, toy, sharp }: Options) {
  const root = new T.Group();
  const instanced: T.InstancedMesh[] = [];
  const matrix = new T.Matrix4(),
    spin = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    at = new T.Vector3(),
    size = new T.Vector3(),
    tint = new T.Color();
  function many(geometry: T.BufferGeometry, material: T.Material, count: number, cast: boolean) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    instanced.push(mesh);
    root.add(mesh);
    return mesh;
  }

  // Ring: außen hoch, runde Kante, innen in die Vertiefung. Oberkante = Standhöhe der Figuren.
  const slim = plates.rim / usual.rim;
  const sides = { island: 96, volcano: 6, harbor: 56 }[board];
  // Sechsecke zeigen mit zwei Ecken nach links und rechts, wie Deckfläche und Reif.
  const corner = board === "volcano" ? Math.PI / 2 : 0;
  const ring = new T.LatheGeometry(
    [[0.9, -0.2], [0.892, -0.075], [0.876, -0.036], [0.846, -0.01], [0.81, 0], [0.758, 0], [0.732, -0.01], [0.716, -0.05]].map(([r, y]) => new T.Vector2(0.9 - (0.9 - r) * slim, y)),
    sides,
  ).rotateY(corner);
  if (board === "island") {
    // Nur die Außenkante wellt sich, die Vertiefung bleibt rund.
    const points = ring.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i),
        z = points.getZ(i);
      const out = Math.min(1, Math.max(0, (Math.hypot(x, z) - 0.74) / 0.12));
      const k = 1 + out * (shellEdge(Math.atan2(z, x)) - 1);
      points.setXYZ(i, x * k, points.getY(i), z * k);
    }
    ring.computeVertexNormals();
  }
  const rims = many(ring, new T.MeshStandardMaterial({ roughness: 0.62, flatShading: board === "volcano" }), fields.length, true);
  size.setScalar(plates.size);
  fields.forEach((f, i) => {
    rims.setMatrixAt(i, matrix.compose(at.set(f.x, f.y, f.z), spin, size));
    rims.setColorAt(i, tint.set(rim(f)));
  });

  const disc = new T.CircleGeometry(0.9 - 0.165 * slim, board === "volcano" ? 6 : 48).rotateX(-Math.PI / 2).rotateY(plates.turn);
  if (hoop) {
    const band = new T.TorusGeometry(0.9 - 0.15 * slim, 0.028, 8, board === "volcano" ? 6 : 56).rotateX(-Math.PI / 2);
    const metal = many(band, new T.MeshStandardMaterial({ color: hoop, metalness: 0.65, roughness: 0.32 }), fields.length, false);
    fields.forEach((f, i) => metal.setMatrixAt(i, matrix.compose(at.set(f.x, f.y - 0.006, f.z), spin, size)));
  }
  for (const [kind, look] of Object.entries(fieldLooks[board]) as [FieldKind, FieldLook][]) {
    const own = fields.filter((f) => f.kind === kind);
    if (!own.length) continue;
    const mesh = many(disc, new T.MeshStandardMaterial({ map: face(look, board, sharp), roughness: 0.46 }), own.length, false);
    own.forEach((f, i) => mesh.setMatrixAt(i, matrix.compose(at.set(f.x, f.y - 0.032, f.z), spin, size)));
  }

  if (board === "harbor") {
    const count = 8;
    const nails = many(new T.SphereGeometry(0.045, 10, 8), new T.MeshStandardMaterial({ color: "#ffcf5c", metalness: 0.6, roughness: 0.3 }), fields.length * count, false);
    const out = (0.9 - 0.07 * slim) * plates.size;
    fields.forEach((f, i) => {
      for (let j = 0; j < count; j++) {
        const a = ((j + 0.5) / count) * 2 * Math.PI;
        nails.setMatrixAt(i * count + j, matrix.compose(at.set(f.x + out * Math.cos(a), f.y - 0.008, f.z + out * Math.sin(a)), spin, size.setScalar(plates.size)));
      }
    });
    size.setScalar(plates.size);
  }

  // Spitze zeigt nach −z
  const tip = new T.Shape([[0, 0.19], [0.21, -0.04], [0.21, -0.17], [0, 0.05], [-0.21, -0.17], [-0.21, -0.04]].map(([x, y]) => new T.Vector2(x, y)));
  const arrow = new T.ExtrudeGeometry(tip, { depth: 0.02, bevelSize: 0.018, bevelThickness: 0.014, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  const arrows = many(arrow, new T.MeshStandardMaterial({ roughness: 0.6 }), marks.length, false);
  const lean = new T.Quaternion(),
    right = new T.Vector3(1, 0, 0);
  marks.forEach((m, i) => {
    const { y, tilt, tone } = floor(m);
    spin.setFromAxisAngle(up, Math.atan2(-m.dx, -m.dz)).multiply(lean.setFromAxisAngle(right, tilt));
    arrows.setMatrixAt(i, matrix.compose(at.set(m.x, y + 0.008, m.z), spin, size.setScalar(plates.arrow)));
    arrows.setColorAt(i, tint.set(tone));
  });
  if (!pebbles.length) return { root, dispose: () => instanced.forEach((m) => m.dispose()) };
  const trail = many(chunk(2, 1, 0.3), toy, pebbles.length, true);
  trail.geometry.setAttribute("color", new T.BufferAttribute(new Float32Array(trail.geometry.attributes.position.count * 3).fill(1), 3));
  pebbles.forEach((p, i) => {
    spin.setFromAxisAngle(up, i * 1.7);
    trail.setMatrixAt(i, matrix.compose(at.set(p.x, p.y + 0.01, p.z), spin, size.set(p.s, p.s * 0.6, p.s)));
    trail.setColorAt(i, tint.set(i % 3 ? "#e9d3aa" : "#cdb592"));
  });
  return { root, dispose: () => instanced.forEach((m) => m.dispose()) };
}
