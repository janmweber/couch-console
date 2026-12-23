import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { TableKind } from "../../../shared/casino/types.ts";
import { colors } from "../../duel/Booths.tsx";
import { kit } from "../../hunt/models.ts";
import { Rig, type Shot } from "../../tavern/scene/Camera.ts";
import { disposeTree, release, track } from "../../three/dispose.ts";
import { startLoop } from "../../three/loop.ts";
import { chipPile } from "./Chips.ts";
import { scenes } from "./index.ts";
import type { SceneInput, TableScene } from "./stage.ts";
import { blob, carpet, palette } from "./textures.ts";

const floorY = -3.3; // die Tischplatte liegt auf y = 0
const wallZ = -24;
const fadeS = 0.25;
const haze = "#3a1710";

// Gemeinsame 3D-Bühne des Abends: ein Renderer, eine Halle, eine Kamera. Gewechselt wird nur der Tisch darin.
// `read` liefert die Host-Ansicht.
export function mount(canvas: HTMLCanvasElement, read: () => SceneInput) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const report = track("casino");
  const scene = new T.Scene();
  scene.background = new T.Color(haze);
  scene.fog = new T.Fog(haze, 26, 66); // lässt die hinteren Tische weich verschwinden
  const camera = new T.PerspectiveCamera(28, 16 / 9, 0.1, 120);
  const rig = new Rig(camera);

  // Spiegelungen für Messing, Lack und Kugel: rechnerisch erzeugt, keine Bilddatei.
  const pmrem = new T.PMREMGenerator(renderer);
  const studio = new RoomEnvironment();
  const environment = pmrem.fromScene(studio, 0.04);
  studio.dispose();
  pmrem.dispose();
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.75;

  const key = new T.DirectionalLight("#ffe6b8", 1.8);
  key.position.set(-6, 14, 10);
  const back = new T.DirectionalLight("#ffd29a", 0.8);
  back.position.set(5, 8, -12);
  scene.add(new T.HemisphereLight("#fff1d6", "#6b2f1c", 1.4), key, back);

  const hall = buildHall();
  scene.add(hall.root);

  let current: { kind: TableKind; table: TableScene; owned: { dispose(): void }[] } | undefined;
  let dark = 0; // 0 = hell, 1 = abgedunkelt für den Tischwechsel
  let lift = 0;

  function clearTable() {
    if (!current) return;
    scene.remove(current.table.root);
    disposeTree(current.table.root);
    for (const resource of current.owned) resource.dispose();
    current = undefined;
  }
  function swap(kind?: TableKind) {
    const left = !!current;
    clearTable();
    if (!kind) {
      // Leck-Kontrolle: Nach jeder Rückkehr in die Lounge müssen in window.__couch3d dieselben Werte stehen.
      if (left) report(renderer);
      return;
    }
    const owned: { dispose(): void }[] = [];
    const table = scenes[kind]({
      own(resource) {
        owned.push(resource);
        return resource;
      },
    });
    scene.add(table.root);
    current = { kind, table, owned };
  }

  const wide: Shot = { target: new T.Vector3(0, 1.5, -1), distance: 24, elevation: 0.19, azimuth: 0 };
  swap(read().view.table?.game.kind);

  const stop = startLoop(
    renderer,
    (frame) => {
      const { dt, now, width, height, moving } = frame;
      const input = read();
      const { phase, table } = input.view;
      const wanted = table?.game.kind;
      if (wanted === current?.kind) dark = moving ? Math.max(0, dark - dt / fadeS) : 0;
      else {
        dark = moving ? Math.min(1, dark + dt / fadeS) : 1;
        if (dark >= 1) {
          swap(wanted);
          if (!moving) dark = 0;
        }
      }
      const opacity = (1 - dark).toFixed(2);
      if (canvas.style.opacity !== opacity) canvas.style.opacity = opacity;

      wide.azimuth = moving ? 0.07 * Math.sin((now / 40_000) * Math.PI * 2) : 0;
      const stage = current?.table.update(input, frame);
      const goal = stage?.shot ?? wide;
      hall.root.visible = stage?.hall ?? true;
      hall.centre.visible = !current;

      // Schmalere Bilder brauchen mehr Abstand, damit der Tisch in der Breite passt.
      const fit = Math.max(1, 16 / 9 / (width / height));
      rig.update({ ...goal, distance: goal.distance * fit }, dt, moving, stage?.shake);
      // Rückt die Bühne in die freie Fläche zwischen den HUD-Leisten (Werte bei 1280 × 720).
      const free = current ? 68 : phase === "lounge" ? 110 : 0;
      lift += (free - lift) * (moving ? 1 - Math.exp(-dt * 3.2) : 1);
      camera.aspect = width / height;
      camera.setViewOffset(width, height, 0, lift * Math.min(width / 1280, height / 720), width, height);
      renderer.render(scene, camera);
    },
    { maxFps: 60, key: () => read().view },
  );

  return () => {
    stop();
    canvas.style.opacity = "";
    clearTable();
    release(renderer, scene, [environment, ...hall.owned], report);
  };
}

// Teppich, Mahagonitäfelung, Messingsäulen, Kronleuchter und Tische im Hintergrund.
function buildHall() {
  const k = kit();
  const root = new T.Group();
  const centre = new T.Group(); // Filztisch für Setup, Lounge und Kassensturz
  root.add(centre);
  const brass = new T.MeshStandardMaterial({ color: palette.brass, metalness: 1, roughness: 0.3 });
  const shadow = new T.MeshBasicMaterial({ map: blob(), transparent: true, depthWrite: false });
  const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shade = (parent: T.Object3D, x: number, z: number, size: number) => {
    const mesh = new T.Mesh(flat, shadow);
    mesh.position.set(x, floorY + 0.02, z);
    mesh.scale.setScalar(size);
    parent.add(mesh);
  };

  const rug = carpet();
  rug.repeat.set(34, 24);
  const floor = new T.Mesh(new T.PlaneGeometry(110, 78).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: rug }));
  floor.position.set(0, floorY, 6);
  root.add(floor);

  // Rückwand: Täfelung mit Kassetten, darüber dunkelgrüne Tapete.
  const wall = new T.Group();
  k.box(wall, "#1d4a38", 0, 8, wallZ, 100, 24, 0.4);
  k.box(wall, "#5a2417", 0, floorY + 3, wallZ + 0.3, 100, 6, 0.3);
  k.box(wall, "#7a3621", 0, floorY + 6.1, wallZ + 0.45, 100, 0.35, 0.7);
  k.box(wall, "#431a10", 0, floorY + 0.35, wallZ + 0.5, 100, 0.7, 0.4);
  for (let x = -46; x <= 46; x += 4) {
    k.box(wall, "#3f180e", x, floorY + 3.2, wallZ + 0.46, 3.2, 4.4, 0.08);
    k.box(wall, "#6f2f1d", x, floorY + 3.2, wallZ + 0.52, 2.7, 3.9, 0.08);
  }
  root.add(k.batch(wall));

  const pillars = [-28, -17, -6, 6, 17, 28];
  const shafts = new T.InstancedMesh(new T.CylinderGeometry(0.55, 0.62, 18, 24), brass, pillars.length);
  const matrix = new T.Matrix4();
  const feet = new T.Group();
  pillars.forEach((x, i) => {
    shafts.setMatrixAt(i, matrix.makeTranslation(x, floorY + 9.8, wallZ + 2.4));
    k.box(feet, "#431a10", x, floorY + 0.5, wallZ + 2.4, 2, 1, 2);
    k.box(feet, "#5a2417", x, floorY + 1.05, wallZ + 2.4, 1.6, 0.3, 1.6);
    shade(root, x, wallZ + 2.6, 4.6);
  });
  root.add(shafts, k.batch(feet));

  // Zwei Kronleuchter
  for (const x of [-10, 10]) {
    const lamp = new T.Group();
    lamp.position.set(x, 3.4, -12);
    for (const [r, y] of [[2.1, 0], [1.2, 0.9]]) {
      const hoop = new T.Mesh(new T.TorusGeometry(r, 0.07, 8, 48).rotateX(Math.PI / 2), brass);
      hoop.position.y = y;
      lamp.add(hoop);
    }
    const chain = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 14, 8), brass);
    chain.position.y = 7;
    lamp.add(chain);
    const bulbs = new T.Group();
    for (let i = 0; i < 20; i++) {
      const [r, y, n] = i < 12 ? [2.1, 0.24, 12] : [1.2, 1.14, 8];
      const a = (i / n) * Math.PI * 2;
      k.ball(bulbs, "#ffe7b0", Math.cos(a) * r, y, Math.sin(a) * r, 0.13, 0.2, 0.13);
    }
    lamp.add(k.batch(bulbs, true));
    root.add(lamp);
  }

  // Tische im Hintergrund
  const others = new T.Group();
  for (const [x, z] of [[-13, -8], [13, -8], [-6.5, -16], [6.5, -16], [-20, -15], [20, -15]]) {
    k.tube(others, "#431a10", x, -1.9, z, 0.9, 2.8, 0.6, 14);
    k.tube(others, "#5a2417", x, -0.36, z, 2.9, 0.4, 3, 28);
    k.tube(others, "#12734f", x, -0.13, z, 2.7, 0.08, 2.7, 28);
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + x;
      k.tube(others, i % 2 ? "#f7efdc" : "#c0272d", x + Math.cos(a) * 1.6, 0.05, z + Math.sin(a) * 1.6, 0.2, 0.3, 0.2, 10);
    }
    shade(root, x, z, 8.4);
  }
  root.add(k.batch(others));

  // Mitte: Filztisch mit Jetonstapeln
  const table = new T.Group();
  k.tube(table, "#431a10", 0, -1.9, 0, 1.4, 2.8, 0.9, 24);
  k.tube(table, "#5a2417", 0, -0.3, 0, 3.7, 0.5, 3.8, 56);
  k.tube(table, "#12734f", 0, -0.03, 0, 3.4, 0.08, 3.4, 56);
  const hoop = new T.Mesh(new T.TorusGeometry(3.45, 0.06, 8, 72).rotateX(Math.PI / 2), brass);
  hoop.position.y = 0;
  shade(centre, 0, 0, 11);
  const pile = chipPile(96);
  colors.forEach((color, i) => {
    const a = (i / colors.length) * Math.PI * 2 + 0.3;
    for (let c = 0; c < 4 + ((i * 5) % 8); c++)
      pile.add(Math.cos(a) * 1.9, 0.01, Math.sin(a) * 1.5, 0.42, color, c, i * 17);
  });
  pile.commit();
  centre.add(k.batch(table), hoop, pile.root);

  return { root, centre, owned: [k, pile, shafts] };
}
