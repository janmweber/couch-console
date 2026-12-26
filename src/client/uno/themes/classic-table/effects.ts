// classic-table: sichtbare Effekte der Sonderkarten (Spec 2.3). Alles rechnet aus dem Alter des Effekts und hängt in seinem
// `root`, die Engine gibt es danach frei. Bei reduzierter Bewegung ruft sie hier gar nicht erst auf.
import * as T from "three";
import { canvasTexture, paint } from "../../../monopoly/scene/canvas.ts";
import type { EffectContext, EffectKind, ThemePart, ThemeState } from "../types.ts";

type Effect = ThemePart & { seconds: number };
type Step = (age: number, state: ThemeState) => void;
type Spot = { x: number; y: number; z: number };

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const out = (p: number) => 1 - (1 - clamp(p)) ** 3;
// Aufploppen mit kleinem Überschwinger
const pop = (p: number) => (p >= 1 ? 1 : 1 + 2.4 * (clamp(p) - 1) ** 3 + 1.4 * (clamp(p) - 1) ** 2);
const fade = (age: number, seconds: number, tail = 0.3) => clamp((seconds - age) / tail);

const glow = (color: T.ColorRepresentation, opacity = 1) =>
  new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: T.DoubleSide, toneMapped: false });

function effect(seconds: number, root: T.Object3D, steps: Step[]): Effect {
  let age = 0;
  return {
    root,
    seconds,
    update(dt, state) {
      age += dt;
      for (const step of steps) step(age, state);
    },
  };
}

// ---------- Bausteine ----------

// Flache Wellen, die nach außen laufen
function waves(root: T.Object3D, at: Spot, color: string, count: number, reach: number, start = 0): Step {
  const shape = new T.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: count }, () => {
    const mesh = new T.Mesh(shape, glow(color, 0));
    mesh.position.set(at.x, at.y, at.z);
    root.add(mesh);
    return mesh;
  });
  return (age) =>
    rings.forEach((mesh, i) => {
      const p = clamp((age - start - i * 0.14) / 0.6);
      mesh.scale.setScalar(0.3 + reach * out(p));
      mesh.material.opacity = p ? 0.85 * (1 - p) : 0;
    });
}

// Funken aus einem Punkt. `up` und `wide` in Einheiten je Sekunde, danach zieht die Schwerkraft.
function sparks(root: T.Object3D, at: Spot, colors: readonly string[], count: number, up: number, wide: number, start = 0): Step {
  const material = glow("#ffffff");
  const mesh = new T.InstancedMesh(new T.OctahedronGeometry(0.075), material, count);
  mesh.frustumCulled = false;
  colors.forEach((c, k) => {
    const tone = new T.Color(c);
    for (let i = k; i < count; i += colors.length) mesh.setColorAt(i, tone);
  });
  root.add(mesh);
  const dummy = new T.Object3D();
  const life = 0.95;
  return (age) => {
    const t = Math.max(0, age - start);
    for (let i = 0; i < count; i++) {
      const born = (i % 5) * 0.03;
      const own = Math.max(0, t - born);
      const angle = i * 2.39996;
      const force = 0.45 + 0.55 * ((i * 0.618) % 1);
      const r = wide * force * own;
      dummy.position.set(at.x + Math.cos(angle) * r, at.y + up * (1.3 - 0.5 * force) * own - 4.6 * own * own, at.z + Math.sin(angle) * r);
      dummy.rotation.set(own * 9, angle + own * 7, 0);
      dummy.scale.setScalar(t > born ? 1.3 * clamp(1 - own / life) : 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

// Schrift als Tafel, zur Kamera geneigt
function sign({ layout }: EffectContext, text: string, height: number, fill: string, edge: string) {
  const canvas = paint(8, 8, () => undefined);
  const c = canvas.getContext("2d")!;
  const font = '900 150px system-ui, "Segoe UI", sans-serif';
  c.font = font;
  canvas.width = Math.ceil(Math.min(1024, c.measureText(text).width + 70));
  canvas.height = 220;
  c.font = font;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = "round";
  c.lineWidth = 34;
  c.strokeStyle = edge;
  c.strokeText(text, canvas.width / 2, 116, canvas.width - 60);
  c.fillStyle = fill;
  c.fillText(text, canvas.width / 2, 116, canvas.width - 60);
  const material = glow("#ffffff");
  material.map = canvasTexture(canvas);
  material.depthTest = false; // sonst verschwindet sie hinter Köpfen und Karten
  const mesh = new T.Mesh(new T.PlaneGeometry((height * canvas.width) / canvas.height, height), material);
  mesh.rotation.x = -layout.cameraElevation;
  mesh.renderOrder = 5;
  return mesh;
}

// Lichtschweife mit Pfeilspitze, die in Spielrichtung kreisen
function comets(root: T.Object3D, color: string, count: number, radius: number, y: number, seconds: number): Step {
  const mirror = new T.Group(); // kippt für die Gegenrichtung
  const spin = new T.Group();
  mirror.position.y = y;
  mirror.add(spin);
  root.add(mirror);
  const material = glow(color);
  const arc = (1.35 * Math.PI) / count;
  // Der Kopf liegt bei Winkel 0 und zeigt im Uhrzeigersinn, von oben gesehen.
  const tail = new T.TorusGeometry(radius, 0.055, 6, 32, arc).rotateX(-Math.PI / 2);
  const tip = new T.ConeGeometry(0.19, 0.42, 14).rotateX(Math.PI / 2).translate(radius, 0, 0.16);
  for (let i = 0; i < count; i++) {
    const one = new T.Group();
    one.rotation.y = (i / count) * 2 * Math.PI;
    one.add(new T.Mesh(tail, material), new T.Mesh(tip, material));
    spin.add(one);
  }
  return (age, { direction }) => {
    mirror.scale.set(0.75 + 0.25 * out(age / 0.3), 1, direction * (0.75 + 0.25 * out(age / 0.3)));
    spin.rotation.y = -5.2 * out(age / seconds) * 1.15;
    material.opacity = 0.95 * clamp(age / 0.12) * fade(age, seconds, 0.4);
  };
}

const arch = (a: Spot, b: Spot, high: number) =>
  new T.QuadraticBezierCurve3(
    new T.Vector3(a.x, a.y, a.z),
    new T.Vector3((a.x + b.x) / 2, Math.max(a.y, b.y) + 2 * high, (a.z + b.z) / 2),
    new T.Vector3(b.x, b.y, b.z),
  );

// Lichtbogen, der von a nach b wächst und hinterher verschwindet
function beam(root: T.Object3D, a: Spot, b: Spot, high: number, color: string, seconds: number): Step {
  const curve = arch(a, b, high);
  const [length, sides] = [48, 6];
  const tube = new T.TubeGeometry(curve, length, 0.05, sides);
  const material = glow(color, 0.85);
  const head = new T.Mesh(new T.SphereGeometry(0.16, 14, 10), material);
  root.add(new T.Mesh(tube, material), head);
  return (age) => {
    const p = clamp(age / seconds);
    const to = out(p * 1.25);
    const from = clamp((p - 0.35) / 0.65) ** 1.5;
    const first = Math.floor(from * length);
    tube.setDrawRange(first * sides * 6, Math.max(0, Math.ceil(to * length) - first) * sides * 6);
    curve.getPoint(to, head.position);
    material.opacity = 0.9 * fade(age, seconds, 0.25);
  };
}

// Gezackter Blitz als flaches Band
function bolt(root: T.Object3D, a: Spot, b: Spot, color: string): Step {
  const corners = 9;
  const across = new T.Vector3(b.z - a.z, 0, a.x - b.x).normalize();
  const points: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= corners; i++) {
    const p = i / corners;
    const off = i % corners ? (i % 2 ? 1 : -1) * 0.24 : 0;
    const thick = 0.13 * (1 - 0.6 * p);
    const y = a.y + (b.y - a.y) * p + 0.55 * Math.sin(Math.PI * p);
    for (const s of [-1, 1])
      points.push(a.x + (b.x - a.x) * p + across.x * (off + s * thick), y, a.z + (b.z - a.z) * p + across.z * (off + s * thick));
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  shape.setIndex(index);
  const material = glow(color);
  root.add(new T.Mesh(shape, material));
  return (age) => {
    shape.setDrawRange(0, 6 * Math.ceil(corners * clamp(age / 0.12)));
    material.opacity = age < 0.12 ? 1 : Math.max(0, 1 - (age - 0.12) / 0.4) * (Math.floor(age * 24) % 3 ? 1 : 0.45);
  };
}

// ---------- Die einzelnen Karten ----------

// Ziehkarte: Die Zahl steigt aus der Ablage auf. Wer zieht, bekommt sie samt Schockwelle ab.
function plus(ctx: EffectContext, big: boolean): Effect {
  const { from, to, amount = 2, layout } = ctx;
  const root = new T.Group();
  const tone = big ? "#ff3b30" : "#ff9f1c";
  const text = sign(ctx, `+${amount}`, big ? 1.5 : 1.15, "#ffffff", big ? "#8f0d14" : "#8a3d00");
  root.add(text);
  const ground = { x: from.x, y: layout.tableHeight + 0.03, z: from.z };
  if (!to) {
    const seconds = 1.05;
    return effect(seconds, root, [
      waves(root, ground, tone, big ? 3 : 1, big ? 2.6 : 1.6),
      (age) => {
        text.position.set(from.x, layout.tableHeight + 0.7 + 0.9 * out(age / 0.6), from.z);
        text.scale.setScalar(Math.max(0.01, pop(age / 0.25)));
        text.material.opacity = fade(age, seconds);
      },
    ]);
  }
  const hit = layout.crown(to);
  const path = arch({ ...ground, y: ground.y + 0.6 }, hit, 0.7);
  const flight = 0.36;
  const seconds = big ? 1.7 : 1.4;
  return effect(seconds, root, [
    waves(root, { x: to.x, y: to.y - 0.25, z: to.z }, tone, big ? 3 : 2, big ? 1.9 : 1.3, flight),
    sparks(root, hit, big ? [tone, "#ffd23f", "#ffffff"] : [tone, "#ffffff"], big ? 42 : 22, 2.6, big ? 3 : 2.2, flight),
    (age) => {
      path.getPoint(out(age / flight), text.position);
      const shake = age > flight ? 0.12 * Math.exp(-(age - flight) * 7) * Math.sin(age * 70) : 0;
      text.position.x += shake;
      text.scale.setScalar(age < flight ? 0.5 + 0.5 * out(age / flight) : 1 + 0.35 * Math.exp(-(age - flight) * 9));
      text.material.opacity = fade(age, seconds);
    },
  ]);
}

// Sperrschild über der Figur, die aussetzt
function stop(ctx: EffectContext): Effect {
  const { layout } = ctx;
  const spot = layout.crown(ctx.to ?? ctx.from);
  const root = new T.Group();
  const shield = new T.Group();
  const red = glow("#e5262f");
  const white = glow("#fffaf0");
  const disc = new T.Mesh(new T.CircleGeometry(0.5, 40), white);
  const rim = new T.Mesh(new T.RingGeometry(0.4, 0.56, 44), red);
  const bar = new T.Mesh(new T.PlaneGeometry(0.9, 0.17), red);
  bar.rotation.z = -Math.PI / 4;
  [disc, rim, bar].forEach((mesh, i) => {
    mesh.position.z = i * 0.01;
    mesh.renderOrder = 5 + i;
    mesh.material.depthTest = false;
    shield.add(mesh);
  });
  shield.rotation.x = -layout.cameraElevation;
  shield.position.set(spot.x, spot.y, spot.z);
  root.add(shield);
  const seconds = 1.4;
  return effect(seconds, root, [
    (age) => {
      shield.scale.setScalar(Math.max(0.01, pop(age / 0.28)));
      shield.position.y = spot.y + 0.8 * (1 - out(age / 0.28));
      shield.rotation.z = 0.3 * Math.exp(-Math.max(0, age - 0.25) * 4) * Math.sin(age * 26);
      red.opacity = white.opacity = fade(age, seconds);
    },
  ]);
}

function shout(ctx: EffectContext): Effect {
  const { edition, layout, palette } = ctx;
  const spot = layout.crown(ctx.to ?? ctx.from);
  const root = new T.Group();
  const rays = new T.Group();
  const gold = glow("#ffd23f", 0.5);
  gold.depthTest = false;
  const ray = new T.CircleGeometry(1.35, 1, -0.09, 0.18);
  for (let i = 0; i < 12; i++) {
    const mesh = new T.Mesh(ray, gold);
    mesh.rotation.z = (i / 12) * 2 * Math.PI;
    mesh.renderOrder = 4;
    rays.add(mesh);
  }
  const plate = new T.Group();
  plate.rotation.x = -layout.cameraElevation;
  plate.position.set(spot.x, spot.y, spot.z);
  plate.add(rays);
  const text = sign(ctx, edition.labels.uno, 1.05, "#ffd23f", palette.ink);
  text.position.set(spot.x, spot.y, spot.z);
  root.add(plate, text);
  const seconds = 1.9;
  return effect(seconds, root, [
    sparks(root, spot, ["#ffd23f", "#fff3b0", palette.accent], 34, 3, 2.4, 0.1),
    (age) => {
      rays.rotation.z = age * 0.9;
      rays.scale.setScalar(0.2 + 0.8 * out(age / 0.4));
      gold.opacity = 0.5 * fade(age, seconds, 0.5);
      text.scale.setScalar(Math.max(0.01, pop(age / 0.3)) * (1 + 0.05 * Math.sin(age * 11)));
      text.material.opacity = fade(age, seconds);
    },
  ]);
}

function caught(ctx: EffectContext): Effect {
  const { layout } = ctx;
  const to = ctx.to ?? ctx.from;
  const spot = layout.crown(to);
  const root = new T.Group();
  const mark = sign(ctx, "!", 1.6, "#ffffff", "#c1121f");
  root.add(mark);
  const seconds = 1.4;
  return effect(seconds, root, [
    waves(root, { x: to.x, y: to.y - 0.25, z: to.z }, "#ff3b30", 3, 1.6, 0.12),
    sparks(root, spot, ["#ff3b30", "#ffffff"], 24, 2.4, 2.4, 0.12),
    (age) => {
      const fall = clamp(age / 0.16);
      mark.position.set(spot.x + 0.09 * Math.exp(-age * 4) * Math.sin(age * 60), spot.y + 1.4 * (1 - fall * fall), spot.z);
      mark.material.opacity = fade(age, seconds);
    },
  ]);
}

// Konfetti über dem ganzen Tisch, dazu eine Fontäne bei der Person, die gewonnen hat
function confetti(ctx: EffectContext): Effect {
  const { edition, layout } = ctx;
  const root = new T.Group();
  const colors = [...Object.values(edition.colors).map((c) => c.hex), "#ffd23f", "#ffffff"];
  const count = 150;
  const paper = new T.InstancedMesh(new T.PlaneGeometry(0.17, 0.1), glow("#ffffff"), count);
  paper.frustumCulled = false;
  for (let i = 0; i < count; i++) paper.setColorAt(i, new T.Color(colors[i % colors.length]));
  root.add(paper);
  const dummy = new T.Object3D();
  const seconds = 3;
  return effect(seconds, root, [
    sparks(root, layout.crown(ctx.to ?? ctx.from), ["#ffd23f", "#fff3b0"], 40, 4, 2.6),
    (age) => {
      for (let i = 0; i < count; i++) {
        const angle = i * 2.39996;
        const r = 5.4 * Math.sqrt((i + 0.5) / count);
        const own = age - 0.5 * ((i * 0.381) % 1);
        const y = 6.2 - own * (1.7 + 0.9 * ((i * 0.618) % 1));
        dummy.position.set(Math.cos(angle) * r + 0.25 * Math.sin(own * 3 + i), y, Math.sin(angle) * r);
        dummy.rotation.set(own * 5 + i, own * 3.1 + i, 0);
        dummy.scale.setScalar(own > 0 ? 1.2 * clamp((y - layout.tableHeight) / 0.4) * fade(age, seconds) : 0);
        dummy.updateMatrix();
        paper.setMatrixAt(i, dummy.matrix);
      }
      paper.instanceMatrix.needsUpdate = true;
    },
  ]);
}

export function effectOf(kind: EffectKind, ctx: EffectContext): Effect | void {
  if (!ctx.moving) return;
  const { from, to, palette, layout, edition } = ctx;
  const color = ctx.color ?? palette.accent;
  const root = new T.Group();
  const spot = { x: from.x, y: layout.tableHeight + 0.03, z: from.z };
  switch (kind) {
    case "plus2":
      return plus(ctx, false);
    case "plus4":
      return plus(ctx, true);
    case "skip":
      return stop(ctx);
    case "reverse":
      return effect(1.1, root, [comets(root, color, 3, 1.75, layout.tableHeight + 0.22, 1.1), waves(root, spot, color, 1, 2)]);
    case "rotate":
      return effect(1.4, root, [comets(root, palette.accent, 5, 3.3, layout.tableHeight + 0.75, 1.4)]);
    case "wild":
      return effect(1.35, root, [
        waves(root, spot, color, 2, 2.5),
        sparks(root, spot, [color, color, "#ffffff"], 54, 5, 1.6),
        // Kurz blitzen auch die anderen Farben auf.
        sparks(root, spot, Object.values(edition.colors).map((c) => c.hex), 16, 3.4, 2.6),
      ]);
    case "swap":
      if (!to) return;
      return effect(1.3, root, [beam(root, from, to, 1.3, "#ffd23f", 1.25), beam(root, to, from, 0.55, "#7fe3ff", 1.25)]);
    case "jump": {
      if (!to) return;
      const goal = { x: to.x, y: to.y + 0.05, z: to.z };
      return effect(1.1, root, [
        bolt(root, from, goal, "#fff3a0"),
        waves(root, goal, "#ffd23f", 2, 1.7, 0.1),
        sparks(root, goal, ["#ffd23f", "#ffffff", color], 26, 2.8, 2.6, 0.1),
      ]);
    }
    case "uno":
      return shout(ctx);
    case "caught":
      return caught(ctx);
    case "win":
      return confetti(ctx);
  }
}
