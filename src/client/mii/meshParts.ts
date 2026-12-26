import * as T from "three";
import { defaultMii, type MiiConfig } from "../../shared/mii.ts";
import {
  accessoryItem, accessoryTagged, meshAnchors, miiPalettes, miiSlots, miiSlotIds,
  type AccessoryId, type ColorId, type FeatureId, type MiiSlot,
} from "../../shared/miiCatalog.ts";
import type { Kit } from "../hunt/models.ts";
import { appearance, type Appearance } from "./appearance.ts";

// Alle Formen laufen über das Kit (k.shape, k.put, k.batch), so gibt k.dispose() sie frei.
const ink = "#322439", white = "#fffaf3";
const sides = [-1, 1];
const fabric = (id: ColorId<"fabric">) => miiPalettes.fabric.find((c) => c.id === id)!.hex;
const blend = (a: string, b: string, amount: number) =>
  "#" + new T.Color(a).lerp(new T.Color(b), amount).getHexString();
type Plan = ReturnType<typeof appearance>;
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

function shell(power: number, hair = false, form?: Form) {
  const geo = new T.SphereGeometry(1, 32, 24);
  const pos = geo.attributes.position;
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (!hair) {
      const height = bend(y);
      pos.setXYZ(i, bend(x) * (form ? widthAt(form, height * form.y) : 1), height, bend(z));
    } else {
      // Vom Scheitel bis zum Haaransatz, an den Seiten bis zu den Ohren, hinten bis in den Nacken.
      const a = Math.atan2(x, z);
      const end = 1.65 - 0.64 * Math.cos(a);
      const t = Math.acos(y) * end / Math.PI;
      pos.setXYZ(i, bend(Math.sin(a) * Math.sin(t)), bend(Math.cos(t)), bend(Math.cos(a) * Math.sin(t)));
    }
  }
  geo.computeVertexNormals();
  return geo;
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

function star(k: Kit, g: T.Group, color: string, radius: number) {
  plate(k, g, "star", color, starPoints, radius, radius * 0.08);
}

function torus(k: Kit, key: string, tube: number, arc = Math.PI * 2) {
  return k.shape("mii-torus-" + key, () => new T.TorusGeometry(1, tube, 8, 32, arc));
}

type Hair = {
  shaved?: boolean; // anliegende Stoppeln statt voller Kappe
  draw: (k: Kit, g: T.Group, color: string, plan: Plan) => void;
};
function sideTufts(k: Kit, g: T.Group, c: string) {
  for (const s of sides) k.ball(g, c, s * 0.59, 0.115, 0.18, 0.085, 0.18, 0.13);
}
const hair: Record<FeatureId<"hairStyle">, Hair> = {
  bald: { draw() {} },
  short: {
    draw(k, g, c, { flattenHair }) {
      for (const s of sides) {
        k.ball(g, c, s * 0.59, 0.13, 0.18, 0.09, 0.19, 0.13);
        if (!flattenHair) k.ball(g, c, s * 0.23, 0.395, 0.32, 0.32, 0.155, 0.185).rotation.z = -s * 0.24;
      }
    },
  },
  part: {
    draw(k, g, c, { flattenHair }) {
      sideTufts(k, g, c);
      if (!flattenHair) {
        k.ball(g, c, 0.16, 0.405, 0.335, 0.43, 0.16, 0.19).rotation.z = -0.26;
        k.ball(g, c, -0.4, 0.32, 0.315, 0.225, 0.135, 0.16).rotation.z = 0.68;
      }
    },
  },
  curls: {
    draw(k, g, c, { flattenHair }) {
      for (const s of sides) {
        for (let i = 0; i < 3; i++)
          k.ball(g, c, s * (0.62 - i * 0.047), 0.09 + i * 0.107, 0.15 + i * 0.072, flattenHair ? 0.092 : 0.143);
      }
      if (!flattenHair) {
        for (let i = 0; i < 12; i++) {
          const a = Math.PI * i / 6;
          k.ball(g, c, 0.49 * Math.cos(a), 0.423 + (i % 2) * 0.036, 0.37 * Math.sin(a), 0.177);
        }
        k.ball(g, c, 0, 0.5, 0, 0.4, 0.19, 0.35);
      }
    },
  },
  bob: {
    draw(k, g, c, plan) {
      for (const s of sides) {
        k.ball(g, c, s * 0.59, -0.065, 0.025, 0.131, 0.39, 0.264).rotation.z = s * 0.08;
        k.ball(g, c, s * 0.46, -0.105, -0.24, 0.2, 0.375, 0.195);
      }
      if (!plan.compact && !plan.backTaken) k.ball(g, c, 0, -0.12, -0.33, 0.55, 0.38, 0.22);
      if (!plan.flattenHair) k.ball(g, c, 0, 0.39, 0.36, 0.5, 0.128, 0.16);
    },
  },
  long: {
    draw(k, g, c, plan) {
      const length = plan.compact ? 0.42 : 0.58;
      for (const s of sides) {
        // Sitzt etwas auf dem Rücken, fallen die Strähnen seitlich daran vorbei.
        const x = plan.backTaken ? 0.69 : 0.61;
        k.ball(g, c, s * x, -0.21, -0.02, 0.15, length, 0.24).rotation.z = s * 0.09;
        k.ball(g, c, s * 0.5, -0.11, -0.25, 0.2, 0.4, 0.2);
      }
      if (!plan.compact && !plan.backTaken) k.ball(g, c, 0, -0.26, -0.32, 0.64, 0.58, 0.23);
      if (!plan.flattenHair) k.ball(g, c, -0.13, 0.4, 0.34, 0.47, 0.14, 0.18).rotation.z = 0.14;
    },
  },
  ponytail: {
    draw(k, g, c, plan) {
      sideTufts(k, g, c);
      if (!plan.flattenHair) k.ball(g, c, 0.09, 0.41, 0.33, 0.46, 0.14, 0.19).rotation.z = -0.14;
      // Seitlich gebunden, damit der Schwanz auch von vorn zu sehen ist.
      k.ball(g, "#f47779", 0.66, 0.29, -0.24, 0.095);
      k.ball(g, c, 0.79, 0.13, -0.22, 0.17, 0.2, 0.15).rotation.z = 0.5;
      k.ball(g, c, 0.88, -0.13, -0.17, 0.15, 0.23, 0.13);
      k.ball(g, c, 0.84, -0.39, -0.12, 0.095, 0.15, 0.09).rotation.z = -0.3;
    },
  },
  braids: {
    draw(k, g, c, plan) {
      if (!plan.flattenHair) for (const s of sides) k.ball(g, c, s * 0.26, 0.4, 0.325, 0.33, 0.13, 0.18).rotation.z = -s * 0.3;
      for (const s of sides) {
        for (let i = 0; i < 6; i++) {
          const size = 0.115 - i * 0.008;
          k.ball(g, c, s * (0.64 + i * 0.011 + (i % 2) * 0.022), 0.01 - i * 0.12, 0.1 + i * 0.012, size, size * 0.82, size);
        }
        k.ball(g, "#f47779", s * 0.7, -0.69, 0.17, 0.062, 0.046, 0.062);
        k.ball(g, c, s * 0.71, -0.77, 0.175, 0.052, 0.075, 0.052);
      }
    },
  },
  undercut: {
    shaved: true,
    draw(k, g, c, { flattenHair }) {
      if (flattenHair) return void k.ball(g, c, 0, 0.51, 0.02, 0.4, 0.075, 0.35);
      k.ball(g, c, 0.03, 0.48, 0.04, 0.48, 0.21, 0.43).rotation.z = -0.12;
      k.ball(g, c, 0.2, 0.55, 0.19, 0.31, 0.15, 0.25).rotation.z = -0.32;
    },
  },
  mohawk: {
    shaved: true,
    draw(k, g, c, { flattenHair }) {
      // Kamm entlang der Mittellinie, von der Stirn in den Nacken.
      for (let i = 0; i < 7; i++) {
        const a = -0.72 + i * 0.34;
        const y = 0.57 * Math.cos(a), z = -0.56 * Math.sin(a);
        if (flattenHair) {
          if (a > 0.9) k.ball(g, c, 0, y, z, 0.07, 0.09, 0.09);
          continue;
        }
        const spike = k.tube(g, c, 0, y + 0.1 * Math.cos(a), z - 0.1 * Math.sin(a), 0.11, 0.27, 0.008, 8);
        spike.rotation.x = -a;
        spike.scale.x *= 0.75;
      }
    },
  },
};

type Eye = (k: Kit, g: T.Group, iris: string) => void;
function openEye(k: Kit, g: T.Group, iris: string, w: number, h: number) {
  k.ball(g, ink, 0, 0, 0, w + 0.014, h + 0.014, 0.045);
  k.ball(g, white, 0, 0, 0.012, w, h, 0.048);
  k.ball(g, iris, 0, 0, 0.051, 0.077, Math.min(h, 0.097), 0.025);
  k.ball(g, "#21192d", 0, -0.008, 0.071, 0.052, 0.066, 0.015);
  k.ball(g, "#ffffff", -0.028, 0.036, 0.085, 0.026);
}
const eyes: Record<FeatureId<"eyeStyle">, Eye> = {
  dot(k, g) {
    k.ball(g, "#21192d", 0, 0, 0.02, 0.06, 0.08, 0.035);
    k.ball(g, "#ffffff", -0.019, 0.029, 0.057, 0.019);
  },
  round: (k, g, c) => openEye(k, g, c, 0.126, 0.141),
  almond: (k, g, c) => openEye(k, g, c, 0.142, 0.086),
  happy: (k, g) => line(k, g, ink, 0.026, [-0.11, -0.015, 0], [-0.057, 0.04, 0], [0, 0.056, 0],
    [0.057, 0.04, 0], [0.11, -0.015, 0]),
};
type Detail = (k: Kit, g: T.Group, color: string) => void;
const brows: Record<FeatureId<"brows">, Detail> = {
  soft: (k, g) => line(k, g, ink, 0.018, [-0.1, 0, 0], [0, 0.031, 0], [0.1, 0, 0]),
  straight: (k, g) => line(k, g, ink, 0.02, [-0.102, 0, 0], [0.102, 0, 0]),
  bold: (k, g) => line(k, g, ink, 0.032, [-0.106, 0, 0], [0, 0.041, 0], [0.106, 0, 0]),
};
const noses: Record<FeatureId<"nose">, Detail> = {
  dot: (k, g) => k.ball(g, ink, 0, 0, 0, 0.034, 0.021, 0.022),
  round(k, g, skin) {
    k.ball(g, ink, 0, -0.014, 0, 0.065, 0.047, 0.042);
    k.ball(g, skin, 0, 0.009, 0, 0.069, 0.057, 0.066);
  },
  angular: (k, g) => line(k, g, ink, 0.017, [0.008, 0.062, 0.012], [0.062, -0.036, 0.022], [-0.032, -0.042, 0.014]),
};
const mouths: Record<FeatureId<"mouth">, Detail> = {
  smile: (k, g) => line(k, g, ink, 0.019, [-0.145, 0.028, -0.017], [-0.075, -0.017, 0], [0, -0.032, 0],
    [0.075, -0.017, 0], [0.145, 0.028, -0.017]),
  neutral: (k, g) => k.ball(g, ink, 0, 0, 0, 0.104, 0.019, 0.018),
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
type Beard = (k: Kit, at: Patch, color: string, skin: string) => void;
function mustache(k: Kit, at: Patch, c: string, scale = 1) {
  const g = at(0, -0.157, 0.028);
  for (const s of sides) k.ball(g, c, s * 0.086 * scale, 0, 0, 0.115 * scale, 0.042 * scale, 0.037).rotation.z = -s * 0.23;
}
const beards: Record<FeatureId<"facialHair">, Beard> = {
  none() {},
  stubble(k, at, c, skin) {
    const shade = blend(skin, c, 0.75);
    for (const [y, reach, count] of [[-0.3, 0.33, 6], [-0.37, 0.36, 9], [-0.44, 0.24, 6]]) {
      for (let i = 0; i < count; i++) {
        const x = -reach + 2 * reach * i / (count - 1);
        // Unter dem Mund bleibt die Mitte der oberen Reihe frei.
        if (y === -0.3 && Math.abs(x) < 0.18) continue;
        k.ball(at(x, y, 0.004), shade, 0, 0, 0, 0.017, 0.017, 0.009);
      }
    }
  },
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
  const gaze = new T.Group();
  const [, y] = meshAnchors.eyes;
  gaze.position.y = y;
  const iris = miiPalettes.eyes.find((c) => c.id === mii.eyes.color)!.hex;
  // Tangential auf der Oberfläche ausrichten, auch bei schmalen und kantigen Köpfen.
  function patch(parent: T.Group, x: number, y: number, lift: number) {
    const z = surface(f, x, y);
    const g = group(parent, x, y - parent.position.y, z + lift);
    const slope = (v: number, r: number) => Math.sign(v) * (Math.abs(v) / r) ** (f.power - 1) / r;
    g.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1),
      new T.Vector3(slope(x, f.x * widthAt(f, y)), slope(y, f.y), slope(z, f.z)).normalize());
    return g;
  }
  for (const s of sides) {
    const x = s * 0.26;
    if (plan.role !== "ghost") eyes[mii.eyes.style](k, patch(gaze, x, y, 0.02), iris);
    if (plan.role !== "mask") brows[mii.brows](k, patch(head, x, y + 0.192, 0.016), ink);
    const cheek = patch(head, s * 0.37, -0.145, 0.009);
    if (mii.blush) k.ball(cheek, "#ef8589", 0, 0, 0, 0.114, 0.056, 0.016);
    if (mii.freckles) for (const i of [-1, 0, 1]) k.ball(cheek, "#723f39", i * 0.054, i ? 0.014 : -0.02, 0.018, 0.013);
  }
  noses[mii.nose](k, patch(head, 0, -0.073, 0.01), skin);
  mouths[mii.mouth](k, patch(head, 0, -0.246, 0.022), ink);
  beards[mii.facialHair](k, (x, y, lift) => patch(head, x, y, lift), hairColor, skin);
  return gaze;
}

type Cloth = { primary: string; trim: string; pants: string };
type Outfit = {
  sleeve: number;
  // Brustmotiv im Rumpf-Anker: x, y, z und Größe.
  motif: readonly [number, number, number, number];
  print?: "primary"; // Motivfarbe, sonst der Akzent
  draw: (k: Kit, torso: T.Group, cloth: Cloth, plan: Plan) => void;
};
// Vorderseite der Rumpfform.
const front = (x: number, y: number) => 0.39 * Math.sqrt(Math.max(0, 1 - (x / 0.437) ** 2 - (y / 0.509) ** 2));
// Ringförmiger Saum, Kragen oder Gürtel. Der Rumpf ist vorn etwas flacher als breit.
function ring(k: Kit, g: T.Group, color: string, y: number, bottom: number, height: number, top = bottom) {
  const band = k.tube(g, color, 0, y, 0, bottom, height, top, 24);
  band.scale.z *= 0.91;
  return band;
}
const chestMotif = [0, -0.014, 0.398, 1] as const;
const outfits: Record<FeatureId<"outfitStyle">, Outfit> = {
  tee: {
    sleeve: 0.208,
    motif: chestMotif,
    draw(k, g, { trim }, plan) {
      if (!plan.collarCovered) k.tube(g, trim, 0, 0.268, 0, 0.34, 0.062, 0.313, 24);
    },
  },
  hoodie: {
    sleeve: 0.258,
    motif: chestMotif,
    draw(k, g, { trim }, plan) {
      if (!plan.compact && !plan.backTaken) k.ball(g, trim, 0, 0.15, -0.293, 0.37, 0.225, 0.175);
      if (!plan.collarCovered) {
        for (const s of sides) {
          k.ball(g, trim, s * 0.127, 0.179, 0.344, 0.018, 0.079, 0.024);
          k.ball(g, trim, s * 0.127, 0.108, 0.37, 0.023);
        }
      }
      if (!plan.compact) line(k, g, trim, 0.014, [-0.181, -0.297, 0.28], [-0.135, -0.219, 0.334],
        [0, -0.219, 0.365], [0.135, -0.219, 0.334], [0.181, -0.297, 0.28]);
    },
  },
  shirt: {
    sleeve: 0.258,
    motif: [0.215, -0.02, 0.352, 0.55],
    draw(k, g, { trim }, plan) {
      line(k, g, trim, 0.036, [0, 0.23, front(0, 0.23) + 0.012], [0, 0.02, 0.4], [0, -0.24, front(0, -0.24) + 0.012]);
      k.ball(g, trim, 0, 0.23, front(0, 0.23) + 0.022, 0.066, 0.047, 0.037);
      if (!plan.collarCovered) {
        for (const s of sides) {
          k.ball(g, white, s * 0.115, 0.255, front(0.115, 0.255) + 0.012, 0.115, 0.052, 0.035).rotation.z = -s * 0.62;
        }
      }
    },
  },
  jacket: {
    sleeve: 0.262,
    motif: [0, -0.03, 0.41, 0.62],
    print: "primary",
    draw(k, g, { primary, trim }, plan) {
      k.ball(g, trim, 0, 0.02, 0.043, 0.17, plan.compact ? 0.41 : 0.44, 0.36);
      if (plan.collarCovered) return;
      const lapel = blend(primary, ink, 0.3);
      for (const s of sides) {
        line(k, g, lapel, 0.032, [s * 0.08, 0.33, 0.29], [s * 0.21, 0.2, front(0.21, 0.2) + 0.02],
          [s * 0.11, 0.07, front(0.11, 0.07) + 0.022]);
      }
    },
  },
  dress: {
    sleeve: 0.17,
    motif: [0, 0.03, 0.398, 0.8],
    draw(k, g, { primary, trim }, plan) {
      // Sitzend und in engen Posen kurzer Saum.
      const length = plan.compact ? 0.17 : 0.38;
      const bottom = plan.compact ? 0.47 : 0.53;
      const middle = -0.25 - length / 2;
      ring(k, g, primary, middle, bottom, length, 0.4);
      ring(k, g, trim, -0.25 - length, bottom + 0.008, 0.052);
      ring(k, g, trim, -0.21, 0.422, 0.075, 0.428);
      if (!plan.collarCovered) k.tube(g, trim, 0, 0.268, 0, 0.34, 0.05, 0.313, 24);
    },
  },
  jersey: {
    sleeve: 0.17,
    motif: [0, -0.04, 0.4, 1.12],
    draw(k, g, { trim }, plan) {
      for (const s of sides) {
        line(k, g, trim, 0.032, [s * 0.29, 0.24, front(0.29, 0.24) + 0.006], [s * 0.31, 0, front(0.31, 0) + 0.014],
          [s * 0.29, -0.27, front(0.29, -0.27) + 0.014]);
      }
      if (!plan.collarCovered) line(k, g, trim, 0.03, [-0.17, 0.3, 0.3], [0, 0.17, front(0, 0.17) + 0.018], [0.17, 0.3, 0.3]);
    },
  },
  overalls: {
    sleeve: 0.208,
    motif: [0, -0.1, 0.41, 0.72],
    draw(k, g, { pants, trim }) {
      k.ball(g, pants, 0, -0.1, 0.012, 0.31, 0.3, 0.39);
      k.ball(g, pants, 0, -0.26, 0, 0.445, 0.25, 0.398);
      for (const s of sides) {
        line(k, g, pants, 0.034, [s * 0.2, 0.08, front(0.2, 0.08) + 0.012], [s * 0.21, 0.28, front(0.21, 0.28) + 0.018],
          [s * 0.23, 0.42, 0.11]);
        k.ball(g, trim, s * 0.19, 0.1, front(0.19, 0.1) + 0.04, 0.036, 0.036, 0.022);
      }
    },
  },
  sweater: {
    sleeve: 0.265,
    motif: chestMotif,
    draw(k, g, { trim }, plan) {
      ring(k, g, trim, -0.36, 0.34, 0.1, 0.366);
      if (!plan.collarCovered) ring(k, g, trim, 0.275, 0.355, 0.095, 0.305);
    },
  },
};
const patterns: Record<FeatureId<"chestPattern">, Detail> = {
  plain() {},
  stripes(k, g, c) {
    for (const y of [-0.054, 0.054])
      line(k, g, c, 0.028, [-0.223, y, -0.061], [-0.118, y, -0.017], [0, y, 0], [0.118, y, -0.017], [0.223, y, -0.061]);
  },
  star: (k, g, c) => star(k, g, c, 0.15),
  bolt: (k, g, c) => void plate(k, g, "bolt", c, boltPoints, 0.155, 0.014),
  heart: (k, g, c) => void plate(k, g, "heart", c, heartPoints, 0.135, 0.014),
  number: (k, g, c) => line(k, g, c, 0.033, [-0.09, 0.115, 0], [0.095, 0.115, 0], [-0.03, -0.13, 0]),
};

type MeshPart = {
  draw(k: Kit, g: T.Group, color: string, trim: string, plan: Plan, form: Form): void;
  // Optionaler TV-Hook. Der registrierte Import liefert eine eigene, lokale
  // .glb-Geometrie mit Normalen und Vertexfarben im Koordinatensystem des Ankers.
  glb?: (color: string, trim: string) => Promise<T.BufferGeometry>;
};
// Halber Abstand des Ohrenpaars.
const earX = (f: Form) => meshAnchors.ears[0] * f.x / heads.round.x;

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

// Gurt schräg über die Brust, für Rückenteile ohne eigene Träger.
function strap(k: Kit, g: T.Group, color: string) {
  line(k, g, color, 0.03, [-0.32, -0.3, 0.63], [-0.1, -0.14, 0.775], [0.1, 0.02, 0.795], [0.25, 0.18, 0.69], [0.33, 0.31, 0.52]);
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
        const bow = group(g, 0, -0.164, 0.373);
        if (plan.compact) bow.scale.setScalar(0.76);
        for (const s of sides) k.ball(bow, c, s * 0.105, 0, 0, 0.102, 0.077, 0.045).rotation.z = s * 0.23;
        k.ball(bow, c, 0, 0, 0.034, 0.055);
      },
    },
    scarf: {
      draw(k, g, c, trim, plan) {
        k.put(g, torus(k, "scarf", 0.27), c, 0, -0.075, 0, 0.345, 0.335, 0.345).rotation.x = Math.PI / 2;
        const length = plan.compact ? 0.24 : 0.37;
        const end = group(g, 0.15, -0.1, 0.405);
        end.rotation.z = 0.11;
        k.box(end, c, 0, -length / 2, 0, 0.16, length, 0.07, true);
        for (const y of [0.05, 0.11]) k.box(end, trim, 0, y - length, 0.033, 0.166, 0.03, 0.02);
      },
    },
    chain: {
      draw(k, g, c) {
        const drop = meshAnchors.neck[1] - meshAnchors.torso[1];
        for (let i = -6; i <= 6; i++) {
          const x = 0.043 * i, y = -0.25 + 0.0038 * i * i;
          k.ball(g, c, x, y, front(x, y + drop) + 0.016, 0.031);
        }
        k.ball(g, c, 0, -0.29, front(0, drop - 0.29) + 0.028, 0.065, 0.065, 0.032);
      },
    },
    bandana: {
      draw(k, g, c, trim) {
        k.put(g, torus(k, "kerchief", 0.11), c, 0, -0.07, 0, 0.34, 0.325, 0.34).rotation.x = Math.PI / 2;
        const cloth = plate(k, g, "bandana", c, [[-1, 0], [1, 0], [0, -1.1]], 0.25, 0.03);
        cloth.position.set(0, -0.09, 0.385);
        cloth.rotation.x = -0.14;
        for (const [x, y] of [[-0.09, -0.15], [0.09, -0.15], [0, -0.25]]) k.ball(g, trim, x, y, 0.435, 0.024);
      },
    },
  },
  back: {
    backpack: {
      draw(k, g, c, trim, plan) {
        const depth = plan.compact ? 0.21 : 0.32;
        k.box(g, c, 0, -0.121, -0.021, 0.72, 0.645, depth, true);
        k.box(g, trim, 0, -0.208, -depth / 2, 0.559, 0.274, 0.164, true);
        for (const s of sides) {
          line(k, g, c, 0.04, [s * 0.26, 0.081, 0.03], [s * 0.268, 0.21, 0.38],
            [s * 0.24, 0.088, 0.685], [s * 0.26, -0.138, 0.705], [s * 0.31, -0.27, 0.58]);
        }
      },
    },
    cape: {
      draw(k, g, c, trim, plan) {
        const length = plan.compact ? 0.75 : 1.05;
        for (const [color, key, width, z] of [[c, "cape", 1, -0.11], [trim, "lining", 0.9, -0.065]] as const) {
          const cloth = plate(k, g, key + length, color,
            [[-0.42 * width, 0], [0.42 * width, 0], [0.74 * width, -length], [-0.74 * width, -length]], 1, 0.045);
          cloth.position.set(0, 0.3, z);
          cloth.rotation.x = 0.09;
        }
        for (const s of sides) k.ball(g, trim, s * 0.29, 0.25, 0.61, 0.055);
        line(k, g, trim, 0.016, [-0.29, 0.25, 0.61], [0, 0.19, 0.74], [0.29, 0.25, 0.61]);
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
      draw(k, g, c, trim) {
        k.ball(g, c, -0.45, -0.29, -0.1, 0.35, 0.37, 0.095);
        k.ball(g, c, -0.23, -0.08, -0.1, 0.25, 0.25, 0.09);
        k.ball(g, trim, -0.4, -0.23, -0.19, 0.11, 0.11, 0.02);
        line(k, g, trim, 0.052, [-0.15, 0, -0.1], [0.78, 0.8, -0.1]);
        k.box(g, trim, 0.86, 0.87, -0.1, 0.15, 0.22, 0.07, true).rotation.z = -0.86;
        for (const [x, y] of [[0.8, 0.94], [0.9, 0.82]]) k.ball(g, c, x, y, -0.1, 0.038);
        strap(k, g, trim);
      },
    },
    sword: {
      draw(k, g, c, trim) {
        line(k, g, c, 0.052, [-0.66, -0.76, -0.11], [0.5, 0.48, -0.11]);
        k.ball(g, c, -0.67, -0.77, -0.11, 0.055);
        line(k, g, trim, 0.048, [0.36, 0.62, -0.11], [0.64, 0.34, -0.11]);
        line(k, g, trim, 0.044, [0.5, 0.48, -0.11], [0.75, 0.75, -0.11]);
        k.ball(g, trim, 0.78, 0.78, -0.11, 0.075);
        strap(k, g, trim);
      },
    },
  },
  faceExtra: {
    "star-sticker": { draw: (k, g, c) => star(k, g, c, 0.089) },
    plaster: {
      draw(k, g, c) {
        const strip = group(g, 0, 0, 0);
        strip.rotation.z = 0.42;
        k.box(strip, c, 0, 0, 0, 0.21, 0.092, 0.022, true);
        k.box(strip, "#e8ab8c", 0, 0, 0.012, 0.08, 0.074, 0.012, true);
      },
    },
    earrings: {
      draw(k, g, c, _, __, f) {
        const hoop = torus(k, "hoop", 0.24);
        for (const s of sides) {
          k.put(g, hoop, c, s * (earX(f) + 0.065), -0.21, 0.07, 0.064, 0.064, 0.064).rotation.y = s * 0.45;
          k.ball(g, c, s * (earX(f) + 0.048), -0.13, 0.082, 0.033);
        }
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

function attach<S extends MiiSlot>(k: Kit, slot: S, anchors: Record<keyof typeof meshAnchors, T.Group>,
  plan: Plan, f: Form, afterBatch: (() => void)[]) {
  const selection = plan.accessories[slot];
  if (selection === "none") return;
  const item = accessoryItem(slot, selection.id);
  if (!item) return;
  const part: MeshPart = accessories[slot][selection.id];
  const key = item.anchor ?? miiSlots[slot].anchor;
  const anchor = anchors[key];
  const [x, y, z] = item.meshOffset ?? [0, 0, 0];
  const g = group(anchor, x, y, z);
  if (slot === "faceExtra" && key === "eyes") {
    const h = y + meshAnchors.eyes[1];
    g.position.z += surface(f, x, h) - f.z;
    g.rotation.set(0.241, 0.56 * Math.sign(x), 0);
  }
  const main = fabric(selection.color ?? item.color ?? "navy");
  const trim = fabric(selection.secondaryColor ?? item.secondaryColor ?? "cream");
  part.draw(k, g, main, trim, plan, f);
  const load = part.glb;
  // Nur hohe Hüte werden gekürzt, alles andere bleibt im Kopf-Batch.
  if (load || (slot === "hat" && plan.movableHat && accessoryTagged("hat", selection.id, "tall"))) {
    // Eigener Batch nur für bewegliche oder austauschbare Teile.
    const parent = anchor.parent!;
    anchor.removeFromParent();
    k.batch(anchor);
    afterBatch.push(() => {
      parent.add(anchor);
      const mesh = anchor.children[0];
      if (load && mesh instanceof T.Mesh) upgrade(k, mesh, load, main, trim);
    });
  }
}

export function legColors(mii: MiiConfig) {
  return { pants: fabric(mii.outfit.pantsColor), shoes: fabric(mii.outfit.shoeColor) };
}

export function buildMii(k: Kit, body: T.Group, head: T.Group, mii: MiiConfig, options: Appearance, sitting: boolean) {
  const plan = appearance(mii, options);
  const f = heads[mii.headShape];
  const skin = miiPalettes.skin.find((c) => c.id === mii.skin)!.hex;
  const hairColor = miiPalettes.hair.find((c) => c.id === mii.hairColor)!.hex;
  const { outfit } = mii;
  const primary = fabric(outfit.outfitPrimary), trim = fabric(outfit.outfitSecondary);
  const { pants, shoes } = legColors(mii);
  const style = outfits[outfit.outfitStyle];
  const anchors = {
    headTop: group(head, ...meshAnchors.headTop),
    eyes: group(head, ...meshAnchors.eyes),
    // Das Paar wird von der Kopfmitte aus gezeichnet.
    ears: group(head, 0, meshAnchors.ears[1], meshAnchors.ears[2]),
    neck: group(body, ...meshAnchors.neck),
    torso: group(body, ...meshAnchors.torso),
    back: group(body, ...meshAnchors.back),
  } satisfies Record<keyof typeof meshAnchors, T.Group>;
  anchors.eyes.position.z = f.z;
  anchors.headTop.position.y = f.y;
  anchors.headTop.scale.x = f.x / 0.68;
  anchors.back.position.z *= plan.width;
  for (const a of [anchors.torso, anchors.back, anchors.neck]) a.scale.set(plan.width, 1, plan.width);

  const form = f.power + ":" + (f.taper ?? 0);
  const skull = k.shape("mii-head-" + form, () => shell(f.power, false, f));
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
    k.ball(head, "#e29079", x, -0.006, 0.069, 0.059, 0.08, 0.026);
  }
  if (mii.hairStyle !== "bald") {
    const style = hair[mii.hairStyle];
    const locks = group(head, 0, 0, 0);
    locks.scale.set(f.x / 0.68, f.y / 0.57, f.z / 0.566);
    const cap = k.shape("mii-hair-" + f.power, () => shell(f.power, true));
    if (style.shaved) k.put(locks, cap, blend(skin, hairColor, 0.55), 0, 0, 0, 0.69, 0.579, 0.576);
    else k.put(locks, cap, hairColor, 0, 0, 0, 0.701, plan.flattenHair ? 0.581 : 0.634, 0.59);
    style.draw(k, locks, hairColor, plan);
  }
  const gaze = face(k, head, mii, f, skin, hairColor, plan);
  const { torso } = anchors;
  k.ball(torso, primary, 0, 0, 0, 0.437, plan.compact ? 0.47 : 0.509, 0.39);
  style.draw(k, torso, { primary, trim, pants }, plan);
  const [mx, my, mz, size] = style.motif;
  const motif = group(torso, mx, plan.accessories.neck === "none" ? my : my - 0.075, mz);
  motif.scale.setScalar(size);
  motif.rotation.y = mx * 2.2;
  patterns[outfit.chestPattern ?? defaultMii.outfit.chestPattern](k, motif, style.print ? primary : trim);
  const afterBatch: (() => void)[] = [];
  for (const slot of miiSlotIds) attach(k, slot, anchors, plan, f, afterBatch);
  const arms = sides.map((s) => {
    if (sitting) {
      k.ball(body, pants, s * 0.21, 1.05, 0.37, 0.183, 0.16, 0.373);
      k.ball(body, pants, s * 0.21, 0.9, 0.615, 0.153, 0.239, 0.146);
      k.box(body, shoes, s * 0.21, 0.716, 0.703, 0.344, 0.229, 0.406, true);
      k.box(body, trim, s * 0.21, 0.65, 0.705, 0.353, 0.068, 0.42, true);
    }
    const arm = new T.Group();
    arm.position.set(s * 0.387, 1.53, 0.023);
    k.ball(arm, skin, 0, -0.32, 0, 0.144, 0.158, 0.15);
    k.ball(arm, primary, 0, -0.119, 0, 0.153, style.sleeve, 0.16);
    k.tube(arm, trim, 0, -style.sleeve, 0, 0.146, 0.043, 0.15, 16);
    return k.batch(arm);
  });
  k.batch(head);
  k.batch(body);
  if (gaze.children.length) head.add(k.batch(gaze));
  for (const attach of afterBatch) attach();
  body.add(head, ...arms);
  const hat = anchors.headTop;
  return {
    arms, gaze,
    shortenHat: plan.movableHat && hat.parent ? (short: boolean) => {
      // Unterkante festhalten, nur den Platz über der Stirn verkleinern.
      const scale = short ? 0.72 : 1;
      hat.scale.y = scale;
      hat.position.y = f.y - 0.23 * (1 - scale);
    } : undefined,
  };
}
