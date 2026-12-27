// Ebbe & Flut: Bauten des Vulkan-Gipfels – Hängebrücken, Gipfel-Tempel, Start-Camp, Warnschilder, Trittstufen und der
// Schirm für den Rückflug.
import * as T from "three";
import { fade, hash, wood, type Builder, type P3 } from "../craft.ts";
import type { Floor, Mark } from "../fields.ts";
import { rock } from "../nature.ts";
import { crate } from "../stalls.ts";
import { deckY, lanes, nearTemple, spanAt, spans, temple, type Span } from "./layout.ts";
import { basalt, ledge } from "./rock.ts";
import { heightAt, survey } from "./terrain.ts";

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

/* Trittstufen und Wegkanten */

// Die Stufen des Tempels von unten nach oben. Vorn sind sie tief genug zum Hinaufhüpfen, an den Seiten nur schmale Absätze.
const { top } = temple;
const tiers = [
  { out: 0.36, front: temple.front + 0.78, back: temple.back - 0.12, y: top - 0.395, tone: "#463b41" },
  { out: 0.18, front: temple.front + 0.4, back: temple.back - 0.06, y: top - 0.195, tone: "#51454a" },
  { out: 0, front: temple.front, back: temple.back, y: top, tone: "#5f5154" },
] as const;
const onStairs = (z: number) => [...tiers].reverse().find((s) => z < s.front)?.y ?? tiers[0].y;

// Worauf ein Pfeil liegt: Planken, Tempelstufen oder ein Tritt auf dem Weg
export function floor({ a, b, s, x, z, dx, dz }: Mark): Floor {
  const risk = a.zone === "risk" || b.zone === "risk";
  const bridge = spanAt(x, z);
  if (bridge) {
    const { span } = bridge;
    const on = ((x - span.x) * span.ux + (z - span.z) * span.uz) / span.half;
    const rise = deckY(span, on + 0.05) - deckY(span, on - 0.05);
    return { y: deckY(span, on), tilt: Math.atan2(rise, 0.1 * span.half), tone: "#fff0cf" };
  }
  if (b.kind === "summit") return { y: onStairs(z), tilt: 0, tone: "#ffcf5c" };
  const long = (b.x - a.x) * dx + (b.z - a.z) * dz;
  return { y: a.y + ((b.y - a.y) * s) / long - 0.035, tilt: 0, tone: risk ? "#ff8a3c" : "#ffe9c0" };
}

// Unter jedem Pfeil auf festem Grund liegt ein dunkler, verwitterter Tritt auf einem breiteren Absatz. So wird aus dem Weg
// eine Treppe, und die hellen Pfeile stehen klar davor.
export function buildSteps(b: Builder, stone: Builder, marks: readonly Mark[]) {
  marks.forEach((mark, i) => {
    if (spanAt(mark.x, mark.z) || mark.b.kind === "summit") return;
    const risk = mark.a.zone === "risk" || mark.b.zone === "risk";
    const tones = risk ? ["#5e3429", "#552e25"] : ["#6a5a50", "#5f5149"];
    const turn = Math.atan2(mark.dx, mark.dz),
      y = floor(mark).y;
    b.box(tones[i % 2], [1.2 + 0.2 * hash(i), 0.24, 0.48], { at: [mark.x, y - 0.12, mark.z], turn: [0, turn + 0.1 * (hash(i + 3) - 0.5), 0] });
    // Zwei Bruchstücke schauen seitlich darunter hervor.
    for (const side of [-1, 1]) {
      const off = 0.62 + 0.14 * hash(i + side * 5);
      ledge(stone, mark.x + mark.dz * side * off, y - 0.15, mark.z - mark.dx * side * off, 0.3 + 0.08 * hash(i + side), 0.13, 0.24, turn, i * 3 + side + 40);
    }
  });
}

// Wegkanten: lose, unregelmäßige Absätze aus dunklem Basalt mit Lücken, darunter stellenweise eine zweite, tiefere Stufe
export function buildLedges(stone: Builder) {
  lanes.forEach((l, n) => {
    const long = Math.hypot(l.bx - l.ax, l.bz - l.az),
      ux = (l.bx - l.ax) / long,
      uz = (l.bz - l.az) / long,
      turn = Math.atan2(ux, uz);
    for (const side of [-1, 1])
      for (let s = 0.1, i = 0; s < long; i++) {
        const seed = n * 53 + i * 2 + (side + 1) / 2;
        const size = 0.2 + 0.24 * hash(seed + 0.3);
        s += size;
        const place = (off: number, drop: number, wide: number, part: number) => {
          const x = l.ax + ux * s - uz * side * off,
            z = l.az + uz * s + ux * side * off;
          const { near, lava, bed } = survey(x, z);
          if (near < off - 0.05 || lava.d < 0.24 || spanAt(x, z, 0.25) || nearTemple(x, z, 0.1)) return;
          ledge(stone, x, bed - drop, z, size, 0.1 + 0.09 * hash(seed + part), wide, turn, seed + part * 7);
        };
        // Am flachen Strand nur vereinzelt und nah am Pflaster, sonst liegen sie wie verstreut im Sand.
        const beach = l.ay + ((l.by - l.ay) * s) / long < 0.75;
        if (hash(seed + 0.6) > (beach ? 0.45 : 0.24)) place((beach ? 0.98 : 1.06) + 0.1 * hash(seed + 0.9), beach ? 0.05 : 0.02, 0.13 + 0.07 * hash(seed + 0.1), 1);
        if (!beach && hash(seed + 0.8) > 0.55) place(1.3 + 0.12 * hash(seed + 0.5), 0.05, 0.17, 2);
        s += size + 0.05 + 0.22 * hash(seed + 0.4);
      }
  });
}

/* Gipfel-Tempel */

const gold = "#ffc443";
// Dunkler Stufentempel mit Goldkanten. Vorn das Gipfel-Feld, dahinter in der Mitte der Altar mit dem Feuerkristall.
export function buildTemple(b: Builder, shiny: Builder, stone: Builder) {
  const { x, half, front, back, altar } = temple;
  for (const { out, front: near, back: far, y, tone } of tiers) {
    const w = 2 * (half + out),
      d = near - far,
      z = (near + far) / 2;
    b.box(tone, [w, 0.3, d], { at: [x, y - 0.15, z] });
    b.box("#382f34", [w - 0.08, 1.5, d - 0.08], { at: [x, y - 0.93, z] }); // Sockel bis in den Hang
    // Goldband knapp unter jeder Kante, vorn breiter
    shiny.box(gold, [w + 0.02, 0.05, 0.05], { at: [x, y - 0.09, near] });
    for (const side of [-1, 1]) shiny.box(gold, [0.045, 0.035, d], { at: [x + (side * w) / 2, y - 0.09, z] });
  }
  // Goldadern auf der obersten Stufe, sie laufen auf den Altar zu
  for (const side of [-1, 1]) {
    shiny.box(gold, [0.05, 0.03, 2.5], { at: [x + side * 1.18, top - 0.004, (front + back) / 2 - 0.12] });
    shiny.box(gold, [0.46, 0.03, 0.05], { at: [x + side * 0.95, top - 0.004, altar.z] });
  }
  // Achteckiger Altar in zwei Stufen mit Goldring
  const rise = altar.y - top;
  b.tube("#463b41", 0.79, 0.76, rise * 0.55, { at: [x, top + rise * 0.275, altar.z], turn: [0, Math.PI / 8, 0], facet: true }, 8);
  b.tube("#5f5154", 0.74, 0.71, rise * 0.5, { at: [x, top + rise * 0.75, altar.z], turn: [0, Math.PI / 8, 0], facet: true }, 8);
  shiny.tube(gold, 0.765, 0.765, 0.045, { at: [x, top + rise * 0.57, altar.z], turn: [0, Math.PI / 8, 0], facet: true }, 8);
  // Zwei Säulen mit Feuerschalen neben dem Altar, vorn niedrige Poller: Sie sollen keine Figur verdecken.
  for (const side of [-1, 1]) {
    const px = x + side * (half - 0.22),
      pz = -1.72;
    b.box("#463b41", [0.4, 0.14, 0.4], { at: [px, top + 0.07, pz] });
    b.tube(fade("#4b4045", "#6a5a5c", -0.4, 0.4), 0.15, 0.115, 0.74, { at: [px, top + 0.48, pz], facet: true }, 8);
    for (const h of [0.18, 0.82]) shiny.tube(gold, 0.155, 0.155, 0.05, { at: [px, top + h, pz] }, 16);
    shiny.tube(gold, 0.1, 0.22, 0.14, { at: [px, top + 0.93, pz] }, 16);
    for (const [dx, h, r] of [[0, 0.3, 0.12], [-0.07, 0.2, 0.07], [0.08, 0.22, 0.07]] as const)
      b.tube(fade("#ff5a1e", "#ffe27a", -h / 2, h / 2), r, 0.004, h, { at: [px + dx, top + 0.98 + h / 2, pz] }, 8);
    const bx = x + side * (half + 0.12);
    b.box("#51454a", [0.26, 0.3, 0.26], { at: [bx, tiers[0].y + 0.13, front + 0.6] });
    shiny.ball(gold, 0.105, { at: [bx, tiers[0].y + 0.36, front + 0.6] });
  }
  // Gesprungene Blöcke und Brocken am Sockel
  for (const [dx, dz, s, seed] of [[-2.15, 1.2, 0.2, 3], [2.25, 1.3, 0.24, 5], [2.3, -0.5, 0.3, 8], [2.2, -1.5, 0.24, 14], [-2.2, 1.75, 0.15, 11]] as const)
    rock(stone, x + dx, heightAt(x + dx, temple.z + dz) + s * 0.2, temple.z + dz, s, seed, 0.9, basalt);
}

/* Start-Camp */

export function buildCamp(b: Builder, stone: Builder, x: number, z: number) {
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
  for (let i = 0; i < 8; i++) rock(stone, fx + 0.27 * Math.sin(i * 0.785), fy + 0.03, fz + 0.27 * Math.cos(i * 0.785), 0.08, i + 2, 0.8, basalt);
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
