// Ebbe & Flut: Gelände des Vulkan-Gipfels als Höhenfeld (Spec 4.1). Jeder Weg ist ein flacher Absatz auf der Höhe seiner
// Platten, dazwischen steigt der Fels von Weg zu Weg. Unten läuft er in einen schmalen Strand aus, Lava und Krater sind
// eingegraben. `heightAt` ist die einzige Stelle, die sagt, wie hoch der Boden liegt.
import { clamp, smooth } from "../../motion.ts";
import { hash, mix, noise, profile } from "../craft.ts";
import { createRelief, type Patch } from "../relief.ts";
import { crater, fallAt, fields, lanes, lavaAt, nearTemple, pads, plateau, plateDrop, pools, runs, spanAt, spans } from "./layout.ts";
import { nearness, rockGlsl, type Column, type Glow } from "./rock.ts";

const shore = [[0.9, 0.07], [0.3, -0.02], [-0.1, -0.2], [-0.7, -0.62], [-1.8, -1.25], [-4.5, -3.1]] as const;
const rests = Object.values(pads);

const bump = (a: number, at: number, width: number) => Math.exp(-((Math.atan2(Math.sin(a - at), Math.cos(a - at)) / width) ** 2));

// Meter bis zur Uferlinie, innen positiv: ein breites, welliges Oval mit einer Landzunge für das Start-Camp
export function shoreEdge(x: number, z: number) {
  const dx = x / 13.4,
    dz = (z + 0.45) / 7.95;
  const a = Math.atan2(dz, dx);
  const r = (Math.abs(dx) ** 2.4 + Math.abs(dz) ** 2.4) ** (1 / 2.4);
  const wave = 0.012 * Math.sin(3 * a + 0.8) + 0.011 * Math.sin(5 * a + 2) + 0.008 * Math.sin(9 * a);
  const reach = 1 + wave + 0.045 * bump(a, 2.75, 0.34) - 0.03 * bump(a, -2.2, 0.3);
  const d = Math.hypot(x, z + 0.45);
  const edge = d < 0.01 ? 7.9 : (reach - r) * (d / r);
  return edge > 1 ? edge : edge + 0.4 * (noise(x * 0.8 + 5, z * 0.8) - 0.5) * smooth((1 - edge) / 0.6);
}

// Zieht die Höhe umso stärker zu sich, je näher ein Weg liegt. Innerhalb von `flat` Metern gilt sie praktisch allein.
const pull = (d: number, flat: number) => 1 / (Math.max(0, d - flat) + 0.06) ** 3;

export function survey(x: number, z: number) {
  const edge = shoreEdge(x, z);
  let sum = 0,
    all = 0,
    top = 0,
    tops = 0,
    near = 99,
    risk = false;
  for (const l of lanes) {
    const ux = l.bx - l.ax,
      uz = l.bz - l.az;
    const k = clamp(((x - l.ax) * ux + (z - l.az) * uz) / (ux * ux + uz * uz));
    const d = Math.hypot(x - l.ax - ux * k, z - l.az - uz * k),
      y = mix(l.ay, l.by, k);
    const w = pull(d, 0.95);
    sum += w * y;
    all += w;
    const own = 1 / (d + 0.05) ** 6;
    top += own * y;
    tops += own;
    if (d < near) [near, risk] = [d, l.risk];
  }
  const add = (d: number, flat: number, y: number) => {
    const w = pull(d, flat);
    sum += w * y;
    all += w;
  };
  {
    const ux = plateau.bx - plateau.ax,
      uz = plateau.bz - plateau.az;
    const k = clamp(((x - plateau.ax) * ux + (z - plateau.az) * uz) / (ux * ux + uz * uz));
    add(Math.hypot(x - plateau.ax - ux * k, z - plateau.az - uz * k) + 0.5 * (noise(x * 1.1 + 3, z * 1.1) - 0.5), plateau.r, plateau.y);
  }
  for (const p of rests) add(Math.hypot(x - p.x, z - p.z), p.r, p.y);
  add(Math.max(0, edge), 0.9, 0.07);

  const rock = sum / all; // Fels ohne Wege, Krater und Lava
  let height = edge > 0.9 ? rock + (0.34 * (noise(x * 1.3, z * 1.3) - 0.5) - 0.08) * smooth((edge - 0.9) / 0.5) : profile(shore, edge);
  height = mix(height, top / tops - plateDrop, smooth((1.28 - near) / 0.33));
  for (const p of rests) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r + 0.25) height = mix(height, p.y, smooth((p.r + 0.25 - d) / 0.25));
  }
  // Jede Platte sitzt auf einer eigenen Stufe.
  for (const f of fields) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < 1.16 && f.kind !== "summit" && !spanAt(f.x, f.z)) height = mix(height, f.y - plateDrop - 0.02, smooth((1.16 - d) / 0.2));
  }
  const ring = Math.hypot(x - crater.x, z - crater.z) + 0.16 * (noise(x * 2.1, z * 2.1) - 0.5);
  if (ring < crater.foot) {
    // Der Rand steigt nach hinten an, vorn bleibt der Blick in den Krater frei. Wege rührt er nicht an.
    const back = clamp(0.5 - (0.5 * (z - crater.z)) / Math.max(0.2, ring));
    const lip = crater.high + 0.6 * back * back + 0.3 * (noise(x * 2.6 + 9, z * 2.6) - 0.5);
    const share = (1 - smooth((ring - crater.rim) / (crater.foot - crater.rim))) * smooth((near - 1) / 0.28);
    height = mix(height, lip, share);
  }

  const lava = lavaAt(x, z);
  const bed = lava.d < 0.22 ? mix(lava.y - 0.35, height, smooth(lava.d / 0.22)) : height;
  return { height, bed, rock, edge, near, risk, lava };
}
export const heightAt = (x: number, z: number) => survey(x, z).bed;

export const createTerrain = (shades: readonly Patch[], glow: Glow) =>
  createRelief({
    area: { x: -17, z: -11, w: 34, d: 21.4 },
    cells: { x: 340, z: 214 },
    // Zonen: Weg (Meter bis zur Kante, innen positiv), Nähe zur Lava 0..1, Sand (ebenso in Metern, −3: Risiko-Pfad)
    sample(x, z) {
      const { height, bed, edge, near, risk, lava } = survey(x, z);
      const camp = 2.3 - Math.hypot((x + 11.4) * 0.9, z - 1.7);
      const sand = Math.min(Math.max(1.15 + 0.5 * (noise(x * 1.3, z * 1.3) - 0.5) - edge, camp), (0.62 - height) * 3);
      return { height, bed, zone: [1.04 - near, nearness(lava.d), risk && near < 1.3 ? -3 : clamp(sand, -1, 1)] };
    },
    zones: 3,
    stones: [], // Schaum gibt es nur am Strand, nicht an den Felsen im Meer
    shades,
    head: rockGlsl,
    paint: ground,
    uniforms: { heat: glow.heat, time: glow.time },
  });

const ground = /* glsl */ `
#include <color_fragment>
{
  vec2 at = vGround.xz;
  float up = normalize(vTilt).y;
  float broad = noise2(at * 0.9), fine = noise2(at * 7.0), grain = noise2(at * 34.0);
  vec3 tone = rockTone(vGround, up);
  // Strand: heller, warmer Sand, am Wasser dunkel und nass
  vec3 sand = mix(srgb(236.0, 194.0, 126.0), srgb(249.0, 218.0, 156.0), broad * 0.7 + fine * 0.3) * (0.95 + 0.09 * grain);
  float rim = vGround.y - tide - 0.05 * (broad - 0.5);
  sand = mix(sand, srgb(176.0, 124.0, 78.0), 0.6 * (1.0 - smoothstep(0.03, 0.16, rim)));
  sand = mix(sand, srgb(240.0, 220.0, 176.0), 0.7 * (1.0 - smoothstep(-0.3, -0.02, rim)));
  tone = mix(tone, sand, smoothstep(-0.04, 0.05, vZone.z + 0.12 * (fine - 0.5)));
  // Weg: ausgetretene Steinplatten mit bröckelndem Rand, heller als der Basalt ringsum. Auf dem Risiko-Pfad angesengt.
  float risk = 1.0 - smoothstep(-2.4, -1.6, vZone.z);
  float way = vZone.x + 0.24 * (noise2(at * 2.7 + 5.0) - 0.5) + 0.1 * (fine - 0.5) - 0.04;
  vec2 g = at * 1.9 + 0.35 * vec2(noise2(at * 1.4), noise2(at * 1.4 + 8.0)), id = floor(g);
  vec2 cell = abs(fract(g) - 0.5);
  float gap = smoothstep(0.4, 0.47, max(cell.x, cell.y));
  vec3 slab = mix(srgb(112.0, 94.0, 80.0), srgb(142.0, 121.0, 101.0), cell2(id)) * (0.88 + 0.16 * fine + 0.08 * grain);
  vec3 burnt = mix(srgb(96.0, 50.0, 38.0), srgb(122.0, 64.0, 44.0), cell2(id + 7.0)) * (0.84 + 0.2 * fine + 0.08 * grain);
  slab = mix(slab, burnt, risk);
  slab *= 1.0 - 0.45 * gap;
  tone *= 1.0 - 0.4 * smoothstep(-0.2, -0.01, way) * (1.0 - smoothstep(-0.02, 0.04, way));
  float paved = smoothstep(-0.02, 0.05, way) * smoothstep(0.45, 0.75, up);
  tone = mix(tone, slab, paved);
  diffuseColor.rgb = tone * (1.0 - 0.42 * vZone.w);
  float bare = (1.0 - paved) * (1.0 - smoothstep(-0.04, 0.05, vZone.z + 0.12 * (fine - 0.5)));
  totalEmissiveRadiance += lavaShine(vGround, vZone.y, 0.2, heat) * (0.6 + 0.4 * (1.0 - up)) * (1.0 - 0.65 * paved) + fissures(vGround, time, heat) * bare;
  // Zwischen den Platten des Risiko-Pfads glimmt es.
  totalEmissiveRadiance += srgb(255.0, 96.0, 24.0) * risk * gap * smoothstep(0.0, 0.2, way) * (0.1 + 0.55 * heat);
}`;

/* Basaltsäulen */

// Rundet auf Stufen, damit aus dem Hang Terrassen werden. Ganze Gruppen von Säulen stehen höher oder tiefer als der Hang.
const step = 0.46;
const terrace = (y: number) => {
  const t = y / step,
    low = Math.floor(t);
  return (low + smooth((t - low - 0.35) / 0.3)) * step;
};
const ragged = (x: number, z: number, seed: number) => 1.5 * (noise(x * 0.62 + 3, z * 0.62 + 8) - 0.42) + 0.5 * (noise(x * 1.9 + 21, z * 1.9) - 0.5) + 0.34 * (hash(seed + 0.2) - 0.5);

// Was die Kamera von vorn oben sehen muss: jeder Weg bis zu seiner vorderen Kante und die Lava im Krater
const kept = [
  ...lanes.flatMap((l) => {
    const count = Math.ceil(Math.hypot(l.bx - l.ax, l.bz - l.az) / 0.4);
    return Array.from({ length: count + 1 }, (_, i) => ({ x: mix(l.ax, l.bx, i / count), y: mix(l.ay, l.by, i / count), front: mix(l.az, l.bz, i / count) + 0.95, half: 1 }));
  }),
  ...spans.map((s) => ({ x: s.x, y: s.low, front: s.z + s.half, half: 1.1 })),
  { x: crater.x, y: crater.y + 0.15, front: crater.z + 0.45, half: 0.9 },
];
// So hoch darf Fels an einem Punkt stehen, ohne etwas davon zu verdecken.
export const ceiling = (x: number, z: number) =>
  kept.reduce((low, k) => (Math.abs(x - k.x) < k.half && z > k.front - 0.5 ? Math.min(low, k.y + 0.08 + 0.95 * Math.max(0, z - k.front)) : low), 9);

export function columnSpots(): Column[] {
  const out: Column[] = [];
  const blocked = (x: number, z: number, near: number) =>
    near < 1.24 ||
    fallAt(x, z) < 0.2 ||
    !!spanAt(x, z, 0.4) ||
    rests.some((p) => Math.hypot(x - p.x, z - p.z) < p.r + 0.3) ||
    Math.hypot(x - crater.x, z - crater.z) < crater.foot - 0.1 ||
    nearTemple(x, z, 0.25);
  // Neben einem Weg stehen nur schmale Säulen, sie sollen nicht hineinragen.
  const push = (x: number, z: number, top: number, r: number, seed: number, near: number) =>
    out.push({ x, z, top: Math.min(top, ceiling(x, z)), r: Math.min(r, near - 0.94), tint: hash(seed) });
  // Fläche: versetztes Raster überall, wo weder Weg noch Strand noch Lava ist
  const gap = 0.5;
  for (let row = 0, seed = 0; row * gap * 0.866 < 16; row++)
    for (let col = 0; col * gap < 28; col++, seed++) {
      const x = -14 + (col + (row % 2) / 2) * gap + 0.14 * (hash(seed) - 0.5),
        z = -8.4 + row * gap * 0.866 + 0.14 * (hash(seed + 0.5) - 0.5);
      const s = survey(x, z);
      if (s.edge < 0.95 || s.rock < 0.4 || s.lava.d < 0.4 || blocked(x, z, s.near)) continue;
      // Am Strand niedrig, zum Berg hin voll gestaffelt
      const wild = smooth((s.edge - 0.9) / 1.2);
      push(x, z, terrace(s.rock + ragged(x, z, seed) * wild), 0.28 + 0.18 * hash(seed + 0.7) ** 2, seed, s.near);
    }
  // Ufer der Lava: eine dichte Reihe Orgelpfeifen, davor niedrigere Stümpfe
  const bank = (x: number, z: number, nx: number, nz: number, seed: number) => {
    const back = survey(x + nx * 0.34, z + nz * 0.34),
      own = survey(x + nx * 0.12, z + nz * 0.12);
    if (blocked(x + nx * 0.12, z + nz * 0.12, own.near + 0.12)) return;
    const level = own.lava.y,
      top = back.rock + 0.6 * ragged(x, z, seed) - 0.3 * hash(seed + 0.1);
    if (top < level + 0.2) return;
    push(x + nx * 0.12, z + nz * 0.12, top, 0.24 + 0.08 * hash(seed + 0.3), seed, own.near);
    if (top - level > 1.2 && hash(seed + 0.4) > 0.3) push(x - nx * 0.05, z - nz * 0.05, mix(level + 0.25, top, 0.2 + 0.5 * hash(seed + 0.6)), 0.19, seed + 0.9, own.near);
  };
  pools.forEach((p, i) => {
    const count = Math.round((Math.PI * (p.rx + p.rz)) / 0.44);
    for (let n = 0; n < count; n++) {
      const a = (n / count) * 2 * Math.PI;
      const nx = Math.cos(a) / p.rx,
        nz = Math.sin(a) / p.rz,
        long = Math.hypot(nx, nz);
      bank(p.x + Math.cos(a) * p.rx, p.z + Math.sin(a) * p.rz, nx / long, nz / long, 900 + i * 100 + n);
    }
  });
  const [moat] = runs;
  moat.points.slice(1).forEach(([bx, , bz], i) => {
    const [ax, , az] = moat.points[i];
    const long = Math.hypot(bx - ax, bz - az),
      ux = (bx - ax) / long,
      uz = (bz - az) / long;
    for (let s = 0.2; s < long; s += 0.42)
      for (const side of [1, -1]) {
        const x = ax + ux * s,
          z = az + uz * s;
        bank(x - uz * side * moat.half, z + ux * side * moat.half, -uz * side, ux * side, 1200 + i * 40 + s * 7 + side);
      }
  });
  return out;
}
