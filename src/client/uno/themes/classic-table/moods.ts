// classic-table: Licht und Stimmung je `theme.lighting` (Spec 2.3). Drei Lichter tragen das Bild: warme Sonne, kühle Aufhellung und
// kräftiges Gegenlicht. Das Umgebungslicht bleibt knapp, sonst verlieren Figuren und Tisch ihre Tiefe.
// Karten, Ring und Leuchtkante leuchten von selbst und bleiben deshalb in jeder Stimmung gleich gut lesbar.
import type { Lighting } from "../../../../shared/uno.ts";

type Lamp = { color: string; power: number; at: [number, number, number] };
export type MoodLook = {
  exposure: number;
  tint: string; // dämpft die Raumfarbe im Hintergrund
  sun: Lamp; // wirft als einziges Licht Schatten
  fill: Lamp;
  back: Lamp; // Gegenlicht für die Umrisse
  sky: string;
  ground: string;
  ambient: number;
  lamp: number; // Lichtkegel der Hängelampe über dem Tisch
  panes: { color: string; opacity: number }; // Fensterlicht auf dem Boden
  bulbs: number; // Leuchtkraft der Lichterkette, 0 aus
};

export const moods: Record<Lighting, MoodLook> = {
  day: {
    exposure: 1.2,
    tint: "#ffffff",
    sun: { color: "#ffdfae", power: 2.8, at: [-6, 11.5, 6] },
    fill: { color: "#a9c8ff", power: 0.55, at: [7, 7, 5] },
    back: { color: "#ffcf9c", power: 1.25, at: [3.5, 6, -9] },
    sky: "#fff1dc",
    ground: "#a8714e",
    ambient: 0.8,
    lamp: 0.5,
    panes: { color: "#fff1cf", opacity: 0.16 },
    bulbs: 0.4,
  },
  sunset: {
    exposure: 1.16,
    tint: "#e08a5a",
    sun: { color: "#ff9a4d", power: 3.1, at: [-10, 7.5, 3] },
    fill: { color: "#8a7bd8", power: 0.6, at: [8, 6, 5] },
    back: { color: "#ff6f61", power: 1.4, at: [-4, 5, -9] },
    sky: "#ffd2a6",
    ground: "#7d4a5c",
    ambient: 0.7,
    lamp: 0.55,
    panes: { color: "#ff9d4a", opacity: 0.5 },
    bulbs: 0.7,
  },
  night: {
    exposure: 1.12,
    tint: "#2c2a55",
    sun: { color: "#93a8ff", power: 0.8, at: [5, 12, 4] },
    fill: { color: "#5f6fd0", power: 0.4, at: [-7, 6, 5] },
    back: { color: "#8fa4ff", power: 1.1, at: [2, 6, -9] },
    sky: "#59609e",
    ground: "#2e2440",
    ambient: 0.62,
    lamp: 2.6,
    panes: { color: "#8fb0ff", opacity: 0.14 },
    bulbs: 1,
  },
};
