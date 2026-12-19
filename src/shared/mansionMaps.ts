// Spukvilla: Grundrisse (öffentlich). Spec docs/ghost-mansion-3d-spec.md, Kapitel 1.11.
// Zeichen: # Wand · o Säule/Büste · t niedriges Möbel · : Spiegel (M3) · H Jäger-Start · G Geist-Ecke · B Batterie-Spawn.
// Karte 2 („Spiegel-Bibliothek“, Meilenstein 3) hat sechs Spiegel als Abkürzungen nur für den Geist.

export type MansionMap = "villa" | "bibliothek";

export type RoomDef = {
  name: string;
  c0: number;
  r0: number;
  c1: number;
  r1: number;
  floor: "parkett" | "marmor";
  carpet?: string; // Teppichfarbe (gedeckt), sonst kein Teppich
};

export type MansionMapDef = {
  theme: MansionMap; // Themen-Schlüssel für die 3D-Optik (Farben, Möbel, Fenster)
  name: string;
  blurb: string;
  rows: string[];
  rooms: RoomDef[];
};

export const maps: Record<MansionMap, MansionMapDef> = {
  villa: {
    theme: "villa",
    name: "Villa Mondschein",
    blurb: "Drei Zimmer oben, Ahnengalerie in der Mitte, drei Zimmer unten – Rundkurse über die Querflure.",
    rows: [
      "########################",
      "#G.....#........#.....G#",
      "#.tt...#..tttt..#...tt.#",
      "#......................#",
      "#..B...#..o..o..#...B..#",
      "#......#........#......#",
      "###.#######..#######.###",
      "#B.......H.HH.H.......B#",
      "#....o....H..H....o....#",
      "###.#######..#######.###",
      "#......#........#......#",
      "#......................#",
      "#..B...#..o..o..#...B..#",
      "#.tt...#........#...tt.#",
      "#G.....#..tttt..#.....G#",
      "########################",
    ],
    rooms: [
      { name: "Bibliothek", c0: 1, r0: 1, c1: 6, r1: 5, floor: "parkett", carpet: "#5a1f2c" },
      { name: "Speisesaal", c0: 8, r0: 1, c1: 15, r1: 5, floor: "parkett", carpet: "#26402c" },
      { name: "Salon", c0: 17, r0: 1, c1: 22, r1: 5, floor: "parkett", carpet: "#1e2850" },
      { name: "Ahnengalerie", c0: 1, r0: 7, c1: 22, r1: 8, floor: "marmor" },
      { name: "Musikzimmer", c0: 1, r0: 10, c1: 6, r1: 14, floor: "parkett", carpet: "#1e2850" },
      { name: "Wintergarten", c0: 8, r0: 10, c1: 15, r1: 14, floor: "marmor" },
      { name: "Kaminzimmer", c0: 17, r0: 10, c1: 22, r1: 14, floor: "parkett", carpet: "#5a1f2c" },
    ],
  },
  bibliothek: {
    theme: "bibliothek",
    name: "Spiegel-Bibliothek",
    blurb: "Rotunde in der Mitte, Regal-Flügel links und rechts – sechs Spiegel sind Abkürzungen nur für den Geist.",
    rows: [
      "########################",
      "#G....#..........#....G#",
      "#..B..:...o..o...:..B..#",
      "#......................#",
      "##.########..########.##",
      "#......#........#......#",
      "#.###..:..o..o..:..###.#",
      "#...B..#.H.HH.H.#..B...#",
      "#......................#",
      "#.###..#..o..o..#..###.#",
      "#......#...HH...#......#",
      "##.########..########.##",
      "#......................#",
      "#..B..:...o..o...:..B..#",
      "#G....#..........#....G#",
      "########################",
    ],
    rooms: [
      { name: "Leseecke West", c0: 1, r0: 1, c1: 5, r1: 3, floor: "parkett", carpet: "#1f4a4a" },
      { name: "Nordgalerie", c0: 7, r0: 1, c1: 16, r1: 3, floor: "parkett", carpet: "#5a1f2c" },
      { name: "Leseecke Ost", c0: 18, r0: 1, c1: 22, r1: 3, floor: "parkett", carpet: "#1f4a4a" },
      { name: "Westflügel", c0: 1, r0: 5, c1: 6, r1: 10, floor: "parkett" },
      { name: "Rotunde", c0: 8, r0: 5, c1: 15, r1: 10, floor: "marmor" },
      { name: "Ostflügel", c0: 17, r0: 5, c1: 22, r1: 10, floor: "parkett" },
      { name: "Kartenzimmer", c0: 1, r0: 12, c1: 5, r1: 14, floor: "parkett", carpet: "#26402c" },
      { name: "Südgalerie", c0: 7, r0: 12, c1: 16, r1: 14, floor: "parkett", carpet: "#5a1f2c" },
      { name: "Archiv", c0: 18, r0: 12, c1: 22, r1: 14, floor: "parkett", carpet: "#26402c" },
    ],
  },
};

export const mapKeys = Object.keys(maps) as MansionMap[];
export const mapNames: Record<MansionMap, string> = { villa: maps.villa.name, bibliothek: maps.bibliothek.name };
