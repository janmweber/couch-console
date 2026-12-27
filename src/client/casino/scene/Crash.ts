import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { crashedMs, doubleMs, moon100 } from "../../../shared/casino/crash.ts";
import { kit } from "../../hunt/models.ts";
import type { Shot } from "../../tavern/scene/Camera.ts";
import { smoothClock } from "../clock.ts";
import { seatColor, viewOf } from "../util.ts";
import { guest, type Guest } from "./Guests.ts";
import { billows } from "./craft.ts";
import { buildClouds, buildHeaven, buildLand, buildMoon, buildPad, buildRocket, haze, pool } from "./launch.ts";
import { clamp01, ease, noise, sectionClock, type SceneFactory } from "./stage.ts";
import { canvas, palette } from "./textures.ts";

// Flugbahn aus s = log2(Multiplikator). Punkt ist der Boden der Rakete.
const sOf = (m100: number) => Math.log2(Math.max(100, m100) / 100);
const sMoon = sOf(moon100);
const deck = 0.1; // Höhe der Rampe
const xAt = (s: number) => 3 * s;
const yAt = (s: number) => deck + 2.2 * s ** 1.3;
// Neigung der Bahn, am Start senkrecht.
function headingAt(s: number) {
  const slope = Math.atan2(2.86 * s ** 0.3, 3);
  return Math.PI / 2 + (slope - Math.PI / 2) * ease(s / 0.8);
}

class Flight extends T.Curve<T.Vector3> {
  constructor() {
    super();
  }
  getPoint(u: number, target = new T.Vector3()) {
    const s = u * sMoon;
    return target.set(xAt(s), yAt(s), 0);
  }
  // Gleichmäßig in s statt in der Bogenlänge, damit der gezeichnete Anteil zum Multiplikator passt.
  getPointAt(u: number, target?: T.Vector3) {
    return this.getPoint(u, target);
  }
  getTangentAt(u: number, target?: T.Vector3) {
    return this.getTangent(u, target);
  }
}

const marks = [150, 200, 300, 500, 1000, 2000, 5000];
const trailSteps = 420;
const trailSides = 6;
const sparkCount = 220;
const smokeCount = 46; // Rauch der Explosion
const steamCount = 60; // Dampf aus der Startgrube
const plumeRate = 12; // Schwaden je Flugsekunde

export const crashScene: SceneFactory = (ctx) => {
  const root = new T.Group();
  const k = ctx.own(kit(false, ctx.avatars));
  const add = <M extends T.Object3D>(object: M, parent: T.Object3D = root) => {
    parent.add(object);
    return object;
  };

  // Eigenes Licht: tiefe Abendsonne, violettes Himmelslicht, kühle Kante von hinten, Feuerschein am Triebwerk
  const sun = add(new T.DirectionalLight("#ffd09a", 3));
  sun.position.set(7, 6, 9);
  const rim = add(new T.DirectionalLight("#ff9f8a", 1.7));
  rim.position.set(-6, 5, -9);
  const air = add(new T.HemisphereLight("#c9b8f0", "#a86a48", 1.7));
  const fire = add(new T.PointLight("#ff9a3c", 0, 9, 1.6));

  const { root: heaven, evening, night: dark, starry, nebula } = buildHeaven();
  add(heaven);
  const site = add(new T.Group());
  const pad = buildPad();
  site.add(buildLand(), pool(), pad.root);
  const clouds = buildClouds(xAt, yAt);
  add(clouds.mesh);

  // Mond am Ende der Bahn, etwas dahinter: Die Spitze ragt am Ziel vor seine Scheibe.
  const last = headingAt(sMoon);
  const moon = add(buildMoon(5));
  moon.position.set(xAt(sMoon) + Math.cos(last) * 8, yAt(sMoon) + Math.sin(last) * 8, -6);

  // Leuchtende Spur, gezeichnet wird nur der geflogene Teil.
  const trailGeometry = new T.TubeGeometry(new Flight(), trailSteps, 0.028, trailSides);
  const trail = add(new T.Mesh(trailGeometry, new T.MeshBasicMaterial({ color: "#ffd27a", fog: false, toneMapped: false })));
  trail.frustumCulled = false;

  // Höhenmarken: feine Messinglinien hinter der Rakete, die Schilder am rechten Ende teilen sich eine Textur.
  const signs: T.BufferGeometry[] = [];
  const lines: T.BufferGeometry[] = [];
  const heights = marks.map((m, i) => {
    const s = sOf(m);
    const w = headingAt(s);
    const [x, y] = [xAt(s) + Math.cos(w) * 1.3, yAt(s) + Math.sin(w) * 1.3];
    lines.push(new T.PlaneGeometry(9.4, 0.13).translate(x, y, -1.5));
    const plate = new T.PlaneGeometry(0.98, 0.37);
    const { uv } = plate.attributes;
    for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - (i + 1 - uv.getY(j)) / marks.length);
    signs.push(plate.translate(x + 3, y, -1.45));
    return { s, x, y };
  });
  const flat = { transparent: true, depthWrite: false, fog: false, toneMapped: false };
  // Zu den Enden hin läuft die Linie aus.
  const thread = canvas(512, 32, (c) => {
    for (const [y, h, color] of [[8, 16, "110,62,20,.32"], [13, 6, "217,178,95,1"], [15, 2, "255,246,214,1"]] as const) {
      const g = c.createLinearGradient(0, 0, 512, 0);
      const clear = color.replace(/[^,]+$/, "0");
      for (const [at, tone] of [[0, clear], [0.22, color], [0.78, color], [1, clear]] as const) g.addColorStop(at, `rgba(${tone})`);
      c.fillStyle = g;
      c.fillRect(0, y, 512, h);
    }
  });
  const levels = add(new T.Group());
  add(new T.Mesh(mergeGeometries(lines), new T.MeshBasicMaterial({ map: thread, ...flat })), levels).renderOrder = 1;
  const print = canvas(256, 96 * marks.length, (c) => {
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 58px Georgia, serif";
    marks.forEach((m, i) => {
      c.beginPath();
      c.roundRect(6, i * 96 + 6, 244, 84, 42);
      c.fillStyle = "rgba(7,38,28,.84)";
      c.fill();
      c.strokeStyle = palette.brass;
      c.lineWidth = 5;
      c.stroke();
      c.fillStyle = palette.ivory;
      c.fillText((m / 100).toLocaleString("de-DE") + "×", 128, i * 96 + 51);
    });
  });
  add(new T.Mesh(mergeGeometries(signs), new T.MeshBasicMaterial({ map: print, ...flat })), levels).renderOrder = 2;
  // Aufleuchten der Marke, die gerade durchflogen wurde
  const gleam = add(
    new T.Mesh(
      new T.PlaneGeometry(9.4, 0.8),
      new T.MeshBasicMaterial({
        map: canvas(256, 64, (c) => {
          const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
          g.addColorStop(0, "#ffd98a");
          g.addColorStop(0.3, "#6a4a1c");
          g.addColorStop(1, "#000000");
          c.fillStyle = "#000";
          c.fillRect(0, 0, 256, 64);
          c.setTransform(128, 0, 0, 32, 128, 32);
          c.fillStyle = g;
          c.fillRect(-1, -1, 2, 2);
        }),
        blending: T.AdditiveBlending,
        ...flat,
      }),
    ),
  );

  const { group: rocket, jet, shroud, cone, core, window: pane } = buildRocket();
  add(rocket);

  // Dampf und Rauch, dazu alles Glühende: Strahl, Funken, Feuerball
  const smoke = billows(steamCount + 36 + smokeCount);
  const glints = billows(sparkCount + 60, { glow: true });
  add(smoke.mesh).renderOrder = 3;
  add(glints.mesh).renderOrder = 4;
  const wave = add(
    new T.Mesh(
      new T.PlaneGeometry(2, 2),
      new T.MeshBasicMaterial({
        map: canvas(256, 256, (c) => {
          c.fillStyle = "#000";
          c.fillRect(0, 0, 256, 256);
          const g = c.createRadialGradient(128, 128, 76, 128, 128, 127);
          g.addColorStop(0, "#000000");
          g.addColorStop(0.7, "#ffc870");
          g.addColorStop(0.82, "#5a2c10");
          g.addColorStop(1, "#000000");
          c.fillStyle = g;
          c.fillRect(0, 0, 256, 256);
        }),
        blending: T.AdditiveBlending,
        ...flat,
      }),
    ),
  );

  // Mitreisende, je Platz mit Fallschirm in Platzfarbe
  const soot = ctx.own(new T.MeshLambertMaterial({ vertexColors: true, color: "#8d7a6c", emissive: "#2e2018" }));
  const canopy = new T.SphereGeometry(0.62, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
  const gores = ctx.own(
    canvas(256, 64, (c) => {
      for (let i = 0; i < 12; i++) {
        c.fillStyle = i % 2 ? "#ffffff" : "#c9c4bd";
        c.fillRect((i * 256) / 12, 0, 256 / 12 + 1, 64);
        c.fillStyle = "rgba(60,40,30,.4)";
        c.fillRect((i * 256) / 12, 0, 1.5, 64);
      }
      const g = c.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, "rgba(255,255,255,.35)");
      g.addColorStop(0.8, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(60,30,20,.4)");
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 64);
    }),
  );
  type Crew = { figure: Guest; group: T.Group; chute: T.Group; black: boolean };
  const crew = new Map<number, Crew>();
  function crewOf(seat: number, character: number) {
    let entry = crew.get(seat);
    if (!entry) {
      const figure = guest(k, character, seat);
      figure.root.scale.setScalar(0.31);
      figure.root.position.y = -0.27;
      const chute = new T.Group();
      const cap = add(
        new T.Mesh(
          canopy,
          new T.MeshLambertMaterial({ map: gores, color: seatColor(seat), side: T.DoubleSide, fog: false, toneMapped: false }),
        ),
        chute,
      );
      cap.position.y = 0.95;
      const lines = new T.Group();
      for (const [x, z] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
        const line = k.tube(lines, palette.ivory, x * 0.32, 0.72, z * 0.32, 0.012, 1, 0.012, 5);
        line.rotation.set(z * 0.52, 0, -x * 0.52);
      }
      chute.add(k.batch(lines));
      const group = add(new T.Group());
      group.add(figure.root, chute);
      entry = { figure, group, chute, black: false };
      crew.set(seat, entry);
    }
    return entry;
  }
  function blacken(entry: Crew, black: boolean) {
    if (entry.black === black) return;
    entry.black = black;
    entry.figure.root.traverse((o) => {
      if (!(o instanceof T.Mesh)) return;
      o.userData.clean ??= o.material;
      o.material = black ? soot : o.userData.clean;
    });
  }

  const flightClock = smoothClock();
  const endStart = sectionClock(false);
  // Farben des Abends und der Nacht, dazwischen wird mit der Höhe gemischt.
  const [mist, dusk, deep] = [new T.Color(), new T.Color(haze), new T.Color("#161a4a")];
  const [gold, silver] = [new T.Color("#ffd09a"), new T.Color("#dfe6ff")];
  const [white, violet] = [new T.Color("#ffffff"), new T.Color("#5f63a8")];
  const [cold, hot] = [new T.Color("#1a0f0b"), new T.Color("#ffb04a")];
  const puffTint = new T.Color();
  const [warm, pale, gray] = [new T.Color("#ffc988"), new T.Color("#f6e6da"), new T.Color("#a8a0c4")];
  const shot: Shot = { target: new T.Vector3(), distance: 14, elevation: 0.07, azimuth: 0 };

  return {
    root,
    update(input, { now, moving }) {
      const { view, at } = input;
      const table = view.table;
      const game = table && viewOf(table.game, "crash");
      const t = moving ? now / 1000 : 0;
      const beat = game?.beat;
      const end = game?.end;

      // Ort auf der Bahn und Zeit seit dem Ende des Flugs
      let s = 0;
      let since = 0;
      if (table && end) {
        s = sOf(end.reached100);
        const { clock } = table;
        const passed = beat?.elapsed ?? crashedMs + (clock ? clock.total - clock.left : 0);
        since = Math.max(0, now - endStart(String(table.round), passed, input));
      } else if (table && beat?.name === "flight")
        s = Math.min(sMoon, flightClock(String(table.round), beat.elapsed, at, now) / doubleMs);
      const boom = end?.how === "boom";
      const flying = beat?.name === "flight" || end?.how === "safe";
      const camS = s;
      // Nach dem letzten Absprung fliegt die Rakete leer aus dem Bild.
      if (end?.how === "safe") s = Math.min(sMoon, s + since / doubleMs + (since / 1000) ** 2 * 0.14);
      const heading = headingAt(s);
      const [dx, dy] = [Math.cos(heading), Math.sin(heading)];
      const [x, y] = [xAt(s), yAt(s)];

      const ignition = beat?.name === "countdown" ? clamp01((beat.elapsed + (moving ? now - at : 0) - 2100) / 900) : 0;
      const jitter = moving && (ignition || flying) ? 0.015 : 0;
      rocket.visible = !boom && !(end?.how === "safe" && since > 3200);
      rocket.position.set(x + (noise(now) - 0.5) * jitter, y, 0);
      rocket.rotation.z = heading - Math.PI / 2;
      const thrust = !rocket.visible ? 0 : flying ? 1 : ignition;
      const flicker = (step: number, seed: number) => (moving ? noise(Math.floor(now / step) + seed) : 0.5);
      jet.visible = thrust > 0;
      cone.scale.set(0.92 + 0.16 * flicker(45, 9), thrust * (0.84 + 0.34 * flicker(38, 0)), 1);
      core.scale.set(1, thrust * (0.9 + 0.2 * flicker(30, 70)), 1);
      shroud.scale.set(0.95 + 0.12 * flicker(60, 30), thrust * (0.85 + 0.3 * flicker(52, 50)), 1);
      pane.emissiveIntensity = 0.42 + (moving ? 0.1 * Math.sin(t * 1.9) : 0);
      trailGeometry.setDrawRange(0, Math.floor((s / sMoon) * trailSteps) * trailSides * 6);
      fire.position.set(x - dx * 0.35, y - dy * 0.35 + 0.15, 0.7);
      fire.intensity = thrust * (5 + 2.5 * flicker(45, 9));

      // Startplatz: Die Arme schwenken mit der Zündung weg, der Schacht glüht, das Warnlicht blinkt.
      const depth = ease((camS - 0.4) / 2.6);
      const launched = flying || !!end;
      levels.visible = launched;
      const swing = launched ? 1 : moving ? ease(ignition * 1.15) : 0;
      pad.arms.forEach((arm, i) => (arm.rotation.y = swing * (1.75 - i * 0.2)));
      pad.pit.color.copy(cold).lerp(hot, thrust * clamp01(1.2 - s * 2.5));
      const blink = moving ? clamp01(Math.sin(t * 4.2) * 2.2) : 1;
      pad.beacon.color.setRGB(0.22 + 0.78 * blink, 0.03 + 0.05 * blink, 0.03);
      pad.warning.opacity = blink;
      site.position.y = -22 * ease((camS - 1.4) / 2.4);
      site.visible = camS < 4.2;

      smoke.clear();
      glints.clear();
      const steady = !!end && end.how !== "safe"; // Rakete weg oder am Ziel: Es kommt nichts mehr nach.
      const flown = (s * doubleMs) / 1000;
      if (moving) {
        // Dampf quillt aus der Startgrube nach allen Seiten, vorn flacher, damit die Rakete frei bleibt.
        const burnt = launched ? 0.9 + (camS * doubleMs + since) / 1000 : ignition * 0.9;
        for (let i = 0; i < steamCount && burnt < 9; i++) {
          const age = burnt - i * 0.05;
          const life = 3 + noise(i + 400) * 2.4;
          if (age <= 0 || age >= life) continue;
          const w = noise(i * 3.1) * Math.PI * 2;
          const front = Math.max(0, Math.sin(w));
          const out = 0.75 + (1.6 + noise(i * 5.3) * 2.6) * (1 - Math.exp(-age * 1.1));
          const size = 0.28 + (0.62 - 0.22 * front) * Math.sqrt(age);
          puffTint.copy(warm).lerp(pale, clamp01(age * 1.6)).lerp(gray, 0.4 * clamp01(age / life));
          smoke.add(
            Math.cos(w) * out * 1.2,
            site.position.y + 0.12 + size * 0.45 + age * 0.34 * (1 - 0.75 * front),
            Math.sin(w) * out,
            size,
            size * 0.86,
            noise(i) * 6 + age * 0.25,
            puffTint,
            0.5 * clamp01(age * 5) * (1 - age / life) ** 1.2,
          );
        }
        // Schwaden bleiben dort in der Luft stehen, wo die Rakete sie ausgestoßen hat.
        const newest = Math.floor(flown * plumeRate);
        for (let j = 0; j < 34; j++) {
          const n = newest - j;
          if (n < 1) break;
          const born = n / plumeRate;
          const age = flown - born + (steady ? since / 1000 : 0);
          if (age > 2.7) continue;
          const from = (born * 1000) / doubleMs;
          const w = headingAt(from);
          const back = 0.5 + 1.5 * (1 - Math.exp(-2.2 * age));
          const off = (noise(n * 3.7) - 0.5) * (0.12 + 0.5 * age);
          const size = 0.13 + 0.36 * age ** 0.7;
          puffTint.copy(warm).lerp(pale, clamp01(age * 3)).lerp(gray, 0.75 * depth);
          smoke.add(
            xAt(from) - Math.cos(w) * back - Math.sin(w) * off,
            yAt(from) - Math.sin(w) * back + Math.cos(w) * off,
            (noise(n * 7.7) - 0.5) * (0.1 + 0.4 * age) - 0.1,
            size,
            size,
            n + age * 0.4,
            puffTint,
            0.55 * clamp01(age * 7) * (1 - age / 2.7) ** 1.4,
          );
        }
        // Glut am Triebwerk und Funken im Strahl
        if (thrust) {
          const glow = 0.9 + 0.2 * flicker(45, 9);
          glints.add(x - dx * 0.15, y - dy * 0.15, 0.1, 0.75 * glow, 0.75 * glow, 0, "#ffd48a", 0.75 * thrust);
          glints.add(x - dx * 0.7, y - dy * 0.7, 0, 1.7 * glow, 1.7 * glow, 0, "#ff7a2a", 0.4 * thrust);
          for (let i = 0; i < 26; i++) {
            const age = (t * (1.5 + noise(i) * 0.9) + noise(i + 30)) % 1;
            const off = (noise(i * 4.1) - 0.5) * (0.2 + age * 1.1);
            const back = 0.35 + age * 2.7;
            const size = 0.07 * (1 - age);
            glints.add(
              x - dx * back - dy * off,
              Math.max(site.position.y + 0.14, y - dy * back + dx * off),
              (noise(i * 9.3) - 0.5) * (0.2 + age),
              size,
              size,
              0,
              i % 3 ? "#ffb24a" : "#fff0b8",
              thrust,
            );
          }
        }
      }

      // Explosion
      const [mx, my] = [x + dx * 1.3, y + dy * 1.3];
      const blast = boom && moving && since < 2600;
      if (blast) {
        const sec = since / 1000;
        for (let i = 0; i < smokeCount; i++) {
          const up = noise(i + 5) * 2 - 1;
          const w = noise(i + 50) * Math.PI * 2;
          const reach = (1 + noise(i + 21) * 2.2) * (1 - Math.exp(-sec * 2.2));
          const side = Math.sqrt(1 - up * up) * reach;
          const size = (0.35 + noise(i) * 0.45) * (0.5 + 1.1 * (1 - Math.exp(-sec * 2)));
          puffTint.copy(hot).lerp(gray, clamp01(sec * 2.6)).multiplyScalar(1 - 0.55 * clamp01(sec * 1.8));
          smoke.add(
            mx + Math.cos(w) * side,
            my + up * reach + sec * 0.45,
            Math.sin(w) * side,
            size,
            size,
            noise(i + 80) * 6 + sec * 0.4,
            puffTint,
            0.62 * clamp01(sec * 8) * clamp01(1.25 - sec / 2.05),
          );
        }
        for (let i = 0; i < sparkCount; i++) {
          const up = noise(i) * 2 - 1;
          const w = noise(i + 311) * Math.PI * 2;
          const speed = 2.4 + noise(i + 77) * 6;
          const reach = (speed * (1 - Math.exp(-sec * 1.9))) / 1.9;
          const side = Math.sqrt(1 - up * up) * reach;
          const left = 1 - sec / (0.9 + noise(i + 13) * 1.5);
          if (left <= 0) continue;
          glints.add(
            mx + Math.cos(w) * side,
            my + up * reach - 1.3 * sec * sec,
            Math.sin(w) * side,
            0.17 * left,
            0.17 * left,
            0,
            i % 3 ? "#ffb03a" : i % 2 ? "#fff0b0" : "#ff5a36",
            1,
          );
        }
        // Feuerball und Blitz
        for (let i = 0; i < 18 && sec < 0.9; i++) {
          const w = (i / 18) * Math.PI * 2;
          const reach = (0.4 + noise(i + 640) * 1.1) * ease(sec / 0.4);
          const size = 0.7 + 1.1 * ease(sec / 0.5);
          glints.add(mx + Math.cos(w) * reach, my + Math.sin(w) * reach, 0.2, size, size, 0, i % 2 ? "#ff8a2a" : "#ffc45a", 0.6 * (1 - sec / 0.9));
        }
        const flash = clamp01(1 - since / 300);
        glints.add(mx, my, 0.6, 2 + since / 45, 2 + since / 45, 0, "#fff3c4", flash);
      }
      smoke.commit();
      glints.commit();
      wave.visible = blast && since < 750;
      wave.position.set(mx, my, 0.3);
      wave.scale.setScalar(0.6 + 6.8 * ease(since / 750));
      wave.material.opacity = 0.85 * clamp01(1 - since / 750);
      const passed = heights.filter((mark) => mark.s <= camS).at(-1);
      const shine = passed && moving && launched ? 1 - ((camS - passed.s) * doubleMs + since) / 900 : 0;
      gleam.visible = shine > 0;
      if (passed) gleam.position.set(passed.x, passed.y, -1.52);
      gleam.material.opacity = clamp01(shine);

      // Figuren: an Bord, am Fallschirm oder rußig, aber heil auf dem Weg nach unten
      const aboard = table?.stakes ?? [];
      const columns = Math.ceil(aboard.length / 2);
      const shown = new Set<number>();
      aboard.forEach(({ seat }, i) => {
        const account = view.accounts.find((entry) => entry.seat === seat);
        if (!account || !game || table?.outcome === "void") return;
        const entry = crewOf(seat, account.character);
        const { group, chute, figure } = entry;
        const angle = (Math.floor(i / 2) - (columns - 1) / 2) * 0.72;
        const [ox, oy, oz] = [Math.sin(angle) * 0.86, 0.36 + (i % 2 ? 0.98 : 0), Math.cos(angle) * 0.86];
        const out = game.outs.find((o) => o.seat === seat);
        const landed = out && out.at100 < moon100;
        shown.add(seat);
        group.rotation.set(0, 0, 0);
        chute.visible = !!landed;
        blacken(entry, false);
        if (landed) {
          // Absprung an genau dieser Stelle der Kurve
          const from = sOf(out.at100);
          const age = Math.max(0, (camS - from) * doubleMs + since) / 1000;
          const w = headingAt(from);
          const gx = xAt(from) + Math.cos(w) * oy + Math.sin(w) * ox - 0.85 * age - ease(age / 0.6) * 0.9;
          const gy = yAt(from) + Math.sin(w) * oy - Math.cos(w) * ox + 0.7 * ease(age / 0.5) - 0.3 * age;
          group.position.set(gx, gy, oz + 0.5 * ease(age));
          group.rotation.z = moving ? 0.14 * Math.sin(t * 2 + seat) : 0;
          chute.scale.setScalar(moving ? 0.15 + 0.85 * ease(age / 0.45) : 1);
          group.visible = age < 14;
          figure.mood(t, "cheer");
          if (age < 5.5) ctx.anchor("out:" + seat, gx, gy + 1.7, oz);
        } else if (boom) {
          const sec = since / 1000;
          const side = i - (aboard.length - 1) / 2;
          blacken(entry, true);
          group.visible = moving ? sec < 4 : true;
          group.position.set(mx + side * (moving ? sec : 1) * 1.2, my + (i % 2 ? 0.6 : -0.2) + (moving ? 2.4 * sec - 2.1 * sec * sec : -1.4), 1 + (moving ? sec : 0));
          group.rotation.set(0, 0, moving ? -side * sec * 2.4 : 0);
          figure.mood(t, "sad");
        } else {
          group.visible = rocket.visible;
          group.position.set(x + dx * oy + dy * ox, y + dy * oy - dx * ox, oz);
          group.rotation.z = heading - Math.PI / 2;
          figure.mood(t, end?.how === "moon" ? "cheer" : beat?.name === "flight" ? "turn" : "calm");
        }
      });
      for (const [seat, entry] of crew) if (!shown.has(seat)) entry.group.visible = false;

      // Kamera: Rakete rechts der Mitte, links steht der Multiplikator
      const camHeading = headingAt(camS);
      shot.target.set(
        xAt(camS) + Math.cos(camHeading) * 1.2 - 1.5,
        yAt(camS) + Math.sin(camHeading) * 1.2 + 0.25,
        0,
      );
      shot.distance = 14.2 + 1.6 * ease(camS / 2);
      heaven.position.copy(shot.target);
      // Höhe: Abendgold sinkt weg, die Nacht blendet darüber, das Licht wird kühler.
      evening.map!.offset.y = 0.15 * ease(camS / 2.2);
      dark.material.opacity = depth;
      const shimmer = ease((camS - 0.7) / 2.2);
      starry.forEach((stars, i) => {
        stars.material.opacity = shimmer * (moving && i ? 0.72 + 0.28 * Math.sin(t * 2.3) : 1);
        stars.visible = shimmer > 0;
      });
      nebula.material.opacity = ease((camS - 1.2) / 2);
      nebula.mesh.visible = camS > 1.2;
      dark.visible = depth > 0;
      clouds.material.color.copy(white).lerp(violet, depth);
      clouds.material.opacity = 1 - 0.55 * depth;
      clouds.mesh.position.x = moving ? Math.sin(t * 0.05) * 0.8 : 0;
      sun.color.copy(gold).lerp(silver, depth);
      sun.intensity = 3 - 0.5 * depth;
      air.intensity = 1.7 - 0.7 * depth;
      mist.copy(dusk).lerp(deep, depth);
      return {
        shot,
        hall: false,
        shake: boom && since < 650 ? 0.3 * (1 - since / 650) : ignition ? 0.05 * ignition : undefined,
        follow: beat?.name === "flight",
        sky: { color: mist, haze: 0.0135 * (1 - 0.5 * depth) },
      };
    },
  };
};
