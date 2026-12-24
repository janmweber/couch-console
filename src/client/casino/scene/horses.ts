import * as T from "three";
import { runners } from "../../../shared/casino/derby.ts";
import { grain, join, loft, mottle, orb, rand, strut, tile, tinted, type P3, type Station } from "./craft.ts";
import { clamp01, ease } from "./stage.ts";
import { canvas, palette } from "./textures.ts";

// Sechs Rennpferde mit Jockeys, Nase bei x = 0, Blick nach +x. Rumpf, Hals, Schweif und Jockey sind je ein Netz,
// die zweigliedrigen Beine aller Pferde liegen in drei Instanz-Netzen.

type Coat = { body: string; dark: string; mane: string; shin: string; socks: number[]; dappled?: boolean };
const coats: Coat[] = [
  { body: "#a8501f", dark: "#6a2d12", mane: "#d79a55", shin: "#8a3f1a", socks: [0, 3] }, // Fuchs
  { body: "#35303a", dark: "#17141a", mane: "#121014", shin: "#231f27", socks: [2] }, // Rappe
  { body: "#efe9de", dark: "#a69c94", mane: "#cfc6ba", shin: "#d5ccc0", socks: [] }, // Schimmel
  { body: "#7d4522", dark: "#2c1710", mane: "#17100d", shin: "#21150f", socks: [1] }, // Brauner
  { body: "#b3b6bf", dark: "#5b5e6a", mane: "#4c4f5b", shin: "#70737f", socks: [], dappled: true }, // Apfelschimmel
  { body: "#4f3021", dark: "#1d110c", mane: "#120b08", shin: "#1f130e", socks: [1, 2] }, // Dunkelbrauner
];
const cream = "#f7efdc";
const leather = "#2b1912";
const legCount = runners.length * 4;

/* Maße des Pferds */

const hub = { x: -1.15, y: 1.1 }; // Drehpunkt des Rumpfs
const poll = { x: -0.78, y: 1.4 }; // Ansatz des Halses
const dock = { x: -1.98, y: 1.42 }; // Ansatz des Schweifs
const trunk: Station[] = [
  [-2.03, 1.27, 0.02, 0.02], [-1.99, 1.27, 0.14, 0.12], [-1.88, 1.27, 0.26, 0.22], [-1.68, 1.255, 0.345, 0.295],
  [-1.42, 1.225, 0.325, 0.285], [-1.16, 1.195, 0.33, 0.295], [-0.94, 1.21, 0.355, 0.29], [-0.75, 1.25, 0.345, 0.255],
  [-0.6, 1.28, 0.27, 0.205], [-0.5, 1.29, 0.15, 0.125], [-0.46, 1.29, 0.02, 0.02],
];
const neck: Station[] = [
  [-0.93, 1.24, 0.2, 0.14], [-0.82, 1.34, 0.29, 0.185], [-0.69, 1.5, 0.245, 0.15], [-0.58, 1.66, 0.195, 0.118],
  [-0.48, 1.81, 0.155, 0.096], [-0.4, 1.92, 0.13, 0.086], [-0.35, 1.98, 0.05, 0.04],
];
const head: Station[] = [
  [-0.47, 1.965, 0.03, 0.03], [-0.43, 1.945, 0.1, 0.076], [-0.35, 1.905, 0.13, 0.092], [-0.24, 1.85, 0.108, 0.076],
  [-0.14, 1.795, 0.08, 0.058], [-0.06, 1.75, 0.077, 0.06], [-0.015, 1.725, 0.052, 0.044], [0, 1.717, 0.01, 0.01],
];
// Ring der Haut an einer Stelle, für alles, was dem Pferd passgenau aufliegt.
function ringAt(line: readonly Station[], x: number): Station {
  const i = Math.max(1, line.findIndex(([at]) => at >= x));
  const [a, b] = [line[i - 1], line[i]];
  const f = (x - a[0]) / (b[0] - a[0]);
  return [x, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f];
}

// Decke, Sattel oder Gurt: Bogen über den Rumpf von −reach bis +reach (0 = Rücken), `off` Abstand zum Fell.
function drape(from: number, to: number, reach: number, off: (u: number) => number) {
  const [cols, rows] = [8, 28];
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= cols; i++) {
    const [x, y, a, b] = ringAt(trunk, from + ((to - from) * i) / cols);
    for (let j = 0; j <= rows; j++) {
      const w = (j / rows) * 2 * reach - reach;
      position.push(x, y + Math.cos(w) * (a + off(i / cols)), Math.sin(w) * (b + off(i / cols)));
      uv.push(i / cols, 1 - j / rows);
      if (i === cols || j === rows) continue;
      const p = i * (rows + 1) + j;
      const q = p + rows + 1;
      index.push(p, p + 1, q, p + 1, q + 1, q);
    }
  }
  const g = new T.BufferGeometry();
  g.setIndex(index);
  g.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/* Texturen */

// Feines Fell in fast Weiß, die Farbe kommt aus den Ecken. `dappled` legt die hellen Äpfel darüber.
function fur(dappled: boolean) {
  return tile(256, [1, 1], (c) => {
    c.fillStyle = "#f1f1f1";
    c.fillRect(0, 0, 256, 256);
    mottle(c, ["#c4c4c4", "#ffffff"], 30, 20, 70, 0.4);
    const r = rand(61);
    if (dappled)
      for (let i = 0; i < 90; i++) {
        const [x, y, q] = [r() * 256, r() * 256, 7 + r() * 9];
        const g = c.createRadialGradient(x, y, 0, x, y, q);
        g.addColorStop(0, "rgba(255,255,255,.95)");
        g.addColorStop(0.55, "rgba(255,255,255,.55)");
        g.addColorStop(0.85, "rgba(96,98,112,.4)");
        g.addColorStop(1, "rgba(96,98,112,0)");
        c.fillStyle = g;
        c.fillRect(x - q, y - q, q * 2, q * 2);
      }
    for (let i = 0; i < 1700; i++) {
      c.fillStyle = i % 2 ? "rgba(0,0,0,.09)" : "rgba(255,255,255,.22)";
      c.fillRect(r() * 256, r() * 256, 1.2, 4 + r() * 9);
    }
    grain(c, 0.08);
  });
}

const cell = 256;
// Obere Reihe: Rennfarben der Jockeys. Untere Reihe: Satteldecken, die Nummer steht auf beiden Seiten richtig herum.
function colours() {
  return canvas(cell * runners.length, cell * 2, (c) => {
    const star = (x: number, y: number, r: number) => {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const [w, q] = [(i / 5) * Math.PI - Math.PI / 2, i % 2 ? r * 0.42 : r];
        c.lineTo(x + Math.cos(w) * q, y + Math.sin(w) * q);
      }
      c.fill();
    };
    const diamond = (x: number, y: number, r: number) => {
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x + r * 0.7, y);
      c.lineTo(x, y + r);
      c.lineTo(x - r * 0.7, y);
      c.fill();
    };
    const spread = (mark: (x: number, y: number) => void) => {
      for (let row = 0; row < 5; row++) for (let i = 0; i < 6; i++) mark(((i + (row % 2) / 2 + 0.25) * cell) / 6, ((row + 0.5) * cell) / 5);
    };
    const accents = [cream, cream, "#f2d060", "#2a2320", "#f2d060", "#c0272d"];
    runners.forEach(({ color }, i) => {
      c.save();
      c.beginPath();
      c.rect(i * cell, 0, cell, cell * 2);
      c.clip();
      c.translate(i * cell, 0);
      c.fillStyle = color;
      c.fillRect(0, 0, cell, cell * 2);
      c.fillStyle = accents[i];
      if (i === 0) for (let x = 0; x < 6; x++) c.fillRect((x * cell) / 6, 0, cell / 12, cell);
      else if (i === 3) for (let y = 0; y < 4; y++) c.fillRect(0, (y * cell) / 4 + 12, cell, cell / 9);
      else spread(i === 1 || i === 4 ? (x, y) => diamond(x, y, 24) : (x, y) => star(x, y, 20));
      c.translate(0, cell);
      const sheen = c.createLinearGradient(0, 0, 0, cell);
      sheen.addColorStop(0, "rgba(20,8,8,.3)");
      sheen.addColorStop(0.5, "rgba(255,255,255,.12)");
      sheen.addColorStop(1, "rgba(20,8,8,.3)");
      c.fillStyle = sheen;
      c.fillRect(0, 0, cell, cell);
      c.strokeStyle = "#e6b84e";
      c.lineWidth = 20;
      c.strokeRect(4, 2, cell - 8, cell - 4);
      c.strokeStyle = "rgba(60,30,8,.55)";
      c.lineWidth = 3;
      c.strokeRect(17, 14, cell - 34, cell - 28);
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.font = "900 150px system-ui, sans-serif";
      for (const turn of [0, Math.PI]) {
        c.save();
        c.translate(cell * 0.37, cell * (turn ? 0.16 : 0.84)); // hinter dem Stiefel des Jockeys
        c.rotate(turn);
        c.scale(1, 0.46); // Die Decke ist gut doppelt so lang wie breit.
        c.lineJoin = "round";
        c.lineWidth = 16;
        const light = i === 3 || i === 5;
        c.strokeStyle = light ? "rgba(255,250,240,.85)" : "rgba(21,17,15,.6)";
        c.strokeText(String(i + 1), 0, 6);
        c.fillStyle = light ? "#15110f" : "#fffaf0";
        c.fillText(String(i + 1), 0, 6);
        c.restore();
      }
      c.restore();
    });
  });
}
// Verschiebt die Texturkoordinaten eines Teils in sein Feld. Reihe 0 liegt oben.
function into(g: T.BufferGeometry, runner: number, row: 0 | 1) {
  const { uv } = g.attributes;
  let far = 1;
  for (let i = 0; i < uv.count; i++) far = Math.max(far, uv.getY(i));
  const inset = (t: number) => 0.015 + 0.97 * clamp01(t);
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (runner + inset(uv.getX(i))) / runners.length, (1 - row + inset(uv.getY(i) / far)) / 2);
  return g;
}

/* Bauteile */

function buildTrunk({ body, dark }: Coat) {
  return join([
    loft(trunk, 22, (t, side) => (side > 2.35 && t < 0.95 ? dark : body)),
    // Muskeln an Schulter und Keule
    ...[-1, 1].flatMap((s) => [
      tinted(orb(-1.69, 1.18, s * 0.165, 0.22, 0.29, 0.135, 14), body),
      tinted(orb(-0.75, 1.2, s * 0.145, 0.165, 0.27, 0.115, 14), body),
    ]),
    tinted(drape(-1.05, -0.97, Math.PI, () => 0.014), leather),
    // Flacher Ledersattel mit leicht erhöhtem Vorder- und Hinterzwiesel
    tinted(drape(-1.38, -1, 0.92, (u) => 0.03 + 0.05 * (2 * Math.abs(u - 0.5)) ** 3), leather),
  ]).translate(-hub.x, -hub.y, 0);
}

function buildNeck({ body, dark, mane }: Coat) {
  const parts = [
    loft(neck, 18, body),
    // Weiße Blesse auf dem Nasenrücken, dunkles Maul
    loft(head, 18, (t, side) => (t > 0.74 ? dark : t > 0.2 && side < 0.5 ? "#fff8ec" : body)),
  ];
  for (const s of [-1, 1]) {
    parts.push(
      tinted(new T.ConeGeometry(0.036, 0.15, 8).scale(1, 1, 0.6).rotateX(s * 0.24).rotateZ(0.18).translate(-0.43, 2.09, s * 0.052), body),
      tinted(orb(-0.335, 1.945, s * 0.082, 0.026, 0.026, 0.016, 8), "#0e0a09"),
      tinted(orb(-0.326, 1.954, s * 0.094, 0.007, 0.007, 0.005, 5), "#ffffff"),
      tinted(orb(-0.028, 1.75, s * 0.043, 0.015, 0.02, 0.012, 7), "#120c0b"),
      // Zaumzeug: Backenstück und Zügel bis zu den Händen
      tinted(strut([-0.41, 1.99, s * 0.082], [-0.12, 1.755, s * 0.062], 0.009, 0.009, 5), leather),
      tinted(orb(-0.115, 1.75, s * 0.066, 0.02, 0.02, 0.01, 8), palette.brass),
      tinted(strut([-0.115, 1.745, s * 0.066], [-0.72, 1.86, s * 0.1], 0.008, 0.008, 5), leather),
    );
  }
  // Nasen- und Stirnriemen sitzen knapp über der Haut.
  for (const x of [-0.17, -0.37]) {
    const line = [x - 0.014, x + 0.014].map((at): Station => {
      const [px, py, a, b] = ringAt(head, at);
      return [px, py, a + 0.009, b + 0.009];
    });
    parts.push(loft(line, 18, leather));
  }
  // Mähne: Kamm entlang der Halsoberseite, Strähnen wehen nach hinten.
  const crest = neck.slice(1).map(([x, y, a], i): P3 => {
    const [from, to] = [neck[i], neck[Math.min(neck.length - 1, i + 2)]];
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return [x - ((to[1] - from[1]) / len) * a * 0.96, y + ((to[0] - from[0]) / len) * a * 0.96, 0];
  });
  for (let i = 0; i < crest.length - 1; i++)
    for (let j = 0; j < 3; j++) {
      const f = j / 3;
      const [x, y] = [0, 1].map((n) => crest[i][n] + (crest[i + 1][n] - crest[i][n]) * f);
      const side = (i * 3 + j) % 2 ? 1 : -1;
      parts.push(
        tinted(orb(x, y, 0, 0.055, 0.05, 0.03, 8), mane),
        tinted(strut([x + 0.02, y + 0.01, side * 0.014], [x - 0.15, y + 0.035 - 0.03 * j, side * 0.06], 0.034, 0.005, 6), mane),
      );
    }
  parts.push(tinted(strut([-0.42, 2.06, 0], [-0.27, 1.965, 0.02], 0.034, 0.006, 6), mane)); // Schopf
  return join(parts).translate(-poll.x, -poll.y, 0);
}

const tailUpper: Station[] = [[0.03, 0.02, 0.02, 0.02], [0, 0, 0.045, 0.045], [-0.05, -0.1, 0.066, 0.056], [-0.09, -0.24, 0.082, 0.064], [-0.11, -0.36, 0.08, 0.06], [-0.115, -0.42, 0.03, 0.03]];
const tailLower: Station[] = [[0, 0.06, 0.03, 0.03], [0, 0, 0.078, 0.058], [-0.02, -0.16, 0.082, 0.054], [-0.05, -0.32, 0.06, 0.038], [-0.08, -0.46, 0.028, 0.02], [-0.1, -0.54, 0.005, 0.005]];

function buildJockey(runner: number) {
  const { color } = runners[runner];
  const silk: T.BufferGeometry[] = [
    // Tief über den Hals gebeugter Rücken
    loft([[-1.4, 1.84, 0.02, 0.02], [-1.35, 1.87, 0.1, 0.11], [-1.24, 1.93, 0.135, 0.142], [-1.08, 2, 0.13, 0.15], [-0.93, 2.055, 0.125, 0.165], [-0.83, 2.09, 0.09, 0.12], [-0.77, 2.11, 0.045, 0.05]], 16, cream),
    new T.SphereGeometry(0.125, 18, 9, 0, Math.PI * 2, 0, Math.PI * 0.54).scale(1.08, 1, 0.96).rotateZ(-0.12).translate(-0.665, 2.215, 0),
  ];
  const plain: T.BufferGeometry[] = [
    tinted(orb(-0.65, 2.18, 0, 0.1, 0.11, 0.092, 14), "#eebd94"),
    // Rennbrille mit Band und Schirm
    tinted(orb(-0.568, 2.192, 0, 0.034, 0.036, 0.078, 12), "#1c2a3a"),
    tinted(orb(-0.546, 2.2, 0.028, 0.014, 0.014, 0.03, 8), "#9fd8ff"),
    tinted(new T.TorusGeometry(0.106, 0.011, 6, 24).rotateX(Math.PI / 2).translate(-0.655, 2.2, 0), "#15110f"),
    tinted(orb(-0.55, 2.236, 0, 0.095, 0.011, 0.082, 12), "#15110f"),
    tinted(orb(-0.665, 2.337, 0, 0.018, 0.014, 0.018, 7), "#e6b84e"),
  ];
  for (const s of [-1, 1]) {
    const [shoulder, elbow, wrist]: P3[] = [[-0.89, 2.05, s * 0.145], [-0.84, 1.885, s * 0.215], [-0.735, 1.865, s * 0.11]];
    const [hip, knee, ankle, toe]: P3[] = [[-1.28, 1.87, s * 0.085], [-0.96, 1.72, s * 0.275], [-1.15, 1.45, s * 0.325], [-1, 1.4, s * 0.335]];
    silk.push(strut(shoulder, elbow, 0.055, 0.046, 9), strut(elbow, wrist, 0.045, 0.034, 9), orb(...shoulder, 0.06, 0.06, 0.06, 9), orb(...elbow, 0.047, 0.047, 0.047, 9));
    plain.push(
      tinted(orb(-0.715, 1.862, s * 0.1, 0.036, 0.032, 0.032, 8), "#ffffff"),
      tinted(strut(hip, knee, 0.094, 0.064, 10), cream),
      tinted(orb(...knee, 0.066, 0.066, 0.066, 10), cream),
      tinted(strut(knee, ankle, 0.062, 0.043, 10), "#17120f"),
      tinted(strut(ankle, toe, 0.045, 0.034, 8), "#17120f"),
      tinted(orb(...toe, 0.036, 0.032, 0.034, 8), "#17120f"),
      tinted(strut([-1.05, 1.58, s * 0.31], [-1.06, 1.38, s * 0.335], 0.009, 0.009, 5), "#b9bcc4"),
      tinted(strut([knee[0] + 0.02, knee[1] - 0.045, knee[2]], [knee[0] - 0.01, knee[1] - 0.075, knee[2] + s * 0.004], 0.067, 0.064, 10), color),
    );
  }
  plain.push(tinted(strut([-0.7, 1.87, 0.12], [-1.06, 1.76, 0.42], 0.009, 0.005, 5), "#15110f")); // Gerte
  const shift = (g: T.BufferGeometry) => g.translate(-hub.x, -hub.y, 0);
  return {
    silk: shift(join(silk.map((g) => into(g, runner, 0)))),
    plain: shift(join(plain)),
    cloth: shift(into(drape(-1.47, -0.9, 2.06, () => 0.02), runner, 1)),
  };
}

/* Gang */

const upperLength = 0.5;
const strideOf = 2.7; // Bogenmaß je Meter, ein Galoppsprung misst 2,33 m
const stance = 0.28;
const reach = 0.36;
const landings = [0.4, 0.54, 0, 0.13]; // vorn links, vorn rechts, hinten links, hinten rechts: vier Takte, dann Schwebe
const turn = Math.PI * 2;

// Winkel des Oberschenkels und Beugung des Gelenks. Am Boden wandert der Huf genau mit der Strecke nach hinten.
function legAt(cycle: number, front: boolean) {
  const p = cycle - Math.floor(cycle);
  if (p < stance) return [reach * (1 - (2 * p) / stance), 0] as const;
  const q = (p - stance) / (1 - stance);
  return [
    -reach + 2 * reach * ease(q) - 0.3 * Math.sin(turn * q),
    (front ? 1.7 : 1.35) * Math.sin(Math.PI * q ** 0.8) ** 1.4,
  ] as const;
}

export type Gait = {
  x: number; // Nase auf der Bahn
  pace: number; // 0 = steht, 1 = voller Galopp
  joy: number; // Freudensprung des Siegers
  t: number; // s, 0 bei reduzierter Bewegung
};

export function buildHorses(own: <R extends { dispose(): void }>(resource: R) => R, laneZ: (i: number) => number) {
  const root = new T.Group();
  const hair = [false, true].map(
    (dappled) => new T.MeshStandardMaterial({ map: fur(dappled), vertexColors: true, roughness: 0.58, metalness: 0 }),
  );
  const atlas = new T.MeshStandardMaterial({ map: colours(), roughness: 0.5, metalness: 0, side: T.DoubleSide });
  const plainSkin = hair[0];
  const mesh = (g: T.BufferGeometry, m: T.Material, parent: T.Object3D) => {
    const o = new T.Mesh(g, m);
    parent.add(o);
    return o;
  };
  const joint = (parent: T.Object3D, x: number, y: number) => {
    const g = new T.Group();
    g.position.set(x, y, 0);
    parent.add(g);
    return g;
  };
  const herd = coats.map((coat, i) => {
    const body = joint(root, 0, hub.y);
    body.position.z = laneZ(i);
    const skin = hair[coat.dappled ? 1 : 0];
    mesh(buildTrunk(coat), skin, body);
    const throat = joint(body, poll.x - hub.x, poll.y - hub.y);
    mesh(buildNeck(coat), skin, throat);
    const tail = joint(body, dock.x - hub.x, dock.y - hub.y);
    mesh(loft(tailUpper, 12, coat.mane), plainSkin, tail);
    const tip = joint(tail, -0.112, -0.36);
    mesh(loft(tailLower, 12, coat.mane), plainSkin, tip);
    const { silk, plain, cloth } = buildJockey(i);
    mesh(cloth, atlas, body);
    const rider = joint(body, 0, 0);
    mesh(silk, atlas, rider);
    mesh(plain, plainSkin, rider);
    return { body, throat, tail, tip, rider };
  });

  const legs = (g: T.BufferGeometry, m: T.Material) => {
    const o = own(new T.InstancedMesh(g, m, legCount));
    o.frustumCulled = false;
    root.add(o);
    return o;
  };
  const upper = legs(
    loft([[0, 0.12, 0.03, 0.03], [0, 0.04, 0.13, 0.085], [0, -0.08, 0.142, 0.094], [0, -0.24, 0.1, 0.074], [0, -0.4, 0.066, 0.055], [0, -0.5, 0.064, 0.055], [0, -0.55, 0.02, 0.02]], 12, "#ffffff"),
    plainSkin,
  );
  const lower = legs(
    loft([[0, 0.05, 0.02, 0.02], [0, 0.01, 0.06, 0.052], [0, -0.08, 0.05, 0.043], [0, -0.26, 0.035, 0.032], [0, -0.38, 0.038, 0.034], [0, -0.43, 0.049, 0.042], [0.015, -0.49, 0.042, 0.037], [0.025, -0.53, 0.03, 0.03]], 10, "#ffffff"),
    plainSkin,
  );
  const hoofs = legs(tinted(new T.CylinderGeometry(0.046, 0.07, 0.09, 10).translate(0.03, -0.535, 0), "#241a16"), plainSkin);
  const tint = new T.Color();
  for (let i = 0; i < legCount; i++) {
    const { body, shin, socks } = coats[Math.floor(i / 4)];
    upper.setColorAt(i, tint.set(body));
    lower.setColorAt(i, tint.set(socks.includes(i % 4) ? "#f3ebe0" : shin));
  }

  const pose = new T.Object3D();
  return {
    root,
    set(i: number, { x, pace, joy, t }: Gait) {
      const { body, throat, tail, tip, rider } = herd[i];
      const beat = (x * strideOf) / turn + i * 0.21;
      const swing = (at: number) => Math.cos(turn * (beat - at));
      const idle = 1 - pace;
      const breath = Math.sin(t * 1.7 + i * 2.1);
      const lift = pace * 0.055 * swing(0.9) + joy + idle * 0.006 * breath;
      const pitch = pace * 0.05 * swing(0.02) + joy * 0.9;
      body.position.set(x + hub.x, hub.y + lift, laneZ(i));
      body.rotation.z = pitch;
      throat.rotation.z = pace * (0.075 * swing(0.55) - 0.06) + idle * (0.07 + 0.045 * Math.sin(t * 1.3 + i * 1.9));
      tail.rotation.set(0, idle * 0.24 * Math.sin(t * 1.9 + i), -pace * (0.98 + 0.16 * swing(0.3)));
      tip.rotation.set(0, pace * 0.3 * swing(0.6), idle * 0.1 * breath - pace * (0.2 + 0.36 * swing(0.12)));
      // Der Jockey federt den Sprung ab.
      rider.position.set(pace * 0.022 * swing(0.4), -pace * 0.03 * swing(0.9) + 0.018 * pace, 0);
      rider.rotation.z = -pitch * 0.6 + joy * 0.8;

      const [cos, sin] = [Math.cos(pitch), Math.sin(pitch)];
      for (let leg = 0; leg < 4; leg++) {
        const front = leg < 2;
        const [hx, hy] = [(front ? -0.75 : -1.7) - hub.x, (front ? 1.1 : 1.11) - hub.y];
        const [px, py] = [body.position.x + hx * cos - hy * sin, body.position.y + hx * sin + hy * cos];
        const [a, flex] = legAt(beat - landings[leg], front);
        const rest = front ? [0.02, 0.02] : [-0.12, -0.24]; // Hinten steht das Sprunggelenk leicht angewinkelt.
        const thigh = pace * a + idle * rest[0] + (front ? joy * 2.6 : 0);
        const bend = pace * flex + idle * rest[1] + (front ? joy * 5 : 0);
        const z = laneZ(i) + (leg % 2 ? 1 : -1) * (front ? 0.13 : 0.15);
        pose.position.set(px, py, z);
        pose.rotation.set(0, 0, thigh);
        const thick = front ? 1 : 1.24;
        pose.scale.set(thick, 1, thick);
        pose.updateMatrix();
        const n = i * 4 + leg;
        upper.setMatrixAt(n, pose.matrix);
        pose.position.set(px + Math.sin(thigh) * upperLength, py - Math.cos(thigh) * upperLength, z);
        pose.rotation.z = thigh - bend;
        pose.scale.setScalar(1);
        pose.updateMatrix();
        lower.setMatrixAt(n, pose.matrix);
        hoofs.setMatrixAt(n, pose.matrix);
      }
    },
    commit() {
      upper.instanceMatrix.needsUpdate = lower.instanceMatrix.needsUpdate = hoofs.instanceMatrix.needsUpdate = true;
    },
  };
}
