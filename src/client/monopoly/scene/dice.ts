// Monopoly: zwei Würfel auf fester Bahn mit zwei Aufprallen. Die Endlage folgt aus der Augenzahl des Servers, es gibt
// keine Physik.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { Dice } from "../../../shared/monopoly.ts";
import { keepOut } from "../layout.ts";
import { clamp, smooth } from "../motion.ts";

const size = 0.55;
const floor = 0.02;
const flight = 0.8; // Anteil der Phase, danach liegen die Würfel still

const pips: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0.5, 0.5]],
  2: [[0.27, 0.27], [0.73, 0.73]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
};

function face(value: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#fff8e8";
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = value === 1 ? "#c4342b" : "#2a2130";
  for (const [x, y] of pips[value]) {
    c.beginPath();
    c.arc(x * 128, y * 128, value === 1 ? 17 : 12.5, 0, 2 * Math.PI);
    c.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// Seiten in der Reihenfolge +x, −x, +y, −y, +z, −z. Gegenüberliegende ergeben sieben.
const sides = [3, 4, 1, 6, 2, 5];
const turn = (x: number, z: number) => new T.Quaternion().setFromEuler(new T.Euler(x, 0, z));
// Drehung, die diese Augenzahl nach oben bringt
const upward: Record<number, T.Quaternion> = {
  1: turn(0, 0),
  2: turn(-Math.PI / 2, 0),
  3: turn(0, Math.PI / 2),
  4: turn(0, -Math.PI / 2),
  5: turn(Math.PI / 2, 0),
  6: turn(Math.PI, 0),
};

// Fester Zufall je Wurf, nur für die Lage
function noise(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createDice() {
  const root = new T.Group();
  const geometry = new RoundedBoxGeometry(size, size, size, 3, 0.085);
  const materials = sides.map((value) => new T.MeshLambertMaterial({ map: face(value), toneMapped: false }));
  const dice = [0, 1].map(() => {
    const mesh = new T.Mesh(geometry, materials);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  });
  const up = new T.Vector3(0, 1, 0);
  const axis = new T.Vector3();
  const spin = new T.Quaternion();
  const yaw = new T.Quaternion();
  let throws = 0;
  let rolling = false;
  return {
    root,
    // `p`: Fortschritt des Wurfs, fehlt bei liegenden Würfeln
    update(values: Dice | null | undefined, p: number | undefined) {
      if (p !== undefined && !rolling) throws++;
      rolling = p !== undefined;
      const u = p === undefined ? 1 : clamp(p / flight);
      dice.forEach((mesh, i) => {
        const key = throws * 7 + i * 3;
        const side = i ? 1 : -1;
        const goal = {
          x: keepOut.dice.x + side * 0.42 + (noise(key) - 0.5) * 0.18,
          z: keepOut.dice.z + (noise(key + 1) - 0.5) * 0.7,
        };
        const from = { x: goal.x + 2.6 + i * 0.4, z: goal.z + 2.9 };
        const e = 1 - (1 - u) ** 2.4;
        const drop =
          u < 0.4
            ? 2.3 * (1 - (u / 0.4) ** 2)
            : u < 0.7
              ? 0.62 * Math.sin((Math.PI * (u - 0.4)) / 0.3)
              : u < 0.9
                ? 0.17 * Math.sin((Math.PI * (u - 0.7)) / 0.2)
                : 0;
        const left = 1 - smooth(u / 0.94);
        // Auf der Kante braucht der Würfel etwas mehr Höhe als liegend.
        const tilt = Math.abs(Math.sin(left * Math.PI * (4 + i) * 2)) * 0.12;
        mesh.position.set(from.x + (goal.x - from.x) * e, floor + size / 2 + drop + tilt, from.z + (goal.z - from.z) * e);
        // Quer zur Flugrichtung rollen, dann mit der richtigen Zahl oben liegen bleiben
        axis.set(goal.z - from.z, 0, from.x - goal.x).normalize();
        spin.setFromAxisAngle(axis, -left * Math.PI * (4 + i));
        yaw.setFromAxisAngle(up, (noise(key + 2) - 0.5) * 1.3);
        mesh.quaternion.copy(spin).multiply(yaw).multiply(upward[values?.[i] ?? (i ? 4 : 3)]);
      });
    },
  };
}
