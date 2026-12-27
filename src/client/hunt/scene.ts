import type { SceneLooks } from "../mii/appearance.ts";
// Lampionjagd: 3D-Split-Screen am TV (Spec 3.2–3.5). Wird per import() geladen, nie auf Handys.
// Ein Renderer, eine Szene, eine Canvas; je Fänger ein Viewport mit Scissor. `read` liefert die Host-Ansicht,
// die Szene hält keinen eigenen Spielzustand.
import * as T from "three";
import { angleDiff, finalSeconds, grid, groundOf, layout, opaque, type HuntHostView, type Pose } from "../../shared/hunt.ts";
import { release, track } from "../three/dispose.ts";
import { startLoop, type Frame } from "../three/loop.ts";
import { buildArena } from "./Arena.ts";
import { catchCamera, chaserCamera, overview } from "./cameras.ts";
import { createCover } from "./Cover.ts";
import { chaserFigure, runnerFigure } from "./Figures.ts";
import { createFx } from "./Fx.ts";
import { applyLook, lookFor } from "./looks.ts";
import { kit } from "./models.ts";
import { cheerSeconds, sample, slowMotion } from "./replay.ts";

const gap = 4; // dunkler Steg zwischen den Kacheln in CSS-Pixeln
const sweep = 1.5; // Schwenk hinter die Figur am Ende der Vorphase, Sekunden
// Leistungsstufen: Auflösung senken, zuletzt die Bildrate (Spec 3.2). loop.ts reagiert dafür zu spät.
const levels = [
  { maxFps: 60, maxPixelRatio: 1.5 },
  { maxFps: 60, maxPixelRatio: 1.1 },
  { maxFps: 60, maxPixelRatio: 0.8 },
  { maxFps: 30, maxPixelRatio: 0.8 },
];

export function mount(canvas: HTMLCanvasElement, read: () => HuntHostView, avatars: SceneLooks) {
  // Besetzung und Arena stehen je Runde fest (neue Runde = neue Szene, siehe Key in Hunt.tsx).
  const first = read();
  const f = first.chasers.length;
  const tiles = layout(f);
  const renderer = new T.WebGLRenderer({ canvas, antialias: f <= 2, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor("#0d0a16");
  const scene = new T.Scene();
  const report = track("hunt", { signal: avatars.signal, renderer, root: scene });
  const look = lookFor(first.arena);
  const fog = applyLook(renderer, scene, look);

  const g = grid(first.arena);
  // Kamerakollision gegen Mauerwerk; Rutschen sind einsehbar und nur für Figuren gesperrt.
  const shut = opaque(g, false),
    open = opaque(g, true);
  const world = kit(),
    cast = kit(f <= 2, avatars);
  const arena = buildArena(world, g, look);
  scene.add(arena.root);
  const character = (seat?: number) => first.members.find((m) => m.seat === seat)?.character ?? 0;

  const chasers = first.chasers.map((c) => {
    const fig = chaserFigure(cast, character(c.seat), c.slot, c.seat);
    scene.add(fig.root);
    return {
      seat: c.seat, slot: c.slot, fig, x: c.x, z: c.z, yaw: c.yaw, turn: 0, cam: chaserCamera(c),
      pose: c.pose as Pose, hitAt: -Infinity, dustAt: 0, splashAt: 0,
    };
  });
  const runnerSeat = first.members.find((m) => m.runner)?.seat;
  const runner = runnerFigure(cast, character(runnerSeat), runnerSeat);
  const cover = createCover(g);
  cover.apply(runner.root, cast);
  runner.root.visible = false;
  scene.add(runner.root);
  const fox = { x: 0, z: 0, yaw: 0, shown: false };
  const fx = createFx(scene);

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
  // Fang-Zeitlupe: nur, wenn die Szene den Fang miterlebt hat, nicht nach dem Neuladen.
  const witnessed = first.phase === "brief" || first.phase === "chase";
  let slow = 0, // Sekunden bis zum Treffer
    show = 0, // Sekunden bis zur Gesamtkarte
    burst = false;
  const close = new T.PerspectiveCamera(52, 16 / 9, 0.1, 160);
  let aimCatch: ReturnType<typeof catchCamera> | undefined;
  let clock = 0; // Zeit der Figuren; läuft in der Zeitlupe halb so schnell

  // Zeichnet die letzten 24 Takte aus `replay` im Vollbild, danach Konfetti und Jubel.
  function replayCatch(s: HuntHostView, time: number, dt: number, moving: boolean) {
    const replay = s.replay!;
    const hit = time >= slow;
    const last = sample(replay.runner, slow);
    for (const c of chasers) {
      const at = replay.chasers.find((r) => r.seat === c.seat)?.at;
      if (!at?.length) continue;
      const p = sample(at, time);
      Object.assign(c, { x: p.x, z: p.z, yaw: p.yaw });
      c.fig.root.position.set(p.x, 0, p.z);
      c.fig.root.rotation.y = Math.PI / 2 - p.yaw;
      const online = !!s.chasers.find((x) => x.seat === c.seat)?.online;
      // 7,5 m/s gibt es nur im Sprung; die Fängertempi liegen darunter.
      const pose = !hit && p.speed > 7 && p.speed < 8.5 ? "leap" : "run";
      c.fig.update({ t: clock, dt, speed: hit ? 0 : p.speed, turn: 0, pose, online, moving, cheer: hit && online });
    }
    const me = sample(replay.runner, time);
    runner.root.visible = true;
    runner.root.position.set(me.x, 0, me.z);
    runner.root.rotation.y = Math.PI / 2 - me.yaw;
    runner.update({ t: clock, dt, speed: hit ? 0 : me.speed, turn: 0, pose: hit ? "stun" : "run", online: true, moving });
    if (hit && !burst) {
      burst = true;
      fx.confetti(last.x, last.z);
      fx.puff(last.x, last.z, 14);
    }
    cover.off();
    fx.zoom(1);
    if (!aimCatch) {
      const path = replay.chasers.find((r) => r.seat === s.caught)?.at ?? [];
      const spots = [{ ...last, weight: 3 }];
      for (let i = path.length - 3; i >= 0; i -= 12)
        spots.push({ x: path[i], z: path[i + 1], yaw: 0, speed: 0, weight: i === path.length - 3 ? 3 : 0.5 });
      aimCatch = catchCamera(close, last.x, last.z, last.yaw, spots, open, arena.tall);
    }
    const k = Math.min(1, time / slow);
    // Blickpunkt zwischen Läufer und Fänger, zuletzt auf dem Treffer.
    const c = chasers.find((c) => c.seat === s.caught) ?? last;
    aimCatch(me.x + (c.x - me.x) * 0.4, me.z + (c.z - me.z) * 0.4, k * k, canvas.width / canvas.height);
    close.updateMatrixWorld();
    runner.face(close);
    renderer.setScissor(0, 0, canvas.width, canvas.height);
    renderer.render(scene, close);
  }

  // Pixelrechteck der Kachel einer Fängerfigur auf der Canvas (WebGL zählt von unten).
  function tileBox(c: (typeof chasers)[number]) {
    const W = canvas.width,
      H = canvas.height;
    const bar = Math.max(2, Math.round((gap * W) / Math.max(1, canvas.clientWidth) / 2) * 2);
    const w = tiles.cols === 1 ? W : Math.floor((W - bar) / 2),
      h = tiles.rows === 1 ? H : Math.floor((H - bar) / 2);
    const col = c.slot % tiles.cols,
      row = Math.floor(c.slot / tiles.cols);
    return { x: col ? W - w : 0, y: row || tiles.rows === 1 ? 0 : H - h, w, h };
  }
  function drawTile(c: (typeof chasers)[number], showRunner: boolean) {
    const { x, y, w, h } = tileBox(c);
    const { camera } = c.cam;
    camera.fov = (tiles.vfov * 180) / Math.PI;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    runner.root.visible = showRunner;
    if (showRunner) {
      cover.eye(c.x, c.z);
      runner.face(camera);
    }
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    renderer.render(scene, camera);
  }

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

    if (done && endAt < 0) {
      endAt = t;
      slow = witnessed && moving ? slowMotion(s) : 0;
      show = slow ? slow + cheerSeconds : 0;
    }
    const replaying = done && t - endAt < show;
    const step = replaying && t - endAt < slow ? dt / 2 : dt;
    clock += step;

    if (!replaying) for (const c of chasers) {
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
      const cheer = s.outcome === "gefangen" && now.online;
      c.fig.update({
        t: clock, dt, speed: live ? now.speed : 0, turn: c.turn, pose: cheer ? "run" : now.pose, online: now.online, moving, cheer,
      });
      c.cam.update(c, brief ? shut : open, front, dt, moving);
      // Staub beim Bauchplatscher und Aufprall, kleine Wölkchen in engen Kurven; der Aufprall rüttelt an der Kamera.
      if (now.pose !== c.pose) {
        if (live && moving && now.pose === "recover") fx.puff(c.x, c.z, 16);
        if (live && moving && now.pose === "stun") {
          fx.puff(c.x, c.z, 12, 2.2);
          c.hitAt = t;
        }
        c.pose = now.pose;
      }
      if (live && moving && now.pose === "run" && now.speed > 2 && Math.abs(c.turn) > 2.4 && t - c.dustAt > 0.09) {
        c.dustAt = t;
        fx.puff(c.x, c.z, 2, 0.7);
      }
      // Spritzer im Wasser, Funken auf Turbo und Staub auf der Rutsche; nur ein Wölkchen je 0,12 s.
      const under = groundOf(g, c.x, c.z);
      if (live && moving && under !== "floor" && now.speed > 1 && t - c.splashAt > 0.12) {
        c.splashAt = t;
        fx.puff(c.x, c.z, under === "slide" ? 2 : 3, under === "turbo" ? 0.5 : 1);
      }
      const jolt = moving ? Math.max(0, 1 - (t - c.hitAt) / 0.35) : 0;
      if (jolt > 0) c.cam.camera.position.y += 0.14 * jolt * Math.sin((t - c.hitAt) * 55);
    }
    fx.update(s.star, t, s.paused ? 0 : step, moving);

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
      if (!fox.shown) runner.clear();
      runner.update({
        t: clock, dt, speed: s.paused ? 0 : seen.speed, turn, pose: seen.pose, online: true, moving, wet: groundOf(g, fox.x, fox.z) === "water",
        star: s.star.state === "held", final: s.seconds <= finalSeconds,
      });
    }
    fox.shown = !!seen;

    const W = canvas.width,
      H = canvas.height;
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    renderer.clear();
    renderer.setScissorTest(true);
    let calls = 0;

    if (replaying) {
      replayCatch(s, t - endAt, step, moving);
      calls = renderer.info.render.calls;
    } else if (done) {
      const since = t - endAt - show;
      const route = s.reveal ?? [];
      const n = Math.min(beads.instanceMatrix.count, moving ? Math.ceil((since / 5) * route.length) : route.length, route.length);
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
        const home = strung >= route.length;
        runner.update({
          t: clock, dt, speed: home ? 0 : 4, turn: 0, pose: "run", online: true, moving, cheer: home && s.outcome === "entkommen",
        });
      }
      cover.off();
      fx.zoom(1);
      fog.near = 200;
      fog.far = 400;
      overview(top, W / H);
      runner.face(top);
      renderer.setScissor(0, 0, W, H);
      renderer.render(scene, top);
      calls = renderer.info.render.calls;
    } else {
      fx.zoom(1 / tiles.rows);
      for (const c of chasers) {
        // Zweite und dritte Schicht der Verdeckung: nur Kacheln aus `by`, und dort nur, was die Figur selbst sieht.
        drawTile(c, !!seen?.by.includes(c.seat));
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

  // Nur für die Browserprüfung (window.__probeEnabled, vom Prüfskript gesetzt): Kachel einer Fängerfigur mit dem Läufer an (x, z) – oder ohne ihn – rendern und
  // einen Hash der Pixel liefern. Ist der Läufer vollständig verdeckt, müssen beide Hashes gleich sein (Spec 5).
  if ((window as unknown as { __probeEnabled?: boolean }).__probeEnabled)
    (window as unknown as { __huntProbe: unknown }).__huntProbe = (
      seat: number,
      at: { x: number; z: number } | null,
      put?: { x: number; z: number; yaw: number; pose?: Pose },
    ) => {
      const c = chasers.find((k) => k.seat === seat) ?? chasers[0];
      stop();
      runner.clear();
      // Standbild: die Fängerfigur samt Kamera an einen beliebigen Ort stellen (z. B. vor und in eine Rutsche).
      if (put) {
        Object.assign(c, { x: put.x, z: put.z, yaw: put.yaw });
        c.fig.root.position.set(put.x, 0, put.z);
        c.fig.root.rotation.y = Math.PI / 2 - put.yaw;
        for (let i = 0; i < 30; i++) {
          c.fig.update({ t: i * 0.05, dt: 0.05, speed: 4, turn: 0, pose: put.pose ?? "run", online: true, moving: true });
          c.cam.update(c, open, 0, 0.05, true);
        }
      }
      if (at) {
        runner.root.position.set(at.x, 0, at.z);
        runner.root.rotation.y = Math.PI / 2 - c.yaw;
        // Funken und Stern mitrendern: alles am Läufer muss die Verdeckung durchlaufen.
        for (let i = 0; i < 12; i++) runner.update({ t: i * 0.05, dt: 0.05, speed: 4, turn: 0, pose: "run", online: true, moving: true, star: true, final: true });
      }
      renderer.setScissorTest(true);
      drawTile(c, !!at);
      const { x, y, w, h } = tileBox(c);
      const gl = renderer.getContext();
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let hash = 2166136261;
      for (let i = 0; i < px.length; i++) hash = Math.imul(hash ^ px[i], 16777619) >>> 0;
      // Bildzeit aller Kacheln (ohne Läufer), je Probe der Mittelwert über fünf Durchgänge.
      const t0 = performance.now();
      for (let i = 0; i < 5; i++) for (const k of chasers) drawTile(k, false);
      gl.finish();
      const ms = (performance.now() - t0) / 5;
      runner.root.visible = false;
      let image: string | undefined;
      if (put) {
        const crop = document.createElement("canvas");
        crop.width = w;
        crop.height = h;
        crop.getContext("2d")!.drawImage(canvas, x, canvas.height - y - h, w, h, 0, 0, w, h);
        image = crop.toDataURL("image/png");
      }
      return { hash, bytes: px.length, image, ms, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    };

  return () => {
    stop();
    document.removeEventListener("visibilitychange", reset);
    for (const c of chasers) c.fig.dispose();
    beads.dispose();
    release(renderer, scene, [world, cast, cover], report);
  };
}
