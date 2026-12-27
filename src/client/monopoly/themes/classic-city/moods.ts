// classic-city: die drei Lichtstimmungen an einer Stelle. room.ts, sky.ts und town.ts lesen nur diese Werte.
// Feldflächen sind nicht tone-mapped: Sonne und Himmelslicht zusammen sollen von oben nicht weit über π liegen.
import type { Lighting } from "../../../../shared/monopoly.ts";

type Lamp = { color: string; power: number; from: [number, number, number] };
export type Mood = {
  exposure: number;
  sun: Lamp; // wirft die Schatten
  rim: Lamp; // Gegenlicht, trennt die Häuser vom Hintergrund
  air: { sky: string; ground: string; power: number }; // Licht von oben, Rückschein vom Brett
  sky: { top: string; mid: string; low: string; floor: string }; // Kuppel: Zenit, Mitte, Horizont, unter dem Tisch
  bokeh: { color: string; power: number }; // unscharfe Lichter im Raum um den Tisch
  windows: number; // Anteil erleuchteter Fenster
  glow: number; // Laternen, Scheinwerfer und Lichtkreise am Boden, 0 = aus
};

export const moods: Record<Lighting, Mood> = {
  day: {
    exposure: 1.25,
    sun: { color: "#ffedcc", power: 2.3, from: [-7, 13, 8] },
    rim: { color: "#a9c8ff", power: 0.7, from: [7, 8, -9] },
    air: { sky: "#fff4e2", ground: "#c79a72", power: 1.15 },
    sky: { top: "#5fb2ee", mid: "#a9d9f5", low: "#fff0d2", floor: "#d9b98f" },
    bokeh: { color: "#fff6df", power: 0.28 },
    windows: 0,
    glow: 0,
  },
  // Tiefe Sonne, lange lila Schatten
  sunset: {
    exposure: 1.2,
    sun: { color: "#ffd0a0", power: 3.4, from: [-11, 6.5, 5] },
    rim: { color: "#ff9fb8", power: 0.8, from: [9, 5, -8] },
    air: { sky: "#e6d8ff", ground: "#c07a6a", power: 1.7 },
    sky: { top: "#5b4a9c", mid: "#d9739b", low: "#ffb36b", floor: "#7a4660" },
    bokeh: { color: "#ffcf8a", power: 0.5 },
    windows: 0.35,
    glow: 0.55,
  },
  // Mondlicht, leuchtende Stadt. Hell genug, dass Farbleisten und Besitz erkennbar bleiben.
  night: {
    exposure: 1.15,
    sun: { color: "#b9cdff", power: 1.5, from: [6, 13, 6] },
    rim: { color: "#ffcf94", power: 0.5, from: [-6, 6, 9] },
    air: { sky: "#a9b4dc", ground: "#4a4a78", power: 2 },
    sky: { top: "#070b22", mid: "#141c48", low: "#2f3872", floor: "#12142e" },
    bokeh: { color: "#ffc877", power: 0.85 },
    windows: 0.75,
    glow: 1,
  },
};
