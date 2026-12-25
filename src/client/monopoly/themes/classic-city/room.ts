// classic-city: Kuppel, Licht, Tisch, Brettsockel und die gemalte Fläche der Brettmitte. `lighting` wirkt über moods.ts,
// `palette` und `boardStyle` auf Farben, Material und Kantenform.
import * as T from "three";
import type { BoardStyle } from "../../../../shared/monopoly.ts";
import { baseHeight, centerSize, edge, keepOut } from "../../layout.ts";
import { canvasTexture, paint } from "../../scene/canvas.ts";
import type { ThemeContext, ThemePart } from "../types.ts";
import { moods } from "./moods.ts";
import { ring } from "./ring.ts";
import { sky } from "./sky.ts";
import { lampSpots } from "./town.ts";

const painted = (ctx: ThemeContext, size: number, draw: (c: CanvasRenderingContext2D) => void) =>
  ctx.own(canvasTexture(paint(size, size, draw)));

// Holzdielen. `boards` je Kachel, eine ganze Welle je Maserung, damit die Wiederholung nahtlos bleibt.
function planks(color: string, boards = 6) {
  return (c: CanvasRenderingContext2D) => {
    const base = new T.Color(color);
    const tone = new T.Color();
    const high = 1024 / boards;
    for (let i = 0; i < boards; i++) {
      const y = i * high;
      c.fillStyle = "#" + tone.copy(base).multiplyScalar(0.88 + 0.05 * ((i * 5) % 4)).getHexString();
      c.fillRect(0, y, 1024, high + 1);
      c.strokeStyle = "#0000001c";
      c.lineWidth = 3;
      for (let gy = y + 18; gy < y + high - 8; gy += 25) {
        c.beginPath();
        c.moveTo(0, gy + 7 * Math.sin(i * 2 + gy));
        for (let x = 32; x <= 1024; x += 32) c.lineTo(x, gy + 7 * Math.sin((x / 1024) * 2 * Math.PI + i * 2 + gy));
        c.stroke();
      }
      c.fillStyle = "#00000040";
      c.fillRect(0, y, 1024, 5);
      c.fillRect((i * 389) % 1024, y, 5, high);
    }
  };
}

const lampOf = ({ color, power, from }: { color: string; power: number; from: [number, number, number] }) => {
  const lamp = new T.DirectionalLight(color, power);
  lamp.position.set(...from);
  return lamp;
};

const table = { x: 9.4, z: 8.6, r: 2.2, thick: 0.6, tile: 14 }; // halbe Maße, Eckradius, Dicke, Kantenlänge einer Bildkachel

export function environment(ctx: ThemeContext): ThemePart & { sun: T.DirectionalLight } {
  const { renderer, scene, palette, lighting } = ctx;
  const mood = moods[lighting];
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = mood.exposure;
  scene.background = new T.Color(mood.sky.floor); // falls die Kuppel einmal fehlt

  const root = new T.Group();
  const sun = lampOf(mood.sun);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 1, far: 34 });
  const { sky: above, ground, power } = mood.air;
  root.add(sky(mood, palette), new T.HemisphereLight(above, ground, power), sun, lampOf(mood.rim));

  // Tischplatte mit runden Ecken. Dahinter öffnet sich der Raum.
  const { x, z, r, thick, tile } = table;
  const shape = new T.Shape();
  shape.moveTo(-x + r, -z);
  shape.lineTo(x - r, -z);
  shape.absarc(x - r, -z + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, z - r);
  shape.absarc(x - r, z - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, z);
  shape.absarc(-x + r, z - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -z + r);
  shape.absarc(-x + r, -z + r, r, Math.PI, 1.5 * Math.PI, false);
  const slab = new T.ExtrudeGeometry(shape, {
    depth: thick,
    bevelEnabled: true,
    bevelSize: 0.12,
    bevelThickness: 0.12,
    bevelSegments: 3,
    curveSegments: 10,
  }).rotateX(-Math.PI / 2);
  const own = ctx.images.table;
  const wood = own ?? painted(ctx, 1024, planks(palette.table));
  // Eigene Bilder wiederholen sich gespiegelt, dann stört keine Naht. Die mittlere Kachel liegt genau unter dem Brett.
  wood.wrapS = wood.wrapT = own ? T.MirroredRepeatWrapping : T.RepeatWrapping;
  wood.repeat.setScalar(1 / tile);
  wood.offset.setScalar(0.5);
  const top = new T.Mesh(slab, new T.MeshLambertMaterial({ map: wood }));
  top.position.y = -baseHeight - thick - 0.12;
  top.receiveShadow = true;
  root.add(top);
  return { root, sun };
}

// Texturkoordinaten in Weltmaß: ein Bild je `size` Einheiten, auf jeder Seite unverzerrt
function worldUv(geometry: T.BufferGeometry, size: number) {
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i))];
    if (ny > 0.5) uv.setXY(i, x / size, -z / size);
    else if (nx > 0.5) uv.setXY(i, z / size, y / size);
    else uv.setXY(i, x / size, y / size);
  }
  return geometry;
}

// Randprofil je Stil: Höhe über dem Brett, Glanz und Zierrat
const profiles: Record<BoardStyle, { rim: number; rough: number; grain: boolean; trim: "line" | "inlay" | "neon" }> = {
  classic: { rim: 0.14, rough: 0.55, grain: false, trim: "line" }, // lackiert, mit farbiger Linie und runden Eckknöpfen
  wood: { rim: 0.2, rough: 0.85, grain: true, trim: "inlay" }, // gemasert, dunkle Einlage, Messing an den Ecken
  dark: { rim: 0.08, rough: 0.3, grain: false, trim: "neon" }, // flach und glatt, mit leuchtender Fuge
};

export function boardFrame(ctx: ThemeContext): ThemePart {
  const { kit: k, palette, boardStyle, images } = ctx;
  const { rim: high, rough, grain, trim } = profiles[boardStyle];
  const root = new T.Group();
  const wide = 0.5;
  const outer = edge + 2 * wide;
  const middle = (edge + wide) / 2 + 0.02;

  let map: T.Texture | null = images.frame ?? null;
  if (!map && grain) map = painted(ctx, 1024, planks(palette.frame, 5));
  if (map) map.wrapS = map.wrapT = images.frame ? T.MirroredRepeatWrapping : T.RepeatWrapping;
  const material = new T.MeshStandardMaterial({ color: map ? "#ffffff" : palette.frame, map, roughness: rough, metalness: 0.05 });
  const block = (x: number, y: number, z: number, w: number, h: number, d: number) => {
    const mesh = new T.Mesh(worldUv(new T.BoxGeometry(w, h, d).translate(x, y, z), 3), material);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  };
  block(0, -baseHeight / 2 - 0.005, 0, outer, baseHeight - 0.01, outer);
  const [low, center] = [-0.1, (high - 0.1) / 2];
  for (const s of [-1, 1]) {
    block(0, center, s * middle, outer, high - low, wide);
    block(s * middle, center, 0, wide, high - low, outer - 2 * wide);
  }

  const solid = new T.Group();
  const bright = new T.Group();
  const line = trim === "neon" ? bright : solid;
  const paintOf = trim === "inlay" ? "#3a2415" : palette.accent;
  for (const s of [-1, 1]) {
    k.box(line, paintOf, 0, high + 0.002, s * middle, outer - 0.8, 0.012, trim === "neon" ? 0.045 : 0.07);
    k.box(line, paintOf, s * middle, high + 0.002, 0, trim === "neon" ? 0.045 : 0.07, 0.012, outer - 0.8);
    for (const t of [-1, 1]) {
      const [x, z] = [s * middle, t * middle];
      if (trim === "neon") k.box(line, paintOf, x, high + 0.012, z, 0.2, 0.024, 0.2);
      else k.tube(solid, trim === "inlay" ? "#d0a24c" : palette.accent, x, high - 0.02, z, 0.21, 0.12, 0.16, 24);
    }
  }
  for (const [group, glows] of [[solid, false], [bright, true]] as const) {
    if (!group.children.length) continue;
    k.batch(group, glows);
    if (!glows) group.traverse((o) => (o.castShadow = o.receiveShadow = true));
    root.add(group);
  }

  const ground = images.center ?? painted(ctx, 2048, (c) => park(c, ctx));
  const face = new T.Mesh(
    new T.PlaneGeometry(centerSize, centerSize).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ map: ground, toneMapped: false }),
  );
  face.position.y = 0.012;
  face.receiveShadow = true;
  root.add(face);
  return { root };
}

// Park, Ringstraße und Würfelplatz von oben, 1 Einheit = 1 Feldbreite
function park(c: CanvasRenderingContext2D, { palette, lighting }: ThemeContext) {
  const { glow } = moods[lighting];
  const half = centerSize / 2;
  c.scale(2048 / centerSize, 2048 / centerSize);
  c.translate(half, half);
  c.fillStyle = palette.board;
  c.fillRect(-half, -half, centerSize, centerSize);
  // Gemähte Bahnen
  c.fillStyle = "#ffffff12";
  for (let i = 0; i < 9; i += 2) c.fillRect(-half + i, -half, 1, centerSize);

  // Gehwege vor den Häuserzeilen, dann die Straße mit zwei Spuren
  const road = (width: number, color: string, dash: number[] = []) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.beginPath();
    c.roundRect(-ring.w / 2, ring.z - ring.d / 2, ring.w, ring.d, ring.r);
    c.stroke();
    c.setLineDash([]);
  };
  road(0.78, "#efe3c8");
  road(0.58, "#5d6270");
  road(0.03, "#fff6dc", [0.2, 0.16]);
  // Schienen der Tram auf der äußeren Spur
  c.strokeStyle = "#aeb4c0";
  c.lineWidth = 0.018;
  for (const off of [0.085, 0.185]) {
    c.beginPath();
    c.roundRect(-ring.w / 2 - off, ring.z - ring.d / 2 - off, ring.w + 2 * off, ring.d + 2 * off, ring.r + off);
    c.stroke();
  }
  // Zebrastreifen vor dem Park
  c.fillStyle = "#fff6dc";
  for (let i = -3; i <= 3; i++) c.fillRect(i * 0.13 - 0.035, 0.7, 0.07, 0.5);

  // Wege im Park: rund um den Brunnen, nach vorn zur Straße und zu beiden Seiten
  c.fillStyle = "#efe3c8";
  c.beginPath();
  c.arc(0, -0.45, 0.74, 0, 2 * Math.PI);
  c.fill();
  c.fillRect(-0.26, -0.1, 0.52, 0.76);
  c.fillRect(-2.08, -0.56, 4.16, 0.2);
  c.strokeStyle = "#d8c9a6";
  c.lineWidth = 0.03;
  c.beginPath();
  c.arc(0, -0.45, 0.62, 0, 2 * Math.PI);
  c.stroke();
  // Blumenbeete
  const petals = ["#ff7f9a", "#ffd45c", "#ffffff", "#c58bf0"];
  for (const [bx, bz] of [[-0.95, 0.3], [0.95, 0.3], [-1.55, -0.05], [1.55, -0.05]]) {
    c.fillStyle = "#3f8a48";
    c.beginPath();
    c.ellipse(bx, bz, 0.3, 0.15, 0, 0, 2 * Math.PI);
    c.fill();
    for (let i = 0; i < 16; i++) {
      const [a, r] = [i * 2.4, Math.sqrt(i / 16)];
      c.fillStyle = petals[i % petals.length];
      c.beginPath();
      c.arc(bx + 0.26 * r * Math.cos(a), bz + 0.12 * r * Math.sin(a), 0.024, 0, 2 * Math.PI);
      c.fill();
    }
  }

  const { dice } = keepOut;
  for (const [r, color] of [
    [dice.r, palette.accent],
    [dice.r - 0.07, "#fff3d6"],
    [dice.r - 0.16, "#2f7a5b"],
  ] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(dice.x, dice.z, r, 0, 2 * Math.PI);
    c.fill();
  }
  c.fillStyle = "#00000014";
  for (const { x, z, w, d } of [keepOut.chance, keepOut.chest]) {
    c.beginPath();
    c.roundRect(x - w / 2, z - d / 2, w, d, 0.3);
    c.fill();
  }

  // Lichtkreise unter den Laternen, gemalt statt mit echten Lichtquellen
  if (!glow) return;
  c.globalCompositeOperation = "screen";
  for (const [x, z] of lampSpots) {
    const pool = c.createRadialGradient(x, z, 0, x, z, 0.75);
    pool.addColorStop(0, `rgba(255, 205, 120, ${0.75 * glow})`);
    pool.addColorStop(1, "rgba(255, 205, 120, 0)");
    c.fillStyle = pool;
    c.fillRect(x - 0.75, z - 0.75, 1.5, 1.5);
  }
  c.globalCompositeOperation = "source-over";
}
