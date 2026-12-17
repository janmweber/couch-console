// Museums-Grundrisse. Öffentlich: Server, TV und Handys nutzen dieselbe Karte.
// Legende: # Wand · . Boden · D Sicherheitstür · A offener Bogen · v Vitrine
// E Einstiegsschacht · X Fluchtschacht · ~ Bodensensor
export type Exhibit = "krone" | "diamant" | "gemaelde" | "statue" | "vase";
export type MapDef = {
  name: string;
  // Ein Satz für die Kartenwahl im Setup.
  blurb: string;
  // Optionaler Tresorbereich (nur Darstellung): schwerere Wände mit Goldband.
  vault?: { c0: number; r0: number; c1: number; r1: number };
  rows: string[];
  // Reihenfolge der Vitrinen = Lesereihenfolge im ASCII (Zeile, dann Spalte).
  exhibits: Exhibit[];
  spotlights: { id: "S1" | "S2"; x: number; z: number; angle: number }[];
  // Schwenkbare Überwachungskameras: Grundausrichtung `base`, Schwenk ±45° um `base`.
  cameras: { id: string; x: number; z: number; base: number }[];
  // Laserkanten. axis "h": Linie z = at, Ausdehnung x von..bis; axis "v": Linie x = at, Ausdehnung z von..bis.
  // Gruppen A und B sind nie gleichzeitig scharf.
  lasers: { id: string; group: "A" | "B"; axis: "h" | "v"; at: number; from: number; to: number }[];
  // Startkacheln der NPC-Wachen (Anzahl nach Teamgröße, siehe guardCount).
  guards: { col: number; row: number }[];
  rooms: { name: string; c0: number; r0: number; c1: number; r1: number }[];
};

export const maps = {
  galerie: {
    name: "Klassik-Galerie",
    blurb: "Sechs Säle, sechs Türen, lange Sichtachsen – klassischer Rundgang im Mondlicht.",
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
    cameras: [
      { id: "K1", x: 12, z: 1.2, base: Math.PI / 2 },
      { id: "K2", x: 12, z: 14.8, base: -Math.PI / 2 },
    ],
    lasers: [
      { id: "L1", group: "A", axis: "h", at: 6, from: 1, to: 8 }, // Kronsaal, Zeile 5|6
      { id: "L2", group: "A", axis: "v", at: 19, from: 8, to: 15 }, // Skulpturenhof, Spalte 18|19
      { id: "L3", group: "B", axis: "h", at: 6, from: 16, to: 23 }, // Gemäldegalerie, Zeile 5|6
      { id: "L4", group: "B", axis: "v", at: 5, from: 8, to: 15 }, // Eingangshalle, Spalte 4|5
    ],
    guards: [
      { col: 10, row: 9 },
      { col: 13, row: 5 },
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
  tresor: {
    name: "Juwelen-Tresor",
    blurb: "Kompakter Tresor mit zwei Türen je Seite, Ringkorridor, drei Fluchtschächte und viele Laser.",
    vault: { c0: 8, r0: 3, c1: 15, r1: 12 },
    rows: [
      "########################",
      "#.....................X#",
      "#......................#",
      "#..########D#########..#",
      "#..#....#..~~..#....#.E#",
      "#..#....#.v....#....#..#",
      "#..D....#......#..v.#..#",
      "#..#....D......#....#..#",
      "#..#....#......D....#.X#",
      "#..#..v.#......#....D..#",
      "#..#....#....v.#....#..#",
      "#E.#....#..~~..#....#..#",
      "#..#########D########..#",
      "#......................#",
      "#X...............v.....#",
      "########################",
    ],
    // Lesereihenfolge: Tresor (Diamant), Statuenkammer, Gemäldekabinett, Tresor (Krone), Südgang.
    exhibits: ["diamant", "statue", "gemaelde", "krone", "vase"],
    spotlights: [
      { id: "S1", x: 1.5, z: 1.5, angle: 0 },
      { id: "S2", x: 19.5, z: 11.5, angle: -Math.PI / 2 },
    ],
    cameras: [{ id: "K1", x: 14.5, z: 4.5, base: (3 * Math.PI) / 4 }],
    lasers: [
      { id: "L1", group: "A", axis: "v", at: 6, from: 1, to: 3 }, // Nordgang, Spalte 5|6
      { id: "L2", group: "B", axis: "v", at: 16, from: 13, to: 15 }, // Südgang, Spalte 15|16
      { id: "L3", group: "B", axis: "h", at: 8, from: 1, to: 3 }, // Westgang, Zeile 7|8
      { id: "L4", group: "A", axis: "h", at: 6, from: 21, to: 23 }, // Ostgang, Zeile 5|6
      { id: "L5", group: "A", axis: "h", at: 8, from: 9, to: 15 }, // Tresorraum, Zeile 7|8
      { id: "L6", group: "B", axis: "h", at: 8, from: 4, to: 8 }, // Gemäldekabinett, Zeile 7|8
    ],
    guards: [
      { col: 12, row: 2 },
      { col: 12, row: 9 },
    ],
    rooms: [
      { name: "Nordgang", c0: 1, r0: 1, c1: 22, r1: 2 },
      { name: "Südgang", c0: 1, r0: 13, c1: 22, r1: 14 },
      { name: "Westgang", c0: 1, r0: 3, c1: 2, r1: 12 },
      { name: "Ostgang", c0: 21, r0: 3, c1: 22, r1: 12 },
      { name: "Gemäldekabinett", c0: 4, r0: 4, c1: 7, r1: 11 },
      { name: "Tresorraum", c0: 9, r0: 4, c1: 14, r1: 11 },
      { name: "Statuenkammer", c0: 16, r0: 4, c1: 19, r1: 11 },
    ],
  },
} satisfies Record<string, MapDef>;
export type HeistMap = keyof typeof maps;
export const mapKeys = Object.keys(maps) as HeistMap[];
export const mapNames: Record<HeistMap, string> = {
  galerie: maps.galerie.name,
  tresor: maps.tresor.name,
};
