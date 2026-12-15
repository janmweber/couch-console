// 3D-Ring am TV: ein Canvas, eine oder zwei Kacheln (Scissor), Over-the-Shoulder-Kameras.
// Liest den Serverzustand nur über `read()` und hält keinen eigenen Spielzustand.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BoxingView } from "../../shared/boxing.ts";
import { colors } from "../duel/Booths.tsx";
import { adaptiveQuality, disposeTree, onContextLost } from "../three/lifecycle.ts";
import { boxer, GAP, type Boxer } from "./Boxer.ts";

export type Frame = { game: BoxingView; tv: number };
type Debug = { contexts: number; memory?: { geometries: number; textures: number } };
declare global {
  interface Window {
    __boxing?: Debug;
  }
}

const RING = 6;
// Kamera dicht hinter und etwas über dem eigenen Kopf: Der halbtransparente eigene Boxer sitzt unten im Bild,
// der Gegner bleibt frei lesbar (mit 1,85 m / 2,4 m verdeckte der eigene Kopf den Gegner fast vollständig).
const CAM = { y: 2.45, back: 1.05, lookY: 1.62 };
const AI_GLOVE = "#d9dce6";

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function ring(scene: T.Scene) {
  const group = new T.Group();
  const half = RING / 2;
  // Ringboden mit Logo und Ecken-Farben.
  const floor = canvasTexture(1024, 1024, (g) => {
    g.fillStyle = "#f1ecdf";
    g.fillRect(0, 0, 1024, 1024);
    g.strokeStyle = "#d9d0bd";
    g.lineWidth = 10;
    g.strokeRect(40, 40, 944, 944);
    const corner = (x: number, y: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (x ? -170 : 170), y);
      g.lineTo(x, y + (y ? -170 : 170));
      g.fill();
    };
    corner(0, 0, "#3d7bff");
    corner(1024, 1024, "#ff4b5c");
    corner(1024, 0, "#ffffff");
    corner(0, 1024, "#ffffff");
    g.fillStyle = "#ffbf3c";
    g.beginPath();
    g.arc(512, 512, 190, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#221c34";
    g.textAlign = "center";
    g.font = "900 64px system-ui, sans-serif";
    g.fillText("COUCH", 512, 500);
    g.fillText("CONSOLE", 512, 566);
  });
  const mat = new T.Mesh(
    new T.PlaneGeometry(RING + 0.4, RING + 0.4),
    new T.MeshLambertMaterial({ map: floor }),
  );
  mat.rotation.x = -Math.PI / 2;
  mat.position.y = 0.004;
  group.add(mat);
  // Podest mit gestreifter Schürze.
  const apron = canvasTexture(512, 64, (g) => {
    g.fillStyle = "#241a4a";
    g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? "#ff4b5c" : "#3d7bff";
      g.fillRect(i * 64, 22, 64, 18);
    }
  });
  apron.wrapS = T.RepeatWrapping;
  apron.repeat.x = 2;
  const podium = new T.Mesh(
    new T.BoxGeometry(RING + 0.6, 1, RING + 0.6),
    new T.MeshLambertMaterial({ map: apron }),
  );
  podium.position.y = -0.5;
  group.add(podium);
  // Pfosten, Eckkissen und je Seite drei leicht durchhängende Seile.
  const corners = [
    [-half, -half, "#3d7bff"],
    [half, -half, "#ffffff"],
    [half, half, "#ff4b5c"],
    [-half, half, "#ffffff"],
  ] as const;
  const postGeo = new T.CylinderGeometry(0.07, 0.07, 1.5, 10);
  const padGeo = new T.BoxGeometry(0.24, 1.15, 0.24);
  const postMat = new T.MeshLambertMaterial({ color: "#c9c4d8" });
  for (const [x, z, color] of corners) {
    const post = new T.Mesh(postGeo, postMat);
    post.position.set(x, 0.75, z);
    const pad = new T.Mesh(padGeo, new T.MeshLambertMaterial({ color }));
    pad.position.set(x * 0.985, 0.84, z * 0.985);
    group.add(post, pad);
  }
  const ropes: T.BufferGeometry[][] = [[], []];
  [0.45, 0.85, 1.25].forEach((y, row) => {
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = corners[i];
      const [x1, z1] = corners[(i + 1) % 4];
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(x0, y, z0),
        new T.Vector3((x0 + x1) / 2, y - 0.05, (z0 + z1) / 2),
        new T.Vector3(x1, y, z1),
      ]);
      ropes[row === 1 ? 1 : 0].push(new T.TubeGeometry(curve, 20, 0.03, 6));
    }
  });
  ropes.forEach((list, i) => {
    const merged = mergeGeometries(list)!;
    for (const g of list) g.dispose();
    group.add(
      new T.Mesh(merged, new T.MeshLambertMaterial({ color: i ? "#ff4b5c" : "#f7f3ff" })),
    );
  });
  // Halle: dunkler Boden, Tribünenstufen.
  const hall = new T.Mesh(
    new T.PlaneGeometry(60, 60),
    new T.MeshLambertMaterial({ color: "#1b1533" }),
  );
  hall.rotation.x = -Math.PI / 2;
  hall.position.y = -1;
  group.add(hall);
  const steps: T.BufferGeometry[] = [];
  for (let side = 0; side < 4; side++)
    for (let row = 0; row < 3; row++) {
      const box = new T.BoxGeometry(14 + row * 2.2, 0.55 * (row + 1), 1.1);
      box.translate(0, -1 + (0.55 * (row + 1)) / 2, 6 + row * 1.1);
      box.rotateY((side * Math.PI) / 2);
      steps.push(box);
    }
  const stands = mergeGeometries(steps)!;
  for (const g of steps) g.dispose();
  group.add(new T.Mesh(stands, new T.MeshLambertMaterial({ color: "#2c2453" })));
  scene.add(group);
}

// Einfaches Publikum: zwei InstancedMeshes (Rumpf + Kopf), wippt sanft.
function crowd(scene: T.Scene) {
  const n = 240;
  const bodyGeo = new T.CapsuleGeometry(0.2, 0.32, 3, 8);
  const headGeo = new T.SphereGeometry(0.16, 8, 6);
  const bodies = new T.InstancedMesh(bodyGeo, new T.MeshLambertMaterial(), n);
  const heads = new T.InstancedMesh(headGeo, new T.MeshLambertMaterial(), n);
  const seats: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  const palette = [...colors, "#fff0d3", "#6a5acd", "#f2a65a"];
  const col = new T.Color();
  for (let i = 0; i < n; i++) {
    const side = i % 4,
      row = Math.floor(i / 4) % 3,
      slot = Math.floor(i / 12);
    const along = -6.5 - row + (slot / 20) * (13 + row * 2) + (row % 2) * 0.3;
    const out = 6 + row * 1.1;
    const y = -1 + 0.55 * (row + 1) + 0.36;
    const angle = (side * Math.PI) / 2;
    const x = Math.cos(angle) * along + Math.sin(angle) * out;
    const z = -Math.sin(angle) * along + Math.cos(angle) * out;
    seats.push({ x, y, z, phase: (i * 2.39) % 6.28, speed: 1.4 + (i % 5) * 0.25 });
    bodies.setColorAt(i, col.set(palette[i % palette.length]));
    heads.setColorAt(i, col.set(["#f3d3b5", "#c58c62", "#8d5a3b", "#ffe0bd"][i % 4]));
  }
  scene.add(bodies, heads);
  const m = new T.Matrix4();
  return (seconds: number, energy: number) => {
    seats.forEach((s, i) => {
      const lift = Math.max(0, Math.sin(seconds * s.speed + s.phase)) * (0.04 + energy * 0.2);
      m.makeTranslation(s.x, s.y + lift, s.z);
      bodies.setMatrixAt(i, m);
      m.makeTranslation(s.x, s.y + 0.45 + lift, s.z);
      heads.setMatrixAt(i, m);
    });
    bodies.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
  };
}

function lights(scene: T.Scene) {
  scene.add(new T.HemisphereLight("#d9dcff", "#3b2b52", 1.6));
  const cone = new T.ConeGeometry(2.2, 7, 24, 1, true);
  cone.translate(0, -3.5, 0);
  const glow = new T.MeshBasicMaterial({
    color: "#fff2cf",
    transparent: true,
    opacity: 0.06,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide,
  });
  for (const x of [-1.6, 1.6]) {
    const spot = new T.SpotLight("#fff3dc", 140, 0, 0.55, 0.6, 2);
    spot.position.set(x, 7.5, 0);
    spot.target.position.set(x * 0.2, 0, 0);
    scene.add(spot, spot.target);
    const beam = new T.Mesh(cone, glow);
    beam.position.set(x, 7.5, 0);
    beam.lookAt(x * 0.2, 0, 0);
    beam.rotateX(-Math.PI / 2);
    scene.add(beam);
  }
}

export function mount(
  canvas: HTMLCanvasElement,
  read: () => Frame,
  onLost: () => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  const debug = (window.__boxing ??= { contexts: 0 });
  debug.contexts++;
  renderer.setScissorTest(true);
  const scene = new T.Scene();
  scene.background = new T.Color("#120d26");
  scene.fog = new T.Fog("#120d26", 16, 34);
  ring(scene);
  const cheer = crowd(scene);
  lights(scene);
  const cameras = [0, 1].map(() => new T.PerspectiveCamera(58, 1, 0.05, 80));
  const overview = new T.PerspectiveCamera(50, 16 / 9, 0.1, 80);
  const quality = adaptiveQuality();
  const offLost = onContextLost(canvas, onLost);
  let hidden = document.hidden;
  const onVisibility = () => (hidden = document.hidden);
  document.addEventListener("visibilitychange", onVisibility);

  // Boxer werden bei einer neuen Partie (Revanche) neu aufgebaut, der Renderer bleibt.
  let gameId = "";
  let fighters: Boxer[] = [];
  let lastSeq = 0;
  const camX = [0, 0],
    camV = [0, 0];
  function build(game: BoxingView) {
    for (const f of fighters) {
      scene.remove(f.rig);
      disposeTree(f.rig);
      f.dispose();
    }
    fighters = game.corners.map((c, i) => {
      const b = boxer(c.character, c.seat < 0 ? AI_GLOVE : colors[(c.seat - 1) % colors.length]);
      b.rig.position.z = i === 0 ? -GAP / 2 : GAP / 2;
      b.rig.rotation.y = i === 0 ? 0 : Math.PI;
      scene.add(b.rig);
      return b;
    });
    gameId = game.id;
    lastSeq = 0;
    camX.fill(0);
    camV.fill(0);
  }

  const eye = new T.Vector3(),
    look = new T.Vector3();
  let frame = 0,
    last = performance.now();
  function draw(wall: number) {
    frame = requestAnimationFrame(draw);
    const dt = Math.max(0.001, Math.min(0.1, (wall - last) / 1000));
    last = wall;
    if (hidden) return;
    const { game, tv } = read();
    if (game.id !== gameId) build(game);
    // Jedes Ereignis genau einmal; nach Reconnect ältere als 1 s ignorieren.
    for (const e of game.events) {
      if (e.seq <= lastSeq) continue;
      if (tv - e.at < 1000) fighters.forEach((f, i) => f.react(e, i as 0 | 1, wall));
    }
    lastSeq = Math.max(lastSeq, ...game.events.map((e) => e.seq));
    fighters.forEach((f, i) =>
      f.update(game.corners[i], {
        tv,
        wall,
        dt,
        phase: game.phase,
        outcome: game.outcome,
        self: i as 0 | 1,
      }),
    );
    cheer(wall / 1000, game.phase === "fight" ? 0.35 : game.phase === "result" ? 1 : 0.15);

    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const scale = quality.scale(w);
    quality.update(dt, wall);
    const width = Math.max(2, Math.round(w * scale)),
      height = Math.max(2, Math.round(h * scale));
    if (canvas.width !== width || canvas.height !== height)
      renderer.setSize(width, height, false);

    const close = game.phase === "fight" || (game.phase === "result" && game.outcome?.method === "ko");
    if (!close) {
      // Gemeinsame Totale: langsame Kamerafahrt um den Ring.
      for (const f of fighters) f.ghost(false);
      const a = wall / 7000;
      overview.position.set(Math.sin(a) * 6.8, 3.1, Math.cos(a) * 6.8);
      overview.lookAt(0, 1.25, 0);
      overview.aspect = width / height;
      overview.updateProjectionMatrix();
      renderer.setScissor(0, 0, width, height);
      renderer.setViewport(0, 0, width, height);
      renderer.render(scene, overview);
      return;
    }
    // Eine Kachel gegen die KI (Vollbild), zwei Kacheln im 1v1.
    const owners: (0 | 1)[] = game.mode === "ai" ? [0] : [0, 1];
    const tile = Math.floor(width / owners.length);
    owners.forEach((owner, i) => {
      const me = fighters[owner];
      const cam = cameras[i];
      // Kamera folgt dem Lean zu 60 % (kritisch gedämpfte Feder, ω = 10/s).
      const target = -game.corners[owner].lean * 0.45 * 0.6;
      const omega = 10;
      camV[i] += (omega * omega * (target - camX[i]) - 2 * omega * camV[i]) * dt;
      camX[i] += camV[i] * dt;
      me.rig.updateMatrixWorld();
      me.rig.localToWorld(eye.set(camX[i], CAM.y, -CAM.back));
      me.rig.localToWorld(look.set(camX[i] * 0.3, CAM.lookY, GAP));
      const x = i * tile,
        wTile = i === owners.length - 1 ? width - x : tile;
      cam.aspect = wTile / height;
      cam.fov = cam.aspect >= 1 ? 58 : 66;
      cam.position.copy(eye);
      cam.lookAt(look);
      cam.updateProjectionMatrix();
      fighters.forEach((f, j) => f.ghost(j === owner));
      renderer.setScissor(x, 0, wTile, height);
      renderer.setViewport(x, 0, wTile, height);
      renderer.render(scene, cam);
    });
    for (const f of fighters) f.ghost(false);
  }
  frame = requestAnimationFrame(draw);

  return () => {
    cancelAnimationFrame(frame);
    offLost();
    document.removeEventListener("visibilitychange", onVisibility);
    for (const f of fighters) {
      scene.remove(f.rig);
      disposeTree(f.rig);
      f.dispose();
    }
    disposeTree(scene);
    scene.clear();
    // Prüfwert für das Browserskript: alles freigegeben, bevor der Renderer geht.
    debug.memory = {
      geometries: renderer.info.memory.geometries,
      textures: renderer.info.memory.textures,
    };
    renderer.renderLists.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    debug.contexts--;
  };
}
