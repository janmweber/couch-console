// Ebbe & Flut: setzt die Sonnen-Insel zusammen (Spec 4.1). Gelände, Wasser, Felder, Natur und Bauten liegen in eigenen
// Dateien, hier steht nur, was wo steht. Alles prozedural und bei jedem Aufbau gleich.
import * as T from "three";
import { island, pearlSpots } from "../../../../shared/partyBoards/island.ts";
import { clamp, pearlAt, waterLevel } from "../../motion.ts";
import { builder, hash, meshOf } from "../craft.ts";
import { createFields, marksOf, type Mark, type Pebble } from "../fields.ts";
import { buildJetty } from "../jetty.ts";
import { afternoon, createLight } from "../light.ts";
import { bush, coral, createPalms, flower, rock, rocks, starfish, tuft, type Palm } from "../nature.ts";
import type { CreateStage, Eye } from "../stage.ts";
import { buildDen, buildShop, createBadges, createNumberBoard, type StandAt } from "../stalls.ts";
import { createWater, tropics } from "../water.ts";
import * as build from "./buildings.ts";
import { beacon, createTerrain, heightAt, lagoonLevel, survey } from "./terrain.ts";

const fields = [...island.fields.values()];

// Südlich der Felder steht nichts Hohes, dort würde es Figuren verdecken.
const palms: readonly Palm[] = [
  [-13.1, -4.5, 2.7, -0.75, 0.1, 1.15],
  [-12.3, -5.3, 3.1, 0.25, -0.35, 1.2],
  [-13.8, -3.9, 2.0, -0.6, 0.25, 0.95],
  [-7.6, -6.05, 2.2, -0.45, -0.3, 1],
  [-14.55, 0.2, 2.3, -0.4, 0, 1],
  [-14.4, 1.05, 1.6, -0.5, 0.2, 0.85],
  [-13.4, 4.3, 1.5, -0.6, 0.2, 0.85],
  [-10.1, 1.75, 1.4, 0.3, 0, 0.74],
  [-5.35, -0.75, 1.6, 0.25, 0.1, 0.8],
  [14.5, 0.55, 2.4, 0.45, 0, 1],
  [14.4, 1.45, 1.6, 0.55, 0.25, 0.85],
  [13.2, 4.5, 1.6, 0.6, 0.2, 0.85],
];
const shops: readonly StandAt[] = [[-10.5, -0.1, 0.12], [5.3, -0.7, -0.08]];
const dens: readonly StandAt[] = [[-5.55, 1.95, -0.1], [10.65, 0.2, 0.1]];
// Felsen im Flachwasser, die Brandung schäumt daran
const reefs = [
  [-15.9, 3.4, 0.55], [-11.6, 7.2, 0.5], [-2.5, 6.4, 0.55], [2.9, 6.9, 0.42], [11.2, 7.3, 0.55], [15.9, 3.9, 0.5],
  [-10.2, -7.7, 0.55], [-4.2, -8.4, 0.5], [1.4, -9.3, 0.55], [2.6, -3.7, 0.36], [-1.2, -3.5, 0.32], [8.4, -9.4, 0.45], [16.3, -2.6, 0.5],
] as const;

// Boden unter den Pfeilen: über der Brücke die Bohlen, sonst das Gelände
function floor({ a, b, x, z, dx, dz }: Mark) {
  const wood = (a.zone === "bridge" || b.zone === "bridge") && Math.abs(x) < build.half;
  const ground = (px: number, pz: number) => (wood ? build.deckAt(px) : heightAt(px, pz));
  const rise = ground(x + dx * 0.12, z + dz * 0.12) - ground(x - dx * 0.12, z - dz * 0.12);
  return { y: ground(x, z), tilt: Math.atan2(rise, 0.24), tone: wood ? "#fff0cf" : "#c4672f" };
}

// Trittsteine säumen den Weg über die Sandbank.
function trail(): Pebble[] {
  const stones: Pebble[] = [];
  for (const a of fields)
    for (const to of a.next) {
      const b = island.fields.get(to)!;
      if (a.zone !== "sand" && b.zone !== "sand") continue;
      const long = Math.hypot(b.x - a.x, b.z - a.z),
        dx = (b.x - a.x) / long,
        dz = (b.z - a.z) / long;
      for (let s = 1.05, i = 0; s < long - 0.9; s += 0.42, i++) {
        const side = (i % 2 ? 1 : -1) * (0.52 + 0.08 * hash(i + a.x));
        const x = a.x + dx * s - dz * side,
          z = a.z + dz * s + dx * side;
        stones.push({ x, y: heightAt(x, z), z, s: 0.09 + 0.05 * hash(i * 3 + b.x) });
      }
    }
  return stones;
}

const near = (x: number, z: number, d: number): Eye => ({ x: clamp(x, -9.5, 9.5), y: 0, z: clamp(z, -4, 3.2), d });

export const createStage: CreateStage = (renderer, scene, sharp) => {
  const light = createLight(renderer, scene, afternoon);
  const root = new T.Group();
  const toy = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  const b = builder(heightAt);

  for (const [x, z, turn] of shops) buildShop(b, x, z, turn);
  for (const [x, z, turn] of dens) buildDen(b, x, z, turn);
  build.buildBridge(b);
  build.buildLighthouse(b);
  const caps = build.buildHill(b);
  buildJetty(b, -7.6, 5.15, 0, 2.7, 1.25, 0.05); // Steg am Start
  buildJetty(b, -8.75, 1.75, 2.75, 1.35, 0.6, 0.2); // Stege in der Lagune
  buildJetty(b, -6.1, -1.75, -0.35, 1.2, 0.55, 0.22);
  const forest = createPalms(b, palms);

  reefs.forEach(([x, z, s], i) => rocks(b, x, z, s * 1.25, i * 3 + 2, -0.3));
  // Felsige Uferkante der Lagune, Steine um den Teich und am Strand
  for (let i = 0; i < 15; i++) {
    const a = 0.35 + (i / 15) * 2 * Math.PI + 0.16 * hash(i);
    const x = -7.7 + 2.5 * Math.cos(a),
      z = -0.15 + 1.62 * Math.sin(a);
    if (Math.hypot(x + 8.75, z - 1.55) < 0.6 || Math.hypot(x + 6.2, z + 1.6) < 0.55) continue; // Platz für die Stege
    const s = 0.15 + 0.19 * hash(i + 30);
    rock(b, x, heightAt(x, z) + s * 0.15, z, s, i + 40, 0.75);
  }
  for (let i = 0; i < 9; i++) {
    const a = -0.4 + (i / 8) * (Math.PI + 0.8);
    const x = 8.35 + 1.2 * Math.cos(a),
      z = 1.5 + 0.76 * Math.sin(a),
      s = 0.1 + 0.1 * hash(i + 60);
    rock(b, x, heightAt(x, z) + s * 0.2, z, s, i + 70, 0.75);
  }
  for (const [x, z, s, seed] of [[-14.3, -2.6, 0.3, 3], [-3.0, 5.0, 0.26, 5], [3.4, 5.1, 0.3, 8], [-13.0, 5.0, 0.2, 9], [12.7, -3.9, 0.3, 12], [-5.0, -5.4, 0.24, 14], [14.6, 2.9, 0.24, 17]] as const)
    rock(b, x, heightAt(x, z) + s * 0.25, z, s, seed);

  for (const [x, z, s] of [
    [-13.4, -5.2, 0.42], [-12.1, -4.6, 0.3], [-14.9, 0.9, 0.3], [-9.7, -1.75, 0.25], [-10.75, 1.2, 0.27], [-4.95, -1.45, 0.32], [-6.9, 2.35, 0.24], [-4.7, 1.6, 0.2], [-8.3, -2.2, 0.26],
    [6.0, -0.35, 0.34], [6.5, -1.55, 0.3], [9.55, -1.6, 0.32], [10.1, 0.65, 0.27], [7.0, 0.95, 0.27], [9.7, 1.75, 0.24], [14.9, 0.3, 0.32], [13.5, 4.1, 0.28], [4.55, 0.75, 0.3], [5.3, 1.55, 0.22],
  ] as const) bush(b, x, z, s, x * 3 + z);

  // Blumen und Halme auf freiem Rasen: feste Streuung, abseits von Perlplätzen, Ständen und Wasser
  const clear = [...pearlSpots.map((id) => pearlAt("island", id)).map(({ x, z }) => [x, z, 0.85]), ...shops.map(([x, z]) => [x, z, 1]), ...dens.map(([x, z]) => [x, z, 1])];
  for (let i = 0, placed = 0; i < 900 && placed < 130; i++) {
    const x = (i % 2 ? 7.6 : -7.6) + (hash(i) - 0.5) * 8.4,
      z = (hash(i + 0.37) - 0.5) * 6.4;
    if (survey(x, z).grass < 0.14 || clear.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r)) continue;
    if (((x - build.hill.x) / 2.2) ** 2 + ((z - build.hill.z) / 1.45) ** 2 < 1) continue;
    placed++;
    if (i % 5 < 3) flower(b, x, z, i);
    else tuft(b, x, z, i);
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 2 * Math.PI;
    flower(b, build.hill.x + 1.62 * Math.cos(a), build.hill.z + 1.0 * Math.sin(a), i + 300, build.hill.low);
  }

  for (const [x, z, s, tone, turn] of [
    [-10.9, 5.95, 0.2, "#ff7a45", 0.4], [-4.3, 5.55, 0.17, "#ff9d3c", 1.2], [5.0, 5.8, 0.2, "#ff6f61", 0.2], [9.8, 6.1, 0.16, "#ffb13d", 0.9], [-2.9, -7.0, 0.17, "#ff7a45", 0.6], [14.9, -1.4, 0.18, "#ff6f61", 1.5], [6.2, -7.9, 0.16, "#ff9d3c", 0.1],
  ] as const) starfish(b, x, z, s, tone, turn);
  for (const [x, z, s, tone, seed] of [
    [-12.6, 6.35, 0.34, "#ff7d8e", 1], [-3.6, 6.5, 0.3, "#ff9a66", 2], [4.6, 6.75, 0.34, "#ff7d8e", 3], [12.6, 6.2, 0.3, "#c67bff", 4], [-0.6, -4.3, 0.28, "#ff9a66", 5], [4.6, -4.95, 0.26, "#ff7d8e", 6], [-15.9, -1.3, 0.3, "#c67bff", 7],
  ] as const) coral(b, x, z, s, tone, seed);

  const shades = [
    ...palms.map(([x, z, , , , s = 1]) => ({ x, z, r: 0.55 * s })),
    ...[...shops, ...dens].map(([x, z]) => ({ x, z: z + 0.1, r: 1.15 })),
    ...reefs.map(([x, z, s]) => ({ x, z, r: s * 2 })),
    ...fields.map(({ x, z }) => ({ x, z, r: 1.12 })), // unter der Platte dunkel, außen bleibt ein weicher Saum
    { x: build.hill.x, z: build.hill.z + 0.1, r: 2.4 },
    { x: beacon.x, z: beacon.z + 0.3, r: 2.2 },
  ];
  const stones = [...reefs.map(([x, z, s]) => ({ x, z, r: s * 0.7 })), { x: beacon.x, z: beacon.z + 0.2, r: 1.25 }];
  const terrain = createTerrain(stones, shades);
  const water = createWater(terrain, tropics, waterLevel.ebb);
  water.pond(-7.7, lagoonLevel, -0.15, 5.6, 3.8);
  water.pond(8.35, lagoonLevel, 1.5, 2.8, 1.9);
  water.cascade(build.cascade, 0.5);
  const plates = createFields({ board: "island", fields, marks: marksOf(island.fields), floor, rim: () => "#f6e3bd", pebbles: trail(), toy, sharp });
  const gates = build.createGates(toy);
  const lamp = build.createLamp();
  const turf = new T.Mesh(caps, terrain.mesh.material);
  turf.receiveShadow = true;
  root.add(terrain.mesh, turf, water.root, meshOf(b.build(), toy), forest.root, plates.root, gates.root, lamp.root);

  const price = createNumberBoard("ZOLL", 1.2, 0.7, sharp);
  price.mesh.position.set(0, 1.216, -2.0);
  price.mesh.rotation.x = -0.3;
  root.add(price.mesh, createBadges("island", shops, dens, heightAt, sharp));

  let level: number = waterLevel.ebb;
  return {
    root,
    lens: { fov: 35, elevation: 47 },
    wide: { x: 0, y: 0, z: -1.1, d: 30.8 },
    follow: ({ x, z }) => near(x, z, 15),
    shot({ phase, effect }, since) {
      if (phase === "shift") return near(3.5, -4, 20); // Sandbank und Leuchtturm
      if (phase !== "pearl" || effect?.kind !== "pearl") return;
      const { x, z } = pearlAt("island", since < 1_300 ? effect.from : effect.to);
      return near(x, z, 12);
    },
    shrine(node) {
      const { x, z } = pearlAt("island", node);
      return { x, y: heightAt(x, z), z };
    },
    barrel: () => ({ x: 0.95, z: 0.15, turn: 1.1 }),
    shake: () => 0,
    update({ board }, { t, dt, moving, snap, guests }) {
      if (board.id !== "island") return;
      const goal = waterLevel[board.tide];
      level = snap ? goal : level + Math.sign(goal - level) * Math.min(Math.abs(goal - level), dt * 0.27);
      terrain.tide.value = water.update(t, level, moving);
      if (moving || snap) {
        forest.update(moving ? t : 0);
        lamp.update(moving ? t : 0);
      }
      gates.update(snap ? 1 : dt, guests);
      price.show(board.toll);
    },
    dispose() {
      light.dispose();
      terrain.map.dispose();
      plates.dispose();
    },
  };
};
