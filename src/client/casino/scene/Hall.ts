import type { SceneLooks } from "../../mii/appearance.ts";
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { CasinoView, TableKind } from "../../../shared/casino/types.ts";
import { colors } from "../../duel/Booths.tsx";
import { kit } from "../../hunt/models.ts";
import { Rig, type Shot } from "../../tavern/scene/Camera.ts";
import { project } from "../../three/anchors.ts";
import { disposeTree, release, track } from "../../three/dispose.ts";
import { startLoop } from "../../three/loop.ts";
import { clock } from "../clock.ts";
import { chipPile } from "./Chips.ts";
import { confetti } from "./Effects.ts";
import { seated, type Mood, type Seated } from "./Guests.ts";
import { scenes } from "./index.ts";
import { labelLayout } from "./labels.ts";
import type { SceneInput, TableScene } from "./stage.ts";
import { blob, carpet, halo, palette } from "./textures.ts";

const floorY = -3.3; // die Tischplatte liegt auf y = 0
const wallZ = -24;
const fadeS = 0.25;
const haze = "#3a1710";

// Gemeinsame 3D-Bühne des Abends: ein Renderer, eine Halle, eine Kamera. Gewechselt wird nur der Tisch darin.
// `read` liefert die Host-Ansicht, `labels` den Kasten mit den HUD-Schildern (data-anchor).
export function mount(canvas: HTMLCanvasElement, read: () => SceneInput, labels: () => HTMLElement | null, avatars: SceneLooks) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene = new T.Scene();
  const report = track("casino", { signal: avatars.signal, renderer, root: scene });
  const backdrop = new T.Color(haze);
  const fog = new T.Fog(haze, 26, 66); // lässt die hinteren Tische weich verschwinden
  scene.background = backdrop;
  const air = new T.FogExp2(haze, 0.01); // Dunst der Außenkulissen
  scene.fog = fog;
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
  const lamps = new T.Group(); // nur in der Halle, Außenkulissen haben eigenes Licht
  lamps.add(new T.HemisphereLight("#fff1d6", "#6b2f1c", 1.4), key, back);
  scene.add(lamps);

  const hall = buildHall(avatars);
  scene.add(hall.root);

  let current: { kind: TableKind; table: TableScene; owned: { dispose(): void }[] } | undefined;
  let dark = 0; // 0 = hell, 1 = abgedunkelt für den Tischwechsel
  let lift = 0;
  let side = 0;
  let indoors = true; // zuletzt gezeigte Kulisse, ein Wechsel nach draußen ist ein harter Schnitt
  let cut: string | undefined;
  const anchors = new Map<string, T.Vector3>();
  const arrange = labelLayout();
  const spot = new T.Vector3();

  function clearTable() {
    if (!current) return;
    scene.remove(current.table.root);
    const seen = disposeTree(current.table.root);
    for (const resource of current.owned) if (!seen.has(resource)) resource.dispose();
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
      avatars,
      own(resource) {
        owned.push(resource);
        return resource;
      },
      anchor(key, x, y, z) {
        const at = anchors.get(key);
        if (at) at.set(x, y, z);
        else anchors.set(key, new T.Vector3(x, y, z));
      },
    });
    scene.add(table.root);
    current = { kind, table, owned };
  }

  // Kamera ohne Tisch: weit in der Halle, in der Lounge nah am Filztisch mit den Gästen.
  const wide: Shot = { target: new T.Vector3(0, 1.5, -1), distance: 24, elevation: 0.19, azimuth: 0 };
  const cosy: Shot = { target: new T.Vector3(0, 1.2, -1.5), distance: 22, elevation: 0.19, azimuth: 0 };
  // Weich nachgeführtes Ziel des Rigs: Fahrten beginnen dadurch sanft statt mit einem Ruck.
  const aim: Shot = { target: new T.Vector3(), distance: 0, elevation: 0, azimuth: 0 };
  let aimed = false;
  function steer(to: Shot, fit: number, dt: number, direct: boolean) {
    const k = direct || !aimed ? 1 : 1 - Math.exp(-dt * 6);
    aimed = true;
    aim.target.lerp(to.target, k);
    aim.distance += (to.distance * fit - aim.distance) * k;
    aim.elevation += (to.elevation - aim.elevation) * k;
    aim.azimuth += (to.azimuth - aim.azimuth) * k;
  }
  swap(read().view.table?.game.kind);

  const stop = startLoop(
    renderer,
    (frame) => {
      const { dt, width, height, moving } = frame;
      const now = clock.now(); // steht in der Pause, damit erstarrt die ganze Bühne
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

      wide.azimuth = cosy.azimuth = moving ? 0.07 * Math.sin((now / 40_000) * Math.PI * 2) : 0;
      anchors.clear();
      const stage = current?.table.update(input, { ...frame, now });
      const goal = stage?.shot ?? (phase === "lounge" ? cosy : wide);
      hall.root.visible = stage?.hall ?? true;
      hall.centre.visible = !current;
      if (hall.root.visible) hall.update(current ? undefined : input.view, now, moving);

      // Schmalere Bilder brauchen mehr Abstand, damit der Tisch in der Breite passt.
      const fit = Math.max(1, 16 / 9 / (width / height));
      const inside = stage?.hall ?? true;
      const scenery = inside !== indoors;
      const jump = scenery || (stage?.cut !== undefined && stage.cut !== cut);
      steer(goal, fit, dt, jump || !moving || !!stage?.follow);
      // Eine neue Kulisse beginnt etwas weiter weg, die Kamera fährt im Aufblenden heran.
      const start = scenery && moving ? { ...aim, distance: aim.distance * 1.18, elevation: aim.elevation + 0.05 } : aim;
      rig.update(start, dt, moving && !jump, stage?.shake);
      indoors = inside;
      cut = stage?.cut;
      const sky = stage?.sky;
      backdrop.set(sky?.color ?? haze);
      lamps.visible = !sky;
      scene.fog = sky ? air : fog;
      if (sky) {
        air.color.copy(backdrop);
        air.density = sky.haze;
      }
      // Rückt die Bühne in die freie Fläche zwischen den HUD-Leisten (Werte bei 1280 × 720).
      const free = current ? 68 : phase === "lounge" ? 150 : 0;
      const glide = moving && !jump ? 1 - Math.exp(-dt * 3.2) : 1;
      lift += (free - lift) * glide;
      side += ((stage?.side ?? 0) - side) * glide;
      const px = Math.min(width / 1280, height / 720);
      camera.aspect = width / height;
      camera.setViewOffset(width, height, -side * px, lift * px, width, height);
      renderer.render(scene, camera);

      arrange(
        labels(),
        (key) => {
          const at = anchors.get(key);
          return at && project(spot.copy(at), camera, width, height);
        },
        frame,
      );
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
function buildHall(avatars: SceneLooks) {
  const k = kit(false, avatars);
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

  // Lichthöfe an den Leuchtern und warme Flecken auf dem Teppich darunter
  const glow = halo();
  const shine = new T.MeshBasicMaterial({
    map: glow,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const pool = shine.clone();
  pool.opacity = 0.32;
  const upright = new T.PlaneGeometry(1, 1);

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
    const aura = new T.Mesh(upright, shine);
    aura.position.set(0, 0.5, 0.4);
    aura.scale.set(10, 6.5, 1);
    lamp.add(aura);
    root.add(lamp);
    const patch = new T.Mesh(flat, pool);
    patch.position.set(x, floorY + 0.03, -10);
    patch.scale.set(17, 1, 13);
    root.add(patch);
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
  const party = confetti();
  centre.add(party.mesh);

  // Gäste am Filztisch. Sie bleiben den ganzen Abend stehen und sind an den Spieltischen nur ausgeblendet.
  const company = new Map<number, Seated>();
  let partyKey = "";
  let partyAt = 0;
  // `view` fehlt, solange ein Spieltisch in der Halle steht.
  function update(view: CasinoView | undefined, now: number, moving: boolean) {
    const t = moving ? now / 1000 : 0;
    shine.opacity = 0.62 + (moving ? 0.04 * Math.sin(t * 1.7) + 0.025 * Math.sin(t * 5.3) : 0);
    if (!view) return;
    const { accounts, summary } = view;
    accounts.forEach((account, i) => {
      let entry = company.get(account.seat);
      if (!entry) {
        entry = seated(k, account.character, account.seat);
        shade(entry.group, 0, 0, 2.4);
        centre.add(entry.group);
        company.set(account.seat, entry);
      }
      const a = Math.PI / 2 + ((accounts.length - 1) / 2 - i) * Math.min(0.42, 2.3 / Math.max(1, accounts.length - 1));
      const [x, z] = [Math.cos(a) * 4.9, -Math.sin(a) * 4.5];
      entry.group.position.set(x, 0, z);
      entry.group.rotation.y = Math.atan2(-x, 9 - z);
      const rank = summary?.ranks.find((r) => r.seat === account.seat)?.rank;
      const mood: Mood = rank === undefined ? "calm" : rank === 1 ? "cheer" : account.net < 0 ? "sad" : "calm";
      entry.figure.mood(t, mood);
      entry.group.visible = true;
    });
    for (const [seat, { group }] of company) if (!accounts.some((a) => a.seat === seat)) group.visible = false;
    const key = summary ? view.id : "";
    if (key !== partyKey) partyAt = now;
    partyKey = key;
    party.update(summary && moving ? now - partyAt : -1, 0, floorY, -1, 17, 11);
  }

  return { root, centre, update, owned: [k, pile, shafts, party] };
}
