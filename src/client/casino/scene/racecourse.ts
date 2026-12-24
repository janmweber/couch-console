import * as T from "three";
import { runners } from "../../../shared/casino/derby.ts";
import { billows, block, cloud, dome, foliage, grain, join, mottle, orb, planks, rand, ridge, strut, tile, tinted } from "./craft.ts";
import { noise } from "./stage.ts";
import { canvas, palette } from "./textures.ts";

// Kulisse des Derbys: Sandbahn, Rasen, Tribüne, Zielbogen und Startboxen.

export const length = 60; // Start bei x = 0, Ziel bei x = 60, gemessen an der Nase
export const laneW = 1.08;
export const laneZ = (i: number) => (2.5 - i) * laneW; // Nummer 1 läuft der Kamera am nächsten
export const edge = 3.75;
export const haze = "#f0dcc0";

const white = "#fffaf0";
const green = "#1d4a38";
type Add = <M extends T.Object3D>(object: M) => M;
type Own = <R extends { dispose(): void }>(resource: R) => R;

/* Oberflächen */

function sand() {
  const size = 512;
  // Eine Kachel ist so lang wie die Bahn breit, oben im Bild liegt die hintere Kante.
  return tile(size, [92 / (edge * 2), 1], (c) => {
    c.fillStyle = "#d3a56c";
    c.fillRect(0, 0, size, size);
    mottle(c, ["#b98852", "#e6c08a", "#c29560"], 80, 16, 80, 0.3);
    const r = rand(19);
    // Schleppspuren der Egge
    for (let y = 0; y < size; y += 5) {
      c.fillStyle = r() > 0.5 ? "rgba(118,76,38,.13)" : "rgba(255,230,184,.15)";
      c.fillRect(0, y + r() * 2, size, 1.6);
    }
    const px = size / (edge * 2);
    // Hufspuren, in der Mitte jeder Bahn am dichtesten
    for (let i = 0; i < 230; i++) {
      const lane = laneZ(i % 6) + (r() + r() - 1) * 0.42;
      const [x, y] = [r() * size, (lane + edge) * px];
      c.save();
      c.translate(x, y);
      c.rotate((r() - 0.5) * 0.5);
      c.lineWidth = 2.6;
      c.strokeStyle = "rgba(96,58,28,.42)";
      c.beginPath();
      c.arc(0, 0, 4.2, -2.3, 2.3);
      c.stroke();
      c.lineWidth = 1.2;
      c.strokeStyle = "rgba(255,232,190,.5)";
      c.beginPath();
      c.arc(1.6, 1, 5.6, -1.4, 1.4);
      c.stroke();
      c.restore();
    }
    // Bahnlinien, abgelaufen und deshalb nicht überall deckend
    for (let i = 1; i < 6; i++) {
      const y = (laneZ(i) + laneW / 2 + edge) * px;
      for (let x = 0; x < size; x += 8) {
        c.fillStyle = `rgba(255,250,236,${0.5 + r() * 0.4})`;
        c.fillRect(x, y - 1.8, 8, 3.6);
      }
    }
    grain(c, 0.22);
  });
}

function lawn(repeat: readonly [number, number]) {
  return tile(512, repeat, (c) => {
    // Mähstreifen
    c.fillStyle = "#5f9a45";
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = "#77b254";
    c.fillRect(0, 0, 256, 512);
    mottle(c, ["#4b8238", "#8cc263"], 60, 20, 80, 0.18);
    const r = rand(29);
    for (let i = 0; i < 5200; i++) {
      c.fillStyle = ["#3f7431", "#9ccb6c", "#548f3e", "#b3d680"][i % 4];
      c.globalAlpha = 0.34;
      c.fillRect(r() * 512, r() * 512, 1.3, 3 + r() * 5);
    }
    c.globalAlpha = 1;
    grain(c, 0.16);
  });
}

const stripes = (repeat: readonly [number, number], from: string, to: string, gold = true) =>
  tile(256, repeat, (c) => {
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i % 2 ? to : from;
      c.fillRect(i * 64, 0, 64, 256);
      if (gold) {
        c.fillStyle = "#d9b25f";
        c.fillRect(i * 64 - 2.5, 0, 5, 256);
      }
    }
    if (gold) c.fillRect(253.5, 0, 2.5, 256);
    mottle(c, ["#0a1c14", "#ffffff"], 20, 30, 90, 0.1);
    grain(c, 0.1);
  });

/* Bahn */

export function buildTrack(add: Add) {
  const flat = (w: number, d: number, x: number, y: number, z: number, map: T.Texture) => {
    const mesh = add(new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map })));
    mesh.position.set(x, y, z);
    return mesh;
  };
  flat(280, 140, 28, -0.04, -6, lawn([280 / 9, 140 / 9]));
  flat(92, edge * 2, 32, 0, 0, sand());
  // Ziellinie im Schachbrett, Startlinie in Weiß
  const checker = canvas(64, 512, (c) => {
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 2; x++) {
        c.fillStyle = (x + y) % 2 ? "#1a1512" : white;
        c.fillRect(x * 32, y * 32, 32, 32);
      }
    grain(c, 0.16);
  });
  flat(0.62, edge * 2 - 0.1, length, 0.012, 0, checker);
  add(new T.Mesh(block(0.1, 0.012, edge * 2 - 0.3, 0, 0.006, 0), new T.MeshLambertMaterial({ color: white })));

  // Weiße Reling mit runden Holmen, dazu rot-weiße Distanzpfähle mit goldener Kugel
  const rail: T.BufferGeometry[] = [];
  for (const [z, h, lean] of [[-edge - 0.25, 1.02, -0.16], [edge + 0.25, 0.62, 0.16]]) {
    rail.push(strut([-14, h, z], [78, h, z], 0.062, 0.062, 10), strut([-14, h * 0.56, z + lean * 0.4], [78, h * 0.56, z + lean * 0.4], 0.034, 0.034, 8));
    for (let x = -14; x <= 78; x += 2.3) rail.push(strut([x, -0.04, z + lean], [x, h, z], 0.045, 0.036, 8), orb(x, h + 0.02, z, 0.075, 0.06, 0.075, 8));
  }
  add(new T.Mesh(join(rail), new T.MeshStandardMaterial({ color: white, roughness: 0.4, metalness: 0 })));
  const poles: T.BufferGeometry[] = [];
  const knobs: T.BufferGeometry[] = [];
  for (const x of [12, 24, 36, 48]) {
    poles.push(new T.CylinderGeometry(0.085, 0.085, 2.7, 14).translate(x, 1.32, -edge - 0.75));
    knobs.push(orb(x, 2.78, -edge - 0.75, 0.15, 0.15, 0.15, 14));
  }
  const barber = tile(64, [1, 2.5], (c) => {
    c.fillStyle = white;
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#c8262c";
    c.fillRect(0, 0, 64, 32);
    grain(c, 0.08);
  });
  add(new T.Mesh(join(poles), new T.MeshLambertMaterial({ map: barber })));
  return knobs;
}

/* Tribüne, Bäume und Himmel */

const wings = 4;
const wing = 17;
const wingX = (m: number) => 34 + (m - (wings - 1) / 2) * (wing + 1.3);
const front = -6.9;
const eaves = 4.75;
const rows = 5;

export function buildStand(add: Add, own: Own) {
  const [wood, wall, trim, awning]: T.BufferGeometry[][] = [[], [], [], []];
  const bulbs: T.BufferGeometry[] = [];
  const glow = billows(wings * 12 + 8, { glow: true });
  glow.face(0.35, 0.2);
  const slope = new T.PlaneGeometry(wing + 0.5, 3.7).rotateX(-(Math.PI / 2 - 0.36));
  for (let m = 0; m < wings; m++) {
    const x = wingX(m);
    for (let r = 0; r < rows; r++) wood.push(block(wing, 0.75 + r * 0.5, 0.96, x, (0.75 + r * 0.5) / 2, front - 0.95 - r * 0.95));
    // Rückwand, Seitenwände und Brüstung in Creme
    wall.push(
      block(wing + 0.4, 5.6, 0.2, x, 2.8, front - 5.5),
      block(0.2, eaves, 5.3, x - wing / 2 - 0.1, eaves / 2, front - 2.9),
      block(0.2, eaves, 5.3, x + wing / 2 + 0.1, eaves / 2, front - 2.9),
      block(wing + 0.4, 0.95, 0.14, x, 0.475, front - 0.3),
    );
    trim.push(tinted(block(wing + 0.6, 0.09, 0.26, x, 0.98, front - 0.3), "#8a4a2c"), tinted(block(wing + 0.7, 0.16, 0.2, x, eaves - 0.04, front + 0.2), palette.brass));
    for (let i = 0; i < 8; i++) trim.push(tinted(block(1.7, 0.5, 0.05, x + (i - 3.5) * 2.1, 0.5, front - 0.22), green));
    for (let i = 0; i <= 4; i++) {
      const px = x + (i / 4 - 0.5) * (wing - 0.2);
      trim.push(
        tinted(strut([px, 0, front], [px, eaves, front], 0.085, 0.065, 12), white),
        tinted(new T.CylinderGeometry(0.17, 0.09, 0.2, 12).translate(px, eaves - 0.2, front), palette.brass),
        tinted(new T.CylinderGeometry(0.11, 0.14, 0.24, 12).translate(px, 0.12, front + 0.02), palette.brass),
      );
    }
    awning.push(slope.clone().translate(x, eaves + 0.64, front - 1.55));
    // Giebel mit Messingmedaillon
    const gable = new T.Shape([new T.Vector2(-2.3, 0), new T.Vector2(2.3, 0), new T.Vector2(0, 1.25)]);
    wall.push(new T.ExtrudeGeometry(gable, { depth: 0.24, bevelEnabled: false }).translate(x, eaves, front + 0.04));
    trim.push(
      tinted(new T.CylinderGeometry(0.34, 0.34, 0.08, 28).rotateX(Math.PI / 2).translate(x, eaves + 0.47, front + 0.31), palette.brass),
      tinted(new T.CylinderGeometry(0.26, 0.26, 0.1, 28).rotateX(Math.PI / 2).translate(x, eaves + 0.47, front + 0.32), green),
      tinted(strut([x - 2.45, eaves - 0.02, front + 0.3], [x, eaves + 1.33, front + 0.3], 0.055, 0.055, 6), palette.brass),
      tinted(strut([x + 2.45, eaves - 0.02, front + 0.3], [x, eaves + 1.33, front + 0.3], 0.055, 0.055, 6), palette.brass),
      tinted(orb(x, eaves + 1.4, front + 0.3, 0.12, 0.12, 0.12, 12), palette.brass),
    );
    for (let i = 0; i < 12; i++) {
      const bx = x + ((i + 0.5) / 12 - 0.5) * wing;
      bulbs.push(orb(bx, eaves - 0.6, front + 0.12, 0.085, 0.1, 0.085, 8));
      glow.add(bx, eaves - 0.6, front + 0.24, 0.62, 0.62, 0, "#ffc46a", 0.6);
    }
  }
  // Laternen an der Bahn
  for (let i = 0; i < 8; i++) {
    const x = -6 + i * 11.6;
    const z = -edge - 1.5;
    trim.push(
      tinted(strut([x, 0, z], [x, 2.9, z], 0.07, 0.04, 8), green),
      tinted(new T.CylinderGeometry(0.1, 0.17, 0.4, 10).translate(x, 0.2, z), green),
      tinted(new T.ConeGeometry(0.2, 0.16, 10).translate(x, 3.36, z), palette.brass),
    );
    bulbs.push(orb(x, 3.1, z, 0.17, 0.2, 0.17, 12));
    glow.add(x, 3.1, z + 0.15, 1, 1, 0, "#ffc46a", 0.65);
  }
  add(new T.Mesh(join(wood), new T.MeshLambertMaterial({ map: planks("#6d3420", "#34140b", "#96512f", [0.5, 1], 4) })));
  add(new T.Mesh(join(wall), new T.MeshLambertMaterial({ map: planks("#efe2c6", "#a8977a", "#fff8e6", [0.4, 0.8], 5) })));
  add(new T.Mesh(join(awning), new T.MeshLambertMaterial({ map: stripes([(wing + 0.5) / 2.6, 1], "#174534", "#23614a"), side: T.DoubleSide })));
  add(new T.Mesh(join(bulbs), new T.MeshBasicMaterial({ color: "#fff0c4", toneMapped: false })));
  glow.commit();

  // Bogenborte der Markise
  const lace = tile(128, [wing / 1.3, 1], (c) => {
    c.clearRect(0, 0, 128, 128);
    for (let i = 0; i < 2; i++) {
      const path = (inset: number) => {
        c.beginPath();
        c.moveTo(i * 64 + inset, 0);
        c.lineTo(i * 64 + 64 - inset, 0);
        c.lineTo(i * 64 + 64 - inset, 70);
        c.ellipse(i * 64 + 32, 70, 32 - inset, 54 - inset, 0, 0, Math.PI);
        c.fill();
      };
      c.fillStyle = "#d9b25f";
      path(0);
      c.fillStyle = i ? "#f4e8cc" : "#1d5540";
      path(5);
    }
  });
  const borders = Array.from({ length: wings }, (_, m) => new T.PlaneGeometry(wing + 0.5, 0.44).translate(wingX(m), eaves - 0.3, front + 0.3));
  add(new T.Mesh(join(borders), new T.MeshLambertMaterial({ map: lace, alphaTest: 0.5, side: T.DoubleSide })));

  // Dichtes Publikum in drei Gruppen, die versetzt wippen
  const spread = 0.62;
  const seats = Math.floor(wing / spread);
  const people = [0, 1, 2].map(() => [] as { x: number; y: number; z: number; n: number }[]);
  for (let m = 0; m < wings; m++)
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < seats; i++) {
        const n = m * 1000 + r * 100 + i;
        if (noise(n + 7) < 0.08) continue;
        people[Math.floor(noise(n + 3) * 3)].push({
          x: wingX(m) + ((i + 0.5 + (r % 2) * 0.4) / seats - 0.5) * (wing - 0.7) + (noise(n) - 0.5) * 0.18,
          y: 0.75 + r * 0.5,
          z: front - 0.95 - r * 0.95 + (noise(n + 5) - 0.5) * 0.3,
          n,
        });
      }
  const torso = new T.CylinderGeometry(0.13, 0.2, 0.56, 7).translate(0, 0.3, 0);
  const skull = new T.SphereGeometry(0.125, 8, 6).translate(0, 0.71, 0);
  const hat = join([new T.CylinderGeometry(0.2, 0.2, 0.025, 10).translate(0, 0.79, 0), new T.CylinderGeometry(0.105, 0.12, 0.13, 10).translate(0, 0.86, 0)]);
  const cloth = new T.MeshLambertMaterial();
  const clothes = [...runners.map(({ color }) => color), "#f0dfc0", "#34506e", "#7c2f3e", "#d98a4e", "#5e7d5a"];
  const matrix = new T.Matrix4();
  const tint = new T.Color();
  const crowd = people.map((list) => {
    const group = add(new T.Group());
    const put = (g: T.BufferGeometry, who: typeof list, shade: (n: number) => string) => {
      const mesh = own(new T.InstancedMesh(g, cloth, who.length));
      who.forEach(({ x, y, z, n }, i) => {
        mesh.setMatrixAt(i, matrix.makeRotationY((noise(n + 90) - 0.5) * 0.9).setPosition(x, y + noise(n + 12) * 0.08, z));
        mesh.setColorAt(i, tint.set(shade(n)));
      });
      group.add(mesh);
    };
    put(torso, list, (n) => clothes[Math.floor(noise(n + 400) * clothes.length)]);
    put(skull, list, (n) => ["#f0c9a0", "#c98d62", "#8a5a3c", "#e4b48a"][Math.floor(noise(n + 500) * 4)]);
    put(hat, list.filter(({ n }) => noise(n + 600) > 0.5), (n) => ["#f4ead2", "#2c2622", "#c8a05a", "#8d2f38"][Math.floor(noise(n + 700) * 4)]);
    return group;
  });

  // Wimpelketten vor der Markise
  const flagsPer = 30;
  const wimpel = own(
    new T.InstancedMesh(
      new T.BufferGeometry()
        .setAttribute("position", new T.Float32BufferAttribute([-0.13, 0, 0, 0, -0.34, 0, 0.13, 0, 0], 3))
        .setAttribute("normal", new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)),
      new T.MeshLambertMaterial({ side: T.DoubleSide }),
      wings * flagsPer,
    ),
  );
  wimpel.frustumCulled = false;
  add(wimpel);
  const flags: { x: number; y: number }[] = [];
  for (let m = 0; m < wings; m++) {
    let last: readonly [number, number, number] | undefined;
    for (let i = 0; i < flagsPer; i++) {
      // Zwei Bögen je Flügel, aufgehängt am First und an den Ecken
      const u = (i + 0.5) / flagsPer;
      const arc = (u * 2) % 1;
      const high = u < 0.5 ? arc : 1 - arc;
      const x = wingX(m) + (u - 0.5) * wing;
      const y = eaves + 0.32 + high * 0.98 - Math.sin(arc * Math.PI) * 0.36;
      flags.push({ x, y });
      wimpel.setColorAt(flags.length - 1, tint.set([...runners.map(({ color }) => color), "#d9b25f"][i % 7]));
      const next = [x, y, front + 0.46] as const;
      if (last) trim.push(tinted(strut(last, next, 0.011, 0.011, 4), white));
      last = next;
    }
  }
  add(new T.Mesh(join(trim), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.15 })));
  add(glow.mesh);

  // Hecke zwischen Bahn und Tribüne
  const hedge = add(new T.Mesh(block(76, 0.62, 0.7, 34, 0.31, front + 1), new T.MeshLambertMaterial({ map: foliage([0.7, 0.7]), color: "#5f9a4a" })));
  const blooms: T.BufferGeometry[] = [];
  for (let i = 0; i < 150; i++)
    blooms.push(tinted(orb(-3.5 + i * 0.5, 0.6 + noise(i) * 0.1, front + 1.12 + noise(i + 8) * 0.24, 0.07, 0.06, 0.07, 5), ["#f2d060", "#e2514c", white][i % 3]));
  hedge.add(new T.Mesh(join(blooms), new T.MeshLambertMaterial({ vertexColors: true })));

  const pose = new T.Object3D();
  return (t: number, cheer: number) => {
    // `t` steht bei reduzierter Bewegung auf 0. `cheer` hebt das Wippen im Endspurt an.
    crowd.forEach((group, i) => (group.position.y = (0.025 + 0.075 * cheer) * Math.abs(Math.sin(t * (2.6 + 2.4 * cheer) + i * 1.05))));
    flags.forEach(({ x, y }, i) => {
      pose.position.set(x, y, front + 0.46);
      pose.rotation.set(0.24 + 0.26 * Math.sin(t * 3.1 + i * 0.7), 0.2 * Math.sin(t * 2.3 + i * 0.5), 0);
      pose.updateMatrix();
      wimpel.setMatrixAt(i, pose.matrix);
    });
    wimpel.instanceMatrix.needsUpdate = true;
  };
}

export function buildPark(add: Add, own: Own) {
  // Baumkronen aus drei zerbeulten Kugeln, unten dunkel und oben sonnig
  const crown = join(
    [[0, 0, 0, 1], [0.62, -0.28, 0.2, 0.7], [-0.58, -0.22, 0.26, 0.74]].map(([x, y, z, r], n) => {
      const g = new T.IcosahedronGeometry(r, 3);
      const { position } = g.attributes;
      const v = new T.Vector3();
      for (let i = 0; i < position.count; i++) {
        v.fromBufferAttribute(position, i);
        const bump = Math.sin(v.x * 7 + n) * Math.sin(v.y * 6.3 + n * 2) * Math.sin(v.z * 6.7);
        v.multiplyScalar(1 + 0.16 * bump);
        position.setXYZ(i, v.x + x, v.y * 0.92 + y, v.z + z);
      }
      g.computeVertexNormals();
      const colors: number[] = [];
      const [low, high, mix] = [new T.Color("#4c6a52"), new T.Color("#ffffff"), new T.Color()];
      for (let i = 0; i < position.count; i++) {
        mix.copy(low).lerp(high, Math.max(0, Math.min(1, position.getY(i) * 0.6 + 0.5)));
        colors.push(mix.r, mix.g, mix.b);
      }
      return g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    }),
  );
  const count = 44;
  const crowns = own(new T.InstancedMesh(crown, new T.MeshLambertMaterial({ map: foliage([3, 2]), vertexColors: true }), count));
  const stems = own(new T.InstancedMesh(new T.CylinderGeometry(0.16, 0.26, 3.4, 8), new T.MeshLambertMaterial({ map: planks("#6b4a32", "#2f1d12", "#91694a", [2, 1], 6) }), count));
  const matrix = new T.Matrix4();
  const tint = new T.Color();
  for (let i = 0; i < count; i++) {
    // Hinter der Tribüne eine lockere Reihe, an beiden Enden bis an die Bahn
    const x = -40 + i * 3.5 + noise(i) * 2;
    const aside = x < -6 || x > 74;
    const z = aside ? -7 - noise(i + 9) * 20 : -15.5 - noise(i + 9) * 15;
    const size = 1.9 + noise(i + 19) * 1.2;
    crowns.setMatrixAt(i, matrix.makeRotationY(noise(i + 29) * 6).scale(new T.Vector3(size, size * 1.1, size)).setPosition(x, 3.3 + size * 0.75, z));
    crowns.setColorAt(i, tint.set(["#5d9a48", "#7bae4c", "#4a8a4e", "#94b552"][i % 4]));
    stems.setMatrixAt(i, matrix.makeTranslation(x, 1.6, z));
  }
  add(crowns);
  add(stems);
  add(
    new T.Mesh(
      join([
        ridge({ x: 30, z: -52, width: 190, height: 7, depth: 14, foot: -0.1, low: "#6f9a58", high: "#a9c67e", seed: 11 }),
        ridge({ x: 30, z: -68, width: 220, height: 12, depth: 14, foot: -0.1, low: "#7c9c86", high: "#c2cfae", seed: 83 }),
      ]),
      new T.MeshLambertMaterial({ map: foliage([1, 1]), vertexColors: true }),
    ),
  );
}

export function buildSky() {
  const root = new T.Group();
  root.add(dome([[0, "#2f6fb8"], [0.3, "#5f9fd4"], [0.42, "#a5cbe0"], [0.475, "#e2dccb"], [0.5, haze], [0.6, "#dcc8a4"], [1, "#a89878"]]));
  const clouds = billows(9 * 9);
  for (let i = 0; i < 9; i++) cloud(clouds, -44 + i * 11 + noise(i) * 5, 5 + noise(i + 5) * 13, -66 + i * 0.4, 5 + noise(i + 15) * 4, i * 13, "#fffaf0", "#d9cfd0", 0.44);
  clouds.commit();
  clouds.mesh.renderOrder = -1;
  root.add(clouds.mesh);
  return root;
}

/* Zielbogen */

export function buildFinish(add: Add, knobs: T.BufferGeometry[]) {
  // Der Bogen steht knapp hinter der Linie und weit außen, damit er im Zielfoto keine Nase verdeckt.
  const [x, side, high] = [length + 0.45, edge + 1.15, 4.1];
  const pale: T.BufferGeometry[] = [];
  const gold: T.BufferGeometry[] = [...knobs];
  for (const z of [-side, side]) {
    pale.push(strut([x, 0.3, z], [x, high, z], 0.17, 0.13, 16), block(0.62, 0.34, 0.62, x, 0.17, z), block(0.5, 0.12, 0.5, x, high + 0.02, z));
    for (const y of [0.42, 1.5, high - 0.12]) gold.push(new T.TorusGeometry(0.18, 0.035, 8, 24).rotateX(Math.PI / 2).translate(x, y, z));
    gold.push(strut([x, high, z], [x, high + 1.75, z], 0.03, 0.022, 8), orb(x, high + 1.8, z, 0.075, 0.075, 0.075, 10));
  }
  // Tafel mit gewölbter Oberkante, Form in (z, y)
  const board = new T.Shape();
  board.moveTo(-side + 0.12, 0);
  board.lineTo(side - 0.12, 0);
  board.lineTo(side - 0.12, 0.72);
  board.quadraticCurveTo(0, 1.55, -side + 0.12, 0.72);
  board.closePath();
  const width = side * 2 - 0.24;
  const banner = canvas(1024, 160, (c) => {
    const px = 1024 / width;
    const g = c.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, "#14553f");
    g.addColorStop(1, "#0a2e22");
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 160);
    for (let i = 0; i < 24; i++) {
      c.fillStyle = (i + Math.floor(i / 4)) % 2 ? "#15110f" : white;
      for (const left of [0, 1024 - 4 * 26]) c.fillRect(left + (i % 4) * 26, 160 - (Math.floor(i / 4) + 1) * 26, 26, 26);
    }
    c.fillStyle = "#e6b84e";
    c.fillRect(0, 154, 1024, 6);
    for (const left of [106, 912]) c.fillRect(left, 0, 6, 160);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = `bold ${Math.round(0.88 * px)}px Georgia, serif`;
    c.strokeStyle = "#5a3a10";
    c.lineWidth = 8;
    c.strokeText("★  ZIEL  ★", 512, 92);
    c.fillStyle = "#f7e3ae";
    c.fillText("★  ZIEL  ★", 512, 92);
  });
  banner.repeat.set(1 / width, 1 / 1.6);
  banner.offset.set(0.5, 0);
  const sign = add(
    new T.Mesh(new T.ExtrudeGeometry(board, { depth: 0.1, bevelEnabled: false, curveSegments: 24 }), [
      new T.MeshLambertMaterial({ map: banner, emissive: "#ffffff", emissiveMap: banner, emissiveIntensity: 0.25 }),
      new T.MeshStandardMaterial({ color: palette.brass, metalness: 0.9, roughness: 0.3 }),
    ]),
  );
  // Vorderseite zeigt nach +x, dorthin blickt die Kamera beim Einlauf.
  sign.rotation.y = Math.PI / 2;
  sign.position.set(x - 0.05, high - 1, 0);
  add(new T.Mesh(join(pale), new T.MeshStandardMaterial({ color: white, roughness: 0.45, metalness: 0 })));
  add(new T.Mesh(join(gold), new T.MeshStandardMaterial({ color: palette.brass, metalness: 1, roughness: 0.28 })));

  // Zwei Zielfahnen teilen sich ein wehendes Tuch.
  const cloth = new T.PlaneGeometry(1.25, 0.8, 12, 1).translate(0.63, 0, 0);
  const flag = canvas(256, 160, (c) => {
    for (let i = 0; i < 40; i++) {
      c.fillStyle = (i + Math.floor(i / 8)) % 2 ? "#15110f" : white;
      c.fillRect((i % 8) * 32, Math.floor(i / 8) * 32, 32, 32);
    }
    grain(c, 0.1);
  });
  const fabric = new T.MeshLambertMaterial({ map: flag, side: T.DoubleSide });
  for (const z of [-side, side]) add(new T.Mesh(cloth, fabric)).position.set(x, high + 1.3, z);
  return (t: number) => {
    const { position } = cloth.attributes;
    for (let i = 0; i < position.count; i++) {
      const at = position.getX(i);
      position.setZ(i, Math.sin(at * 4.4 - t * 6) * 0.13 * at);
    }
    position.needsUpdate = true;
  };
}

/* Startboxen */

export function buildGate(add: Add, own: Own) {
  const [frame, pads]: T.BufferGeometry[][] = [[], []];
  for (let i = 0; i <= 6; i++) {
    const z = laneZ(i) + laneW / 2;
    for (const y of [0.7, 1.25, 2.62]) frame.push(strut([-2.6, y, z], [0.2, y, z], 0.035, 0.035, 8));
    for (const x of [-2.6, 0.2]) frame.push(strut([x, 0, z], [x, 2.75, z], 0.06, 0.06, 10));
    pads.push(block(2.5, 0.42, 0.1, -1.2, 0.98, z));
  }
  const reach = laneW * 3 + 0.1;
  frame.push(strut([-2.6, 2.75, -reach], [-2.6, 2.75, reach], 0.05, 0.05, 8));
  add(new T.Mesh(join(frame), new T.MeshStandardMaterial({ color: "#f3ead6", roughness: 0.4, metalness: 0.2 })));
  const quilt = stripes([0.8, 0.5], "#1d5540", "#174534");
  add(new T.Mesh(join(pads), new T.MeshLambertMaterial({ map: quilt })));

  // Balken mit den Startnummern
  const names = canvas(1536, 128, (c) => {
    c.fillStyle = "#123c2d";
    c.fillRect(0, 0, 1536, 128);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 84px system-ui, sans-serif";
    runners.forEach(({ color }, i) => {
      // Von vorn gesehen liegt Nummer 1 links.
      c.beginPath();
      c.roundRect(i * 256 + 68, 14, 120, 100, 26);
      c.fillStyle = color;
      c.fill();
      c.strokeStyle = "#e6b84e";
      c.lineWidth = 6;
      c.stroke();
      c.fillStyle = i === 3 || i === 5 ? "#15110f" : white;
      c.fillText(String(i + 1), i * 256 + 128, 68);
    });
    c.fillStyle = "#e6b84e";
    c.fillRect(0, 0, 1536, 5);
    c.fillRect(0, 123, 1536, 5);
  });
  const beam = add(new T.Mesh(new T.PlaneGeometry(laneW * 6, 0.54), new T.MeshLambertMaterial({ map: names, emissive: "#ffffff", emissiveMap: names, emissiveIntensity: 0.3 })));
  beam.rotation.y = Math.PI / 2;
  beam.position.set(0.33, 2.86, 0);
  add(new T.Mesh(block(0.2, 0.6, reach * 2, 0.22, 2.86, 0), new T.MeshLambertMaterial({ map: quilt })));

  // Zwei Gitterflügel je Box, sie schwingen mit dem Startschuss nach vorn auf.
  const wingW = laneW / 2 - 0.09;
  const lattice: T.BufferGeometry[] = [];
  for (const y of [0.45, 1.05, 1.65]) lattice.push(strut([0, y, 0], [0, y, wingW], 0.026, 0.026, 6));
  for (let i = 0; i < 4; i++) lattice.push(strut([0, 0.45, (i / 3) * wingW], [0, 1.65, (i / 3) * wingW], 0.02, 0.02, 6));
  const doors = own(new T.InstancedMesh(join(lattice), new T.MeshStandardMaterial({ color: palette.brass, metalness: 0.9, roughness: 0.32 }), 12));
  doors.frustumCulled = false;
  add(doors);
  const pose = new T.Object3D();
  return (open: number) => {
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      pose.position.set(0.24, 0, laneZ(Math.floor(i / 2)) + side * (laneW / 2 - 0.07));
      pose.rotation.y = side < 0 ? open * 1.5 : Math.PI - open * 1.5;
      pose.updateMatrix();
      doors.setMatrixAt(i, pose.matrix);
    }
    doors.instanceMatrix.needsUpdate = true;
  };
}
