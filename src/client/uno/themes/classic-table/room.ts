// classic-table: Spielzimmer und Licht. Die Kamera schaut steil von oben, sichtbar sind vor allem Boden, Teppich und was
// hinten niedrig an der Wand steht. Vor dem Tisch steht nichts.
import * as T from "three";
import { canvasTexture, paint } from "../../../monopoly/scene/canvas.ts";
import { contactShadows, softDisc, type Spot } from "../../scene/shade.ts";
import type { ThemeContext, ThemePart } from "../types.ts";
import { grain } from "./grain.ts";
import { moods, type MoodLook } from "./moods.ts";

const wallRadius = 8.6;
const chain = { radius: 7.3, reach: 1.36, high: 1, dip: 0.34, spans: 8, perSpan: 4 }; // Lichterkette, reach in rad

function floor(c: CanvasRenderingContext2D) {
  const boards = 8;
  const high = 1024 / boards;
  for (let i = 0; i < boards; i++) {
    c.fillStyle = ["#c69b70", "#c0956a", "#caa277", "#bb9066"][(i * 3) % 4];
    c.fillRect(0, i * high, 1024, high);
    grain(c, i * high, high, i, "#6b45251c");
    c.fillStyle = "#4e301b40";
    c.fillRect(0, i * high, 1024, 4);
    c.fillRect((i * 389) % 1020, i * high, 4, high);
  }
}

function rug(c: CanvasRenderingContext2D) {
  const disc = (r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(512, 512, r, 0, 2 * Math.PI);
    c.fill();
  };
  const line = (r: number, color: string, width: number) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.arc(512, 512, r, 0, 2 * Math.PI);
    c.stroke();
  };
  const cream = "#e8dac0";
  disc(510, cream);
  disc(490, "#b0645a");
  disc(450, cream);
  disc(440, "#4b6b7b");
  line(422, cream + "99", 3);
  c.fillStyle = cream + "cc";
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * 2 * Math.PI;
    c.beginPath();
    c.arc(512 + 470 * Math.cos(a), 512 + 470 * Math.sin(a), 5.5, 0, 2 * Math.PI);
    c.fill();
  }
  // Geflochten, in feinen Runden
  for (let r = 9; r < 508; r += 7) line(r, "#1d120c17", 2.5);
}

// Vier Scheiben mit weichem Rand
function panes(c: CanvasRenderingContext2D) {
  c.fillStyle = "#ffffff";
  c.shadowColor = "#ffffff";
  c.shadowBlur = 14;
  for (const x of [26, 134]) for (const y of [26, 134]) c.fillRect(x, y, 96, 96);
}

const lampOf = ({ color, power, at }: MoodLook["sun"]) => {
  const lamp = new T.DirectionalLight(color, power);
  lamp.position.set(...at);
  return lamp;
};

const at = (angle: number, r: number) => ({ x: Math.sin(angle) * r, z: -Math.cos(angle) * r });

// Lichterkette in den Farben der Karten, in Bögen von Pfosten zu Pfosten
function lights({ kit: k, edition, own }: ThemeContext, glow: number): ThemePart {
  const root = new T.Group();
  const { radius, reach, high, dip, spans, perSpan } = chain;
  const point = (p: number) => {
    const { x, z } = at((2 * p - 1) * reach, radius);
    return new T.Vector3(x, high - dip * Math.sin(Math.PI * ((p * spans) % 1)), z);
  };
  const steps = spans * 10;
  const wire = new T.CatmullRomCurve3(Array.from({ length: steps + 1 }, (_, i) => point(i / steps)));
  root.add(new T.Mesh(new T.TubeGeometry(wire, steps, 0.014, 4), new T.MeshLambertMaterial({ color: "#4a3850" })));
  const posts = new T.Group();
  for (let i = 0; i <= spans; i++) {
    const { x, z } = point(i / spans);
    k.tube(posts, "#a9683c", x, high / 2, z, 0.045, high, 0.035, 10);
    k.ball(posts, "#fff3dc", x, high + 0.03, z, 0.07);
  }
  const count = spans * perSpan;
  const hangs = Array.from({ length: count }, (_, i) => point((i + 0.5) / count));
  for (const { x, y, z } of hangs) k.tube(posts, "#3b2d3d", x, y - 0.02, z, 0.04, 0.08, 0.03, 8); // Fassungen
  root.add(k.batch(posts));

  const bulb = new T.MeshBasicMaterial({ toneMapped: false });
  const bulbs = new T.InstancedMesh(new T.SphereGeometry(0.075, 14, 10).scale(1, 1.25, 1), bulb, count);
  // Lichthof, zur Kamera geneigt und knapp vor der Birne: Seine helle Mitte ist zugleich ihr Glühfaden.
  const shine = new T.MeshBasicMaterial({
    map: own(softDisc()),
    transparent: true,
    opacity: 0.8 * glow,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false,
  });
  const halos = new T.InstancedMesh(new T.PlaneGeometry(0.72, 0.72).rotateX(-0.84).translate(0, 0.09, 0.08), shine, count);
  halos.visible = glow > 0;
  const tones = Object.values(edition.colors).map(({ hex }) => new T.Color(hex));
  const matrix = new T.Matrix4();
  const warm = new T.Color("#ffd591");
  hangs.forEach(({ x, y, z }, i) => {
    matrix.makeTranslation(x, y - 0.14, z);
    bulbs.setMatrixAt(i, matrix);
    halos.setMatrixAt(i, matrix);
    // Tagsüber glimmen sie nur
    const tone = tones[i % 4].clone().lerp(warm, 0.25 + 0.25 * glow);
    bulbs.setColorAt(i, tone);
    halos.setColorAt(i, tone.lerp(warm, 0.35));
  });
  root.add(bulbs, halos);
  return {
    root,
    update(_, { t, moving, party }) {
      if (glow) shine.opacity = glow * (0.8 + (moving ? (party ? 0.2 * Math.sin(t * 6) : 0.08 * Math.sin(t * 1.3)) : 0));
    },
  };
}

// Bauklötze, wo sonst der Beistelltisch steht
const blocks: [number, number, number][] = [[-5.4, 0.25, -4.9], [-4.85, 0.25, -5.15], [-5.15, 0.75, -5]];
const shelfAndPlant: Spot[] = [{ x: 0, z: -7.4, w: 7, d: 2.3 }, { x: 5, z: -5.6, w: 1.9 }];

function furniture({ kit: k, edition, models }: ThemeContext) {
  const things = new T.Group();
  for (let i = -16; i <= 16; i++) {
    const { x, z } = at(i * 0.095, wallRadius - 0.08);
    k.box(things, "#f0e2ca", x, 0.17, z, 0.86, 0.34, 0.1).rotation.y = -i * 0.095;
  }
  // Regal mit Spieleschachteln
  k.box(things, "#8f5a38", 0, 0.45, -7.5, 5.2, 0.9, 0.8, true);
  k.box(things, "#b57b4d", 0, 0.94, -7.5, 5.5, 0.1, 0.95, true);
  const tones = Object.values(edition.colors).map((c) => c.hex);
  for (let i = 0; i < 7; i++) {
    const high = 0.26 + ((i * 5) % 3) * 0.09;
    k.box(things, tones[i % 4], -2.2 + i * 0.73, 1 + high / 2, -7.45, 0.6, high, 0.55, true).rotation.y = ((i % 3) - 1) * 0.12;
    k.box(things, "#fff6e0", -2.2 + i * 0.73, 1 + high + 0.012, -7.45, 0.34, 0.02, 0.2);
  }
  // Pflanze
  k.tube(things, "#c66f4d", 5, 0.4, -5.6, 0.42, 0.8, 0.54, 24);
  k.tube(things, "#5a3a28", 5, 0.81, -5.6, 0.5, 0.03, 0.5, 24);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const leaf = k.ball(things, i % 2 ? "#4f9d57" : "#3d8549", 5 + 0.34 * Math.cos(a), 1.2 + (i % 3) * 0.2, -5.6 + 0.34 * Math.sin(a), 0.15, 0.48, 0.09);
    leaf.rotation.set(0.5 * Math.sin(a), -a, -0.5 * Math.cos(a));
  }
  if (!models.prop) blocks.forEach(([x, y, z], i) => (k.box(things, tones[i], x, y, z, 0.5, 0.5, 0.5, true).rotation.y = i * 0.5));
  return things;
}

export function room(ctx: ThemeContext): ThemePart & { sun: T.DirectionalLight } {
  const { renderer, scene, kit: k, palette, own, lighting, models } = ctx;
  const mood = moods[lighting];
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = mood.exposure;
  scene.background = new T.Color(palette.room).multiply(new T.Color(mood.tint));

  const root = new T.Group();
  const sun = lampOf(mood.sun);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 5; // weicher Rand
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  root.add(sun, lampOf(mood.fill), lampOf(mood.back), new T.HemisphereLight(mood.sky, mood.ground, mood.ambient));
  if (mood.lamp) {
    const lamp = new T.SpotLight("#ffcf8a", mood.lamp, 0, 0.5, 0.75, 0); // ohne Abfall, Stärke wie bei der Sonne
    lamp.position.set(0, 12, 0);
    root.add(lamp, lamp.target);
  }

  if (models.prop) {
    const side = new T.Group();
    k.tube(side, "#8a5633", 0, 0.24, 0, 0.16, 0.48, 0.12, 14);
    k.tube(side, "#c98a55", 0, 0.5, 0, 0.92, 0.08, 0.92, 32);
    k.batch(side).traverse((o) => (o.castShadow = o.receiveShadow = true));
    side.position.set(-5.2, 0, -4.9);
    models.prop.position.set(-5.2, 0.54, -4.9);
    root.add(side, models.prop);
  }
  // Kontaktschatten der Deko, über Boden und Teppich
  const things: Spot[] = models.prop ? [{ x: -5.2, z: -4.9, w: 2.5 }] : models.room ? [] : blocks.slice(0, 2).map(([x, , z]) => ({ x, z, w: 1.15 }));
  if (!models.room) things.push(...shelfAndPlant);
  if (things.length) root.add(contactShadows(own, things, 0.022, 0.5));
  // Ein eigener Raum ersetzt Boden, Wand und Einrichtung, das Licht bleibt.
  if (models.room) {
    root.add(models.room);
    return { root, sun };
  }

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
  const daylight = new T.Mesh(
    new T.PlaneGeometry(3.1, 3.9).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: own(canvasTexture(paint(256, 256, panes))),
      color: mood.panes.color,
      transparent: true,
      opacity: mood.panes.opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  daylight.position.set(5.6, 0.03, -2.6);
  daylight.rotation.y = 0.5;
  const deco = furniture(ctx);
  k.batch(deco).traverse((o) => (o.castShadow = o.receiveShadow = true));
  const garland = lights(ctx, mood.bulbs);
  root.add(ground, carpet, wall, daylight, deco, garland.root);
  return { root, sun, update: garland.update };
}
