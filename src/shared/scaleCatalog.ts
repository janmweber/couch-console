// Augenmaß: öffentliche Metadaten der Objekte (Spec: docs/scale-guess-spec.md, 3.1), alphabetisch nach `id`.
// Hier dürfen nie echte Maße stehen, auch nicht in Namen oder Kommentaren. Die Größen kennt nur der Server.

export type ScaleCategory = "alltag" | "tiere" | "essen" | "technik" | "natur" | "bauwerke";
export type ScaleAxis = "height" | "width" | "diameter";
export type ScaleObject = {
  id: string;
  name: string;
  category: ScaleCategory;
  axis: ScaleAxis; // Kante der Box, auf die sich die Größe bezieht
  anchor: "bottom" | "center";
  aspectRatio: number; // Breite / Höhe
};

export const scaleObjects = [
  { id: "a380", name: "Airbus A380", category: "technik", axis: "width", anchor: "center", aspectRatio: 3.02 },
  { id: "albatros", name: "Wanderalbatros", category: "tiere", axis: "width", anchor: "center", aspectRatio: 7 },
  { id: "auge", name: "Menschliches Auge", category: "natur", axis: "diameter", anchor: "center", aspectRatio: 1 },
  { id: "baguette", name: "Baguette", category: "essen", axis: "width", anchor: "center", aspectRatio: 10 },
  { id: "banane", name: "Banane", category: "essen", axis: "width", anchor: "center", aspectRatio: 2.2 },
  { id: "batterie", name: "AA-Batterie", category: "alltag", axis: "height", anchor: "bottom", aspectRatio: 0.287 },
  { id: "bienenelfe", name: "Bienenelfe (Kolibri)", category: "tiere", axis: "width", anchor: "center", aspectRatio: 1.5 },
  { id: "bierfass", name: "Bierfass (Keg)", category: "essen", axis: "height", anchor: "bottom", aspectRatio: 0.767 },
  { id: "bigben", name: "Big Ben", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.14 },
  { id: "blauwal", name: "Blauwal", category: "tiere", axis: "width", anchor: "center", aspectRatio: 5.5 },
  { id: "brandenburgertor", name: "Brandenburger Tor", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 2.404 },
  { id: "brezel", name: "Brezel", category: "essen", axis: "width", anchor: "center", aspectRatio: 1.35 },
  { id: "burj", name: "Burj Khalifa", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.2 },
  { id: "cd", name: "CD", category: "technik", axis: "diameter", anchor: "center", aspectRatio: 1 },
  { id: "cheops", name: "Cheops-Pyramide (heute)", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 1.66 },
  { id: "christus", name: "Christusstatue in Rio (ohne Sockel)", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.93 },
  { id: "diskette", name: "Diskette", category: "technik", axis: "height", anchor: "center", aspectRatio: 0.957 },
  { id: "doppeldecker", name: "Londoner Doppeldeckerbus", category: "technik", axis: "width", anchor: "bottom", aspectRatio: 1.913 },
  { id: "eiche", name: "Alte Eiche", category: "natur", axis: "height", anchor: "bottom", aspectRatio: 1 },
  { id: "eiffelturm", name: "Eiffelturm", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.379 },
  { id: "elefant", name: "Afrikanischer Elefant", category: "tiere", axis: "height", anchor: "bottom", aspectRatio: 1.5 },
  { id: "euromuenze", name: "1-Euro-Münze", category: "alltag", axis: "diameter", anchor: "center", aspectRatio: 1 },
  { id: "europalette", name: "Europalette", category: "alltag", axis: "width", anchor: "bottom", aspectRatio: 8.333 },
  { id: "fahrrad", name: "Fahrrad", category: "technik", axis: "width", anchor: "bottom", aspectRatio: 1.7 },
  { id: "fernsehturm", name: "Berliner Fernsehturm", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.09 },
  { id: "fichtenzapfen", name: "Fichtenzapfen", category: "natur", axis: "width", anchor: "center", aspectRatio: 3.2 },
  { id: "formel1", name: "Formel-1-Auto", category: "technik", axis: "width", anchor: "bottom", aspectRatio: 5.8 },
  { id: "freiheitsstatue", name: "Freiheitsstatue (mit Sockel)", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.3 },
  { id: "fussball", name: "Fußball", category: "alltag", axis: "diameter", anchor: "bottom", aspectRatio: 1 },
  { id: "fussballtor", name: "Fußballtor", category: "alltag", axis: "width", anchor: "bottom", aspectRatio: 3 },
  { id: "gameboy", name: "Game Boy", category: "technik", axis: "height", anchor: "bottom", aspectRatio: 0.608 },
  { id: "geige", name: "Geige", category: "alltag", axis: "width", anchor: "center", aspectRatio: 2.85 },
  { id: "getraenkedose", name: "Getränkedose", category: "essen", axis: "height", anchor: "bottom", aspectRatio: 0.578 },
  { id: "giraffe", name: "Giraffe", category: "tiere", axis: "height", anchor: "bottom", aspectRatio: 0.5 },
  { id: "golfball", name: "Golfball", category: "alltag", axis: "diameter", anchor: "bottom", aspectRatio: 1 },
  { id: "hand", name: "Menschliche Hand", category: "natur", axis: "height", anchor: "center", aspectRatio: 0.55 },
  { id: "hollywood", name: "Buchstabe des Hollywood-Schriftzugs", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.8 },
  { id: "honigbiene", name: "Honigbiene", category: "tiere", axis: "width", anchor: "center", aspectRatio: 1.6 },
  { id: "huehnerei", name: "Hühnerei", category: "essen", axis: "height", anchor: "bottom", aspectRatio: 0.77 },
  { id: "igel", name: "Igel", category: "tiere", axis: "width", anchor: "bottom", aspectRatio: 1.7 },
  { id: "iss", name: "Raumstation ISS", category: "technik", axis: "width", anchor: "center", aspectRatio: 1.49 },
  { id: "kaefer", name: "VW Käfer", category: "technik", axis: "width", anchor: "bottom", aspectRatio: 2.713 },
  { id: "kaffeebohne", name: "Kaffeebohne", category: "essen", axis: "width", anchor: "center", aspectRatio: 1.35 },
  { id: "kaiserpinguin", name: "Kaiserpinguin", category: "tiere", axis: "height", anchor: "bottom", aspectRatio: 0.42 },
  { id: "kaktus", name: "Saguaro-Kaktus", category: "natur", axis: "height", anchor: "bottom", aspectRatio: 0.45 },
  { id: "koelnerdom", name: "Kölner Dom", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.4 },
  { id: "konzertfluegel", name: "Konzertflügel", category: "alltag", axis: "width", anchor: "bottom", aspectRatio: 2.7 },
  { id: "kreditkarte", name: "Kreditkarte", category: "alltag", axis: "width", anchor: "center", aspectRatio: 1.586 },
  { id: "mammutbaum", name: "Riesenmammutbaum", category: "natur", axis: "height", anchor: "bottom", aspectRatio: 0.38 },
  { id: "marienkaefer", name: "Marienkäfer", category: "tiere", axis: "width", anchor: "center", aspectRatio: 1.25 },
  { id: "masskrug", name: "Maßkrug", category: "essen", axis: "height", anchor: "bottom", aspectRatio: 0.8 },
  { id: "mauer", name: "Segment der Berliner Mauer", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.333 },
  { id: "mensch", name: "Erwachsener Mensch", category: "natur", axis: "height", anchor: "bottom", aspectRatio: 0.3 },
  { id: "moai", name: "Moai der Osterinsel", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.4 },
  { id: "oberschenkel", name: "Oberschenkelknochen", category: "natur", axis: "width", anchor: "center", aspectRatio: 5 },
  { id: "pisa", name: "Schiefer Turm von Pisa", category: "bauwerke", axis: "height", anchor: "bottom", aspectRatio: 0.35 },
  { id: "pizza", name: "Pizza", category: "essen", axis: "diameter", anchor: "center", aspectRatio: 1 },
  { id: "reiskorn", name: "Reiskorn", category: "essen", axis: "width", anchor: "center", aspectRatio: 3.5 },
  { id: "saturn5", name: "Saturn-V-Rakete", category: "technik", axis: "height", anchor: "bottom", aspectRatio: 0.16 },
  { id: "schallplatte", name: "Schallplatte (LP)", category: "alltag", axis: "diameter", anchor: "center", aspectRatio: 1 },
  { id: "seecontainer", name: "Kleiner Seecontainer", category: "technik", axis: "width", anchor: "bottom", aspectRatio: 2.338 },
  { id: "sonnenblume", name: "Sonnenblume", category: "natur", axis: "height", anchor: "bottom", aspectRatio: 0.3 },
  { id: "strauss", name: "Strauß", category: "tiere", axis: "height", anchor: "bottom", aspectRatio: 0.6 },
  { id: "straussenei", name: "Straußenei", category: "natur", axis: "height", anchor: "bottom", aspectRatio: 0.83 },
  { id: "telefonzelle", name: "Rote Telefonzelle", category: "alltag", axis: "height", anchor: "bottom", aspectRatio: 0.36 },
  { id: "titanic", name: "Titanic", category: "technik", axis: "width", anchor: "bottom", aspectRatio: 5 },
  { id: "trex", name: "T-Rex", category: "tiere", axis: "width", anchor: "bottom", aspectRatio: 3 },
  { id: "trexschaedel", name: "T-Rex-Schädel", category: "tiere", axis: "width", anchor: "bottom", aspectRatio: 1.5 },
  { id: "trexzahn", name: "T-Rex-Zahn", category: "tiere", axis: "height", anchor: "center", aspectRatio: 0.3 },
  { id: "walauge", name: "Blauwal-Auge", category: "tiere", axis: "diameter", anchor: "center", aspectRatio: 1 },
  { id: "waschmaschine", name: "Waschmaschine", category: "alltag", axis: "height", anchor: "bottom", aspectRatio: 0.706 },
  { id: "weinflasche", name: "Weinflasche", category: "essen", axis: "height", anchor: "bottom", aspectRatio: 0.25 },
  { id: "weisserhai", name: "Weißer Hai", category: "tiere", axis: "width", anchor: "center", aspectRatio: 3.2 },
  { id: "windrad", name: "Windrad", category: "technik", axis: "height", anchor: "bottom", aspectRatio: 0.6 },
  { id: "zauberwuerfel", name: "Zauberwürfel", category: "alltag", axis: "height", anchor: "bottom", aspectRatio: 1 },
  { id: "zimmertuer", name: "Zimmertür", category: "alltag", axis: "height", anchor: "bottom", aspectRatio: 0.433 },
] as const satisfies readonly ScaleObject[];

// Der Compiler verlangt damit zu jeder ID eine Zeichnung (Client) und eine Größe (Server).
export type ScaleId = (typeof scaleObjects)[number]["id"];

const byId = new Map<ScaleId, ScaleObject>(scaleObjects.map((o) => [o.id, o]));
export const objectOf = (id: ScaleId): ScaleObject => byId.get(id)!;
