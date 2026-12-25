// Ebbe & Flut: setzt den Vulkan-Gipfel zusammen (Spec 4.1). Maße, Gelände, Fels, Lava und Bauten liegen in eigenen Dateien,
// hier steht nur, was wo steht. Alles prozedural und bei jedem Aufbau gleich.
import * as T from "three";
import type { PartyNode, PartyView } from "../../../../shared/party.ts";
import { refugeNodes, volcano } from "../../../../shared/partyBoards/volcano.ts";
import { clamp, pearlAt, smooth, waterLevel } from "../../motion.ts";
import { builder, hash, meshOf } from "../craft.ts";
import { createFields, marksOf, type Pebble } from "../fields.ts";
import { figureHeight } from "../Figures.ts";
import { createLight, dusk } from "../light.ts";
import { basalt, bush, coral, createPalms, flower, rock, rocks, starfish, tuft, type Palm } from "../nature.ts";
import type { CreateStage, Eye } from "../stage.ts";
import { buildDen, buildShop, createBadges, createNumberBoard, type StandAt } from "../stalls.ts";
import { createWater, type SeaLook } from "../water.ts";
import * as build from "./buildings.ts";
import { at, crater, fields, lanes, pads, spanAt, temple } from "./layout.ts";
import { createBoulders, createLava } from "./lava.ts";
import { createColumns } from "./rock.ts";
import { columnSpots, createTerrain, heightAt, survey } from "./terrain.ts";

// Tiefblaues Meer im Abendlicht
const evening: SeaLook = {
  edge: "#8ee6dc",
  shoal: "#36b4c4",
  mid: "#1a7ab4",
  blue: "#0f529a",
  deep: "#0b3c80",
  glint: "#ffc890",
  haze: "#6f7fc0",
};

const shops: readonly StandAt[] = [[pads.shopEast.x, pads.shopEast.z, 0.12], [pads.shopWest.x, pads.shopWest.z, -0.1]];
const dens: readonly StandAt[] = [[pads.denSouth.x, pads.denSouth.z, 0.1], [pads.denNorth.x, pads.denNorth.z, 0.05]];
// Palmen nur an den Seiten am Strand. Südlich der Felder steht nichts Hohes, dort würde es Figuren verdecken.
const palms: readonly Palm[] = [
  [-13.0, 0.0, 2.6, -0.5, -0.1, 1.05],
  [-12.6, 2.5, 1.9, -0.65, 0.2, 0.9],
  [-11.3, -0.9, 2.1, 0.2, -0.25, 0.95],
  [-12.2, -1.9, 1.6, -0.45, -0.1, 0.8],
  [12.6, 2.2, 2.0, 0.55, 0.15, 0.95],
  [12.4, 3.1, 1.4, 0.5, 0.3, 0.78],
  [12.9, -1.6, 1.8, 0.5, -0.1, 0.9],
];
const reefs = [
  [-13.6, 4.9, 0.55], [-9.4, 7.2, 0.45], [-1.6, 8.5, 0.4], [3.4, 8.4, 0.5], [8.2, 7.3, 0.55], [12.6, 5.6, 0.5], [15.0, 1.2, 0.5],
  [15.0, -3.6, 0.55], [-15.2, 1.4, 0.45], [-14.9, -3.4, 0.55], [-10.6, -7.6, 0.6], [10.8, -7.4, 0.55], [3.6, -9.4, 0.5],
] as const;

// Randsteine zu beiden Seiten der Wege, wo sie weder einen anderen Weg noch Lava oder Bauten berühren
function curbs(): Pebble[] {
  const stones: Pebble[] = [];
  lanes.forEach((l, n) => {
    const long = Math.hypot(l.bx - l.ax, l.bz - l.az),
      ux = (l.bx - l.ax) / long,
      uz = (l.bz - l.az) / long;
    for (let s = 0.2, i = 0; s < long; s += 0.36, i++)
      for (const side of [-1, 1]) {
        const seed = n * 40 + i * 2 + side;
        const off = 1.02 + 0.05 * hash(seed);
        const x = l.ax + ux * s - uz * side * off,
          z = l.az + uz * s + ux * side * off;
        const { near, lava, bed } = survey(x, z);
        if (near < 0.98 || lava.d < 0.26 || spanAt(x, z, 0.2) || (Math.abs(x - temple.x) < 2.35 && Math.abs(z - temple.z) < 2.0)) continue;
        stones.push({ x, y: bed + 0.02, z, s: 0.1 + 0.07 * hash(seed + 0.5) });
      }
  });
  return stones;
}

const near = (x: number, y: number, z: number, d: number): Eye => ({ x: clamp(x, -8.6, 8.6), y: clamp(y, 0.3, 4.6), z: clamp(z, -4.4, 4.2), d });
// Überblick an den Gabelungen: beide Wege vom Anfang bis zum Wiedersehen
const forks: Record<PartyNode, Eye> = {
  v7: { x: 6.6, y: 1.5, z: 0.5, d: 27 },
  v13: { x: -5.4, y: 3.0, z: -1.3, d: 26 },
};

export const createStage: CreateStage = (renderer, scene, sharp) => {
  const light = createLight(renderer, scene, dusk);
  const root = new T.Group();
  const toy = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }),
    metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, emissive: "#c46a00", emissiveIntensity: 0.14 });
  const b = builder(heightAt),
    shiny = builder(heightAt);
  const lava = createLava();
  const marks = marksOf(volcano.fields);

  for (const [x, z, turn] of shops) buildShop(b, x, z, turn);
  for (const [x, z, turn] of dens) buildDen(b, x, z, turn);
  build.buildSteps(b, marks);
  build.buildBridges(b);
  build.buildTemple(b, shiny);
  build.buildCamp(b, pads.camp.x, pads.camp.z);
  // Warnschilder an beiden Seiten des unteren und am oberen Risiko-Pfad
  build.buildWarning(b, 4.35, 3.55, 0.1);
  build.buildWarning(b, 6.78, 3.18, -0.15);
  build.buildWarning(b, -3.72, -4.0, 0.15);
  // Grüne Wimpel markieren die Sammelpunkte.
  build.buildFlag(b, 1.2, 4.92, "#3fb56a");
  build.buildFlag(b, 1.0, -7.0, "#3fb56a", 1.2);
  build.buildFlag(b, -11.9, 2.95, "#ff8a3c", 1.0);
  const forest = createPalms(b, palms);

  reefs.forEach(([x, z, s], i) => rocks(b, x, z, s * 1.2, i * 3 + 2, -0.25, basalt));
  // Zackiger Kraterrand, zum westlichen Überlauf und zur Kamera hin niedriger
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * 2 * Math.PI,
      x = crater.x + 1.17 * Math.cos(a),
      z = crater.z + 1.17 * Math.sin(a);
    if (Math.hypot(x + 2.9, z + 1.55) < 0.45) continue;
    const s = 0.2 + 0.13 * hash(i + 4);
    rock(b, x, heightAt(x, z) + s * (Math.sin(a) > 0.3 ? 0.05 : 0.3), z, s, i + 11, 1.05, basalt);
  }
  // Höhlen, aus denen die Lava tritt
  for (const [x, y, z, r] of [[-1.2, 3.2, 3.66, 0.42], [1.35, 2.62, 3.46, 0.27]] as const) {
    b.ball("#3a201c", r * 0.85, { at: [x, y, z], scale: [1, 0.8, 0.4] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 5) * Math.PI;
      rock(b, x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 0.85, z + 0.06, r * 0.36, i + r * 50, 0.9, basalt);
    }
  }
  // Lose Brocken an Stufen und Strand
  for (const [x, z, s, seed] of [
    [-9.9, 0.9, 0.3, 2], [-8.6, 2.3, 0.26, 4], [-10.2, 5.2, 0.2, 7], [-3.4, 7.1, 0.18, 9], [2.0, 7.2, 0.16, 12], [6.4, 6.2, 0.26, 15], [9.6, 4.9, 0.28, 18],
    [11.9, 0.2, 0.3, 20], [12.0, -2.6, 0.26, 23], [5.0, 2.7, 0.2, 26], [8.3, 0.5, 0.24, 29], [-6.0, 0.7, 0.2, 31], [-9.9, -2.2, 0.28, 34],
  ] as const)
    rock(b, x, heightAt(x, z) + s * 0.25, z, s, seed, 0.85, basalt);

  for (const [x, z, s] of [
    [-13.1, 1.3, 0.34], [-11.0, -1.6, 0.36], [-10.1, 0.1, 0.24], [-12.7, 3.1, 0.24], [8.4, 5.4, 0.26], [6.0, 6.7, 0.2], [12.5, 0.9, 0.3], [11.6, 3.7, 0.24], [12.3, -2.0, 0.28],
  ] as const) bush(b, x, z, s, x * 3 + z);
  for (let i = 0; i < 46; i++) {
    // Blumen und Halme rund ums Camp und auf dem flachen Ufer im Osten
    const west = i % 3 > 0;
    const x = (west ? -11.8 : 11.7) + (hash(i) - 0.5) * (west ? 3.4 : 2.2),
      z = (west ? 0.6 : 1.4) + (hash(i + 0.37) - 0.5) * (west ? 6 : 6.4);
    const s = survey(x, z);
    if (s.edge < 0.45 || s.near < 1.25 || s.height > 0.5 || Math.hypot(x - pads.camp.x, z - pads.camp.z) < 1.55) continue;
    if (i % 2) flower(b, x, z, i);
    else tuft(b, x, z, i);
  }
  for (const [x, z, s, tone, turn] of [[-8.0, 6.35, 0.18, "#ff7a45", 0.4], [4.2, 7.15, 0.18, "#ff9d3c", 1.2], [-5.6, 7.0, 0.15, "#ff6f61", 0.8], [10.6, 4.5, 0.17, "#ffb13d", 0.9]] as const)
    starfish(b, x, z, s, tone, turn);
  for (const [x, z, s, tone, seed] of [[-11.3, 6.1, 0.32, "#ff7d8e", 1], [0.9, 8.3, 0.28, "#ff9a66", 2], [6.2, 7.9, 0.3, "#c67bff", 3], [14.2, 3.4, 0.3, "#ff7d8e", 4]] as const) coral(b, x, z, s, tone, seed);

  const shades = [
    ...palms.map(([x, z, , , , s = 1]) => ({ x, z, r: 0.55 * s })),
    ...[...shops, ...dens].map(([x, z]) => ({ x, z: z + 0.1, r: 1.15 })),
    ...reefs.map(([x, z, s]) => ({ x, z, r: s * 2 })),
    ...fields.filter((f) => !spanAt(f.x, f.z)).map(({ x, z }) => ({ x, z, r: 1.12 })),
    { x: pads.camp.x - 0.2, z: pads.camp.z - 0.2, r: 1.3 },
  ];
  const terrain = createTerrain(reefs.map(([x, z, s]) => ({ x, z, r: s * 0.7 })), shades, lava.heat);
  const water = createWater(terrain, evening, waterLevel.volcano);
  const columns = createColumns(columnSpots(), lava.heat);
  const boulders = createBoulders(toy);
  const plates = createFields({
    fields,
    marks,
    floor: build.floor,
    // Risiko-Felder tragen einen glutroten Ring, der Gipfel einen goldenen, die Sammelpunkte einen grünen.
    rim: (f) => (f.zone === "risk" ? "#ff7440" : f.kind === "summit" ? "#ffcb57" : refugeNodes.includes(f.id) ? "#9ee0a0" : "#f6e3bd"),
    pebbles: curbs(),
    toy,
    sharp,
  });
  const price = createNumberBoard("PREIS", 1.2, 0.72, sharp);
  price.mesh.position.set(3.98, 4.98, 0.62);
  price.mesh.rotation.x = -0.32;
  for (const x of [3.54, 4.42]) {
    // Pfosten bis in den Fels, egal wie tief er dort liegt
    const foot = heightAt(x, 0.5) - 0.2;
    b.tube("#8a5529", 0.05, 0.045, 5.05 - foot, { at: [x, (5.05 + foot) / 2, 0.5] }, 8);
  }
  b.box("#8a5529", [1.36, 0.88, 0.08], { at: [3.98, 4.965, 0.572], turn: [-0.32, 0, 0] });

  const canopy = builder();
  build.buildGlider(canopy);
  const glider = meshOf(canopy.build(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: T.DoubleSide }));
  glider.visible = false;

  root.add(terrain.mesh, water.root, columns, meshOf(b.build(), toy), meshOf(shiny.build(), metal), forest.root, plates.root, lava.root, boulders.mesh, glider);
  root.add(price.mesh, createBadges(shops, dens, heightAt, sharp));

  const rumbling = ({ phase, effect }: PartyView) => phase === "shift" && effect?.kind === "rumble";
  // Schwillt an, hält kurz und klingt ab.
  const quake = (since: number) => smooth(since / 350) * smooth((2_500 - since) / 900);
  const shrine = pearlAt("volcano", "top");
  return {
    root,
    // Etwas steiler und länger als auf der Insel, sonst verschwänden die Felder hinter dem Gipfel.
    lens: { fov: 30, elevation: 50 },
    wide: { x: 0, y: 1.6, z: -0.2, d: 35.5 },
    follow: ({ x, y, z }) => near(x, y + 0.3, z, 18.5),
    shot(game, since, own) {
      const { phase, effect, asking } = game;
      if (rumbling(game)) {
        // Erst der Krater, dann die Figuren, die abrutschen
        const slid = effect?.kind === "rumble" ? effect.moved[0] : undefined;
        if (!slid || since < 650) return { x: -0.6, y: 2.8, z: -0.6, d: 27 };
        const from = at(slid.from),
          to = at(slid.to);
        return near((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2, 22);
      }
      if (phase === "pearl" || asking === "pearl") return near(temple.x, 4.9, temple.z, 13.5);
      // Beim Rückflug bleibt das Ziel im Bild.
      if (phase === "fly" && own) return near(own.x * 0.75 - 1.2, own.y * 0.6, own.z * 0.6 + 0.3, 25);
      if (asking === "path" && game.active !== undefined) return forks[game.seats.find((s) => s.seat === game.active)!.at];
    },
    shrine: () => ({ ...shrine, y: temple.top }),
    // Das Fass liegt auf dem Weg, dort ist sicher Platz: nach vorn, wenn es dort zur Kamera hin geht, sonst dahinter.
    barrel(node) {
      const from = at(node),
        to = at(from.next[0] ?? node);
      const long = Math.hypot(to.x - from.x, to.z - from.z) || 1;
      const side = to.z < from.z ? -1.05 : 1.05;
      const x = ((to.x - from.x) / long) * side,
        z = ((to.z - from.z) / long) * side;
      return { x, z, turn: Math.atan2(x, z) };
    },
    shake: (game, since) => (rumbling(game) ? 0.11 * quake(since) : 0),
    update(game, { t, since, moving, snap, guests }) {
      if (game.board.id !== "volcano") return;
      terrain.tide.value = water.update(t, waterLevel.volcano, moving);
      if (moving || snap) forest.update(moving ? t : 0);
      const awake = rumbling(game);
      lava.update(t, moving, awake ? quake(since) : 0, game.board.rumbleLeft === 1);
      boulders.update(awake && moving ? since / 2_500 : undefined);
      price.show(game.price);
      // Der Schirm öffnet sich beim Absprung und klappt kurz vor der Landung zu.
      const flier = game.phase === "fly" ? guests[game.seats.findIndex((s) => s.seat === game.active)] : undefined;
      glider.visible = !!flier && moving;
      if (flier && glider.visible) {
        const open = smooth((since - 180) / 300) * smooth((2_150 - since) / 200);
        glider.visible = open > 0.02;
        glider.position.set(flier.x, flier.y + figureHeight + 0.55, flier.z);
        glider.scale.setScalar(Math.max(0.02, open));
        glider.rotation.set(0.1 * Math.sin(t * 3.1), t * 0.4, 0.14 * Math.sin(t * 2.3));
      }
    },
    dispose() {
      light.dispose();
      terrain.map.dispose();
      plates.dispose();
      columns.dispose();
      boulders.dispose();
    },
  };
};
