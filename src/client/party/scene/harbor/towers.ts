// Ebbe & Flut: die vier Hafen-Türme. Jede Stufe ist ein eigener Bau, alle vier Türme teilen sich die Geometrien. Sichtbar ist
// immer nur die gültige Stufe. Zahlt jemand ein, fliegen Münzen herüber, der Turm wächst mit einem Satz und die Fahne wechselt.
import * as T from "three";
import type { PartyView } from "../../../../shared/party.ts";
import { towerIds, towerSpots, type TowerId, type TowerLevel } from "../../../../shared/partyBoards/harbor.ts";
import { texture } from "../../../hunt/models.ts";
import { buildAt, clamp, smooth } from "../../motion.ts";
import { seatColor } from "../../parts.tsx";
import { builder, fade, hash, meshOf, wood, type Builder, type P3 } from "../craft.ts";
import type { StageFrame } from "../stage.ts";
import { door, frame, hipRoof, pane, ridge, slab, terracotta, timber } from "./facade.ts";
import { facing, rightward, towerBase, towerTurn } from "./layout.ts";
import { panels, span, wrap, type Looks, type Panels } from "./stone.ts";

const gold = "#ffc443",
  stucco = "#f3e6cb",
  stuccoLow = "#d3c09d",
  shutter = "#4d6f62";

// Alle Teile einer Stufe, nach Werkstoff getrennt. rock: einzelne Quader aus Naturstein
type Parts = { stone: Panels; plaster: Panels; roof: Panels; rock: Builder; toy: Builder; shiny: Builder; lit: Builder };
const parts = (): Parts => ({ stone: panels(), plaster: panels(), roof: panels(), rock: builder(), toy: builder(), shiny: builder(), lit: builder() });

/* Bauteile, alle quadratisch um die Mitte. h ist immer die halbe Breite. */

const across = Math.SQRT2;
const box = (p: Panels, [h0, y0]: readonly [number, number], [h1, y1]: readonly [number, number], scale: number, under: string, over = under) =>
  p.drum(0, 0, 4, [h0 * across, y0], [h1 * across, y1], scale, under, over);
// Dasselbe auf allen vier Seiten. Seite 0 trägt die Tür.
const around = (b: Builder, draw: (side: number) => void, sides: readonly number[] = [0, 1, 2, 3]) => {
  for (const side of sides) b.group([0, 0, 0], (side * Math.PI) / 2, 1, () => draw(side));
};

// Je Seite die linke und die rechte Ecke, von außen gesehen
const corners = [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]] as const;

const ground = 0.3; // Oberkante des Sockels
function base({ stone }: Parts) {
  const s = span.wall;
  box(stone, [towerBase, -0.05], [towerBase - 0.02, 0.15], s, "#a89d8a", "#efe6d6");
  box(stone, [towerBase - 0.02, 0.15], [0.9, 0.15], s, "#f6efe2");
  box(stone, [0.9, 0.15], [0.89, ground], s, "#a89d8a", "#efe6d6");
  box(stone, [0.89, ground], [0, ground], s, "#f6efe2");
}
// Unterbau aus Naturstein mit Eckquadern, Tür und kleinen Fenstern
function keep(p: Parts, h: number, top: number, glow: boolean) {
  box(p.stone, [h, ground], [h - 0.03, top], span.wall, "#d2c6b1", "#fffaf0");
  const count = Math.round((top - ground) / 0.27);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      for (let i = 0; i < count; i++) {
        const long = (i + (sx * sz > 0 ? 0 : 1)) % 2;
        const [w, d] = long ? [0.4, 0.24] : [0.24, 0.4];
        const inner = h - 0.015 * (i / count) + 0.03;
        p.rock.box(i % 3 ? "#f2e9d9" : "#dcd0bb", [w, 0.25, d], { at: [sx * (inner - w / 2), ground + (i + 0.5) * ((top - ground) / count), sz * (inner - d / 2)] });
      }
  around(p.toy, () => door(p.toy, 0, ground, h - 0.03, "#7a4b2a", 0.4, 0.62), [0]);
  for (const side of [1, 2, 3]) {
    const turn = (side * Math.PI) / 2;
    p.lit.group([0, 0, 0], turn, 1, () => p.toy.group([0, 0, 0], turn, 1, () => pane(p.toy, p.lit, 0, ground + 0.72, h - 0.02, { w: 0.24, h: 0.36, glow, frame: "#d3c8b4" })));
  }
}
// Umlaufendes Gesims
const course = ({ rock }: Parts, h: number, y: number, high = 0.11, tone = "#f6efe2") =>
  around(rock, () => slab(rock, tone, [2 * h, high, 0.14], [0, y, h - 0.07]));
// Verputztes Geschoss mit Fensterläden
function storey(p: Parts, h: number, y0: number, y1: number, glow: boolean, beams = false) {
  box(p.plaster, [h, y0], [h, y1], span.plaster, stuccoLow, stucco);
  for (const side of [0, 1, 2, 3]) {
    const turn = (side * Math.PI) / 2;
    p.lit.group([0, 0, 0], turn, 1, () =>
      p.toy.group([0, 0, 0], turn, 1, () => {
        if (beams) frame(p.toy, 2 * h + 0.02, y0, y1, h);
        else for (const s of [-1, 1]) slab(p.toy, timber, [0.08, y1 - y0, 0.05], [s * (h - 0.035), (y0 + y1) / 2, h]);
        pane(p.toy, p.lit, 0, (y0 + y1) / 2 + 0.02, h, { w: 0.26, h: Math.min(0.42, (y1 - y0) * 0.52), glow, shutter: beams ? undefined : shutter });
      }),
    );
  }
}
// Spitzes Ziegeldach mit Balkenkranz, unten etwas flacher als oben
function hat(p: Parts, h: number, y: number, high: number, knob = true) {
  around(p.toy, () => {
    slab(p.toy, timber, [2 * h - 0.06, 0.08, 0.1], [0, y, h - 0.1]);
    for (let i = 0; i < 5; i++) slab(p.toy, wood.deep, [0.055, 0.06, 0.24], [(i - 2) * h * 0.42, y - 0.05, h - 0.18]);
  });
  const put = (x: number, py: number, z: number): P3 => [x, py, z];
  const mid = h * 0.6,
    knee = y + 0.05 + high * 0.3;
  for (const [x0, z0, x1, z1] of corners)
    p.roof.slope([[x0 * h, y + 0.05, z0 * h], [x1 * h, y + 0.05, z1 * h], [x1 * mid, knee, z1 * mid], [x0 * mid, knee, z0 * mid]], span.roof, "#d8b6a2", "#f4e4da");
  hipRoof(p.roof, p.toy, put, mid, mid, knee, high * 0.7);
  for (const [sx, sz] of corners) ridge(p.toy, [sx * h, y + 0.06, sz * h], [sx * mid, knee + 0.01, sz * mid], 0.05);
  if (knob) p.toy.ball(terracotta, 0.075, { at: [0, y + 0.07 + high, 0] });
}
// Umlaufende Holz-Galerie auf Streben
function gallery({ toy }: Parts, inner: number, h: number, y: number) {
  slab(toy, wood.mid, [2 * h, 0.07, 2 * h], [0, y, 0]);
  around(toy, () => {
    for (let i = 0; i < 9; i++) slab(toy, i % 2 ? wood.light : "#b67a3e", [(2 * h) / 9 - 0.012, 0.02, h - inner + 0.04], [((i - 4) * 2 * h) / 9, y + 0.045, (h + inner) / 2]);
    slab(toy, wood.dark, [2 * h, 0.09, 0.06], [0, y - 0.02, h - 0.01]);
    for (const s of [-1, 1]) toy.rope(timber, [[s * inner * 0.86, y - 0.42, inner - 0.02], [s * h * 0.86, y - 0.05, h - 0.06]], 0.034, 1);
    for (let i = 0; i < 6; i++) slab(toy, i % 5 ? wood.mid : timber, i % 5 ? [0.035, 0.3, 0.035] : [0.065, 0.42, 0.065], [((i - 2.5) * 2 * (h - 0.035)) / 5, y + (i % 5 ? 0.2 : 0.25), h - 0.035]);
    slab(toy, timber, [2 * h, 0.045, 0.055], [0, y + 0.37, h - 0.035]);
    slab(toy, wood.mid, [2 * h, 0.03, 0.03], [0, y + 0.2, h - 0.035]);
  });
}
// Zinnenkranz auf vorkragenden Steinen
function battlement(p: Parts, inner: number, h: number, y: number) {
  const { rock, stone } = p;
  around(rock, () => {
    for (let i = 0; i < 5; i++) slab(rock, "#d5c9b4", [0.14, 0.2, h - inner + 0.06], [(i - 2) * inner * 0.45, y - 0.16, (h + inner) / 2 - 0.04]);
    for (let i = 0; i < 4; i++) rock.box("#f2e9d9", [0.3, 0.24, 0.15], { at: [((i - 1.5) * 2 * (h - 0.15)) / 3, y + 0.32, h - 0.075] });
  });
  box(stone, [h, y - 0.08], [h, y + 0.22], span.wall, "#d8ccb7", "#fffaf0");
  box(stone, [h, y + 0.22], [0, y + 0.22], span.wall, "#efe6d6");
}

const plans: Record<TowerLevel, (p: Parts) => void> = {
  // Noch frei: ein fertiger, einstöckiger Steinturm mit Zinnen und leerem Fahnenmast
  0(p) {
    base(p);
    keep(p, 0.82, 1.72, false);
    battlement(p, 0.8, 0.9, 1.84);
    const { toy } = p;
    toy.tube(fade(wood.dark, "#f1e2c4", -0.4, 0.4), 0.034, 0.024, 1.0, { at: [0, 2.52, 0] }, 9);
    toy.ball("#f1e2c4", 0.055, { at: [0, 3.05, 0] });
    toy.rope("#e8d9b8", [[0.02, 3.0, 0], [0.13, 2.6, 0.02], [0.05, 2.2, 0]], 0.009, 8);
    slab(toy, wood.mid, [0.34, 0.09, 0.34], [0, 2.09, 0]);
  },
  // Zweites Geschoss mit Läden und spitzem Ziegeldach
  1(p) {
    base(p);
    keep(p, 0.82, 1.58, false);
    course(p, 0.87, 1.62);
    storey(p, 0.76, 1.66, 2.46, false);
    hat(p, 1.0, 2.5, 1.0);
  },
  // Drei Geschosse, umlaufende Galerie und Fachwerk unter dem Dach, die Fenster leuchten warm
  2(p) {
    base(p);
    keep(p, 0.84, 1.5, true);
    course(p, 0.88, 1.54);
    storey(p, 0.76, 1.58, 2.3, true);
    gallery(p, 0.76, 1.04, 2.38);
    storey(p, 0.64, 2.42, 3.12, true, true);
    hat(p, 0.94, 3.16, 0.92);
  },
  // Prachtturm: Zinnenkranz, Erker, goldene Dachkrone und darüber die Laterne für die Schatztruhe
  3(p) {
    base(p);
    keep(p, 0.88, 1.54, true);
    course(p, 0.93, 1.58);
    storey(p, 0.8, 1.62, 2.36, true);
    battlement(p, 0.8, 1.06, 2.5);
    storey(p, 0.62, 2.7, 3.24, true, true);
    const { shiny, toy, roof, plaster, lit } = p;
    // Erker auf beiden sichtbaren Seiten
    for (const side of [0, 1, 3]) {
      const turn = (side * Math.PI) / 2;
      lit.group([0, 0, 0], turn, 1, () =>
        toy.group([0, 0, 0], turn, 1, () => {
          slab(toy, stucco, [0.62, 0.62, 0.3], [0, 2.02, 0.92]);
          for (const s of [-1, 1]) {
            slab(toy, timber, [0.06, 0.62, 0.05], [s * 0.29, 2.02, 1.06]);
            toy.rope(timber, [[s * 0.22, 1.5, 0.82], [s * 0.26, 1.72, 1.02]], 0.035, 1);
          }
          slab(toy, timber, [0.7, 0.06, 0.38], [0, 1.71, 0.92]);
          pane(toy, lit, 0, 2.04, 1.07, { w: 0.34, h: 0.36, glow: true });
          slab(toy, terracotta, [0.76, 0.05, 0.42], [0, 2.38, 0.95], [0.34, 0, 0]);
        }),
      );
    }
    // Goldbänder und Krone
    for (const [h, y] of [[0.95, 1.67], [1.08, 2.7], [0.76, 3.28]] as const) around(shiny, () => slab(shiny, gold, [2 * h, 0.065, 0.06], [0, y, h - 0.03]));
    const h = 0.74,
      mid = 0.24;
    for (const [x0, z0, x1, z1] of corners)
      roof.slope([[x0 * h, 3.32, z0 * h], [x1 * h, 3.32, z1 * h], [x1 * mid, 3.8, z1 * mid], [x0 * mid, 3.8, z0 * mid]], span.roof, "#d8b6a2", "#ffffff");
    for (const [sx, sz] of corners) {
      shiny.rope(gold, [[sx * h, 3.34, sz * h], [sx * mid, 3.81, sz * mid]], 0.04, 1);
      shiny.tube(gold, 0.1, 0.01, 0.3, { at: [sx * (h - 0.03), 3.48, sz * (h - 0.03)] }, 6);
      shiny.ball("#fff0b8", 0.045, { at: [sx * (h - 0.03), 3.65, sz * (h - 0.03)] });
      shiny.tube(gold, 0.022, 0.022, 0.42, { at: [sx * 0.17, 4.05, sz * 0.17] }, 6);
    }
    around(shiny, () => {
      shiny.tube(gold, 0.08, 0.01, 0.22, { at: [0, 3.44, 0.71] }, 6);
      shiny.ball("#fff0b8", 0.035, { at: [0, 3.57, 0.71] });
    });
    slab(shiny, gold, [0.56, 0.07, 0.56], [0, 3.83, 0]);
    slab(shiny, gold, [0.48, 0.05, 0.48], [0, 4.27, 0]);
    shiny.tube(gold, 0.27, 0.02, 0.26, { at: [0, 4.42, 0], turn: [0, Math.PI / 4, 0] }, 4);
    shiny.ball(gold, 0.055, { at: [0, 4.57, 0] });
    for (const sx of [-1, 1]) toy.ball("#3f7a3c", 0.14, { at: [sx * 0.52, 0.42, 0.97], scale: [1, 1.15, 1] }); // Buchskugeln neben der Tür
    box(plaster, [0.3, 3.7], [0.28, 3.82], span.plaster, stuccoLow);
  },
};
const lanternY = 4.05;

// Fahnenmast je Stufe: Fuß und Länge. Auf dem Prachtturm steht der Mast an der im Bild rechten Ecke, oben sitzt dort die Laterne.
// Schild: Höhe und wie weit rechts von der Turmmitte es beginnt. So liegt es vor Wasser oder Hauswand und nie vor einem Feld.
type Spot = readonly [y: number, right: number];
const masts: Record<TowerLevel, { at: P3; tall: number; sign: Spot }> = {
  0: { at: [0, 2, 0], tall: 1, sign: [3.35, -1.4] },
  1: { at: [0, 3.5, 0], tall: 0.95, sign: [4.9, 1.1] },
  2: { at: [0, 4.05, 0], tall: 0.95, sign: [5.0, 1.2] },
  3: { at: [0.9, 2.6, -0.9], tall: 1.75, sign: [5.05, 0.35] },
};
const beside: Spot = [2.4, 1.6]; // A und B stehen hinten: Über ihnen beginnt das Banner, neben ihnen sind nur Fassaden.

/* Fahne */

const cloth = { long: 1.05, high: 0.6 } as const;
function createCloth() {
  const g = new T.PlaneGeometry(cloth.long, cloth.high, 14, 3).translate(cloth.long / 2, -cloth.high / 2, 0);
  const at = g.attributes.position;
  const rest = Float32Array.from(at.array);
  return {
    geometry: g,
    wave(t: number) {
      for (let i = 0; i < at.count; i++) {
        const x = rest[i * 3],
          y = rest[i * 3 + 1];
        const s = x / cloth.long;
        at.setXYZ(i, x * (1 - 0.05 * s), y - 0.07 * s * s, 0.13 * s * Math.sin(7 * s - t * 5.4) + 0.04 * s * Math.sin(13 * s - t * 8 + y * 4));
      }
      at.needsUpdate = true;
      g.computeVertexNormals();
    },
  };
}

/* Zusammenbau */

const flakes = 22,
  purse = 8;

type Tower = {
  id: TowerId;
  root: T.Group;
  body: T.Group;
  levels: T.Group[];
  flag: T.Group;
  mast: T.Mesh;
  sheet: T.Mesh;
  banners: T.Group;
  ring: T.Mesh;
  paint: T.MeshStandardMaterial;
  shown?: number;
  sign: T.Vector3;
};

export function createTowers(looks: Looks, toyLook: T.Material, goldLook: T.Material) {
  const root = new T.Group();
  const litLook = new T.MeshBasicMaterial({ color: "#ffd98c", toneMapped: false }),
    ropeLook = new T.MeshStandardMaterial({ color: "#fff3da", roughness: 0.6 });
  const shapes = ([0, 1, 2, 3] as const).map((level) => {
    const p = parts();
    plans[level](p);
    return { stone: p.stone.build(), rock: wrap(p.rock.build()), plaster: p.plaster.build(), roof: p.roof.build(), toy: p.toy.build(), shiny: p.shiny.build(), lit: p.lit.build() };
  });
  const flagCloth = createCloth();
  const bannerShape = new T.Shape([[-0.15, 0], [0.15, 0], [0.15, -0.46], [0, -0.36], [-0.15, -0.46]].map(([x, y]) => new T.Vector2(x, y)));
  const bannerCloth = new T.ExtrudeGeometry(bannerShape, { depth: 0.02, bevelEnabled: false }),
    poleShape = new T.CylinderGeometry(0.022, 0.03, 1, 8).translate(0, 0.5, 0),
    ringShape = new T.TorusGeometry(0.95 * across, 0.04, 8, 4).rotateZ(Math.PI / 4).rotateX(Math.PI / 2);
  // Schatztruhe in der Laterne des Prachtturms
  const chestWood = new T.MeshStandardMaterial({ color: "#8a4f22", roughness: 0.6, emissive: "#5a2a06", emissiveIntensity: 0.5 }),
    chestGold = new T.MeshStandardMaterial({ color: "#ffca45", roughness: 0.25, metalness: 0.5, emissive: "#c47800", emissiveIntensity: 0.6 });
  const chestBox = new T.BoxGeometry(0.3, 0.13, 0.2),
    chestLid = new T.CylinderGeometry(0.1, 0.1, 0.3, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
    chestBand = new T.BoxGeometry(0.035, 0.15, 0.22),
    chestHoop = new T.TorusGeometry(0.102, 0.016, 8, 16, Math.PI).rotateY(Math.PI / 2),
    chestLock = new T.BoxGeometry(0.055, 0.065, 0.02);
  function chest() {
    const g = new T.Group();
    const bit = (shape: T.BufferGeometry, look: T.Material, x: number, y: number, z = 0) => {
      const mesh = new T.Mesh(shape, look);
      mesh.position.set(x, y, z);
      g.add(mesh);
    };
    bit(chestBox, chestWood, 0, -0.065);
    bit(chestLid, chestWood, 0, 0);
    for (const x of [-0.09, 0.09]) {
      bit(chestBand, chestGold, x, -0.065);
      bit(chestHoop, chestGold, x, 0);
    }
    bit(chestLock, chestGold, 0, -0.012, 0.108);
    return g;
  }
  const soft = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, tone] of [[0, "#ffe7a6"], [0.35, "#ffc65a77"], [1, "#ffae3000"]] as const) g.addColorStop(at, tone);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const goal = new T.Vector3();
  const add = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false } as const;
  const haloLook = new T.SpriteMaterial({ map: soft, opacity: 0.55, ...add });

  function signAt(id: TowerId, level: TowerLevel, out = new T.Vector3()) {
    const [y, right] = id === "A" || id === "B" ? beside : masts[level].sign;
    return out.set(towerSpots[id].x + rightward[0] * right, y, towerSpots[id].z + rightward[1] * right);
  }
  const towers: Tower[] = towerIds.map((id) => {
    const { x, z } = towerSpots[id];
    const spot = new T.Group(),
      body = new T.Group();
    spot.position.set(x, 0, z);
    const levels = shapes.map((shape, level) => {
      const g = new T.Group();
      for (const [geometry, material] of [[shape.stone, looks.wall], [shape.rock, looks.wall], [shape.plaster, looks.plaster], [shape.roof, looks.roof], [shape.toy, toyLook], [shape.shiny, goldLook]] as const)
        if (geometry.attributes.position.count) g.add(meshOf(geometry, material));
      if (shape.lit.attributes.position.count) g.add(new T.Mesh(shape.lit, litLook));
      if (level === 3) {
        const treasure = chest(),
          halo = new T.Sprite(haloLook);
        treasure.position.y = halo.position.y = lanternY;
        halo.scale.setScalar(1.2);
        g.add(treasure, halo);
      }
      g.visible = false;
      g.rotation.y = towerTurn[id];
      body.add(g);
      return g;
    });
    const paint = new T.MeshStandardMaterial({ roughness: 0.7, side: T.DoubleSide, emissiveIntensity: 0 });
    const flag = new T.Group();
    const sheet = meshOf(flagCloth.geometry, paint);
    const mast = meshOf(poleShape, ropeLook);
    flag.add(mast, sheet);
    flag.rotation.y = facing; // Das Tuch weht im Bild nach rechts.
    // Behänge auf den beiden Seiten, die zur Kamera zeigen, links und rechts von Tür oder Fenster
    const banners = new T.Group();
    for (const turn of [0, Math.PI / 2])
      for (const s of [-1, 1]) {
        const hung = meshOf(bannerCloth, paint);
        hung.position.set(Math.sin(turn) * 0.9 + s * 0.52 * Math.cos(turn), 1.5, Math.cos(turn) * 0.9 - s * 0.52 * Math.sin(turn));
        hung.rotation.y = turn;
        hung.scale.set(0.82, 1.5, 1);
        banners.add(hung);
      }
    const ring = meshOf(ringShape, paint);
    ring.position.y = 0.17; // farbiger Reif um den Sockel, auch von oben gut zu sehen
    body.add(flag, banners, ring);
    spot.add(body);
    root.add(spot);
    return { id, root: spot, body, levels, flag, mast, sheet, banners, ring, paint, sign: signAt(id, 0) };
  });

  // Münzen und Glitzer gibt es nur einmal: Es zahlt immer nur eine Person.
  const coinShape = new T.CylinderGeometry(0.13, 0.13, 0.045, 18);
  const coins = Array.from({ length: purse }, () => {
    const mesh = meshOf(coinShape, goldLook);
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  });
  // `goldLook` erwartet Farben je Ecke.
  coinShape.setAttribute("color", new T.BufferAttribute(new Float32Array(coinShape.attributes.position.count * 3).fill(0).map((_, i) => [1, 0.58, 0.07][i % 3]), 3));
  const star = texture(64, (c) => {
    c.fillStyle = "#ffffff";
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI,
        r = i % 2 ? 7 : 30;
      c.lineTo(32 + Math.sin(a) * r, 32 + Math.cos(a) * r);
    }
    c.fill();
  });
  const goldDust = new T.SpriteMaterial({ map: star, color: "#ffe08a", ...add }),
    ownDust = new T.SpriteMaterial({ map: star, ...add });
  const dust = Array.from({ length: flakes }, (_, i) => {
    const s = new T.Sprite(i % 2 ? goldDust : ownDust);
    s.visible = false;
    root.add(s);
    return s;
  });

  function place(tower: Tower, level: TowerLevel, owner?: number) {
    tower.levels.forEach((g, i) => (g.visible = i === level));
    // Unter 10 Münzen ist der Turm noch frei und trägt keine Farbe.
    const flown = level > 0 && owner !== undefined;
    tower.flag.visible = tower.banners.visible = tower.ring.visible = flown;
    const { at, tall } = masts[level];
    tower.flag.position.set(...at);
    tower.mast.scale.y = tall;
    tower.sheet.position.set(0.02, tall - 0.04, 0);
    if (flown && tower.shown !== owner) {
      tower.shown = owner;
      tower.paint.color.set(seatColor(owner));
      tower.paint.emissive.set(seatColor(owner));
    }
  }

  return {
    signs: towers.map(({ id, sign }) => ({ key: id, at: sign })),
    root,
    update(game: PartyView, { t, dt, since, moving, guests }: StageFrame) {
      if (game.board.id !== "harbor") return;
      flagCloth.wave(moving ? t : 0.6);
      const change = moving && game.phase === "tower" && game.effect?.kind === "tower" ? game.effect : undefined;
      // Sabotage: Der Turm erbebt und fällt danach auf seinen neuen Stand.
      const raid = moving && game.phase === "field" && game.effect?.kind === "raid" && !game.effect.blocked ? game.effect : undefined;
      for (const tower of towers) {
        const state = game.board.towers.find((s) => s.id === tower.id)!;
        const own = [change, raid].find((e) => e?.tower === tower.id);
        const early = !!own && since < buildAt;
        const level = early ? own.was : state.level;
        place(tower, level, early && own.taken ? own.from : state.owner);
        // Wächst eine Stufe, schießt der Turm aus dem Sockel und federt nach. Sonst zuckt er nur kurz.
        const k = own && !early ? clamp((since - buildAt) / 620) : 1;
        const spring = k < 1 ? Math.exp(-5 * k) * Math.cos(k * 15) : 0;
        const grew = !!own && (own.level > own.was || own === raid);
        tower.body.scale.set(1 + (grew ? 0.12 : 0.035) * spring, 1 - (grew ? 0.42 : 0.07) * spring, 1 + (grew ? 0.12 : 0.035) * spring);
        const swap = own?.taken && !early ? smooth((since - buildAt) / 480) : 1;
        tower.flag.scale.set(0.05 + 0.95 * swap, 1, 1);
        tower.paint.emissiveIntensity = own && !early ? 0.1 + 0.9 * (1 - k) : 0.1;
        tower.sign.lerp(signAt(tower.id, level, goal), moving && dt ? 1 - Math.exp(-dt * 8) : 1);
      }

      const spot = change && towerSpots[change.tower];
      const payer = change && guests[game.seats.findIndex((s) => s.seat === change.seat)];
      const count = change ? Math.min(purse, (change.amount / 5) * 2) : 0;
      coins.forEach((mesh, i) => {
        const s = (since - i * 45) / 420;
        mesh.visible = !!spot && !!payer && i < count && s > 0 && s < 1;
        if (!mesh.visible || !spot || !payer || !change) return;
        // Vom Geldbeutel im Bogen durch die Tür
        const turn = towerTurn[change.tower];
        const doorX = spot.x + 0.8 * Math.sin(turn),
          doorZ = spot.z + 0.8 * Math.cos(turn);
        mesh.position.set(payer.x + (doorX - payer.x) * s, payer.y + 0.8 - 0.2 * s + 1.5 * s * (1 - s), payer.z + (doorZ - payer.z) * s);
        mesh.rotation.set(s * 9 + i, i, 0);
      });
      if (change) ownDust.color.set(seatColor(change.seat));
      const strong = !!change && (change.taken || change.level > change.was);
      dust.forEach((s, i) => {
        const age = (since - buildAt - 300 * hash(i)) / 850;
        s.visible = !!spot && age > 0 && age < 1 && (strong || i < flakes / 3);
        if (!s.visible || !spot || !change) return;
        const a = i * 2.4,
          r = 1.1 + 0.6 * hash(i + 3) * smooth(age);
        s.position.set(spot.x + Math.sin(a) * r, 0.5 + masts[change.level].at[1] * 0.75 * hash(i + 7) + 1.5 * age, spot.z + Math.cos(a) * r);
        s.scale.setScalar((strong ? 0.34 : 0.22) * Math.sin(Math.PI * age));
      });
    },
  };
}
