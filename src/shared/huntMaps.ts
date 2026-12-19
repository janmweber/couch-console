// Lampionjagd: Grundrisse (öffentlich). Spec docs/lampionjagd-chase-spec.md, Kapitel 1.11.
// Zeichen: # Hecke/Wand · o Wahrzeichen · G Gatter · L Startplatz Läufer · F Startplatz Fänger · . Boden ·
// w Wasser/Schlamm (Tempo × 0,65) · = Turbo-Streifen (× 1,35) · > < ^ v Einbahn-Rutsche (Länge 3, Pfeil = Richtung).

export type HuntArena = "garten" | "moor" | "hafen";

export type LandmarkKey =
  | "pagode" | "sonnenblume" | "froschbrunnen" | "koi" // Lampion-Garten
  | "fliegenpilz" | "bienenkorb" | "moorfrosch" | "wasserrad" // Moor- & Brückenpark
  | "leuchtturm" | "hafenkran" | "tanne" | "schneemann" // Winter-Hafen
  | "bojen"; // neutral, ohne Zonenfarbe
// Landschaftsstimmung: bestimmt Hintergrund, Bodenwirkung und Zierde (Look steht in client/hunt/looks.ts).
export type Mood = "sommer" | "daemmerung" | "schnee";
export type HuntMapDef = {
  name: string;
  blurb: string;
  mood: Mood;
  rows: string[];
  // Linke obere von jeweils 2 × 2 Kacheln; die Zone ergibt sich aus der Lage. Genau eines je Außenzone.
  landmarks: { key: LandmarkKey; name: string; col: number; row: number }[];
  // Neutrale Bauwerke auf 2 × 2 Kacheln, gehören keiner Zone.
  extras?: { key: LandmarkKey; name: string; col: number; row: number }[];
};

export const maps: Record<HuntArena, HuntMapDef> = {
  garten: {
    name: "Lampion-Garten",
    mood: "sommer",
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
  moor: {
    name: "Moor- & Brückenpark",
    mood: "daemmerung",
    blurb: "Schlamm bremst, Turbo-Streifen beschleunigen, und schmale Abkürzungen verbinden die Inseln. Dämmerung mit Bodennebel.",
    rows: [
      "################################",
      "#......##..........##..........#",
      "#.L....##..==..==..##....oo.L..#",
      "#..##......####..........oo.##.#",
      "#..##..oo..####..##..##.....##.#",
      "#......oo........##..##..ww....#",
      "##..ww......##...........ww..###",
      "##..ww..##..##......##.......###",
      "#.......##..........##..==.....#",
      "#..==........GGGGGG.....==..##.#",
      "#..==..##....GFFFFG.........##.#",
      "#.##.........GFFFFG....##..==..#",
      "#.##..==.....GGGGGG........==..#",
      "#.....==..##..........##.......#",
      "###.......##......##..##..ww..##",
      "###..ww...........##......ww..##",
      "#....ww..##..##........oo......#",
      "#.##.....##..##..####..oo..##..#",
      "#.##.oo..........####......##..#",
      "#..L.oo....##..==..==..##....L.#",
      "#..........##..........##......#",
      "################################",
    ],
    landmarks: [
      { key: "fliegenpilz", name: "Riesenfliegenpilz", col: 7, row: 4 },
      { key: "bienenkorb", name: "Bienenkorb", col: 25, row: 2 },
      { key: "moorfrosch", name: "Moorfrosch", col: 5, row: 18 },
      { key: "wasserrad", name: "Wasserrad", col: 23, row: 16 },
    ],
  },
  hafen: {
    name: "Winter-Hafen",
    mood: "schnee",
    blurb: "Vier Einbahn-Rutschen, engere Gassen und Schnee unter dem Polarlicht. Hier kann schon ein einzelner Fänger gefährlich werden.",
    rows: [
      "################################",
      "#..............................#",
      "#.L............##............L.#",
      "#....##........##........##....#",
      "#....##..###.............##....#",
      "##.......>>>..oo........oo....##",
      "#...oo...###..oo..##....oo.....#",
      "#...oo............##...........#",
      "#.......##..##........###..##..#",
      "#..##...##...GGGGGG...>>>..##..#",
      "#............GFFFFG...###......#",
      "#......###...GFFFFG............#",
      "#..##..<<<...GGGGGG...##...##..#",
      "#..##..###........##..##.......#",
      "#...........##............oo...#",
      "#.....oo....##..oo..###...oo...#",
      "##....oo........oo..<<<.......##",
      "#....##.............###..##....#",
      "#....##........##........##....#",
      "#.L............##............L.#",
      "#..............................#",
      "################################",
    ],
    landmarks: [
      { key: "leuchtturm", name: "Leuchtturm", col: 4, row: 6 },
      { key: "hafenkran", name: "Hafenkran", col: 24, row: 5 },
      { key: "tanne", name: "Riesentanne", col: 6, row: 15 },
      { key: "schneemann", name: "Schneemann", col: 26, row: 14 },
    ],
    extras: [
      { key: "bojen", name: "Bojenstapel", col: 14, row: 5 },
      { key: "bojen", name: "Bojenstapel", col: 16, row: 15 },
    ],
  },
};
export const mapKeys = Object.keys(maps) as HuntArena[]; // Reihenfolge der Kartenwahl
