// Ebbe & Flut: setzt die Sonnen-Insel zusammen (Spec 4.1). Gelände, Wasser, Felder, Natur und Bauten liegen in eigenen
// Dateien, hier steht nur, was wo steht. Alles prozedural und bei jedem Aufbau gleich.
import * as T from "three";
import { board, pearlSpots, type PartyTide } from "../../../shared/party.ts";
import { pearlAt, waterLevel } from "../motion.ts";
import * as build from "./buildings.ts";
import { builder, hash, meshOf } from "./craft.ts";
import { createFields } from "./fields.ts";
import { bush, coral, createPalms, flower, rock, rocks, starfish, tuft, type Palm } from "./nature.ts";
import { beacon, createTerrain, heightAt, survey } from "./terrain.ts";
import { createWater } from "./water.ts";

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
const shops = [[-10.5, -0.1, 0.12], [5.3, -0.7, -0.08]] as const;
const dens = [[-5.55, 1.95, -0.1], [10.65, 0.2, 0.1]] as const;
// Felsen im Flachwasser, die Brandung schäumt daran
const reefs = [
  [-15.9, 3.4, 0.55], [-11.6, 7.2, 0.5], [-2.5, 6.4, 0.55], [2.9, 6.9, 0.42], [11.2, 7.3, 0.55], [15.9, 3.9, 0.5],
  [-10.2, -7.7, 0.55], [-4.2, -8.4, 0.5], [1.4, -9.3, 0.55], [2.6, -3.7, 0.36], [-1.2, -3.5, 0.32], [8.4, -9.4, 0.45], [16.3, -2.6, 0.5],
] as const;

export function createWorld(sharp: number) {
  const root = new T.Group();
  const toy = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
  const b = builder();

  for (const [x, z, turn] of shops) build.buildShop(b, x, z, turn);
  for (const [x, z, turn] of dens) build.buildDen(b, x, z, turn);
  build.buildBridge(b);
  build.buildLighthouse(b);
  const caps = build.buildHill(b);
  build.buildJetty(b, -7.6, 5.15, 0, 2.7, 1.25, 0.05); // Steg am Start
  build.buildJetty(b, -8.75, 1.75, 2.75, 1.35, 0.6, 0.2); // Stege in der Lagune
  build.buildJetty(b, -6.1, -1.75, -0.35, 1.2, 0.55, 0.22);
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
  const clear = [...pearlSpots.map(pearlAt).map(({ x, z }) => [x, z, 0.85]), ...shops.map(([x, z]) => [x, z, 1]), ...dens.map(([x, z]) => [x, z, 1])];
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
    ...[...board.values()].map(({ x, z }) => ({ x, z, r: 1.12 })), // unter der Platte dunkel, außen bleibt ein weicher Saum
    { x: build.hill.x, z: build.hill.z + 0.1, r: 2.4 },
    { x: beacon.x, z: beacon.z + 0.3, r: 2.2 },
  ];
  const stones = [...reefs.map(([x, z, s]) => ({ x, z, r: s * 0.7 })), { x: beacon.x, z: beacon.z + 0.2, r: 1.25 }];
  const terrain = createTerrain(stones, shades);
  const water = createWater(terrain);
  water.cascade(build.cascade, 0.5);
  const fields = createFields(toy, sharp);
  const gates = build.createGates(toy);
  const lamp = build.createLamp();
  const turf = new T.Mesh(caps, terrain.mesh.material);
  turf.receiveShadow = true;
  root.add(terrain.mesh, turf, water.root, meshOf(b.build(), toy), forest.root, fields.root, gates.root, lamp.root);

  const plate = (map: T.Texture | null, w: number, h: number) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map, roughness: 0.7 }));
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };
  const price = plate(null, 1.2, 0.7);
  price.position.set(0, 1.216, -2.0);
  price.rotation.x = -0.3;
  // Runde Schilder an den Ständen
  const badges = [
    { at: shops, sign: build.shopSign, map: build.shopBadge() },
    { at: dens, sign: build.denSign, map: build.stealBadge() },
  ];
  for (const { at, sign, map } of badges) {
    map.anisotropy = sharp;
    const face = new T.MeshStandardMaterial({ map, roughness: 0.6 }),
      rim = new T.MeshStandardMaterial({ color: "#8a5529", roughness: 0.7 });
    const disc = new T.CylinderGeometry(sign.size * 0.56, sign.size * 0.56, 0.05, 32).rotateX(Math.PI / 2),
      front = new T.CircleGeometry(sign.size * 0.5, 32);
    for (const [x, z, turn] of at) {
      const g = new T.Group();
      const back = meshOf(disc, rim),
        paint = new T.Mesh(front, face);
      paint.position.z = 0.028;
      g.add(back, paint);
      g.position.set(x + Math.sin(turn) * sign.z, heightAt(x, z) + sign.y, z + Math.cos(turn) * sign.z);
      g.rotation.set(-0.35, turn, 0, "YXZ");
      root.add(g);
    }
  }

  let toll = -1;
  let level: number = waterLevel.ebb;
  return {
    root,
    // `snap`: beim ersten Bild und bei weniger Bewegung sofort der richtige Stand
    update(t: number, dt: number, tide: PartyTide, cost: number, moving: boolean, snap: boolean, guests: readonly { x: number; z: number }[]) {
      const goal = waterLevel[tide];
      level = snap ? goal : level + Math.sign(goal - level) * Math.min(Math.abs(goal - level), dt * 0.27);
      terrain.tide.value = water.update(t, level, moving);
      if (moving || snap) {
        forest.update(moving ? t : 0);
        lamp.update(moving ? t : 0);
      }
      gates.update(snap ? 1 : dt, guests);
      if (cost !== toll) {
        toll = cost;
        price.material.map?.dispose();
        price.material.map = build.priceSign(cost);
        price.material.map.anisotropy = sharp;
        price.material.needsUpdate = true;
      }
    },
    // Was nicht als Geometrie, Material oder `map` im Szenenbaum hängt
    dispose() {
      terrain.map.dispose();
      fields.dispose();
    },
  };
}
