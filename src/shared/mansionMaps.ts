// Spukvilla: Grundrisse (öffentlich). Spec docs/ghost-mansion-3d-spec.md, Kapitel 1.11.
// Zeichen: # Wand · o Säule/Büste · t niedriges Möbel · : Spiegel (M3) · H Jäger-Start · G Geist-Ecke · B Batterie-Spawn.
// Karte 2 („Spiegel-Bibliothek“) folgt mit Meilenstein 3.

export type MansionMap = "villa";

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
  name: string;
  blurb: string;
  rows: string[];
  rooms: RoomDef[];
};

export const maps: Record<MansionMap, MansionMapDef> = {
  villa: {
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
};

export const mapKeys = Object.keys(maps) as MansionMap[];
export const mapNames: Record<MansionMap, string> = { villa: maps.villa.name };
