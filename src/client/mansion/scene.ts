import type { SceneLooks } from "../mii/appearance.ts";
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
import { createPacks } from "./Packs.ts";
import { buildVilla, themeOf } from "./Villa.ts";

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

export function mount(canvas: HTMLCanvasElement, read: () => MansionPublic, layer: HTMLElement, avatars: SceneLooks) {
  // Karte und Besetzung stehen je Runde fest (neue Runde oder Kartenwechsel = neue Szene, siehe Key in Mansion.tsx).
  const first = read();
  const theme = themeOf(first.map);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(theme.clear);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const scene = new T.Scene();
  const report = track("mansion", { signal: avatars.signal, renderer, root: scene });
  const fog = new T.FogExp2(theme.fog, theme.fogDensity);
  scene.fog = fog;
  const fogBase = new T.Color(theme.fog),
    fogFlash = new T.Color(theme.flash);
  const camera = new T.PerspectiveCamera(fov, 16 / 9, 0.5, 120);
  const focus = new T.Vector3();
  const hemi = new T.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity);
  const moon = new T.DirectionalLight(theme.moon, theme.moonIntensity);
  moon.position.set(-4, 14, -10);
  scene.add(hemi, moon);

  const g = grid(first.map);
  const solid = opaque(g);
  const k = kit(true, avatars);
  const villa = buildVilla(k, g);
  scene.add(villa.root);
  const glassBase = villa.glass.color.clone(),
    glassFlash = new T.Color("#ffffff");
  const lights = createLightMap(theme.windows, theme.pool);
  const beams = createBeams();
  scene.add(beams.group);
  const fx = createFx(scene, theme.windows);
  // Schock-Vignette (DOM): kurzes rotes Randaufleuchten beim Ohnmachtsschock; entfällt bei reduzierter Bewegung.
  const shockEl = document.createElement("div");
  shockEl.className = "mv-shockfx";
  layer.append(shockEl);
  const mirrorAt = new Map<string, number>();
  const packs = createPacks(scene);

  // Figuren: Besetzung steht je Runde fest (neue Runde = neue Szene).
  const member = (seat: number) => first.members.find((m) => m.seat === seat);
  const looks = first.hunters.map((h) => {
    const color = colors[(h.seat - 1) % colors.length];
    const fig = hunterFigure(k, member(h.seat)?.character ?? 0, color, h.seat);
    scene.add(fig.root);
    const tag = document.createElement("div");
    tag.className = "mv-tag";
    tag.style.setProperty("--seat", color);
    tag.textContent = member(h.seat)?.name ?? "";
    layer.append(tag);
    // Revive-Ring über dem Ohnmächtigen (SVG als DOM-Anker, Spec 3.1).
    const rev = document.createElement("div");
    rev.className = "mv-rev";
    rev.style.setProperty("--seat", color);
    rev.innerHTML =
      '<svg viewBox="0 0 44 44"><circle class="t" cx="22" cy="22" r="18"/><circle class="v" cx="22" cy="22" r="18" pathLength="1"/></svg><span>HILFE</span>';
    layer.append(rev);
    return {
      seat: h.seat,
      fig,
      tag,
      rev,
      bar: rev.querySelector(".v") as SVGElement,
      x: h.x,
      z: h.z,
      yaw: h.yaw,
      on: 0,
      tint: new T.Color("#fff1d6").lerp(new T.Color(color), 0.18),
    };
  });
  const ghostMember = first.members.find((m) => m.ghost);
  const spook = ghostFigure(k, ghostMember?.character ?? 0, ghostMember?.seat);
  spook.root.visible = false;
  scene.add(spook.root);
  const bar = document.createElement("div");
  bar.className = "mv-hpbar";
  bar.innerHTML = "<span></span>";
  layer.append(bar);
  const fill = bar.firstElementChild as HTMLElement;
  patchTree(scene, lights.texture);

  const ghost = { x: 0, z: 0, yaw: 0, shown: false, lastAt: -1e9, why: "", scare: 0 };
  let lastFlash = Math.max(0, ...first.events.filter((e) => e.kind === "blitz").map((e) => e.id));
  let lastEvent = Math.max(0, ...first.events.map((e) => e.id));
  let flashAt = -1e9;
  const shake = { at: -1e9, dur: 0.3, amp: 0.05, zoom: 0.04 };
  let focusAt = -1; // Beginn des 1,2-s-Fokus auf den gebannten Geist
  const cam = new T.Vector3();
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
      // Übrige Ereignisse genau einmal (höchste gezeigte id): Spur, Aufsammeln, Schreck-Wackeln.
      for (const e of s.events) {
        if (e.id <= lastEvent) continue;
        lastEvent = e.id;
        if (e.kind === "spur" && e.x !== undefined && e.z !== undefined) fx.spur(e.id, e.x, e.z, t, !moving || reduced.matches);
        else if (e.kind === "aufgesammelt" && e.col !== undefined && e.row !== undefined)
          fx.pickup(e.col + 0.5, e.row + 0.5, t);
        else if (e.kind === "schreck") Object.assign(shake, { at: t, dur: 0.3, amp: 0.05, zoom: 0.04 });
        else if (e.kind === "ohnmacht") {
          // Der eigentliche Schock: kräftigeres, kurzes Wackeln und Vignette.
          Object.assign(shake, { at: t, dur: 0.45, amp: 0.09, zoom: 0.06 });
          if (moving && !reduced.matches) {
            shockEl.classList.remove("on");
            void shockEl.offsetWidth;
            shockEl.classList.add("on");
          }
        } else if (e.kind === "spiegel" && e.col !== undefined && e.row !== undefined) mirrorAt.set(e.col + ":" + e.row, t);
      }
      const still = !moving || reduced.matches;
      for (const [key, at] of mirrorAt) {
        const [mc, mr] = key.split(":").map(Number);
        const age = t - at;
        // Wellen-Shimmer 0,9 s; bei reduzierter Bewegung ein ruhiges Aufhellen.
        const k = age > 0.9 ? 0 : still ? 0.6 : (1 - age / 0.9) * (0.65 + 0.35 * Math.sin(age * 28));
        villa.shimmer(mc, mr, Math.max(0, k));
        if (age > 0.9) mirrorAt.delete(key);
      }
      fx.sweep(t);
      const flash = flashLevel(t - flashAt, !moving || reduced.matches);
      // Licht-Flackern des Geists: Lampen aus, Grundlicht dimmt, Fenster zucken (höchstens ~1,6 Hz).
      const out = s.flicker > 0 && s.phase === "hunt";
      const dim = out ? (still ? 0.7 : 0.58 + 0.2 * Math.sin(t * 8) ** 2) : 1;
      hemi.intensity = theme.hemiIntensity * dim + flash * 2.0;
      fog.color.copy(fogBase).lerp(fogFlash, flash * 0.5);
      villa.glass.color.copy(glassBase).lerp(glassFlash, flash);
      if (out) villa.glass.color.multiplyScalar(still ? 0.6 : Math.sin(t * 10) > 0 ? 1 : 0.4);
      // Schreck: 0,3 s Wackeln (Amplitude 0,05) und Ruck-Zoom 4 %; bei reduzierter Bewegung nur ein harter Zoom-Schnitt.
      const age = t - shake.at;
      camera.zoom = 1;
      if (age >= 0 && age < shake.dur) {
        const fade = 1 - age / shake.dur;
        camera.zoom = 1 + shake.zoom * (still ? 1 : fade);
        if (!still) {
          camera.position.x += Math.sin(t * 91) * shake.amp * fade;
          camera.position.y += Math.sin(t * 77) * shake.amp * fade;
          camera.lookAt(focus);
        }
      }
      // Bann: 1,2 s Fokus auf die letzte Position des Geists (Kamera schiebt sich ran, bei reduzierter Bewegung harter Schnitt).
      const endAt = (s.phase === "result" || s.phase === "finished") && s.outcome === "gebannt" ? s.reveal?.at(-1) : undefined;
      if (endAt && focusAt < 0) focusAt = t;
      else if (!endAt) focusAt = -1;
      const fa = focusAt < 0 ? 99 : t - focusAt;
      if (endAt && fa < 1.2) {
        const f = still ? 1 : Math.min(1, fa / 0.3) * Math.min(1, (1.2 - fa) / 0.3);
        const pull = (still ? 0.5 : 0.7) * f;
        cam.set(endAt.x, 0, endAt.z);
        camera.position.x += (cam.x - focus.x) * pull;
        camera.position.z += (cam.z - focus.z) * pull * 0.6;
        camera.lookAt(focus.x + (cam.x - focus.x) * pull, 0, focus.z + (cam.z - focus.z) * pull);
        camera.zoom *= 1 + (still ? 0.12 : 0.28) * f;
      }
      camera.updateProjectionMatrix();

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
        // "flicker" (schwacher Akku, dieser Tick aus) und "empty" leuchten nicht: Das Flackern ist am TV sichtbar.
        const lit = hs.online && hs.lamp === "on" && s.phase === "hunt" && !out ? 1 : 0;
        look.on += (lit - look.on) * (moving ? Math.min(1, dt * 30) : 1);
        look.fig.root.position.set(look.x, 0, look.z);
        look.fig.root.rotation.y = Math.PI / 2 - look.yaw;
        look.fig.update(t, moving ? dt : 1, {
          state: hs.state,
          shield: hs.shield && s.phase === "hunt",
          help: hs.help,
          walking: walking && live && moving,
          lamp: out && hs.lamp !== "off" ? (still ? 0.12 : 0.1 + 0.14 * Math.abs(Math.sin(t * 23 + look.seat))) : look.on,
          online: hs.online,
        });
        look.tag.classList.toggle("off", !hs.online);
        look.tag.classList.toggle("faint", hs.online && hs.state !== "active");
        look.tag.dataset.state = hs.online ? "" : "getrennt";
        if (look.on > 0.01) {
          const pts = cone(look, solid);
          beams.update(look.seat, look.x, look.z, look.yaw, pts, look.on, look.tint);
          fx.dust(look.seat, look, pts, t, still);
          lamps.set(look.seat, { x: look.x, z: look.z, yaw: look.yaw, on: look.on, color: look.tint, pts });
        } else {
          beams.hide(look.seat);
          fx.dustOff(look.seat);
          lamps.set(look.seat, { x: look.x, z: look.z, yaw: look.yaw, on: 0, color: look.tint, pts: [] });
        }
        // Revive-Fortschritt: Ring wächst, solange eine fremde Lampe den Ohnmächtigen trifft.
        const down = hs.online && hs.state === "fainted" && s.phase === "hunt";
        look.rev.classList.toggle("on", down);
        if (down) look.bar.style.strokeDasharray = hs.revive.toFixed(3) + " 1";
      }
      packs.update(s.phase === "hunt" ? s.packs : [], t);
      lights.update(
        lamps,
        flash,
        (1 + flash * 1.5) * dim,
        (s.phase === "hunt" ? s.packs : []).map((p) => ({ x: p.col + 0.5, z: p.row + 0.5 })),
      );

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
      const scaring = ghost.why === "schreck";
      ghost.scare += ((scaring && seen ? 1 : 0) - ghost.scare) * (moving ? Math.min(1, dt * 14) : 1);
      const opacity =
        ghost.why === "ende"
          ? 0.85
          : inLight
            ? 0.55 + 0.3 * (moving ? 0.5 + 0.5 * Math.sin(t * 37) * Math.sin(t * 11) : 0.5)
            : scaring
              ? 0.82
              : 0.28;
      spook.root.visible = after > 0.01;
      spook.root.position.set(ghost.x, 0, ghost.z);
      spook.root.rotation.y = Math.PI / 2 - ghost.yaw;
      spook.update(t, opacity * after, inLight ? 1 + 0.22 * (s.ghost?.beams ?? 1) : scaring ? 1.5 : 1, moving, ghost.scare);
      fx.silhouette(ghost.x, ghost.z, ghost.why === "blitz" ? 0.85 * after : 0);
      fx.trail(done ? s.reveal : undefined);

      lights.render(renderer);
      renderer.render(scene, camera);

      // DOM-Anker: Namensschilder, Revive-Ringe und Geisterkraft-Balken über dem Geist im Licht.
      for (const look of looks) {
        const lying = s.hunters.find((x) => x.seat === look.seat)?.state === "fainted";
        // Liegend: Revive-Ring über dem Körper, Namensschild darüber – so verdecken sie weder die Figur noch einander.
        place(look.tag, project(v.set(look.x, lying ? 2.05 : 1.45, look.z), camera, w, h));
        place(look.rev, project(v.set(look.x, 1.0, look.z), camera, w, h));
      }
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
      look.rev.remove();
      look.fig.dispose();
    }
    bar.remove();
    shockEl.remove();
    release(renderer, scene, [k, villa, lights, beams, fx, packs], report);
  };
}
