// Augen auf!: Requisiten, Tiere, Hüte und Fahrzeuge aus dem Baukasten. Ursprung ist die Mitte der Standfläche, bei
// Wandstücken die Unterkante an der Wand. Maße bleiben im Platzbedarf aus eyesSets.ts.
import * as T from "three";
import type { EyesColor, EyesItem, EyesKind, EyesPass, EyesSet, EyesSign, EyesWear } from "../../../shared/eyes.ts";
import type { Kit } from "../../hunt/models.ts";
import { goods, type Build } from "./Goods.ts";
import { pets } from "./Pets.ts";

const ink = "#2b2036",
  gold = "#ffb52e",
  wood = "#a5663a",
  dark = "#6a3d25",
  cream = "#fff1d6";

// Kräftiger als in den Antworten angelegt: Licht und ACES hellen auf und entsättigen.
export const paint: Record<EyesColor, string> = {
  rot: "#e00f22",
  gruen: "#0c9a35",
  blau: "#0b50e6",
  lila: "#7c1fd0",
  gelb: "#ffc800",
  weiss: "#ffffff",
};

const props: Partial<Record<EyesKind, Build>> = {
  ...goods,
  ...pets,
  kuchen(k, g) {
    k.tube(g, "#e9f0f6", 0, 0.03, 0, 0.47, 0.05, 0.47, 28);
    k.tube(g, "#8a4a2b", 0, 0.17, 0, 0.4, 0.24, 0.4, 28);
    k.tube(g, "#ff9ec2", 0, 0.32, 0, 0.42, 0.09, 0.4, 28);
    k.tube(g, "#8a4a2b", 0, 0.44, 0, 0.26, 0.17, 0.26, 24);
    k.tube(g, "#ff9ec2", 0, 0.55, 0, 0.28, 0.07, 0.26, 24);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI;
      k.ball(g, cream, Math.cos(a) * 0.35, 0.38, Math.sin(a) * 0.35, 0.05);
    }
    k.ball(g, "#d5182c", 0, 0.64, 0, 0.085);
  },
  geschenk(k, g, tint) {
    k.box(g, tint, 0, 0.27, 0, 0.62, 0.54, 0.56, true);
    k.box(g, gold, 0, 0.275, 0, 0.13, 0.56, 0.58);
    k.box(g, gold, 0, 0.275, 0, 0.64, 0.56, 0.13);
    for (const s of [-1, 1]) k.ball(g, gold, s * 0.12, 0.62, 0, 0.13, 0.08, 0.07).rotation.z = s * 0.5;
  },
  teekanne(k, g, tint) {
    k.ball(g, tint, 0, 0.3, 0, 0.29, 0.27, 0.27);
    k.tube(g, cream, 0, 0.55, 0, 0.15, 0.06, 0.12, 18);
    k.ball(g, gold, 0, 0.62, 0, 0.055);
    k.tube(g, tint, 0.34, 0.36, 0, 0.09, 0.32, 0.05, 12).rotation.z = -0.85;
    for (const [x, y] of [[-0.33, 0.44], [-0.4, 0.32], [-0.33, 0.2]]) k.ball(g, tint, x, y, 0, 0.065);
    k.tube(g, cream, 0, 0.03, 0, 0.17, 0.06, 0.17, 18);
  },
  vase(k, g, tint) {
    k.tube(g, tint, 0, 0.05, 0, 0.15, 0.1, 0.2, 20);
    k.ball(g, tint, 0, 0.26, 0, 0.23, 0.22, 0.23);
    k.tube(g, tint, 0, 0.48, 0, 0.1, 0.16, 0.14, 18);
    for (const [x, c] of [[-0.12, "#ff8a3c"], [0, "#ff7fb0"], [0.12, "#ff8a3c"]] as const) {
      k.tube(g, "#3c8f46", x * 0.7, 0.62, 0, 0.018, 0.2);
      k.ball(g, c, x, 0.75, 0, 0.085, 0.075, 0.085);
    }
  },
  radio(k, g, tint) {
    k.box(g, tint, 0, 0.27, 0, 0.74, 0.46, 0.28, true);
    k.tube(g, ink, -0.17, 0.27, 0.14, 0.15, 0.04, 0.15, 20).rotation.x = Math.PI / 2;
    k.box(g, cream, 0.17, 0.36, 0.14, 0.26, 0.12, 0.03);
    k.ball(g, gold, 0.1, 0.17, 0.15, 0.045);
    k.ball(g, gold, 0.24, 0.17, 0.15, 0.045);
    k.tube(g, "#9aa3b2", 0.28, 0.66, -0.05, 0.014, 0.36).rotation.z = -0.35;
  },
  globus(k, g) {
    k.tube(g, dark, 0, 0.04, 0, 0.2, 0.07, 0.16, 20);
    k.tube(g, gold, 0, 0.12, 0, 0.035, 0.14);
    k.ball(g, "#3fa9e8", 0, 0.45, 0, 0.29);
    for (const [x, y, z, r] of [[-0.12, 0.54, 0.2, 0.12], [0.13, 0.42, 0.21, 0.11], [-0.05, 0.32, 0.22, 0.09]])
      k.ball(g, "#7ac25a", x, y, z, r, r * 0.8, 0.06);
    k.ball(g, gold, 0, 0.76, 0, 0.04);
  },
  kaktus(k, g) {
    k.tube(g, "#d9703c", 0, 0.12, 0, 0.16, 0.24, 0.21, 18);
    k.ball(g, "#4c9a57", 0, 0.48, 0, 0.14, 0.3, 0.14);
    for (const s of [-1, 1]) {
      k.ball(g, "#4c9a57", s * 0.2, 0.44 + s * 0.05, 0, 0.12, 0.06, 0.07);
      k.ball(g, "#4c9a57", s * 0.27, 0.53 + s * 0.05, 0, 0.065, 0.13, 0.07);
    }
    k.ball(g, "#ff7fb0", 0, 0.78, 0, 0.07);
  },
  pokal(k, g) {
    k.box(g, dark, 0, 0.06, 0, 0.34, 0.12, 0.28);
    k.tube(g, gold, 0, 0.22, 0, 0.09, 0.2, 0.05, 16);
    k.tube(g, gold, 0, 0.49, 0, 0.12, 0.36, 0.26, 22);
    k.tube(g, "#a56a10", 0, 0.671, 0, 0.22, 0.01, 0.22, 22);
    for (const s of [-1, 1])
      for (const [x, y] of [[0.27, 0.6], [0.32, 0.5], [0.25, 0.4]]) k.ball(g, gold, s * x, y, 0, 0.045);
  },
  wanduhr(k, g) {
    k.tube(g, ink, 0, 0.46, 0.05, 0.46, 0.1, 0.46, 32).rotation.x = Math.PI / 2;
    k.tube(g, cream, 0, 0.46, 0.09, 0.39, 0.06, 0.39, 32).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 2 * Math.PI;
      k.box(g, ink, Math.sin(a) * 0.32, 0.46 + Math.cos(a) * 0.32, 0.13, 0.035, 0.035, 0.02);
    }
    k.box(g, ink, -0.07, 0.53, 0.14, 0.05, 0.22, 0.02).rotation.z = 0.8;
    k.box(g, "#e0552d", 0.02, 0.6, 0.14, 0.035, 0.28, 0.02).rotation.z = -0.15;
  },
  dartscheibe(k, g) {
    const ring = (r: number, c: string, z: number) => (k.tube(g, c, 0, 0.46, z, r, 0.05, r, 32).rotation.x = Math.PI / 2);
    ring(0.46, ink, 0.03);
    ring(0.4, cream, 0.05);
    ring(0.3, "#e0552d", 0.07);
    ring(0.2, cream, 0.09);
    ring(0.09, "#e0552d", 0.11);
    k.tube(g, gold, 0.12, 0.58, 0.24, 0.02, 0.26).rotation.x = Math.PI / 2;
  },
  stehlampe(k, g, tint) {
    k.tube(g, ink, 0, 0.04, 0, 0.27, 0.08, 0.24, 24);
    k.tube(g, gold, 0, 0.62, 0, 0.035, 1.1);
    k.tube(g, tint, 0, 1.36, 0, 0.44, 0.52, 0.27, 28);
    k.tube(g, cream, 0, 1.09, 0, 0.42, 0.03, 0.42, 28);
  },
  gitarre(k, g) {
    k.tube(g, "#e08a36", 0, 0.4, 0, 0.38, 0.14, 0.38, 28).rotation.x = Math.PI / 2;
    k.tube(g, "#e08a36", 0, 0.8, 0, 0.28, 0.14, 0.28, 28).rotation.x = Math.PI / 2;
    k.tube(g, ink, 0, 0.66, 0.07, 0.12, 0.02, 0.12, 20).rotation.x = Math.PI / 2;
    k.box(g, dark, 0, 1.24, 0.05, 0.1, 0.72, 0.07);
    k.box(g, ink, 0, 1.6, 0.05, 0.2, 0.2, 0.07);
    k.box(g, cream, 0, 0.36, 0.08, 0.24, 0.05, 0.04);
  },
  trommel(k, g, tint) {
    k.tube(g, tint, 0, 0.42, 0, 0.45, 0.62, 0.45, 32);
    k.tube(g, gold, 0, 0.13, 0, 0.47, 0.08, 0.47, 32);
    k.tube(g, gold, 0, 0.73, 0, 0.47, 0.08, 0.47, 32);
    k.tube(g, cream, 0, 0.78, 0, 0.43, 0.03, 0.43, 32);
    for (const s of [-1, 1]) {
      k.tube(g, wood, s * 0.13, 0.9, 0.05, 0.025, 0.62).rotation.set(0.6, 0, s * 1.05);
      k.ball(g, wood, -s * 0.13, 1.05, 0.22, 0.05);
    }
  },
  koffer(k, g, tint) {
    k.box(g, tint, 0, 0.42, 0, 0.92, 0.72, 0.36, true);
    for (const x of [-0.27, 0.27]) k.box(g, dark, x, 0.42, 0, 0.1, 0.74, 0.38);
    k.box(g, ink, 0, 0.86, 0, 0.34, 0.06, 0.09);
    for (const s of [-1, 1]) k.box(g, ink, s * 0.15, 0.81, 0, 0.05, 0.12, 0.09);
    for (const s of [-1, 1]) k.box(g, gold, s * 0.27, 0.46, 0.2, 0.12, 0.1, 0.04);
  },
  hund(k, g) {
    const fur = "#d08a45";
    k.ball(g, fur, 0, 0.27, -0.06, 0.21, 0.24, 0.27);
    k.ball(g, cream, 0, 0.25, 0.12, 0.13, 0.17, 0.11);
    k.ball(g, fur, 0, 0.55, 0.12, 0.2, 0.18, 0.19);
    k.ball(g, cream, 0, 0.5, 0.28, 0.11, 0.085, 0.1);
    k.ball(g, ink, 0, 0.54, 0.38, 0.04, 0.03, 0.03);
    for (const s of [-1, 1]) {
      k.ball(g, dark, s * 0.2, 0.5, 0.08, 0.06, 0.15, 0.09).rotation.z = s * 0.25;
      k.ball(g, ink, s * 0.085, 0.6, 0.28, 0.03);
      k.ball(g, fur, s * 0.12, 0.06, 0.2, 0.07, 0.06, 0.1);
    }
    k.ball(g, dark, 0.2, 0.36, -0.28, 0.05, 0.14, 0.05).rotation.z = -0.7;
  },
  schildkroete(k, g) {
    const skin = "#8fbf4d";
    k.ball(g, "#2f7d5b", 0, 0.24, 0, 0.36, 0.25, 0.32);
    for (const [x, y, z] of [[0, 0.46, 0], [0.18, 0.38, 0.12], [-0.18, 0.38, 0.12], [0, 0.35, 0.25]])
      k.ball(g, "#66b07d", x, y, z, 0.085, 0.04, 0.08);
    k.tube(g, cream, 0, 0.13, 0, 0.37, 0.06, 0.37, 24);
    k.ball(g, skin, 0.36, 0.33, 0.14, 0.13, 0.12, 0.13);
    k.ball(g, ink, 0.4, 0.37, 0.26, 0.028);
    k.ball(g, ink, 0.47, 0.37, 0.2, 0.028);
    for (const [x, z] of [[-0.22, 0.22], [0.22, 0.24], [-0.24, -0.2], [0.24, -0.2]]) k.ball(g, skin, x, 0.07, z, 0.09, 0.07, 0.1);
  },
  papagei(k, g) {
    k.ball(g, "#19b3a6", 0, 0.32, 0, 0.18, 0.26, 0.17);
    k.ball(g, "#ffe08a", 0, 0.3, 0.09, 0.12, 0.19, 0.1);
    k.ball(g, "#19b3a6", 0, 0.58, 0.03, 0.15);
    k.ball(g, "#ff8a3c", 0, 0.56, 0.18, 0.055, 0.075, 0.08);
    for (const s of [-1, 1]) {
      k.ball(g, "#ff8a3c", s * 0.17, 0.32, -0.02, 0.05, 0.19, 0.12).rotation.z = s * 0.2;
      k.ball(g, "#ffffff", s * 0.085, 0.62, 0.13, 0.045);
      k.ball(g, ink, s * 0.09, 0.62, 0.17, 0.024);
      k.ball(g, ink, s * 0.07, 0.03, 0.05, 0.05, 0.03, 0.08);
    }
    k.ball(g, "#ff8a3c", 0, 0.75, -0.02, 0.04, 0.1, 0.05).rotation.x = -0.4;
    k.box(g, "#0f7f78", 0, 0.12, -0.2, 0.1, 0.34, 0.05).rotation.x = 0.7;
  },
};

// Zeichen für das Schild als Umriss, etwa 1 breit und hoch um den Nullpunkt.
function signShape(sign: EyesSign) {
  const s = new T.Shape();
  if (sign === "stern") {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 2 * Math.PI + Math.PI / 2,
        r = i % 2 ? 0.21 : 0.52;
      s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
    }
  } else if (sign === "herz") {
    s.moveTo(0, -0.47);
    s.bezierCurveTo(-0.75, 0.02, -0.5, 0.55, -0.2, 0.46);
    s.quadraticCurveTo(-0.05, 0.42, 0, 0.24);
    s.quadraticCurveTo(0.05, 0.42, 0.2, 0.46);
    s.bezierCurveTo(0.5, 0.55, 0.75, 0.02, 0, -0.47);
  } else if (sign === "mond") {
    s.absarc(0, 0, 0.48, 0.9, 2 * Math.PI - 0.9, false);
    s.absarc(0.3, 0, 0.38, 2 * Math.PI - 1.55, 1.55, true);
  } else {
    for (const [i, [x, y]] of [[0.12, 0.52], [-0.32, -0.08], [-0.03, -0.08], [-0.14, -0.52], [0.32, 0.12], [0.03, 0.12], [0.28, 0.52]].entries())
      s[i ? "lineTo" : "moveTo"](x, y);
  }
  return s;
}

function signboard(k: Kit, sign: EyesSign) {
  const g = new T.Group();
  k.box(g, dark, 0, 0.46, 0.04, 1.06, 0.92, 0.08, true);
  k.box(g, cream, 0, 0.46, 0.08, 0.92, 0.78, 0.05);
  k.batch(g);
  const mark = new T.Mesh(new T.ShapeGeometry(signShape(sign), 10), new T.MeshLambertMaterial({ color: "#e0552d" }));
  mark.scale.setScalar(0.66);
  mark.position.set(0, 0.46, 0.115);
  g.add(mark);
  return g;
}

function balloon(k: Kit, tint: string) {
  const g = new T.Group();
  k.ball(g, tint, 0, 0.66, 0, 0.35, 0.41, 0.35);
  k.tube(g, tint, 0, 0.24, 0, 0.07, 0.07, 0.02);
  k.tube(g, cream, 0, 0.08, 0, 0.012, 0.34);
  k.ball(g, "#ffffff", -0.14, 0.82, 0.27, 0.05, 0.08, 0.03);
  return k.batch(g);
}

export function buildItem(k: Kit, item: EyesItem): T.Group {
  const tint = item.color ? paint[item.color] : cream;
  if (item.kind === "ballon") return balloon(k, tint);
  if (item.kind === "schild") return signboard(k, item.sign ?? "stern");
  const g = new T.Group();
  props[item.kind]?.(k, g, tint);
  return k.batch(g);
}

// Kopfbedeckung im Maß der Figuren aus Cast.ts, Ursprung im Kopf.
export function buildWear(k: Kit, wear: EyesWear) {
  const g = new T.Group();
  if (wear === "zylinder") {
    k.tube(g, ink, 0, 0.52, 0, 0.52, 0.06, 0.52, 28);
    k.tube(g, ink, 0, 0.86, 0, 0.32, 0.66, 0.35, 28);
    k.tube(g, "#ff8a3c", 0, 0.63, 0, 0.335, 0.13, 0.335, 28);
  } else if (wear === "krone") {
    k.tube(g, gold, 0, 0.62, 0, 0.36, 0.24, 0.4, 24);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 2 * Math.PI;
      k.tube(g, gold, Math.cos(a) * 0.36, 0.86, Math.sin(a) * 0.36, 0.1, 0.28, 0.01, 8);
      k.ball(g, "#ff5fa0", Math.cos(a) * 0.36, 1.02, Math.sin(a) * 0.36, 0.055);
    }
  } else {
    k.tube(g, "#ffffff", 0, 0.68, 0, 0.36, 0.36, 0.38, 24);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 2 * Math.PI;
      k.ball(g, "#ffffff", Math.cos(a) * 0.26, 0.98, Math.sin(a) * 0.26, 0.24, 0.2, 0.24);
    }
    k.ball(g, "#ffffff", 0, 1.08, 0, 0.28, 0.18, 0.28);
  }
  return k.batch(g);
}

// Was jemand fallen lässt: auf dem Markt ein Eis, sonst ein Teller. Dazu die Scherben bzw. Kleckse.
export function breakable(k: Kit, set: EyesSet) {
  const ice = set === "markt";
  return { whole: ice ? cone(k) : plate(k), pieces: Array.from({ length: 7 }, (_, i) => (ice ? blob(k, i) : shard(k, i))) };
}
function cone(k: Kit) {
  const g = new T.Group();
  k.tube(g, "#d9964a", 0, -0.12, 0, 0.03, 0.5, 0.17, 14);
  k.ball(g, "#ff7fb0", 0, 0.22, 0, 0.23);
  k.ball(g, cream, 0.03, 0.5, 0, 0.19);
  k.ball(g, "#d5182c", 0.03, 0.71, 0, 0.06);
  return k.batch(g);
}
function blob(k: Kit, i: number) {
  const g = new T.Group();
  if (i) k.ball(g, i % 2 ? "#ff7fb0" : cream, 0, 0, 0, 0.12 + (i % 3) * 0.03, 0.035, 0.1);
  else k.tube(g, "#d9964a", 0, 0.05, 0, 0.03, 0.42, 0.14, 14).rotation.z = 1.4;
  return k.batch(g);
}
// Der Ballon, der wegfliegt. Türkis und mit Schleife, damit ihn niemand mitzählt.
export function runaway(k: Kit) {
  const g = new T.Group();
  k.ball(g, "#17c3c9", 0, 0.5, 0, 0.46, 0.52, 0.46);
  k.tube(g, "#17c3c9", 0, -0.03, 0, 0.09, 0.09, 0.02);
  for (const s of [-1, 1]) k.ball(g, cream, s * 0.13, -0.1, 0.02, 0.14, 0.08, 0.05).rotation.z = s * 0.4;
  k.ball(g, "#ffffff", -0.18, 0.7, 0.36, 0.06, 0.1, 0.04);
  k.tube(g, cream, 0, -0.42, 0, 0.014, 0.6);
  return k.batch(g);
}
function plate(k: Kit) {
  const g = new T.Group();
  k.tube(g, "#f4f8ff", 0, 0, 0, 0.3, 0.06, 0.42, 28);
  k.tube(g, "#ff8a3c", 0, 0.034, 0, 0.37, 0.012, 0.37, 28);
  k.tube(g, "#f4f8ff", 0, 0.04, 0, 0.3, 0.012, 0.3, 28);
  return k.batch(g);
}
function shard(k: Kit, i: number) {
  const g = new T.Group();
  k.box(g, i % 2 ? "#ff8a3c" : "#f4f8ff", 0, 0, 0, 0.2, 0.05, 0.13 + (i % 3) * 0.04);
  return k.batch(g);
}

// Fahrtrichtung +x, Ursprung auf der Straße. Räder drehen sich einzeln.
export function buildVehicle(k: Kit, { kind, color }: EyesPass) {
  const root = new T.Group();
  const body = new T.Group();
  const c = paint[color];
  const glass = "#cfeaf7";
  const wheels: { x: number; r: number }[] = [];
  if (kind === "auto") {
    k.box(body, c, 0, 0.55, 0, 2.7, 0.52, 1.2, true);
    k.box(body, c, -0.1, 0.98, 0, 1.5, 0.55, 1.08, true);
    for (const x of [-0.46, 0.27]) k.box(body, glass, x, 0.98, 0.53, 0.58, 0.34, 0.05);
    k.ball(body, "#fff3b0", 1.32, 0.6, 0.4, 0.1);
    k.box(body, "#5b6472", 0, 0.34, 0, 2.76, 0.12, 1.22);
    wheels.push({ x: -0.8, r: 0.32 }, { x: 0.8, r: 0.32 });
  } else if (kind === "bus") {
    k.box(body, c, 0, 1.13, 0, 3.9, 1.6, 1.3, true);
    for (let i = 0; i < 5; i++) k.box(body, glass, -1.45 + i * 0.72, 1.38, 0.64, 0.56, 0.52, 0.05);
    k.box(body, ink, 0, 0.75, 0.65, 3.7, 0.07, 0.03);
    k.box(body, "#5b6472", 0, 0.36, 0, 3.8, 0.14, 1.26);
    k.ball(body, "#fff3b0", 1.93, 0.62, 0.42, 0.11);
    wheels.push({ x: -1.15, r: 0.36 }, { x: 1.15, r: 0.36 });
  } else if (kind === "traktor") {
    k.box(body, c, 0.5, 0.95, 0, 1.4, 0.55, 0.7, true);
    k.box(body, c, -0.55, 0.85, 0, 0.8, 0.5, 0.9, true);
    k.box(body, c, -0.55, 1.95, 0, 1, 0.1, 1, true);
    for (const x of [-0.95, -0.15]) k.box(body, ink, x, 1.45, 0.4, 0.07, 0.95, 0.07);
    k.tube(body, ink, 0.85, 1.45, 0, 0.06, 0.6);
    wheels.push({ x: -0.6, r: 0.62 }, { x: 0.85, r: 0.36 });
  } else if (kind === "roller") {
    // Motorroller: Heck, Trittbrett und Schild in der Farbe, die gemerkt werden soll.
    k.box(body, c, -0.62, 0.72, 0, 1.05, 0.5, 0.6, true);
    k.ball(body, c, -0.98, 0.68, 0, 0.32, 0.28, 0.3);
    k.box(body, c, 0.15, 0.42, 0, 1, 0.16, 0.56, true);
    k.box(body, c, 0.7, 0.86, 0, 0.18, 1, 0.66, true).rotation.z = 0.28;
    k.ball(body, c, 0.88, 0.52, 0, 0.34, 0.2, 0.24);
    k.box(body, ink, -0.6, 1.04, 0, 1, 0.16, 0.5, true);
    k.box(body, "#8d97a6", 0.55, 1.42, 0, 0.09, 0.24, 0.09);
    k.box(body, ink, 0.52, 1.52, 0, 0.1, 0.1, 0.8);
    k.ball(body, "#fff3b0", 0.68, 1.38, 0.05, 0.15);
    k.box(body, wood, -1.12, 1.25, 0, 0.5, 0.38, 0.5, true);
    wheels.push({ x: -0.75, r: 0.33 }, { x: 0.95, r: 0.33 });
  } else if (kind === "eiswagen") {
    k.box(body, c, -0.35, 1.15, 0, 2.2, 1.5, 1.3, true);
    k.box(body, c, 1.1, 0.8, 0, 0.95, 0.8, 1.2, true);
    k.box(body, glass, 1.12, 1.24, 0, 0.6, 0.5, 1.1, true);
    // Verkaufsluke mit Markise
    k.box(body, cream, -0.4, 1.28, 0.64, 1.3, 0.58, 0.05);
    k.box(body, ink, -0.4, 1.3, 0.66, 1.16, 0.44, 0.04);
    for (let i = 0; i < 6; i++) k.box(body, i % 2 ? "#ff7fb0" : "#ffffff", -0.94 + i * 0.216, 1.66, 0.76, 0.216, 0.06, 0.34).rotation.x = 0.45;
    k.box(body, "#5b6472", 0, 0.36, 0, 3, 0.14, 1.28);
    k.ball(body, "#fff3b0", 1.56, 0.72, 0.4, 0.1);
    // Riesenwaffel auf dem Dach
    k.tube(body, "#d9964a", -0.5, 2.12, 0, 0.05, 0.56, 0.28, 18);
    k.ball(body, "#ff9ec2", -0.5, 2.5, 0, 0.33, 0.28, 0.33);
    k.ball(body, cream, -0.45, 2.78, 0, 0.23, 0.2, 0.23);
    wheels.push({ x: -0.9, r: 0.35 }, { x: 0.95, r: 0.35 });
  } else {
    // Fahrrad mit dickem Rahmen, Korb und wehendem Wimpel, damit seine Farbe auch von Weitem lesbar ist.
    const bar = (x: number, y: number, length: number, turn: number) =>
      (k.box(body, c, x, y, 0, length, 0.16, 0.16, true).rotation.z = turn);
    bar(-0.35, 0.82, 0.95, 0.9);
    bar(0.3, 0.82, 0.95, 0.75);
    bar(0.05, 1.17, 1.05, 0.04);
    bar(-0.38, 0.52, 0.75, 0);
    bar(0.72, 0.85, 0.85, -1.25);
    k.box(body, ink, -0.6, 1.3, 0, 0.42, 0.1, 0.24, true);
    k.box(body, ink, 0.55, 1.42, 0, 0.1, 0.1, 0.7);
    k.box(body, c, 0.95, 1.25, 0, 0.5, 0.42, 0.56, true);
    k.tube(body, ink, -0.95, 1.35, 0, 0.02, 1.1);
    k.box(body, c, -1.22, 1.72, 0, 0.52, 0.32, 0.04);
    wheels.push({ x: -0.8, r: 0.5 }, { x: 0.85, r: 0.5 });
  }
  k.batch(body);
  root.add(body);
  const thin = kind === "fahrrad";
  const spin = wheels.map(({ x, r }) => {
    const w = new T.Group();
    k.tube(w, ink, 0, 0, 0, r, thin ? 0.1 : 0.24, r, 24).rotation.x = Math.PI / 2;
    k.tube(w, thin ? "#dfe9f2" : "#c9d2dc", 0, 0, 0.02, r * (thin ? 0.8 : 0.5), thin ? 0.1 : 0.24, r * (thin ? 0.8 : 0.5), 20).rotation.x = Math.PI / 2;
    for (let i = 0; i < 2; i++) k.box(w, thin ? ink : "#8c97a5", 0, 0, thin ? 0.08 : 0.15, r * 1.3, 0.05, 0.02).rotation.z = (i * Math.PI) / 2;
    k.batch(w);
    w.position.set(x, r, thin ? 0 : 0.55);
    root.add(w);
    return { w, r };
  });
  return {
    root,
    move(x: number, y: number, z: number, dir: 1 | -1, rolled: number) {
      root.position.set(x, y + 0.03 * Math.abs(Math.sin(rolled * 1.7)), z);
      // Gespiegelt statt gedreht: So bleibt die bemalte Seite vorn.
      root.scale.x = dir;
      for (const { w, r } of spin) w.rotation.z = -rolled / r;
    },
  };
}
