// Lampionjagd: Stimmung je Arena (Spec 3.3) – Himmel, Licht-Rig, Nebel und Farbpalette an einer Stelle. Walls.ts,
// Backdrop.ts und textures.ts lesen nur diese Werte; eine neue Arena braucht hier einen Eintrag, keinen neuen Code.
import * as T from "three";
import type { HuntArena, Zone } from "../../shared/hunt.ts";

type Lamp = { color: string; power: number; from: [number, number, number] };
// Bodenfarben erscheinen in der Sonne genau so wie hier angegeben (siehe sunlit), alles andere durchläuft ACES.
export type Floor = {
  slabs: string[]; // Farbtöne der Fliesen
  joint: string; // Fuge
  ink: string; // Einlage mit dem Zonenmuster
};
export type Look = {
  exposure: number;
  sky: { top: string; mid: string; low: string; glow: string; cloud: string; shade: string };
  fog: { near: number; far: number }; // Farbe ist immer sky.low, damit der Horizont nahtlos bleibt
  sun: Lamp; // warm, schräg: trennt Licht- und Schattenseite
  fill: Lamp; // kühles Gegenlicht
  air: { sky: string; ground: string; power: number }; // Himmelslicht oben, warmer Rückschein vom Boden
  shadow: string; // Tönung der gebackenen Bodenschatten
  floors: Record<Zone, Floor>;
  hedge: { tones: [string, string, string, string]; low: string; high: string }; // Laub dunkel → hell, Verlauf unten → oben
  stone: string;
  wood: { light: string; mid: string; dark: string };
  meadow: string;
  hills: string[];
  crowns: [string, string][]; // Baumkronen: Schattenseite, Lichtseite
  // Meilenstein 3: Stimmung und Kachelwirkungen. Der Garten braucht davon nur das Wasser nicht.
  scenery: "garden" | "bog" | "harbor"; // Form der Bäume am Horizont
  mist?: { color: string; alpha: number }; // Bodennebel bis 0,3 m
  aurora?: [string, string]; // Polarlicht und Sterne in der Himmelskuppel
  water: { body: string; deep: string; foam: string }; // Schlamm bzw. Wasser (`w`)
  turbo: { base: string; chevron: string }; // Turbo-Streifen (`=`), nie Gold-Orange: Das gehört dem Läufer
  slide: { plank: string; trim: string; chevron: string }; // Rutsche (`>` `<` `^` `v`)
};

// Klarer Sommertag im Lampion-Garten. Die Farben sind satter angelegt, als sie erscheinen sollen: ACES hellt auf und
// entsättigt. Gold-Orange kommt nirgends vor: Es gehört dem Läufer.
const garten: Look = {
  exposure: 1.1,
  sky: { top: "#2389ea", mid: "#6fc0f8", low: "#dff1f3", glow: "#fff6dc", cloud: "#ffffff", shade: "#bcd6f2" },
  fog: { near: 26, far: 120 },
  sun: { color: "#ffeecb", power: 3.3, from: [-9, 11, 5] },
  fill: { color: "#b9d4ff", power: 0.55, from: [8, 5, -7] },
  air: { sky: "#cfe6ff", ground: "#ffd9a6", power: 1.65 },
  shadow: "#1c2350",
  floors: {
    rot: { slabs: ["#f2594a", "#ec5043", "#f76858", "#e6493e"], joint: "#b5352f", ink: "#ffa08c" },
    gelb: { slabs: ["#ffe331", "#fada1f", "#ffec55", "#f5d313"], joint: "#d0aa0c", ink: "#fffab4" },
    gruen: { slabs: ["#4fc761", "#43bd57", "#60d26c", "#3ab150"], joint: "#278742", ink: "#a9ee9c" },
    blau: { slabs: ["#45a3f7", "#3595f0", "#5cb3fb", "#2a87e6"], joint: "#1f67bd", ink: "#b3deff" },
    mitte: { slabs: ["#f0d8ab", "#ebcf9e", "#f5e1b9", "#e6c793"], joint: "#bd9c6b", ink: "#fff3d8" },
  },
  hedge: { tones: ["#27663a", "#37873f", "#4da541", "#79c445"], low: "#8fa6b4", high: "#fff6c8" },
  stone: "#ffefd0",
  wood: { light: "#b98558", mid: "#92603e", dark: "#573322" },
  meadow: "#62b943",
  hills: ["#6dbd5c", "#86cb78", "#9fd795"],
  crowns: [
    ["#2b8142", "#7acb42"],
    ["#36903d", "#96d648"],
    ["#267a4c", "#5dbd59"],
  ],
  scenery: "garden",
  water: { body: "#3e9bbf", deep: "#256b94", foam: "#e6f8ff" },
  turbo: { base: "#1d3f72", chevron: "#7ff0ff" },
  slide: { plank: "#c9a06a", trim: "#7b5233", chevron: "#fff3d9" },
};

// Moor- & Brückenpark: Dämmerung mit lila Himmel, tief stehender warmer Sonne und Nebel über dem Boden. Schlamm liegt
// braun-grün und trüb in den Senken, die Turbo-Streifen leuchten wie Irrlichter in Türkis.
const moor: Look = {
  exposure: 1.18,
  sky: { top: "#2a2a78", mid: "#9a4f9c", low: "#f4a77f", glow: "#ffd9a0", cloud: "#ffc2a2", shade: "#6c4a8e" },
  fog: { near: 16, far: 82 },
  sun: { color: "#ffb676", power: 2.7, from: [11, 6.5, 8] },
  fill: { color: "#8696ff", power: 0.8, from: [-8, 6, -6] },
  air: { sky: "#9aa4ee", ground: "#e7a47f", power: 1.45 },
  shadow: "#2a1a52",
  floors: {
    rot: { slabs: ["#f0614f", "#e9584a", "#f6735f", "#e25044"], joint: "#a8382f", ink: "#ffa592" },
    gelb: { slabs: ["#fbe03a", "#f4d62a", "#ffea63", "#f0cf1c"], joint: "#c19f12", ink: "#fffab8" },
    gruen: { slabs: ["#4cc46f", "#40b963", "#5ccf7b", "#37ad58"], joint: "#25804a", ink: "#aaf0b0" },
    blau: { slabs: ["#4a9af5", "#3b8cec", "#62adfa", "#307fe0"], joint: "#2260b4", ink: "#b8e0ff" },
    mitte: { slabs: ["#ecd2a6", "#e6c99a", "#f2dcb4", "#e0c18e"], joint: "#b4946a", ink: "#fff1d4" },
  },
  hedge: { tones: ["#2b4a38", "#3c6a45", "#548a47", "#8dae4f"], low: "#7d789c", high: "#ffd7a2" },
  stone: "#f1ddc2",
  wood: { light: "#a4764c", mid: "#7c5636", dark: "#4a2f20" },
  meadow: "#4a5e3e",
  hills: ["#586184", "#6a6f9a", "#7c7aa8"],
  crowns: [
    ["#2f5a4a", "#7ba064"],
    ["#3a6650", "#95b269"],
    ["#35564a", "#6f9a6a"],
  ],
  scenery: "bog",
  mist: { color: "#d6c3e8", alpha: 0.4 },
  water: { body: "#5d6e3b", deep: "#34411f", foam: "#c9d98f" },
  turbo: { base: "#173a4c", chevron: "#6ff5df" },
  slide: { plank: "#b88a5a", trim: "#6d4a2f", chevron: "#fff1d4" },
};

// Winter-Hafen: Polarlicht über Schnee. Die Böden bleiben kräftig in den Zonenfarben, die Hecken tragen Schneehauben,
// und der Himmel ist so dunkel, dass die Lampions leuchten. Die Rutschen sind vereist.
const hafen: Look = {
  exposure: 1.12,
  sky: { top: "#071448", mid: "#1d4a8a", low: "#a8c9e6", glow: "#d8f2ff", cloud: "#d8e8fa", shade: "#7d9bd0" },
  fog: { near: 20, far: 100 },
  sun: { color: "#e3efff", power: 2.9, from: [-7, 9, 6] },
  fill: { color: "#a2c4ff", power: 0.75, from: [8, 6, -7] },
  air: { sky: "#c7dcff", ground: "#f1f6ff", power: 1.9 },
  shadow: "#16285c",
  aurora: ["#58f5b4", "#7e6bff"],
  floors: {
    rot: { slabs: ["#f06565", "#e95b5c", "#f87979", "#e25153"], joint: "#a73a47", ink: "#ffb0b0" },
    gelb: { slabs: ["#f9e04a", "#f2d63b", "#fdec72", "#edcf2d"], joint: "#b99f1e", ink: "#fffbc4" },
    gruen: { slabs: ["#4ec78d", "#42bc81", "#60d49c", "#39b076"], joint: "#26805a", ink: "#b3f2d4" },
    blau: { slabs: ["#4f9ef2", "#3f90e8", "#66b0f8", "#3584de"], joint: "#2562b0", ink: "#bde0ff" },
    mitte: { slabs: ["#e6e4dc", "#dedcd2", "#f0eee8", "#d8d6cb"], joint: "#a6a498", ink: "#ffffff" },
  },
  hedge: { tones: ["#1f4a49", "#2c6a5c", "#3c8a70", "#d4ebe5"], low: "#7d93ad", high: "#f6fcff" },
  stone: "#e9edf2",
  wood: { light: "#8d7458", mid: "#684f3c", dark: "#3c2d24" },
  meadow: "#e4eef7",
  hills: ["#cfdcea", "#dfe9f3", "#eef4fa"],
  crowns: [
    ["#1d4a46", "#e1f1f2"],
    ["#265a4f", "#f2fafa"],
    ["#21524c", "#d3e9ec"],
  ],
  scenery: "harbor",
  water: { body: "#3f8fb8", deep: "#1f5f8f", foam: "#eaf8ff" },
  turbo: { base: "#1d3f72", chevron: "#7ff0ff" },
  slide: { plank: "#bfe3f7", trim: "#587fa6", chevron: "#ffffff" },
};

export const looks: Record<HuntArena, Look> = { garten, moor, hafen };
export const lookFor = (arena: HuntArena) => looks[arena];

// Licht, das in voller Sonne auf waagerechte Flächen fällt. Böden liegen flach und überall gleich hell: Geteilt durch
// diesen Wert und ohne Tone Mapping zeigen sie ihre gemalten Farben, und die Zonen bleiben kräftig unterscheidbar.
export function sunlit({ sun, fill, air }: Look) {
  const up = (l: Lamp) => (l.power * l.from[1]) / Math.hypot(...l.from);
  return (up(sun) + up(fill) + air.power) / Math.PI;
}

// Renderer, Nebel und Licht-Rig: Sonne, Gegenlicht, Himmel. Keine Schattenkarten; Walls.ts backt die Bodenschatten.
export function applyLook(renderer: T.WebGLRenderer, scene: T.Scene, look: Look) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = look.exposure;
  const fog = new T.Fog(look.sky.low, look.fog.near, look.fog.far);
  scene.fog = fog;
  const lamp = ({ color, power, from }: Lamp) => {
    const l = new T.DirectionalLight(color, power);
    l.position.set(...from);
    return l;
  };
  scene.add(new T.HemisphereLight(look.air.sky, look.air.ground, look.air.power), lamp(look.sun), lamp(look.fill));
  return fog;
}
