// Eisschollen-Arena: Spielerfigur aus Cast.ts mit Beinen, Positionsring und Posen (Spec 3.3).
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bodyRadius, crystal, dash } from "../../../shared/ice.ts";
import type { Kit } from "../../hunt/models.ts";
import { candidate } from "../../studio/Cast.ts";
import type { Shown } from "../motion.ts";
import { crystalColor } from "./Mods.ts";
import { seaY } from "./Sea.ts";

const scale = 0.7,
  ink = "#1d1a2c",
  arc = 60; // Schritte des Rings
const lift = 2.2,
  gravity = 18,
  bulk = 1.15, // Schwergewicht: so viel größer
  minOut = 2.4; // so schnell fliegt mindestens, wer fällt, sonst steckte die Figur im Schollenrand

type Pose = { t: number; dt: number; moving: boolean; cheer: boolean; online: boolean };

// Getrennte Spieler: dieselbe Figur, aber fast ohne Farbe. Ein Material für alle.
export function grayMaterial() {
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), vec3(0.42, 0.47, 0.52), 0.35);`,
    );
  };
  return material;
}

// Schwimmreifen in Platzfarbe mit weißen Feldern. Außen genau so breit wie der Stoßkreis am Server.
function swimRing(color: string) {
  const tube = 0.2,
    fields = 8,
    arcOf = (2 * Math.PI) / fields;
  const parts = Array.from({ length: fields }, (_, i) => {
    const geo = new T.TorusGeometry(bodyRadius / scale - tube, tube, 12, 5, arcOf).rotateZ(i * arcOf);
    const { r, g, b } = new T.Color(i % 2 ? "#fffaf0" : color);
    geo.setAttribute("color", new T.Float32BufferAttribute(Array.from({ length: geo.attributes.position.count }, () => [r, g, b]).flat(), 3));
    return geo;
  });
  const geo = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return geo.rotateX(Math.PI / 2);
}

export function iceFigure(k: Kit, character: number, color: string, shade: T.Texture, gray: T.Material) {
  const fig = candidate(k, character, 0, true);
  const legs = [-1, 1].map((side) => {
    const leg = new T.Group();
    k.tube(leg, ink, 0, -0.42, 0, 0.12, 0.84, 0.13, 8);
    k.ball(leg, "#fff6e6", 0, -0.87, 0.08, 0.19, 0.06, 0.27);
    k.ball(leg, color, 0, -0.79, 0.08, 0.185, 0.115, 0.26);
    k.batch(leg);
    leg.position.set(side * 0.19, 0.9, 0);
    fig.root.add(leg);
    return leg;
  });
  const ring = new T.Mesh(swimRing(color), new T.MeshLambertMaterial({ vertexColors: true }));
  ring.position.y = 1.06;
  fig.root.add(ring);
  fig.root.scale.setScalar(scale);
  const solid: { mesh: T.Mesh; own: T.Material }[] = [];
  fig.root.traverse((o) => {
    if (o instanceof T.Mesh && o.material instanceof T.MeshLambertMaterial) {
      o.castShadow = o.receiveShadow = true;
      solid.push({ mesh: o, own: o.material });
    }
  });
  const tilt = new T.Group(); // kippt um die Füße
  tilt.add(fig.root);
  const root = new T.Group();
  root.add(tilt);

  // Positionsring in Platzfarbe mit dunkler Kontur. Er liegt außerhalb von tilt und dreht sich nicht mit.
  const ground = new T.Group();
  const decal = (geometry: T.BufferGeometry, material: T.MeshBasicMaterial, y: number, order: number) => {
    const mesh = new T.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.renderOrder = order;
    ground.add(mesh);
    return mesh;
  };
  const flat = (options: T.MeshBasicMaterialParameters) =>
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...options });
  decal(new T.PlaneGeometry(1.7, 1.7), flat({ map: shade, opacity: 0.34 }), 0.022, 3);
  decal(new T.RingGeometry(bodyRadius - 0.05, bodyRadius + 0.21, arc), flat({ color: "#10263c", opacity: 0.75 }), 0.028, 4);
  const charge = new T.RingGeometry(bodyRadius, bodyRadius + 0.16, arc, 1);
  const chargeMat = flat({ color });
  decal(charge, chargeMat, 0.034, 5);
  // Schwergewicht: äußerer Ring mit der Restzeit und drei kreisende Splitter
  const rest = new T.RingGeometry(bodyRadius + 0.24, bodyRadius + 0.38, arc, 1);
  const restRing = decal(rest, flat({ color: crystalColor }), 0.036, 5);
  const shards = new T.Group();
  const shardGeo = new T.OctahedronGeometry(0.12),
    shardMat = new T.MeshBasicMaterial({ color: crystalColor, toneMapped: false });
  for (let i = 0; i < 3; i++) {
    const shard = new T.Mesh(shardGeo, shardMat);
    const angle = (i / 3) * 2 * Math.PI;
    shard.position.set(Math.cos(angle) * 0.85, 1 + 0.25 * (i - 1), Math.sin(angle) * 0.85);
    shard.scale.y = 1.6;
    shards.add(shard);
  }
  shards.visible = restRing.visible = false;
  root.add(shards);

  let phase = 0,
    ahead = 0, // geglättete Neigung nach vorn und zur Seite
    side = 0,
    size = 1,
    colored = true,
    dent = 1; // Sekunden seit dem letzten Stoß, der Reifen federt nach
  let fall: { x: number; z: number; vx: number; vz: number; t: number; wet: boolean } | undefined;

  return {
    root,
    ground,
    get height() {
      return 2.05 * size; // Oberkante für das Namensschild
    },
    // Sturz: Der Server meldet nur Ort und Tempo, den Flugbogen rechnet das Bild.
    drop(x: number, z: number, vx: number, vz: number) {
      const d = Math.hypot(x, z) || 1;
      const push = Math.max(0, minOut - (vx * x + vz * z) / d);
      fall = { x, z, vx: vx + (x / d) * push, vz: vz + (z / d) * push, t: 0, wet: false };
    },
    bounce() {
      dent = 0;
    },
    reset() {
      fall = undefined;
      ahead = side = 0;
      size = 1;
      tilt.scale.setScalar(1);
    },
    // Liefert den Ort des Eintauchens genau in dem Bild, in dem die Figur das Wasser trifft.
    update(b: Shown, { t, dt, moving, cheer, online }: Pose): { x: number; z: number } | undefined {
      const { body, head, arms } = fig.parts;
      dent += dt;
      const jelly = moving ? 0.22 * Math.exp(-dent * 6) * Math.cos(dent * 26) : 0;
      ring.scale.set(1 + jelly, 1 - jelly, 1 + jelly);
      if (online !== colored) {
        colored = online;
        for (const { mesh, own } of solid) mesh.material = online ? own : gray;
        chargeMat.color.set(online ? color : "#8b99a6");
      }
      ground.visible = b.state !== "out";
      const heavy = b.state === "out" ? 0 : (b.heavy ?? 0);
      shards.visible = restRing.visible = heavy > 0;
      if (b.state === "out") {
        if (!fall) {
          root.visible = false;
          return undefined;
        }
        fall.t += dt;
        const y = lift * fall.t - (gravity / 2) * fall.t * fall.t;
        root.visible = y > seaY - 2.4;
        root.position.set(fall.x + fall.vx * fall.t, y, fall.z + fall.vz * fall.t);
        tilt.rotation.set(moving ? fall.t * 4.5 : 0.6, 0, 0);
        arms.forEach((arm, i) => arm.rotation.set(-2.6, 0, (i ? 1 : -1) * (0.5 + (moving ? 0.4 * Math.sin(t * 30) : 0))));
        if (fall.wet || y > seaY) return undefined;
        fall.wet = true;
        return { x: root.position.x, z: root.position.z };
      }
      fall = undefined;
      root.visible = true;
      root.position.set(b.x, 0, b.z);
      root.rotation.y = Math.PI / 2 - b.yaw;
      ground.position.set(b.x, 0, b.z);
      const ready = b.cool === 0;
      charge.setDrawRange(0, 6 * Math.round(arc * (1 - b.cool / dash.cool)));
      chargeMat.opacity = ready ? 1 : 0.7;

      rest.setDrawRange(0, 6 * Math.ceil((arc * heavy) / crystal.ticks));
      if (moving) shards.rotation.y = t * 3.2;
      size += ((heavy ? bulk : 1) - size) * (moving ? 1 - Math.exp(-dt * 10) : 1);
      tilt.scale.setScalar(size);

      const speed = Math.hypot(b.vx, b.vz);
      const run = Math.min(1, speed / 5);
      const cos = Math.cos(b.yaw),
        sin = Math.sin(b.yaw);
      const along = b.vx * cos + b.vz * sin,
        across = b.vx * sin - b.vz * cos;
      const lean = (v: number, k: number, max: number) => Math.max(-max, Math.min(max, v * k));
      const ease = moving ? 1 - Math.exp(-dt * 14) : 1;
      ahead += ((b.dash ? 0.62 : lean(along, 0.045, 0.32)) - ahead) * ease;
      side += (-lean(across, 0.05, 0.3) - side) * ease;
      phase += dt * (2 + speed * 1.5);
      const swing = Math.sin(phase) * 0.45 * run;

      tilt.rotation.set(ahead, 0, side);
      tilt.position.y = 0;
      body.position.y = 0.012 * Math.sin(t * 2.2);
      head.position.y = 2.112 + 0.015 * Math.sin(t * 2.3);
      head.rotation.set(-ahead * 0.5, 0, 0);
      legs.forEach((leg, i) => (leg.rotation.x = b.dash ? (i ? 0.7 : -0.5) : (i ? -1 : 1) * swing));
      arms.forEach((arm, i) => {
        const out = i ? 1 : -1;
        if (b.dash) arm.rotation.set(-1.45, 0, -out * 0.25); // Schulter voran, Fäuste vorn
        else arm.rotation.set(out * swing, 0, out * (0.5 + 0.4 * run)); // Arme zum Balancieren
      });
      if (b.state === "edge") {
        // Taumeln: rudernde Arme, Oberkörper pendelt.
        const w = moving ? t * 24 : 0.8;
        tilt.rotation.x += 0.22 * Math.sin(w * 0.7);
        tilt.rotation.z += 0.3 * Math.sin(w * 0.55 + 1);
        arms.forEach((arm, i) => arm.rotation.set(Math.sin(w + i * Math.PI) * 1.2, 0, (i ? 1 : -1) * 1.7));
      } else if (cheer) {
        const hop = moving ? Math.abs(Math.sin(t * 6.5)) : 0;
        tilt.position.y = 0.3 * hop;
        tilt.rotation.set(0, 0, 0);
        root.rotation.y = moving ? 0.35 * Math.sin(t * 2.4) : 0; // zur Kamera
        arms.forEach((arm, i) => arm.rotation.set(-2.75, 0, (i ? 1 : -1) * (0.25 + (moving ? 0.2 * Math.sin(t * 13) : 0))));
        for (const leg of legs) leg.rotation.x = 0.35 * hop;
      }
      return undefined;
    },
  };
}
