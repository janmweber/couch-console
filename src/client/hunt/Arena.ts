// Lampionjagd: statische Welt (Spec 3.3). Setzt Böden, Wände, Portale, Wahrzeichen und Hintergrund aus dem Grundriss
// zusammen. Alles ist gebündelt: rund 25 Draw-Calls für die ganze Arena. Farben und Licht stehen in looks.ts.
import * as T from "three";
import { depth, opaque, star, width, zoneOf, zones, type HuntGrid, type Zone } from "../../shared/hunt.ts";
import { buildBackdrop } from "./Backdrop.ts";
import { split, surface, type V3 } from "./geometry.ts";
import { landmark } from "./Landmarks.ts";
import { sunlit, type Look } from "./looks.ts";
import type { Kit } from "./models.ts";
import { findPortals, postsOf } from "./portals.ts";
import { buildGarlands, buildPortals, postWidth, tallOf } from "./Portals3d.ts";
import { floorTexture, mosaicTexture, noise } from "./textures.ts";
import { buildWalls, proud, wallHeight } from "./Walls.ts";
import { buildGround, buildSlideArches } from "./tiles.ts";

const zoneKeys = Object.keys(zones) as Zone[];

export function buildArena(k: Kit, g: HuntGrid, look: Look) {
  const root = new T.Group();
  // Nur Mauerwerk: Rutschen sind begehbarer Boden, auch wenn sie Fremden den Weg versperren.
  const solid = opaque(g, true);
  const random = noise(21);

  // --- Böden: je Zone eine Fläche mit eigenem Muster; in der Mitte ersetzt ein Mosaik 6 × 6 Kacheln ---
  const inlay = (col: number, row: number) => Math.abs(col + 0.5 - star.x) < 3 && Math.abs(row + 0.5 - star.z) < 3 && !solid(col, row);
  const white = new T.Color("#ffffff"),
    tint = new T.Color();
  const mosaic = surface();
  const floor = (options: T.MeshStandardMaterialParameters) =>
    new T.MeshStandardMaterial({ color: new T.Color().setScalar(1.18 / sunlit(look)), toneMapped: false, metalness: 0, ...options });
  for (const zone of zoneKeys) {
    const q = surface();
    for (let row = 0; row < depth; row++)
      for (let col = 0; col < width; col++) {
        if (solid(col, row) || zoneOf(col, row) !== zone) continue;
        const round = inlay(col, row);
        const t = (x: number, z: number) =>
          round ? ([(x - star.x + 3) / 6, 1 - (z - star.z + 3) / 6] as const) : ([x / 2, -z / 2] as const);
        (round ? mosaic : q).add(
          [[col, 0, row + 1], [col + 1, 0, row + 1], [col + 1, 0, row], [col, 0, row]],
          [0, 1, 0],
          round ? white : tint.setScalar(0.95 + random() * 0.07),
          [t(col, row + 1), t(col + 1, row + 1), t(col + 1, row), t(col, row)],
        );
      }
    root.add(q.build(floor({ ...floorTexture(zone, look.floors[zone]), bumpScale: 1.2, vertexColors: true, roughness: 0.78 })));
  }
  root.add(mosaic.build(floor({ map: mosaicTexture(look.floors.mitte), roughness: 0.6 })));
  // Wasser, Turbo, Rutschen und Bodennebel liegen als Folie über dem Boden.
  root.add(buildGround(g, look));

  // --- Wände, Portale, Lampionketten, Wahrzeichen ---
  const portals = findPortals(solid);
  const walls = buildWalls(k, g, look, solid, portals.flatMap((p) => postsOf(p, postWidth, proud)));
  const arches = buildPortals(k, look, portals);
  const chains = buildGarlands(k, g, look, solid, portals);
  const slides = buildSlideArches(k, g, look);
  root.add(walls.root, arches.board);
  const lit = new T.Group(),
    glow = new T.Group();
  const buildings = [...g.def.landmarks, ...(g.def.extras ?? [])].map((l) => landmark(k, l.key, l.col + 1, l.row + 1));
  for (const part of [walls, arches, chains, slides, ...buildings]) {
    lit.add(part.lit);
    glow.add(part.glow);
  }
  root.add(k.batch(lit), k.batch(glow, true));
  root.add(buildBackdrop(look));

  // Alles Große in Felder teilen, damit jede Kachel nur zeichnet, was vor ihrer Kamera liegt. Kameras stehen über dem
  // Spielfeld oder für die Gesamtkarte hoch im Süden (cameras.ts), großzügig umschrieben.
  const eyes: V3[] = [];
  for (const x of [-1, width + 1]) for (const z of [-1, depth + 1]) eyes.push([x, 0, z], [x, 8, z]);
  for (const x of [width / 2, width + 4]) for (const y of [30, 70]) for (const z of [depth + 2, depth + 24]) eyes.push([x, y, z]);
  const large: T.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof T.Mesh && (o.geometry.index?.count ?? 0) > 3 * 2500) large.push(o);
  });
  for (const mesh of large) {
    mesh.parent!.add(...split(mesh, [width, depth], 2, 2, eyes));
    mesh.removeFromParent();
  }

  // --- Gatter: blickdichte Holztore auf der Mitte des G-Rings, versinken beim Start ---
  const gates = new T.Group();
  const { light, mid, dark } = look.wood;
  const panel = (x: number, z: number, turned: boolean) => {
    const g1 = new T.Group();
    k.box(g1, dark, 0, wallHeight / 2, 0, 1, wallHeight, 0.12);
    for (let i = 0; i < 5; i++) k.box(g1, i % 2 ? light : "#dda872", -0.4 + i * 0.2, wallHeight / 2 - 0.02, 0, 0.18, wallHeight - 0.08, 0.17, true);
    for (const y of [0.3, 2.28]) k.box(g1, mid, 0, y, 0, 1, 0.16, 0.24, true);
    for (const s of [-1, 1]) k.box(g1, dark, s * 0.47, wallHeight / 2, 0, 0.1, wallHeight, 0.25, true);
    // Lampion-Wappen auf beiden Seiten.
    const ribs = 6,
      r = (i: number) => 0.13 + 0.15 * Math.sin((i / ribs) * Math.PI);
    for (let i = 0; i < ribs; i++) k.tube(g1, i % 2 ? "#f3dfb6" : "#fff2d6", 0, 1.1 + (i + 0.5) * 0.09, 0, r(i), 0.09, r(i + 1), 16).scale.z = 0.8 * r(i);
    for (const y of [1.07, 1.67]) k.box(g1, dark, 0, y, 0, 0.24, 0.07, 0.28, true);
    g1.position.set(x, 0, z);
    if (turned) g1.rotation.y = Math.PI / 2;
    gates.add(g1);
  };
  const ring: { col: number; row: number }[] = [];
  g.tiles.forEach((t, i) => t === "G" && ring.push({ col: i % width, row: Math.floor(i / width) }));
  const c0 = Math.min(...ring.map((r) => r.col)),
    c1 = Math.max(...ring.map((r) => r.col)),
    r0 = Math.min(...ring.map((r) => r.row)),
    r1 = Math.max(...ring.map((r) => r.row));
  for (let col = c0; col < c1; col++) for (const row of [r0, r1]) panel(col + 1, row + 0.5, false);
  for (let row = r0; row < r1; row++) for (const col of [c0, c1]) panel(col + 0.5, row + 1, true);
  k.batch(gates);
  root.add(gates);

  // Selbstleuchtendes zeigt genau seine Farbe, auch unter dem Tone Mapping.
  for (const o of glow.children) ((o as T.Mesh).material as T.Material).toneMapped = false;
  root.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = o === gates;
  });
  root.updateMatrixWorld(true);
  return {
    root,
    tall: [...walls.tall, ...portals.flatMap(tallOf), ...slides.tall],
    // 0 = geschlossen, 1 = im Boden versunken.
    gates(open: number) {
      gates.position.y = -open * (wallHeight + 0.2);
      gates.visible = open < 1;
    },
  };
}
