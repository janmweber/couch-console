// Ebbe & Flut: der Kai des Schatz-Hafens – schwere Natursteinmauern mit Randsteinen, Eckblöcken und nassem Fuß, breite Treppen
// ins Wasser, das Pflaster und darauf eine durchsichtige Lage mit Verwitterung und weichen Kontaktschatten.
import * as T from "three";
import { towerIds, towerSpots } from "../../../../shared/partyBoards/harbor.ts";
import { hash, meshOf, mix, noise, type Builder, type P3 } from "../craft.ts";
import type { Patch } from "../relief.ts";
import { basinEdge, fields, flight, landing, quayEdge, sea, split, treads, type P2 } from "./layout.ts";
import { panels, span, type Looks, type Panels } from "./stone.ts";

/* Mauern */

// Querschnitt von oben nach unten: Meter vor der Kaikante und Höhe, dazu der Ton der Steine an dieser Stelle
type Cut = readonly [out: number, y: number, tone: string];
const kerbCut: readonly Cut[] = [
  [-0.4, 0, "#c9c0b0"],
  [-0.38, 0.06, "#f4eee2"],
  [0.05, 0.06, "#ffffff"],
  [0.09, 0.025, "#f6efe2"],
  [0.09, -0.17, "#bdb29e"],
  [0, -0.18, "#5d5446"],
];
// Unter dem Randstein trocken, am Wasser ein dunkler, nasser Sockel mit grünem Rand
const wallCut: readonly Cut[] = [
  [0, -0.17, "#8b8170"],
  [0.01, -0.34, "#e6dcca"],
  [0.03, sea + 0.46, "#d6cbb8"],
  [0.05, sea + 0.33, "#958c79"],
  [0.06, sea + 0.17, "#666553"],
  [0.17, sea + 0.15, "#5d6350"],
  [0.2, sea + 0.03, "#464f40"],
  [0.22, -2.5, "#39443a"],
];

// Zieht den Querschnitt an einem Umriss entlang. away: 1 vom Umriss nach außen, −1 nach innen ins Becken
function sweep(p: Panels, points: readonly P2[], cut: readonly Cut[], away: 1 | -1, scale: number, whole: boolean) {
  const count = points.length;
  const sides = points.map(([x, z], i) => {
    const [bx, bz] = points[(i + 1) % count];
    const long = Math.hypot(bx - x, bz - z);
    return { long, nx: (away * (bz - z)) / long, nz: (-away * (bx - x)) / long };
  });
  // An Ecken läuft die Kante auf der Winkelhalbierenden weiter, so bleibt jeder Absatz überall gleich breit.
  const corners = sides.map((s, i) => {
    const before = sides[(i + count - 1) % count];
    const k = 1 + before.nx * s.nx + before.nz * s.nz;
    return { x: (before.nx + s.nx) / k, z: (before.nz + s.nz) / k };
  });
  const lengths = [0];
  for (let j = 1; j < cut.length; j++) lengths.push(lengths[j - 1] + Math.hypot(cut[j][0] - cut[j - 1][0], cut[j][1] - cut[j - 1][1]));
  const total = lengths[cut.length - 1];
  const v = (j: number) => (whole ? 1 - lengths[j] / total : -lengths[j] / scale);
  const spot = (i: number, j: number): P3 => {
    const [x, z] = points[i % count],
      c = corners[i % count],
      [out, y] = cut[j];
    return [x + c.x * out, y, z + c.z * out];
  };
  let run = 0;
  sides.forEach(({ long }, i) => {
    // Vom Wasser aus gesehen läuft der äußere Umriss nach links, der des Beckens nach rechts.
    const [left, right] = away > 0 ? [i + 1, i] : [i, i + 1];
    const [u0, u1] = away > 0 ? [-(run + long) / scale, -run / scale] : [run / scale, (run + long) / scale];
    for (let j = 1; j < cut.length; j++)
      p.quad([spot(left, j), spot(right, j), spot(right, j - 1), spot(left, j - 1)], [u0, u1, v(j), v(j - 1)], cut[j][2], cut[j - 1][2]);
    run += long;
  });
}

// Eckblöcke: Wo der Kai rechtwinklig vorspringt, sitzen abwechselnd lange und kurze Quader mit einer Deckplatte.
function buildCorners(stone: Builder, edge: readonly P2[], away: 1 | -1) {
  edge.forEach(([x, z], i) => {
    const [px, pz] = edge[(i + edge.length - 1) % edge.length],
      [nx, nz] = edge[(i + 1) % edge.length];
    const a = Math.hypot(x - px, z - pz),
      b = Math.hypot(nx - x, nz - z);
    const [ax, az, cx, cz] = [(x - px) / a, (z - pz) / a, (nx - x) / b, (nz - z) / b];
    if (away * (ax * cz - az * cx) < 0.9 || Math.min(a, b) < 0.7) return;
    // Beide Mauern liegen auf den Achsen, die Mitte des Pfeilers rückt entlang beider nach innen.
    const inX = cx - ax,
      inZ = cz - az;
    const put = (tone: string, w: number, h: number, d: number, y: number, out: number) => stone.box(tone, [w, h, d], { at: [x + inX * (w / 2 - out), y, z + inZ * (d / 2 - out)] });
    for (let n = 0; n < 4; n++) {
      const y = -0.36 - n * 0.36;
      const wet = y < sea + 0.3;
      const long = n % 2;
      put(wet ? "#6f6e5b" : ["#efe6d6", "#ddd2be"][long], long ? 0.74 : 0.52, 0.34, long ? 0.52 : 0.74, y, 0.1);
    }
    put("#fbf5ea", 0.8, 0.24, 0.8, 0.02, 0.15);
  });
}

/* Pflaster */

const area = { x: -13.6, z: -12.9, w: 26.5, d: 21.9 } as const;
function plate(y: number, uvOf: (x: number, z: number) => readonly [number, number]) {
  const outline = (edge: readonly P2[]) => edge.map(([x, z]) => new T.Vector2(x, -z));
  const shape = new T.Shape(outline(quayEdge));
  shape.holes.push(new T.Path(outline(basinEdge)));
  const g = new T.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0);
  const { position, uv } = g.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, ...uvOf(position.getX(i), position.getZ(i)));
  return g;
}

const lane = fields.filter((f) => f.zone !== "bridge");
// Laufweg, Flecken und Kontaktschatten, einmal für den ganzen Kai von oben gemalt
function patina(shades: readonly Patch[], sharp: number) {
  const k = 72;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(area.w * k);
  canvas.height = Math.round(area.d * k);
  const c = canvas.getContext("2d")!;
  const px = (x: number) => (x - area.x) * k,
    pz = (z: number) => (z - area.z) * k;
  const trace = (points: readonly P2[]) => {
    c.beginPath();
    points.forEach(([x, z], i) => c[i ? "lineTo" : "moveTo"](px(x), pz(z)));
    c.closePath();
  };
  const spot = (x: number, z: number, r: number, stops: readonly (readonly [number, string])[]) => {
    const g = c.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), r * k);
    for (const [s, tone] of stops) g.addColorStop(s, tone);
    c.fillStyle = g;
    c.fillRect(px(x) - r * k, pz(z) - r * k, 2 * r * k, 2 * r * k);
  };
  // Der Weg ist nur etwas heller getreten als der Platz, seine Einfassung eine feine Fuge.
  const walk = (width: number, style: string) => {
    trace(lane.map(({ x, z }): P2 => [x, z]));
    c.lineJoin = "round";
    c.lineWidth = width * k;
    c.strokeStyle = style;
    c.stroke();
  };
  walk(2.02, "#2a241c4a");
  c.globalCompositeOperation = "destination-out";
  walk(1.94, "#000");
  c.globalCompositeOperation = "source-over";
  walk(1.94, "#fff4dc26");
  // Um jeden Turm liegt ein Kranz aus Randsteinen im Pflaster.
  for (const id of towerIds) {
    const { x, z } = towerSpots[id];
    for (const [r, width, style] of [[1.72, 0.2, "#e9dfcb52"], [1.83, 0.03, "#2a241c66"], [1.61, 0.03, "#2a241c66"]] as const) {
      c.beginPath();
      c.arc(px(x), pz(z), r * k, 0, 2 * Math.PI);
      c.lineWidth = width * k;
      c.strokeStyle = style;
      c.stroke();
    }
  }
  // Feuchte, verwitterte und ausgebleichte Stellen
  for (let i = 0; i < 300; i++) {
    const tone = i % 3 ? "#352d22" : "#fff6e2";
    spot(area.x + area.w * hash(i + 0.13), area.z + area.d * hash(i + 0.77), 0.3 + 1.1 * hash(i + 0.31), [[0, tone + (i % 3 ? "2a" : "24")], [1, tone + "00"]]);
  }
  // Zur Mauer hin dunkler, dazu Moos und Gras in den Fugen
  for (const edge of [quayEdge, basinEdge]) {
    for (const width of [0.9, 1.3, 1.8]) {
      trace(edge);
      c.lineWidth = width * k;
      c.strokeStyle = "#2c261c16";
      c.stroke();
    }
    split(edge, 0.55).forEach(([x, z], i) => {
      const seed = i * 13 + x;
      if (hash(seed) < 0.5) return;
      c.fillStyle = hash(seed + 1) > 0.5 ? "#5c6f3a66" : "#76824a52";
      for (let m = 0; m < 6; m++) {
        c.beginPath();
        c.ellipse(px(x + 1.1 * (hash(seed + m) - 0.5)), pz(z + 1.1 * (hash(seed + m + 0.5) - 0.5)), 2 + 5 * hash(seed + m + 0.2), 2 + 3 * hash(seed + m + 0.7), m, 0, 2 * Math.PI);
        c.fill();
      }
    });
  }
  for (const { x, z, r } of shades) spot(x, z, r, [[0, "#1d160fa8"], [0.5, "#1d160f6e"], [0.78, "#1d160f26"], [1, "#1d160f00"]]);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = sharp;
  return map;
}

export function createQuay(looks: Looks, shades: readonly Patch[], sharp: number, stone: Builder) {
  const root = new T.Group();
  const wall = panels(),
    kerb = panels();
  for (const [edge, away] of [[quayEdge, 1], [basinEdge, -1]] as const) {
    const points = split(edge);
    sweep(wall, points, wallCut, away, span.wall, false);
    sweep(kerb, points, kerbCut, away, span.kerb, true);
    buildCorners(stone, edge, away);
  }
  buildFlight(wall, flight, treads.flight);
  buildFlight(wall, landing, treads.landing);
  // Wangen neben der großen Treppe
  for (const s of [-1, 1]) {
    const x = flight.x + s * (flight.half + 0.17);
    stone.box("#e9dfcd", [0.36, 2.2, 0.86], { at: [x, -1.32, flight.z + 1.24] });
    stone.box("#fbf5ea", [0.46, 0.14, 0.98], { at: [x, -0.2, flight.z + 1.24] });
    stone.box("#8a8572", [0.36, 1.8, 0.62], { at: [x, -1.62, flight.z + 1.86] });
  }
  // Leichte Unregelmäßigkeit: Die Steine sind nicht überall gleich hell.
  const walls = wall.build();
  const { position, color } = walls.attributes;
  for (let i = 0; i < color.count; i++) {
    const s = 0.8 + 0.34 * noise(position.getX(i) * 0.9 + 20, position.getZ(i) * 0.9 + position.getY(i) * 1.4);
    color.setXYZ(i, color.getX(i) * s, color.getY(i) * s, color.getZ(i) * s);
  }
  const ground = new T.Mesh(plate(0, (x, z) => [x / span.paving, -z / span.paving]), looks.paving);
  ground.receiveShadow = true;
  const film = new T.Mesh(
    plate(0.006, (x, z) => [(x - area.x) / area.w, 1 - (z - area.z) / area.d]),
    new T.MeshStandardMaterial({ map: patina(shades, sharp), transparent: true, depthWrite: false, roughness: 0.9 }),
  );
  film.receiveShadow = true;
  film.renderOrder = -1; // nach dem Wasser, vor allem anderen Durchsichtigen
  root.add(ground, film, meshOf(walls, looks.wall), meshOf(kerb.build(), looks.kerb));
  return root;
}

/* Treppen zum Wasser */

// Breite Stufen, die von z aus nach +z hinab ins Wasser führen. Die letzte liegt schon unter dem Spiegel.
function buildFlight(p: Panels, { x, half, z }: { x: number; half: number; z: number }, tread: number) {
  const { steps } = treads,
    s = span.wall,
    foot = "#39443a",
    [l, r] = [x - half, x + half];
  for (let i = 0; i < steps; i++) {
    const top = mix(-0.12, sea - 0.1, i / (steps - 1)),
      back = z + i * tread - 0.02,
      front = z + (i + 1) * tread;
    const wet = top < sea + 0.06 ? "#525b49" : top < sea + 0.34 ? "#8b8875" : "#efe6d6";
    p.quad([[l, top, front], [r, top, front], [r, top, back], [l, top, back]], [l / s, r / s, 0.02, 0.02 + tread / s], wet, wet);
    p.quad([[l, -2.5, front], [r, -2.5, front], [r, top, front], [l, top, front]], [l / s, r / s, -2.5 / s, top / s], foot, wet);
    p.quad([[r, -2.5, front], [r, -2.5, back], [r, top, back], [r, top, front]], [0, tread / s, -2.5 / s, top / s], foot, wet);
    p.quad([[l, -2.5, back], [l, -2.5, front], [l, top, front], [l, top, back]], [0, tread / s, -2.5 / s, top / s], foot, wet);
  }
}
