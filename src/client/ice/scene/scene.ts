// Eisschollen-Arena: 3D-Diorama am TV (Spec 3.1 bis 3.5). Wird per import() geladen, nie auf Handys. Eine Szene
// lebt für die ganze Partie; sie hält keinen Spielzustand, sondern liest Ansicht und Interpolation.
import * as T from "three";
import type { IceTvView } from "../../../shared/ice.ts";
import { colors } from "../../duel/Booths.tsx";
import { kit, texture } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop } from "../../three/loop.ts";
import type { Motion } from "../motion.ts";
import { iceFigure } from "./Figures.ts";
import { createFloe } from "./Floe.ts";
import { createMods } from "./Mods.ts";
import { createSea, haze, seaY } from "./Sea.ts";

const elevation = (50 * Math.PI) / 180,
  fov = 32,
  tanV = Math.tan((fov * Math.PI) / 360),
  minFit = 4; // näher als eine 4-m-Scholle geht die Kamera nie heran
const popupMs = 1200;

// Kameraabstand, bei dem eine Scholle mit Radius r samt Figuren zwischen HUD und Bildrändern Platz hat.
function distance(r: number, aspect: number) {
  const sin = Math.sin(elevation),
    cos = Math.cos(elevation);
  return Math.max((r * sin) / (0.86 * tanV) + r * cos, r / (0.62 * tanV * aspect) + r * 0.3);
}

export function mount(canvas: HTMLCanvasElement, read: () => IceTvView, motion: Motion, layer: HTMLElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(haze);
  const report = track("ice");
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(fov, 16 / 9, 0.5, 140);

  // Drei Lichter: Himmel, warme Sonne schräg von vorn, kühles Randlicht von hinten.
  const sky = new T.HemisphereLight("#dcf1ff", "#5fa3c4", 1.25);
  const sun = new T.DirectionalLight("#fff0d8", 1.9);
  sun.position.set(-7, 13, 8);
  const rim = new T.DirectionalLight("#9fc4ff", 0.9);
  rim.position.set(6, 7, -11);
  scene.add(sky, sun, rim);

  const k = kit(true);
  const floe = createFloe();
  const sea = createSea();
  const mods = createMods();
  scene.add(floe.root, sea.root, mods.root);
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
    const figure = iceFigure(k, character, hue(seat), shade);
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

  const v = new T.Vector3();
  let fit = 0; // gezeigter Radius, 0 = noch keiner
  let round = -1;

  const stop = startLoop(
    renderer,
    // Bewusst ohne `key`: Auch bei reduzierter Bewegung gleiten die Figuren, nur das Beiwerk steht still.
    ({ now, dt, width, height, moving }) => {
      const view = read();
      const frame = motion.sample(now);
      if (!frame) return;
      const t = now / 1000;
      if (frame.round !== round) {
        round = frame.round;
        for (const c of cast) c.figure.reset();
      }
      for (const e of frame.events)
        if (e.kind === "splash") {
          cast.find((c) => c.seat === e.seat)?.figure.drop(e.x, e.z, e.vx, e.vz);
          if (e.by !== undefined) knocked(e.by, e.x, e.z, now);
        } else if (e.kind === "bump") mods.bump(e.post);

      const ended = view.phase === "roundEnd" || view.phase === "finished";
      let reach = Math.max(minFit, frame.floe.safe);
      for (const c of cast) {
        const b = frame.bodies.find((p) => p.seat === c.seat);
        if (!b) {
          c.figure.root.visible = c.figure.ground.visible = false;
          continue;
        }
        if (b.state !== "out") reach = Math.max(reach, Math.min(9, Math.hypot(b.x, b.z)));
        const wet = c.figure.update(b, { t, dt: view.paused ? 0 : dt, moving, cheer: ended && b.state === "in" });
        if (wet) sea.ripple(wet.x, wet.z, 1);
      }
      floe.update(frame.floe, frame.round, t, moving, view.mod === "glatt");
      mods.update(frame, { dt: view.paused ? 0 : dt, moving });
      sea.update(t, dt, frame.floe.safe, moving);

      fit = fit && moving ? fit + (reach - fit) * (1 - Math.exp(-dt * 4)) : reach;
      const aspect = width / height;
      const d = distance(fit, aspect);
      camera.aspect = aspect;
      camera.position.set(0, Math.sin(elevation) * d, Math.cos(elevation) * d);
      camera.lookAt(0, 0, 0);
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
    },
    { maxFps: 60 },
  );

  return () => {
    stop();
    for (const { tag } of cast) tag.remove();
    for (const { el } of popups) el.remove();
    release(renderer, scene, [k, floe, mods], report);
  };
}
