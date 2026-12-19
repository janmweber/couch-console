// Lampionjagd: 3D-Split-Screen am TV (Spec 3.2–3.5). Wird per import() geladen, nie auf Handys.
// Ein Renderer, eine Szene, eine Canvas; je Fänger ein Viewport mit Scissor. `read` liefert die Host-Ansicht,
// die Szene hält keinen eigenen Spielzustand.
import * as T from "three";
import { angleDiff, grid, layout, solidFor, type HuntHostView } from "../../shared/hunt.ts";
import { release, track } from "../three/dispose.ts";
import { startLoop, type Frame } from "../three/loop.ts";
import { buildArena, fogColor } from "./Arena.ts";
import { chaserCamera, overview } from "./cameras.ts";
import { createCover } from "./Cover.ts";
import { chaserFigure, runnerFigure } from "./Figures.ts";
import { kit } from "./models.ts";

const gap = 4; // dunkler Steg zwischen den Kacheln in CSS-Pixeln
const sweep = 1.5; // Schwenk hinter die Figur am Ende der Vorphase, Sekunden
// Leistungsstufen: Auflösung senken, zuletzt die Bildrate (Spec 3.2). loop.ts reagiert dafür zu spät.
const levels = [
  { maxFps: 60, maxPixelRatio: 1.5 },
  { maxFps: 60, maxPixelRatio: 1.1 },
  { maxFps: 60, maxPixelRatio: 0.8 },
  { maxFps: 30, maxPixelRatio: 0.8 },
];

export function mount(canvas: HTMLCanvasElement, read: () => HuntHostView) {
  // Besetzung und Arena stehen je Runde fest (neue Runde = neue Szene, siehe Key in Hunt.tsx).
  const first = read();
  const f = first.chasers.length;
  const tiles = layout(f);
  const renderer = new T.WebGLRenderer({ canvas, antialias: f <= 2, powerPreference: "high-performance" });
  const report = track("hunt");
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor("#0d0a16");
  const scene = new T.Scene();
  const fog = new T.Fog(fogColor, 22, 62);
  scene.fog = fog;
  const sun = new T.DirectionalLight("#ffd3a1", 1.9);
  sun.position.set(-9, 12, 6);
  scene.add(new T.HemisphereLight("#fff0e0", "#6a5268", 2.1), sun);

  const g = grid(first.arena);
  const shut = solidFor(g, false),
    open = solidFor(g, true);
  const world = kit(),
    cast = kit(f <= 2);
  const arena = buildArena(world, g);
  scene.add(arena.root);
  const character = (seat?: number) => first.members.find((m) => m.seat === seat)?.character ?? 0;

  const chasers = first.chasers.map((c) => {
    const fig = chaserFigure(cast, character(c.seat), c.slot);
    scene.add(fig.root);
    return { seat: c.seat, slot: c.slot, fig, x: c.x, z: c.z, yaw: c.yaw, turn: 0, cam: chaserCamera(c) };
  });
  const runner = runnerFigure(cast, character(first.members.find((m) => m.runner)?.seat));
  const cover = createCover(g);
  cover.apply(runner.root);
  runner.root.visible = false;
  scene.add(runner.root);
  const fox = { x: 0, z: 0, yaw: 0, shown: false };

  // Route der Auflösung als wachsende Lampionkette.
  const beads = new T.InstancedMesh(
    new T.IcosahedronGeometry(0.17, 1),
    new T.MeshBasicMaterial({ color: "#ffb347", depthTest: false, fog: false, transparent: true }),
    400,
  );
  beads.frustumCulled = false;
  beads.renderOrder = 5;
  beads.count = 0;
  scene.add(beads);
  let strung = 0;
  const matrix = new T.Matrix4();
  const top = new T.PerspectiveCamera(34, 16 / 9, 1, 200);

  let shownSecond = -1,
    secondAt = 0,
    startAt = first.phase === "brief" ? Infinity : -Infinity,
    endAt = -1;

  function draw({ now, dt, moving }: Frame) {
    const s = read();
    const t = now / 1000;
    const ease = moving ? 1 - Math.exp(-dt * 18) : 1;
    const brief = s.phase === "brief",
      done = s.phase === "result" || s.phase === "finished";

    // Vorphase: Restzeit aus dem Sekundenwechsel des Servers, dazwischen lokal fortgeschrieben.
    if (s.seconds !== shownSecond) {
      shownSecond = s.seconds;
      secondAt = t;
    }
    const rest = brief && !s.paused ? Math.max(s.seconds - 1, s.seconds - (t - secondAt)) : s.seconds;
    const front = brief ? Math.min(1, rest / sweep) : 0;
    if (!brief && startAt === Infinity) startAt = t;
    arena.gates(brief ? 0 : moving ? Math.min(1, Math.max(0, (t - startAt) / 0.6)) : 1);

    for (const c of chasers) {
      const now = s.chasers.find((x) => x.seat === c.seat);
      if (!now) continue;
      const before = c.yaw;
      c.x += (now.x - c.x) * ease;
      c.z += (now.z - c.z) * ease;
      c.yaw += angleDiff(now.yaw, c.yaw) * ease;
      c.turn = dt > 0 ? angleDiff(c.yaw, before) / dt : 0;
      const live = s.phase === "chase" && !s.paused;
      c.fig.root.position.set(c.x, 0, c.z);
      // Nur fürs Auge: In der Vorphase blickt die Figur in die Kamera und dreht sich mit dem Schwenk um.
      const look = front > 0 ? c.yaw + angleDiff(c.cam.front, c.yaw) * front : c.yaw;
      c.fig.root.rotation.y = Math.PI / 2 - look;
      c.fig.update({ t, dt, speed: live ? now.speed : 0, turn: c.turn, pose: now.pose, online: now.online, moving });
      c.cam.update(c, brief ? shut : open, front, dt, moving);
    }

    // Läufer nur aus gesendeten Daten: taucht er wieder auf, springt er ohne Gleiten an seine Position.
    const seen = s.runner;
    if (seen) {
      const k = fox.shown ? ease : 1;
      const before = fox.yaw;
      fox.x += (seen.x - fox.x) * k;
      fox.z += (seen.z - fox.z) * k;
      fox.yaw += angleDiff(seen.yaw, fox.yaw) * k;
      runner.root.position.set(fox.x, 0, fox.z);
      runner.root.rotation.y = Math.PI / 2 - fox.yaw;
      const turn = fox.shown && dt > 0 ? angleDiff(fox.yaw, before) / dt : 0;
      runner.update({ t, dt, speed: s.paused ? 0 : seen.speed, turn, pose: seen.pose, online: true, moving });
    }
    fox.shown = !!seen;

    const W = canvas.width,
      H = canvas.height;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.clear();
    renderer.setScissorTest(true);
    let calls = 0;

    if (done) {
      if (endAt < 0) endAt = t;
      const route = s.reveal ?? [];
      const n = Math.min(beads.instanceMatrix.count, moving ? Math.ceil(((t - endAt) / 5) * route.length) : route.length, route.length);
      for (; strung < n; strung++) {
        matrix.makeTranslation(route[strung].x, 1.2, route[strung].z);
        beads.setMatrixAt(strung, matrix);
        beads.instanceMatrix.needsUpdate = true;
      }
      beads.count = strung;
      const last = route[Math.max(0, strung - 1)];
      runner.root.visible = !!last;
      if (last) {
        runner.root.position.set(last.x, 0, last.z);
        runner.update({ t, dt, speed: strung < route.length ? 4 : 0, turn: 0, pose: "run", online: true, moving });
      }
      cover.off();
      fog.near = 200;
      fog.far = 400;
      overview(top, W / H);
      runner.face(top);
      renderer.setScissor(0, 0, W, H);
      renderer.render(scene, top);
      calls = renderer.info.render.calls;
    } else {
      const bar = Math.max(2, Math.round((gap * W) / Math.max(1, canvas.clientWidth) / 2) * 2);
      const w = tiles.cols === 1 ? W : Math.floor((W - bar) / 2),
        h = tiles.rows === 1 ? H : Math.floor((H - bar) / 2);
      for (const c of chasers) {
        const col = c.slot % tiles.cols,
          row = Math.floor(c.slot / tiles.cols);
        const x = col ? W - w : 0,
          y = row || tiles.rows === 1 ? 0 : H - h; // WebGL zählt von unten
        const { camera } = c.cam;
        camera.fov = (tiles.vfov * 180) / Math.PI;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        // Zweite und dritte Schicht der Verdeckung: nur Kacheln aus `by`, und dort nur, was die Figur selbst sieht.
        runner.root.visible = !!seen?.by.includes(c.seat);
        if (runner.root.visible) {
          cover.eye(c.x, c.z);
          runner.face(camera);
        }
        renderer.setViewport(x, y, w, h);
        renderer.setScissor(x, y, w, h);
        renderer.render(scene, camera);
        calls = Math.max(calls, renderer.info.render.calls);
      }
    }
    measure(dt, calls);
  }

  // Mittelwert über 2 s; reicht er nicht, startet die Schleife mit der nächsten Stufe neu.
  const budget = 1 / (f <= 2 ? 45 : 32);
  let level = 0,
    time = 0,
    frames = 0,
    before = 0, // Bildzeit der vorigen Stufe
    settled = false;
  let stop = () => {};
  function measure(dt: number, calls: number) {
    time += dt;
    frames++;
    if (time < 2) return;
    const mean = time / frames;
    // Für die Browserprüfung ablesbar.
    Object.assign(canvas.dataset, { fps: (1 / mean).toFixed(0), level: String(level), calls: String(calls) });
    time = frames = 0;
    if (settled || document.hidden || still.matches) return;
    const next = mean <= budget ? level : before && mean > before * 0.95 ? -1 : level + 1;
    if (next === level || next >= levels.length) return;
    if (next < 0) {
      // Die niedrigere Auflösung brachte nichts: Der Bildschirm selbst ist langsamer (z. B. 30 Hz). Volle Qualität zurück.
      settled = true;
      level = 0;
    } else {
      before = mean;
      level = next;
    }
    stop();
    run();
  }
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  // Nach einem verborgenen Tab zählt die Messung neu.
  const reset = () => void (time = frames = 0);
  document.addEventListener("visibilitychange", reset);
  function run() {
    stop = startLoop(renderer, draw, { ...levels[level], key: read });
  }
  run();

  return () => {
    stop();
    document.removeEventListener("visibilitychange", reset);
    for (const c of chasers) c.fig.dispose();
    beads.dispose();
    release(renderer, scene, [world, cast, cover], report);
  };
}
