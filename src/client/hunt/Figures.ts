// Lampionjagd: Lobbyfiguren aus Cast.ts im Rollenkostüm (Spec 3.4). Das Fell sagt nie etwas über die Rolle: Krone,
// Lampion und Gold-Orange trägt nur der Läufer; Kappe, Umhang, Plakette und Ring in der Fängerfarbe nur die Fänger.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { chaserLooks, runnerLook, view, type Pose } from "../../shared/hunt.ts";
import { candidate, runningLegs } from "../studio/Cast.ts";
import { starShape, trail } from "./Fx.ts";
import type { Kit } from "./models.ts";
import { badgeTexture, groundTexture, haloTexture } from "./textures.ts";

const scale = 0.5;
const hip = 0.45; // Höhe der Hüfte in Metern
const ink = "#1d1231";
const cols = 5,
  rows = 6;

export type Motion = {
  t: number; // Sekunden
  dt: number;
  speed: number; // m/s
  turn: number; // Drehung in rad/s, für die Neigung in Kurven
  pose: Pose;
  online: boolean;
  moving: boolean; // false bei prefers-reduced-motion
  cheer?: boolean; // Jubel nach der Runde
  star?: boolean; // Läufer trägt den Stern
  final?: boolean; // Endspurt
  wet?: boolean; // Läufer steht im Wasser oder Schlamm: es spritzt
};

// Umhang: Netz mit 5 × 6 Feldern, an den Schultern fest. Einheiten der Figur (vor dem Maßstab 0,5).
function cape(color: string, length: number, top: number, bottom: number) {
  const g = new T.PlaneGeometry(1, 1, cols, rows);
  const tint = new T.Color(color),
    hem = new T.Color(ink);
  const colors: number[] = [];
  for (let r = 0; r <= rows; r++)
    for (let c = 0; c <= cols; c++) {
      const v = r === rows || c === 0 || c === cols ? hem : tint;
      colors.push(v.r, v.g, v.b);
    }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  // Ohne Tone Mapping, dafür etwas gedimmt: Der Umhang trägt die Rolle und soll genau deren Farbe zeigen.
  const cloth = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false });
  cloth.color.setScalar(0.85);
  const mesh = new T.Mesh(g, cloth);
  mesh.frustumCulled = false;
  const p = g.attributes.position as T.BufferAttribute;
  let spread = 0.3;
  let clock = 0;
  return {
    mesh,
    get spread() {
      return spread;
    },
    update(m: Motion) {
      const want = m.moving ? 0.3 + Math.min(1, m.speed / 4.5) * 0.45 : 0.36;
      spread += (want - spread) * (m.moving ? Math.min(1, m.dt * 7) : 1);
      clock += m.dt * (3 + m.speed * 2.2);
      const wave = m.moving ? 0.025 + 0.04 * Math.min(1, m.speed / 4.5) : 0;
      const sway = m.moving ? Math.max(-0.16, Math.min(0.16, m.turn * 0.05)) : 0;
      for (let r = 0; r <= rows; r++) {
        const s = r / rows;
        const half = (top + (bottom - top) * s) / 2;
        // Unten etwas steiler als oben, insgesamt höchstens 50° abgespreizt.
        const a = Math.min(0.87, spread * (1 + 0.15 * (1 - s)));
        for (let c = 0; c <= cols; c++) {
          const u = (c / cols) * 2 - 1;
          const ripple = wave * s * Math.sin(clock - s * 5 + u * 1.6);
          p.setXYZ(
            r * (cols + 1) + c,
            u * half + sway * s * s,
            1.7 - 0.06 * u * u - length * s * Math.cos(a) + ripple * 0.4,
            -0.3 + 0.12 * u * u * (1 - s) - length * s * Math.sin(a) + ripple,
          );
        }
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    },
  };
}

// Gerippter Papierlampion mit dunklen Deckeln; selbstleuchtend, keine Lichtquelle.
function lampion(k: Kit, g: T.Object3D, x: number, y: number, z: number, r: number, h: number) {
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI;
    const w = r * (0.45 + 0.55 * Math.sin(a));
    k.tube(g, i % 2 ? runnerLook.color : "#ffbf5c", x, y - h / 2 + ((i + 0.5) / n) * h, z, w, h / n, w, 12);
  }
  for (const s of [-1, 1]) k.tube(g, "#5c2c12", x, y + s * (h / 2 + 0.015), z, r * 0.42, 0.04, r * 0.42, 10);
}
// Bündelt Selbstleuchtendes; es zeigt genau seine Farbe, auch unter dem Tone Mapping der Arena.
function shining(k: Kit, g: T.Group) {
  k.batch(g, true);
  ((g.children[0] as T.Mesh).material as T.Material).toneMapped = false;
  return g;
}

function plane(size: number, map: T.Texture, options: T.MeshBasicMaterialParameters = {}) {
  return new T.Mesh(
    new T.PlaneGeometry(size, size),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...options }),
  );
}

// Gemeinsames Gerüst: root (Ort, Blick) → tilt (kippt um die Hüfte) → Figur mit zwei Beinen.
function body(k: Kit, character: number, seat: number | undefined, role: "crown" | "visor") {
  // Kopf und Rücken gehören der Rolle, eigene Stücke hängen an der Hüfte.
  const fig = candidate(k, character, 0, true, {
    seat, role, flattenHair: true, compact: true, taken: ["head", "back"],
  });
  const legs = runningLegs(k, fig, ink, ink, "small");
  const root = new T.Group(),
    tilt = new T.Group();
  root.rotation.order = "YXZ";
  fig.root.scale.setScalar(scale);
  fig.root.position.y = -hip;
  tilt.position.y = hip;
  tilt.add(fig.root);
  root.add(tilt);
  let phase = 0;
  let lean = 0;
  let pose: Pose = "run";
  let since = 0;
  let drop = 0; // 0 steht, 1 liegt waagerecht
  return {
    fig,
    root,
    tilt,
    update(m: Motion) {
      if (m.pose !== pose) {
        pose = m.pose;
        since = m.t;
      }
      const age = m.t - since;
      const { body: torso, head, arms } = fig.parts;
      const run = Math.min(1, m.speed / 3.5);
      phase += m.dt * m.speed * 2.9;
      const swing = Math.sin(phase) * 0.85 * run * (m.moving ? 1 : 0.4);
      const ease = (rate: number) => (m.moving ? Math.min(1, m.dt * rate) : 1);
      lean += (Math.max(-0.22, Math.min(0.22, m.turn * 0.07 * run)) * (m.moving ? 1 : 0) - lean) * ease(8);

      // Grundhaltung: Laufen und Stehen.
      legs.forEach((leg, i) => (leg.rotation.x = (i ? -1 : 1) * swing));
      arms.forEach((arm, i) => {
        arm.rotation.x = (i ? 1 : -1) * swing * 1.1;
        arm.rotation.z = (i ? 1 : -1) * 0.12;
      });
      torso.position.y = m.moving ? Math.abs(Math.cos(phase)) * 0.07 * run + 0.01 * Math.sin(m.t * 2) : 0;
      head.position.y = 2.112 + (m.moving ? 0.015 * Math.sin(m.t * 2.3) : 0);
      head.rotation.set(0, 0, 0);
      let want = 0.1 * run, // leichte Vorlage beim Laufen
        rate = 10;
      let y = hip;
      tilt.scale.set(1, 1, 1);
      tilt.position.z = 0;
      if (pose === "leap") {
        // Hechtsprung: waagerecht, Arme gestreckt, flacher Bogen über 0,35 s.
        want = 1.42;
        rate = 26;
        y = hip + 0.22 * Math.sin(Math.PI * Math.min(1, age / 0.35)) - 0.12 * Math.min(1, age / 0.35);
        for (const arm of arms) arm.rotation.x = -2.9;
        for (const leg of legs) leg.rotation.x = 0.25;
      } else if (pose === "slide") {
        // Rutsche: tief in der Hocke, leicht zurückgelehnt, Arme hoch, Beine nach vorn. Bleibt im 0,8-m-Zylinder.
        want = -0.3;
        rate = 16;
        y = hip * 0.7;
        arms.forEach((arm, i) => {
          arm.rotation.x = -2.5;
          arm.rotation.z = (i ? 1 : -1) * 0.35;
        });
        for (const leg of legs) leg.rotation.x = -0.6;
      } else if (pose === "recover") {
        // Bauchplatscher: kurz liegen, hochstemmen, Kopf schütteln (zusammen 0,9 s).
        const up = Math.max(0, Math.min(1, (age - 0.35) / 0.4));
        want = 1.5 * (1 - up * up * (3 - 2 * up));
        rate = 30;
        y = 0.24 + (hip - 0.24) * up;
        for (const arm of arms) arm.rotation.x = -2.9 + 2.9 * up;
        if (m.moving && age > 0.55) head.rotation.y = 0.5 * Math.sin((age - 0.55) * 26) * Math.max(0, 1 - (age - 0.55) / 0.4);
      } else if (pose === "stun") {
        // Aufprall: gestaucht, dann taumelt die Figur rückwärts.
        const hit = Math.max(0, 1 - age / 0.22);
        want = -0.22 * Math.max(0, 1 - age / 0.9);
        rate = 30;
        tilt.scale.set(1 + 0.18 * hit, 1 - 0.3 * hit, 1 + 0.12 * hit);
        y = hip * (1 - 0.3 * hit);
        for (const arm of arms) arm.rotation.x = -0.9;
        if (m.moving) {
          head.rotation.z = 0.25 * Math.sin(age * 11);
          lean = 0.12 * Math.sin(age * 8);
        }
      } else if (m.cheer) {
        // Jubel: Arme hoch und Hüpfer.
        const hop = m.moving ? Math.abs(Math.sin(m.t * 6.5 + character)) : 0;
        want = 0;
        y = hip + 0.2 * hop;
        arms.forEach((arm, i) => {
          arm.rotation.x = -2.75;
          arm.rotation.z = (i ? 1 : -1) * (m.moving ? 0.2 + 0.2 * Math.sin(m.t * 13) : 0.25);
        });
        for (const leg of legs) leg.rotation.x = 0.35 * hop;
      }
      drop += (want - drop) * ease(rate);
      tilt.rotation.set(drop, 0, lean);
      tilt.position.y = y;
    },
  };
}

export function runnerFigure(k: Kit, character: number, seat?: number) {
  const b = body(k, character, seat, "crown");
  const { body: torso, head } = b.fig.parts;
  // Lampion-Krone: goldener Reif mit kleiner Papierlaterne; Ohren ragen daran vorbei.
  const crown = new T.Group();
  k.tube(crown, "#ffce4a", 0, 0.48, 0, 0.42, 0.11, 0.4, 20);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    k.tube(crown, "#ffce4a", Math.cos(a) * 0.37, 0.58, Math.sin(a) * 0.37, 0.07, 0.15, 0.01, 6);
  }
  lampion(k, crown, 0, 0.76, 0, 0.19, 0.34);
  if (b.fig.headForm) crown.position.y = b.fig.headForm.y - 0.515;
  head.add(shining(k, crown));
  const cloak = cape(runnerLook.color, 1.05, 0.72, 0.96);
  torso.add(cloak.mesh);
  // Lampion auf dem Rücken an einem kurzen Tragebügel, über dem Umhang.
  const frame = new T.Group();
  k.box(frame, "#5c2c12", 0, 1.78, -0.36, 0.07, 0.5, 0.07);
  k.box(frame, "#5c2c12", 0, 2.02, -0.6, 0.06, 0.06, 0.52);
  torso.add(k.batch(frame));
  const lamp = new T.Group();
  lampion(k, lamp, 0, 1.74, -0.82, 0.27, 0.42);
  torso.add(shining(k, lamp));
  // Lichthof: blickt zur Kamera, bleibt aber im 0,8-m-Zylinder (Lampion 0,41 m hinter der Achse, Radius 0,36 m).
  const halo = plane(0.72, haloTexture(), { blending: T.AdditiveBlending, fog: false });
  halo.position.set(0, 0.87, -0.41);
  b.root.add(halo);
  const spot = plane(2 * view.ring - 0.04, groundTexture(runnerLook.color, true));
  spot.rotation.x = -Math.PI / 2;
  spot.position.y = 0.02;
  b.root.add(spot);
  // Heller Schimmer, solange er den Stern trägt; auf der Körperachse, damit er im Zylinder bleibt.
  const aura = plane(2 * view.ring - 0.06, haloTexture(), { blending: T.AdditiveBlending, fog: false, color: "#fff2c4" });
  aura.position.y = 0.8;
  aura.visible = false;
  b.root.add(aura);
  const sparks = trail();
  b.root.add(sparks.mesh);
  return {
    root: b.root,
    update(m: Motion) {
      b.update(m);
      cloak.update(m);
      (halo.material as T.MeshBasicMaterial).opacity = m.moving ? 0.85 + 0.15 * Math.sin(m.t * 7) : 0.9;
      aura.visible = !!m.star;
      (aura.material as T.MeshBasicMaterial).opacity = m.moving ? 0.8 + 0.2 * Math.sin(m.t * 16) : 0.8;
      if (!m.moving) sparks.clear();
      else
        sparks.update(m.dt, {
          sparks: !!(m.star || m.final) && m.speed > 0.5,
          star: !!m.star,
          dust: m.speed > 2 && (Math.abs(m.turn) > 4 || !!m.wet),
          wet: !!m.wet,
        });
    },
    // Vor jeder Kachel: Lichthof, Schimmer und Funken zur Kamera drehen.
    face(camera: T.Camera) {
      halo.quaternion.copy(b.root.quaternion).invert().multiply(camera.quaternion);
      aura.quaternion.copy(halo.quaternion);
      sparks.face(halo.quaternion);
    },
    // Verschwindet der Läufer, verschwinden auch seine Funken: keine Nachspur beim Wiedererscheinen.
    clear: sparks.clear,
  };
}

export function chaserFigure(k: Kit, character: number, slot: number, seat: number) {
  const look = chaserLooks[slot];
  const b = body(k, character, seat, "visor");
  const { body: torso, head } = b.fig.parts;
  // Schirmkappe; beim Frosch sitzt sie oben zwischen den Augen.
  const form = b.fig.headForm;
  const frog = !form && character === 5;
  const cap = new T.Group();
  const shade = "#" + new T.Color(look.color).multiplyScalar(0.72).getHexString();
  const [y, rx, ry, rz] = form ? [form.y - 0.195, form.x * 1.04, 0.36, form.z + 0.057]
    : frog ? [0.52, 0.46, 0.28, 0.42] : [0.31, 0.655, 0.38, 0.56];
  k.ball(cap, look.color, 0, y, 0, rx, ry, rz);
  k.ball(cap, ink, 0, y + ry, 0, 0.08, 0.04, 0.08);
  k.ball(cap, shade, 0, y - (frog ? -0.1 : 0.06), rz + 0.1, frog ? 0.3 : 0.38, 0.045, 0.27).rotation.x = 0.12;
  head.add(k.batch(cap));
  const badge = badgeTexture(look.mark, look.color);
  const emblem = plane(0.27, badge, { transparent: false, alphaTest: 0.5, depthWrite: true });
  emblem.position.set(0, y + ry * 0.48, rz * 0.9);
  emblem.rotation.x = -0.5;
  head.add(emblem);
  const cloak = cape(look.color, 0.98, 0.76, 1.02);
  torso.add(cloak.mesh);
  // Plakette (Ø 0,22 m) auf dem Rücken, reitet auf dem Umhang.
  const plate = plane(0.44, badge, { transparent: false, alphaTest: 0.5, depthWrite: true });
  torso.add(plate);
  const floor = plane(0.98, groundTexture(look.color, false));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.025;
  b.root.add(floor);
  // Kreisende Sternchen, solange die Figur benommen ist.
  const dizzy = new T.Mesh(
    mergeGeometries(
      [0, 1, 2, 3].map((i) =>
        new T.ShapeGeometry(starShape(0.085))
          .rotateY((i * Math.PI) / 2)
          .translate(Math.sin((i * Math.PI) / 2) * 0.34, i % 2 ? 0.05 : 0, Math.cos((i * Math.PI) / 2) * 0.34),
      ),
    ),
    new T.MeshBasicMaterial({ color: "#fff3dc", side: T.DoubleSide, toneMapped: false }),
  );
  dizzy.position.y = 1.62;
  dizzy.visible = false;
  b.root.add(dizzy);
  // Getrennt: grau und halbtransparent, Farbring blass.
  const grey = new T.MeshLambertMaterial({ color: "#8b8798", transparent: true, opacity: 0.4, depthWrite: false });
  const meshes: T.Mesh[] = [];
  b.tilt.traverse((o) => (o as T.Mesh).isMesh && meshes.push(o as T.Mesh));
  const originals = meshes.map((m) => m.material);
  let online = true;
  return {
    root: b.root,
    update(m: Motion) {
      if (m.online !== online) {
        online = m.online;
        meshes.forEach((mesh, i) => (mesh.material = online ? originals[i] : grey));
        (floor.material as T.MeshBasicMaterial).opacity = online ? 1 : 0.3;
      }
      b.update(m);
      cloak.update(m);
      dizzy.visible = m.pose === "stun" && m.online;
      dizzy.rotation.y = m.moving ? m.t * 5 : 0.4;
      const a = cloak.spread * 1.1;
      plate.position.set(0, 1.7 - 0.36 * Math.cos(a), -0.35 - 0.36 * Math.sin(a));
      plate.rotation.set(-a, Math.PI, 0, "YXZ");
    },
    dispose() {
      // Am Baum wieder die Originale freigeben, auch wenn der Platz offline ist.
      meshes.forEach((mesh, i) => (mesh.material = originals[i]));
      grey.dispose();
    },
  };
}
