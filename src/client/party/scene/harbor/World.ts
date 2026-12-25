// Ebbe & Flut: setzt den Schatz-Hafen zusammen (Spec 4.1). Maße, Kai, Türme, Häuser und Beiwerk liegen in eigenen Dateien, hier
// steht nur, was wo steht. Alles prozedural und bei jedem Aufbau gleich. Die Kamera schaut aus Südosten schräg auf den Kai:
// Hohes steht deshalb nur im Westen und Norden, auf der Süd- und Ostseite bleibt alles kniehoch.
import * as T from "three";
import type { PartyView } from "../../../../shared/party.ts";
import { harbor, towerAt, towerIds, towerSpots, type TowerId } from "../../../../shared/partyBoards/harbor.ts";
import { clamp } from "../../motion.ts";
import { builder, hash, meshOf } from "../craft.ts";
import { createFields, marksOf, type Plates } from "../fields.ts";
import { buildJetty } from "../jetty.ts";
import { createLight, riviera } from "../light.ts";
import { bush, createPalms, flower, type Palm } from "../nature.ts";
import type { CreateStage, Eye } from "../stage.ts";
import { buildShop, crate, createBadges, type StandAt } from "../stalls.ts";
import { createWater, type SeaLook } from "../water.ts";
import * as build from "./buildings.ts";
import { buildHouse, type House } from "./houses.ts";
import { at, facing, fields, heightAt, plateR, rightward, sea, view } from "./layout.ts";
import { createQuay } from "./quay.ts";
import { createLooks, panels, wrap } from "./stone.ts";
import { createSeabed } from "./terrain.ts";
import { createTowers } from "./towers.ts";

// Tiefes Mittelmeer: nur ein schmaler heller Schimmer an den Mauern, sonst Petrol und sattes Blau
const mediterranean: SeaLook = {
  edge: "#8cc4c0",
  shoal: "#4699ac",
  mid: "#267a9c",
  blue: "#1b6189",
  deep: "#124a72",
  glint: "#fff0cc",
  haze: "#5aa3c4",
};
// Felder: schmaler cremefarbener Rand, satte, etwas gedämpfte Farben wie glasierte Kacheln im Pflaster
const plates: Plates = {
  size: plateR / 0.9,
  rim: 0.115,
  turn: facing,
  arrow: 0.66,
  tones: { blue: "#2b69b8", red: "#cb443a", event: "#2f8d50", shop: "#e0821f", steal: "#6c43ab", versus: "#bd3a7d", tower: "#d9981c" },
};

// Die Buden stehen auf Vorsprüngen direkt am Becken und zeigen ihre Auslage der Kamera.
const shops: readonly StandAt[] = [[5.3, 0.42, 1.25], [-5.0, -0.5, 0.3]];
const dens: readonly StandAt[] = [[5.3, -3.6, 0.75], [-5.35, 2.68, 0.3]];

/* Zwei Häuserzeilen: im Westen hinten links, im Norden hinten rechts, dazwischen ein Eckhaus */

const east = Math.PI / 2;
const terra = "#cd7850",
  cream = "#f0e1c2",
  ochre = "#deab5c",
  coral = "#d98a76",
  peach = "#e7b690",
  sand = "#e8cf9e";
const blue = "#41719a",
  green = "#4c7d5a",
  teal = "#3b7b80";
const houses: readonly House[] = [
  { x: -10.1, z: 2.7, turn: east, w: 2.0, d: 2.1, floors: 2, wall: ochre, shutter: green, shade: "#c8503c" },
  { x: -10.35, z: 0.55, turn: east, w: 2.3, d: 2.3, floors: 3, wall: cream, shutter: blue, porch: true },
  { x: -9.95, z: -1.6, turn: east, w: 2.0, d: 2.4, floors: 2, wall: coral, shutter: teal, roof: "hip", bloom: true },
  { x: -10.3, z: -3.75, turn: east, w: 2.3, d: 2.2, floors: 3, wall: terra, shutter: green, shade: "#3d7690" },
  { x: -10.05, z: -5.9, turn: east, w: 2.0, d: 2.3, floors: 2, wall: sand, shutter: blue },
  { x: -9.15, z: -8.05, turn: east / 2, w: 2.3, d: 2.0, floors: 2, wall: peach, shutter: teal, roof: "hip", porch: true },
  { x: -3.0, z: -10.0, turn: 0, w: 2.2, d: 2.1, floors: 3, wall: coral, shutter: green, porch: true },
  { x: -0.95, z: -9.75, turn: 0, w: 1.9, d: 2.3, floors: 2, wall: cream, shutter: teal, shade: "#c8503c", bloom: true },
  { x: 1.2, z: -10.05, turn: 0, w: 2.4, d: 2.1, floors: 3, wall: ochre, shutter: blue, porch: true },
  { x: 3.4, z: -9.8, turn: 0, w: 2.0, d: 2.3, floors: 2, wall: terra, shutter: green, roof: "hip", shade: "#3d7690" },
  { x: 8.55, z: -10.0, turn: 0, w: 2.3, d: 2.1, floors: 3, wall: sand, shutter: green, porch: true, shade: "#c8503c" },
  { x: 10.8, z: -9.7, turn: 0, w: 2.1, d: 2.3, floors: 2, wall: coral, shutter: blue, roof: "hip" },
];
const cypresses = [[-7.75, -10.6, 2.7], [-7.1, -11.0, 2.1], [7.15, -11.6, 2.5], [-11.9, 4.25, 2.0]] as const;
const palms: readonly Palm[] = [
  [-12.2, 6.75, 2.5, -0.4, 0.15, 0.95],
  [11.75, -8.45, 2.3, 0.4, 0.1, 0.9],
  [-4.55, -10.9, 2.9, -0.2, -0.1, 0.8],
];
const lanterns = [[-8.75, 1.75], [-8.75, -3.75], [-3.9, -7.95], [2.6, -7.95], [8.9, -8.35], [-8.8, 7.75], [-4.75, 4.6]] as const;
const benches = [[9.1, -5.75, -east], [9.1, -1.55, -east], [-9.15, -0.5, east], [0.1, -8.9, 0]] as const;
const reefs = [[-13.9, 8.0, 0.3], [10.25, 7.95, 0.28], [13.1, -6.9, 0.3], [-6.6, 9.35, 0.2]] as const;
const moorings: readonly build.Mooring[] = [
  { x: -5.35, z: 10.15, turn: 0.12, look: { long: 2.5, beam: 0.95, hull: "#8a5a34", stripe: "#f2e6cc", inside: "#b98a55", sail: "#e9d9b8" } },
  { x: -2.1, z: 10.3, turn: -0.18, look: { long: 1.95, beam: 0.8, hull: "#e0ab3a", stripe: "#f6ead0", inside: "#c99a5c" } },
  { x: 11.75, z: 0.45, turn: east - 0.1, look: { long: 2.4, beam: 0.92, hull: "#f1e6d0", stripe: "#a8452f", inside: "#b98a55", sail: "#cf6a48" } },
  { x: 11.5, z: -3.05, turn: east + 0.12, look: { long: 1.95, beam: 0.82, hull: "#4c9aa6", stripe: "#f2e6cc", inside: "#c99a5c" } },
  { x: 4.55, z: -1.72, turn: 1.75, look: { long: 1.9, beam: 0.78, hull: "#3a78a8", stripe: "#f2e6cc", inside: "#c99a5c" } },
];
const jetties = [
  [-3.6, 8.5, 0, 2.75, 1.15], // am Start
  [9.6, 1.85, east, 2.7, 1.0],
  [9.6, -4.3, east, 2.5, 0.9],
] as const;

const near = (x: number, y: number, z: number, d: number): Eye => ({ x: clamp(x, -7, 6.5), y, z: clamp(z, -6, 5.5), d });
// Turm und Feld davor zusammen im Bild, mit Luft nach oben für Fahne und Schild
function visit(id: TowerId, d: number): Eye {
  const { node, x, z } = towerSpots[id];
  return { x: (x + at(node).x) / 2 + rightward[0] * 0.5, y: 2.6, z: (z + at(node).z) / 2 + rightward[1] * 0.5, d };
}

export const createStage: CreateStage = (renderer, scene, sharp) => {
  const light = createLight(renderer, scene, riviera);
  const root = new T.Group();
  const toy = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
    metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.55, emissive: "#c46a00", emissiveIntensity: 0.16 }),
    glow = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const looks = createLooks(sharp);
  const b = builder(heightAt),
    lit = builder(heightAt),
    blocks = builder(heightAt); // alles aus Naturstein, bekommt die Mauertextur
  const roofs = panels(),
    plaster = panels();

  build.buildPiers(b);
  for (const [i, [x, z, turn]] of shops.entries()) buildShop(b, x, z, turn, i ? "#3d7690" : "#d99a34");
  for (const [x, z, turn] of dens) build.buildSmuggler(b, x, z, turn);
  for (const house of houses) buildHouse({ toy: b, lit, plaster, roofs }, house);
  build.bunting(b, [-1.9, 2.3, -9.65], [0.05, 2.15, -9.65], 0.14);
  build.bunting(b, [4.45, 1.9, -9.6], [2.6, 1.56, -7.95], 0.16);
  build.bunting(b, [-9.9, 2.2, 1.65], [-8.75, 1.56, 1.75], 0.08);
  for (const [x, z, tall] of cypresses) build.cypress(b, x, z, tall, x * 1.7);
  const forest = createPalms(b, palms);
  for (const [x, z, turn, long, wide] of jetties) buildJetty(b, x, z, turn, long, wide, -0.3);

  // Ketten an der Wasserkante, mit Lücken an Treppe und Stegen. Im Norden und Westen des Beckens gibt es keine, dort lägen Felder dahinter.
  build.chain(b, [[-11.7, 8.22], [-4.45, 8.22]]);
  build.chain(b, [[-2.75, 8.22], [2.3, 8.22]]);
  build.chain(b, [[4.95, 8.22], [8.28, 8.22], [9.32, 7.18], [9.32, 2.65]]);
  build.chain(b, [[9.32, 1.05], [9.32, -3.55]]);
  build.chain(b, [[9.32, -5.05], [9.32, -7.6]]);
  build.chain(b, [[-5.0, 5.58], [-2.95, 5.58]]);
  build.chain(b, [[-0.35, 5.58], [0.35, 5.58]], 0.7);
  build.chain(b, [[6.48, -0.85], [6.48, -2.55]], 0.85);
  for (const [x, z, turn] of [[-7.4, 8.6, 0], [0.9, 8.6, 0], [6.6, 8.6, 0], [9.7, 4.6, east], [9.7, -0.9, east], [9.7, -6.6, east], [-1.0, -5.2, 0], [2.9, -5.2, 0], [-4.1, 1.05, east]] as const) build.fender(b, x, z, turn);
  for (const [x, z, turn] of benches) build.bench(b, x, z, turn);

  // Festmacher zu den Booten
  build.bollard(b, -5.0, 8.12, 21, [-5.2, sea + 0.4, 9.0]);
  build.bollard(b, -2.35, 8.12, 22, [-2.25, sea + 0.36, 9.4]);
  build.bollard(b, 9.22, 0.65, 23, [10.6, sea + 0.4, 0.55]);
  build.bollard(b, 9.22, -2.95, 24, [10.6, sea + 0.36, -2.95]);
  for (const [x, z, r] of [[-5.6, 7.95, 0.18], [8.95, 0.1, 0.17], [7.9, 7.75, 0.17], [-6.45, -5.55, 0.15], [-12.3, 5.2, 0.2]] as const) build.coil(b, x, z, r);
  for (const [x, z] of lanterns) build.lantern(b, lit, x, z, 1.6);

  // Kisten, Fässer und Netze: an den Häusern und neben den Buden, vorn nur flach an der Kante
  build.goods(b, -11.55, 7.55, 0.3);
  build.goods(b, 7.35, -8.75, -0.3);
  build.goods(b, -7.35, -8.35, 0.5);
  build.goods(b, 4.95, 1.98, 0.2);
  crate(b, 0.95, 0, 8.0, 0.95, 0.2, "#e08a2e");
  crate(b, 6.1, 0, 7.98, 0.9, -0.15);
  crate(b, 8.95, 0, 5.4, 0.9, 1.4, "#c2452f");
  crate(b, -4.75, 0, 3.4, 0.9, 0.5, "#7fae45");
  crate(b, -5.75, 0, -1.2, 0.85, 0.2, "#d8a43a");
  crate(b, 4.6, 0, -4.5, 0.85, 0.5);
  for (const [x, z, s] of [[-12.35, 3.6, 1], [-8.85, 3.75, 0.95], [-9.2, -7.0, 0.95], [6.85, -9.95, 1], [11.95, -9.4, 1], [4.05, 5.0, 0.85], [8.95, 6.25, 0.85], [-6.05, 3.45, 0.85]] as const) build.barrel(b, x, 0, z, s);
  build.barrel(b, 8.95, 0, 5.85, 0.85, true);
  build.net(b, -11.9, 5.9, 0.5);
  build.fishBox(b, -6.6, 7.95, 0.1);
  build.fishBox(b, 8.95, -6.8, 1.4);
  build.fishBox(b, -5.0, 8.0 - 0.5, 0.4);
  for (const [x, z, tone] of [
    [-9.75, 1.65, "#e8557c"], [-9.75, -0.55, "#f0803e"], [-9.7, -2.7, "#fff6f0"], [-9.75, -4.85, "#e8557c"], [-8.05, -8.95, "#f0803e"], [-1.95, -9.45, "#fff6f0"], [0.0, -9.45, "#e8557c"], [2.45, -9.5, "#f0803e"], [4.35, -9.4, "#fff6f0"], [9.7, -9.4, "#e8557c"], [-4.15, -9.5, "#f0803e"], [7.35, -9.6, "#fff6f0"],
  ] as const) build.planter(b, x, z, tone);
  for (const [x, z, s] of [[-12.5, 7.4, 0.3], [-11.4, 4.35, 0.26], [-7.9, -10.0, 0.28], [6.5, -11.4, 0.3], [12.0, -11.3, 0.3], [-4.8, -11.6, 0.28]] as const) bush(b, x, z, s, x * 3 + z);
  for (let i = 0; i < 16; i++) flower(b, -12.6 + 1.1 * hash(i), 6.2 + 1.3 * hash(i + 0.4), i);
  build.gull(b, -3.15, -0.24, 10.9, 0.8);
  build.gull(b, 9.32, 0.5, -7.6, 0.9);
  build.gull(b, 3.95, 0.12, 3.05, -0.6);
  // Bojen im Becken und vor dem Kai
  for (const [x, z, tone] of [[-5.3, 4.5, "#d8623a"], [0.1, 1.6, "#f2e6cc"], [0.0, -2.4, "#d8623a"], [3.4, 1.9, "#d8623a"], [0.9, 11.2, "#d8623a"], [13.6, -1.4, "#f2e6cc"]] as const) {
    b.ball(tone, 0.13, { at: [x, sea + 0.04, z] });
    b.tube("#8f3a26", 0.026, 0.026, 0.18, { at: [x, sea + 0.2, z] }, 8);
  }
  reefs.forEach(([x, z, s], i) => build.rubble(blocks, x, z, s, i * 3 + 2));

  // Kontaktschatten: auf dem Pflaster unter allem, was steht, im Wasser unter Stegen und Booten
  const standing = [
    ...fields.filter((f) => f.zone !== "bridge").map(({ x, z }) => ({ x, z, r: 0.98 })),
    ...towerIds.map((id) => ({ x: towerSpots[id].x, z: towerSpots[id].z, r: 1.75 })),
    ...[...shops, ...dens].map(([x, z]) => ({ x, z, r: 1.15 })),
    // Unter jedem Haus drei Flecken nebeneinander, das kommt der langen Front nahe.
    ...houses.flatMap(({ x, z, w, turn }) => [-0.33, 0, 0.33].map((s) => ({ x: x + s * w * Math.cos(turn), z: z - s * w * Math.sin(turn), r: 0.85 }))),
    ...cypresses.map(([x, z]) => ({ x, z, r: 0.6 })),
    ...palms.map(([x, z, , , , s = 1]) => ({ x, z, r: 0.55 * s })),
    ...lanterns.map(([x, z]) => ({ x, z, r: 0.3 })),
    ...benches.map(([x, z]) => ({ x, z, r: 0.6 })),
    ...[[-11.4, 7.55], [7.55, -8.75], [-7.15, -8.35], [5.15, 1.98], [0.95, 8], [6.1, 7.98], [8.95, 5.55]].map(([x, z]) => ({ x, z, r: 0.6 })),
  ];
  const below = [
    ...[-1.65, 1.65].flatMap((x) => [-4.2, -2.8, -1.4, 0, 1.4, 2.8, 4.2].map((z) => ({ x: x + 0.3, z: z - 0.4, r: 1.5 }))),
    ...moorings.map(({ x, z }) => ({ x: x + 0.2, z, r: 1.15 })),
    ...jetties.flatMap(([x, z, turn]) => [0.7, 1.9].map((far) => ({ x: x + Math.sin(turn) * far, z: z + Math.cos(turn) * far, r: 0.95 }))),
  ];
  const quay = createQuay(looks, standing, sharp, blocks);
  const seabed = createSeabed(reefs.map(([x, z, s]) => ({ x, z, r: Math.max(0.05, s * 0.8 - 0.12) })), below);
  const water = createWater(seabed, mediterranean, sea, 0.35, { waves: 1, away: [-Math.sin(facing), -Math.cos(facing)], shadow: "#04243c" });
  const discs = createFields({
    plates,
    fields,
    marks: marksOf(harbor.fields, plateR),
    floor: build.floor,
    rim: (f) => (f.kind === "tower" ? "#e9b84e" : "#f1e6cf"), // Turm-Felder tragen einen goldenen Ring.
    pebbles: [],
    toy,
    sharp,
  });
  const towers = createTowers(looks, toy, metal);
  const boats = build.createBoats(moorings);
  root.add(quay, seabed.mesh, water.root, discs.root, towers.root, boats.root, forest.root);
  root.add(meshOf(b.build(), toy), new T.Mesh(lit.build(), glow), meshOf(roofs.build(), looks.roof), meshOf(plaster.build(), looks.plaster), meshOf(wrap(blocks.build()), looks.wall));
  root.add(createBadges(shops, dens, heightAt, sharp));

  // Der Turm, um den es gerade geht: beim Einzahlen, beim Ausbau und bei einer Sabotage
  function focus({ phase, effect, asking, active, seats }: PartyView) {
    if (phase === "tower" && effect?.kind === "tower") return effect.tower;
    if (phase === "field" && effect?.kind === "raid") return effect.tower;
    const who = asking === "tower" ? seats.find((s) => s.seat === active) : undefined;
    return who && towerAt(who.at);
  }
  return {
    root,
    signs: towers.signs,
    // Übersicht über den ganzen Hafen: hinten passt der höchste Turm samt Fahne unter das Banner, vorn liegen die Felder über der
    // unteren Meldung. Unten links ist nur Wasser, dort sitzt das Zahnrad.
    lens: view,
    wide: { x: -0.6, y: 0.3, z: -0.4, d: 45 },
    follow: ({ x, z }) => near(x, 0.6, z, 19.5),
    shot(game) {
      const id = focus(game);
      return id && visit(id, game.phase === "tower" ? 19.5 : 20.5);
    },
    // Das Fass liegt im Bild rechts neben der Figur. Auf den schmalen Stegen ist nur auf den Bohlen davor Platz.
    barrel(node) {
      if (at(node).zone === "bridge") return { x: 0, z: 1.2, turn: facing };
      return { x: rightward[0], z: rightward[1], turn: facing + 1.1 };
    },
    shake: () => 0,
    update(game, frame) {
      const { t, moving, snap } = frame;
      const level = water.update(t, sea, moving);
      if (moving || snap) {
        forest.update(moving ? t : 0);
        boats.update(t, level, moving);
      }
      towers.update(game, frame);
    },
    dispose() {
      light.dispose();
      seabed.map.dispose();
      discs.dispose();
    },
  };
};
