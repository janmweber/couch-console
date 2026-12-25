// Ebbe & Flut: Bauten des Vulkan-Gipfels – Hängebrücken, Gipfel-Tempel, Start-Camp, Warnschilder, Trittstufen und der
// Schirm für den Rückflug.
import * as T from "three";
import { fade, hash, wood, type Builder, type P3 } from "../craft.ts";
import type { Floor, Mark } from "../fields.ts";
import { rock, basalt } from "../nature.ts";
import { crate } from "../stalls.ts";
import { deckY, spanAt, spans, temple, type Span } from "./layout.ts";
import { heightAt } from "./terrain.ts";

/* Hängebrücken */

const railAt = 0.98; // Abstand der Halteseile von der Mitte
export function buildBridges(b: Builder) {
  for (const span of spans) buildBridge(b, span);
}
function buildBridge(b: Builder, span: Span) {
  const { x, z, ux, uz, half } = span;
  // In der Gruppe zeigt +z in Laufrichtung.
  b.group([x, 0, z], Math.atan2(ux, uz), 1, () => {
    const planks = Math.round((2 * half) / 0.27),
      step = (2 * half) / planks;
    const slope = (s: number) => -Math.atan((deckY(span, s + 0.02) - deckY(span, s - 0.02)) / (0.04 * half));
    for (let i = 0; i < planks; i++) {
      const s = -1 + (2 * (i + 0.5)) / planks;
      const tone = [wood.light, wood.mid, "#cb8f50", "#b67a3e", "#a86f38"][Math.floor(hash(i + x) * 5)];
      b.box(tone, [1.9 + 0.12 * hash(i + 4), 0.075, step - 0.035], {
        at: [0.03 * (hash(i + 8) - 0.5), deckY(span, s) - 0.0375, s * half],
        turn: [slope(s), 0.05 * (hash(i + 2) - 0.5), 0.02 * (hash(i + 6) - 0.5)],
      });
    }
    const curve = (px: number, lift: number, dip: number): P3[] =>
      [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((s): P3 => [px, deckY(span, s) + lift - dip * (1 - s * s), s * half]);
    for (const side of [-1, 1]) {
      b.rope("#8a6238", curve(side * 0.72, -0.1, 0), 0.04, 24); // Tragseile unter den Planken
      b.rope("#e8cf9c", curve(side * railAt, 0.62, 0.16), 0.03, 24);
      b.rope("#e8cf9c", curve(side * railAt, 0.3, 0.06), 0.02, 24);
      // Hänger zwischen Halteseil und Planken
      for (const s of [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78]) {
        const low = deckY(span, s) - 0.06,
          high = deckY(span, s) + 0.62 - 0.16 * (1 - s * s);
        b.tube("#d9bd86", 0.013, 0.013, high - low, { at: [side * railAt, (low + high) / 2, s * half] }, 5);
      }
      // Pfosten an den Enden, rot umwickelt: hier beginnt der Risiko-Pfad
      for (const end of [-1, 1]) {
        const y = deckY(span, end);
        b.tube(fade(wood.deep, wood.mid, -0.7, 0.6), 0.095, 0.08, 1.5, { at: [side * railAt, y + 0.02, end * (half + 0.02)], turn: [end * 0.08, 0, -side * 0.04] }, 10);
        b.tube("#e0463a", 0.1, 0.1, 0.13, { at: [side * railAt, y + 0.6, end * (half + 0.06)], turn: [end * 0.08, 0, -side * 0.04] }, 10);
        b.ball("#fff0d2", 0.095, { at: [side * railAt, y + 0.78, end * (half + 0.08)], scale: [1, 0.7, 1] });
      }
    }
  });
}

/* Trittstufen zwischen den Platten */

// Oberkanten der Treppe vor dem Tempel, von unten nach oben
const stairs = [
  { z: 1.13, y: 4.22, d: 0.36 },
  { z: 0.86, y: 4.4, d: 0.36 },
  { z: 0.6, y: 4.585, d: 0.36 },
] as const;
const onStairs = (z: number) => stairs.find((s) => z > s.z - s.d / 2 + 0.06)?.y ?? temple.top;

// Worauf ein Pfeil liegt: Planken, Tempeltreppe oder eine flache Stufe auf dem Weg
export function floor({ a, b, s, x, z, dx, dz }: Mark): Floor {
  const risk = a.zone === "risk" || b.zone === "risk";
  const bridge = spanAt(x, z);
  if (bridge) {
    const { span } = bridge;
    const on = ((x - span.x) * span.ux + (z - span.z) * span.uz) / span.half;
    const rise = deckY(span, on + 0.05) - deckY(span, on - 0.05);
    return { y: deckY(span, on), tilt: Math.atan2(rise, 0.1 * span.half), tone: "#fff0cf" };
  }
  if (b.kind === "summit") return { y: onStairs(z), tilt: 0, tone: "#b8651f" };
  const long = (b.x - a.x) * dx + (b.z - a.z) * dz;
  return { y: a.y + ((b.y - a.y) * s) / long - 0.035, tilt: 0, tone: risk ? "#d62c1a" : "#a8542a" };
}

// Unter jedem Pfeil auf festem Grund liegt eine Steinplatte, so wird aus dem Weg eine Treppe.
export function buildSteps(b: Builder, marks: readonly Mark[]) {
  marks.forEach((mark, i) => {
    if (spanAt(mark.x, mark.z) || mark.b.kind === "summit") return;
    const risk = mark.a.zone === "risk" || mark.b.zone === "risk";
    const tones = risk ? ["#dd9468", "#cf8258"] : ["#f3d8a8", "#e6c794"];
    b.box(tones[i % 2], [1.34 + 0.14 * hash(i), 0.24, 0.5], {
      at: [mark.x, floor(mark).y - 0.12, mark.z],
      turn: [0, Math.atan2(mark.dx, mark.dz) + 0.08 * (hash(i + 3) - 0.5), 0],
    });
  });
}

/* Gipfel-Tempel */

const sand = "#f4dcae",
  shadeSand = "#e3c48f",
  gold = "#ffc443";
export function buildTemple(b: Builder, shiny: Builder) {
  const { x, z, top } = temple;
  // Drei Stufen, jede mit goldener Kante
  const tiers = [
    { w: 4.55, d: 3.3, y: top - 0.37, tone: "#d6b480" },
    { w: 4.1, d: 2.85, y: top - 0.185, tone: shadeSand },
    { w: 3.65, d: 2.45, y: top, tone: sand },
  ];
  tiers.forEach(({ w, d, y, tone }, i) => {
    const tall = i ? 0.3 : 0.7;
    b.box(tone, [w, tall, d], { at: [x, y - tall / 2, z] });
    for (const side of [-1, 1]) {
      shiny.box(gold, [w + 0.03, 0.035, 0.05], { at: [x, y - 0.075, z + (side * d) / 2] });
      shiny.box(gold, [0.05, 0.035, d + 0.03], { at: [x + (side * w) / 2, y - 0.075, z] });
    }
  });
  // Fugen auf der obersten Stufe
  for (const dx of [-1.2, 0, 1.2]) b.box("#dcbf8c", [0.03, 0.02, 2.3], { at: [x + dx, top - 0.006, z] });
  // Treppe zur Kamera, mit niedrigen Wangen
  for (const { z: sz, y, d } of stairs) b.box(sand, [1.5, 0.4, d], { at: [x + 0.05, y - 0.2, sz] });
  for (const side of [-1, 1]) {
    b.box(shadeSand, [0.2, 0.5, 0.95], { at: [x + 0.05 + side * 0.86, 4.32, 0.82], turn: [0.3, 0, 0] });
    shiny.ball(gold, 0.13, { at: [x + 0.05 + side * 0.86, 4.42, 1.24] });
  }
  // Hinten zwei Säulen mit Balken als Tor, vorn nur niedrige Poller: Sie sollen keine Figur verdecken.
  for (const side of [-1, 1]) {
    const px = x + side * 1.58,
      back = z - 0.98;
    b.box(shadeSand, [0.42, 0.14, 0.42], { at: [px, top + 0.07, back] });
    b.tube(sand, 0.15, 0.125, 1.0, { at: [px, top + 0.62, back] }, 18);
    for (const h of [0.2, 1.08]) shiny.tube(gold, 0.17, 0.17, 0.06, { at: [px, top + h, back] }, 18);
    b.box(shadeSand, [0.4, 0.12, 0.4], { at: [px, top + 1.17, back] });
    shiny.ball(gold, 0.14, { at: [px, top + 1.34, back] });
    b.box(shadeSand, [0.28, 0.3, 0.28], { at: [px, top + 0.14, z + 0.98] });
    shiny.ball(gold, 0.11, { at: [px, top + 0.36, z + 0.98] });
  }
  // Gesprungene Blöcke und Brocken am Sockel
  for (const [dx, dz, s, seed] of [[-2.35, 1.35, 0.2, 3], [2.4, 1.2, 0.24, 5], [2.55, -0.6, 0.26, 8], [-0.75, 1.75, 0.14, 11]] as const)
    rock(b, x + dx, heightAt(x + dx, z + dz) + s * 0.2, z + dz, s, seed, 0.8, basalt);
}

/* Start-Camp */

export function buildCamp(b: Builder, x: number, z: number) {
  const y = b.ground(x, z);
  // Stoffzelt: zwei gestreifte Bahnen über einer Firststange, eine Öffnung zeigt zur Kamera
  b.group([x - 0.25, y, z - 0.35], -0.95, 1, () => {
    const pitch = 0.9;
    for (const side of [-1, 1])
      for (let i = 0; i < 6; i++)
        b.box(i % 2 ? "#fff3da" : "#ee7a4c", [0.262, 0.045, 1.2], { at: [-0.65 + i * 0.26, 0.46, side * 0.37], turn: [side * pitch, 0, 0] });
    b.tube(wood.dark, 0.035, 0.035, 1.85, { at: [0, 0.94, 0], turn: [0, 0, Math.PI / 2] }, 8);
    for (const end of [-0.86, 0.86]) b.tube(wood.dark, 0.035, 0.03, 1.02, { at: [end, 0.5, 0] }, 8);
    const gable = new T.Shape([[-0.68, 0.02], [0.68, 0.02], [0, 0.86]].map(([gx, gy]) => new T.Vector2(gx, gy)));
    const dark = new T.ExtrudeGeometry(gable, { depth: 0.03, bevelEnabled: false });
    for (const end of [-0.6, 0.57]) b.add(dark, "#6a4030", { at: [end, 0, 0], turn: [0, Math.PI / 2, 0] });
    b.box("#e8c79a", [0.9, 0.05, 0.6], { at: [1.05, 0.03, 0] }); // Matte vor dem Eingang
  });
  crate(b, x + 0.95, y, z + 0.75, 1.05, 0.35);
  crate(b, x + 0.98, y + 0.29, z + 0.73, 0.8, -0.2, "#ffd23f");
  crate(b, x + 0.5, y, z + 1.15, 0.85, -0.4, "#ff8a2b");
  b.tube(fade(wood.dark, wood.light, -0.2, 0.2), 0.16, 0.16, 0.38, { at: [x + 1.35, y + 0.19, z + 0.35] }, 14);
  for (const h of [0.08, 0.3]) b.tube("#c9973a", 0.172, 0.172, 0.035, { at: [x + 1.35, y + h, z + 0.35] }, 14);
  // Feuerstelle
  const fx = x - 0.55,
    fz = z + 1.15,
    fy = b.ground(fx, fz);
  for (let i = 0; i < 8; i++) rock(b, fx + 0.27 * Math.sin(i * 0.785), fy + 0.03, fz + 0.27 * Math.cos(i * 0.785), 0.08, i + 2, 0.8, basalt);
  for (let i = 0; i < 3; i++) b.tube(wood.deep, 0.035, 0.035, 0.42, { at: [fx, fy + 0.07, fz], turn: [Math.PI / 2 - 0.25, i * 1.05, 0] }, 7);
  for (const [dx, h, r] of [[0, 0.36, 0.1], [-0.07, 0.24, 0.07], [0.08, 0.27, 0.07]] as const) b.tube(fade("#ff5a1e", "#ffe27a", -h / 2, h / 2), r, 0.004, h, { at: [fx + dx, fy + 0.08 + h / 2, fz] }, 8);
}

// Wimpel an einer Stange. Grün steht für die Sammelpunkte, an denen man nach dem Grollen landet.
export function buildFlag(b: Builder, x: number, z: number, tone: string, tall = 1.05) {
  const y = b.ground(x, z);
  b.tube("#fff3da", 0.032, 0.026, tall, { at: [x, y + tall / 2, z] }, 8);
  b.ball("#ffc443", 0.055, { at: [x, y + tall + 0.02, z] });
  const cloth = new T.Shape([[0, 0], [0.5, -0.17], [0, -0.34]].map(([px, py]) => new T.Vector2(px, py)));
  b.add(new T.ExtrudeGeometry(cloth, { depth: 0.02, bevelEnabled: false }), tone, { at: [x + 0.02, y + tall - 0.03, z], turn: [-0.25, 0, 0] });
}

// Dreieckiges Warnschild mit Ausrufezeichen, leicht zur Kamera geneigt
export function buildWarning(b: Builder, x: number, z: number, turn: number) {
  b.group([x, b.ground(x, z), z], turn, 1, () => {
    b.tube(fade(wood.deep, wood.mid, -0.4, 0.4), 0.05, 0.042, 0.85, { at: [0, 0.4, 0] }, 8);
    const tip = 0.3;
    const plate = (tone: string, r: number, out: number) =>
      b.tube(tone, r, r, 0.05, { at: [0, 0.92 + out * Math.sin(tip), out * Math.cos(tip)], turn: [-Math.PI / 2 - tip, 0, 0], facet: true }, 3);
    plate("#d62c1a", 0.44, 0.03);
    plate("#ffd23f", 0.31, 0.05);
    const mark = (up: number): P3 => [0, 0.92 + 0.085 * Math.sin(tip) + up * Math.cos(tip), 0.085 * Math.cos(tip) - up * Math.sin(tip)];
    b.box("#3a1a10", [0.06, 0.19, 0.03], { at: mark(0.05), turn: [-tip, 0, 0] });
    b.box("#3a1a10", [0.06, 0.055, 0.03], { at: mark(-0.1), turn: [-tip, 0, 0] });
  });
}

/* Rückflug */

// Gestreifter Schirm mit Seilen, die über der Figur zusammenlaufen
export function buildGlider(b: Builder) {
  const parts = 10;
  for (let i = 0; i < parts; i++) {
    const wedge = new T.SphereGeometry(0.95, 5, 8, (i / parts) * 2 * Math.PI, (2 * Math.PI) / parts, 0, Math.PI * 0.42);
    b.add(wedge, i % 2 ? "#fff6e4" : "#ff6a3c", { scale: [1, 0.72, 1] });
    const a = (i / parts) * 2 * Math.PI,
      r = 0.95 * Math.sin(Math.PI * 0.42),
      y = 0.95 * 0.72 * Math.cos(Math.PI * 0.42);
    if (i % 2) b.rope("#f0d9a8", [[Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a) * 0.5, y - 0.42, Math.sin(a) * 0.5], [Math.cos(a) * 0.1, y - 0.86, Math.sin(a) * 0.1]], 0.012, 6);
  }
  b.ball("#ffc443", 0.08, { at: [0, 0.69, 0] });
}
