// Ebbe & Flut: die Sonnen-Insel mit Meer, Sandbank, Zollbrücke, Feldern und Wahrzeichen, alles prozedural (Spec 4.1).
import * as T from "three";
import { board, fieldOf, isSand, type FieldKind, type PartyTide } from "../../../shared/party.ts";
import { texture, type Kit } from "../../hunt/models.ts";
import { groundOf, waterLevel } from "../motion.ts";
import { fieldLooks } from "../parts.tsx";

const centers = [-7.6, 7.6];
const fields = [...board.values()];
const wave = (i: number, k: number) => Math.sin(i * k) * 0.5 + 0.5; // 0..1, feste Streuung ohne Zufall

function speckled(base: string, tones: string[], count: number, size: number) {
  return texture(512, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < count; i++) {
      c.fillStyle = tones[i % tones.length];
      c.beginPath();
      c.arc(wave(i, 12.9898) * 512, wave(i, 78.233) * 512, size * (0.5 + wave(i, 3.7)), 0, 2 * Math.PI);
      c.fill();
    }
  });
}

function ripples() {
  const t = texture(256, (c) => {
    c.fillStyle = "#35c3cf";
    c.fillRect(0, 0, 256, 256);
    c.lineWidth = 4;
    c.lineCap = "round";
    for (let i = 0; i < 14; i++) {
      const x = (i * 97) % 256,
        y = 10 + i * 18;
      c.strokeStyle = i % 3 ? "#5cd6dc" : "#a5eeee";
      // Beidseitig wiederholt, damit die Kachel nahtlos bleibt
      for (const at of [x - 256, x]) {
        c.beginPath();
        c.moveTo(at, y);
        c.quadraticCurveTo(at + 22, y - 9, at + 44, y);
        c.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(26, 26);
  return t;
}

function tile(kind: FieldKind) {
  const { color, text, path } = fieldLooks[kind];
  return texture(256, (c) => {
    c.fillStyle = "#fffaf0";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = color;
    c.beginPath();
    c.arc(128, 128, 112, 0, 2 * Math.PI);
    c.fill();
    c.fillStyle = c.strokeStyle = "#ffffff";
    if (text) {
      c.font = `900 ${text.length > 1 ? 104 : 150}px system-ui, sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(text, 128, 138);
    } else {
      c.translate(38, 38);
      c.scale(1.8, 1.8);
      c.lineWidth = 9;
      c.lineCap = c.lineJoin = "round";
      c.stroke(new Path2D(path));
    }
  });
}

const priceSign = (toll: number) =>
  texture(256, (c) => {
    c.fillStyle = "#fff3d6";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = "#6b3f1d";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 62px system-ui, sans-serif";
    c.fillText("ZOLL", 128, 60);
    c.font = "900 150px system-ui, sans-serif";
    c.fillText(String(toll), 128, 168);
  });

function palm(k: Kit, x: number, z: number, height: number, turn: number) {
  const g = new T.Group();
  for (let i = 0; i < 5; i++) {
    const h = height / 5;
    k.tube(g, i % 2 ? "#a9753f" : "#b98549", 0.035 * i * i, h * (i + 0.5), 0, 0.11 - i * 0.008, h * 1.06, 0.095 - i * 0.008, 9);
  }
  const top = 0.035 * 16;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 2 * Math.PI;
    const leaf = k.ball(g, i % 2 ? "#3f9f45" : "#55b84e", top + Math.sin(a) * 0.5, height - 0.06, Math.cos(a) * 0.5, 0.15, 0.045, 0.58);
    leaf.rotation.set(0.42, a, 0, "YXZ");
  }
  for (const s of [-1, 1]) k.ball(g, "#7a4a24", top + 0.1 * s, height - 0.16, 0.08, 0.09);
  g.rotation.y = turn;
  const root = new T.Group();
  root.add(k.batch(g));
  root.position.set(x, 0.1, z);
  return root;
}

function stall(k: Kit, x: number, z: number, stripe: string) {
  const g = new T.Group();
  k.box(g, "#b9824a", 0, 0.32, 0.2, 1.3, 0.5, 0.45);
  k.box(g, "#e0b275", 0, 0.6, 0.22, 1.42, 0.08, 0.56);
  for (const sx of [-0.62, 0.62]) for (const sz of [-0.35, 0.4]) k.box(g, "#8a5a2c", sx, 0.6, sz, 0.07, 1.2, 0.07);
  for (let i = 0; i < 6; i++) k.box(g, i % 2 ? "#fff6e2" : stripe, -0.65 + i * 0.26, 1.25, 0.05, 0.26, 0.07, 1.15).rotation.x = 0.28;
  ["#ff5d6c", "#ffd23f", "#5ad1a0"].forEach((c, i) => k.ball(g, c, -0.4 + i * 0.4, 0.74, 0.24, 0.12));
  const root = k.batch(g);
  root.position.set(x, 0.1, z);
  return root;
}

function lighthouse(k: Kit) {
  const g = new T.Group();
  for (const [x, z, r] of [[0, 0, 1.3], [-0.9, 0.5, 0.75], [0.9, 0.4, 0.8], [0.3, 0.9, 0.6]]) k.ball(g, "#8f8b94", x, -0.5, z, r, r * 0.75, r);
  for (let i = 0; i < 5; i++) k.tube(g, i % 2 ? "#fff6e6" : "#e8683a", 0, 0.75 + i * 0.62, 0, 0.66 - i * 0.07, 0.62, 0.59 - i * 0.07, 24);
  k.tube(g, "#3b4a63", 0, 3.6, 0, 0.55, 0.1, 0.55, 24);
  k.tube(g, "#fff2a8", 0, 3.88, 0, 0.27, 0.48, 0.27, 16);
  k.tube(g, "#3b4a63", 0, 4.32, 0, 0.42, 0.42, 0.02, 20);
  const root = k.batch(g);
  root.position.set(12.4, 0, -6.9);
  return root;
}

export function createWorld(k: Kit) {
  const root = new T.Group();
  const add = (geometry: T.BufferGeometry, material: T.Material | T.Material[], x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    root.add(mesh);
    return mesh;
  };
  const floor = (mesh: T.Mesh) => {
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  };

  // Meer: Grund, flacher Saum und eine durchscheinende Oberfläche, die mit den Gezeiten steigt und fällt
  floor(add(new T.PlaneGeometry(240, 240), new T.MeshBasicMaterial({ color: "#1899b4", toneMapped: false }), 0, -1.32));
  const shallow = new T.MeshBasicMaterial({ color: "#6fdcd6", toneMapped: false });
  for (const x of centers) floor(add(new T.CircleGeometry(1, 72), shallow, x, -1.28)).scale.set(7.6, 6.7, 1);
  const water = ripples();
  const sea = floor(
    add(
      new T.PlaneGeometry(240, 240),
      new T.MeshBasicMaterial({ map: water, transparent: true, opacity: 0.74, depthWrite: false, toneMapped: false }),
      0,
      waterLevel.ebb,
    ),
  );
  const foamLook = new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
  const foam = centers.map((x) => floor(add(new T.RingGeometry(1, 1.035, 96), foamLook, x)));

  // Zwei Inseln mit Sandrand und Rasenhügel
  const sand = new T.MeshLambertMaterial({ map: speckled("#e6c78e", ["#dcb97c", "#edd3a0", "#d3ad6e"], 900, 3) });
  const shore = new T.MeshLambertMaterial({ color: "#cfa869" });
  const grass = new T.MeshLambertMaterial({ map: speckled("#69b94c", ["#5cab42", "#79c859", "#549f3d"], 1200, 4) });
  const turf = new T.MeshLambertMaterial({ color: "#4f9a3c" });
  const isle = new T.CylinderGeometry(1, 1.05, 1.3, 80),
    mound = new T.CylinderGeometry(1, 1.05, 0.14, 64);
  for (const x of centers) {
    add(isle, [shore, sand, shore], x, -0.65).scale.set(6.3, 1, 5.4);
    add(mound, [turf, grass, turf], x, 0.05).scale.set(3.9, 1, 2.9);
  }

  // Sandbank als Kette flacher Hügel von w8 bis e6. Die Höhen weichen minimal ab, sonst flimmern die Überlappungen.
  const bank = new T.CylinderGeometry(1.3, 1.75, 1.1, 32),
    wet = new T.MeshLambertMaterial({ color: "#dcbd85" });
  const chain = ["w8", "s1", "s2", "s3", "s4", "e6"].map(fieldOf);
  chain.slice(1).forEach((b, i) => {
    const a = chain[i];
    for (const s of i ? [0, 1 / 3, 2 / 3] : [1 / 3, 2 / 3])
      add(bank, wet, a.x + (b.x - a.x) * s, -0.8 + 0.003 * (i * 3 + s * 3), a.z + (b.z - a.z) * s);
  });

  // Felder: weißer Rand, farbige Fläche mit Zeichen
  const matrix = new T.Matrix4(),
    still = new T.Quaternion(),
    one = new T.Vector3(1, 1, 1);
  const rims = new T.InstancedMesh(new T.CylinderGeometry(0.82, 0.86, 0.1, 40), new T.MeshLambertMaterial({ color: "#f3e6cf" }), fields.length);
  fields.forEach((f, i) => rims.setMatrixAt(i, matrix.compose(new T.Vector3(f.x, groundOf(f.id) - 0.06, f.z), still, one)));
  rims.frustumCulled = false;
  root.add(rims);
  const top = new T.CircleGeometry(0.76, 40);
  const faces = new Map<FieldKind, T.Material>();
  for (const f of fields) {
    let face = faces.get(f.kind);
    if (!face) faces.set(f.kind, (face = new T.MeshBasicMaterial({ map: tile(f.kind), toneMapped: false })));
    floor(add(top, face, f.x, groundOf(f.id), f.z));
  }

  // Pfeile zwischen den Feldern zeigen die Laufrichtung
  const links = fields.flatMap((f) => f.next.map((to) => [f, fieldOf(to)] as const));
  const tip = new T.Shape([new T.Vector2(-0.17, -0.13), new T.Vector2(0, 0.17), new T.Vector2(0.17, -0.13)]);
  const arrows = new T.InstancedMesh(
    new T.ShapeGeometry(tip).rotateX(-Math.PI / 2), // Spitze zeigt nach −z
    new T.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }),
    links.length,
  );
  const up = new T.Vector3(0, 1, 0);
  links.forEach(([a, b], i) => {
    const onSand = isSand(a.id) || isSand(b.id);
    const y = onSand ? -0.2 : 0.03 + Math.max(0, groundOf(a.id) - 0.06, groundOf(b.id) - 0.06);
    const spin = new T.Quaternion().setFromAxisAngle(up, Math.atan2(a.x - b.x, a.z - b.z));
    arrows.setMatrixAt(i, matrix.compose(new T.Vector3((a.x + b.x) / 2, y, (a.z + b.z) / 2), spin, one));
  });
  arrows.frustumCulled = false;
  root.add(arrows);

  // Zollbrücke mit zwei Spuren und Preisschild dahinter
  const bridge = new T.Group();
  for (let i = 0; i < 11; i++) k.box(bridge, i % 2 ? "#b27a44" : "#c08a52", -1.9 + i * 0.38, 0.07, 0, 0.36, 0.14, 3.7);
  for (const z of [-1.8, 1.8]) {
    k.box(bridge, "#8a5a2c", 0, 0.42, z, 3.9, 0.08, 0.08);
    for (const x of [-1.8, -0.6, 0.6, 1.8]) k.box(bridge, "#7a4c24", x, -0.2, z, 0.13, 1.36, 0.13);
  }
  for (const x of [-0.55, 0.55]) k.box(bridge, "#7a4c24", x, 0.3, -2.25, 0.12, 2.6, 0.12);
  k.box(bridge, "#8a5a2c", 0, 1.45, -2.25, 1.5, 0.95, 0.1);
  // Steg im Süden am Start
  for (let i = 0; i < 6; i++) k.box(bridge, i % 2 ? "#b27a44" : "#c08a52", -7.6, 0.02, 5.3 + i * 0.36, 1.3, 0.1, 0.33);
  for (const x of [-8.2, -7]) for (const z of [5.7, 7]) k.tube(bridge, "#7a4c24", x, -0.35, z, 0.08, 1.2, 0.08, 8);
  root.add(k.batch(bridge));
  let toll = -1;
  const board3d = new T.MeshBasicMaterial({ toneMapped: false });
  add(new T.PlaneGeometry(1.36, 0.82), board3d, 0, 1.45, -2.19);

  root.add(
    lighthouse(k),
    stall(k, -10.7, -1.2, "#ff7a59"),
    stall(k, 5.8, -1.6, "#3fa7ff"),
    palm(k, -8.4, 0.9, 1.9, 0.4),
    palm(k, -6.1, -0.3, 1.6, 2.6),
    palm(k, 8.6, 0.8, 1.9, 1.1),
    palm(k, 9.9, -0.6, 1.5, 3.4),
  );
  const rocks = new T.Group();
  for (let i = 0; i < 16; i++) {
    const west = i % 2 === 0,
      a = 0.5 + i * 0.77,
      r = 1.28 + 0.16 * wave(i, 2.1);
    const x = (west ? centers[0] : centers[1]) + Math.sin(a) * 6.3 * r,
      z = Math.cos(a) * 5.4 * r;
    // Nicht vor der Brücke und nicht auf der Sandbank
    if (Math.abs(x) < 4 || z < -4) continue;
    const s = 0.28 + 0.24 * wave(i, 4.3);
    k.ball(rocks, i % 3 ? "#8f8b94" : "#a39ea6", x, -0.55, z, s, s * 1.1, s);
  }
  root.add(k.batch(rocks));

  let level: number = waterLevel.ebb;
  return {
    root,
    // `snap`: beim ersten Bild und bei weniger Bewegung sofort der richtige Stand
    update(t: number, dt: number, tide: PartyTide, price: number, moving: boolean, snap: boolean) {
      const goal = waterLevel[tide];
      level = snap ? goal : level + Math.sign(goal - level) * Math.min(Math.abs(goal - level), dt * 0.27);
      const swell = moving ? 0.018 * Math.sin(t * 1.1) : 0;
      sea.position.y = level + swell;
      if (moving) water.offset.set(t * 0.012, Math.sin(t * 0.25) * 0.05);
      foam.forEach((f, i) => {
        const s = 1.012 + (moving ? 0.01 * Math.sin(t * 1.1 + i) : 0);
        f.position.y = sea.position.y + 0.012;
        f.scale.set(6.36 * s, 5.46 * s, 1);
      });
      if (price !== toll) {
        toll = price;
        board3d.map?.dispose();
        board3d.map = priceSign(price);
        board3d.needsUpdate = true;
      }
    },
  };
}
