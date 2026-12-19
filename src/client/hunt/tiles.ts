// Lampionjagd, Meilenstein 3: Kachelwirkungen der Arenen (Spec 1.4) als Bodenbelag – Schlamm bzw. Wasser, Turbo-Streifen
// und Rutschen – sowie der Bodennebel des Moors. Alles liegt knapp über dem Boden und trägt `toneMapped: false`, damit die
// gemalten Farben auf dem Schirm ankommen. Die Wirkung selbst entscheidet allein der Server (shared/hunt.ts: paceAt).
import * as T from "three";
import { arrows, depth, tile, width, type HuntGrid } from "../../shared/hunt.ts";
import type { Tall } from "./cameras.ts";
import { surface, type V3 } from "./geometry.ts";
import type { Look } from "./looks.ts";
import { noise } from "./textures.ts";
import { texture, type Kit } from "./models.ts";
import { proud } from "./Walls.ts";

const S = 256;
const lift = 0.004; // über dem Boden, unter den gebackenen Schatten (0,008)

// Zeichnet `draw` neunmal versetzt, damit Kreise über den Rand hinaus nahtlos auf der Nachbarkachel weitergehen.
function wrapped(c: CanvasRenderingContext2D, draw: (dx: number, dy: number) => void) {
  for (const dy of [-S, 0, S]) for (const dx of [-S, 0, S]) draw(dx, dy);
}

export function waterTexture(look: Look) {
  const { body, deep, foam } = look.water;
  return texture(S, (c) => {
    const random = noise(5);
    c.fillStyle = body;
    c.fillRect(0, 0, S, S);
    // Tiefere Flecken und helle Schlieren.
    for (let i = 0; i < 14; i++) {
      const x = random() * S,
        y = random() * S,
        r = 30 + random() * 40;
      wrapped(c, (dx, dy) => {
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, deep + "aa");
        g.addColorStop(1, deep + "00");
        c.fillStyle = g;
        c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      });
    }
    // Wellenringe.
    c.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      const x = random() * S,
        y = random() * S,
        r = 14 + random() * 26;
      wrapped(c, (dx, dy) => {
        for (const k of [1, 0.62]) {
          c.strokeStyle = foam + (k === 1 ? "bb" : "66");
          c.lineWidth = k === 1 ? 4 : 3;
          c.beginPath();
          c.ellipse(x + dx, y + dy, r * k, r * k * 0.55, 0, 0.2, Math.PI * 1.7);
          c.stroke();
        }
      });
    }
  });
}

// Turbo: dunkelblaue Platte mit leuchtenden Querstreifen („=“), die zu den Läufern hin kippen.
export function turboTexture(look: Look) {
  const { base, chevron } = look.turbo;
  return texture(S, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, S, S);
    const g = c.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, "#ffffff22");
    g.addColorStop(0.5, "#ffffff00");
    g.addColorStop(1, "#00000044");
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    for (const y of [S * 0.3, S * 0.7]) {
      c.fillStyle = chevron + "55";
      c.fillRect(0, y - 20, S, 40);
      c.fillStyle = chevron;
      c.fillRect(0, y - 10, S, 20);
      c.fillStyle = "#ffffff";
      c.fillRect(0, y - 3, S, 6);
    }
    c.strokeStyle = "#0b1d38";
    c.lineWidth = 8;
    c.strokeRect(0, 0, S, S);
  });
}

// Rutsche: Bretter längs der Fahrtrichtung (u) mit einem Pfeil je Kachel und dunklen Randleisten.
export function slideTexture(look: Look) {
  const { plank, trim, chevron } = look.slide;
  return texture(S, (c) => {
    c.fillStyle = plank;
    c.fillRect(0, 0, S, S);
    for (let i = 0; i < 4; i++) {
      c.fillStyle = i % 2 ? "#ffffff22" : "#00000014";
      c.fillRect(0, (i * S) / 4, S, S / 4);
    }
    c.fillStyle = trim;
    for (const y of [0, S / 4, S / 2, (3 * S) / 4]) c.fillRect(0, y - 2, S, 4);
    // Zwei Pfeile in Fahrtrichtung.
    c.fillStyle = chevron;
    for (const x of [S * 0.32, S * 0.74]) {
      c.beginPath();
      c.moveTo(x - 34, S * 0.5 - 62);
      c.lineTo(x + 28, S * 0.5);
      c.lineTo(x - 34, S * 0.5 + 62);
      c.lineTo(x - 14, S * 0.5);
      c.closePath();
      c.fill();
    }
    c.fillStyle = trim;
    c.fillRect(0, 0, S, 14);
    c.fillRect(0, S - 14, S, 14);
  });
}

// Weiche Schwaden: ein Bild aus Rauschen, nahtlos kachelbar.
export function mistTexture(look: Look) {
  const mist = look.mist!;
  return texture(S, (c) => {
    const random = noise(31);
    c.clearRect(0, 0, S, S);
    for (let i = 0; i < 34; i++) {
      const x = random() * S,
        y = random() * S,
        r = 24 + random() * 46;
      wrapped(c, (dx, dy) => {
        const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
        g.addColorStop(0, mist.color + "88");
        g.addColorStop(1, mist.color + "00");
        c.fillStyle = g;
        c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
      });
    }
  });
}

type Quad = [V3, V3, V3, V3];
const quad = (col: number, row: number): Quad => [
  [col, lift, row + 1],
  [col + 1, lift, row + 1],
  [col + 1, lift, row],
  [col, lift, row],
];
const white = new T.Color("#ffffff");

// Alles, was nach Wirkung aussieht: Wasser, Turbo, Rutschen. Ohne solche Kacheln bleibt die Gruppe leer.
export function buildGround(g: HuntGrid, look: Look) {
  const root = new T.Group();
  const water = surface(),
    turbo = surface(),
    slides = surface();
  let any = 0;
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      const t = tile(g, col, row);
      if (t === "w") {
        water.add(quad(col, row), [0, 1, 0], white, [[0, 1], [1, 1], [1, 0], [0, 0]]);
        any++;
      } else if (t === "=") {
        turbo.add(quad(col, row), [0, 1, 0], white, [[0, 1], [1, 1], [1, 0], [0, 0]]);
        any++;
      } else if (arrows[t]) {
        // u läuft in Fahrtrichtung: Das Bild wird je Pfeil gedreht.
        const [dc, dr] = arrows[t];
        const uv = (x: number, z: number): [number, number] => [
          dc * (x - col - 0.5) + dr * (z - row - 0.5) + 0.5,
          dr * (x - col - 0.5) * -1 + dc * (z - row - 0.5) + 0.5,
        ];
        const q = quad(col, row);
        slides.add(q, [0, 1, 0], white, q.map((p) => uv(p[0], p[2])));
        any++;
      }
    }
  const flat = (map: T.Texture, options: T.MeshBasicMaterialParameters = {}) =>
    new T.MeshBasicMaterial({ map, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, ...options });
  if (g.tiles.includes("w")) root.add(water.build(flat(waterTexture(look))));
  if (g.tiles.includes("=")) root.add(turbo.build(flat(turboTexture(look))));
  if (g.slides.length) root.add(slides.build(flat(slideTexture(look))));
  void any;

  // Bodennebel bis 0,3 m: eine einzige durchscheinende Fläche über der ganzen Arena.
  if (look.mist) {
    const map = mistTexture(look);
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(width / 7, depth / 7);
    const fog = new T.Mesh(
      new T.PlaneGeometry(width, depth),
      new T.MeshBasicMaterial({ map, transparent: true, opacity: look.mist.alpha, depthWrite: false, toneMapped: false, fog: false }),
    );
    fog.rotation.x = -Math.PI / 2;
    fog.position.set(width / 2, 0.22, depth / 2);
    fog.renderOrder = 1;
    root.add(fog);
  }
  return root;
}

// Torbogen über dem Anfang jeder Rutsche: Die Pfosten stecken in den Seitenwänden (höchstens `proud` im Weg), der Riegel
// liegt über 3 m, und ein leuchtender Pfeil auf dem Riegel zeigt die Fahrtrichtung. Zur Fang-Zeitlupe kommt `tall` zurück.
export function buildSlideArches(k: Kit, g: HuntGrid, look: Look) {
  const lit = new T.Group(),
    glow = new T.Group();
  const tall: Tall[] = [];
  const { mid, dark } = look.wood;
  const post = 0.24,
    out = 0.5 + post / 2 - proud;
  for (const s of g.slides) {
    const { col, row } = s.cells[0];
    const x = col + 0.5,
      z = row + 0.5;
    // Quer zur Fahrtrichtung.
    const nx = Math.abs(s.dr),
      nz = Math.abs(s.dc);
    for (const side of [-1, 1]) {
      const px = x + nx * side * out,
        pz = z + nz * side * out;
      k.box(lit, mid, px, 1.65, pz, post, 3.3, post, true);
      k.box(lit, dark, px, 3.3, pz, post + 0.06, 0.1, post + 0.06);
      tall.push({ x: px, z: pz, r: post / 2, from: 0, to: 3.4 });
    }
    k.box(lit, dark, x, 3.24, z, nx ? 1.5 : 0.22, 0.2, nz ? 1.5 : 0.22, true);
    for (let i = -3; i <= 3; i++) tall.push({ x: x + nx * i * 0.22, z: z + nz * i * 0.22, r: 0.2, from: 3.1, to: 3.45 });
    // Pfeil aus zwei leuchtenden Schenkeln, die in Fahrtrichtung zusammenlaufen.
    const yaw = Math.atan2(s.dc, s.dr);
    for (const side of [-1, 1]) {
      const arm = k.box(glow, look.slide.chevron, x - s.dc * 0.1 + nx * side * 0.17, 3.48, z - s.dr * 0.1 + nz * side * 0.17, 0.09, 0.07, 0.42);
      arm.rotation.y = yaw + side * 0.8;
    }
    for (const side of [-1, 1]) k.ball(glow, "#fff2d6", x + nx * side * 0.62, 3.0, z + nz * side * 0.62, 0.1, 0.14, 0.1);
  }
  return { lit, glow, tall };
}
