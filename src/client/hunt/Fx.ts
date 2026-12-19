// Lampionjagd: Effekte am TV (Spec 1.7, 3.2, 3.4). createFx() zeichnet nur Öffentliches: Stern mit Lichtsäule, Staub der
// Fänger, Konfetti. Alles, was zum Läufer gehört, steckt dagegen in trail(): Die Teilchen sind Kinder seiner Figur,
// bleiben in deren 0,8-m-Zylinder und durchlaufen dieselbe Verdeckung wie er (Cover.ts).
import * as T from "three";
import { chaserLooks, runnerLook, star, view, type StarState } from "../../shared/hunt.ts";
import { beamTexture, dotTexture } from "./textures.ts";

export function starShape(outer: number, inner = outer * 0.5) {
  const s = new T.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2,
      r = i % 2 ? inner : outer;
    s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
}

type Bit = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  color: T.Color;
  alpha: number;
  fall: number; // Schwerkraft in m/s²
};
const spread = (n: number) => (Math.random() - 0.5) * 2 * n;

// Funken und Staub am Läufer: kleine Vierecke statt Points, damit der Verdeckungs-Shader jedes Fragment einzeln prüft.
// Koordinaten sind lokal zur Figur (+z = vorn). Wird die Figur unsichtbar, sind es auch alle Teilchen.
const sparkMax = 24,
  puffMax = 8;
export function trail() {
  const max = sparkMax + puffMax;
  const g = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(max * 12), 3),
    col = new T.BufferAttribute(new Float32Array(max * 16), 4);
  const uv: number[] = [],
    index: number[] = [];
  for (let i = 0; i < max; i++) {
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  g.setAttribute("position", pos);
  g.setAttribute("color", col);
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.setDrawRange(0, 0);
  const mesh = new T.Mesh(
    g,
    new T.MeshBasicMaterial({
      map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false,
    }),
  );
  mesh.frustumCulled = false;
  const sparks: Bit[] = [],
    puffs: Bit[] = [];
  const warm = new T.Color("#ffc04d"),
    bright = new T.Color("#fff6d8"),
    dusty = new T.Color("#cdb79c"),
    spray = new T.Color("#d8f3ff");
  let due = 0,
    dueDust = 0;
  const right = new T.Vector3(),
    up = new T.Vector3();
  return {
    mesh,
    clear() {
      sparks.length = puffs.length = 0;
      g.setDrawRange(0, 0);
    },
    update(dt: number, on: { sparks: boolean; star: boolean; dust: boolean; wet?: boolean }) {
      due = on.sparks ? Math.min(3, due + dt * (on.star ? 75 : 45)) : 0;
      for (; due >= 1; due--) {
        if (sparks.length >= sparkMax) sparks.shift();
        sparks.push({
          x: spread(0.28), y: 0.35 + Math.random() * 0.85, z: -0.3 - Math.random() * 0.15,
          vx: spread(0.3), vy: 0.35 + Math.random() * 0.5, vz: -0.6 - Math.random() * 0.5,
          age: 0, life: 0.3, size: 0.05 + Math.random() * 0.04, color: on.star ? bright : warm, alpha: 1, fall: 0,
        });
      }
      dueDust = on.dust ? Math.min(2, dueDust + dt * 16) : 0;
      for (; dueDust >= 1; dueDust--) {
        if (puffs.length >= puffMax) puffs.shift();
        puffs.push({
          x: spread(0.25), y: 0.1, z: -0.1 - Math.random() * 0.2, vx: spread(0.3), vy: 0.35, vz: -0.4,
          age: 0, life: 0.4, size: 0.12 + Math.random() * 0.06, color: on.wet ? spray : dusty, alpha: on.wet ? 0.7 : 0.5, fall: 0,
        });
      }
      for (const list of [sparks, puffs])
        for (let i = list.length - 1; i >= 0; i--) {
          const b = list[i];
          b.age += dt;
          if (b.age >= b.life) {
            list.splice(i, 1);
            continue;
          }
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z += b.vz * dt;
          // Auch die Ecken bleiben im 0,8-m-Zylinder, sonst wäre der Läufer an einer Wandkante schon früher zu ahnen.
          const r = Math.hypot(b.x, b.z),
            limit = view.ring - 0.02 - b.size * Math.SQRT2;
          if (r > limit) {
            b.x *= limit / r;
            b.z *= limit / r;
          }
        }
    },
    // Vierecke zur Kamera drehen; `turn` ist die Kameradrehung im Koordinatensystem der Figur.
    face(turn: T.Quaternion) {
      right.set(1, 0, 0).applyQuaternion(turn);
      up.set(0, 1, 0).applyQuaternion(turn);
      let i = 0;
      for (const b of [...puffs, ...sparks]) {
        const fade = b.alpha * (1 - b.age / b.life);
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], k) => {
          const at = i * 4 + k,
            a = u * b.size,
            c = v * b.size;
          pos.setXYZ(at, b.x + right.x * a + up.x * c, b.y + right.y * a + up.y * c, b.z + right.z * a + up.z * c);
          col.setXYZW(at, b.color.r, b.color.g, b.color.b, fade);
        });
        i++;
      }
      g.setDrawRange(0, i * 6);
      pos.needsUpdate = col.needsUpdate = true;
    },
  };
}

// Partikelwolke in Weltkoordinaten mit festem Puffer.
function cloud(max: number, size: number, map: T.Texture | null) {
  const g = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(max * 3), 3),
    col = new T.BufferAttribute(new Float32Array(max * 4), 4);
  g.setAttribute("position", pos);
  g.setAttribute("color", col);
  g.setDrawRange(0, 0);
  const material = new T.PointsMaterial({ size, map, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
  const points = new T.Points(g, material);
  points.frustumCulled = false;
  const bits: Bit[] = [];
  return {
    points,
    add(b: Omit<Bit, "age" | "size">) {
      if (bits.length >= max) bits.shift();
      bits.push({ ...b, age: 0, size: 0 });
    },
    update(dt: number) {
      let n = 0;
      for (let i = bits.length - 1; i >= 0; i--) if ((bits[i].age += dt) >= bits[i].life) bits.splice(i, 1);
      for (const b of bits) {
        b.vy -= b.fall * dt;
        b.x += b.vx * dt;
        b.y = Math.max(0.05, b.y + b.vy * dt);
        b.z += b.vz * dt;
        pos.setXYZ(n, b.x, b.y, b.z);
        col.setXYZW(n, b.color.r, b.color.g, b.color.b, b.alpha * Math.min(1, 2 - (2 * b.age) / b.life));
        n++;
      }
      g.setDrawRange(0, n);
      pos.needsUpdate = col.needsUpdate = true;
    },
    // Die Punktgröße rechnet mit der ganzen Canvas-Höhe: In halbhohen Kacheln wäre sie sonst doppelt so groß.
    zoom(k: number) {
      material.size = size * k;
    },
  };
}

export function createFx(scene: T.Scene) {
  const dust = cloud(160, 0.75, dotTexture()),
    paper = cloud(220, 0.13, null);
  scene.add(dust.points, paper.points);
  const earth = [new T.Color("#e2d3bb"), new T.Color("#c9b699")];
  const party = [...chaserLooks.map((l) => l.color), runnerLook.color, "#ffe9c9"].map((c) => new T.Color(c));
  const gold = [new T.Color("#ffe9b8"), new T.Color(runnerLook.color)];

  // --- Lampion-Stern: Papierstern mit Kappe und Quaste in einer Lichtsäule ---
  const place = new T.Group();
  place.position.set(star.x, 0, star.z);
  place.visible = false;
  const lantern = new T.Group();
  const paperStar = new T.Mesh(
    new T.ExtrudeGeometry(starShape(0.62, 0.32), { depth: 0.16, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.1, bevelSegments: 2 }),
    new T.MeshLambertMaterial({ color: "#ffb52e", emissive: "#ff9410", emissiveIntensity: 0.42 }),
  );
  paperStar.position.z = -0.08;
  const dark = new T.MeshLambertMaterial({ color: "#5c2c12" });
  const cap = new T.Mesh(new T.CylinderGeometry(0.09, 0.12, 0.14, 10), dark);
  cap.position.y = 0.74;
  const tassel = new T.Mesh(new T.CylinderGeometry(0.02, 0.09, 0.42, 8), dark);
  tassel.position.y = -0.58;
  lantern.add(paperStar, cap, tassel);
  const beam = new T.Mesh(
    new T.CylinderGeometry(star.reach, star.reach, 1, 28, 1, true),
    new T.MeshBasicMaterial({
      map: beamTexture(), transparent: true, depthWrite: false, fog: false, toneMapped: false,
    }),
  );
  const ring = new T.Mesh(
    new T.RingGeometry(star.reach - 0.12, star.reach, 40),
    new T.MeshBasicMaterial({ color: "#ffd667", transparent: true, depthWrite: false, toneMapped: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  place.add(lantern, beam, ring);
  scene.add(place);
  let glow = 0, // 0 = aus … 1 = volle Säule
    size = 0,
    was: StarState["state"] | undefined;

  return {
    // Staubwolke am Boden: Bauchplatscher, Aufprall, enge Kurven.
    puff(x: number, z: number, n: number, push = 1.5) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 7;
        const v = push * (0.4 + Math.random() * 0.6);
        dust.add({
          x: x + Math.cos(a) * 0.2, y: 0.12, z: z + Math.sin(a) * 0.2,
          vx: Math.cos(a) * v, vy: 0.4 + Math.random() * 0.5, vz: Math.sin(a) * v,
          life: 0.35 + Math.random() * 0.35, color: earth[i % 2], alpha: 0.6, fall: 0.6,
        });
      }
    },
    confetti(x: number, z: number) {
      for (let i = 0; i < 180; i++) {
        const a = Math.random() * 7,
          v = Math.random() * 2.6;
        paper.add({
          x, y: 1 + Math.random() * 0.4, z,
          vx: Math.cos(a) * v, vy: 2.5 + Math.random() * 3, vz: Math.sin(a) * v,
          life: 1.4 + Math.random() * 0.8, color: party[i % party.length], alpha: 1, fall: 6,
        });
      }
    },
    update(s: StarState, t: number, dt: number, moving: boolean) {
      // Beim Aufnehmen zerspringt der Stern in goldene Schnipsel – am festen Ort in der Mitte, nie am Läufer.
      if (was === "on" && s.state === "held" && moving)
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * 7;
          paper.add({
            x: star.x, y: 1.3, z: star.z, vx: Math.cos(a) * 2, vy: 1 + Math.random() * 3, vz: Math.sin(a) * 2,
            life: 0.7 + Math.random() * 0.4, color: gold[i % 2], alpha: 1, fall: 5,
          });
        }
      was = s.state;
      const ease = moving ? 1 - Math.exp(-dt * 8) : 1;
      const want = s.state === "on" ? 1 : s.state === "soon" ? 0.25 + 0.6 * (1 - s.left / star.soon) : 0;
      glow += (want - glow) * ease;
      size += ((s.state === "on" ? 1 : 0) - size) * ease;
      place.visible = glow > 0.02;
      const beat = moving ? Math.sin(t * 4) : 0;
      beam.scale.y = 15 * glow;
      beam.position.y = 7.5 * glow;
      (beam.material as T.MeshBasicMaterial).opacity = glow * (0.85 + 0.15 * beat);
      (ring.material as T.MeshBasicMaterial).opacity = glow;
      ring.scale.setScalar(1 - 0.06 * beat);
      lantern.visible = size > 0.02;
      lantern.scale.setScalar(Math.max(0.01, size) * (1 + 0.04 * beat));
      lantern.position.y = 1.35 + 0.1 * beat;
      lantern.rotation.y = moving ? t * 1.6 : 0.5;
      dust.update(dt);
      paper.update(dt);
    },
    zoom(k: number) {
      dust.zoom(k);
      paper.zoom(k);
    },
  };
}
