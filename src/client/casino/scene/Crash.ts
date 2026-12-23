import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { crashedMs, doubleMs, moon100 } from "../../../shared/casino/crash.ts";
import { kit } from "../../hunt/models.ts";
import type { Shot } from "../../tavern/scene/Camera.ts";
import { smoothClock } from "../clock.ts";
import { seatColor, viewOf } from "../util.ts";
import { guest, type Guest } from "./Guests.ts";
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
const sparkCount = 260;
const puffCount = 44;
const hold = new T.Vector3(); // Zwischenspeicher

const gradient = (stops: [number, string][]) =>
  canvas(8, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    for (const [at, color] of stops) g.addColorStop(at, color);
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 512);
  });

export const crashScene: SceneFactory = (ctx) => {
  const root = new T.Group();
  const k = ctx.own(kit());
  const brass = new T.MeshStandardMaterial({ color: palette.brass, metalness: 1, roughness: 0.26 });
  const add = <M extends T.Object3D>(object: M, parent: T.Object3D = root) => {
    parent.add(object);
    return object;
  };

  // Himmel: Abendlicht, darüber blendet die Nacht ein. Beide wandern mit der Kamera.
  const heaven = add(new T.Group());
  const dome = new T.SphereGeometry(95, 32, 24);
  const evening = new T.MeshBasicMaterial({
    map: gradient([[0, "#38418f"], [0.3, "#a45a94"], [0.44, "#f08a62"], [0.5, "#ffc37a"], [0.52, "#8a5a4a"], [1, "#4a3436"]]),
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const night = new T.MeshBasicMaterial({
    map: gradient([[0, "#04051a"], [0.35, "#0b1140"], [0.6, "#1a1c55"], [1, "#0a0a24"]]),
    side: T.BackSide,
    depthWrite: false,
    transparent: true,
    fog: false,
    toneMapped: false,
  });
  add(new T.Mesh(dome, evening), heaven).renderOrder = -3;
  const dark = add(new T.Mesh(dome, night), heaven);
  dark.renderOrder = -2;
  const points: number[] = [];
  for (let i = 0; i < 700; i++) {
    const h = noise(i) * 1.7 - 0.7;
    const w = noise(i + 900) * Math.PI * 2;
    const r = Math.sqrt(Math.max(0, 1 - h * h));
    points.push(Math.cos(w) * r * 90, h * 90, Math.sin(w) * r * 90);
  }
  const starMaterial = new T.PointsMaterial({
    color: "#fff6dc",
    size: 2.4,
    sizeAttenuation: false,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const stars = add(
    new T.Points(new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(points, 3)), starMaterial),
    heaven,
  );
  stars.renderOrder = -1;

  // Boden, Hügel und Startrampe aus Mahagoni und Messing
  const land = new T.Group();
  k.tube(land, "#51603a", 0, -1.05, 0, 90, 0.5, 90, 40);
  for (let i = 0; i < 11; i++)
    k.ball(land, i % 2 ? "#3f4f3a" : "#4a4760", -46 + i * 9.5, -1.4, -34 - noise(i) * 12, 9 + noise(i + 5) * 5, 3 + noise(i + 9) * 4, 5);
  k.tube(land, "#431a10", 0, -0.5, 0, 3, 0.6, 2.8, 40);
  k.tube(land, palette.mahogany, 0, -0.08, 0, 2.6, 0.32, 2.5, 40);
  k.box(land, "#431a10", -2.05, 1.7, -0.9, 0.34, 3.6, 0.34);
  for (let i = 0; i < 4; i++) k.box(land, palette.brass, -1.95, 0.5 + i * 0.9, -0.9, 0.6, 0.08, 0.46);
  k.ball(land, "#ff5a48", -2.05, 3.62, -0.9, 0.17);
  add(k.batch(land));
  const hoop = add(new T.Mesh(new T.TorusGeometry(2.52, 0.06, 8, 64).rotateX(Math.PI / 2), brass));
  hoop.position.y = 0.09;

  // Abendwolken neben der Bahn: Sie machen das Steigen sichtbar, darüber beginnt die Nacht.
  const clouds = new T.Group();
  for (let i = 0; i < 15; i++) {
    const s = 0.45 + (i / 15) * 1.7;
    const x = xAt(s) + (noise(i + 200) - 0.35) * 17;
    const y = yAt(s) + 1.5 + (noise(i + 230) - 0.4) * 7;
    const z = -6 - noise(i + 260) * 11;
    for (let j = 0; j < 4; j++)
      k.ball(clouds, j % 2 ? "#ffe0cc" : "#ffcdb6", x + (j - 1.5) * 1.05, y + (j % 2) * 0.32, z, 1.15 - Math.abs(j - 1.5) * 0.28, 0.5, 0.6);
  }
  add(k.batch(clouds));

  // Mond am Ende der Bahn
  const last = headingAt(sMoon);
  const moon = add(new T.Group());
  moon.position.set(xAt(sMoon) + Math.cos(last) * 7.6, yAt(sMoon) + Math.sin(last) * 7.6, -0.6);
  add(new T.Mesh(new T.SphereGeometry(4.2, 48, 32), new T.MeshLambertMaterial({ color: "#efe8d2", fog: false })), moon);
  const craters = new T.Group();
  for (let i = 0; i < 13; i++) {
    const w = 2.2 + noise(i + 40) * 3.4;
    const h = noise(i + 70) * 1.5 - 0.75;
    hold.set(Math.cos(w) * Math.cos(h), Math.sin(h), Math.abs(Math.sin(w)) * Math.cos(h)).normalize().multiplyScalar(4.12);
    k.ball(craters, "#cfc6ab", hold.x, hold.y, hold.z, 0.2 + noise(i) * 0.5, 0.2 + noise(i) * 0.5, 0.16);
  }
  add(k.batch(craters), moon);

  // Leuchtende Spur, gezeichnet wird nur der geflogene Teil.
  const trailGeometry = new T.TubeGeometry(new Flight(), trailSteps, 0.075, trailSides);
  const trail = add(new T.Mesh(trailGeometry, new T.MeshBasicMaterial({ color: "#ffd27a", fog: false, toneMapped: false })));
  trail.frustumCulled = false;

  // Messingringe an den runden Multiplikatoren, Schilder aus einer gemeinsamen Textur
  const rings = add(ctx.own(new T.InstancedMesh(new T.TorusGeometry(1.75, 0.06, 8, 56), brass, marks.length)));
  rings.frustumCulled = false;
  const pose = new T.Object3D();
  const signs = marks.map((m, i) => {
    const s = sOf(m);
    const w = headingAt(s);
    const [dx, dy] = [Math.cos(w), Math.sin(w)];
    pose.position.set(xAt(s) + dx * 1.3, yAt(s) + dy * 1.3, 0);
    pose.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(dx, dy, 0.42).normalize());
    pose.updateMatrix();
    rings.setMatrixAt(i, pose.matrix);
    const plate = new T.PlaneGeometry(1.5, 0.56);
    const { uv } = plate.attributes;
    for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - (i + 1 - uv.getY(j)) / marks.length);
    return plate.translate(pose.position.x + dy * 2.5, pose.position.y - dx * 2.5, 0.3);
  });
  const plates = mergeGeometries(signs);
  signs.forEach((g) => g.dispose());
  const print = canvas(256, 96 * marks.length, (c) => {
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 62px Georgia, serif";
    marks.forEach((m, i) => {
      c.fillStyle = "#07261c";
      c.fillRect(4, i * 96 + 4, 248, 88);
      c.strokeStyle = palette.brass;
      c.lineWidth = 6;
      c.strokeRect(7, i * 96 + 7, 242, 82);
      c.fillStyle = palette.ivory;
      c.fillText((m / 100).toLocaleString("de-DE") + "×", 128, i * 96 + 51);
    });
  });
  add(new T.Mesh(plates, new T.MeshBasicMaterial({ map: print, fog: false, toneMapped: false })));

  // Rakete mit zwei umlaufenden Balkonen für die Mitreisenden
  const rocket = add(new T.Group());
  const hull = new T.Group();
  k.tube(hull, "#2a2320", 0, 0.12, 0, 0.4, 0.24, 0.27, 20);
  k.tube(hull, palette.ivory, 0, 1.15, 0, 0.48, 1.9, 0.52, 24);
  k.tube(hull, palette.red, 0, 2.5, 0, 0.52, 0.85, 0.03, 24);
  k.tube(hull, palette.red, 0, 1.68, 0, 0.535, 0.14, 0.535, 24);
  k.ball(hull, palette.brass, 0, 2.94, 0, 0.08);
  for (let i = 0; i < 3; i++) {
    const w = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const fin = k.box(hull, palette.red, Math.cos(w) * 0.62, 0.28, Math.sin(w) * 0.62, 0.5, 0.75, 0.09);
    fin.rotation.y = -w;
  }
  k.ball(hull, "#8fd6ff", 0, 2.02, 0.46, 0.17, 0.17, 0.09);
  for (const y of [0.32, 1.3]) k.tube(hull, palette.mahogany, 0, y, 0, 1.12, 0.07, 1.12, 32);
  add(k.batch(hull), rocket);
  for (const y of [0.62, 1.6]) {
    const rail = add(new T.Mesh(new T.TorusGeometry(1.12, 0.028, 6, 48).rotateX(Math.PI / 2), brass), rocket);
    rail.position.y = y;
  }
  const flame = add(new T.Group(), rocket);
  k.tube(flame, "#ff8a2a", 0, -0.6, 0, 0.05, 1.2, 0.34, 14);
  k.tube(flame, "#fff0a8", 0, -0.36, 0, 0.03, 0.74, 0.2, 12);
  k.batch(flame, true);

  // Schub, Rauch und Funken
  const particles = (geometry: T.BufferGeometry, material: T.Material, count: number) => {
    const mesh = add(ctx.own(new T.InstancedMesh(geometry, material, count)));
    mesh.setColorAt(0, new T.Color("white")); // Farbpuffer vor dem ersten Bild anlegen
    mesh.frustumCulled = false;
    mesh.count = 0;
    return mesh;
  };
  const puffs = particles(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ fog: false, transparent: true, opacity: 0.82 }),
    puffCount,
  );
  const sparks = particles(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ fog: false, toneMapped: false }),
    sparkCount,
  );
  const flash = add(
    new T.Mesh(
      new T.SphereGeometry(1, 20, 14),
      new T.MeshBasicMaterial({ color: "#fff3c4", transparent: true, depthWrite: false, fog: false, toneMapped: false }),
    ),
  );
  const wave = add(
    new T.Mesh(
      new T.RingGeometry(0.86, 1, 56),
      new T.MeshBasicMaterial({
        color: "#ffd890",
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        side: T.DoubleSide,
      }),
    ),
  );
  const tint = new T.Color();
  const put = (mesh: T.InstancedMesh, i: number, x: number, y: number, z: number, size: number, color: string) => {
    pose.position.set(x, y, z);
    pose.quaternion.identity();
    pose.scale.setScalar(Math.max(0.0001, size));
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
    mesh.setColorAt(i, tint.set(color));
  };
  const commit = (mesh: T.InstancedMesh, count: number) => {
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  // Mitreisende, je Platz mit Fallschirm in Platzfarbe
  const soot = ctx.own(new T.MeshLambertMaterial({ vertexColors: true, color: "#4d423b" }));
  const canopy = new T.SphereGeometry(0.62, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.42);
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
          new T.MeshLambertMaterial({ color: seatColor(seat), side: T.DoubleSide, fog: false, toneMapped: false }),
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
  const shot: Shot = { target: new T.Vector3(), distance: 14, elevation: 0.1, azimuth: 0 };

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
      const thrust = flying ? 1 : ignition;
      flame.visible = thrust > 0;
      flame.scale.set(1, thrust * (moving ? 0.85 + 0.3 * noise(Math.floor(now / 40)) : 1), 1);
      trailGeometry.setDrawRange(0, Math.floor((s / sMoon) * trailSteps) * trailSides * 6);

      // Schubwolken bleiben hinter der Rakete zurück und lösen sich auf.
      let puffed = 0;
      if (moving && thrust > 0 && rocket.visible) {
        for (let i = 0; i < 26; i++) {
          const age = (t * 1.6 + i / 26) % 1;
          const side = noise(i * 3.1) - 0.5;
          const low = s < 0.05;
          const spread = low ? age * 2.6 : age * 0.5;
          const back = low ? 0.1 : 0.7 + age * 2.6;
          put(
            puffs,
            puffed++,
            x - dx * back - dy * side * spread * 2,
            Math.max(0.02, y - dy * back + dx * side * spread * 2),
            (noise(i * 7.7) - 0.5) * spread * 2,
            thrust * (0.12 + 0.3 * age) * (1 - age * age),
            age < 0.18 ? "#ffd08a" : "#f3e4d4",
          );
        }
      }

      // Explosion
      const [mx, my] = [x + dx * 1.3, y + dy * 1.3];
      let sparked = 0;
      const blast = boom && moving && since < 2600;
      if (blast) {
        const sec = since / 1000;
        for (let i = 0; i < sparkCount; i++) {
          const up = noise(i) * 2 - 1;
          const w = noise(i + 311) * Math.PI * 2;
          const speed = 2.4 + noise(i + 77) * 6;
          const reach = (speed * (1 - Math.exp(-sec * 1.9))) / 1.9;
          const flat = Math.sqrt(1 - up * up) * reach;
          const life = 0.9 + noise(i + 13) * 1.5;
          put(
            sparks,
            sparked++,
            mx + Math.cos(w) * flat,
            my + up * reach - 1.3 * sec * sec,
            Math.sin(w) * flat,
            0.1 * (1 - sec / life),
            i % 3 ? "#ffb03a" : i % 2 ? "#fff0b0" : "#ff5a36",
          );
        }
        for (let i = 0; i < puffCount; i++) {
          const up = noise(i + 5) * 2 - 1;
          const w = noise(i + 50) * Math.PI * 2;
          const reach = (0.7 + noise(i + 21) * 1.5) * (1 - Math.exp(-sec * 2.2));
          const flat = Math.sqrt(1 - up * up) * reach;
          put(
            puffs,
            puffed++,
            mx + Math.cos(w) * flat,
            my + up * reach + sec * 0.5,
            Math.sin(w) * flat,
            (0.3 + noise(i) * 0.4) * Math.min(1, sec * 5) * clamp01(1.25 - sec / 2.1),
            i % 3 ? "#6d625e" : "#95857a",
          );
        }
      }
      commit(puffs, puffed);
      commit(sparks, sparked);
      flash.visible = blast && since < 260;
      flash.position.set(mx, my, 0);
      flash.scale.setScalar(0.6 + since / 75);
      (flash.material as T.MeshBasicMaterial).opacity = clamp01(1 - since / 260);
      wave.visible = blast && since < 700;
      wave.position.set(mx, my, 0.1);
      wave.scale.setScalar(0.5 + 6.5 * ease(since / 700));
      (wave.material as T.MeshBasicMaterial).opacity = 0.75 * clamp01(1 - since / 700);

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
          const side = (i - (aboard.length - 1) / 2) * 0.9 + (i % 2 ? 0.5 : -0.5);
          blacken(entry, true);
          group.visible = moving ? sec < 4 : true;
          group.position.set(mx + side * (moving ? sec : 1) * 1.2, my + (moving ? 2.4 * sec - 2.1 * sec * sec : -1.4), 1 + (moving ? sec : 0));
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
      shot.distance = 13 + 2.5 * ease(camS / 2);
      heaven.position.copy(shot.target);
      const depth = ease((camS - 0.4) / 2.6);
      night.opacity = depth;
      starMaterial.opacity = ease((camS - 0.7) / 2.2);
      dark.visible = stars.visible = depth > 0;
      return {
        shot,
        hall: false,
        shake: boom && since < 650 ? 0.3 * (1 - since / 650) : ignition ? 0.05 * ignition : undefined,
        follow: beat?.name === "flight",
        sky: { color: "#c9785a", near: 60, far: 118 },
      };
    },
  };
};
