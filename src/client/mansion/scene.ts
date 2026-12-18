// Spukvilla: 3D-Diorama am TV (Spec 3.1–3.3). Wird per import() geladen, nie auf Handys.
// `read` liefert die öffentliche Host-Ansicht; die Szene hält keinen eigenen Spielzustand.
import * as T from "three";
import { cone, depth, grid, opaque, width, type MansionPublic } from "../../shared/mansion.ts";
import { colors } from "../duel/Booths.tsx";
import { kit } from "../hunt/models.ts";
import { place, project } from "../three/anchors.ts";
import { release, track } from "../three/dispose.ts";
import { startLoop } from "../three/loop.ts";
import { createBeams } from "./Beams.ts";
import { ghostFigure, hunterFigure } from "./Figures.ts";
import { createFx, flashLevel } from "./Fx.ts";
import { createLightMap, patchTree, type LampLook } from "./LightMap.ts";
import { buildVilla, theme, windows } from "./Villa.ts";

const elevation = (52 * Math.PI) / 180;
const fov = 32;

// Kamera frontal (Azimut 0), so eingepasst, dass 24 × 16 m neben der Rollen-Leiste und unter dem HUD Platz haben.
function frame(camera: T.PerspectiveCamera, w: number, h: number, focus: T.Vector3) {
  camera.aspect = w / Math.max(1, h);
  const tanV = Math.tan(((fov / 2) * Math.PI) / 180);
  const tanH = tanV * camera.aspect;
  const usable = 0.76; // rechts liegt die Rollen-Leiste
  const d = Math.max((width + 2) / usable / (2 * tanH), (depth * Math.sin(elevation) + 3.2) / 0.78 / (2 * tanV));
  // Karte links neben die Leiste schieben: Bildmitte um (1 − usable)/2 der sichtbaren Breite nach rechts.
  const shift = ((1 - usable) / 2) * 2 * d * tanH;
  focus.set(width / 2 + shift, 0, depth / 2 + 0.9);
  camera.position.set(focus.x, focus.y + Math.sin(elevation) * d, focus.z + Math.cos(elevation) * d);
  camera.lookAt(focus);
  camera.updateProjectionMatrix();
}

export function mount(canvas: HTMLCanvasElement, read: () => MansionPublic, layer: HTMLElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(theme.clear);
  const report = track("mansion");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const scene = new T.Scene();
  const fog = new T.FogExp2(theme.fog, theme.fogDensity);
  scene.fog = fog;
  const fogBase = new T.Color(theme.fog),
    fogFlash = new T.Color("#5c6aa8");
  const camera = new T.PerspectiveCamera(fov, 16 / 9, 0.5, 120);
  const focus = new T.Vector3();
  const hemi = new T.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity);
  const moon = new T.DirectionalLight(theme.moon, theme.moonIntensity);
  moon.position.set(-4, 14, -10);
  scene.add(hemi, moon);

  const first = read();
  const g = grid(first.map);
  const solid = opaque(g);
  const k = kit(true);
  const villa = buildVilla(k, g);
  scene.add(villa.root);
  const glassBase = villa.glass.color.clone(),
    glassFlash = new T.Color("#ffffff");
  const lights = createLightMap(windows);
  const beams = createBeams();
  scene.add(beams.group);
  const fx = createFx(scene);

  // Figuren: Besetzung steht je Runde fest (neue Runde = neue Szene).
  const member = (seat: number) => first.members.find((m) => m.seat === seat);
  const looks = first.hunters.map((h) => {
    const color = colors[(h.seat - 1) % colors.length];
    const fig = hunterFigure(k, member(h.seat)?.character ?? 0, color);
    scene.add(fig.root);
    const tag = document.createElement("div");
    tag.className = "mv-tag";
    tag.style.setProperty("--seat", color);
    tag.textContent = member(h.seat)?.name ?? "";
    layer.append(tag);
    return {
      seat: h.seat,
      fig,
      tag,
      x: h.x,
      z: h.z,
      yaw: h.yaw,
      on: 0,
      tint: new T.Color("#fff1d6").lerp(new T.Color(color), 0.18),
    };
  });
  const ghostMember = first.members.find((m) => m.ghost);
  const spook = ghostFigure(k, ghostMember?.character ?? 0);
  spook.root.visible = false;
  scene.add(spook.root);
  const bar = document.createElement("div");
  bar.className = "mv-hpbar";
  bar.innerHTML = "<span></span>";
  layer.append(bar);
  const fill = bar.firstElementChild as HTMLElement;
  patchTree(scene, lights.texture);

  const ghost = { x: 0, z: 0, yaw: 0, shown: false, lastAt: -1e9, why: "" };
  let lastFlash = Math.max(0, ...first.events.filter((e) => e.kind === "blitz").map((e) => e.id));
  let flashAt = -1e9;
  const v = new T.Vector3();
  const lamps = new Map<number, LampLook>();

  const stop = startLoop(
    renderer,
    ({ now, dt, width: w, height: h, moving }) => {
      const s = read();
      const t = now / 1000;
      const ease = moving ? 1 - Math.exp(-dt * 22) : 1;
      frame(camera, w, h, focus);
      // Blitz: Beginn aus dem öffentlichen Ereignis, Helligkeit lokal animiert.
      for (const e of s.events)
        if (e.kind === "blitz" && e.id > lastFlash) {
          lastFlash = e.id;
          flashAt = t;
        }
      if (s.flash > 0 && flashAt < t - 0.6) flashAt = t; // z. B. nach Reconnect mitten im Blitz
      const flash = flashLevel(t - flashAt, !moving || reduced.matches);
      hemi.intensity = theme.hemiIntensity + flash * 2.0;
      fog.color.copy(fogBase).lerp(fogFlash, flash * 0.5);
      villa.glass.color.copy(glassBase).lerp(glassFlash, flash);

      // Jäger: weich interpoliert, Lampe schaltet sichtbar, Kegel aus fan().
      lamps.clear();
      const live = s.phase === "hunt" && !s.paused;
      for (const look of looks) {
        const hs = s.hunters.find((x) => x.seat === look.seat);
        if (!hs) continue;
        const walking = Math.hypot(hs.x - look.x, hs.z - look.z) > 0.02;
        look.x += (hs.x - look.x) * ease;
        look.z += (hs.z - look.z) * ease;
        look.yaw += Math.atan2(Math.sin(hs.yaw - look.yaw), Math.cos(hs.yaw - look.yaw)) * ease;
        const lit = hs.online && hs.lamp === "on" && s.phase === "hunt" ? 1 : 0;
        look.on += (lit - look.on) * (moving ? Math.min(1, dt * 30) : 1);
        look.fig.root.position.set(look.x, 0, look.z);
        look.fig.root.rotation.y = Math.PI / 2 - look.yaw;
        look.fig.update(t, walking && live && moving, look.on, hs.online);
        look.tag.classList.toggle("off", !hs.online);
        look.tag.dataset.state = hs.online ? "" : "getrennt";
        if (look.on > 0.01) {
          const pts = cone(look, solid);
          beams.update(look.seat, look.x, look.z, look.yaw, pts, look.on, look.tint);
          lamps.set(look.seat, { x: look.x, z: look.z, yaw: look.yaw, on: look.on, color: look.tint, pts });
        } else {
          beams.hide(look.seat);
          lamps.set(look.seat, { x: look.x, z: look.z, yaw: look.yaw, on: 0, color: look.tint, pts: [] });
        }
      }
      lights.update(lamps, flash, 1 + flash * 1.5);

      // Geist: nur aus gesendeten Daten. Beim Wiedererscheinen springt er, sonst folgt er weich.
      const done = s.phase === "result" || s.phase === "finished";
      const end = done && s.outcome !== "aborted" ? s.reveal?.at(-1) : undefined;
      const seen = s.ghost ?? (end && { ...end, yaw: ghost.yaw, why: "ende", beams: 0 });
      if (seen) {
        if (!ghost.shown || t - ghost.lastAt > 0.45) Object.assign(ghost, { x: seen.x, z: seen.z, yaw: seen.yaw });
        else {
          ghost.x += (seen.x - ghost.x) * ease;
          ghost.z += (seen.z - ghost.z) * ease;
          ghost.yaw += Math.atan2(Math.sin(seen.yaw - ghost.yaw), Math.cos(seen.yaw - ghost.yaw)) * ease;
        }
        ghost.shown = true;
        ghost.lastAt = t;
        ghost.why = seen.why;
      } else ghost.shown = false;
      // Nachglühen 0,4 s an der letzten gesendeten Position.
      const after = seen ? 1 : Math.max(0, 1 - (t - ghost.lastAt) / 0.4);
      const inLight = ghost.why === "licht";
      const opacity =
        ghost.why === "ende"
          ? 0.85
          : inLight
            ? 0.55 + 0.3 * (moving ? 0.5 + 0.5 * Math.sin(t * 37) * Math.sin(t * 11) : 0.5)
            : 0.28;
      spook.root.visible = after > 0.01;
      spook.root.position.set(ghost.x, 0, ghost.z);
      spook.root.rotation.y = Math.PI / 2 - ghost.yaw;
      spook.update(t, opacity * after, inLight ? 1 + 0.22 * (s.ghost?.beams ?? 1) : 1, moving);
      fx.silhouette(ghost.x, ghost.z, ghost.why === "blitz" ? 0.85 * after : 0);
      fx.trail(done ? s.reveal : undefined);

      lights.render(renderer);
      renderer.render(scene, camera);

      // DOM-Anker: Namensschilder und Geisterkraft-Balken über dem Geist im Licht.
      for (const look of looks) place(look.tag, project(v.set(look.x, 1.45, look.z), camera, w, h));
      const showBar = spook.root.visible && inLight && s.phase === "hunt";
      bar.classList.toggle("on", showBar);
      if (showBar) {
        place(bar, project(v.set(ghost.x, 1.75, ghost.z), camera, w, h));
        fill.style.width = Math.round((100 * s.hp) / Math.max(1, s.maxHp)) + "%";
      }
    },
    { key: read },
  );

  return () => {
    stop();
    for (const look of looks) {
      look.tag.remove();
      look.fig.dispose();
    }
    bar.remove();
    spook.dispose();
    release(renderer, scene, [k, villa, lights, beams, fx], report);
  };
}
