// Museums-Grundrisse. Öffentlich: Server, TV und Handys nutzen dieselbe Karte.
// Legende: # Wand · . Boden · D Sicherheitstür · A offener Bogen · v Vitrine
// E Einstiegsschacht · X Fluchtschacht · ~ Bodensensor
export type Exhibit = "krone" | "diamant" | "gemaelde" | "statue" | "vase";
export type MapDef = {
  name: string;
  rows: string[];
  // Reihenfolge der Vitrinen = Lesereihenfolge im ASCII (Zeile, dann Spalte).
  exhibits: Exhibit[];
  spotlights: { id: "S1" | "S2"; x: number; z: number; angle: number }[];
  rooms: { name: string; c0: number; r0: number; c1: number; r1: number }[];
};

export const maps = {
  galerie: {
    name: "Klassik-Galerie",
    rows: [
      "########################",
      "#X......#......#E.....X#",
      "#.......#..v...#.......#",
      "#..v....D......D....v..#",
      "#.......#..~~..#.......#",
      "#.......#......#.......#",
      "#.......#......#.......#",
      "#..#D######AA######D#..#",
      "#.......#......#.......#",
      "#.......#......#....v..#",
      "#.......#......#.......#",
      "#.......D..v...D.......#",
      "#..~....#......#..~....#",
      "#.......#......#.......#",
      "#X.....E#......#.......#",
      "########################",
    ],
    exhibits: ["diamant", "krone", "gemaelde", "statue", "vase"],
    spotlights: [
      { id: "S1", x: 1.2, z: 7.5, angle: -Math.PI / 2 },
      { id: "S2", x: 22.8, z: 7.5, angle: Math.PI / 2 },
    ],
    rooms: [
      { name: "Kronsaal", c0: 1, r0: 1, c1: 7, r1: 6 },
      { name: "Diamantenrotunde", c0: 9, r0: 1, c1: 14, r1: 6 },
      { name: "Gemäldegalerie", c0: 16, r0: 1, c1: 22, r1: 6 },
      { name: "Westflügel", c0: 1, r0: 7, c1: 2, r1: 7 },
      { name: "Ostflügel", c0: 21, r0: 7, c1: 22, r1: 7 },
      { name: "Eingangshalle", c0: 1, r0: 8, c1: 7, r1: 14 },
      { name: "Antikensaal", c0: 9, r0: 8, c1: 14, r1: 14 },
      { name: "Skulpturenhof", c0: 16, r0: 8, c1: 22, r1: 14 },
    ],
  },
} satisfies Record<string, MapDef>;
export type HeistMap = keyof typeof maps;
export const mapNames: Record<HeistMap, string> = { galerie: maps.galerie.name };
