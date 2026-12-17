// 3D-Diorama am Fernseher. Wird per lazy import geladen, nie auf Handys.
import * as T from "three";
import { useEffect, useRef, useState } from "react";
import {
  angleDiff,
  camera as camRules,
  depth,
  fan,
  grid,
  guardRules,
  inCone,
  laserLive,
  opaque,
  spot as spotRules,
  tile,
  width,
  type HeistView,
  type Solid,
} from "../../shared/heist.ts";
import { kit } from "../hunt/models.ts";
import { colors } from "../duel/Booths.tsx";
import {
  building,
  burglar,
  cameraRig,
  exhibit,
  ghostOf,
  glowTexture,
  guardFigure,
  laserRig,
  marble,
  sirenRig,
  themes,
} from "./Museum.ts";
import { closedDoors, Plan } from "./Plan.tsx";

// Blickpunkt rechts/unten versetzt: Das Museum rückt links neben die Rollen-Leiste.
const center = new T.Vector3(width / 2 + 2.2, 0, depth / 2 + 1.2);
const elevation = (50 * Math.PI) / 180,
  azimuth = (15 * Math.PI) / 180;

function disposeScene(scene: T.Scene) {
  const seen = new Set<unknown>();
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh || o instanceof T.Line || o instanceof T.Points)) return;
    if (!seen.has(o.geometry)) {
      seen.add(o.geometry);
      o.geometry.dispose();
    }
    const list = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of list) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const value of Object.values(m))
        if (value instanceof T.Texture && !seen.has(value)) {
          seen.add(value);
          value.dispose();
        }
      m.dispose();
    }
  });
}

// Fächer-Mesh (Boden-Fußabdruck plus Volumenkegel), über fan() an Wänden abgeschnitten.
function makeCone(scene: T.Scene, color: string, footOpacity: number, coneOpacity: number, n: number) {
  const count = n + 1;
  const idx: number[] = [];
  for (let i = 1; i < count; i++) idx.push(0, i, i + 1);
  const make = (opacity: number) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(new Float32Array((count + 1) * 3), 3));
    geo.setIndex(idx);
    const mesh = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ color, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
    );
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  return { foot: make(footOpacity), vol: make(coneOpacity), n, color };
}
function setCone(
  c: ReturnType<typeof makeCone>,
  x: number,
  z: number,
  angle: number,
  solid: Solid,
  range: number,
  half: number,
  top: number,
) {
  const pts = fan({ x, z, angle }, solid, c.n, range, half);
  const foot = c.foot.geometry.attributes.position as T.BufferAttribute;
  const vol = c.vol.geometry.attributes.position as T.BufferAttribute;
  foot.setXYZ(0, x, 0.03, z);
  vol.setXYZ(0, x + Math.cos(angle) * 0.25, top, z + Math.sin(angle) * 0.25);
  pts.forEach((p, i) => {
    foot.setXYZ(i + 1, p.x, 0.03, p.z);
    vol.setXYZ(i + 1, p.x, 0.03, p.z);
  });
  foot.needsUpdate = vol.needsUpdate = true;
}

// Fokus-Zoom bei Festnahme/Flucht: 1,2 s hinein, 1,6 s halten, 1,2 s sanft zurück.
// Mit reduzierter Bewegung ein harter Schnitt ohne Übergang.
export function zoom(age: number, hard: boolean) {
  const inT = 1.2,
    hold = 1.6,
    outT = 1.2;
  const ease = (x: number) => x * x * (3 - 2 * x);
  if (hard) return age >= 0 && age < inT + hold ? 1 : 0;
  if (age < 0) return 0;
  if (age < inT) return ease(age / inT);
  if (age < inT + hold) return 1;
  if (age < inT + hold + outT) return ease(1 - (age - inT - hold) / outT);
  return 0;
}
const now = () => performance.now() / 1000;

function stage(canvas: HTMLCanvasElement, get: () => HeistView, lost: () => void) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.5, 120);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const k = kit(true);
  const first = get();
  const g = grid(first.map);
  const theme = themes[first.map];
  const textures: T.Texture[] = [];
  renderer.setClearColor(theme.clear);
  const fog = new T.FogExp2(theme.fog, theme.fogDensity);
  scene.fog = fog;
  const fogBase = new T.Color(theme.fog);
  const alarmRed = new T.Color("#ff2a40");
  const hemiBase = new T.Color(theme.hemiSky);

  // Licht: kühles Mondlicht als Basis, je Grundriss anders getönt.
  const hemi = new T.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.hemiIntensity);
  scene.add(hemi);
  const moon = new T.DirectionalLight(theme.moon, theme.moonIntensity);
  moon.position.set(-8, 16, -6);
  scene.add(moon);
  const floorMap = marble(theme);
  textures.push(floorMap);
  const floor = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.MeshLambertMaterial({ map: floorMap }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(width / 2, 0, depth / 2);
  scene.add(floor);
  scene.add(building(k, g, theme));

  // Vitrinen mit Glas, Exponat und warmem Lichtteich.
  const warm = glowTexture(theme.pool);
  textures.push(warm);
  const glass = new T.MeshLambertMaterial({ color: "#bfe8ff", transparent: true, opacity: 0.22, depthWrite: false });
  const broken = new T.MeshLambertMaterial({ color: "#ff5a6a", transparent: true, opacity: 0.28, depthWrite: false });
  const glassBox = new T.BoxGeometry(0.72, 0.62, 0.72);
  const owned: T.Object3D[] = [];
  const cases = g.vitrines.map((v, i) => {
    const x = v.col + 0.5,
      z = v.row + 0.5;
    const item = exhibit(k, g.def.exhibits[i], owned);
    item.position.set(x, 0.53, z);
    const pane = new T.Mesh(glassBox, glass);
    pane.position.set(x, 0.84, z);
    const pool = new T.Mesh(
      new T.PlaneGeometry(2.4, 2.4),
      new T.MeshBasicMaterial({ map: warm, transparent: true, blending: T.AdditiveBlending, depthWrite: false, color: "#ffffff" }),
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(x, 0.015, z);
    scene.add(item, pane, pool);
    return { item, pane, pool };
  });

  // Schächte: grüner Puls, sobald der Fluchtweg offen ist.
  const ringGeo = new T.RingGeometry(0.42, 0.55, 32);
  const exits = g.exits.map((c) => {
    const ring = new T.Mesh(
      ringGeo,
      new T.MeshBasicMaterial({ color: "#3dff8a", transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(c.col + 0.5, 0.06, c.row + 0.5);
    ring.visible = false;
    scene.add(ring);
    return ring;
  });

  // Sicherheitstüren fahren aus dem Boden.
  const doorGeo = new T.BoxGeometry(1, 1, 1);
  const doorMat = new T.MeshLambertMaterial({ color: theme.door });
  const doors = g.doors.map((d) => {
    const vertical = tile(g, d.col - 1, d.row) !== "#";
    const mesh = new T.Mesh(doorGeo, doorMat);
    mesh.scale.set(vertical ? 0.16 : 0.92, 1.15, vertical ? 0.92 : 0.16);
    mesh.position.set(d.col + 0.5, -0.6, d.row + 0.5);
    const lamp = new T.Mesh(
      new T.SphereGeometry(0.08, 10, 8),
      new T.MeshBasicMaterial({ color: "#3dff8a" }),
    );
    lamp.position.set(d.col + 0.5 + (vertical ? 0 : 0.5), 1.28, d.row + 0.5 + (vertical ? 0.5 : 0));
    scene.add(mesh, lamp);
    return { mesh, lamp, y: -0.6 };
  });

  // Suchscheinwerfer: Kopf, echter Spot, Boden-Fußabdruck und Volumenkegel.
  const N = 24;
  const lights = g.def.spotlights.map((def) => {
    const head = new T.Group();
    k.tube(head, "#30364a", 0, 1.0, 0, 0.08, 2.0, 0.08, 8);
    k.box(head, "#c9ccd6", 0.12, 2.05, 0, 0.42, 0.24, 0.24, true);
    k.ball(head, "#fff3c9", 0.34, 2.05, 0, 0.1, 0.13, 0.13);
    k.batch(head, true);
    head.position.set(def.x, 0, def.z);
    const spot = new T.SpotLight("#fff1cf", 16, 11, spotRules.half * 1.15, 0.35, 1.2);
    spot.position.set(def.x, 2.05, def.z);
    scene.add(spot, spot.target, head);
    const footGeo = new T.BufferGeometry();
    footGeo.setAttribute("position", new T.Float32BufferAttribute(new Float32Array((N + 2) * 3), 3));
    const idx: number[] = [];
    for (let i = 1; i <= N; i++) idx.push(0, i, i + 1);
    footGeo.setIndex(idx);
    const foot = new T.Mesh(
      footGeo,
      new T.MeshBasicMaterial({ color: "#ffe7b0", transparent: true, opacity: 0.32, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
    );
    const coneGeo = new T.BufferGeometry();
    coneGeo.setAttribute("position", new T.Float32BufferAttribute(new Float32Array((N + 2) * 3), 3));
    coneGeo.setIndex(idx);
    const cone = new T.Mesh(
      coneGeo,
      new T.MeshBasicMaterial({ color: "#fff2cc", transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }),
    );
    foot.frustumCulled = cone.frustumCulled = false;
    scene.add(foot, cone);
    return { def, head, spot, foot, cone, angle: first.lights.find((l) => l.id === def.id)?.angle ?? def.angle };
  });

  // Laser-Schranken, Kameras, Wachen und Warnleuchten (M2).
  const lasers = g.def.lasers.map((l) => {
    const rig = laserRig(l);
    scene.add(rig.root);
    return rig;
  });
  const cams = g.def.cameras.map((def) => {
    const rig = cameraRig();
    rig.root.position.set(def.x, 0, def.z);
    scene.add(rig.root);
    const cone = makeCone(scene, "#6fe6ff", 0.24, 0.07, 14);
    return { def, rig, cone, angle: first.cams.find((c) => c.id === def.id)?.angle ?? def.base };
  });
  type GuardLook = {
    fig: ReturnType<typeof guardFigure>;
    cone: ReturnType<typeof makeCone>;
    x: number;
    z: number;
    yaw: number;
  };
  const guards = new Map<number, GuardLook>();
  const sirens = [4.5, 12, 19.5].map((x) => {
    const rig = sirenRig();
    rig.root.position.set(x, 2.26, 0.5);
    scene.add(rig.root);
    return rig;
  });
  const leadColor = (s: HeistView) =>
    colors[((s.members.find((m) => m.stations.includes("W"))?.seat ?? 1) - 1) % colors.length];

  // Dieb: Live-Figur im Kegel, Silhouette bei Pings.
  const thiefMember = () => get().members.find((m) => m.thief);
  const live = burglar(k, thiefMember()?.character ?? 0);
  live.visible = false;
  scene.add(live);
  const ghost = ghostOf(live);
  ghost.group.visible = false;
  scene.add(ghost.group);
  const sonarGeo = new T.RingGeometry(0.85, 1, 48);
  const sonars = Array.from({ length: 6 }, () => {
    const m = new T.Mesh(
      sonarGeo,
      new T.MeshBasicMaterial({ color: "#7de8ff", transparent: true, blending: T.AdditiveBlending, depthWrite: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    scene.add(m);
    return { m, born: -1 };
  });
  const trailMat = new T.LineBasicMaterial({ color: "#ff5a6a" });
  let trail: T.Line | undefined;

  // Alarm: rotes Blinken, kurzer Shake und Blitz.
  let alarmUntil = 0,
    shakeAt = -10,
    shakeAmp = 0,
    flashAt = -10,
    lastTicker = first.ticker?.id ?? 0,
    lastPing = Math.max(0, ...first.pings.map((p) => p.id)),
    ghostBorn = -10;
  const pos = { x: 0, z: 0, yaw: 0, has: false };
  let resultAt: number | undefined;

  const view = new T.Vector3();
  const target = new T.Vector3();
  const kick = (amp: number) => {
    if (reduce) return;
    shakeAt = now();
    shakeAmp = amp;
  };
  let frame = 0,
    last = performance.now();
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const scale = Math.min(1.5, devicePixelRatio);
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      renderer.setPixelRatio(scale);
      renderer.setSize(w, h, false);
    }
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }
  function draw(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    const s = get();
    resize();
    const solid = opaque(g, closedDoors(s));

    for (const [i, c] of cases.entries()) {
      const looted = s.loot[i];
      c.item.visible = !looted;
      c.pane.material = looted ? broken : glass;
      (c.pool.material as T.MeshBasicMaterial).color.set(looted ? "#ff4050" : "#ffffff");
      c.item.traverse((o) => {
        if (o.userData.spin) o.rotation.y = t * 0.8;
      });
    }
    for (const ring of exits) {
      ring.visible = s.exitOpen;
      ring.scale.setScalar(1 + 0.15 * Math.sin(t * 5));
    }
    s.doors.forEach((d, i) => {
      const door = doors[i];
      const up = d.state === "closing" || d.state === "locked";
      door.y += ((up ? 0.575 : -0.6) - door.y) * (1 - Math.exp(-dt * 9));
      door.mesh.position.y = door.y;
      (door.lamp.material as T.MeshBasicMaterial).color.set(
        d.state === "locked" || d.state === "closing" ? "#ff4050" : d.state === "cooldown" ? "#ffd04a" : "#3dff8a",
      );
    });
    for (const l of lights) {
      const target = s.lights.find((x) => x.id === l.def.id)?.angle ?? l.angle;
      l.angle += angleDiff(target, l.angle) * (1 - Math.exp(-dt * 12));
      l.head.rotation.y = -l.angle;
      const pts = fan({ x: l.def.x, z: l.def.z, angle: l.angle }, solid, N - 1);
      const foot = l.foot.geometry.attributes.position as T.BufferAttribute;
      const cone = l.cone.geometry.attributes.position as T.BufferAttribute;
      foot.setXYZ(0, l.def.x, 0.03, l.def.z);
      cone.setXYZ(0, l.def.x + Math.cos(l.angle) * 0.34, 2.05, l.def.z + Math.sin(l.angle) * 0.34);
      pts.forEach((p, i) => {
        foot.setXYZ(i + 1, p.x, 0.03, p.z);
        cone.setXYZ(i + 1, p.x, 0.03, p.z);
      });
      foot.needsUpdate = cone.needsUpdate = true;
      l.foot.geometry.computeBoundingSphere();
      const mid = pts[Math.floor(pts.length / 2)];
      l.spot.target.position.set(mid.x, 0, mid.z);
      // Rot nur der Kegel, der den Dieb gerade hält.
      const holds = !!s.exposed && inCone({ x: l.def.x, z: l.def.z, angle: l.angle }, s.exposed.x, s.exposed.z, solid);
      (l.foot.material as T.MeshBasicMaterial).color.set(holds ? "#ff8a7a" : "#ffe7b0");
    }

    // Laser: scharf, vorgewarnt, aus oder gestört.
    g.def.lasers.forEach((l, i) => {
      const jam = s.lasers.jammed.includes(i);
      lasers[i].update(
        jam ? "jam" : laserLive(l, i, s.lasers) ? "on" : s.lasers.live === "warm" && s.lasers.next === l.group ? "warm" : "off",
        t,
      );
    });
    // Kameras: Kopf folgt dem Serverwinkel, Kegel nur wenn nicht gestört.
    for (const c of cams) {
      const st = s.cams.find((x) => x.id === c.def.id);
      if (!st) continue;
      c.angle += angleDiff(st.angle, c.angle) * (1 - Math.exp(-dt * 12));
      c.rig.head.rotation.y = -c.angle;
      c.rig.update(st.down > 0, t);
      const on = st.down === 0;
      c.cone.foot.visible = c.cone.vol.visible = on;
      if (!on) continue;
      setCone(c.cone, c.def.x, c.def.z, c.angle, solid, camRules.range, camRules.half, 2.0);
      const holds = !!s.exposed && inCone({ x: c.def.x, z: c.def.z, angle: c.angle }, s.exposed.x, s.exposed.z, solid, camRules.range, camRules.half);
      (c.cone.foot.material as T.MeshBasicMaterial).color.set(holds ? "#ff9a8a" : st.focus > 0 ? "#b8f4ff" : "#6fe6ff");
    }
    // Wachen: weich interpolierte Figuren mit Laternenkegel.
    for (const w of s.guards) {
      let look = guards.get(w.id);
      if (!look) {
        const fig = guardFigure(leadColor(s));
        scene.add(fig.root);
        look = { fig, cone: makeCone(scene, "#ffe27a", 0.3, 0.08, 8), x: w.x, z: w.z, yaw: w.yaw };
        guards.set(w.id, look);
      }
      const f = 1 - Math.exp(-dt * 14);
      const walking = Math.hypot(w.x - look.x, w.z - look.z) > 0.03;
      look.x += (w.x - look.x) * f;
      look.z += (w.z - look.z) * f;
      look.yaw += angleDiff(w.yaw, look.yaw) * f;
      look.fig.setColor(leadColor(s));
      look.fig.set(w.stunned, walking, t);
      look.fig.root.position.x = look.x;
      look.fig.root.position.z = look.z;
      look.fig.root.rotation.y = -look.yaw;
      look.cone.foot.visible = look.cone.vol.visible = !w.stunned;
      if (!w.stunned)
        setCone(look.cone, look.x + Math.cos(look.yaw) * 0.34, look.z + Math.sin(look.yaw) * 0.34, look.yaw, solid, guardRules.range, guardRules.half, 0.75);
    }
    for (const siren of sirens) siren.update(!!s.alarm, t);

    // Neue Pings: Sonar-Ring und Silhouette an der Kachel.
    for (const p of s.pings) {
      if (p.id <= lastPing) continue;
      lastPing = p.id;
      const slot = sonars.reduce((a, b) => (a.born < b.born ? a : b));
      slot.born = t;
      slot.m.position.set(p.col + 0.5, 0.05, p.row + 0.5);
      (slot.m.material as T.MeshBasicMaterial).color.set(
        { glas: "#ffd27a", sensor: "#ff5a6a", laser: "#ff3b4f", kontakt: "#ff9f43" }[p.kind as string] ?? "#7de8ff",
      );
      ghost.group.position.set(p.col + 0.5, 0, p.row + 0.5);
      ghostBorn = t;
      if (p.kind === "sensor" || p.kind === "laser" || p.kind === "kontakt") {
        kick(0.06);
        flashAt = t;
      }
    }
    for (const sonar of sonars) {
      const age = t - sonar.born;
      sonar.m.visible = sonar.born >= 0 && age < 1.8;
      if (!sonar.m.visible) continue;
      sonar.m.scale.setScalar(0.3 + age * 1.6);
      (sonar.m.material as T.MeshBasicMaterial).opacity = 1 - age / 1.8;
    }
    const gAge = t - ghostBorn;
    ghost.group.visible = gAge < 1.8 && !s.exposed;
    ghost.dark.opacity = 0.9 * (1 - gAge / 1.8);
    ghost.rim.opacity = 0.7 * (1 - gAge / 1.8);

    if (s.exposed) {
      if (!pos.has) Object.assign(pos, s.exposed, { has: true });
      const f = 1 - Math.exp(-dt * 14);
      pos.x += (s.exposed.x - pos.x) * f;
      pos.z += (s.exposed.z - pos.z) * f;
      pos.yaw += angleDiff(s.exposed.yaw, pos.yaw) * f;
      live.position.set(pos.x, 0, pos.z);
      live.rotation.y = Math.PI / 2 - pos.yaw;
      live.visible = true;
    } else {
      pos.has = false;
      live.visible = false;
    }

    if (s.reveal && !trail) {
      const geo = new T.BufferGeometry().setFromPoints(s.reveal.map((c) => new T.Vector3(c.col + 0.5, 0.08, c.row + 0.5)));
      trail = new T.Line(geo, trailMat);
      scene.add(trail);
    }

    if (s.ticker && s.ticker.id !== lastTicker) {
      lastTicker = s.ticker.id;
      if (/FESTNAHME|BEWEGUNGSMELDER|TARNUNG|KONTAKT|LASER AUSGELÖST/.test(s.ticker.text)) {
        alarmUntil = t + 2;
        flashAt = t;
        kick(/FESTNAHME/.test(s.ticker.text) ? 0.1 : 0.06);
      }
    }
    // Alarm: Hemisphere-Licht pulsiert mit 2 Hz rot (reduzierte Bewegung: ruhiges Dauerrot), dazu ein kurzer Blitz.
    const siren = s.alarm ? (reduce ? 0.6 : 0.5 + 0.5 * Math.sin(t * Math.PI * 4)) : 0;
    const alarm = Math.max(siren, t < alarmUntil ? (reduce ? 0.5 : 0.5 + 0.5 * Math.sin(t * 12.6)) : 0);
    const flash = reduce ? 0 : Math.max(0, 1 - (t - flashAt) / 0.35) ** 2;
    hemi.color.copy(hemiBase).lerp(alarmRed, Math.min(1, alarm * 0.7 + flash * 0.5));
    hemi.intensity = theme.hemiIntensity * (1 + flash * 1.2);
    fog.color.copy(fogBase).lerp(alarmRed, alarm * 0.22);

    // Kamera: ganzes Museum, kurzer Fokus bei Festnahme/Flucht.
    const fit = Math.max(1, 1.75 / camera.aspect);
    let dist = 31 * fit;
    view.copy(center);
    // Nur Festnahme und Flucht zoomen kurz hinein; während des Spiels bleibt das ganze Museum im Bild.
    const spotlight =
      s.phase === "result" && (s.outcome === "caught" || s.outcome === "escaped")
        ? (s.exposed ?? s.reveal?.at(-1))
        : undefined;
    if (spotlight) {
      resultAt ??= t;
      const focus = zoom(t - resultAt, reduce);
      const x = "x" in spotlight ? spotlight.x : spotlight.col + 0.5,
        z = "z" in spotlight ? spotlight.z : spotlight.row + 0.5;
      view.lerp(target.set(x, 0, z), focus * 0.5);
      dist *= 1 - focus * 0.35;
    } else resultAt = undefined;
    camera.position.set(
      view.x + Math.sin(azimuth) * Math.cos(elevation) * dist,
      Math.sin(elevation) * dist,
      view.z + Math.cos(azimuth) * Math.cos(elevation) * dist,
    );
    // Shake: 0,25 s, abklingend, Amplitude je Anlass (Spec: 0,06).
    const age = t - shakeAt;
    if (age >= 0 && age < 0.25) {
      const a = shakeAmp * (1 - age / 0.25) ** 2;
      camera.position.x += Math.sin(age * 95) * a;
      camera.position.y += Math.cos(age * 70) * a * 0.6;
    }
    camera.lookAt(view);
    renderer.render(scene, camera);
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  const onLost = (e: Event) => {
    e.preventDefault();
    lost();
  };
  canvas.addEventListener("webglcontextlost", onLost);
  return () => {
    cancelAnimationFrame(frame);
    canvas.removeEventListener("webglcontextlost", onLost);
    disposeScene(scene);
    for (const o of owned) if (o instanceof T.Mesh) o.geometry.dispose();
    for (const tex of textures) tex.dispose();
    trailMat.dispose();
    k.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}

export default function TV({ game }: { game: HeistView }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(game);
  current.current = game;
  const [error, setError] = useState(false);
  useEffect(() => {
    if (error) return;
    try {
      return stage(ref.current!, () => current.current, () => setError(true));
    } catch (e) {
      console.error(e);
      setError(true);
    }
  }, [error]);
  if (error) return <Plan game={game} className="fallback" />;
  return <canvas ref={ref} className="heist-canvas" />;
}
