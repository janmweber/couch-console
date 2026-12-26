import * as T from "three";
import { defaultMii, type MiiConfig } from "../../shared/mii.ts";
import {
  accessoryItem, meshAnchors, miiPalettes, miiSlots, miiSlotIds,
  type AccessoryId, type ColorId, type FeatureId, type MiiSlot,
} from "../../shared/miiCatalog.ts";
import type { Kit } from "../hunt/models.ts";
import { appearance, type Appearance } from "./appearance.ts";

const ink = "#322439", white = "#fffaf3";
const sides = [-1, 1];
const fabric = (id: ColorId<"fabric">) => miiPalettes.fabric.find((c) => c.id === id)!.hex;
type Plan = ReturnType<typeof appearance>;
type Point = [number, number, number];
type Form = { x: number; y: number; z: number; power: number };
export const heads: Record<FeatureId<"headShape">, Form> = {
  round: { x: 0.68, y: 0.57, z: 0.566, power: 2 },
  oval: { x: 0.61, y: 0.59, z: 0.555, power: 2 },
  square: { x: 0.65, y: 0.55, z: 0.548, power: 2.65 },
};

// Superellipsoid und zugehörige Oberfläche für die aufliegenden Gesichtszüge.
export function surface(f: Form, x: number, y: number) {
  const p = f.power;
  return f.z * Math.max(0, 1 - Math.abs(x / f.x) ** p - Math.abs(y / f.y) ** p) ** (1 / p);
}

function shell(power: number, hair = false) {
  const geo = new T.SphereGeometry(1, 32, 24);
  const pos = geo.attributes.position;
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / power);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (!hair) pos.setXYZ(i, bend(x), bend(y), bend(z));
    else {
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

function star(k: Kit, g: T.Group, color: string, radius: number) {
  const shape = k.shape("mii-star", () => {
    const path = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const t = i * Math.PI / 5, r = i % 2 ? 0.49 : 1;
      if (!i) path.moveTo(0, 1);
      else path.lineTo(Math.sin(t) * r, Math.cos(t) * r);
    }
    path.closePath();
    return new T.ExtrudeGeometry(path, { depth: 0.08, bevelEnabled: false });
  });
  k.put(g, shape, color, 0, 0, 0, radius, radius, radius);
}

type Hair = (k: Kit, g: T.Group, color: string, plan: Plan) => void;
const hair: Record<FeatureId<"hairStyle">, Hair> = {
  bald() {},
  short(k, g, c, { flattenHair }) {
    for (const s of sides) {
      k.ball(g, c, s * 0.59, 0.13, 0.18, 0.09, 0.19, 0.13);
      if (!flattenHair) k.ball(g, c, s * 0.23, 0.395, 0.32, 0.32, 0.155, 0.185).rotation.z = -s * 0.24;
    }
  },
  part(k, g, c, { flattenHair }) {
    for (const s of sides) k.ball(g, c, s * 0.59, 0.115, 0.18, 0.085, 0.18, 0.13);
    if (!flattenHair) {
      k.ball(g, c, 0.16, 0.405, 0.335, 0.43, 0.16, 0.19).rotation.z = -0.26;
      k.ball(g, c, -0.4, 0.32, 0.315, 0.225, 0.135, 0.16).rotation.z = 0.68;
    }
  },
  curls(k, g, c, { flattenHair }) {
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
  bob(k, g, c, plan) {
    for (const s of sides) {
      k.ball(g, c, s * 0.59, -0.065, 0.025, 0.131, 0.39, 0.264).rotation.z = s * 0.08;
      k.ball(g, c, s * 0.46, -0.105, -0.24, 0.2, 0.375, 0.195);
    }
    if (!plan.compact && plan.accessories.back === "none") k.ball(g, c, 0, -0.12, -0.33, 0.55, 0.38, 0.22);
    if (!plan.flattenHair) k.ball(g, c, 0, 0.39, 0.36, 0.5, 0.128, 0.16);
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
  round(k, g, skin) {
    k.ball(g, ink, 0, -0.014, 0, 0.065, 0.047, 0.042);
    k.ball(g, skin, 0, 0.009, 0, 0.069, 0.057, 0.066);
  },
  dot: (k, g) => k.ball(g, ink, 0, 0, 0, 0.034, 0.021, 0.022),
};
const mouths: Record<FeatureId<"mouth">, Detail> = {
  smile: (k, g) => line(k, g, ink, 0.019, [-0.145, 0.028, -0.017], [-0.075, -0.017, 0], [0, -0.032, 0],
    [0.075, -0.017, 0], [0.145, 0.028, -0.017]),
  neutral: (k, g) => k.ball(g, ink, 0, 0, 0, 0.104, 0.019, 0.018),
  grin(k, g) {
    k.ball(g, ink, 0, -0.023, 0, 0.162, 0.084, 0.036);
    k.ball(g, white, 0, -0.018, 0.018, 0.138, 0.057, 0.033);
  },
};
const beards: Record<FeatureId<"facialHair">, Detail> = {
  none() {},
  mustache(k, g, c) {
    for (const s of sides) k.ball(g, c, s * 0.086, 0, 0, 0.115, 0.042, 0.037).rotation.z = -s * 0.23;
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
    g.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(slope(x, f.x), slope(y, f.y), slope(z, f.z)).normalize());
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
  beards[mii.facialHair](k, patch(head, 0, -0.157, 0.025), hairColor);
  return gaze;
}

type Outfit = {
  sleeve: number;
  draw: (k: Kit, torso: T.Group, trim: string, plan: Plan) => void;
};
const outfits: Record<FeatureId<"outfitStyle">, Outfit> = {
  tee: {
    sleeve: 0.208,
    draw(k, g, trim) {
      k.tube(g, trim, 0, 0.268, 0, 0.34, 0.062, 0.313, 24);
    },
  },
  hoodie: {
    sleeve: 0.258,
    draw(k, g, trim, plan) {
      if (!plan.compact && plan.accessories.back === "none") k.ball(g, trim, 0, 0.15, -0.293, 0.37, 0.225, 0.175);
      for (const s of sides) {
        k.ball(g, trim, s * 0.127, 0.179, 0.344, 0.018, 0.079, 0.024);
        k.ball(g, trim, s * 0.127, 0.108, 0.37, 0.023);
      }
      if (!plan.compact) line(k, g, trim, 0.014, [-0.181, -0.297, 0.28], [-0.135, -0.219, 0.334],
        [0, -0.219, 0.365], [0.135, -0.219, 0.334], [0.181, -0.297, 0.28]);
    },
  },
};
const patterns: Record<FeatureId<"chestPattern">, Detail> = {
  plain() {},
  star: (k, g, c) => star(k, g, c, 0.135),
  stripes(k, g, c) {
    for (const y of [-0.054, 0.054])
      line(k, g, c, 0.025, [-0.223, y, -0.061], [-0.118, y, -0.017], [0, y, 0], [0.118, y, -0.017], [0.223, y, -0.061]);
  },
};

type MeshPart = {
  draw(k: Kit, g: T.Group, color: string, trim: string, plan: Plan): void;
  // Optionaler TV-Hook. Der registrierte Import liefert eine eigene, lokale
  // .glb-Geometrie mit Normalen und Vertexfarben im Koordinatensystem des Ankers.
  glb?: (color: string, trim: string) => Promise<T.BufferGeometry>;
};

function glasses(square: boolean): MeshPart {
  return {
    draw(k, g, color) {
      for (const s of sides) {
        const rim = group(g, s * 0.26, 0, 0.107);
        if (square) {
          for (const d of sides) {
            k.box(rim, color, 0, d * 0.168, 0, 0.401, 0.049, 0.05, true);
            k.box(rim, color, d * 0.181, 0, 0, 0.049, 0.356, 0.05, true);
          }
        } else {
          const frame = k.shape("mii-rim", () => new T.TorusGeometry(0.191, 0.026, 8, 24));
          k.put(rim, frame, color, 0, 0, 0, 1, 1, 1);
        }
        line(k, g, color, 0.021, [s * 0.445, 0.023, 0.107], [s * 0.559, 0.048, 0.046], [s * 0.659, 0.072, -0.55]);
      }
      line(k, g, color, 0.023, [-0.08, 0, 0.107], [0, 0.03, 0.107], [0.08, 0, 0.107]);
    },
  };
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
  },
  eyewear: { "round-glasses": glasses(false), "square-glasses": glasses(true) },
  neck: {
    "bow-tie": {
      draw(k, g, c, _, plan) {
        const bow = group(g, 0, -0.164, 0.373);
        if (plan.compact) bow.scale.setScalar(0.76);
        for (const s of sides) k.ball(bow, c, s * 0.105, 0, 0, 0.102, 0.077, 0.045).rotation.z = s * 0.23;
        k.ball(bow, c, 0, 0, 0.034, 0.055);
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
  },
  faceExtra: {
    "star-sticker": { draw: (k, g, c) => star(k, g, c, 0.089) },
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
  const anchor = anchors[miiSlots[slot].anchor];
  const [x, y, z] = item.meshOffset ?? [0, 0, 0];
  const g = group(anchor, x, y, z);
  if (slot === "faceExtra") {
    const h = y + meshAnchors.eyes[1];
    g.position.z += surface(f, x, h) - f.z;
    g.rotation.set(0.241, 0.56, 0);
  }
  const main = fabric(selection.color ?? item.color ?? "navy");
  const trim = fabric(selection.secondaryColor ?? item.secondaryColor ?? "cream");
  part.draw(k, g, main, trim, plan);
  const load = part.glb;
  if (load || (slot === "hat" && plan.movableHat)) {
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
  const style = outfits[outfit.outfitStyle];
  const anchors = {
    headTop: group(head, ...meshAnchors.headTop),
    eyes: group(head, ...meshAnchors.eyes),
    ears: group(head, ...meshAnchors.ears),
    neck: group(body, ...meshAnchors.neck),
    torso: group(body, ...meshAnchors.torso),
    back: group(body, ...meshAnchors.back),
  } satisfies Record<keyof typeof meshAnchors, T.Group>;
  anchors.eyes.position.z = f.z;
  anchors.headTop.position.y = f.y;
  anchors.headTop.scale.x = f.x / 0.68;
  anchors.ears.position.x *= f.x / 0.68;
  anchors.back.position.z *= plan.width;
  for (const a of [anchors.torso, anchors.back, anchors.neck]) a.scale.set(plan.width, 1, plan.width);

  const skull = k.shape("mii-head-" + f.power, () => shell(f.power));
  k.put(head, skull, skin, 0, 0, 0, f.x, f.y, f.z);
  // Dünne Silhouette aus der Rückseite der Schale, im selben Batch wie der Kopf.
  if (plan.role !== "ghost") {
    const outline = k.shape("mii-edge-" + f.power, () => {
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
    const x = anchors.ears.position.x * s;
    k.ball(head, skin, x, 0, 0, 0.112, 0.141, 0.09);
    k.ball(head, "#e29079", x, -0.006, 0.069, 0.059, 0.08, 0.026);
  }
  if (mii.hairStyle !== "bald") {
    const locks = group(head, 0, 0, 0);
    locks.scale.set(f.x / 0.68, f.y / 0.57, f.z / 0.566);
    const cap = k.shape("mii-hair-" + f.power, () => shell(f.power, true));
    k.put(locks, cap, hairColor, 0, 0, 0, 0.701, plan.flattenHair ? 0.581 : 0.634, 0.59);
    hair[mii.hairStyle](k, locks, hairColor, plan);
  }
  const gaze = face(k, head, mii, f, skin, hairColor, plan);
  const { torso } = anchors;
  k.ball(torso, primary, 0, 0, 0, 0.437, plan.compact ? 0.47 : 0.509, 0.39);
  style.draw(k, torso, trim, plan);
  const motif = group(torso, 0, plan.accessories.neck === "none" ? -0.014 : -0.064, 0.398);
  patterns[outfit.chestPattern ?? defaultMii.outfit.chestPattern](k, motif, trim);
  const afterBatch: (() => void)[] = [];
  for (const slot of miiSlotIds) attach(k, slot, anchors, plan, f, afterBatch);
  const { pants, shoes } = legColors(mii);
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
