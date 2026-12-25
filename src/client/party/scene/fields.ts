// Ebbe & Flut: die 34 Felder als Münzplatten mit Sockelring und vertiefter Mitte, dazu Pfeile und Trittsteine am Boden.
import * as T from "three";
import { board, fieldOf, isBridge, isSand, type FieldKind } from "../../../shared/party.ts";
import { texture } from "../../hunt/models.ts";
import { groundOf } from "../motion.ts";
import { fieldLooks } from "../parts.tsx";
import { deckAt, half } from "./buildings.ts";
import { chunk, hash } from "./craft.ts";
import { heightAt } from "./terrain.ts";

const fields = [...board.values()];
const links = fields.flatMap((f) => f.next.map((to) => [f, fieldOf(to)] as const));

function face(kind: FieldKind, sharp: number) {
  const { color, text, path } = fieldLooks[kind];
  const map = texture(512, (c) => {
    c.fillStyle = color;
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = color; // satter anlegen: Sonne und ACES hellen auf
    c.globalCompositeOperation = "multiply";
    c.globalAlpha = 0.45;
    c.fillRect(0, 0, 512, 512);
    c.globalCompositeOperation = "source-over";
    c.globalAlpha = 1;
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
    c.arc(256, 256, 208, 0, 2 * Math.PI);
    c.stroke();
    // Zeichen mit weichem Schatten, wie eingelegt
    c.shadowColor = "#00000066";
    c.shadowBlur = 8;
    c.shadowOffsetY = 7;
    c.fillStyle = c.strokeStyle = "#fffdf5";
    if (text) {
      c.font = `900 ${text.length > 1 ? 216 : 318}px system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 256, 274);
    } else {
      const s = 3.9;
      c.translate(256 - 50 * s, 256 - 51 * s);
      c.scale(s, s);
      c.lineWidth = 9.5;
      c.lineCap = c.lineJoin = "round";
      c.stroke(new Path2D(path));
    }
  });
  map.anisotropy = sharp;
  return map;
}

export function createFields(toy: T.Material, sharp: number) {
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
  const ring = new T.LatheGeometry(
    [[0.9, -0.2], [0.892, -0.075], [0.876, -0.036], [0.846, -0.01], [0.81, 0], [0.758, 0], [0.732, -0.01], [0.716, -0.05]].map(([r, y]) => new T.Vector2(r, y)),
    56,
  );
  const stone = new T.MeshStandardMaterial({ color: "#f6e3bd", roughness: 0.62 });
  const rims = many(ring, stone, fields.length, true);
  size.setScalar(1);
  fields.forEach((f, i) => rims.setMatrixAt(i, matrix.compose(at.set(f.x, groundOf(f.id), f.z), spin, size)));

  const disc = new T.CircleGeometry(0.735, 48).rotateX(-Math.PI / 2);
  for (const kind of Object.keys(fieldLooks) as FieldKind[]) {
    const own = fields.filter((f) => f.kind === kind);
    const mesh = many(disc, new T.MeshStandardMaterial({ map: face(kind, sharp), roughness: 0.46 }), own.length, false);
    own.forEach((f, i) => mesh.setMatrixAt(i, matrix.compose(at.set(f.x, groundOf(f.id) - 0.032, f.z), spin, size)));
  }

  // Pfeile zwischen den Feldern zeigen die Laufrichtung, auf langen Strecken mehrere hintereinander.
  const marks: { x: number; y: number; z: number; turn: number; tilt: number; wood: boolean }[] = [];
  const stones: { x: number; y: number; z: number; s: number }[] = [];
  for (const [a, b] of links) {
    const wood = isBridge(a.id) || isBridge(b.id),
      sand = isSand(a.id) || isSand(b.id);
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.x - a.x) / long,
      dz = (b.z - a.z) / long;
    const free = long - 1.8;
    const count = free > 1.1 ? 2 : 1;
    const ground = (x: number, z: number) => (wood && Math.abs(x) < half ? deckAt(x) : heightAt(x, z));
    for (let i = 0; i < count; i++) {
      const s = 0.9 + (free * (i + 0.5)) / count;
      const x = a.x + dx * s,
        z = a.z + dz * s;
      const rise = ground(x + dx * 0.12, z + dz * 0.12) - ground(x - dx * 0.12, z - dz * 0.12);
      marks.push({ x, y: ground(x, z), z, turn: Math.atan2(-dx, -dz), tilt: Math.atan2(rise, 0.24), wood: wood && Math.abs(x) < half });
    }
    // Trittsteine säumen den Weg über die Sandbank.
    if (sand)
      for (let s = 1.05, i = 0; s < long - 0.9; s += 0.42, i++) {
        const side = (i % 2 ? 1 : -1) * (0.52 + 0.08 * hash(i + a.x));
        const x = a.x + dx * s - dz * side,
          z = a.z + dz * s + dx * side;
        stones.push({ x, y: heightAt(x, z), z, s: 0.09 + 0.05 * hash(i * 3 + b.x) });
      }
  }
  // Spitze zeigt nach −z
  const tip = new T.Shape([[0, 0.19], [0.21, -0.04], [0.21, -0.17], [0, 0.05], [-0.21, -0.17], [-0.21, -0.04]].map(([x, y]) => new T.Vector2(x, y)));
  const arrow = new T.ExtrudeGeometry(tip, { depth: 0.02, bevelSize: 0.018, bevelThickness: 0.014, bevelSegments: 2 }).rotateX(-Math.PI / 2);
  const arrows = many(arrow, new T.MeshStandardMaterial({ roughness: 0.6 }), marks.length, false);
  const lean = new T.Quaternion(),
    right = new T.Vector3(1, 0, 0);
  marks.forEach((m, i) => {
    spin.setFromAxisAngle(up, m.turn).multiply(lean.setFromAxisAngle(right, m.tilt));
    arrows.setMatrixAt(i, matrix.compose(at.set(m.x, m.y + 0.008, m.z), spin, size.setScalar(0.92)));
    arrows.setColorAt(i, tint.set(m.wood ? "#fff0cf" : "#c4672f"));
  });
  const pebbles = many(chunk(2, 1, 0.3), toy, stones.length, true);
  pebbles.geometry.setAttribute("color", new T.BufferAttribute(new Float32Array(pebbles.geometry.attributes.position.count * 3).fill(1), 3));
  stones.forEach((p, i) => {
    spin.setFromAxisAngle(up, i * 1.7);
    pebbles.setMatrixAt(i, matrix.compose(at.set(p.x, p.y + 0.01, p.z), spin, size.set(p.s, p.s * 0.6, p.s)));
    pebbles.setColorAt(i, tint.set(i % 3 ? "#e9d3aa" : "#cdb592"));
  });
  return { root, dispose: () => instanced.forEach((m) => m.dispose()) };
}
