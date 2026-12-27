import type { SceneLooks } from "../../mii/appearance.ts";
// Eisschollen-Arena: 3D-Diorama am TV (Spec 3.1 bis 3.5). Wird per import() geladen, nie auf Handys. Eine Szene
// lebt für die ganze Partie; sie hält keinen Spielzustand, sondern liest Ansicht und Interpolation.
import * as T from "three";
import { countTicks, radii, startRadius, tps, type IcePhase, type IceTvView } from "../../../shared/ice.ts";
import { colors } from "../../duel/Booths.tsx";
import { kit, texture } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import type { Motion } from "../motion.ts";
import { grayMaterial, iceFigure } from "./Figures.ts";
import { createFloe } from "./Floe.ts";
import { createFx } from "./Fx.ts";
import { createMods } from "./Mods.ts";
import { createSea, haze, seaY } from "./Sea.ts";
import { createShore } from "./Shore.ts";

const elevation = (50 * Math.PI) / 180,
  fov = 32,
  tanV = Math.tan((fov * Math.PI) / 360),
  minFit = 4; // näher als eine 4-m-Scholle geht die Kamera nie heran
const popupMs = 1200,
  hitstopFrom = 7; // m/s Aufprall
// Leistungsstufen wie in hunt/scene.ts: erst die Auflösung senken, zuletzt die Bildrate.
const levels = [
  { maxFps: 60, maxPixelRatio: 1.5 },
  { maxFps: 60, maxPixelRatio: 1.1 },
  { maxFps: 60, maxPixelRatio: 0.8 },
  { maxFps: 30, maxPixelRatio: 0.8 },
];
const budget = 1 / 45; // längste mittlere Bildzeit, bevor es eine Stufe hinuntergeht

// Mit jedem gebrochenen Ring wird es später: vom hellen Nachmittag bis in die Dämmerung.
const noon = { sun: "#fff0d8", sky: "#e6f3ff", sea: "#6fb4d0" },
  night = { sun: "#ffcbb0", sky: "#d3dcff", sea: "#4f7dc0" };

// Kameraabstand, bei dem eine Scholle mit Radius r samt Figuren zwischen HUD und Bildrändern Platz hat.
function distance(r: number, aspect: number) {
  const sin = Math.sin(elevation),
    cos = Math.cos(elevation);
  return Math.max((r * sin) / (0.86 * tanV) + r * cos, r / (0.62 * tanV * aspect) + r * 0.3);
}

const smooth = (k: number) => {
  const c = Math.min(1, Math.max(0, k));
  return c * c * (3 - 2 * c);
};

// Kamerafahrten vor Runde 1 und im Finale (Spec 3.1). Liefert je Bild, wie weit die Kamera beim Himmel ist: 1 = flach über
// dem Wasser mit Polarlicht, 0 = Kampfansicht. Bei reduzierter Bewegung wird geschnitten statt gefahren.
function createTour() {
  let clock = 0;
  let phase: IcePhase | undefined, count: number | undefined;
  let opening: { done: number; until: number } | undefined, // done 0..1; until: spätestens dann ist die Kampfansicht erreicht
    closing: number | undefined; // Sekunden seit dem Finale
  const up = 1.3,
    leave = 3.8,
    down = 1.8;
  return (view: IceTvView, dt: number, moving: boolean) => {
    clock += dt;
    // Nur wer den Anfang wirklich miterlebt, sieht die Fahrt; nach dem Neuladen geht es direkt in den Kampf.
    if (phase === undefined && view.phase === "roundIntro" && view.round === 1 && (view.count ?? 3) === 3)
      opening = { done: 0, until: Infinity };
    if (phase !== undefined && phase !== "finished" && view.phase === "finished") closing = 0;
    // Der Countdown gibt den Takt vor, damit die Kamera auch nach langsamem Laden vor „LOS!“ steht.
    if (opening && (count !== view.count || opening.until === Infinity))
      opening.until = clock + ((view.count ?? 0) * countTicks) / tps - 0.25;
    phase = view.phase;
    count = view.count;
    if (opening) {
      const left = opening.until - clock;
      opening.done = view.phase !== "roundIntro" || left <= dt ? 1 : opening.done + (1 - opening.done) * (dt / left);
      const { done } = opening;
      if (done >= 1) opening = undefined;
      return moving ? 1 - smooth((done - 0.22) / 0.78) : done < 0.45 ? 1 : 0;
    }
    if (closing !== undefined) {
      closing += dt;
      const s = closing;
      if (s >= leave + down) closing = undefined;
      return moving ? smooth(s / up) * (1 - smooth((s - leave) / down)) : s < leave ? 1 : 0;
    }
    return 0;
  };
}

export function mount(canvas: HTMLCanvasElement, read: () => IceTvView, motion: Motion, layer: HTMLElement, avatars: SceneLooks) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(haze);
  const scene = new T.Scene();
  const report = track("ice", { signal: avatars.signal, renderer, root: scene });
  const camera = new T.PerspectiveCamera(fov, 16 / 9, 0.5, 140);

  // Drei Lichter: Himmel, warme Sonne schräg von vorn, kühles Randlicht von hinten.
  const sky = new T.HemisphereLight(noon.sky, noon.sea, 1.2);
  const sun = new T.DirectionalLight(noon.sun, 2);
  sun.position.set(-8, 12, 6);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 32 });
  const rim = new T.DirectionalLight("#b9a8ff", 0.9);
  rim.position.set(6, 7, -11);
  scene.add(sky, sun, rim);

  const k = kit(true, avatars);
  const gray = grayMaterial();
  const floe = createFloe();
  const start = startRadius(read().seats.length);
  const shore = createShore(start);
  const sea = createSea(shore.isles);
  const mods = createMods();
  const fx = createFx();
  scene.add(floe.root, sea.root, shore.root, mods.root, fx.root);
  mods.root.traverse((o) => (o.castShadow = o instanceof T.Mesh && o.material instanceof T.MeshLambertMaterial));
  // Weicher Schatten als Decal, eine Textur für alle.
  const shade = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 62);
    g.addColorStop(0, "#0b2236");
    g.addColorStop(1, "#0b223600");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });

  // Die Teilnehmer stehen ab „Los geht’s“ fest, erst danach wird die Szene gemountet.
  const hue = (seat: number) => colors[(seat - 1) % colors.length];
  const cast = read().seats.map(({ seat, name, character }) => {
    const figure = iceFigure(k, character, seat, hue(seat), shade, gray);
    figure.root.visible = figure.ground.visible = false;
    scene.add(figure.root, figure.ground);
    const tag = document.createElement("div");
    tag.className = "ic-tag";
    tag.style.setProperty("--seat", hue(seat));
    tag.textContent = name;
    layer.append(tag);
    return { seat, figure, tag };
  });

  const popups: { el: HTMLElement; x: number; z: number; at: number }[] = [];
  function knocked(by: number, x: number, z: number, now: number) {
    const el = document.createElement("div");
    el.className = "ic-pop";
    el.style.setProperty("--seat", hue(by));
    el.textContent = "+1 KO";
    layer.append(el);
    popups.push({ el, x, z, at: now });
  }

  const tour = createTour();
  const v = new T.Vector3(),
    from = new T.Vector3(),
    aim = new T.Quaternion(),
    tone = new T.Color(),
    tone2 = new T.Color();
  let dusk = 0;
  let fit = 0; // gezeigter Radius, 0 = noch keiner
  let round = -1;

  function draw({ now, dt, width, height, moving }: Frame) {
    const view = read();
    measure(dt);
    const frame = motion.sample(now);
    if (!frame) return;
    const t = now / 1000;
    if (frame.round !== round) {
      round = frame.round;
      for (const c of cast) c.figure.reset();
      for (const { el } of popups.splice(0)) el.remove();
      fx.clear();
    }
    for (const e of frame.events)
      if (e.kind === "splash") {
        cast.find((c) => c.seat === e.seat)?.figure.drop(e.x, e.z, e.vx, e.vz);
        if (e.by !== undefined) knocked(e.by, e.x, e.z, now);
      } else if (e.kind === "hit" || e.kind === "bump") {
        if (e.kind === "bump") mods.bump(e.post);
        for (const c of cast) if (e.kind === "bump" ? c.seat === e.seat : c.seat === e.a || c.seat === e.b) c.figure.bounce();
        shore.cheer(e.power / 14);
        fx.hit(e.x, e.z, e.power, moving);
        fx.jolt(e.power / 13);
        if (moving && e.power >= hitstopFrom) motion.hitstop(now);
      } else if (e.kind === "dash") {
        const b = frame.bodies.find((p) => p.seat === e.seat);
        if (b) fx.dash(b.x, b.z, b.yaw, moving);
      } else if (e.kind === "break") {
        const outer = Math.min(...radii.filter((r) => r > e.radius + 0.01));
        fx.shatter(e.radius, outer, moving);
        fx.jolt(0.6);
        shore.cheer(0.7);
        if (moving)
          for (let n = 0; n < 3; n++) {
            const angle = ((n + Math.random() * 0.6) / 3) * 2 * Math.PI;
            sea.ripple(Math.cos(angle) * outer, Math.sin(angle) * outer, 0.5);
          }
      }

    const ended = view.phase === "roundEnd" || view.phase === "finished";
    let reach = Math.max(minFit, frame.floe.safe);
    for (const c of cast) {
      const b = frame.bodies.find((p) => p.seat === c.seat);
      if (!b) {
        c.figure.root.visible = c.figure.ground.visible = false;
        continue;
      }
      // Bei reduzierter Bewegung folgt der Ausschnitt nur der Scholle, sonst ruckte er mit jeder Figur an der Kante.
      if (b.state !== "out" && moving) reach = Math.max(reach, Math.min(9, Math.hypot(b.x, b.z)));
      const wet = c.figure.update(b, {
        t,
        dt: view.paused ? 0 : dt,
        moving,
        cheer: ended && b.state === "in",
        online: !!view.seats.find((p) => p.seat === c.seat)?.online,
      });
      if (wet) {
        sea.ripple(wet.x, wet.z, 1);
        fx.splash(wet.x, wet.z, moving);
        fx.jolt(0.35);
        shore.cheer(1);
      }
      if (view.phase === "finished" && b.state === "in" && !view.paused) fx.party(b.x, b.z, dt, moving);
    }
    floe.update(frame.floe, frame.round, t, moving, view.mod === "glatt");
    mods.update(frame, { dt: view.paused ? 0 : dt, moving });
    const late = view.phase === "finished" ? 0.45 : 1 - Math.min(1, frame.floe.safe / start);
    dusk += (late - dusk) * (moving ? 1 - Math.exp(-dt * 0.8) : 1);
    sun.color.copy(tone.set(noon.sun)).lerp(tone2.set(night.sun), dusk);
    sky.color.copy(tone.set(noon.sky)).lerp(tone2.set(night.sky), dusk);
    sky.groundColor.copy(tone.set(noon.sea)).lerp(tone2.set(night.sea), dusk);
    sun.intensity = 2 - 0.4 * dusk;
    sea.update(t, dt, frame.floe.safe, moving, dusk);
    shore.update(t, view.paused ? 0 : dt, moving, ended, height * renderer.getPixelRatio());
    fx.update(view.paused ? 0 : dt, frame.floe.safe);

    fit = fit && moving ? fit + (reach - fit) * (1 - Math.exp(-dt * 4)) : reach;
    const aspect = width / height;
    const d = distance(fit, aspect);
    camera.aspect = aspect;
    camera.position.set(0, Math.sin(elevation) * d, Math.cos(elevation) * d);
    camera.lookAt(0, 0, 0);
    const away = tour(view, view.paused ? 0 : dt, moving);
    if (away > 0) {
      from.copy(camera.position);
      aim.copy(camera.quaternion);
      camera.position.set(-5, 2.3, 9 + fit);
      camera.lookAt(2, 6.4, fit - 37);
      camera.position.lerp(from, 1 - away);
      camera.quaternion.slerp(aim, 1 - away);
    }
    fx.sway(camera, t, dt, moving);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.render(scene, camera);

    for (const { seat, figure, tag } of cast) {
      const on = figure.root.visible && figure.ground.visible;
      tag.hidden = !on;
      if (!on) continue;
      tag.classList.toggle("off", !view.seats.find((p) => p.seat === seat)?.online);
      const { x, z } = figure.root.position;
      place(tag, project(v.set(x, figure.height, z), camera, width, height));
    }
    while (popups.length && now - popups[0].at > popupMs) popups.shift()!.el.remove();
    for (const p of popups) place(p.el, project(v.set(p.x, seaY + 1.4, p.z), camera, width, height));
  }

  // Mittelwert über 2 s; reicht er nicht, startet die Schleife mit der nächsten Stufe neu (Muster hunt/scene.ts).
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let level = 0,
    time = 0,
    frames = 0,
    before = 0, // Bildzeit der vorigen Stufe
    settled = false;
  let stop = () => {};
  function measure(dt: number) {
    time += dt;
    frames++;
    if (time < 2) return;
    const mean = time / frames;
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
  // Nach einem verborgenen Tab zählt die Messung neu.
  const reset = () => void (time = frames = 0);
  document.addEventListener("visibilitychange", reset);
  function run() {
    // Bewusst ohne `key`: Auch bei reduzierter Bewegung gleiten die Figuren, nur das Beiwerk steht still.
    stop = startLoop(renderer, draw, levels[level]);
  }
  run();

  return () => {
    stop();
    document.removeEventListener("visibilitychange", reset);
    for (const { tag } of cast) tag.remove();
    for (const { el } of popups) el.remove();
    release(renderer, scene, [k, sun, gray, floe, mods, fx, shore], report);
  };
}
