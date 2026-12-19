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
};

export const looks: Partial<Record<HuntArena, Look>> & { garten: Look } = { garten };
export const lookFor = (arena: HuntArena) => looks[arena] ?? looks.garten;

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
