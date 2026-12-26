// classic-table: Spielzimmer und Licht. Die Kamera schaut steil von oben, sichtbar sind vor allem Boden, Teppich und was
// hinten niedrig an der Wand steht. Vor dem Tisch steht nichts.
import * as T from "three";
import { canvasTexture, paint } from "../../../monopoly/scene/canvas.ts";
import type { ThemeContext, ThemePart } from "../types.ts";

const wallRadius = 8.6;

function floor(c: CanvasRenderingContext2D) {
  const boards = 8;
  const high = 1024 / boards;
  for (let i = 0; i < boards; i++) {
    c.fillStyle = ["#d9a870", "#d29f66", "#deb07a", "#cd9a62"][(i * 3) % 4];
    c.fillRect(0, i * high, 1024, high);
    c.fillStyle = "#7a4c2430";
    c.fillRect(0, i * high, 1024, 5);
    c.fillRect((i * 389) % 1024, i * high, 5, high);
  }
}

function rug(c: CanvasRenderingContext2D) {
  const disc = (r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(512, 512, r, 0, 2 * Math.PI);
    c.fill();
  };
  disc(510, "#f6e7cb");
  disc(486, "#d9694f");
  disc(446, "#f6e7cb");
  disc(430, "#4f86a8");
  c.fillStyle = "#f6e7cb";
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 2 * Math.PI;
    c.beginPath();
    c.arc(512 + 466 * Math.cos(a), 512 + 466 * Math.sin(a), 9, 0, 2 * Math.PI);
    c.fill();
  }
}

const lampOf = (color: string, power: number, x: number, y: number, z: number) => {
  const lamp = new T.DirectionalLight(color, power);
  lamp.position.set(x, y, z);
  return lamp;
};

export function room(ctx: ThemeContext): ThemePart & { sun: T.DirectionalLight } {
  const { renderer, scene, kit: k, palette, own, edition } = ctx;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  scene.background = new T.Color(palette.room);

  const root = new T.Group();
  const sun = lampOf("#ffe9c4", 2.5, -5, 12, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  root.add(sun, lampOf("#a9c8ff", 0.7, 7, 7, 5), lampOf("#ffd9b0", 0.8, 3, 6, -9), new T.HemisphereLight("#fff4e2", "#c08a62", 1.2));

  const wood = own(canvasTexture(paint(1024, 1024, floor)));
  wood.wrapS = wood.wrapT = T.RepeatWrapping;
  wood.repeat.set(4, 4);
  const ground = new T.Mesh(new T.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: wood }));
  const carpet = new T.Mesh(
    new T.CircleGeometry(5.7, 72).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ map: own(canvasTexture(paint(1024, 1024, rug))) }),
  );
  carpet.position.y = 0.015;
  ground.receiveShadow = carpet.receiveShadow = true;
  const wall = new T.Mesh(
    new T.CylinderGeometry(wallRadius, wallRadius, 6, 64, 1, true, Math.PI / 2, Math.PI).translate(0, 3, 0),
    new T.MeshLambertMaterial({ color: palette.room, side: T.BackSide }),
  );
  root.add(ground, carpet, wall);

  // Regal mit Spieleschachteln, Pflanze und Bauklötze
  const things = new T.Group();
  const at = (angle: number, r: number) => ({ x: Math.sin(angle) * r, z: -Math.cos(angle) * r });
  for (let i = -16; i <= 16; i++) {
    const { x, z } = at(i * 0.095, wallRadius - 0.08);
    k.box(things, "#fff3dc", x, 0.17, z, 0.86, 0.34, 0.1).rotation.y = -i * 0.095;
  }
  k.box(things, "#a9683c", 0, 0.45, -7.5, 5.2, 0.9, 0.8, true);
  k.box(things, "#c98a55", 0, 0.94, -7.5, 5.5, 0.1, 0.95, true);
  const tones = Object.values(edition.colors).map((c) => c.hex);
  for (let i = 0; i < 7; i++) {
    const high = 0.26 + ((i * 5) % 3) * 0.09;
    k.box(things, tones[i % 4], -2.2 + i * 0.73, 1 + high / 2, -7.45, 0.6, high, 0.55, true).rotation.y = ((i % 3) - 1) * 0.12;
    k.box(things, "#fff6e0", -2.2 + i * 0.73, 1 + high + 0.012, -7.45, 0.34, 0.02, 0.2);
  }
  k.tube(things, "#e07a4f", 5, 0.4, -5.6, 0.42, 0.8, 0.54, 24);
  k.tube(things, "#5a3a28", 5, 0.81, -5.6, 0.5, 0.03, 0.5, 24);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const leaf = k.ball(things, i % 2 ? "#4f9d57" : "#3d8549", 5 + 0.34 * Math.cos(a), 1.2 + (i % 3) * 0.2, -5.6 + 0.34 * Math.sin(a), 0.15, 0.48, 0.09);
    leaf.rotation.set(0.5 * Math.sin(a), -a, -0.5 * Math.cos(a));
  }
  const blocks: [number, number, number][] = [[-5.4, 0.25, -4.9], [-4.85, 0.25, -5.15], [-5.15, 0.75, -5]];
  blocks.forEach(([x, y, z], i) => (k.box(things, tones[i], x, y, z, 0.5, 0.5, 0.5, true).rotation.y = i * 0.5));
  k.batch(things).traverse((o) => (o.castShadow = o.receiveShadow = true));
  root.add(things);
  return { root, sun };
}
