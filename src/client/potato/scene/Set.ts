// Heiße Kartoffel: Holzbühne mit Teppich im Garten, dazu Hecke, Blumen, Strohballen und Wimpel, alles prozedural.
import * as T from "three";
import { texture } from "../../hunt/models.ts";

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

function planks() {
  return texture(512, (c) => {
    const tones = ["#e2b172", "#d9a565", "#e8ba7e", "#d39d5c"];
    for (let i = 0; i < 12; i++) {
      const x = (i * 512) / 12;
      c.fillStyle = tones[(i * 7) % tones.length];
      c.fillRect(x, 0, 43, 512);
      c.fillStyle = "#a8743a";
      c.fillRect(x, 0, 2, 512);
      c.fillRect(x, (i * 197) % 512, 43, 2);
    }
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
  });
}

export function createSet() {
  const root = new T.Group();
  const add = (geometry: T.BufferGeometry, material: T.Material, y: number) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = y;
    root.add(mesh);
    return mesh;
  };
  const disc = (inner: number, outer: number, color: string, y: number) =>
    (add(new T.RingGeometry(inner, outer, 72), new T.MeshLambertMaterial({ color }), y).rotation.x = -Math.PI / 2);
  add(new T.CylinderGeometry(6.4, 6.6, 0.5, 72), new T.MeshLambertMaterial({ color: "#b9763c" }), -0.26);
  add(new T.CircleGeometry(6.4, 72), new T.MeshLambertMaterial({ map: planks() }), 0).rotation.x = -Math.PI / 2;
  disc(6.05, 6.4, "#ff7a59", 0.008);
  disc(0, 2.5, "#fff0d2", 0.01);
  disc(2.2, 2.35, "#ffb84d", 0.014);
  // Weicher Boden unter der Bühne, damit sie nicht im Himmel schwebt
  add(new T.CircleGeometry(24, 64), new T.MeshLambertMaterial({ map: lawn() }), -0.52).rotation.x = -Math.PI / 2;

  // Hecke, Blumen und Strohballen stehen dort, wo die Kamera am Rand vorbei auf den Rasen sieht.
  const ball = new T.IcosahedronGeometry(1, 2);
  const matrix = new T.Matrix4(),
    turn = new T.Quaternion(),
    tint = new T.Color();
  const scatter = (count: number, tones: string[], at: (i: number) => { x: number; y: number; z: number; size: number }) => {
    const mesh = new T.InstancedMesh(ball, new T.MeshLambertMaterial(), count);
    for (let i = 0; i < count; i++) {
      const { x, y, z, size } = at(i);
      mesh.setMatrixAt(i, matrix.compose(new T.Vector3(x, y, z), turn, new T.Vector3().setScalar(size)));
      mesh.setColorAt(i, tint.set(tones[i % tones.length]));
    }
    mesh.frustumCulled = false;
    root.add(mesh);
  };
  const wave = (i: number, k: number) => Math.sin(i * k) * 0.5 + 0.5; // 0..1, feste Streuung ohne Zufall
  scatter(44, ["#3f8f45", "#4c9f4c", "#37823f"], (i) => {
    const a = ((i + 0.5) / 44 - 0.5) * 2.9;
    return { x: Math.sin(a) * 13, y: 0.1 + 0.3 * wave(i, 2.3), z: 1 - Math.cos(a) * 11.6, size: 1 + 0.35 * wave(i, 5.1) };
  });
  scatter(70, ["#ffffff", "#ffd84d", "#ff8fa8"], (i) => {
    const a = (i / 70 - 0.5) * 3.6,
      r = 7.4 + 2.4 * wave(i, 7.7);
    return { x: Math.sin(a) * r, y: -0.44, z: -Math.cos(a) * r, size: 0.07 + 0.04 * wave(i, 3.1) };
  });
  const straw = new T.MeshLambertMaterial({ color: "#e6bd57" }),
    end = new T.MeshLambertMaterial({ color: "#c9973a" }),
    bale = new T.CylinderGeometry(0.62, 0.62, 1.1, 20);
  for (const [x, z, angle] of [[-7.7, -3.1, 0.5], [7.6, -3.3, -0.4], [6.2, -5.4, 0.9]]) {
    const mesh = new T.Mesh(bale, [straw, end, end]);
    mesh.position.set(x, 0.1, z);
    mesh.rotation.set(0, angle, Math.PI / 2);
    root.add(mesh);
  }

  // Wimpelkette zwischen zwei Masten hinter der Bühne
  const colors = ["#ff5d6c", "#ffc93c", "#2fbf8f", "#4a8dff", "#b06bff"];
  const pole = new T.CylinderGeometry(0.09, 0.11, 2.6, 12),
    wood = new T.MeshLambertMaterial({ color: "#fff4e0" });
  for (const x of [-7, 7]) {
    const mast = new T.Mesh(pole, wood);
    mast.position.set(x, 0.78, -6.8);
    root.add(mast);
  }
  const flag = new T.Shape([new T.Vector2(-0.32, 0), new T.Vector2(0.32, 0), new T.Vector2(0, -0.7)]);
  const cloth = new T.ShapeGeometry(flag),
    dyes = colors.map((color) => new T.MeshLambertMaterial({ color, side: T.DoubleSide }));
  const flags: T.Mesh[] = [];
  for (let i = 0; i < 17; i++) {
    const k = (i + 0.5) / 17;
    const mesh = new T.Mesh(cloth, dyes[i % dyes.length]);
    mesh.position.set(-7 + 14 * k, 1.95 - 2.4 * k * (1 - k), -6.8);
    root.add(mesh);
    flags.push(mesh);
  }
  return {
    root,
    update(t: number, moving: boolean) {
      flags.forEach((f, i) => (f.rotation.x = moving ? 0.22 * Math.sin(t * 2 + i * 0.8) : 0));
    },
  };
}
