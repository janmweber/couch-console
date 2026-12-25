// Heiße Kartoffel: das Drumherum hinter der Bühne. Publikum aus Kartoffeln, Zelte, Sonnenblumen, Ballons, Kürbisse, Gräser
// und Schmetterlinge. Das Publikum fiebert mit, auch das nur nach Hitzestufe, nie nach der Zeit darin.
import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Heat } from "../../../shared/potato.ts";
import { texture } from "../../hunt/models.ts";
import { faces, paint } from "../face.ts";

const wave = (i: number, k: number) => Math.sin(i * k) * 0.5 + 0.5; // 0..1, feste Streuung ohne Zufall
const lawnY = -0.52;
const party = ["#ff5d6c", "#ffc93c", "#2fbf8f", "#4a8dff", "#b06bff"];

type Spot = { x: number; y: number; z: number; size: [number, number, number]; turn?: number; tilt?: number };

export function createGarden() {
  const root = new T.Group();
  const matrix = new T.Matrix4(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    euler = new T.Euler(),
    quaternion = new T.Quaternion(),
    tint = new T.Color();
  const pose = ({ x, y, z, size: s, turn = 0, tilt = 0 }: Spot) =>
    matrix.compose(at.set(x, y, z), quaternion.setFromEuler(euler.set(0, turn, tilt)), size.set(...s));
  const scatter = (geometry: T.BufferGeometry, material: T.Material, spots: Spot[], tones: string[]) => {
    const mesh = new T.InstancedMesh(geometry, material, spots.length);
    spots.forEach((s, i) => {
      mesh.setMatrixAt(i, pose(s));
      mesh.setColorAt(i, tint.set(tones[i % tones.length]));
    });
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  const list = <V,>(count: number, make: (i: number) => V) => Array.from({ length: count }, (_, i) => make(i));
  const plain = new T.MeshLambertMaterial();
  const ball = new T.SphereGeometry(1, 16, 12),
    box = new T.BoxGeometry();

  // --- Publikum: zwei Reihen im Bogen hinter der Bühne, die hintere auf einer Bank ---
  const masks = ([0, 1, 2, 3] as const).map((heat) =>
    texture(512, (c) => {
      c.fillStyle = "#fff";
      c.fillRect(0, 0, 512, 512);
      // Auf der Kugel zeigt u = 0,25 nach vorn
      c.translate(128, 235);
      c.scale(1.75, 2.5);
      c.translate(-60, -54);
      paint(c, faces[heat]);
    }),
  );
  const crowd = list(34, (i) => {
    const back = i >= 16;
    const n = back ? i - 16 : i,
      count = back ? 18 : 16;
    const angle = ((n + 0.5) / count - 0.5) * 1.66 + 0.03 * (wave(i, 5.7) - 0.5),
      r = back ? 8.1 : 7.25;
    const big = 0.25 + 0.06 * wave(i, 3.3);
    return { x: Math.sin(angle) * r, y: lawnY + big * 1.05 + (back ? 0.42 : 0.05), z: -Math.cos(angle) * r, big, turn: -angle * 0.75, beat: 2 + wave(i, 1.9), shift: i * 2.4 };
  });
  const faceMaterial = new T.MeshLambertMaterial({ map: masks[0] });
  const heads = scatter(
    ball,
    faceMaterial,
    crowd.map(({ x, y, z, big, turn }) => ({ x, y, z, turn, size: [big * 1.12, big * 1.05, big] })),
    ["#d49a5c", "#c78a4c", "#e0ac6c", "#bd8148"],
  );
  heads.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // Partyhüte für jede dritte
  const hats = scatter(
    new T.ConeGeometry(1, 2.2, 14),
    plain,
    crowd.filter((_, i) => i % 3 === 0).map(({ x, y, z, big }) => ({ x, y: y + big * 1.45, z, size: [big * 0.42, big * 0.42, big * 0.42] })),
    party,
  );
  scatter(
    box,
    plain,
    list(18, (i) => {
      const angle = ((i + 0.5) / 18 - 0.5) * 1.72;
      return { x: Math.sin(angle) * 8.1, y: lawnY + 0.3, z: -Math.cos(angle) * 8.1, turn: -angle, size: [0.8, 0.12, 0.5] };
    }),
    ["#c98f4e", "#d9a263"],
  );

  // --- Zwei gestreifte Zelte am Bildrand ---
  const stripes = (tone: string) => {
    const map = texture(256, (c) => {
      for (let i = 0; i < 16; i++) {
        c.fillStyle = i % 2 ? "#fff6e6" : tone;
        c.fillRect(i * 16, 0, 16, 256);
      }
    });
    return new T.MeshLambertMaterial({ map });
  };
  for (const [x, tone] of [[-9.5, "#e0483a"], [9.5, "#3f8fe0"]] as const) {
    const cloth = stripes(tone);
    const tent = new T.Group();
    const wall = new T.Mesh(new T.CylinderGeometry(1.25, 1.4, 1.15, 32, 1, true), cloth);
    wall.position.y = lawnY + 0.57;
    const roof = new T.Mesh(new T.ConeGeometry(1.65, 1.1, 32, 1, true), cloth);
    roof.position.y = lawnY + 1.65;
    const knob = new T.Mesh(ball, new T.MeshLambertMaterial({ color: "#ffc93c" }));
    knob.scale.setScalar(0.13);
    knob.position.y = lawnY + 2.25;
    const door = new T.Mesh(new T.CircleGeometry(0.5, 24, 0, Math.PI), new T.MeshLambertMaterial({ color: "#5a2417" }));
    door.scale.y = 1.7;
    door.position.set(0, lawnY + 0.02, 1.42);
    tent.add(wall, roof, knob, door);
    tent.position.set(x, 0, -5.3);
    tent.rotation.y = -x * 0.06;
    root.add(tent);
  }

  // --- Sonnenblumen vor dem Zaun ---
  const flowers = list(20, (i) => {
    const side = i % 2 ? 1 : -1;
    const angle = side * (0.12 + 0.95 * ((Math.floor(i / 2) + 0.5) / 10));
    return { x: Math.sin(angle) * 10.6, z: 1 - Math.cos(angle) * 9.4, tall: 0.95 + 0.35 * wave(i, 4.7), turn: -angle * 0.5 };
  });
  scatter(new T.CylinderGeometry(0.03, 0.04, 1, 6), plain, flowers.map(({ x, z, tall }) => ({ x, y: lawnY + tall / 2, z, size: [1, tall, 1] })), ["#4f9a3f"]);
  scatter(ball, plain, flowers.map(({ x, z, tall }, i) => ({ x: x + (i % 2 ? 0.12 : -0.12), y: lawnY + tall * 0.45, z, tilt: i % 2 ? 0.5 : -0.5, size: [0.15, 0.045, 0.08] })), ["#5fb44c"]);
  const petals = mergeGeometries(
    list(12, (i) => {
      const g = new T.SphereGeometry(1, 8, 6);
      g.scale(0.045, 0.1, 0.02);
      g.translate(0, 0.15, 0);
      return g.rotateZ((i / 12) * 2 * Math.PI);
    }),
  );
  petals.rotateX(-0.5);
  const heart = new T.SphereGeometry(1, 12, 8).scale(0.115, 0.115, 0.05).rotateX(-0.5);
  const head = (z: number) => flowers.map((f) => ({ x: f.x, y: lawnY + f.tall, z: f.z + z, turn: f.turn, size: [1.15, 1.15, 1.15] as [number, number, number] }));
  scatter(petals, plain, head(0.05), ["#ffc93c", "#ffb91f"]);
  scatter(heart, plain, head(0.07), ["#6b3f1d"]);

  // --- Gräser und Kürbisse ---
  scatter(
    new T.ConeGeometry(0.05, 0.3, 4),
    plain,
    list(260, (i) => {
      const tuft = Math.floor(i / 4);
      const angle = (wave(tuft, 9.1) - 0.5) * 4.4,
        r = 6.9 + 3 * wave(tuft, 6.3);
      return { x: Math.sin(angle) * r + 0.07 * ((i % 4) - 1.5), y: lawnY + 0.13, z: -Math.cos(angle) * r, tilt: 0.22 * (1.5 - (i % 4)), size: [1, 0.8 + 0.5 * wave(i, 2.1), 1] };
    }),
    ["#4f9f43", "#7cc65f", "#5cae4b"],
  );
  const pumpkin = mergeGeometries(
    list(8, (i) => new T.SphereGeometry(1, 10, 8).scale(0.16, 0.24, 0.12).translate(0, 0, 0.17).rotateY((i / 8) * 2 * Math.PI)),
  );
  const patch: [number, number, number][] = [[-6.95, -1.7, 1.25], [-7.4, -1.2, 0.95], [7.05, -1.35, 1.2], [7.5, -1.75, 0.9], [-6.4, -5.3, 1], [6.2, -5.5, 1.1]];
  scatter(pumpkin, plain, patch.map(([x, z, s], i) => ({ x, y: lawnY + 0.22 * s, z, turn: i, size: [s, s, s] })), ["#f08a2a", "#f59d3c", "#e57a1f"]);
  scatter(box, plain, patch.map(([x, z, s]) => ({ x, y: lawnY + 0.48 * s, z, tilt: 0.25, size: [0.06, 0.16, 0.06] })), ["#5d8a3a"]);

  // --- Luftballons am Zaun ---
  const bunches = [-5.1, 5.1].flatMap((x, side) =>
    list(3, (i) => ({ x: x + (i - 1) * 0.36, y: 0.75 + (i === 1 ? 0.34 : 0), z: -7.35, foot: x, tone: party[(side * 3 + i) % 5] })),
  );
  const balloons = bunches.map(({ x, y, z, foot, tone }) => {
    const g = new T.Group();
    const skin = new T.Mesh(ball, new T.MeshLambertMaterial({ color: tone, emissive: tone, emissiveIntensity: 0.15 }));
    skin.scale.set(0.21, 0.26, 0.21);
    const length = y - lawnY;
    const string = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, length, 4), new T.MeshLambertMaterial({ color: "#fff6e6" }));
    string.position.set((foot - x) / 2, -length / 2 - 0.1, 0);
    string.rotation.z = -Math.atan2(x - foot, length);
    g.add(skin, string);
    g.position.set(x, y, z);
    root.add(g);
    return g;
  });

  // --- Schmetterlinge ---
  const wing = new T.CircleGeometry(0.13, 10).scale(0.8, 1.1, 1).translate(0.1, 0, 0).rotateX(-Math.PI / 2);
  const butterflies = [["#ffd84d", -5.6, -5.9], ["#ff9fd0", 5.2, -6.6], ["#8fdcff", -8.2, -4.6], ["#ffffff", 7.9, -4.9]].map(([tone, x, z], i) => {
    const material = new T.MeshLambertMaterial({ color: tone as string, side: T.DoubleSide, emissive: tone as string, emissiveIntensity: 0.25 });
    const g = new T.Group();
    const wings = [0, 1].map((side) => {
      const hinge = new T.Group();
      hinge.rotation.y = side * Math.PI;
      const flap = new T.Mesh(wing, material);
      hinge.add(flap);
      g.add(hinge);
      return flap;
    });
    root.add(g);
    return { g, wings, x: x as number, z: z as number, i };
  });

  return {
    root,
    masks, // gerade nicht gezeigte Mienen findet das Aufräumen nicht im Szenenbaum
    update(t: number, moving: boolean, heat: Heat, cheer: boolean) {
      faceMaterial.map = masks[heat];
      // Ruhig wippen, bei Hitze zittern, nach dem Knall hüpfen
      const hop = cheer ? 0.3 : 0.05 + 0.03 * heat,
        pace = cheer ? 3.4 : 1 + 0.7 * heat;
      let hat = 0;
      crowd.forEach(({ x, y, z, big, turn, beat, shift }, i) => {
        const up = moving ? hop * Math.abs(Math.sin(t * beat * pace * 0.8 + shift)) : 0;
        const tilt = moving ? 0.09 * Math.sin(t * beat * pace * 0.6 + shift) : 0;
        heads.setMatrixAt(i, pose({ x, y: y + up, z, turn, tilt, size: [big * 1.12, big * 1.05, big] }));
        if (i % 3 === 0) hats.setMatrixAt(hat++, pose({ x: x - tilt * big * 1.4, y: y + up + big * 1.45, z, tilt, size: [big * 0.42, big * 0.42, big * 0.42] }));
      });
      heads.instanceMatrix.needsUpdate = hats.instanceMatrix.needsUpdate = true;
      balloons.forEach((g, i) => (g.rotation.z = moving ? 0.07 * Math.sin(t * 1.3 + i * 0.9) : 0));
      for (const { g, wings, x, z, i } of butterflies) {
        const s = moving ? t * 0.5 + i * 2 : i;
        g.position.set(x + 1.1 * Math.sin(s), 0.35 + 0.3 * Math.sin(s * 2.3), z + 0.5 * Math.cos(s * 1.4));
        g.rotation.y = s * 1.1;
        for (const w of wings) w.rotation.z = moving ? 0.35 + 0.75 * Math.sin(t * 13 + i) : 0.5;
      }
    },
  };
}
