// Ebbe & Flut: zeichnet die Teilchen und Ringe aus ../fx.ts. Ein fester Vorrat, je Form ein Netz mit Instanzen: Pro Spiel kommen
// höchstens elf Zeichenaufrufe dazu, und nur solange etwas zu sehen ist. Geometrien, Materialien und Texturen hängen im
// Szenenbaum und werden mit ihm frei, die Puffer der Instanzen gibt `dispose()` zurück.
import * as T from "three";
import { texture } from "../../hunt/models.ts";
import { stock, type Bit, type Pulse, type Shape } from "../fx.ts";
import { figureHeight } from "./Figures.ts";

const ringCount = 6;
const shapes = Object.keys(stock) as Shape[];

export function createFx() {
  const root = new T.Group();
  const star = texture(64, (c) => {
    c.fillStyle = "#ffffff";
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 2 * Math.PI,
        r = i % 2 ? 9 : 31;
      c.lineTo(32 + Math.sin(a) * r, 32 + Math.cos(a) * r);
    }
    c.fill();
  });
  const drop = texture(64, (c) => {
    const g = c.createRadialGradient(26, 24, 2, 32, 32, 30);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.75, "#e6e6e6");
    g.addColorStop(1, "#e6e6e600");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const soft = { transparent: true, depthWrite: false, toneMapped: false } as const;
  const stockOf = (shape: Shape, geometry: T.BufferGeometry, material: T.Material) => {
    const mesh = new T.InstancedMesh(geometry, material, stock[shape]);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0, new T.Color("#ffffff")); // legt den Farbpuffer an, bevor das Material übersetzt wird
    mesh.frustumCulled = false; // Die Hülle kennt nur die erste Lage der Instanzen.
    mesh.renderOrder = 4;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  };
  const meshes: Record<Shape, T.InstancedMesh> = {
    confetti: stockOf("confetti", new T.PlaneGeometry(1, 0.6), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false })),
    star: stockOf("star", new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: star, ...soft })),
    dot: stockOf("dot", new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: drop, ...soft })),
    coin: stockOf(
      "coin",
      new T.CylinderGeometry(0.5, 0.5, 0.16, 18).rotateX(Math.PI / 2),
      new T.MeshStandardMaterial({ roughness: 0.3, metalness: 0.45, emissive: "#c46a00", emissiveIntensity: 0.3 }),
    ),
  };

  const hoop = new T.RingGeometry(0.84, 1, 56).rotateX(-Math.PI / 2);
  // Jeder Ring verblasst für sich und braucht deshalb ein eigenes Material.
  const rings = Array.from({ length: ringCount }, () => {
    const mesh = new T.Mesh(hoop, new T.MeshBasicMaterial({ ...soft }));
    mesh.renderOrder = 3;
    mesh.visible = false;
    root.add(mesh);
    return mesh;
  });
  const dome = new T.Mesh(new T.SphereGeometry(1, 28, 18), new T.MeshBasicMaterial({ ...soft }));
  dome.renderOrder = 3;
  dome.visible = false;
  root.add(dome);

  const tones = new Map<string, T.Color>();
  const toneOf = (color: string) => {
    let tone = tones.get(color);
    if (!tone) tones.set(color, (tone = new T.Color(color)));
    return tone;
  };
  const matrix = new T.Matrix4(),
    at = new T.Vector3(),
    size = new T.Vector3(),
    turn = new T.Quaternion(),
    spin = new T.Quaternion(),
    angles = new T.Euler(),
    toward = new T.Vector3(0, 0, 1);

  return {
    root,
    update({ bits, pulses }: { bits: readonly Bit[]; pulses: readonly Pulse[] }, camera: T.Camera) {
      const used: Record<Shape, number> = { confetti: 0, star: 0, dot: 0, coin: 0 };
      for (const bit of bits) {
        const { shape } = bit;
        if (used[shape] >= stock[shape] || bit.size < 0.01) continue;
        if (shape === "star" || shape === "dot") turn.copy(camera.quaternion).multiply(spin.setFromAxisAngle(toward, bit.turn));
        else turn.setFromEuler(angles.set(bit.turn * 1.3, bit.turn, shape === "coin" ? 0 : bit.turn * 0.7));
        meshes[shape].setMatrixAt(used[shape], matrix.compose(at.set(bit.x, bit.y, bit.z), turn, size.setScalar(bit.size)));
        meshes[shape].setColorAt(used[shape]++, toneOf(bit.color));
      }
      for (const shape of shapes) {
        const mesh = meshes[shape];
        mesh.count = used[shape];
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.instanceColor!.needsUpdate = true;
      }

      const flat = pulses.filter((p) => !p.dome);
      rings.forEach((mesh, i) => {
        const pulse = flat[i];
        mesh.visible = !!pulse;
        if (!pulse) return;
        mesh.position.set(pulse.x, pulse.y + 0.05, pulse.z);
        mesh.scale.setScalar(pulse.r);
        mesh.material.color.copy(toneOf(pulse.color));
        mesh.material.opacity = 0.9 * pulse.power;
      });
      const shell = pulses.find((p) => p.dome);
      dome.visible = !!shell;
      if (shell) {
        dome.position.set(shell.x, shell.y + figureHeight * 0.52, shell.z);
        dome.scale.setScalar(shell.r);
        dome.material.color.copy(toneOf(shell.color));
        dome.material.opacity = 0.42 * shell.power;
      }
    },
    dispose() {
      for (const shape of shapes) meshes[shape].dispose();
    },
  };
}
