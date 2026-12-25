// Heiße Kartoffel: Zirkusbühne im Garten mit Teppich, Zaun, Hecke, Blumen, Strohballen, Kartoffelkisten und Wimpeln, alles prozedural.
import * as T from "three";
import type { Heat } from "../../../shared/potato.ts";
import { texture, type Kit } from "../../hunt/models.ts";
import { faces, ink, outline, paint, sprout } from "../face.ts";

const wave = (i: number, k: number) => Math.sin(i * k) * 0.5 + 0.5; // 0..1, feste Streuung ohne Zufall
const radius = 6.4;

export function skyTexture() {
  return texture(256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "#58b9ee");
    g.addColorStop(0.6, "#bfe8f5");
    g.addColorStop(1, "#ffe6bd");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 256);
  });
}

// Die ganze Bühne von oben, 1 Einheit = 1 m: Dielen, Teppich mit Strahlen und gestreifter Rand.
function stageTexture() {
  return texture(2048, (c) => {
    c.scale(1024 / radius, 1024 / radius);
    c.translate(radius, radius);
    const disc = (r: number, fill: string | CanvasGradient) => {
      c.fillStyle = fill;
      c.beginPath();
      c.arc(0, 0, r, 0, 2 * Math.PI);
      c.fill();
    };
    const slices = (count: number, inner: number, outer: number, fill: (i: number) => string | undefined) => {
      for (let i = 0; i < count; i++) {
        const tone = fill(i);
        if (!tone) continue;
        c.fillStyle = tone;
        c.beginPath();
        c.arc(0, 0, outer, (i / count) * 2 * Math.PI, ((i + 1) / count) * 2 * Math.PI);
        c.arc(0, 0, inner, ((i + 1) / count) * 2 * Math.PI, (i / count) * 2 * Math.PI, true);
        c.fill();
      }
    };
    const tones = ["#d9a263", "#cf9654", "#e0ad70", "#c88d4c"];
    for (let i = 0; i < 16; i++) {
      const w = (2 * radius) / 16,
        x = -radius + i * w;
      c.fillStyle = tones[(i * 7) % 4];
      c.fillRect(x, -radius, w + 0.01, 2 * radius);
      // Maserung
      c.strokeStyle = "#8a5a2a2e";
      c.lineWidth = 0.018;
      for (let g = 0; g < 4; g++) {
        const gx = x + w * (0.15 + 0.7 * wave(i * 5 + g, 3.3));
        c.beginPath();
        c.moveTo(gx, -radius);
        for (let y = -radius; y <= radius; y += 0.8) c.lineTo(gx + 0.05 * Math.sin(y * 1.7 + i + g), y);
        c.stroke();
      }
      c.fillStyle = "#7d4e22";
      c.fillRect(x, -radius, 0.03, 2 * radius);
      for (let j = 0; j < 3; j++) {
        const y = -radius + ((i * 2.9 + j * 4.6) % (2 * radius));
        c.fillRect(x, y, w, 0.03);
        for (const [nx, ny] of [[0.14, -0.13], [w - 0.14, -0.13], [0.14, 0.16], [w - 0.14, 0.16]]) c.fillRect(x + nx - 0.02, y + ny - 0.02, 0.045, 0.045);
      }
    }
    // Zum Rand hin dunkler
    const edge = c.createRadialGradient(0, 0, 2.6, 0, 0, radius);
    edge.addColorStop(0, "#5a2c0c00");
    edge.addColorStop(1, "#5a2c0c66");
    disc(radius, edge);
    slices(56, 5.98, radius, (i) => (i % 2 ? "#fff3dc" : "#e0483a"));
    c.lineWidth = 0.07;
    c.strokeStyle = "#ffc93c";
    c.beginPath();
    c.arc(0, 0, 5.95, 0, 2 * Math.PI);
    c.stroke();

    // Teppich: Bogenkante, Strahlen, Medaillon mit Kartoffel
    disc(2.78, "#4a200a40");
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * 2 * Math.PI;
      c.fillStyle = i % 2 ? "#ffd98a" : "#fff3dc";
      c.beginPath();
      c.arc(Math.cos(a) * 2.52, Math.sin(a) * 2.52, 0.225, 0, 2 * Math.PI);
      c.fill();
    }
    disc(2.5, "#b9362c");
    slices(32, 0, 2.3, (i) => (i % 2 ? "#cf4836" : "#de5b42"));
    for (const r of [2.3, 1.22]) {
      c.lineWidth = 0.08;
      c.strokeStyle = "#ffc93c";
      c.beginPath();
      c.arc(0, 0, r, 0, 2 * Math.PI);
      c.stroke();
    }
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * 2 * Math.PI;
      c.fillStyle = "#ffe2a0";
      c.beginPath();
      c.ellipse(Math.cos(a) * 1.78, Math.sin(a) * 1.78, 0.2, 0.09, a, 0, 2 * Math.PI);
      c.fill();
    }
    disc(1.18, "#fff0d2");
    c.save();
    c.scale(0.0145, 0.0145);
    c.translate(-60, -50);
    paint(c, [
      ...sprout.map((m) => ({ ...m, color: "#8a5424" })),
      { d: outline, fill: "#dba663", line: 4, color: "#8a5424" },
      ...faces[0].map((m) => ({ ...m, fill: m.fill === ink ? "#8a5424" : m.fill, color: "#8a5424" })),
    ]);
    c.restore();
  });
}

// Gemähter Rasen: Ringe in zwei Grüntönen um die Bühne
function lawn() {
  return texture(1024, (c) => {
    for (let i = 20; i > 0; i--) {
      c.fillStyle = i % 2 ? "#5fae4c" : "#6cbb57";
      c.beginPath();
      c.arc(512, 512, i * 32, 0, 2 * Math.PI);
      c.fill();
    }
    // Schatten der Bühne auf dem Gras
    const g = c.createRadialGradient(512, 512, 130, 512, 512, 170);
    g.addColorStop(0, "#1c4a1caa");
    g.addColorStop(1, "#1c4a1c00");
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 1024);
  });
}

function apron() {
  const map = texture(256, (c) => {
    c.fillStyle = "#b9362c";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = "#fff3dc";
    c.beginPath();
    c.ellipse(128, 0, 104, 190, 0, 0, Math.PI);
    c.fill();
    c.fillStyle = "#ffc93c";
    c.fillRect(0, 0, 256, 34);
  });
  map.wrapS = T.RepeatWrapping;
  map.repeat.set(44, 1);
  return map;
}

export function createSet(k: Kit) {
  const root = new T.Group();
  const add = (geometry: T.BufferGeometry, material: T.Material, y: number) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = y;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  add(new T.CylinderGeometry(radius, radius + 0.15, 0.5, 72, 1, true), new T.MeshLambertMaterial({ map: apron() }), -0.26);
  const boards = stageTexture();
  boards.anisotropy = 8;
  add(new T.CircleGeometry(radius, 72), new T.MeshLambertMaterial({ map: boards }), 0).rotation.x = -Math.PI / 2;
  add(new T.CircleGeometry(24, 64), new T.MeshLambertMaterial({ map: lawn() }), -0.52).rotation.x = -Math.PI / 2;

  // Hecke, Blumen, Zaun und Requisiten stehen dort, wo die Kamera am Rand vorbei auf den Rasen sieht.
  const ball = new T.IcosahedronGeometry(1, 2);
  const matrix = new T.Matrix4(),
    turn = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    tint = new T.Color();
  type Spot = { x: number; y: number; z: number; size: number | [number, number, number]; angle?: number };
  const scatter = (geometry: T.BufferGeometry, count: number, tones: string[], at: (i: number) => Spot) => {
    const mesh = new T.InstancedMesh(geometry, new T.MeshLambertMaterial(), count);
    for (let i = 0; i < count; i++) {
      const { x, y, z, size, angle = 0 } = at(i);
      const scale = typeof size === "number" ? new T.Vector3(size, size, size) : new T.Vector3(...size);
      mesh.setMatrixAt(i, matrix.compose(new T.Vector3(x, y, z), turn.setFromAxisAngle(up, angle), scale));
      mesh.setColorAt(i, tint.set(tones[i % tones.length]));
    }
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  const arc = (i: number, count: number, wide: number, r: number, deep = r) => {
    const angle = ((i + 0.5) / count - 0.5) * wide;
    return { x: Math.sin(angle) * r, z: 1 - Math.cos(angle) * deep, angle: -angle };
  };
  scatter(ball, 44, ["#3f8f45", "#4c9f4c", "#37823f"], (i) => ({ ...arc(i, 44, 2.9, 13, 11.6), y: 0.1 + 0.3 * wave(i, 2.3), size: 1 + 0.35 * wave(i, 5.1) }));
  scatter(ball, 90, ["#ff9fb8", "#fff3f6", "#ffd84d"], (i) => {
    const { x, z } = arc(i, 90, 2.7, 12.1, 10.7);
    return { x, y: 0.2 + 0.9 * wave(i, 7.1), z, size: 0.09 + 0.05 * wave(i, 3.7) };
  });
  scatter(ball, 70, ["#ffffff", "#ffd84d", "#ff8fa8"], (i) => {
    const angle = (i / 70 - 0.5) * 3.6,
      r = 7.4 + 2 * wave(i, 7.7);
    return { x: Math.sin(angle) * r, y: -0.44, z: -Math.cos(angle) * r, size: 0.07 + 0.04 * wave(i, 3.1) };
  });
  // Weißer Lattenzaun
  const box = new T.BoxGeometry();
  scatter(box, 74, ["#fffaf0", "#f4ebdc"], (i) => ({ ...arc(i, 74, 2.5, 11, 9.7), y: -0.08, size: [0.2, 0.86, 0.05] }));
  scatter(box, 74, ["#efe4d2"], (i) => ({ ...arc(i, 74, 2.5, 10.96, 9.66), y: 0.1, size: [0.46, 0.09, 0.05] }));

  const props = new T.Group();
  const bale = (x: number, z: number, angle: number, y = 0) => {
    const g = new T.Group();
    k.box(g, "#e9c25e", 0, 0, 0, 1.25, 0.8, 0.85, true);
    for (const side of [-0.3, 0.3]) k.box(g, "#b7843a", side, 0, 0, 0.06, 0.82, 0.87);
    g.position.set(x, y - 0.12, z);
    g.rotation.y = angle;
    props.add(g);
  };
  const crate = (x: number, z: number, angle: number) => {
    const g = new T.Group();
    k.box(g, "#6b4220", 0, -0.02, 0, 1.1, 0.5, 0.75);
    for (const [y, tone] of [[-0.24, "#c98f4e"], [0.02, "#d9a263"], [0.28, "#c98f4e"]] as const) k.box(g, tone, 0, y, 0, 1.2, 0.2, 0.86);
    for (const sx of [-0.56, 0.56]) for (const sz of [-0.42, 0.42]) k.box(g, "#a8713a", sx, 0.02, sz, 0.12, 0.8, 0.1);
    for (let i = 0; i < 9; i++) k.ball(g, i % 2 ? "#c08a4e" : "#b27a40", -0.38 + (i % 3) * 0.38, 0.4 + 0.1 * wave(i, 4.1) + (i === 4 ? 0.14 : 0), -0.24 + Math.floor(i / 3) * 0.24, 0.23, 0.17, 0.18);
    g.position.set(x, -0.1, z);
    g.rotation.y = angle;
    props.add(g);
  };
  bale(-7.9, -2.9, 0.5);
  bale(-7.3, -4.3, -0.2);
  bale(-7.6, -3.6, 0.2, 0.8);
  crate(7.7, -2.7, -0.45);
  crate(6.9, -4.2, 0.3);
  k.batch(props);
  props.traverse((o) => (o.castShadow = true));
  root.add(props);

  // Wimpelkette mit Lichtern zwischen zwei Masten
  const sag = (i: number) => new T.Vector3(-7 + 14 * i, 2 - 2.4 * i * (1 - i), -6.8);
  const pole = new T.CylinderGeometry(0.09, 0.11, 2.75, 12),
    wood = new T.MeshLambertMaterial({ color: "#fff4e0" }),
    knob = new T.MeshLambertMaterial({ color: "#ffc93c" });
  for (const x of [-7, 7]) {
    const mast = new T.Mesh(pole, wood);
    mast.position.set(x, 0.84, -6.8);
    mast.castShadow = true;
    const top = new T.Mesh(ball, knob);
    top.position.set(x, 2.28, -6.8);
    top.scale.setScalar(0.17);
    root.add(mast, top);
  }
  const rope = new T.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => sag(i / 12)));
  root.add(new T.Mesh(new T.TubeGeometry(rope, 48, 0.025, 6), new T.MeshLambertMaterial({ color: "#7d4e22" })));
  const colors = ["#ff5d6c", "#ffc93c", "#2fbf8f", "#4a8dff", "#b06bff"];
  const flag = new T.Shape([new T.Vector2(-0.32, 0), new T.Vector2(0.32, 0), new T.Vector2(0, -0.7)]);
  const cloth = new T.ShapeGeometry(flag),
    dyes = colors.map((color) => new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
  const flags = Array.from({ length: 17 }, (_, i) => {
    const mesh = new T.Mesh(cloth, dyes[i % dyes.length]);
    mesh.position.copy(sag((i + 0.5) / 17));
    root.add(mesh);
    return mesh;
  });
  const bulbs = new T.InstancedMesh(ball, new T.MeshBasicMaterial({ color: "#fff1cf", toneMapped: false }), 18);
  const halo = new T.MeshBasicMaterial({ color: "#ffb347", transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const halos = new T.InstancedMesh(ball, halo, 18);
  turn.identity();
  for (let i = 0; i < 18; i++) {
    const at = sag(i / 17).add(new T.Vector3(0, -0.07, 0.06));
    bulbs.setMatrixAt(i, matrix.compose(at, turn, new T.Vector3(0.085, 0.1, 0.085)));
    halos.setMatrixAt(i, matrix.compose(at, turn, new T.Vector3(0.21, 0.21, 0.21)));
  }
  bulbs.frustumCulled = halos.frustumCulled = false;
  root.add(bulbs, halos);
  const shine: Record<Heat, number> = { 0: 0, 1: 0.12, 2: 0.32, 3: 0.5 };
  return {
    root,
    // drift: wie weit sich das Licht in diesem Bild der neuen Stufe nähert
    update(t: number, moving: boolean, heat: Heat, drift: number) {
      flags.forEach((f, i) => (f.rotation.x = moving ? 0.22 * Math.sin(t * 2 + i * 0.8) : 0));
      halo.opacity += (shine[heat] - halo.opacity) * drift;
    },
  };
}
