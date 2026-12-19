// Lampionjagd: Grundrisse (öffentlich). Spec docs/lampionjagd-chase-spec.md, Kapitel 1.11.
// Zeichen: # Hecke/Wand · o Wahrzeichen · G Gatter · L Startplatz Läufer · F Startplatz Fänger · . Boden.
// Meilenstein 1 enthält nur den Lampion-Garten; Moor und Hafen folgen mit Meilenstein 3.

export type HuntArena = "garten" | "moor" | "hafen";

export type LandmarkKey = "pagode" | "sonnenblume" | "froschbrunnen" | "koi";
export type HuntMapDef = {
  name: string;
  blurb: string;
  rows: string[];
  // Linke obere von jeweils 2 × 2 Kacheln; die Zone ergibt sich aus der Lage.
  landmarks: { key: LandmarkKey; name: string; col: number; row: number }[];
};

export const maps: Partial<Record<HuntArena, HuntMapDef>> & { garten: HuntMapDef } = {
  garten: {
    name: "Lampion-Garten",
    blurb: "Vier Heckengärten rund um den Zentralplatz, jeder mit eigenem Wahrzeichen und vielen Rundwegen.",
    rows: [
      "################################",
      "#.........##........##.........#",
      "#.L.......##........##.......L.#",
      "#..##.........####.........##..#",
      "#..##...oo....####....oo...##..#",
      "#.......oo............oo.......#",
      "#...........##....##...........#",
      "##..##......##....##......##..##",
      "##..##..##............##..##..##",
      "#.......##...GGGGGG...##.......#",
      "#............GFFFFG............#",
      "#............GFFFFG............#",
      "#.......##...GGGGGG...##.......#",
      "##..##..##............##..##..##",
      "##..##......##....##......##..##",
      "#...........##....##...........#",
      "#.......oo............oo.......#",
      "#..##...oo....####....oo...##..#",
      "#..##.........####.........##..#",
      "#.L.......##........##.......L.#",
      "#.........##........##.........#",
      "################################",
    ],
    landmarks: [
      { key: "pagode", name: "Pagode", col: 8, row: 4 },
      { key: "sonnenblume", name: "Riesensonnenblume", col: 22, row: 4 },
      { key: "froschbrunnen", name: "Froschbrunnen", col: 8, row: 16 },
      { key: "koi", name: "Koi-Laterne", col: 22, row: 16 },
    ],
  },
};
export const mapKeys = Object.keys(maps) as HuntArena[];
