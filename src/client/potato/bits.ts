// Heiße Kartoffel: Teilchen für Rauch, Funken, Leuchtspur, Kartoffelstücke und Konfetti. Rein und ohne three, 3D-Bühne und
// 2D-Ersatz zeichnen beide daraus. Fester Vorrat: Im Betrieb wird nichts angelegt.
import type { Heat } from "../../shared/potato.ts";

export const bitLimit = 160;
export type BitKind = "smoke" | "spark" | "glow" | "chunk" | "paper";
export type Bit = {
  kind: BitKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number; // s
  life: number; // s; 0: frei
  size: number; // m
  color: string;
};
type Point = { x: number; y: number; z: number };

// Je Sekunde. Hängt wie alles nur an der Stufe, nie an der Zeit darin.
const smokes: Record<Heat, number> = { 0: 0, 1: 3, 2: 10, 3: 14 };
const sparks: Record<Heat, number> = { 0: 0, 1: 0, 2: 2, 3: 18 };
const fumes: Record<Heat, string> = { 0: "#fff8ee", 1: "#fff8ee", 2: "#b9b0aa", 3: "#6e6560" };
const embers = ["#fff2a8", "#ffc93c", "#ff7a1f"];
const crumbs = ["#c08a4e", "#f3d48a", "#7a4a22"];
const papers = ["#ff5d6c", "#ffd23f", "#4a8dff", "#4fd39a", "#c07bff", "#ffffff"];
const calm = 0.25; // Anteil bei prefers-reduced-motion

export function createBits() {
  const all: Bit[] = Array.from({ length: bitLimit }, () => ({
    kind: "smoke", x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0, size: 0, color: "#fff",
  }));
  let next = 0;
  const due = { smoke: 0, spark: 0, glow: 0, paper: 0 };
  const spread = (width: number) => (Math.random() - 0.5) * 2 * width;
  const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

  function spawn(kind: BitKind, at: Point, wide: number, vx: number, vy: number, vz: number, life: number, size: number, color: string) {
    const bit = all[next];
    next = (next + 1) % bitLimit; // ist alles belegt, weicht das älteste
    Object.assign(bit, { kind, vx, vy, vz, life, size, color, age: 0 });
    bit.x = at.x + spread(wide);
    bit.y = at.y + spread(wide);
    bit.z = at.z + spread(wide);
  }
  function flow(kind: keyof typeof due, rate: number, dt: number, make: () => void) {
    due[kind] = rate ? due[kind] + rate * dt : 0;
    for (; due[kind] >= 1; due[kind]--) make();
  }

  return {
    all,
    // Dauerhaftes Qualmen der Kartoffel an der Stelle `at`.
    steam(at: Point, heat: Heat, flying: boolean, dt: number, moving: boolean) {
      const share = moving ? 1 : calm;
      flow("smoke", smokes[heat] * share, dt, () =>
        spawn("smoke", at, 0.16, spread(0.18), 0.7 + Math.random() * 0.5, spread(0.12), 1 + Math.random() * 0.5, 0.1 + heat * 0.03, fumes[heat]));
      flow("spark", sparks[heat] * share, dt, () =>
        spawn("spark", at, 0.2, spread(1.7), 1.4 + Math.random() * 2, spread(1.2), 0.35 + Math.random() * 0.35, 0.05, pick(embers)));
      flow("glow", flying && moving ? 45 : 0, dt, () => spawn("glow", at, 0.06, 0, 0, 0, 0.28, 0.2, embers[1 + (heat > 1 ? 1 : 0)]));
    },
    // Konfetti über denen, die jubeln.
    party(at: Point, dt: number, moving: boolean) {
      flow("paper", 34 * (moving ? 1 : calm), dt, () =>
        spawn("paper", at, 0.5, spread(1.3), 1.5 + Math.random() * 2.5, spread(1), 1.8 + Math.random() * 0.7, 0.05 + Math.random() * 0.035, pick(papers)));
    },
    burst(at: Point, moving: boolean) {
      const share = moving ? 1 : calm;
      for (let i = 0; i < 26 * share; i++)
        spawn("chunk", at, 0.2, spread(3.6), 2.5 + Math.random() * 4, spread(2.8), 1.3 + Math.random() * 0.7, 0.07 + Math.random() * 0.09, pick(crumbs));
      for (let i = 0; i < 34 * share; i++)
        spawn("spark", at, 0.2, spread(5), 1 + Math.random() * 5, spread(4), 0.4 + Math.random() * 0.5, 0.07, pick(embers));
    },
    update(dt: number) {
      for (const b of all) {
        if (!b.life) continue;
        b.age += dt;
        if (b.age >= b.life) {
          b.life = 0;
          continue;
        }
        if (b.kind === "chunk" || b.kind === "spark") b.vy -= (b.kind === "chunk" ? 11 : 6) * dt;
        if (b.kind === "paper") b.vy = Math.max(-1.3, b.vy - 5 * dt); // segelt
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        // Stücke bleiben nach einem kleinen Hüpfer liegen.
        if (b.kind === "chunk" && b.y < b.size) {
          b.y = b.size;
          b.vy = Math.abs(b.vy) > 1 ? Math.abs(b.vy) * 0.35 : 0;
          b.vx *= 0.5;
          b.vz *= 0.5;
        }
      }
    },
  };
}

// Größe jetzt: Rauch quillt auf und schrumpft dann weg, statt durchsichtig zu werden. So reicht ein deckendes Material.
export function sizeOf({ kind, age, life, size }: Bit) {
  if (!life) return 0;
  const k = age / life;
  if (kind === "smoke") return size * (0.6 + 1.2 * k) * Math.min(1, (1 - k) * 2.5);
  return size * Math.min(1, (1 - k) * (kind === "chunk" ? 6 : 1.4));
}
