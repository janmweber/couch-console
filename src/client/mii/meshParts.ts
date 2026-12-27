import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { defaultMii, type MiiConfig } from "../../shared/mii.ts";
import {
  accessoryItem, accessoryTagged, meshAnchors, miiPalettes, miiSlots, miiSlotIds,
  type AccessoryId, type ColorId, type FeatureId, type MiiSlot,
} from "../../shared/miiCatalog.ts";
import { texture, type Kit } from "../hunt/models.ts";
import { appearance, faceUnit, streakTone, type Appearance } from "./appearance.ts";
import { rainbowStarBands } from "./rainbowStar.ts";

// Alle Formen laufen über das Kit (k.shape, k.put, k.batch), so gibt k.dispose() sie frei.
const ink = "#322439", white = "#fffaf3";
const sides = [-1, 1];
const fabric = (id: ColorId<"fabric">) => miiPalettes.fabric.find((c) => c.id === id)!.hex;
const blend = (a: string, b: string, amount: number) =>
  "#" + new T.Color(a).lerp(new T.Color(b), amount).getHexString();
type Plan = ReturnType<typeof appearance> & {
  hairStyle: MiiConfig["hairStyle"];
  loose?: boolean; // Rückenteil hängt am Gürtel oder Stuhl, also ohne Träger über der Brust
  waist: Waist;
};
// Gürtellinie im Rumpf-Anker: Höhe, Halbmesser oben und unten.
type Waist = readonly [y: number, top: number, bottom: number];
type Point = [number, number, number];
type Form = { x: number; y: number; z: number; power: number; taper?: number };
export const heads: Record<FeatureId<"headShape">, Form> = {
  round: { x: 0.68, y: 0.57, z: 0.566, power: 2 },
  oval: { x: 0.61, y: 0.59, z: 0.555, power: 2 },
  square: { x: 0.65, y: 0.55, z: 0.548, power: 2.65 },
  heart: { x: 0.695, y: 0.575, z: 0.56, power: 2, taper: 0.24 },
};

// Herzform: Der Kopf wird zum Kinn hin schmaler.
const widthAt = (f: Form, y: number) => (f.taper ? 1 - f.taper * Math.min(1, Math.max(0, -y / f.y)) ** 1.6 : 1);

// Superellipsoid und zugehörige Oberfläche für die aufliegenden Gesichtszüge.
export function surface(f: Form, x: number, y: number) {
  const p = f.power;
  return f.z * Math.max(0, 1 - Math.abs(x / (f.x * widthAt(f, y))) ** p - Math.abs(y / f.y) ** p) ** (1 / p);
}

function shell(power: number, form?: Form) {
  const geo = new T.SphereGeometry(1, 32, 24);
  const pos = geo.attributes.position;
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const height = bend(y);
    pos.setXYZ(i, bend(x) * (form ? widthAt(form, height * form.y) : 1), height, bend(z));
  }
  geo.computeVertexNormals();
  return geo;
}

// Geschlossene Haarkappe: vom Scheitel bis zum Haaransatz, an den Seiten bis zu den Ohren, hinten bis in den Nacken.
// `swell` hebt die Fläche je Richtung an, `edge` läuft vom Scheitel (0) bis zum Saum (1).
const hairline = (a: number) => 1.65 - 0.64 * Math.cos(a); // Winkel vom Scheitel, `a` 0 ist vorn
function hairCap(power: number, swell?: (dir: T.Vector3, edge: number) => number, fine = false) {
  const [cols, rows] = swell || fine ? [72, 44] : [36, 26];
  // Knapp unter π, sonst lässt Three.js am unteren Rand jedes zweite Dreieck weg und der Saum wird gezackt.
  const geo = new T.SphereGeometry(1, cols, rows, 0, Math.PI * 2, 0, Math.PI - 1e-3);
  geo.rotateY(-Math.PI / 2); // Naht in den Nacken
  const pos = geo.attributes.position;
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
  const dir = new T.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getX(i), pos.getZ(i));
    const edge = Math.acos(Math.min(1, Math.max(-1, pos.getY(i)))) / Math.PI;
    const t = edge * hairline(a);
    dir.set(Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t));
    // Der Saum rollt sich in die Kopfhaut ein.
    const r = 1 + (swell?.(dir, edge) ?? 0) - 0.12 * Math.max(0, (edge - 0.93) / 0.07) ** 2;
    pos.setXYZ(i, bend(dir.x) * r, bend(dir.y) * r, bend(dir.z) * r);
  }
  geo.computeVertexNormals();
  // Beide Kanten der Naht bekommen dieselbe Normale, sonst zeichnet sich dort eine Linie ab.
  const normal = geo.attributes.normal;
  const u = new T.Vector3(), v = new T.Vector3();
  for (let row = 0; row <= rows; row++) {
    const a = row * (cols + 1), b = a + cols;
    u.fromBufferAttribute(normal, a).add(v.fromBufferAttribute(normal, b)).normalize();
    normal.setXYZ(a, u.x, u.y, u.z);
    normal.setXYZ(b, u.x, u.y, u.z);
  }
  return geo;
}

// Dichte Locken als eine Fläche: unterschiedlich große Kuppen, die ineinandergreifen. Unter einem Hut bleibt nur der Rand füllig.
function curlCap(flat: boolean) {
  const count = 46;
  const wobble = (n: number) => Math.abs(Math.sin(n * 91.7) * 437.5) % 1;
  const curls = Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996, r = Math.sqrt(1 - y * y);
    return { at: new T.Vector3(Math.sin(a) * r, y, Math.cos(a) * r), wide: 0.34 + 0.13 * wobble(i), high: 0.12 + 0.09 * wobble(i + 50) };
  });
  return hairCap(2, (dir, edge) => {
    let high = 0;
    for (const { at, wide, high: top } of curls) {
      const off = Math.acos(Math.min(1, Math.max(-1, dir.dot(at)))) / wide;
      if (off < 1) high = Math.max(high, top * Math.sqrt(1 - off * off));
    }
    // Am Saum schließt die Kappe an der Kopfhaut ab.
    const hem = Math.sqrt(Math.min(1, (1 - edge) / 0.14));
    const press = flat ? Math.min(1, Math.max(0.1, 1 - (dir.y - 0.05) * 5)) : 1;
    return high * hem * press;
  });
}

// Glatte Strähne durch Stützpunkte mit Radius, an beiden Enden rund geschlossen. Auch für Mund und Brauen.
type Knot = readonly [x: number, y: number, z: number, r: number];
function strand(k: Kit, g: T.Group, color: string, ...knots: Knot[]) {
  const geo = k.shape("mii-strand-" + knots.join(), () => {
    const curve = new T.CatmullRomCurve3(knots.map(([x, y, z]) => new T.Vector3(x, y, z)));
    const steps = knots.length * 5, sides = 10;
    const { normals, binormals } = curve.computeFrenetFrames(steps, false);
    const position: number[] = [], normal: number[] = [], index: number[] = [];
    const p = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, at = t * (knots.length - 1), low = Math.min(knots.length - 2, Math.floor(at));
      const cap = Math.min(1, Math.min(t, 1 - t) / 0.12);
      const r = (knots[low][3] + (knots[low + 1][3] - knots[low][3]) * (at - low)) * Math.sqrt(1 - (1 - cap) ** 2);
      curve.getPointAt(t, p);
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        n.copy(normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(binormals[i], Math.sin(a));
        position.push(p.x + n.x * r, p.y + n.y * r, p.z + n.z * r);
        normal.push(n.x, n.y, n.z);
        if (i === steps) continue;
        const a0 = i * sides + j, a1 = i * sides + (j + 1) % sides;
        index.push(a0, a1, a0 + sides, a0 + sides, a1, a1 + sides);
      }
    }
    return mesh(position, normal, index);
  });
  return k.put(g, geo, color, 0, 0, 0, 1, 1, 1);
}
function mesh(position: number[], normal: number[], index: number[]) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(normal, 3));
  geo.setIndex(index);
  return geo;
}

// Geflochtener Strang entlang einer Kurve: Links und rechts greifen die Glieder um ein halbes Glied versetzt ineinander.
// `out` ist die Richtung, in die die Flechtung zeigt, `flat` die Dicke im Verhältnis zur Breite.
function plait(k: Kit, g: T.Group, color: string, points: readonly Point[], radius: number, links: number, flat: number, out: (p: T.Vector3) => T.Vector3) {
  const geo = k.shape(["mii-plait", radius, links, flat, points.join()].join(":"), () => {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const steps = links * 6, around = 10;
    const position: number[] = [], index: number[] = [];
    const p = new T.Vector3(), along = new T.Vector3(), up = new T.Vector3(), side = new T.Vector3();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      curve.getPointAt(t, p);
      curve.getTangentAt(t, along);
      side.crossVectors(along, up.copy(out(p))).normalize();
      up.crossVectors(side, along).normalize();
      const end = i === 0 || i === steps ? 0.1 : Math.min(1, 0.72 + 3 * Math.min(t, 1 - t));
      for (let j = 0; j < around; j++) {
        const a = ((j + 0.5) / around) * Math.PI * 2, u = Math.cos(a);
        const link = t * links - 0.55 * Math.abs(u) + (u > 0 ? 0.5 : 0);
        const r = radius * end * (0.72 + 0.28 * Math.sqrt(Math.abs(Math.sin(Math.PI * link))));
        const furrow = 1 - 0.24 * Math.exp(-((u / 0.35) ** 2));
        p.toArray(position, position.length);
        const n = position.length - 3, h = Math.sin(a) * r * flat * furrow;
        position[n] += side.x * u * r + up.x * h;
        position[n + 1] += side.y * u * r + up.y * h;
        position[n + 2] += side.z * u * r + up.z * h;
        if (i === steps) continue;
        const a0 = i * around + j, a1 = i * around + (j + 1) % around;
        index.push(a0, a0 + around, a1, a1, a0 + around, a1 + around);
      }
    }
    const strands = new T.BufferGeometry();
    strands.setAttribute("position", new T.Float32BufferAttribute(position, 3));
    strands.setIndex(index);
    strands.computeVertexNormals();
    return strands;
  });
  return k.put(g, geo, color, 0, 0, 0, 1, 1, 1);
}
// Geschlossene Kordel durch die Punkte, für Einfassungen und Säume.
function cord(k: Kit, g: T.Group, color: string, radius: number, points: readonly Point[]) {
  const geo = k.shape(["mii-cord", radius, points.join()].join(":"), () =>
    new T.TubeGeometry(new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)), true), points.length * 3, radius, 6, true));
  return k.put(g, geo, color, 0, 0, 0, 1, 1, 1);
}

function group(parent: T.Group, x: number, y: number, z: number) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function line(k: Kit, g: T.Group, color: string, r: number, ...points: Point[]) {
  const up = new T.Vector3(0, 1, 0);
  for (let i = 1; i < points.length; i++) {
    const a = new T.Vector3(...points[i - 1]), b = new T.Vector3(...points[i]);
    const mid = a.clone().lerp(b, 0.5);
    const bar = k.tube(g, color, mid.x, mid.y, mid.z, r, a.distanceTo(b) + r * 0.65, r, 8);
    bar.quaternion.setFromUnitVectors(up, b.sub(a).normalize());
  }
}

// Flache Silhouette, um `depth` nach vorn ausgezogen.
function plate(k: Kit, g: T.Group, key: string, color: string, points: [number, number][], size: number, depth: number) {
  const shape = k.shape("mii-plate-" + key, () => new T.ExtrudeGeometry(
    new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))), { depth: 1, bevelEnabled: false },
  ));
  return k.put(g, shape, color, 0, 0, 0, size, size, depth);
}

const starPoints = Array.from({ length: 10 }, (_, i): [number, number] => {
  const t = i * Math.PI / 5, r = i % 2 ? 0.49 : 1;
  return [Math.sin(t) * r, Math.cos(t) * r];
});
const heartPoints = Array.from({ length: 24 }, (_, i): [number, number] => {
  const t = i * Math.PI / 12;
  return [Math.sin(t) ** 3, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16];
});
const boltPoints: [number, number][] = [
  [0.15, 1], [-0.7, -0.15], [-0.08, -0.15], [-0.35, -1], [0.72, 0.25], [0.08, 0.25], [0.5, 1],
];

function rainbowStar(k: Kit, g: T.Group, radius: number) {
  for (const { color, polygons } of rainbowStarBands) {
    const shape = k.shape("mii-rainbow-star-" + color, () => new T.ExtrudeGeometry(
      polygons.map((polygon) => new T.Shape(polygon.map(([x, y]) => new T.Vector2(x, y)))),
      { depth: 1, bevelEnabled: false },
    ));
    k.put(g, shape, color, 0, 0, 0, radius, radius, radius * 0.08);
  }
}

function torus(k: Kit, key: string, tube: number, arc = Math.PI * 2) {
  return k.shape("mii-torus-" + key, () => new T.TorusGeometry(1, tube, 8, 32, arc));
}

type Hair = {
  shaved?: boolean; // anliegende Stoppeln statt voller Kappe
  curly?: boolean; // eigene Kappe aus Locken
  parted?: boolean; // ohne Kappe, zwischen den Bahnen liegt die Kopfhaut frei
  draw: (k: Kit, g: T.Group, color: string, plan: Plan) => void;
  metal?: (k: Kit, g: T.Group, plan: Plan) => void; // Haarschmuck mit eigenem Glanz
};
// Punkt auf dem runden Kopf. Die Haargruppe wird danach auf die Kopfform skaliert.
const on = (x: number, y: number, lift: number) => [x, y, surface(heads.round, x, y) + lift] as const;

// Koteletten vor den Ohren, sie schließen die Kappe seitlich weich ab.
function sideburns(k: Kit, g: T.Group, c: string) {
  for (const s of sides) strand(k, g, c, [s * 0.6, 0.3, 0.18, 0.08], [s * 0.665, 0.13, 0.17, 0.085], [s * 0.655, -0.06, 0.17, 0.025]);
}
// Seitlich über die Stirn gekämmtes Haar, `s` ist die Seite, zu der es fällt.
function sweep(k: Kit, g: T.Group, c: string, s: number) {
  for (const j of [0, 1, 2])
    strand(k, g, c, [-s * 0.26, 0.54 - j * 0.03, 0.16 + j * 0.08, 0.06], [s * 0.08, 0.5 - j * 0.045, 0.32 + j * 0.055, 0.12],
      [...on(s * 0.38, 0.35 - j * 0.045, 0.03), 0.1], [...on(s * 0.56, 0.17 - j * 0.03, 0.04), 0.03]);
  strand(k, g, c, [-s * 0.25, 0.52, 0.24, 0.05], [-s * 0.41, 0.39, 0.29, 0.1], [...on(-s * 0.57, 0.17, 0.03), 0.03]);
}

// Lange Seitensträhnen, glatt an den Schultern vorbei. Sitzt etwas auf dem Rücken, weichen sie weiter aus.
function curtain(k: Kit, g: T.Group, c: string, plan: Plan) {
  const end = plan.compact ? -0.58 : -0.8;
  const x = plan.backTaken ? 0.71 : 0.655;
  for (const s of sides) for (const [z, inset] of [[0.15, 1], [-0.03, 1.02], [-0.21, 0.97]])
    strand(k, g, c, [s * 0.44, 0.4, z * 0.9, 0.1], [s * x * inset, 0.08, z, 0.135], [s * (x + 0.045) * inset, -0.33, z * 0.95, 0.13], [s * (x + 0.02) * inset, end, z * 0.75, 0.035]);
}
// Die Haarmasse im Rücken. Mit Rucksack oder Umhang entfällt sie.
function fall(k: Kit, g: T.Group, c: string, plan: Plan) {
  if (plan.backTaken) return;
  for (const s of sides) k.ball(g, c, s * 0.42, -0.12, -0.3, 0.2, 0.4, 0.18);
  if (!plan.compact) k.put(g, k.shape("mii-fall", () => new T.SphereGeometry(1, 64, 40)), c, 0, -0.18, -0.33, 0.64, 0.66, 0.3);
}
// Glatte Ponyfransen über der Stirn.
function fringe(k: Kit, g: T.Group, c: string) {
  for (const i of [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]) {
    const x = i * 0.165;
    strand(k, g, c, [x * 0.8, 0.55, 0.16, 0.07], [...on(x * 0.94, 0.43, 0.005), 0.125], [...on(x, 0.32, -0.015), 0.115], [...on(x * 1.02, 0.225, 0.005), 0.05]);
  }
}
// Lange gewellte Seitensträhne: Unterhalb der Schläfe schwingt sie abwechselnd nach außen und innen.
function wavy(k: Kit, g: T.Group, c: string, s: number, x: number, z: number, end: number, phase: number) {
  const steps = 8;
  strand(k, g, c, [s * 0.43, 0.41, z * 0.9, 0.095], ...Array.from({ length: steps }, (_, i): Knot => {
    const t = i / (steps - 1);
    return [s * (x + 0.05 * Math.sin(i * 1.9 + phase)), 0.12 + (end - 0.12) * t, z * (1 - 0.25 * t), i === steps - 1 ? 0.035 : 0.128];
  }));
}
// Korkenzieherlocke: eine Strähne, die sich im Fallen um ihre eigene Achse dreht.
function ringlet(k: Kit, g: T.Group, c: string, x: number, top: number, z: number, end: number, phase: number) {
  const steps = Math.round((top - end) / 0.05);
  strand(k, g, c, ...Array.from({ length: steps + 1 }, (_, i): Knot => {
    const a = phase + i * Math.PI * 0.4;
    return [x + 0.055 * Math.sin(a), top + ((end - top) * i) / steps, z + 0.055 * Math.cos(a), i === steps ? 0.03 : 0.078];
  }));
}
// Hochgesteckter Knoten: eine Kugel mit einer darumgewickelten Strähne.
function knot(k: Kit, g: T.Group, c: string, x: number, y: number, z: number, r: number) {
  k.ball(g, c, x, y, z, r, r * 0.85, r);
  strand(k, g, c, ...Array.from({ length: 13 }, (_, i): Knot => {
    const a = (i * Math.PI) / 3, t = i / 12, wide = r * (0.95 - 0.55 * t * t);
    return [x + wide * Math.sin(a), y - r * 0.45 + r * 1.25 * t, z + wide * Math.cos(a), r * (i === 12 ? 0.08 : 0.28)];
  }));
}
// Feine lose Strähnen vor den Ohren, bei hochgestecktem Haar.
function wisps(k: Kit, g: T.Group, c: string) {
  for (const s of sides)
    strand(k, g, c, [s * 0.56, 0.32, 0.3, 0.035], [s * 0.66, 0.1, 0.26, 0.038], [s * 0.63, -0.1, 0.28, 0.028], [s * 0.66, -0.25, 0.27, 0.008]);
}

// Blonde Strähnen: Die Haargruppe ist ein einziges Netz mit Vertexfarben. So bleiben Materialtausch und Klonen
// der Szenen unberührt. Nur Punkte in der Haarfarbe werden aufgehellt, Haargummi und Stoppeln nicht.
function streak(locks: T.Group, base: string, tone: string) {
  const { position, color } = (locks.children[0] as T.Mesh).geometry.attributes;
  const from = new T.Color(base), to = new T.Color(tone), c = new T.Color();
  for (let i = 0; i < position.count; i++) {
    c.fromBufferAttribute(color, i);
    if (Math.abs(c.r - from.r) + Math.abs(c.g - from.g) + Math.abs(c.b - from.b) > 1e-4) continue;
    // Bahnen rund um den Kopf, nach unten gewellt.
    const u = (Math.abs(Math.atan2(position.getX(i), position.getZ(i)) + 0.09 * Math.sin(position.getY(i) * 13)) / 0.56) % 1;
    c.lerp(to, smooth(0.18, 0.07, Math.abs(u - 0.5)));
    color.setXYZ(i, c.r, c.g, c.b);
  }
}

// Cornrows: Jede Bahn läuft in einer Ebene x = const vom Stirnansatz bis in den Nacken.
const headSize = [0.68, 0.57, 0.566] as const; // runder Kopf, die Haargruppe passt ihn an die Kopfform an
const rowPaths = [-3, -2, -1, 0, 1, 2, 3].map((i): Point[] => {
  const x = Math.sin(i * 0.355), r = Math.cos(i * 0.355);
  const inside = (b: number) => Math.acos(r * Math.cos(b)) < hairline(Math.atan2(x, r * Math.sin(b))) - 0.05;
  let from = 0, to = 0;
  while (inside(from + 0.02)) from += 0.02;
  while (to > -Math.PI && inside(to - 0.02)) to -= 0.02;
  return Array.from({ length: 12 }, (_, n) => {
    const b = from + ((to - from) * n) / 11;
    return [x * headSize[0] * 1.005, r * Math.cos(b) * headSize[1] * 1.005, r * Math.sin(b) * headSize[2] * 1.005];
  });
});
// Lose Zöpfe: seitlich über die Ohren, hinten aus den mittleren Bahnen über den Nacken. Letzter Punkt ist das Ende.
function loosePlaits(plan: Plan): Point[][] {
  const low = plan.compact ? -0.62 : -0.74;
  // Rucksack und Stuhllehne beginnen knapp unter dem Nacken.
  const back = plan.chair ? -0.42 : plan.backTaken ? -0.48 : low;
  return [
    ...sides.flatMap((s): Point[][] => [
      [[s * 0.6, 0.2, 0.17], [s * 0.7, 0.06, 0.16], [s * 0.745, -0.22, 0.15], [s * 0.735, low, 0.16]],
      [[s * 0.61, 0.16, -0.14], [s * 0.7, 0.02, -0.15], [s * 0.74, -0.24, -0.15], [s * 0.72, low + 0.05, -0.14]],
    ]),
    ...rowPaths.slice(1, -1).map((row): Point[] => {
      const [x, y, z] = row[row.length - 1];
      return [[x, y + 0.09, z - 0.02], [x * 1.04, y - 0.01, Math.min(z - 0.05, -0.43)], [x * 1.05, (y + back) / 2, -0.49], [x * 1.05, back, -0.5]];
    }),
  ];
}
const outward = (p: T.Vector3) => new T.Vector3(p.x / headSize[0], p.y / headSize[1], p.z / headSize[2]);

// Durag: Saum knapp über den Brauen, über die Ohren hinweg bis in den Nacken.
const wrapline = (a: number) => 1.4925 - 0.575 * Math.cos(a) + 0.1325 * Math.cos(2 * a);
// Was unter dem Durag liegt, wird an den Kopf gedrückt. Direkt unter dem Saum tritt das Haar weich hervor.
function tuck(locks: T.Group) {
  const position = (locks.children[0] as T.Mesh).geometry.attributes.position;
  const p = new T.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const r = outward(p).length(), t = Math.acos(p.y / headSize[1] / r);
    if (r <= 0.97) continue;
    const hem = wrapline(Math.atan2(p.x / headSize[0], p.z / headSize[2]));
    p.multiplyScalar((0.97 + (r - 0.97) * smooth(hem, hem + 0.3, t)) / r);
    position.setXYZ(i, p.x, p.y, p.z);
  }
}

const hair: Record<FeatureId<"hairStyle">, Hair> = {
  bald: { draw() {} },
  short: {
    draw(k, g, c, { flattenHair }) {
      sideburns(k, g, c);
      if (!flattenHair) for (const i of [-3, -2, -1, 0, 1, 2, 3]) {
        // Breite, flach anliegende Büschel, die ineinander übergehen.
        const x = i * 0.125 + 0.02;
        strand(k, g, c, [x * 0.5 + 0.1, 0.54, 0.1, 0.08], [x + 0.07, 0.45, 0.32, 0.125], [...on(x, 0.36, -0.03), 0.115], [...on(x - 0.08, 0.245 + 0.02 * (i % 2), 0.005), 0.02]);
      }
    },
  },
  part: {
    draw(k, g, c, { flattenHair }) {
      sideburns(k, g, c);
      if (!flattenHair) sweep(k, g, c, 1);
    },
  },
  curls: {
    curly: true,
    draw(k, g, c, { flattenHair }) {
      // Einzelne Kringel lockern den Saum an Schläfen und Stirn auf.
      for (const s of sides) {
        strand(k, g, c, [s * 0.6, 0.31, 0.24, 0.1], [s * 0.7, 0.18, 0.21, 0.105], [s * 0.66, 0.04, 0.2, 0.09], [s * 0.7, -0.08, 0.15, 0.04]);
        strand(k, g, c, [s * 0.66, 0.1, -0.08, 0.1], [s * 0.72, -0.05, -0.14, 0.1], [s * 0.64, -0.17, -0.2, 0.05]);
      }
      if (flattenHair) return;
      for (const [x, y, r] of [[-0.4, 0.33, 0.1], [-0.2, 0.38, 0.115], [0.03, 0.37, 0.1], [0.24, 0.39, 0.12], [0.43, 0.32, 0.095]] as const)
        strand(k, g, c, [x * 0.9, y + 0.15, surface(heads.round, x * 0.9, y + 0.12) + 0.05, r * 0.8], [...on(x + 0.07, y + 0.04, 0.07), r],
          [...on(x, y - 0.06, 0.06), r * 0.85], [...on(x - 0.07, y - 0.02, 0.07), 0.035]);
    },
  },
  bob: {
    draw(k, g, c, plan) {
      for (const s of sides) for (const [z, inset] of [[0.18, 1], [0, 1], [-0.19, 0.95], [-0.36, 0.78]])
        strand(k, g, c, [s * 0.42 * inset, 0.4, z * 0.9, 0.1], [s * 0.66 * inset, 0.12, z, 0.14], [s * 0.69 * inset, -0.2, z, 0.145], [s * 0.57 * inset, -0.46, z * 0.85, 0.06]);
      if (!plan.compact && !plan.backTaken) k.ball(g, c, 0, -0.12, -0.33, 0.55, 0.38, 0.22);
      if (!plan.flattenHair) fringe(k, g, c);
    },
  },
  long: {
    draw(k, g, c, plan) {
      curtain(k, g, c, plan);
      fall(k, g, c, plan);
      if (!plan.flattenHair) sweep(k, g, c, -1);
    },
  },
  ponytail: {
    draw(k, g, c, plan) {
      sideburns(k, g, c);
      if (!plan.flattenHair) sweep(k, g, c, -1);
      // Seitlich gebunden, damit der Schwanz auch von vorn zu sehen ist.
      k.put(g, torus(k, "tie", 0.42), "#f47779", 0.68, 0.29, -0.23, 0.085, 0.085, 0.085).rotation.y = Math.PI / 2 - 0.3;
      strand(k, g, c, [0.58, 0.31, -0.22, 0.07], [0.8, 0.26, -0.24, 0.13], [0.93, 0, -0.2, 0.155], [0.91, -0.28, -0.14, 0.125], [0.81, -0.52, -0.08, 0.03]);
    },
  },
  braids: {
    draw(k, g, c, plan) {
      if (!plan.flattenHair) for (const s of sides) for (const j of [0, 1])
        strand(k, g, c, [s * 0.03, 0.56 - j * 0.03, 0.16 + j * 0.1, 0.05], [s * 0.2, 0.48 - j * 0.04, 0.32 + j * 0.06, 0.11],
          [...on(s * 0.41, 0.34 - j * 0.04, 0.03), 0.1], [...on(s * 0.58, 0.14, 0.04), 0.035]);
      for (const s of sides) {
        // Zwei Stränge umeinander ergeben die Flechtung.
        for (const turn of [0, 1])
          strand(k, g, c, ...Array.from({ length: 9 }, (_, i): Knot => {
            const way = (i + turn) % 2 ? 1 : -1;
            return [s * (0.655 + i * 0.008 + way * 0.036), 0.07 - i * 0.092, 0.1 + i * 0.009 + way * 0.026, 0.084 - i * 0.004];
          }));
        k.ball(g, "#f47779", s * 0.72, -0.69, 0.175, 0.062, 0.046, 0.062);
        strand(k, g, c, [s * 0.72, -0.69, 0.175, 0.04], [s * 0.725, -0.77, 0.18, 0.058], [s * 0.72, -0.86, 0.18, 0.02]);
      }
    },
  },
  undercut: {
    shaved: true,
    draw(k, g, c, { flattenHair }) {
      if (flattenHair) return void k.ball(g, c, 0, 0.51, 0.02, 0.4, 0.075, 0.35);
      // Von links nach rechts gelegter Schopf, vorn als Tolle am höchsten.
      for (let j = 0; j < 5; j++) {
        const z = 0.31 - j * 0.15, lift = 0.05 - j * 0.02;
        strand(k, g, c, [-0.38, 0.4, z * 0.95, 0.07], [-0.12, 0.58 + lift, z + 0.03, 0.14], [0.22, 0.58 + lift, z + 0.05, 0.145], [0.47, 0.38, z * 0.9 + 0.05, 0.04]);
      }
    },
  },
  mohawk: {
    shaved: true,
    draw(k, g, c, { flattenHair }) {
      // Geschwungener Kamm entlang der Mittellinie, von der Stirn in den Nacken.
      for (let i = 0; i < 9; i++) {
        const a = -0.76 + i * 0.27;
        if (flattenHair && a < 0.95) continue;
        const at = (r: number, lean: number): readonly [number, number, number] =>
          [0, r * 0.57 * Math.cos(a + lean), -r * 0.56 * Math.sin(a + lean)];
        const top = flattenHair ? 1.14 : 1.56 - 0.045 * Math.abs(i - 3);
        strand(k, g, c, [...at(0.88, 0), 0.105], [...at(0.88 + (top - 0.88) * 0.5, 0.03), 0.092], [...at(top, 0.16), 0.014]).scale.x = 0.8;
      }
    },
  },
  cornrows: {
    parted: true,
    draw(k, g, c, plan) {
      // Unter einem Hut liegen die Bahnen flacher an.
      for (const row of rowPaths) plait(k, g, c, row, 0.094, 13, plan.flattenHair ? 0.3 : 0.72, outward);
      for (const path of loosePlaits(plan)) {
        const [x, y, z] = path[path.length - 1];
        plait(k, g, c, path, 0.078, Math.max(3, Math.round((path[0][1] - y) / 0.085)), 0.86, (p) => new T.Vector3(p.x, 0, p.z));
        strand(k, g, c, [x, y + 0.03, z, 0.034], [x, y - 0.045, z, 0.048], [x, y - 0.11, z, 0.012]);
      }
    },
    metal(k, g, plan) {
      for (const [i, path] of loosePlaits(plan).entries()) {
        const [x, y, z] = path[path.length - 1];
        const color = i % 2 ? "#dfe3ee" : "#f2c65c";
        k.tube(g, color, x, y + 0.005, z, 0.058, 0.05, 0.058, 14);
        for (const d of sides) k.put(g, torus(k, "cuff-edge", 0.16), color, x, y + 0.005 + d * 0.023, z, 0.058, 0.058, 0.058).rotation.x = Math.PI / 2;
      }
    },
  },
  waves: {
    draw(k, g, c, plan) {
      const end = plan.compact ? -0.58 : -0.8;
      for (const s of sides) for (const [i, z] of [0.15, -0.03, -0.21].entries())
        wavy(k, g, c, s, plan.backTaken ? 0.73 : 0.675, z, end + i * 0.02, i * 1.4);
      fall(k, g, c, plan);
      if (!plan.flattenHair) sweep(k, g, c, 1);
    },
  },
  "long-curls": {
    curly: true,
    draw(k, g, c, plan) {
      hair.curls.draw(k, g, c, plan);
      const end = plan.compact ? -0.56 : -0.76;
      const x = plan.backTaken ? 0.75 : 0.7;
      for (const s of sides) {
        for (const [i, z] of [0.13, -0.07, -0.27].entries()) {
          strand(k, g, c, [s * 0.48, 0.38, z, 0.1], [s * x, 0.12, z, 0.09]);
          ringlet(k, g, c, s * x, 0.14, z, end + i * 0.03, i * 2.1);
        }
      }
      fall(k, g, c, plan);
      if (!plan.backTaken) for (const [i, at] of [-0.4, -0.2, 0, 0.2, 0.4].entries())
        ringlet(k, g, c, at, 0.02, -0.57 + at * at * 0.45, end - 0.04 + (i % 2) * 0.05, i * 1.7);
    },
  },
  "wavy-bob": {
    draw(k, g, c, plan) {
      for (const s of sides) for (const [i, [z, inset]] of [[0.18, 1], [0, 1], [-0.19, 0.95], [-0.36, 0.78]].entries()) {
        const lift = (i % 2) * 0.05;
        strand(k, g, c, [s * 0.42 * inset, 0.4, z * 0.9, 0.1], [s * 0.7 * inset, 0.17 - lift, z, 0.135], [s * 0.64 * inset, 0 - lift, z, 0.12],
          [s * 0.75 * inset, -0.18 - lift, z, 0.135], [s * 0.66 * inset, -0.33 - lift, z * 0.9, 0.115], [s * 0.74 * inset, -0.45 - lift, z * 0.85, 0.045]);
      }
      if (!plan.compact && !plan.backTaken) k.ball(g, c, 0, -0.12, -0.33, 0.55, 0.38, 0.22);
      if (!plan.flattenHair) sweep(k, g, c, -1);
    },
  },
  bangs: {
    draw(k, g, c, plan) {
      curtain(k, g, c, plan);
      fall(k, g, c, plan);
      if (!plan.flattenHair) fringe(k, g, c);
    },
  },
  bun: {
    draw(k, g, c, plan) {
      wisps(k, g, c);
      if (plan.flattenHair) return;
      sweep(k, g, c, 1);
      knot(k, g, c, 0, 0.71, -0.07, 0.27);
    },
  },
  "space-buns": {
    draw(k, g, c, plan) {
      wisps(k, g, c);
      if (plan.flattenHair) return;
      for (const s of sides) {
        for (const j of [0, 1])
          strand(k, g, c, [s * 0.03, 0.56 - j * 0.03, 0.16 + j * 0.1, 0.05], [s * 0.2, 0.48 - j * 0.04, 0.32 + j * 0.06, 0.11],
            [...on(s * 0.41, 0.34 - j * 0.04, 0.03), 0.1], [...on(s * 0.58, 0.14, 0.04), 0.035]);
        knot(k, g, c, s * 0.43, 0.6, -0.04, 0.24);
        k.put(g, torus(k, "band", 0.2), "#f47779", s * 0.35, 0.49, -0.04, 0.22, 0.22, 0.22).rotation.set(Math.PI / 2, 0, -s * 0.62, "ZXY");
      }
    },
  },
  pixie: {
    draw(k, g, c, { flattenHair }) {
      for (const s of sides) {
        strand(k, g, c, [s * 0.6, 0.31, 0.22, 0.09], [s * 0.665, 0.11, 0.24, 0.07], [s * 0.61, -0.05, 0.33, 0.01]);
        // Spitzen im Nacken.
        strand(k, g, c, [s * 0.5, 0.08, -0.36, 0.11], [s * 0.45, -0.19, -0.39, 0.075], [s * 0.37, -0.34, -0.37, 0.012]);
      }
      if (flattenHair) return;
      sweep(k, g, c, -1);
      // Fransige Spitzen geben dem Oberkopf Fülle.
      for (const i of [0, 1, 2, 3]) {
        const x = -0.22 + i * 0.15;
        strand(k, g, c, [x * 0.6 - 0.08, 0.6, -0.08, 0.08], [x, 0.61, 0.14, 0.105], [...on(x + 0.2, 0.42 - i * 0.02, 0.07), 0.018]);
      }
    },
  },
};

// Offene Augen bestehen aus gewölbten Flächen übereinander. Iris, Pupille und Glanz sind auf die Lidform beschnitten,
// die Lidkante liegt zuletzt darüber. `top` und `bottom` geben die halbe Höhe bei u = x / Breite an.
type Lid = { wide: number; high: number; low: number; bow: (u: number) => number; tilt: number };
const lids = {
  round: { wide: 0.126, high: 0.141, low: 0.141, bow: (u) => Math.sqrt(1 - u * u), tilt: 0 },
  almond: { wide: 0.154, high: 0.1, low: 0.076, bow: (u) => 1 - u * u, tilt: 0.022 },
} satisfies Record<string, Lid>;

function openEye(k: Kit, g: T.Group, iris: string, shape: keyof typeof lids, side: number) {
  const lid: Lid = lids[shape];
  const rim = 0.017;
  const bow = (x: number) => lid.bow(Math.min(1, Math.max(-1, x / lid.wide)));
  const slant = (x: number) => (lid.tilt * side * x) / lid.wide;
  let layer = 0;
  // Punkt auf der gemeinsamen Wölbung. Jede weitere Fläche liegt etwas höher.
  function put(key: string, color: string, points: [number, number][], index: number[]) {
    const lift = 0.006 * layer++;
    const geo = k.shape(`mii-eye-${shape}${side}-${key}`, () => {
      const position: number[] = [], normal: number[] = [];
      const w = lid.wide + rim, h = lid.high + rim;
      const n = new T.Vector3();
      for (const [x, y] of points) {
        position.push(x, y + slant(x), 0.03 - 0.06 * Math.min(1, (x / w) ** 2 + (y / h) ** 2) + lift);
        n.set((0.12 * x) / w ** 2, (0.12 * y) / h ** 2, 1).normalize();
        normal.push(n.x, n.y, n.z);
      }
      return mesh(position, normal, index);
    });
    k.put(g, geo, color, 0, 0, 0, 1, 1, 1);
  }
  // Streifen zwischen zwei Kurven über die ganze Breite.
  function band(key: string, color: string, wide: number, from: (x: number) => number, to: (x: number) => number, rows = 6) {
    const cols = 28;
    const points: [number, number][] = [], index: number[] = [];
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      points.push([u * wide, from(u) + (to(u) - from(u)) * (r / rows)]);
      if (r === rows || c === cols) continue;
      const a = r * (cols + 1) + c, b = a + cols + 1;
      index.push(a, a + 1, b + 1, a, b + 1, b);
    }
    put(key, color, points, index);
  }
  // Ellipse, deren Punkte nie über das Lid hinausragen.
  function disc(key: string, color: string, cx: number, cy: number, rx: number, ry: number) {
    const rings = 4, steps = 28;
    const points: [number, number][] = [], index: number[] = [];
    for (let r = 0; r <= rings; r++) for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const x = Math.min(lid.wide, Math.max(-lid.wide, cx + (rx * r / rings) * Math.cos(a)));
      points.push([x, Math.min(lid.high * bow(x), Math.max(-lid.low * bow(x), cy + (ry * r / rings) * Math.sin(a)))]);
      if (r === rings || i === steps) continue;
      const p = r * (steps + 1) + i, q = p + steps + 1;
      index.push(p, q, q + 1, p, q + 1, p + 1);
    }
    put(key, color, points, index);
  }
  const edge = (u: number) => rim * Math.sqrt(1 - u * u);
  band("rim", ink, lid.wide + rim, (u) => -lid.low * lid.bow(u) - edge(u), (u) => lid.high * lid.bow(u) + edge(u));
  band("white", white, lid.wide, (u) => -lid.low * lid.bow(u), (u) => lid.high * lid.bow(u));
  disc("limbus", blend(iris, ink, 0.55), 0, 0, 0.083, 0.102);
  disc("iris", iris, 0, 0, 0.071, 0.089);
  disc("shimmer", blend(iris, white, 0.38), 0, -0.043, 0.048, 0.034);
  disc("pupil", "#1c1526", 0, 0.002, 0.044, 0.058);
  disc("shine", "#ffffff", -0.028, 0.04, 0.026, 0.028);
  disc("spark", "#ffffff", 0.027, -0.034, 0.011, 0.012);
  // Kräftigere Oberkante wie ein Wimpernkranz.
  band("lash", ink, lid.wide + rim, (u) => lid.high * lid.bow(u) - 0.012 * Math.sqrt(1 - u * u), (u) => lid.high * lid.bow(u) + edge(u) * 1.25, 1);
}
type Eye = (k: Kit, g: T.Group, iris: string, side: number) => void;
const eyes: Record<FeatureId<"eyeStyle">, Eye> = {
  dot(k, g) {
    k.ball(g, "#21192d", 0, 0, 0.02, 0.06, 0.08, 0.035);
    k.ball(g, "#ffffff", -0.019, 0.029, 0.05, 0.021, 0.021, 0.01);
  },
  round: (k, g, c, s) => openEye(k, g, c, "round", s),
  almond: (k, g, c, s) => openEye(k, g, c, "almond", s),
  happy: (k, g) => void strand(k, g, ink, [-0.115, -0.022, -0.004, 0.02], [-0.06, 0.036, 0, 0.026], [0, 0.056, 0.002, 0.028],
    [0.06, 0.036, 0, 0.026], [0.115, -0.022, -0.004, 0.02]),
};
type Detail = (k: Kit, g: T.Group, color: string) => void;
const brows: Record<FeatureId<"brows">, Detail> = {
  soft: (k, g) => void strand(k, g, ink, [-0.108, -0.004, -0.006, 0.013], [0, 0.03, 0.004, 0.021], [0.108, -0.004, -0.006, 0.013]),
  straight: (k, g) => void strand(k, g, ink, [-0.108, 0, -0.006, 0.018], [0, 0.004, 0.004, 0.022], [0.108, 0, -0.006, 0.018]),
  bold: (k, g) => void strand(k, g, ink, [-0.114, -0.006, -0.006, 0.022], [0, 0.036, 0.004, 0.036], [0.114, -0.006, -0.006, 0.022]),
};
const noses: Record<FeatureId<"nose">, Detail> = {
  dot: (k, g, skin) => void k.ball(g, blend(skin, "#7a2f2a", 0.55), 0, 0, 0, 0.036, 0.024, 0.024),
  // Breiter, flacher Ansatz und runde Spitze, nur leicht wärmer als die Haut. Ohne harte Kontur.
  round(k, g, skin) {
    const warm = blend(skin, "#d0604e", 0.14);
    k.ball(g, blend(skin, "#7a2f2a", 0.22), 0, -0.022, 0, 0.056, 0.034, 0.04);
    k.ball(g, skin, 0, 0.026, -0.012, 0.082, 0.078, 0.044);
    k.ball(g, warm, 0, 0.002, 0.008, 0.064, 0.05, 0.058);
  },
  angular(k, g, skin) {
    const shade = blend(skin, "#5a2430", 0.6);
    strand(k, g, shade, [0.012, 0.064, 0.008, 0.011], [0.05, -0.012, 0.026, 0.017], [0.052, -0.04, 0.024, 0.017], [-0.034, -0.042, 0.014, 0.012]);
  },
};
const mouths: Record<FeatureId<"mouth">, Detail> = {
  smile: (k, g) => void strand(k, g, ink, [-0.148, 0.032, -0.02, 0.016], [-0.082, -0.018, -0.002, 0.02], [0, -0.036, 0.002, 0.021],
    [0.082, -0.018, -0.002, 0.02], [0.148, 0.032, -0.02, 0.016]),
  neutral: (k, g) => void strand(k, g, ink, [-0.104, 0, -0.01, 0.017], [0, 0.003, 0.002, 0.02], [0.104, 0, -0.01, 0.017]),
  grin(k, g) {
    k.ball(g, ink, 0, -0.023, 0, 0.162, 0.084, 0.036);
    k.ball(g, white, 0, -0.018, 0.018, 0.138, 0.057, 0.033);
  },
  surprised(k, g) {
    k.ball(g, ink, 0, -0.022, 0, 0.082, 0.092, 0.034);
    k.ball(g, "#b14a60", 0, -0.038, 0.022, 0.048, 0.05, 0.022);
  },
};

// Legt eine Gruppe tangential auf die Kopfoberfläche.
type Patch = (x: number, y: number, lift: number) => T.Group;
type Beard = (k: Kit, at: Patch, color: string) => void;
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Gepflegter 3-Tage-Bart: eine Fläche genau auf Kiefer, Kinn und Oberlippe. Die Haarfarbe ist je Punkt unterschiedlich
// stark in die Haut gemischt, das ergibt weiche Ränder und eine feine, dichte Körnung ohne Textur.
function stubble(k: Kit, g: T.Group, c: string, skin: string, f: Form, lips: { y: number; scale: number }) {
  const key = ["mii-stubble", f.x, f.power, c, skin, lips.y, lips.scale].join(":");
  const geo = k.shape(key, () => {
    const cols = 96, rows = 46, reach = 1.32;
    const position: number[] = [], normal: number[] = [], color: number[] = [], index: number[] = [], dense: number[] = [];
    // Etwas dunkler als das Haar wie in 2D, sonst verschwindet ein blonder Bart auf heller Haut.
    const base = new T.Color(skin), dark = new T.Color(blend(c, ink, 0.3)), mix = new T.Color(), n = new T.Vector3();
    const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / f.power);
    for (let r = 0; r <= rows; r++) for (let i = 0; i <= cols; i++) {
      const y = 0.03 - (r / rows) * (0.03 + f.y * 0.95);
      const a = ((i / cols) * 2 - 1) * reach, turn = Math.abs(a);
      const size = Math.max(0, 1 - Math.abs(y / f.y) ** f.power) ** (1 / f.power);
      const x = f.x * widthAt(f, y) * size * bend(Math.sin(a)), z = f.z * size * bend(Math.cos(a));
      // Wangenlinie: Oberlippe, darunter frei, dann am Kiefer entlang bis zu den Koteletten.
      const lip = lips.y + 0.105 - 0.55 * Math.max(0, Math.abs(x) - 0.03);
      const cheek = -0.235 + 0.26 * smooth(0.55, 1.2, turn);
      const line = Math.abs(x) < 0.2 ? Math.max(lip, cheek) : cheek;
      const mouth = Math.hypot(x / (0.178 * lips.scale), (y - lips.y + 0.022) / (0.072 * lips.scale));
      const amount = smooth(line + 0.012, line - 0.035, y) * smooth(0.92, 1.12, mouth) * smooth(reach, 1.16, turn);
      const grain = Math.abs(Math.sin(r * 127.1 + i * 311.7) * 43758.5) % 1;
      mix.copy(base).lerp(dark, amount * (0.42 + 0.36 * grain));
      n.set(x / f.x ** 2, y / f.y ** 2, z / f.z ** 2).normalize();
      position.push(x + n.x * 0.007, y + n.y * 0.007, z + n.z * 0.007);
      normal.push(n.x, n.y, n.z);
      color.push(mix.r, mix.g, mix.b);
      dense.push(amount);
    }
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const p = r * (cols + 1) + i, q = p + cols + 1;
      if (dense[p] + dense[p + 1] + dense[q] + dense[q + 1] > 0) index.push(p, q, q + 1, p, q + 1, p + 1);
    }
    const skinned = mesh(position, normal, index);
    skinned.setAttribute("color", new T.Float32BufferAttribute(color, 3));
    return skinned;
  });
  k.put(g, geo, "#ffffff", 0, 0, 0, 1, 1, 1);
}
function mustache(k: Kit, at: Patch, c: string, scale = 1) {
  const g = at(0, -0.157, 0.028);
  for (const s of sides) k.ball(g, c, s * 0.086 * scale, 0, 0, 0.115 * scale, 0.042 * scale, 0.037).rotation.z = -s * 0.23;
}
const beards: Record<FeatureId<"facialHair">, Beard> = {
  none() {},
  // Liegt nicht auf einem Punkt, sondern auf dem ganzen Kiefer: siehe stubble().
  stubble() {},
  mustache: (k, at, c) => mustache(k, at, c),
  goatee(k, at, c) {
    mustache(k, at, c, 0.82);
    k.ball(at(0, -0.4, 0.01), c, 0, 0, 0, 0.125, 0.095, 0.06);
  },
  beard(k, at, c) {
    mustache(k, at, c);
    for (let i = -4; i <= 4; i++) {
      const t = i / 4;
      k.ball(at(t * 0.42, -0.415 + 0.17 * t * t, 0), c, 0, 0, 0, 0.11, 0.098, 0.062);
    }
    for (const s of sides) k.ball(at(s * 0.52, -0.135, 0), c, 0, 0, 0, 0.07, 0.14, 0.05);
    k.ball(at(0, -0.465, 0), c, 0, 0, 0, 0.22, 0.085, 0.075);
  },
};

function face(k: Kit, head: T.Group, mii: MiiConfig, f: Form, skin: string, hairColor: string, plan: Plan) {
  const { layout } = plan;
  const gaze = new T.Group();
  // Die Augen blinzeln um ihre eigene Höhe, auch nach dem Feintuning.
  const y = meshAnchors.eyes[1] + layout.eyes.y * faceUnit;
  gaze.position.y = y;
  const iris = miiPalettes.eyes.find((c) => c.id === mii.eyes.color)!.hex;
  // Tangential auf der Oberfläche ausrichten, auch bei schmalen und kantigen Köpfen.
  function patch(parent: T.Group, x: number, y: number, lift: number, scale = 1) {
    const z = surface(f, x, y);
    const g = group(parent, x, y - parent.position.y, z + lift);
    const slope = (v: number, r: number) => Math.sign(v) * (Math.abs(v) / r) ** (f.power - 1) / r;
    g.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1),
      new T.Vector3(slope(x, f.x * widthAt(f, y)), slope(y, f.y), slope(z, f.z)).normalize());
    g.scale.setScalar(scale);
    return g;
  }
  const mouthY = meshAnchors.mouth[1] + layout.mouth.y * faceUnit;
  for (const s of sides) {
    const x = s * layout.eyes.x * faceUnit;
    if (plan.role !== "ghost") eyes[mii.eyes.style](k, patch(gaze, x, y, 0.02, layout.eyes.scale), iris, s);
    if (plan.role !== "mask") {
      const brow = meshAnchors.eyes[1] + 0.192 + layout.brows.y * faceUnit;
      brows[mii.brows](k, patch(head, x, brow, 0.016, layout.brows.scale), ink);
    }
    const cheek = patch(head, s * 0.37, -0.145, 0.009);
    if (mii.blush) k.ball(cheek, "#ef8589", 0, 0, 0, 0.114, 0.056, 0.016);
    if (mii.freckles) for (const i of [-1, 0, 1]) k.ball(cheek, "#723f39", i * 0.054, i ? 0.014 : -0.02, 0.018, 0.013);
  }
  noses[mii.nose](k, patch(head, 0, -0.073 + layout.nose.y * faceUnit, 0.01, layout.nose.scale), skin);
  if (!plan.mouthCovered) mouths[mii.mouth](k, patch(head, 0, mouthY, 0.022, layout.mouth.scale), ink);
  // Bärte rücken mit dem Mund, damit er frei bleibt.
  if (mii.facialHair === "stubble") stubble(k, head, hairColor, skin, f, { y: mouthY, scale: layout.mouth.scale });
  else beards[mii.facialHair](k, (x, y, lift) => patch(head, x, y + layout.mouth.y * faceUnit, lift), hairColor);
  return gaze;
}

type Cloth = { primary: string; trim: string; pants: string; skin: string };
type Outfit = {
  sleeve: number; // Saum unter dem Schultergelenk, 0 lässt Schultern und Arme frei
  knit?: (k: Kit, plan: Plan) => T.BufferGeometry; // eigene Stofffläche mit UVs für die Feinripp-Textur
  waist?: Waist; // Gürtellinie, wenn der Stoff nicht dem Rumpf folgt
  // Brustmotiv im Rumpf-Anker: x, y, z und Größe.
  motif: readonly [number, number, number, number];
  print?: "primary"; // Motivfarbe, sonst der Akzent
  draw: (k: Kit, torso: T.Group, cloth: Cloth, plan: Plan) => void;
};

// Rumpf im Rumpf-Anker: unten rund, oben mit flachen Schultern, damit unter dem Kinn ein Hals Platz hat.
// `q` läuft über das Profil: −π/2 Unterseite, 0 breiteste Stelle, π/2 Halsansatz.
const depth = 0.39 / 0.437, shoulder = 0.13, throat = 0.19;
const lower = (plan: { compact?: boolean }) => (plan.compact ? 0.47 : 0.509);
const belly = 0.6; // kleiner als 1: Der Bauch bleibt länger breit und läuft nicht spitz zu.
const girth = (q: number) => (q > 0 ? throat + (0.437 - throat) * Math.cos(q) : 0.437 * Math.max(0, Math.cos(q)) ** belly);
// Punkt knapp über dem Stoff, `face` −1 ist der Rücken.
function onTorso(q: number, x: number, lift: number, low = 0.509, face = 1): { at: Point; normal: Point } {
  const r = girth(q), sx = Math.min(1, Math.max(-1, x / r)), sz = Math.sqrt(1 - sx * sx) * face;
  const high = q > 0 ? shoulder : low;
  const cos = Math.max(0.02, Math.cos(q));
  const out = high * cos, up = (q > 0 ? 0.437 - throat : 0.437 * belly * cos ** (belly - 1)) * Math.sin(q), length = Math.hypot(out, up);
  const normal: Point = [(sx * out) / length, up / length, (sz * out) / length];
  return { at: [r * sx + normal[0] * lift, high * Math.sin(q) + normal[1] * lift, depth * r * sz + normal[2] * lift], normal };
}
function torsoShape(k: Kit, plan: Plan) {
  const low = lower(plan);
  return k.shape("mii-torso-" + low, () => {
    const profile = Array.from({ length: 25 }, (_, i) => {
      const q = -Math.PI / 2 + (i / 24) * Math.PI;
      return new T.Vector2(Math.max(0, girth(q)), (q > 0 ? shoulder : low) * Math.sin(q));
    });
    profile.push(new T.Vector2(0, shoulder));
    return new T.LatheGeometry(profile, 32);
  });
}

// Gürtellinie am Übergang zur Hose. Vor Reifen, Schoß und Tisch rückt sie bis über die breiteste Stelle.
function waistOf(plan: Omit<Plan, "waist">, own?: Waist): Waist {
  const low = lower(plan), high = plan.places.belt === "high";
  if (own && !high) return own;
  const y = high ? -0.055 : ((meshAnchors.waist[1] - meshAnchors.torso[1]) * low) / 0.509;
  // Unten schließt das Becken an, dort wird der Rumpf schmaler als die Hose.
  const at = (h: number) => Math.max(high ? 0 : 0.322, girth(Math.asin(h / low))) + 0.016;
  return [y, at(y + beltHalf), at(y - beltHalf)];
}
const beltHalf = 0.04;

// Stoff, der bündig auf dem Rumpf liegt: je Zeile eine Höhe `q` und die linke und rechte Kante.
type Row = readonly [q: number, left: number, right: number];
function drape(k: Kit, g: T.Group, plan: Plan, color: string, lift: number, rows: readonly Row[], face = 1) {
  const low = lower(plan);
  const geo = k.shape(["mii-drape", low, lift, face, rows.join()].join(":"), () => {
    const cols = 8, fine = 4;
    const position: number[] = [], normal: number[] = [], index: number[] = [];
    const count = (rows.length - 1) * fine;
    for (let i = 0; i <= count; i++) {
      const a = rows[Math.min(rows.length - 2, Math.floor(i / fine))], b = rows[Math.min(rows.length - 2, Math.floor(i / fine)) + 1];
      const t = i / fine - Math.min(rows.length - 2, Math.floor(i / fine));
      const [q, left, right] = [0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * t);
      for (let c = 0; c <= cols; c++) {
        const p = onTorso(q, left + (right - left) * (c / cols), lift, low, face);
        position.push(...p.at);
        normal.push(...p.normal);
        if (i === count || c === cols) continue;
        const n = i * (cols + 1) + c, m = n + cols + 1;
        // Die Zeilen laufen von oben nach unten, der Rücken ist gespiegelt.
        if (face > 0) index.push(n, m, m + 1, n, m + 1, n + 1);
        else index.push(n, m + 1, m, n, n + 1, m + 1);
      }
    }
    return mesh(position, normal, index);
  });
  return k.put(g, geo, color, 0, 0, 0, 1, 1, 1);
}
const mirror = (rows: readonly Row[], s: number): Row[] => rows.map(([q, a, b]) => (s > 0 ? [q, a, b] : [q, -b, -a]));

// Ringförmiger Saum, Kragen oder Gürtel. Der Rumpf ist vorn etwas flacher als breit.
function ring(k: Kit, g: T.Group, color: string, y: number, bottom: number, height: number, top = bottom) {
  const band = k.tube(g, color, 0, y, 0, bottom, height, top, 24);
  band.scale.z *= 0.91;
  return band;
}
// Bündchen am Halsansatz, vorn etwas tiefer. Liegt zur Hälfte im Stoff, steht also nirgends ab.
function collar(k: Kit, g: T.Group, color: string, thick: number, radius = 0.2, key = "collar") {
  const band = k.put(g, torus(k, key + thick, thick / radius), color, 0, shoulder + 0.002, 0.008, radius, radius * 0.95, radius);
  band.rotation.x = Math.PI / 2 + 0.05;
  return band;
}

// Feinripp-Tanktop: Träger, Ausschnitt und Armlöcher aus einer Fläche über der nackten Haut. Höhen im Rumpf-Anker.
const strapIn = 0.205, strapOut = 0.25, scoopTop = 0.115;
const scoops = [[1, -0.05], [-1, 0.03]] as const; // vorn tief, hinten flacher
const qAt = (y: number, low: number) => Math.asin(Math.min(1, y / (y > 0 ? shoulder : low)));
const scoopX = (y: number, bottom: number) =>
  y >= scoopTop ? strapIn : strapIn * Math.sqrt(Math.max(0, 1 - ((scoopTop - y) / (scoopTop - bottom)) ** 2));
const armholeX = (y: number) => strapOut + 0.19 * Math.min(1, Math.max(0, (0.1 - y) / 0.19)) ** 2.2 + (y < -0.09 ? 1 : 0);
function tankShape(k: Kit, plan: Plan) {
  const low = lower(plan);
  return k.shape("mii-tank-" + low, () => {
    const position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
    function panel(face: number, from: number, to: number, rows: number, cols: number, edges: (y: number) => readonly [number, number]) {
      const base = position.length / 3;
      for (let i = 0; i <= rows; i++) {
        const q = from + ((to - from) * i) / rows;
        const r = girth(q), [left, right] = edges((q > 0 ? shoulder : low) * Math.sin(q)).map((x) => Math.min(r, Math.max(-r, x)));
        for (let c = 0; c <= cols; c++) {
          const x = left + ((right - left) * c) / cols, p = onTorso(q, x, 0.014, low, face);
          position.push(...p.at);
          normal.push(...p.normal);
          // Die Rippen laufen senkrecht und gleich breit um den Rumpf, auf den Trägern längs.
          uv.push(Math.asin(Math.min(1, Math.max(-1, x / 0.437))) * 2.1, q);
          if (i === rows || c === cols) continue;
          const n = base + i * (cols + 1) + c, m = n + cols + 1;
          if (face > 0) index.push(n, m, m + 1, n, m + 1, n + 1);
          else index.push(n, m + 1, m, n, n + 1, m + 1);
        }
      }
    }
    for (const [face, bottom] of scoops) {
      const cut = qAt(bottom, low);
      for (const s of sides) panel(face, 1.52, cut, 26, 6, (y) => {
        const a = scoopX(y, bottom), b = Math.max(a, armholeX(y));
        return s > 0 ? [a, b] : [-b, -a];
      });
      panel(face, cut, -1.25, 18, 28, (y) => [-armholeX(y), armholeX(y)]);
    }
    const cloth = mesh(position, normal, index);
    cloth.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    return cloth;
  });
}
// Schmale Einfassung in Stofffarbe, einmal um den Ausschnitt und je einmal um die Armlöcher.
function tankEdges(k: Kit, g: T.Group, color: string, plan: Plan) {
  const low = lower(plan);
  const at = (y: number, x: number, face: number) => onTorso(qAt(y, low), x, 0.015, low, face).at;
  const [front, back] = scoops.map(([face, bottom]) => {
    const curve = Array.from({ length: 13 }, (_, i) => {
      const b = (i / 12) * Math.PI;
      return at(scoopTop - (scoopTop - bottom) * Math.sin(b), strapIn * Math.cos(b), face);
    });
    return [at(0.127, strapIn, face), ...curve, at(0.127, -strapIn, face)];
  });
  cord(k, g, color, 0.012, [...front, ...back.reverse()]);
  const heights = [0.123, 0.105, 0.08, 0.05, 0.02, -0.02, -0.055];
  for (const s of sides) cord(k, g, color, 0.012, [
    ...heights.map((y) => at(y, s * armholeX(y), 1)), at(-0.088, s * 0.44, 1),
    ...heights.map((y) => at(y, s * armholeX(y), -1)).reverse(),
  ]);
}
// Vier Rippen je Kachel, nur leicht schattiert. Der Farbton kommt aus der Stofffarbe.
function ribs() {
  const map = texture(64, (c) => {
    for (let x = 0; x < 64; x++) {
      const v = Math.round(205 + 50 * Math.sqrt(Math.abs(Math.sin(((x + 0.5) / 16) * Math.PI))));
      c.fillStyle = `rgb(${v - 3},${v - 3},${v})`;
      c.fillRect(x, 0, 1, 64);
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

const vee: readonly Row[] = [[1.5, -0.185, 0.185], [1.05, -0.16, 0.16], [0.6, -0.095, 0.095], [0.16, -0.008, 0.008]];
const chestMotif = [0, -0.09, 0.4, 1] as const;
const outfits: Record<FeatureId<"outfitStyle">, Outfit> = {
  tee: {
    sleeve: 0.2,
    motif: chestMotif,
    draw(k, g, { trim }, plan) {
      if (!plan.collarCovered) collar(k, g, trim, 0.026);
    },
  },
  hoodie: {
    sleeve: 0.285,
    motif: chestMotif,
    draw(k, g, { primary, trim }, plan) {
      // Abgelegte Kapuze: Wulst um den Hals, dahinter der Beutel mit hellem Futter.
      const shade = blend(primary, ink, 0.12);
      if (!plan.collarCovered) collar(k, g, shade, 0.05, 0.225);
      if (!plan.backTaken) {
        k.ball(g, shade, 0, 0.07, plan.compact ? -0.27 : -0.31, 0.25, 0.16, 0.12);
        k.ball(g, trim, 0, 0.165, -0.235, 0.19, 0.055, 0.085);
      }
      if (!plan.collarCovered) {
        for (const s of sides) {
          line(k, g, trim, 0.013, onTorso(1.15, s * 0.075, 0.03).at, onTorso(0.7, s * 0.085, 0.018).at, onTorso(0.3, s * 0.085, 0.016).at);
          k.ball(g, trim, ...onTorso(0.26, s * 0.085, 0.016).at, 0.022);
        }
      }
      if (!plan.compact) line(k, g, trim, 0.012, onTorso(-0.62, -0.2, 0.006).at, onTorso(-0.44, -0.145, 0.006).at,
        onTorso(-0.44, 0, 0.006).at, onTorso(-0.44, 0.145, 0.006).at, onTorso(-0.62, 0.2, 0.006).at);
    },
  },
  shirt: {
    sleeve: 0.285,
    motif: [0.215, -0.07, 0.345, 0.55],
    draw(k, g, { trim }, plan) {
      drape(k, g, plan, trim, 0.016, [[0.95, -0.03, 0.03], [0.1, -0.05, 0.05], [-0.5, -0.062, 0.062], [-0.66, -0.004, 0.004]]);
      const knot = onTorso(1.02, 0, 0.016).at;
      k.ball(g, trim, ...knot, 0.05, 0.04, 0.034);
      if (!plan.collarCovered) {
        // Steg um den Hals und zwei Kragenspitzen, die auf dem Hemd aufliegen.
        k.tube(g, white, 0, shoulder + 0.012, 0, 0.2, 0.06, 0.182, 24);
        for (const s of sides) drape(k, g, plan, white, 0.024, mirror([[1.52, 0.012, 0.17], [1.2, 0.035, 0.2], [0.92, 0.075, 0.2], [0.72, 0.13, 0.165]], s));
      }
    },
  },
  jacket: {
    sleeve: 0.285,
    motif: [0, -0.08, 0.412, 0.62],
    print: "primary",
    draw(k, g, { primary, trim }, plan) {
      // Offene Front: Shirt darunter, Kanten und Revers liegen auf der Jacke.
      drape(k, g, plan, trim, 0.008, [[1.5, -0.18, 0.18], [0.8, -0.125, 0.125], [0, -0.125, 0.125], [-1.1, -0.14, 0.14]]);
      const lapel = blend(primary, ink, 0.24);
      for (const s of sides) {
        drape(k, g, plan, lapel, 0.013, mirror([[0.3, 0.115, 0.14], [-1.1, 0.13, 0.155]], s));
        if (!plan.collarCovered) drape(k, g, plan, lapel, 0.02, mirror([[1.5, 0.13, 0.19], [1.12, 0.125, 0.27], [0.86, 0.12, 0.25], [0.3, 0.11, 0.15]], s));
      }
      if (plan.collarCovered) return;
      collar(k, g, trim, 0.02, 0.194, "inner");
      const back = k.put(g, torus(k, "stand", 0.22, Math.PI), lapel, 0, shoulder, -0.004, 0.22, 0.21, 0.22);
      back.rotation.x = -Math.PI / 2 + 0.12;
    },
  },
  dress: {
    sleeve: 0.17,
    motif: [0, -0.06, 0.402, 0.75],
    waist: [-0.21, 0.446, 0.446],
    draw(k, g, { primary, trim }, plan) {
      // Sitzend und in engen Posen kurzer Saum.
      const length = plan.compact ? 0.17 : 0.38;
      const bottom = plan.compact ? 0.47 : 0.53;
      const middle = -0.25 - length / 2;
      ring(k, g, primary, middle, bottom, length, 0.422);
      ring(k, g, trim, -0.25 - length, bottom + 0.008, 0.052);
      ring(k, g, trim, -0.21, 0.434, 0.075, 0.436);
      if (!plan.collarCovered) collar(k, g, trim, 0.022);
    },
  },
  jersey: {
    sleeve: 0.17,
    motif: [0, -0.14, 0.396, 0.98],
    draw(k, g, { trim, skin }, plan) {
      for (const s of sides) drape(k, g, plan, trim, 0.008, mirror([[0.85, 0.25, 0.3], [0, 0.29, 0.35], [-0.75, 0.24, 0.29]], s));
      if (plan.collarCovered) return;
      // V-Ausschnitt: Haut auf der Brust, das Band liegt flach auf ihrer Kante.
      drape(k, g, plan, skin, 0.008, vee);
      for (const s of sides) drape(k, g, plan, trim, 0.015, mirror(vee.map(([q, , x], i): Row => [i === 3 ? q - 0.12 : q, i === 3 ? -0.002 : x - 0.012, x + 0.042]), s));
      const back = k.put(g, torus(k, "nape", 0.13, Math.PI), trim, 0, shoulder - 0.004, 0, 0.2, 0.19, 0.2);
      back.rotation.x = -Math.PI / 2;
    },
  },
  overalls: {
    sleeve: 0.2,
    motif: [0, -0.1, 0.418, 0.72],
    waist: [-0.31, 0.463, 0.463],
    draw(k, g, { primary, pants, trim }, plan) {
      k.put(g, k.shape("mii-seat", () => shell(2.6)), pants, 0, -0.29, 0, 0.45, 0.23, 0.404);
      drape(k, g, plan, pants, 0.018, [[0.36, -0.18, 0.18], [0, -0.2, 0.2], [-0.45, -0.25, 0.25]]);
      if (!plan.collarCovered) collar(k, g, blend(primary, white, 0.35), 0.022);
      for (const s of sides) {
        for (const face of sides) drape(k, g, plan, pants, 0.02, mirror([[1.45, 0.17, 0.216], [0.9, 0.16, 0.222], [face > 0 ? 0.3 : -0.4, 0.12, 0.178]], s), face);
        const at = onTorso(0.34, s * 0.148, 0.03).at;
        k.ball(g, trim, ...at, 0.034, 0.034, 0.018);
      }
    },
  },
  sweater: {
    sleeve: 0.285,
    waist: [-0.362, 0.406, 0.374],
    motif: chestMotif,
    draw(k, g, { trim }, plan) {
      ring(k, g, trim, -0.36, 0.362, 0.1, 0.404);
      if (!plan.collarCovered) collar(k, g, trim, 0.042, 0.205);
    },
  },
  ribbedTank: {
    sleeve: 0,
    motif: [0, -0.18, 0.397, 0.8],
    knit: tankShape,
    draw: (k, g, { primary }, plan) => tankEdges(k, g, blend(primary, ink, 0.1), plan),
  },
};
const patterns: Record<FeatureId<"chestPattern">, Detail> = {
  plain() {},
  stripes(k, g, c) {
    for (const y of [-0.054, 0.054])
      line(k, g, c, 0.028, [-0.223, y, -0.061], [-0.118, y, -0.017], [0, y, 0], [0.118, y, -0.017], [0.223, y, -0.061]);
  },
  star: (k, g) => rainbowStar(k, g, 0.16),
  bolt: (k, g, c) => void plate(k, g, "bolt", c, boltPoints, 0.155, 0.014),
  heart: (k, g, c) => void plate(k, g, "heart", c, heartPoints, 0.135, 0.014),
  number: (k, g, c) => line(k, g, c, 0.033, [-0.09, 0.115, 0], [0.095, 0.115, 0], [-0.03, -0.13, 0]),
};

type MeshPart = {
  layered?: boolean; // Bereits mit k.print und k.polish fertiggestellt, UVs beim Anhängen erhalten.
  shine?: number; // Rauheit, wenn das Stück glänzt, sonst die Vorgabe des Slots
  draw(k: Kit, g: T.Group, color: string, trim: string, plan: Plan, form: Form): void;
  // Optionaler TV-Hook. Der registrierte Import liefert eine eigene, lokale
  // .glb-Geometrie mit Normalen und Vertexfarben im Koordinatensystem des Ankers.
  glb?: (color: string, trim: string) => Promise<T.BufferGeometry>;
};
// Halber Abstand des Ohrenpaars.
const earX = (f: Form) => meshAnchors.ears[0] * f.x / heads.round.x;

// Geschlossener Lederriemen auf Mundhöhe. Lange Strähnen brauchen seitlich
// mehr Platz, der seitliche Pferdeschwanz nur auf der positiven X-Seite.
function mouthBand(k: Kit, g: T.Group, f: Form, plan: Plan) {
  const hair = plan.hairStyle;
  const plaits = hair === "braids" || hair === "cornrows";
  const loose = hair === "waves" || hair === "long-curls";
  const flowing = loose || hair === "long" || hair === "bangs";
  const bobbed = hair === "bob" || hair === "wavy-bob";
  const wide = flowing || bobbed || plaits;
  const pony = hair === "ponytail";
  const radius = flowing ? (plan.backTaken ? 0.87 : 0.79) + (loose ? 0.03 : 0)
    : plaits ? 0.84 : bobbed ? 0.77 : 0.68;
  const depth = surface(f, 0, meshAnchors.mouth[1]);
  const band = k.shape(`mii-mouth-band-${wide}-${pony}-${f.power}`, () => {
    const geo = new T.TorusGeometry(1, 0.018, 8, 64);
    const pos = geo.attributes.position;
    const power = wide ? 3.6 : pony ? 2.9 : f.power;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const scale = Math.hypot(x, y) / (Math.abs(x) ** power + Math.abs(y) ** power) ** (1 / power);
      pos.setXYZ(i, x * scale * (pony && x > 0 ? 1.6 : 1), y * scale, pos.getZ(i));
    }
    geo.computeVertexNormals();
    return geo;
  });
  const back = hair === "bald" ? depth + 0.055 : 0.625;
  const front = depth + 0.055;
  k.put(g, band, "#16141c", 0, 0, (front - back) / 2 - depth,
    radius * f.x / heads.round.x, (front + back) / 2, 1.85).rotation.x = Math.PI / 2;
}

function temples(k: Kit, g: T.Group, color: string) {
  for (const s of sides) line(k, g, color, 0.021, [s * 0.445, 0.023, 0.107], [s * 0.559, 0.048, 0.046], [s * 0.659, 0.072, -0.55]);
  line(k, g, color, 0.023, [-0.08, 0, 0.107], [0, 0.03, 0.107], [0.08, 0, 0.107]);
}
function glasses(rim: (k: Kit, g: T.Group, color: string) => void): MeshPart {
  return {
    draw(k, g, color) {
      for (const s of sides) rim(k, group(g, s * 0.26, 0, 0.107), color);
      temples(k, g, color);
    },
  };
}

// Griff in der Faust. Die Neigung hält das Stück bei hängendem und angewinkeltem Arm aufrecht genug.
// Am Gürtel hängt es kopfüber nach außen, `upright` lässt Gefäße stehen.
function grip(g: T.Group, tilt: number, plan: Plan, upright = false) {
  const s = plan.places.hand === "left" ? 1 : -1;
  const belt = plan.places.hand === "hip";
  // Auf Stühlen rückt der Griff nach innen, weg von der Armlehne.
  const frame = group(g, belt ? 0 : s * (plan.chair ? -0.055 : 0.015), 0, belt ? 0.02 : 0.095);
  if (belt && !upright) frame.rotation.z = 2.75;
  if (plan.compact || belt) frame.scale.setScalar(0.85);
  const held = group(frame, 0, 0, 0);
  held.rotation.x = belt ? 0 : tilt;
  return held;
}

// Gurt schräg über die Brust, für Rückenteile ohne eigene Träger. Maße im Rücken-Anker.
const fromBack = ([x, y, z]: Point): Point => [x, y + meshAnchors.torso[1] - meshAnchors.back[1], z - meshAnchors.back[2]];
function strap(k: Kit, g: T.Group, color: string, plan: Plan) {
  if (plan.loose) return;
  line(k, g, color, 0.026, fromBack([-0.36, -0.2, -0.12]),
    ...[[-0.45, -0.3], [-0.2, -0.17], [0.12, -0.02], [0.5, 0.11], [0.95, 0.2], [1.35, 0.22]].map(([q, x]) => fromBack(onTorso(q, x, 0.012).at)),
    fromBack([0.21, 0.14, -0.13]), fromBack([0.19, 0.05, -0.37]));
}

// Poliertes Metall an Halsband, Gürtel und Haarschmuck
const steel = "#dfe3ee", brass = "#f2c65c";

// Satinkappe in Kopfmitte, Halbmesser 1. Der Saum rollt sich zur Haut ein.
function wrapCap(power: number) {
  const cols = 48, rows = 24;
  const geo = new T.SphereGeometry(1, cols, rows, 0, Math.PI * 2, 0, Math.PI - 1e-3);
  geo.rotateY(-Math.PI / 2);
  const pos = geo.attributes.position;
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
  for (let i = 0; i < pos.count; i++) {
    const a = Math.atan2(pos.getX(i), pos.getZ(i));
    const edge = Math.acos(Math.min(1, Math.max(-1, pos.getY(i)))) / Math.PI;
    const t = edge * wrapline(a), r = 1 - 0.1 * Math.max(0, (edge - 0.94) / 0.06) ** 2;
    pos.setXYZ(i, bend(Math.sin(a) * Math.sin(t)) * r, bend(Math.cos(t)) * r, bend(Math.cos(a) * Math.sin(t)) * r);
  }
  geo.computeVertexNormals();
  return geo;
}
// Herabhängendes Tuch: oben am Knoten gerafft, unten breiter, in weichen Falten. Geschlossen, damit es von beiden Seiten wirkt.
// `loft` hält es vor langem Haar im Nacken.
function wrapTail(top: number, end: number, wide: number, loft: number) {
  const geo = new T.BoxGeometry(2, 1, 1, 24, 10, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i), v = 0.5 - pos.getY(i);
    const fold = 0.026 * Math.cos(u * Math.PI * 3) * (0.35 + 0.65 * v);
    pos.setXYZ(i, u * (0.17 + (wide - 0.17) * Math.sqrt(v)), top + (end - top) * v - 0.03 * u * u * v,
      -0.585 + 0.05 * v + 0.05 * u * u + fold - loft * smooth(0, 0.35, v) + pos.getZ(i) * 0.024);
  }
  geo.computeVertexNormals();
  return geo;
}

function monogramLeather() {
  const map = texture(512, c => {
    c.fillStyle = "#402014";
    c.fillRect(0, 0, 512, 512);
    c.fillStyle = "#f4be65";
    for (const y of [26, 478]) c.fillRect(0, y, 512, 8);
    c.font = "italic bold 290px Georgia, serif";
    c.fillText("L", 5, 396, 160);
    c.fillText("V", 77, 322, 184);
    c.fill(new Path2D("M384 76 Q394 237 495 256 Q394 275 384 436 Q374 275 273 256 Q374 237 384 76"));
    c.fillStyle = "#402014";
    c.beginPath();
    c.ellipse(384, 256, 19, 32, 0, 0, 2 * Math.PI);
    c.fill();
  });
  map.wrapS = T.RepeatWrapping;
  map.repeat.x = 14;
  map.anisotropy = 8;
  return map;
}

function cognacLabel() {
  const map = texture(512, c => {
    c.fillStyle = "#79300a";
    c.fillRect(0, 0, 512, 512);
    const shield = new Path2D("M16 66 Q256 -30 496 66 V330 Q496 430 256 494 Q16 430 16 330Z");
    c.fillStyle = "#fff1cd";
    c.fill(shield);
    c.strokeStyle = "#dba042";
    c.lineWidth = 17;
    c.stroke(shield);
    c.lineWidth = 7;
    const crest = new Path2D("M207 96 L256 108 305 96 V151 Q305 186 256 211 Q207 186 207 151Z");
    c.fillStyle = "#8c2716";
    c.fill(crest);
    c.stroke(crest);
    c.fillStyle = "#e4ad46";
    c.fill(new Path2D("M221 58 L240 76 256 48 272 76 291 58 283 89 H229Z M256 119 266 142 288 148 266 155 256 181 246 155 224 148 246 142Z"));
    for (const s of sides) {
      c.save();
      c.translate(256, 0);
      c.scale(s, 1);
      c.stroke(new Path2D("M46 208 Q132 184 116 96 M90 185 Q140 178 148 146 M104 166 Q76 151 78 122 M28 386 H122"));
      c.restore();
    }
    c.textAlign = "center";
    c.fillStyle = "#391909";
    c.font = "bold 104px Georgia, serif";
    c.fillText("HENNESSY", 256, 334, 428);
    c.fill(new Path2D("M256 369 273 386 256 403 239 386Z"));
  });
  map.anisotropy = 8;
  return map;
}

// Diamant-Pavé: versetzte Steine mit hellen und dunkleren Facetten, dazwischen wenige Glanzpunkte. Weiß bis
// Grau, der Farbton kommt aus der Teilefarbe.
function pave() {
  const size = 256, cell = size / 8, r = cell * 0.47;
  const map = texture(size, (c) => {
    c.fillStyle = "#8d919e";
    c.fillRect(0, 0, size, size);
    const facet = (x: number, y: number, ax: number, ay: number, bx: number, by: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + ax, y + ay);
      c.lineTo(x + bx, y + by);
      c.closePath();
      c.fill();
    };
    // Eine Reihe und Spalte über den Rand hinaus, so bleibt die Kachel nahtlos.
    for (let row = 0; row <= 8; row++) for (let col = 0; col <= 8; col++) {
      const x = (col + (row % 2) / 2) * cell, y = row * cell;
      facet(x, y, 0, -r, r, 0, "#ffffff");
      facet(x, y, r, 0, 0, r, "#c9cedd");
      facet(x, y, 0, r, -r, 0, "#a6abbb");
      facet(x, y, -r, 0, 0, -r, "#eef2ff");
    }
    c.fillStyle = "#ffffff";
    for (const [x, y, s] of [[48, 40, 17], [176, 104, 13], [96, 184, 15], [224, 216, 11]]) {
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4, d = i % 2 ? s * 0.18 : s;
        c.lineTo(x + Math.sin(a) * d, y + Math.cos(a) * d);
      }
      c.fill();
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}
// Metall mit Pavé. Der Eigenglanz hält die Kette auch ohne Umgebungsspiegelung hell.
const bling = { roughness: 0.16, metalness: 0.68, glow: 0.3 };

// Fasst eigene Teilformen zu einer zusammen, damit ein Stück Textur und UVs gemeinsam behält.
function merged(parts: T.BufferGeometry[]) {
  const geo = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geo;
}

// Verlauf der Cuban-Link-Kette, `a` von −1 bis 1: vorn als weiche U-Kurve über die Brust, an den Seiten eng am Hals.
// Werte für onTorso(), `lift` hält die Glieder über jedem Stoff.
const chainFront = (a: number) => [-0.1 + 1.2 * Math.abs(a) ** 1.9, 0.27 * Math.sin(a * Math.PI / 2)] as const;
function chainPath(low: number) {
  const front = Array.from({ length: 33 }, (_, i) => {
    const [q, x] = chainFront(i / 16 - 1);
    return onTorso(q, x, 0.046, low);
  });
  // Hinten um den Nacken: über die rechte Schulter, den Rücken und die linke Schulter zurück nach vorn.
  const end = Math.acos(0.27 / girth(1.1));
  const back = Array.from({ length: 13 }, (_, i) => {
    const a = (i + 1) / 14, turn = end - a * (Math.PI + 2 * end);
    const q = 1.1 + 0.15 * Math.sin(a * Math.PI);
    return onTorso(q, girth(q) * Math.cos(turn), 0.042, low, Math.sin(turn) < 0 ? -1 : 1);
  });
  return [...front, ...back];
}

// Breite, flach liegende Glieder, abwechselnd gekippt und verdreht: so greifen sie wie beim Cuban Link ineinander.
function cubanChain(low: number) {
  const path = chainPath(low);
  const curve = new T.CatmullRomCurve3(path.map(({ at }) => new T.Vector3(...at)), true);
  const normals = path.map(({ normal }) => new T.Vector3(...normal));
  const link = new T.TorusGeometry(0.031, 0.0155, 6, 14);
  const count = Math.round(curve.getLength() / 0.049 / 2) * 2;
  const along = new T.Vector3(), out = new T.Vector3(), side = new T.Vector3(), at = new T.Vector3();
  const frame = new T.Matrix4(), turn = new T.Matrix4();
  const links = Array.from({ length: count }, (_, i) => {
    const t = i / count, s = i % 2 ? 1 : -1;
    curve.getPointAt(t, at);
    curve.getTangentAt(t, along);
    const u = curve.getUtoTmapping(t, 0) * path.length, j = Math.floor(u) % path.length;
    out.copy(normals[j]).lerp(normals[(j + 1) % path.length], u - Math.floor(u));
    out.addScaledVector(along, -out.dot(along)).normalize();
    side.crossVectors(out, along);
    const geo = link.clone();
    geo.applyMatrix4(turn.makeRotationZ(s * 0.3).multiply(frame.makeScale(1.25, 1, 1)));
    geo.applyMatrix4(turn.makeRotationX(s * 0.42));
    geo.applyMatrix4(frame.makeBasis(along, side, out).setPosition(at));
    const uv = geo.attributes.uv;
    for (let n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) * 2, uv.getY(n));
    return geo;
  });
  link.dispose();
  return merged(links);
}

// Das „$“ um (0, 0), halbe Höhe des S ist 1. `grow` verbreitert es für die dunkle Fassung.
const dollarCurve = () => new T.CatmullRomCurve3([
  [0.66, 0.56], [0.42, 0.9], [-0.05, 1], [-0.55, 0.86], [-0.7, 0.5], [-0.48, 0.18], [0, 0],
  [0.48, -0.18], [0.7, -0.5], [0.55, -0.86], [0.05, -1], [-0.42, -0.9], [-0.66, -0.56],
].map(([x, y]) => new T.Vector3(x, y, 0)));
const dollarSize = 0.105;
function dollarShapes(grow: number) {
  const curve = dollarCurve(), half = 0.25 + grow, steps = 36;
  const left: T.Vector2[] = [], right: T.Vector2[] = [];
  for (let i = 0; i <= steps; i++) {
    const p = curve.getPoint(i / steps), d = curve.getTangent(i / steps);
    left.push(new T.Vector2(p.x - d.y * half, p.y + d.x * half).multiplyScalar(dollarSize));
    right.push(new T.Vector2(p.x + d.y * half, p.y - d.x * half).multiplyScalar(dollarSize));
  }
  const s = new T.Shape([...left, ...right.reverse()]);
  const bars = sides.map((side) => {
    const x = side * 0.27, w = 0.095 + grow, h = 1.5 + grow;
    return new T.Shape([[x - w, -h], [x + w, -h], [x + w, h], [x - w, h]]
      .map(([px, py]) => new T.Vector2(px, py).multiplyScalar(dollarSize)));
  });
  return { s, bars };
}
// Ausgezogener Anhänger mit Fase, Rückseite bei z = 0. Die Balken sind flacher als das S, sonst flimmert die Kreuzung.
function dollarBody(grow: number, depth: number, bevel: number) {
  const { s, bars } = dollarShapes(grow);
  const extrude = (shape: T.Shape, deep: number) => new T.ExtrudeGeometry(shape, {
    depth: deep, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.6, bevelSegments: 2,
  });
  const geo = merged([extrude(s, depth), ...bars.map((bar) => extrude(bar, depth * 0.66))]);
  // Extrude-UVs sind Formkoordinaten. Eine Pavé-Kachel ist 0,1 groß.
  const uv = geo.attributes.uv;
  for (let n = 0; n < uv.count; n++) uv.setXY(n, uv.getX(n) * 10, uv.getY(n) * 10);
  return geo;
}

// Vierzackiger Glanzstern.
function glintShape(size: number) {
  return new T.Shape(Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4, r = i % 2 ? size * 0.17 : size;
    return new T.Vector2(Math.sin(a) * r, Math.cos(a) * r);
  }));
}

function icedChain(k: Kit, g: T.Group, color: string, plan: Plan) {
  const low = lower(plan);
  const chest = group(g, 0, meshAnchors.torso[1] - meshAnchors.neck[1], 0);
  const shade = blend(color, ink, 0.72);

  const links = group(chest, 0, 0, 0);
  k.put(links, k.shape("mii-iced-links-" + low, () => cubanChain(low)), color, 0, 0, 0, 1, 1, 1);
  k.print(links, "mii-pave", pave, bling);
  // Dunkle Seele unter den Gliedern: Sie trennt die Kette auch von weißem Stoff.
  const core = group(chest, 0, 0, 0);
  cord(k, core, shade, 0.014, chainPath(low).map(({ at, normal }): Point =>
    [at[0] - normal[0] * 0.014, at[1] - normal[1] * 0.014, at[2] - normal[2] * 0.014]));
  k.polish(core, 0.35, 0.4);

  // Der Anhänger hängt frei vor Brustmotiv und Knopfleiste, unten leicht zum Körper geneigt.
  const pendant = group(chest, 0, plan.compact ? -0.205 : -0.233, 0.443);
  pendant.rotation.x = 0.12;
  if (plan.compact) pendant.scale.setScalar(0.84);

  // Diamantbesetzte Öse zwischen unterstem Glied und dem „$“
  const bail = group(pendant, 0, 0, 0);
  k.put(bail, k.shape("mii-iced-bail", () => {
    const geo = new T.TorusGeometry(0.027, 0.012, 10, 20);
    geo.scale(0.85, 1.25, 1);
    return geo;
  }), color, 0, 0.172, 0.012, 1, 1, 1);
  k.print(bail, "mii-pave", pave, bling);

  const rim = group(pendant, 0, 0, -0.012);
  k.put(rim, k.shape("mii-iced-rim", () => dollarBody(0.11, 0.016, 0)), shade, 0, 0, 0, 1, 1, 1);
  k.polish(rim, 0.3, 0.45);
  const body = group(pendant, 0, 0, 0);
  k.put(body, k.shape("mii-iced-dollar", () => dollarBody(0, 0.03, 0.009)), color, 0, 0, 0.004, 1, 1, 1);
  k.print(body, "mii-pave", pave, bling);

  // Gefasste Steine auf dem S und an den Balkenenden
  const stones = group(pendant, 0, 0, 0.044);
  const cut = k.shape("mii-strass", () => new T.OctahedronGeometry(1));
  const curve = dollarCurve();
  for (let i = 0; i <= 14; i++) {
    const p = curve.getPoint(i / 14);
    k.put(stones, cut, white, p.x * dollarSize, p.y * dollarSize, 0, 0.0095, 0.0095, 0.007);
  }
  for (const s of sides) for (const end of sides)
    k.put(stones, cut, white, s * 0.27 * dollarSize, end * 1.33 * dollarSize, -0.012, 0.0085, 0.0085, 0.007);
  k.polish(stones, 0.05, 0.25);

  // Drei weiße Glanzsterne: zwei am Anhänger, einer an der Kette.
  const glints = group(chest, 0, 0, 0);
  const [q, x] = chainFront(-0.62);
  const onChain = onTorso(q, x, 0.09, low).at;
  k.put(glints, k.shape("mii-iced-glints-" + [low, !!plan.compact].join(":"), () => {
    const spot = (size: number, at: Point) =>
      new T.ExtrudeGeometry(glintShape(size), { depth: 0.002, bevelEnabled: false }).translate(...at);
    // Sterne am Anhänger folgen seiner Lage und Größe.
    const hang = (px: number, py: number): Point => {
      const s = pendant.scale.x;
      return [px * s, pendant.position.y + py * s, pendant.position.z + (0.062 + py * 0.12) * s];
    };
    return merged([spot(0.055, hang(0.078, 0.092)), spot(0.04, hang(-0.076, -0.082)), spot(0.038, onChain)]);
  }), "#ffffff", 0, 0, 0, 1, 1, 1);
  k.print(glints, "mii-pave", pave, { roughness: 0.1, metalness: 0, glow: 1 });
}

const accessories: { [S in MiiSlot]: Record<AccessoryId<S>, MeshPart> } = {
  hat: {
    cap: {
      draw(k, g, c, trim, plan) {
        k.ball(g, c, 0, -0.204, -0.014, 0.685, plan.compact ? 0.327 : 0.372, 0.598);
        k.ball(g, trim, 0, -0.246, 0.51, 0.515, 0.046, plan.compact ? 0.216 : 0.32).rotation.x = 0.09;
        k.ball(g, trim, 0, plan.compact ? 0.124 : 0.165, 0, 0.067, 0.035, 0.067);
      },
    },
    beanie: {
      draw(k, g, c, _, plan) {
        k.ball(g, c, 0, -0.205, 0, 0.686, plan.compact ? 0.333 : 0.395, 0.61);
        const band = k.shape("mii-knit", () => new T.TorusGeometry(0.615, 0.09, 10, 32));
        k.put(g, band, c, 0, -0.239, 0, 1, 0.88, 1).rotation.x = Math.PI / 2;
        k.ball(g, c, 0, plan.compact ? 0.153 : 0.248, 0, plan.compact ? 0.067 : 0.113);
      },
    },
    "top-hat": {
      draw(k, g, c, trim, plan) {
        const height = plan.compact ? 0.3 : 0.52;
        ring(k, g, c, -0.13, 0.69, 0.055);
        ring(k, g, c, -0.11 + height / 2, 0.42, height, 0.47);
        ring(k, g, trim, -0.055, 0.438, 0.1, 0.446);
      },
    },
    crown: {
      draw(k, g, c, trim, plan) {
        const spike = plan.compact ? 0.15 : 0.24;
        ring(k, g, c, -0.055, 0.43, 0.16, 0.46);
        for (let i = 0; i < 6; i++) {
          const a = Math.PI / 2 + i * Math.PI / 3;
          const x = 0.415 * Math.cos(a), z = 0.378 * Math.sin(a);
          k.tube(g, c, x, 0.02 + spike / 2, z, 0.095, spike, 0.008, 8);
          k.ball(g, c, x, 0.02 + spike, z, 0.044);
        }
        k.ball(g, trim, 0, -0.055, 0.42, 0.062, 0.058, 0.034);
        for (const s of sides) k.ball(g, trim, s * 0.25, -0.055, 0.345, 0.04);
      },
    },
    headband: {
      draw(k, g, c, trim) {
        k.put(g, torus(k, "band", 0.075), c, 0, -0.29, 0, 0.66, 0.585, 0.95).rotation.x = Math.PI / 2;
        k.put(g, torus(k, "stripe", 0.022), trim, 0, -0.29, 0, 0.706, 0.628, 1).rotation.x = Math.PI / 2;
        k.ball(g, c, 0.69, -0.31, -0.08, 0.075);
        k.ball(g, c, 0.76, -0.39, -0.09, 0.055, 0.12, 0.04).rotation.z = 0.6;
      },
    },
    headphones: {
      draw(k, g, c, trim, _, f) {
        // Bügel von Ohr zu Ohr, über der vollen Haarhöhe.
        k.put(g, torus(k, "arc", 0.06, Math.PI), c, 0, -f.y, 0, 0.76, 0.75, 1);
        for (const s of sides) {
          k.ball(g, c, s * 0.75, -f.y, 0.01, 0.13, 0.21, 0.18);
          k.ball(g, trim, s * 0.85, -f.y, 0.01, 0.055, 0.125, 0.105);
        }
      },
    },
    cowboy: {
      draw(k, g, c, trim, plan) {
        const height = plan.compact ? 0.28 : 0.4;
        const width = plan.compact ? 0.82 : 0.96;
        k.ball(g, c, 0, -0.14, 0, width, 0.047, width * 0.76);
        for (const s of sides) k.ball(g, c, s * width * 0.84, -0.065, 0, 0.19, 0.047, 0.5).rotation.z = s * 0.6;
        ring(k, g, c, -0.12 + height / 2, 0.455, height, 0.36);
        for (const s of sides) k.ball(g, c, s * 0.155, -0.12 + height, 0, 0.21, 0.085, 0.3);
        ring(k, g, trim, -0.07, 0.462, 0.085, 0.442);
      },
    },
    durag: {
      shine: 0.36,
      draw(k, g, c, _, plan, f) {
        const cap = group(g, 0, -f.y, 0); // rechnet ab Kopfmitte
        const [w, h, d] = [0.712, f.y + 0.03, f.z + 0.034];
        const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / f.power);
        const at = (a: number, t: number, lift = 1): Point =>
          [bend(Math.sin(a) * Math.sin(t)) * w * lift, bend(Math.cos(t)) * h * lift, bend(Math.cos(a) * Math.sin(t)) * d * lift];
        k.put(cap, k.shape("mii-durag-" + f.power, () => wrapCap(f.power)), c, 0, 0, 0, w, h, d);
        // Umgeschlagenes Band am Saum, feine Mittelnaht von der Stirn bis zum Knoten.
        cord(k, cap, blend(c, white, 0.1), 0.024, Array.from({ length: 32 }, (_, i) => {
          const a = (i / 32) * Math.PI * 2;
          return at(a, wrapline(a) - 0.045);
        }));
        strand(k, cap, blend(c, white, 0.26), ...Array.from({ length: 13 }, (_, i): Knot => {
          const t = -wrapline(0) + 0.09 + (i / 12) * (wrapline(0) + 1.62);
          return [...at(t < 0 ? 0 : Math.PI, Math.abs(t), 1.004), 0.0105];
        }));
        const back = -d - 0.015;
        k.put(cap, k.shape("mii-shoulder", () => new T.SphereGeometry(1, 20, 14)), blend(c, white, 0.08), 0, -0.13, back, 0.1, 0.07, 0.06);
        // Lehne und Rucksack beginnen gleich unter dem Nacken, dort bleibt das Tuch kurz.
        const end = plan.chair ? -0.36 : plan.backTaken ? -0.48 : plan.compact ? -0.66 : -0.84;
        const free = !plan.compact && !plan.backTaken;
        const loft = plan.loose ? 0 : plan.hairStyle === "cornrows" ? 0.08
          : ["long", "bangs", "waves", "long-curls"].includes(plan.hairStyle) && free ? 0.13 : ["bob", "wavy-bob"].includes(plan.hairStyle) && free ? 0.04 : 0;
        k.put(cap, k.shape(["mii-durag-tail", end, loft].join(":"), () => wrapTail(-0.13, end, 0.24 - end * 0.27, loft)), c, 0, 0, 0, 1, 1, 1);
        for (const s of sides)
          strand(k, cap, blend(c, white, 0.08), [s * 0.03, -0.13, back - 0.03, 0.03], [s * 0.11, -0.21, back - 0.05, 0.036], [s * 0.16, -0.33, back - 0.04, 0.034], [s * 0.17, -0.42, back - 0.03, 0.028]);
      },
    },
  },
  eyewear: {
    "round-glasses": glasses((k, g, c) => void k.put(g, k.shape("mii-rim", () => new T.TorusGeometry(0.191, 0.026, 8, 24)), c, 0, 0, 0, 1, 1, 1)),
    "square-glasses": glasses((k, g, c) => {
      for (const d of sides) {
        k.box(g, c, 0, d * 0.168, 0, 0.401, 0.049, 0.05, true);
        k.box(g, c, d * 0.181, 0, 0, 0.049, 0.356, 0.05, true);
      }
    }),
    "heart-glasses": glasses((k, g, c) => {
      const outline = heartPoints.map(([x, y]): Point => [x * 0.19, y * 0.19, 0]);
      line(k, g, c, 0.028, ...outline, outline[0]);
    }),
    sunglasses: glasses((k, g, c) => {
      k.ball(g, "#1d1830", 0, -0.01, 0, 0.195, 0.155, 0.034);
      line(k, g, c, 0.028, [-0.19, 0.095, 0.02], [0, 0.135, 0.028], [0.19, 0.095, 0.02]);
      line(k, g, white, 0.012, [-0.11, 0.035, 0.042], [-0.04, 0.078, 0.042]);
    }),
    monocle: {
      draw(k, g, color) {
        const rim = k.shape("mii-rim", () => new T.TorusGeometry(0.191, 0.026, 8, 24));
        k.put(g, rim, color, 0.26, 0, 0.107, 1, 1, 1);
        line(k, g, color, 0.009, [0.44, -0.08, 0.09], [0.54, -0.3, 0.02], [0.5, -0.55, -0.08]);
      },
    },
  },
  neck: {
    "bow-tie": {
      draw(k, g, c, _, plan) {
        const bow = group(g, 0, -0.205, 0.325);
        bow.rotation.x = -0.42;
        if (plan.compact) bow.scale.setScalar(0.76);
        for (const s of sides) k.ball(bow, c, s * 0.105, 0, 0, 0.102, 0.077, 0.045).rotation.z = s * 0.23;
        k.ball(bow, c, 0, 0, 0.034, 0.055);
      },
    },
    scarf: {
      draw(k, g, c, trim, plan) {
        const wrap = k.put(g, torus(k, "scarf", 0.36), c, 0, -0.155, 0.012, 0.25, 0.245, 0.25);
        wrap.rotation.x = Math.PI / 2 + 0.1;
        k.ball(g, blend(c, ink, 0.12), 0.13, -0.2, 0.27, 0.085, 0.075, 0.07);
        const length = plan.compact ? 0.24 : 0.34;
        const end = group(g, 0.14, -0.21, 0.355);
        end.rotation.set(-0.1, 0.24, 0.1);
        k.box(end, c, 0, -length / 2, 0, 0.15, length, 0.06, true);
        for (const y of [0.05, 0.11]) k.box(end, trim, 0, y - length, 0.028, 0.154, 0.03, 0.02);
      },
    },
    chain: {
      draw(k, g, c) {
        const drop = meshAnchors.torso[1] - meshAnchors.neck[1];
        const link = (q: number, x: number, lift: number) => {
          const [px, py, pz] = onTorso(q, x, lift).at;
          return [px, py + drop, pz] as const;
        };
        for (let i = -8; i <= 8; i++) {
          const a = i / 8;
          k.ball(g, c, ...link(0.3 + 1.15 * Math.abs(a) ** 1.7, 0.2 * Math.sin(a * Math.PI / 2), 0.012), 0.027);
        }
        k.ball(g, c, ...link(0.16, 0, 0.02), 0.062, 0.062, 0.028);
      },
    },
    bandana: {
      draw(k, g, c, trim, plan) {
        const roll = k.put(g, torus(k, "kerchief", 0.17), c, 0, -0.17, 0.01, 0.222, 0.215, 0.222);
        roll.rotation.x = Math.PI / 2 + 0.14;
        // Das Dreieck liegt auf der Brust auf. Es rechnet im Rumpf-Anker.
        const chest = group(g, 0, meshAnchors.torso[1] - meshAnchors.neck[1], 0);
        drape(k, chest, plan, c, 0.026, [[1.45, -0.2, 0.2], [0.95, -0.2, 0.2], [0.45, -0.1, 0.1], [0.02, -0.004, 0.004]]);
        for (const [q, x] of [[0.95, -0.09], [0.95, 0.09], [0.5, 0]]) k.ball(chest, trim, ...onTorso(q, x, 0.03).at, 0.022, 0.022, 0.012);
      },
    },
    icedDollarChain: {
      layered: true,
      draw: (k, g, c, _, plan) => icedChain(k, g, c, plan),
    },
    dogCollar: {
      shine: 0.32,
      draw(k, g, c) {
        const chest = group(g, 0, meshAnchors.torso[1] - meshAnchors.neck[1], 0);
        // Breites Band, unten auf den Schultern, oben knapp unter dem Kinn.
        k.put(chest, k.shape("mii-dog-collar", () => new T.LatheGeometry(
          [[0.25, 0.1], [0.279, 0.116], [0.281, 0.127], [0.224, 0.184], [0.212, 0.188], [0.19, 0.18]].map(([r, y]) => new T.Vector2(r, y)), 40,
        )), c, 0, 0, 0, 1, 1, 0.95);
        const bead = k.shape("mii-shoe", () => new T.SphereGeometry(1, 20, 14));
        for (let i = 1; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          k.put(chest, bead, steel, Math.sin(a) * 0.255, 0.158, Math.cos(a) * 0.255 * 0.95, 0.021, 0.021, 0.021);
        }
        // Lasche, D-Ring und Marke liegen vorn auf der Brust.
        const lay = (q: number, lift: number) => {
          const { at, normal } = onTorso(q, 0, lift);
          const spot = group(chest, ...at);
          spot.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...normal));
          return spot;
        };
        k.box(chest, steel, 0, 0.152, 0.248, 0.075, 0.05, 0.03, true).rotation.x = -0.75;
        const loop = lay(0.93, 0.04);
        k.put(loop, torus(k, "d-ring", 0.2, Math.PI), steel, 0, 0.012, 0, 0.056, 0.062, 0.056).rotation.z = Math.PI;
        k.tube(loop, steel, 0, 0.012, 0, 0.0115, 0.125, 0.0115, 10).rotation.z = Math.PI / 2;
        const tag = lay(0.34, 0.034);
        k.tube(tag, steel, 0, 0, 0, 0.056, 0.016, 0.056, 24).rotation.x = Math.PI / 2;
        k.put(tag, torus(k, "tag", 0.14), steel, 0, 0, 0.006, 0.05, 0.05, 0.05);
        for (const y of [0.012, -0.012]) k.box(tag, "#8f95ab", 0, y, 0.009, 0.045 + y, 0.008, 0.006);
      },
    },
  },
  back: {
    backpack: {
      draw(k, g, c, trim, plan) {
        const depth = plan.compact ? 0.21 : 0.32;
        k.box(g, c, 0, -0.121, -0.021, 0.72, 0.645, depth, true);
        k.box(g, trim, 0, -0.208, -depth / 2, 0.559, 0.274, 0.164, true);
        // Kleine Trageschlaufe, am Gürtel und am Stuhl hängt er daran.
        line(k, g, trim, 0.022, [-0.09, 0.19, 0.02], [-0.06, 0.255, 0.02], [0.06, 0.255, 0.02], [0.09, 0.19, 0.02]);
        if (plan.loose) return;
        for (const s of sides) {
          line(k, g, c, 0.036, [s * 0.22, 0.12, 0.1], fromBack([s * 0.23, 0.15, -0.12]),
            ...[[1.2, 0.22], [0.8, 0.245], [0.25, 0.25], [-0.3, 0.27], [-0.6, 0.3]].map(([q, x]) => fromBack(onTorso(q, s * x, 0.014).at)),
            fromBack([s * 0.33, -0.3, -0.05]));
        }
      },
    },
    cape: {
      draw(k, g, c, trim, plan) {
        const length = plan.compact ? 0.64 : 0.92;
        for (const [color, key, width, z] of [[c, "cape", 1, -0.045], [trim, "lining", 0.9, 0]] as const) {
          const cloth = plate(k, g, key + length, color,
            [[-0.36 * width, 0], [0.36 * width, 0], [0.7 * width, -length], [-0.7 * width, -length]], 1, 0.045);
          cloth.position.set(0, 0.1, z);
          cloth.rotation.x = 0.09;
        }
        if (plan.loose) return;
        // Schulterkragen und Kette halten den Umhang vorn zusammen.
        for (const s of sides) {
          line(k, g, trim, 0.034, [s * 0.32, 0.13, 0], fromBack([s * 0.33, 0.12, -0.12]), fromBack(onTorso(0.95, s * 0.32, 0.012).at), fromBack(onTorso(1, s * 0.2, 0.02).at));
          k.ball(g, trim, ...fromBack(onTorso(1, s * 0.2, 0.03).at), 0.05);
        }
        line(k, g, trim, 0.014, ...[-0.2, -0.1, 0, 0.1, 0.2].map((x) => fromBack(onTorso(1 - 0.3 * Math.cos(x * 7.8), x, 0.02).at)));
      },
    },
    wings: {
      draw(k, g, c, trim) {
        for (const s of sides) {
          for (const [x, y, length, width, angle] of [
            [0.66, 0.31, 0.44, 0.14, 0.62], [0.76, 0.07, 0.47, 0.125, 0.24], [0.65, -0.17, 0.39, 0.115, -0.12],
          ]) {
            k.ball(g, c, s * x, y, -0.1, length, width, 0.055).rotation.z = s * angle;
            k.ball(g, trim, s * (x + 0.8 * length * Math.cos(angle)), y + 0.8 * length * Math.sin(angle), -0.075,
              0.085, 0.052, 0.038).rotation.z = s * angle;
          }
        }
      },
    },
    guitar: {
      draw(k, g, c, trim, plan) {
        k.ball(g, c, -0.45, -0.29, -0.1, 0.35, 0.37, 0.095);
        k.ball(g, c, -0.23, -0.08, -0.1, 0.25, 0.25, 0.09);
        k.ball(g, trim, -0.4, -0.23, -0.19, 0.11, 0.11, 0.02);
        line(k, g, trim, 0.052, [-0.15, 0, -0.1], [0.78, 0.8, -0.1]);
        k.box(g, trim, 0.86, 0.87, -0.1, 0.15, 0.22, 0.07, true).rotation.z = -0.86;
        for (const [x, y] of [[0.8, 0.94], [0.9, 0.82]]) k.ball(g, c, x, y, -0.1, 0.038);
        strap(k, g, trim, plan);
      },
    },
    sword: {
      draw(k, g, c, trim, plan) {
        line(k, g, c, 0.052, [-0.66, -0.76, -0.11], [0.5, 0.48, -0.11]);
        k.ball(g, c, -0.67, -0.77, -0.11, 0.055);
        line(k, g, trim, 0.048, [0.36, 0.62, -0.11], [0.64, 0.34, -0.11]);
        line(k, g, trim, 0.044, [0.5, 0.48, -0.11], [0.75, 0.75, -0.11]);
        k.ball(g, trim, 0.78, 0.78, -0.11, 0.075);
        strap(k, g, trim, plan);
      },
    },
  },
  faceExtra: {
    "star-sticker": { draw: (k, g) => rainbowStar(k, g, 0.098) },
    plaster: {
      draw(k, g, c) {
        const strip = group(g, 0, 0, 0);
        strip.rotation.z = 0.42;
        k.box(strip, c, 0, 0, 0, 0.21, 0.092, 0.022, true);
        k.box(strip, "#e8ab8c", 0, 0, 0.012, 0.08, 0.074, 0.012, true);
      },
    },
    earrings: {
      draw(k, g, c, _, { layout }, f) {
        const hoop = torus(k, "hoop", 0.24), size = layout.faceExtra.scale;
        for (const s of sides) {
          const ear = group(g, s * (earX(f) + 0.048), -0.13, 0.082);
          ear.scale.setScalar(size);
          k.put(ear, hoop, c, s * 0.017, -0.08, -0.012, 0.064, 0.064, 0.064).rotation.y = s * 0.45;
          k.ball(ear, c, 0, 0, 0, 0.033);
        }
      },
    },
    ballGag: {
      draw(k, g, c, _, plan, f) {
        mouthBand(k, g, f, plan);
        for (const s of sides) k.ball(g, fabric("silver"), s * 0.156, 0, 0.055, 0.017);
        k.ball(g, c, 0, 0, 0.081, 0.128);
        k.ball(g, white, -0.045, 0.055, 0.186, 0.032, 0.019, 0.012).rotation.z = 0.5;
      },
    },
    lollipop: {
      draw(k, g, c, trim) {
        k.ball(g, "#8e3b4c", 0, 0, 0.004, 0.06, 0.048, 0.024);
        line(k, g, trim, 0.017, [0, 0, 0.012], [0.17, -0.09, 0.13]);
        k.ball(g, c, 0.215, -0.115, 0.155, 0.1, 0.1, 0.062);
        k.put(g, torus(k, "swirl", 0.17), trim, 0.215, -0.115, 0.215, 0.052, 0.052, 0.052);
      },
    },
  },
  hand: {
    hennessy: {
      layered: true,
      draw(k, g, _c, _trim, plan) {
        const held = grip(g, 0.22, plan, true);
        const side = plan.places.hand === "left" ? 1 : -1;
        const hip = plan.places.hand === "hip";
        // Der Hals liegt in der Faust, der Bauch schwingt nach außen. Am Hüftanker bleibt das Glas senkrecht.
        held.position.x = side * (hip ? 0.15 : plan.chair ? 0.055 : 0.018);
        held.position.z = hip ? 0.12 : 0.016;
        held.rotation.z = hip ? 0 : side * 0.36;
        const glass = group(held, 0, 0, 0);
        k.put(glass, k.shape("mii-cognac", () => new T.LatheGeometry([
          [0, -0.435], [0.105, -0.435], [0.12, -0.429], [0.127, -0.415],
          [0.13, -0.39], [0.13, -0.245], [0.126, -0.22], [0.115, -0.195],
          [0.094, -0.174], [0.064, -0.156], [0.048, -0.14], [0.041, -0.12],
          [0.038, -0.09], [0.038, 0.155], [0, 0.155],
        ].map(([r, y]) => new T.Vector2(r, y)), 48)), "#8c3609", 0, 0, 0, 1, 1, 1);
        k.tube(glass, "#4a1908", 0, -0.415, 0, 0.129, 0.017, 0.126, 48);
        k.polish(glass, 0.13);
        const foil = group(held, 0, 0, 0);
        k.tube(foil, "#f7b739", 0, 0.164, 0, 0.047, 0.087, 0.044, 32);
        for (const y of [0.094, 0.138, 0.2]) k.tube(foil, "#ffe49a", 0, y, 0, 0.049, 0.012, 0.049, 32);
        k.polish(foil, 0.23, 0.48);
        const label = group(held, 0, -0.317, 0);
        k.put(label, k.shape("mii-cognac-label", () =>
          new T.CylinderGeometry(0.132, 0.132, 0.145, 32, 1, true, -1.02, 2.04)
        ), "#ffffff", 0, 0, 0, 1, 1, 1);
        k.print(label, "mii-hennessy", cognacLabel);
      },
    },
    blackDildo: {
      draw(k, g, _c, _trim, plan) {
        const held = grip(g, 0.72, plan);
        held.rotation.z = 0.35;
        const black = "#15141c";
        const shaft = k.shape("mii-blackDildo", () => new T.CapsuleGeometry(0.078, 0.45, 6, 24));
        k.put(held, shaft, black, 0, 0.105, 0, 1, 1, 1);
        k.put(held, torus(k, "toy-rim", 0.13), black, 0, 0.284, 0, 0.078, 0.078, 0.078).rotation.x = Math.PI / 2;
        k.tube(held, black, 0, -0.173, 0, 0.118, 0.054, 0.106, 24);
      },
    },
    mic: {
      draw(k, g, c, trim, plan) {
        const held = grip(g, 0.8, plan);
        k.tube(held, c, 0, 0.03, 0, 0.042, 0.44, 0.056, 10);
        k.tube(held, trim, 0, 0.26, 0, 0.072, 0.045, 0.072, 12);
        k.ball(held, trim, 0, 0.37, 0, 0.12);
      },
    },
    wand: {
      draw(k, g, c, trim, plan) {
        const held = grip(g, 0.8, plan);
        held.rotation.z = plan.places.hand === "left" ? -0.55 : 0.55; // nach außen, sonst steckt der Stern beim Sitzen im Kopf
        k.tube(held, c, 0, 0.17, 0, 0.034, 0.72, 0.026, 8);
        k.tube(held, trim, 0, -0.17, 0, 0.042, 0.09, 0.042, 8);
        plate(k, group(held, 0, 0.62, -0.02), "star", trim, starPoints, 0.15, 0.04);
      },
    },
    mug: {
      draw(k, g, c, trim, plan) {
        const held = grip(g, 0.6, plan, true);
        k.tube(held, c, 0, 0.06, 0.1, 0.122, 0.26, 0.138, 16);
        k.tube(held, trim, 0, 0.18, 0.1, 0.144, 0.038, 0.144, 16);
        k.tube(held, "#5a3426", 0, 0.201, 0.1, 0.112, 0.008, 0.112, 16);
        k.put(held, torus(k, "handle", 0.28), c, 0, 0.06, -0.045, 0.074, 0.074, 0.074).rotation.y = Math.PI / 2;
      },
    },
  },
  // Um die Gürtellinie bei y = 0. Höhe und Weite kommen aus plan.waist, so passt jeder Gürtel zu jedem Outfit.
  belt: {
    lvBelt: {
      layered: true,
      draw(k, g, _c, _trim, { waist: [, top, bottom] }) {
        const h = beltHalf * 1.32;
        const slope = (top - bottom) / (2 * beltHalf);
        const radius = (top + bottom) / 2 + 0.018;
        const strap = group(g, 0, 0, 0);
        k.put(strap, k.shape(["mii-lv", top, bottom].join(":"), () =>
          new T.CylinderGeometry(radius + slope * h, radius - slope * h, 2 * h, 64, 1, true)
        ), "#ffffff", 0, 0, 0, 1, 1, 0.91);
        k.print(strap, "mii-monogram", monogramLeather);
        const edges = group(g, 0, 0, 0);
        for (const s of sides) {
          const r = radius + s * slope * h;
          k.put(edges, k.shape("mii-lv-edge-" + r, () => new T.RingGeometry(r - 0.045, r, 64)),
            "#532916", 0, s * h, 0, 1, 0.91, 1).rotation.x = -s * Math.PI / 2;
        }
        k.polish(edges, 0.42);
        const buckle = group(g, 0, 0, radius * 0.91);
        buckle.rotation.x = Math.atan(slope * 0.91);
        const gold = group(buckle, 0, 0, 0);
        k.box(gold, "#9d5612", 0, 0, 0, 0.16, 0.065, 0.035, true);
        // Die beiden Buchstaben überlappen sich auf unterschiedlichen Ebenen.
        const letter = (id: string, z: number, points: [number, number][]) => {
          const shape = k.shape("mii-lv-" + id, () => new T.ExtrudeGeometry(
            new T.Shape(points.map(([x, y]) => new T.Vector2(x, y))),
            { depth: 2, bevelThickness: 0.28, bevelSize: 0.2, bevelSegments: 3 },
          ));
          k.put(gold, shape, "#ffcb41", 0, 0, z, 0.014, 0.014, 0.014);
        };
        letter("L", 0.014, [[-6,5],[-1,5],[-1.3,4],[-2.5,4],[-4.5,-4],[1,-4],[3,-2],[4,-2],[2.5,-6],[-8,-6],[-7.7,-5],[-6.7,-5],[-4.5,4],[-6,4]]);
        letter("V", 0.041, [[-3,6],[2,6],[2,5],[0.6,5],[2.5,-0.6],[6,5],[4.6,5],[4.6,6],[9,6],[9,5],[8,5],[2,-4],[1,-4],[-2,5],[-3,5]]);
        k.polish(gold, 0.16, 0.78);
        const gems = group(buckle, 0, 0, 0);
        const cut = k.shape("mii-strass", () => new T.OctahedronGeometry(1));
        for (const x of [-6, -4, -2, 0, 2]) k.put(gems, cut, "#fffdeb", x * 0.014, -0.07, 0.046, 0.01, 0.01, 0.009);
        for (const x of [-1, 6.7]) k.put(gems, cut, "#ffffff", x * 0.014, 0.077, 0.073, 0.014, 0.014, 0.012);
        k.polish(gems, 0.08);
      },
    },
    classicBelt: {
      shine: 0.4,
      draw(k, g, c, _, { waist: [, top, bottom] }) {
        const h = beltHalf, middle = (top + bottom) / 2;
        k.put(g, k.shape(["mii-belt", top, bottom].join(":"), () => new T.LatheGeometry(
          [[bottom - 0.02, -h], [bottom + 0.004, -h], [bottom + 0.012, 0.01 - h], [top + 0.012, h - 0.01], [top + 0.004, h], [top - 0.02, h]]
            .map(([r, y]) => new T.Vector2(r, y)), 48,
        )), c, 0, 0, 0, 1, 1, 0.91);
        // Punkt auf dem Leder, `a` 0 ist vorn in der Mitte. Folgt der Schräge des Rumpfs.
        const on = (a: number) => {
          const spot = group(g, Math.sin(a) * (middle + 0.012), 0, Math.cos(a) * (middle + 0.012) * 0.91);
          spot.rotation.set(Math.atan((top - bottom) / (2 * h)), a, 0, "YXZ");
          return spot;
        };
        const buckle = on(0);
        for (const s of sides) {
          k.box(buckle, brass, 0, s * 0.049, 0.012, 0.152, 0.024, 0.03, true);
          k.box(buckle, brass, s * 0.064, 0, 0.012, 0.024, 0.12, 0.03, true);
        }
        k.box(buckle, brass, -0.012, 0, 0.018, 0.1, 0.016, 0.022, true);
        k.box(on(0.36), blend(c, ink, 0.22), 0, 0, 0.002, 0.034, 0.094, 0.02, true);
        for (const a of [0.52, 0.66]) k.ball(on(a), blend(c, ink, 0.7), 0, 0, 0, 0.011, 0.011, 0.005);
      },
    },
  },
};

// Ein späteres Modell ersetzt nur die Geometrie im bestehenden Mesh. So
// bleiben lokale Materialwechsel, Verdeckung und die Hierarchie erhalten.
function upgrade(k: Kit, mesh: T.Mesh, load: NonNullable<MeshPart["glb"]>, c: string, trim: string) {
  const fallback = mesh.geometry;
  let disposed = false;
  const cancel = () => { disposed = true; };
  fallback.addEventListener("dispose", cancel);
  void Promise.resolve().then(() => load(c, trim)).then((geo) => {
    if (disposed || !geo.hasAttribute("normal") || !geo.hasAttribute("color")) return geo.dispose();
    // Modell und vorhandene Klone (Ping, Besitzstreifen) teilen dieselbe Geometrie.
    fallback.removeEventListener("dispose", cancel);
    fallback.dispose();
    fallback.copy(geo);
    k.own(fallback);
    geo.dispose();
  }).catch(() => fallback.removeEventListener("dispose", cancel));
}

// Sanfter Glanz je Slot. Alles andere bleibt matt wie Haut und Stoff.
const gloss: Partial<Record<MiiSlot, number>> = { eyewear: 0.3, hand: 0.38 };
// Teile mit eigenem Mesh: Sie werden erst nach dem Zusammenfassen des Trägers eingehängt.
type Later = () => void;
type Seat = { anchors: Record<keyof typeof meshAnchors, T.Group>; body: T.Group; arms: T.Group[]; beside: T.Group };

// Wohin ein Stück gehört. Belegt das Spiel den üblichen Platz, wandert es an Gürtel, freie Hand oder Stuhl.
function spotFor(slot: MiiSlot, plan: Plan, f: Form, { anchors, body, arms, beside }: Seat) {
  const { places, width, chair } = plan;
  const own = accessoryItem(slot, (plan.accessories[slot] as { id: string }).id);
  const key = own?.anchor ?? miiSlots[slot].anchor;
  const spot = (parent: T.Group, x: number, y: number, z: number, scale: number, loose = true) => {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    return { g, parent, loose };
  };
  const [hx, hy, hz] = meshAnchors.hip;
  if (slot === "hat" && places.hat === "belt") {
    // An der linken Hüfte, die Öffnung zum Körper. Kopfhörer reichen tiefer und sitzen deshalb weiter außen.
    const deep = plan.accessories.hat !== "none" && accessoryTagged("hat", plan.accessories.hat.id, "coversEars") ? f.y * 0.28 : 0;
    const at = spot(body, hx * width + deep, hy - 0.04, hz - 0.12, 0.38);
    at.g.rotation.z = -1.3;
    return at;
  }
  if (slot === "back" && places.back !== "back") {
    if (places.back === "high") return spot(body, 0, 1.57, -0.44 * width, 0.6);
    if (places.back === "hip") {
      const at = spot(body, -(hx + 0.03) * width, hy - 0.05, hz - 0.05, 0.42);
      at.g.rotation.y = Math.PI / 2;
      return at;
    }
    const [x, y, z] = chair!;
    const at = spot(beside, x, y, z, 0.62);
    at.g.rotation.y = -Math.sign(x) * Math.PI / 2;
    return at;
  }
  if (slot === "hand") {
    if (places.hand === "hip") return spot(body, -hx * width, hy + 0.06, hz + 0.05, 1);
    const [x, y, z] = meshAnchors[places.hand === "left" ? "leftHand" : "rightHand"];
    return spot(arms[places.hand === "left" ? 1 : 0], x, y, z, 1, false);
  }
  if (slot === "belt") {
    const at = spot(body, 0, meshAnchors.torso[1] + plan.waist[0], 0, 1, false);
    at.g.scale.set(width, 1, width);
    return at;
  }
  return { g: anchors[key].clone(false), parent: anchors[key].parent as T.Group, loose: false };
}

function attach<S extends MiiSlot>(k: Kit, slot: S, seat: Seat, plan: Plan, f: Form, later: Later[]) {
  const selection = plan.accessories[slot];
  if (selection === "none") return;
  const item = accessoryItem(slot, selection.id);
  if (!item) return;
  const part: MeshPart = accessories[slot][selection.id];
  const key = item.anchor ?? miiSlots[slot].anchor;
  const { g: spot, parent, loose } = spotFor(slot, plan, f, seat);
  let [x, y, z] = item.meshOffset ?? [0, 0, 0];
  let size = 1;
  // Gesichtsteile folgen dem Feintuning und bleiben dabei auf der Kopfoberfläche.
  if (slot === "eyewear" || slot === "faceExtra") {
    const tuned = plan.layout[slot === "eyewear" ? "eyewear" : "faceExtra"];
    y += tuned.y * faceUnit;
    if (slot === "faceExtra" && plan.places.faceExtra === "low") y -= 0.085;
    if (key !== "ears") size = tuned.scale;
  }
  const g = group(spot, x, y, z);
  g.scale.setScalar(size);
  if (slot === "faceExtra" && key === "eyes") {
    const h = y + meshAnchors.eyes[1];
    g.position.z += surface(f, x, h) - f.z;
    g.rotation.set(0.241, 0.56 * Math.sign(x), 0);
  } else if (key === "mouth") {
    g.position.z += surface(f, 0, y + meshAnchors.mouth[1]) - surface(f, 0, meshAnchors.mouth[1]);
  }
  const main = fabric(selection.color ?? item.color ?? "navy");
  const trim = fabric(selection.secondaryColor ?? item.secondaryColor ?? "cream");
  part.draw(k, g, main, trim, loose ? { ...plan, loose, compact: true } : plan, f);
  if (part.layered) {
    later.push(() => { parent.add(spot); });
    return;
  }
  const load = part.glb;
  const shine = slot === "hand" && selection.id === "blackDildo" ? 0.18 : part.shine ?? gloss[slot];
  // Nur hohe Hüte werden gekürzt, alles andere bleibt im Kopf-Batch.
  const movable = slot === "hat" && !loose && plan.movableHat && accessoryTagged("hat", selection.id, "tall");
  if (!load && !movable && shine === undefined && parent !== seat.beside) {
    parent.add(spot);
    return;
  }
  later.push(() => {
    if (shine === undefined) k.batch(spot);
    else k.polish(spot, shine);
    parent.add(spot);
    const piece = spot.children[0];
    if (load && piece instanceof T.Mesh) upgrade(k, piece, load, main, trim);
  });
  return movable ? spot : undefined;
}

// Abgerundeter Sneaker: helle Sohle, runde Zehenkappe, weicher Schaft. `y` ist die Unterkante der Sohle.
export function sneaker(k: Kit, parent: T.Group, color: string, x: number, y: number, z: number, scale = 1) {
  const g = group(parent, x, y, z);
  g.scale.setScalar(scale);
  const pale = new T.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l > 0.72;
  const sole = pale ? blend(color, ink, 0.22) : blend(color, white, 0.86);
  const slab = k.shape("mii-sole", () => shell(3.4));
  const round = k.shape("mii-shoe", () => new T.SphereGeometry(1, 20, 14));
  k.put(g, slab, sole, 0, 0.034, 0.02, 0.16, 0.036, 0.25);
  k.put(g, round, color, 0, 0.09, 0.02, 0.142, 0.088, 0.225); // Oberteil
  k.put(g, round, color, 0, 0.125, -0.07, 0.13, 0.11, 0.132); // Ferse
  k.put(g, round, blend(color, pale ? ink : white, pale ? 0.1 : 0.42), 0, 0.078, 0.13, 0.133, 0.07, 0.125); // Zehenkappe
  k.put(g, torus(k, "cuff", 0.26), blend(color, ink, 0.16), 0, 0.205, -0.055, 0.112, 0.112, 0.1).rotation.x = Math.PI / 2;
  for (const i of [0, 1]) k.box(g, sole, 0, 0.174 - i * 0.022, 0.055 + i * 0.05, 0.13, 0.02, 0.026, true).rotation.x = 0.45;
}

export function legColors(mii: MiiConfig) {
  return { pants: fabric(mii.outfit.pantsColor), shoes: fabric(mii.outfit.shoeColor) };
}

export function buildMii(k: Kit, body: T.Group, head: T.Group, mii: MiiConfig, options: Appearance, sitting: boolean) {
  const { outfit } = mii;
  const style = outfits[outfit.outfitStyle];
  const look = { ...appearance(mii, options), hairStyle: mii.hairStyle };
  const plan: Plan = { ...look, waist: waistOf(look, style.waist) };
  const f = heads[mii.headShape];
  const skin = miiPalettes.skin.find((c) => c.id === mii.skin)!.hex;
  const hairColor = miiPalettes.hair.find((c) => c.id === mii.hairColor)!.hex;
  const primary = fabric(outfit.outfitPrimary), trim = fabric(outfit.outfitSecondary);
  const { pants, shoes } = legColors(mii);
  const bare = !style.sleeve;
  const { width, places } = plan;
  const anchors = {
    headTop: group(head, ...meshAnchors.headTop),
    eyes: group(head, ...meshAnchors.eyes),
    mouth: group(head, ...meshAnchors.mouth),
    // Das Paar wird von der Kopfmitte aus gezeichnet.
    ears: group(head, 0, meshAnchors.ears[1], meshAnchors.ears[2]),
    neck: group(body, ...meshAnchors.neck),
    torso: group(body, ...meshAnchors.torso),
    back: group(body, ...meshAnchors.back),
    // Hände, Hüfte und Taille löst spotFor() auf, sie hängen an Armen und Rumpf.
    rightHand: new T.Group(),
    leftHand: new T.Group(),
    hip: new T.Group(),
    waist: new T.Group(),
  } satisfies Record<keyof typeof meshAnchors, T.Group>;
  anchors.eyes.position.z = f.z;
  anchors.mouth.position.z = surface(f, 0, anchors.mouth.position.y);
  anchors.headTop.position.y = f.y;
  anchors.headTop.scale.x = f.x / 0.68;
  anchors.back.position.z *= width;
  for (const a of [anchors.torso, anchors.back, anchors.neck]) a.scale.set(width, 1, width);

  const form = f.power + ":" + (f.taper ?? 0);
  const skull = k.shape("mii-head-" + form, () => shell(f.power, f));
  k.put(head, skull, skin, 0, 0, 0, f.x, f.y, f.z);
  // Dünne Silhouette aus der Rückseite der Schale, im selben Batch wie der Kopf.
  if (plan.role !== "ghost") {
    const outline = k.shape("mii-edge-" + form, () => {
      const geo = skull.clone();
      const index = geo.getIndex()!;
      for (let i = 0; i < index.count; i += 3) {
        const first = index.getX(i);
        index.setX(i, index.getX(i + 2));
        index.setX(i + 2, first);
      }
      return geo;
    });
    k.put(head, outline, ink, 0, 0, 0, f.x + 0.013, f.y + 0.013, f.z + 0.013);
  }
  for (const s of sides) {
    const x = earX(f) * s;
    k.ball(head, skin, x, 0, 0, 0.112, 0.141, 0.09);
    k.ball(head, blend(skin, "#c4503f", 0.32), x, -0.006, 0.069, 0.059, 0.08, 0.026);
  }
  const locks = new T.Group(), metal = new T.Group();
  if (mii.hairStyle !== "bald") {
    const cut = hair[mii.hairStyle];
    locks.scale.set(f.x / 0.68, f.y / 0.57, f.z / 0.566);
    const flat = !!plan.flattenHair;
    metal.scale.copy(locks.scale);
    if (plan.hairWrapped || cut.parted) {
      // Der Durag verdeckt die Kappe vollständig, zwischen Cornrows liegt die Kopfhaut frei.
    } else if (cut.curly) {
      // Kantige Köpfe füllen die runde Lockenkappe stärker aus.
      const wide = f.power > 2 ? 1.07 : 1;
      k.put(locks, k.shape("mii-curls-" + flat, () => curlCap(flat)), hairColor, 0, 0, 0, 0.69 * wide, 0.588 * wide, 0.58 * wide);
    } else {
      // Strähnen brauchen dichtere Punkte, sonst zackt ihr Rand.
      const cap = k.shape(["mii-hair", f.power, !!mii.streaks].join("-"), () => hairCap(f.power, undefined, mii.streaks));
      if (cut.shaved) k.put(locks, cap, blend(skin, hairColor, 0.55), 0, 0, 0, 0.69, 0.579, 0.576);
      else k.put(locks, cap, hairColor, 0, 0, 0, 0.701, flat ? 0.581 : 0.634, 0.59);
    }
    cut.draw(k, locks, hairColor, plan);
    cut.metal?.(k, metal, plan);
  }
  const gaze = face(k, head, mii, f, skin, hairColor, plan);
  const { torso } = anchors;
  k.put(torso, torsoShape(k, plan), bare ? skin : primary, 0, 0, 0, 1, 1, depth);
  // Das Becken verbindet Hemd und Hosenbeine. Der Geist endet an der Hüfte.
  if (plan.role !== "ghost") k.put(body, k.shape("mii-seat", () => shell(2.6)), pants, 0, 0.93, 0, 0.325 * width, 0.16, 0.25 * width);
  // Der Hals verjüngt sich zum Kinn und läuft unten in die Schultern aus.
  k.put(torso, k.shape("mii-neck", () => new T.LatheGeometry(
    [[0.215, 0], [0.19, 0.024], [0.168, 0.052], [0.156, 0.1], [0.152, 0.24]].map(([r, y]) => new T.Vector2(r, y)), 24,
  )), skin, 0, shoulder - 0.022, 0, 1, 1, 0.95);
  style.draw(k, torso, { primary, trim, pants, skin }, plan);
  const [mx, my, mz, size] = style.motif;
  const motif = group(torso, mx, plan.accessories.neck === "none" ? my : my - 0.06, mz);
  motif.scale.setScalar(size);
  motif.rotation.set(-my * 1.5, mx * 2.2, 0); // folgt der Wölbung
  if (plan.accessories.belt !== "none" && places.belt === "high") {
    // Der hohe Gürtel liegt auf der Brustmitte. Das Motiv rückt kleiner darüber, beim tiefen Ausschnitt darunter.
    motif.position.set(mx, bare ? -0.19 : 0.052, bare ? mz : 0.388);
    motif.scale.setScalar(size * 0.52);
    if (!bare) motif.rotation.x = -0.4;
  }
  patterns[outfit.chestPattern ?? defaultMii.outfit.chestPattern](k, motif, style.print ? primary : trim);

  const holding = plan.accessories.hand === "none" || places.hand === "hip" ? undefined : places.hand;
  const arms = sides.map((s, i) => {
    if (sitting) {
      k.ball(body, pants, s * 0.21, 1.05, 0.37, 0.183, 0.16, 0.373);
      k.ball(body, pants, s * 0.21, 0.9, 0.615, 0.153, 0.239, 0.146);
      sneaker(k, body, shoes, s * 0.21, 0.616, 0.69, 1.08);
    }
    const arm = new T.Group();
    arm.position.set(s * 0.387, 1.53, 0.023);
    const hem = style.sleeve, open = hem > 0.25 ? 0.122 : 0.148;
    // Schulterkugel und Ärmel gehen fließend ineinander über, der Saum sitzt auf dem Unterarm.
    const cap = k.shape("mii-shoulder", () => new T.SphereGeometry(1, 20, 14));
    k.put(arm, cap, bare ? skin : primary, -s * 0.03, -0.128, 0, 0.158, 0.122, 0.15);
    if (bare) k.tube(arm, skin, 0, -0.17, 0, 0.104, 0.14, 0.132, 20);
    else {
      k.tube(arm, primary, 0, -(0.12 + hem) / 2, 0, open, hem - 0.12, 0.138, 20);
      k.put(arm, torus(k, "hem", 0.16), trim, 0, -hem, 0, open - 0.008, open - 0.008, 0.13).rotation.x = Math.PI / 2;
    }
    // Unterarm und runde Hand mit Daumen nach innen.
    k.tube(arm, skin, 0, -0.24, 0, 0.098, 0.2, 0.106, 18);
    k.put(arm, cap, skin, 0, -0.36, 0.004, 0.122, 0.118, 0.126);
    k.put(arm, cap, skin, -s * 0.088, -0.335, 0.07, 0.044, 0.062, 0.046).rotation.z = -s * 0.5;
    // Geschlossene Finger vor dem Griff.
    if (holding === (i ? "left" : "right"))
      for (const j of [-1, 0, 1]) k.put(arm, cap, skin, -s * 0.004, -0.36 + j * 0.046, 0.138 - Math.abs(j) * 0.008, 0.088, 0.028, 0.036);
    return k.batch(arm);
  });

  const beside = new T.Group(); // hängt am Stuhl, nicht am bewegten Körper
  const later: Later[] = [];
  const { knit } = style;
  if (knit) later.push(() => {
    const cloth = anchors.torso.clone(false);
    k.put(cloth, knit(k, plan), primary, 0, 0, 0, 1, 1, 1);
    body.add(k.print(cloth, "rib", ribs));
  });
  let tall: T.Group | undefined;
  for (const slot of miiSlotIds) tall = attach(k, slot, { anchors, body, arms, beside }, plan, f, later) ?? tall;
  k.batch(head);
  k.batch(body);
  for (const [part, roughness] of [[locks, 0.62], [metal, 0.25]] as const) {
    if (!part.children.length) continue;
    head.add(k.polish(part, roughness));
    if (part === locks && mii.streaks) streak(part, hairColor, streakTone(mii));
    if (plan.hairWrapped) tuck(part);
  }
  if (gaze.children.length) head.add(k.polish(gaze, 0.3));
  for (const add of later) add();
  body.add(head, ...arms);
  return {
    arms, gaze, beside,
    eyeLift: plan.layout.eyes.y * faceUnit,
    // Was das Spiel für seine Posen wissen muss.
    wears: { back: plan.accessories.back !== "none" && places.back === "back", leftHand: holding === "left" },
    shortenHat: tall ? (short: boolean) => {
      // Unterkante festhalten, nur den Platz über der Stirn verkleinern.
      const scale = short ? 0.72 : 1;
      tall.scale.y = scale;
      tall.position.y = f.y - 0.23 * (1 - scale);
    } : undefined,
  };
}
