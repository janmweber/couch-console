# Spec: „Monopoly“ – 3D-Brett mit lebendiger Mittelstadt und austauschbaren Editionen

Stand: 25.12.2026 · Status: Meilensteine 1 bis 4 umgesetzt (Stand: Abschnitt 10, Entscheidungen: Abschnitt 11) · intern `kind: "monopoly"`, Raumfeld `room.monopoly`, Wurzelklasse `.monopoly`, CSS-Präfix `mp-`

2–6 Personen spielen das vollständige Brettspiel: 3D-Brett am TV im Stil von *Monopoly Plus*, reines 2D am Handy. Weitere Personen schauen zu.
Inhalte, Bilder, Figuren, Modelle, Töne und ganze 3D-Welten lassen sich später austauschen, **ohne Engine, Regeln, Protokoll oder Controller anzufassen**.
Eigene Festlegungen, die der Auftrag offenließ, sind mit **[Annahme]** markiert.

**Nicht enthalten:** Gegenangebote im Handel, Handel außerhalb des eigenen Zugs, Kredite zwischen Spielern, Speichern über einen Serverneustart, Editor-Oberfläche für Editionen, Theme-Vorschau im Setup.

## 1. Die drei Schichten im Überblick

| Schicht | Was | Wo | Wird wirksam |
|---|---|---|---|
| A Edition | Namen, Preise, Karten, Hausregeln, Farben | `src/server/monopoly/editions/<id>.json` oder `<id>.local.json` | beim nächsten Öffnen des Setups, ohne Neustart |
| B Assets | Bilder, `.glb`, Töne | `public/assets/monopoly/<id>/` oder `…/monopoly/local/<id>/` | nach `npm start` (Vite kopiert `public/` nur beim Build nach `dist/`) |
| C Theme | eigener 3D-Code | `src/client/monopoly/themes/<name>.theme.ts` | nach `npm start` |

Abhängigkeiten laufen nur in eine Richtung: Engine → Edition (Daten), Szene → Theme (Interface). Kein Regelcode kennt eine Edition-ID, kein Theme kennt Regeln.

## 2. Schicht A: Editionen

### 2.1 Laden

`src/server/monopoly/editions.ts`, Vorbild `cah/decks.ts` und `draw/prompts.ts`:

1. Alle `*.json` im Ordner lesen. `id` muss dem Dateinamen ohne `.local.json`/`.json` entsprechen und `^[a-z0-9][a-z0-9-]{0,31}$` erfüllen. `local` ist als ID verboten, weil so der Asset-Ordner heißt.
2. `extends` auflösen: höchstens vier Ebenen, Kreise werden erkannt. Ohne `extends` muss eine Edition vollständig sein.
3. Zusammenführen (2.3), prüfen (2.4), Vorgaben einsetzen. Ergebnis ist eine eingefrorene `Edition` ohne optionale Lücken, nur damit arbeitet die Engine.
4. `classic.json` muss gültig sein, sonst startet der Server nicht. Jede andere fehlerhafte Datei wird mit Meldung übersprungen. Bei doppelter ID gewinnt die Datei ohne `.local`.

Gelesen wird beim Serverstart und erneut bei jeder neuen Partie. Eine laufende Partie behält ihr `Edition`-Objekt, auch wenn die Datei sich ändert.

### 2.2 Schema

```ts
// src/shared/monopoly.ts, Eingabeform der JSON-Datei. In Dateien mit "extends" ist alles außer id optional.
type EditionFile = {
  id: string;
  extends?: string;
  title: string;                 // höchstens 24 Zeichen
  note?: string;                 // eine Zeile im Setup, höchstens 60 Zeichen
  currency: { symbol: string; before?: boolean };        // "€" dahinter, "$" davor
  labels: Partial<Labels>;       // frei umbenennbar, siehe unten
  groups: Record<GroupId, { name: string; color: Hex; house: number }>; // genau acht: g1 … g8
  tiles: Tile[] | Record<string, Partial<Tile>>;         // 40 Felder oder Änderungen "0" … "39"
  cards: { chance: CardSet; chest: CardSet };
  rules?: Partial<Rules>;
  tokens?: "cast" | TokenSetup;  // Vorgabe "cast"
  board?: Slots<"center" | "table" | "frame" | "logo">;
  models?: Slots<"diorama" | "house" | "hotel" | "jail">;
  audio?: Slots<"music" | Sfx>;  // Sfx: roll, hop, buy, rent, build, sell, card, jail, auction, trade, bankrupt, win
  theme?: { plugin?: string; palette?: Partial<Palette>; lighting?: "day" | "sunset" | "night"; boardStyle?: "classic" | "wood" | "dark" };
};
type Slots<K extends string> = Partial<Record<K, string | null>>; // Dateiname statt der Konvention, null schaltet Geerbtes ab

type Tile = { name: string; short?: string; icon?: string } & (  // short: Handy und Brett, höchstens 12 Zeichen
  | { type: "street"; group: GroupId; price: number; rent: [number, number, number, number, number, number]; mortgage?: number }
  | { type: "station"; price: number; mortgage?: number }
  | { type: "utility"; price: number; mortgage?: number }
  | { type: "tax"; amount: number }
  | { type: "chance" | "chest" | "go" | "jail" | "parking" | "gotojail" }
);

type CardSet = Card[] | Record<string, Partial<Card> | null>;
type Card = { id: string; text: string; effect: Effect };        // text höchstens 140 Zeichen
type Effect =
  | { type: "money"; amount: number }                            // + von der Bank, − an die Bank
  | { type: "each"; amount: number }                             // + von jedem, − an jeden Mitspieler
  | { type: "move"; to: number }                                 // vorwärts, über Los gibt es Gehalt
  | { type: "steps"; by: number }                                // −12 … 12, rückwärts ohne Gehalt
  | { type: "nearest"; kind: "station" | "utility"; rent: number } // Mietfaktor 1 … 3
  | { type: "repairs"; house: number; hotel: number }
  | { type: "jail" }
  | { type: "pardon" };                                          // Gefängnis-Frei-Karte, behält man

type Rules = {
  cash: 1500; salary: 200; bail: 50;                             // hier mit den Vorgaben geschrieben
  stationRent: [25, 50, 100, 200]; utilityFactor: [4, 10];
  bidSteps: [10, 50, 100];                                       // Handyknöpfe, der erste ist das Mindestgebot
  doubleSalaryOnGo: false; parkingPot: false;                    // Hausregeln
  turboStartingProperties: 2; turboRoundLimit: 20;               // gelten nur in Turbo; Limit 0 = ohne Limit
};

type TokenSetup = {
  assign?: "choose" | "seat";    // Vorgabe "choose": am Handy im Setup wählbar; "seat": Liste nach Platz
  list: ({ id: string; name: string } & (
    | { type: "cast" }           // die eigene couch-console-Figur
    | { type: "glb"; file: string; height?: number; yaw?: number /* Grad */; base?: boolean; icon?: string }
    | { type: "standee"; file: string; height?: number }
  ))[];
};
type Palette = Record<"board" | "tile" | "ink" | "frame" | "accent" | "table", Hex>;
```

`Labels` mit Vorgaben: `house` „Haus“, `houses` „Häuser“, `hotel` „Hotel“, `go` „Los“, `jail` „Gefängnis“, `visit` „Nur zu Besuch“, `pardon` „Gefängnis-Frei-Karte“, `chance` „Ereignis“, `chest` „Gemeinschaft“, `rent` „Miete“, `station` „Bahnhof“, `utility` „Werk“, `mortgage` „Hypothek“, `bank` „Bank“.
TV und Handy bauen Sätze so, dass nur diese Wörter im Nominativ vorkommen („Haus bauen · 50 €“). Fremde Begriffe brauchen dadurch keine Grammatikregeln.

### 2.3 Zusammenführen

- Objekte werden feldweise ergänzt, **Listen und Einzelwerte ersetzt**.
- `tiles` und `cards.*` gibt es deshalb in beiden Formen: als Liste ersetzen sie alles, als Objekt ändern sie nur die genannten Einträge.
- Ändert ein Feld seinen `type`, ersetzt der Eintrag das geerbte Feld ganz. So bleibt keine Miete an einer Steuer hängen.
- Wer nur `name` ändert, verliert das geerbte `short`. Sonst stünde am Handy noch der alte Name.
- `null` entfernt eine geerbte Karte, ein Asset oder einen optionalen Wert.
- Assets werden mitvererbt (3.1).

### 2.4 Prüfung

`editionProblems(edition): { path, text, fatal }[]`, rein und ohne Dateizugriff. Meldungen nennen Datei und Pfad:

```text
Monopoly-Edition wg.local.json übersprungen:
  tiles.39.rent: braucht genau 6 Werte, gefunden 5
  cards.chance.c02.effect.to: Feld 44 gibt es nicht (0–39)
Monopoly-Edition wg.local.json, Hinweis: tiles.1.prise ist unbekannt und wird ignoriert
```

| Bereich | Bedingung |
|---|---|
| Brett | genau 40 Felder; 0 `go`, 10 `jail`, 20 `parking`, 30 `gotojail` fest, diese vier Typen nur dort |
| Gruppen | genau acht, jede mit 2–4 Straßen, Farbe `#rrggbb`, `house` > 0 |
| Weitere Felder | 1–4 Bahnhöfe, 0–2 Werke, übrige Typen frei |
| Beträge | ganze Zahlen von 0 bis 1 000 000, Mieten steigend, `mortgage` ≤ `price`, `bidSteps` steigend und > 0 |
| Karten | 4–40 je Stapel, IDs eindeutig, Text nicht leer, Effektfelder vollständig; höchstens die Hälfte `pardon` |
| Assets | nur Dateiname ohne Pfad, passende Endung; eine fehlende Datei ist nur ein Hinweis |
| Figuren | `list` nicht leer, IDs eindeutig, höchstens 24. Bei zu wenigen Einträgen füllt `cast` auf. |

Ein unbekanntes `theme.plugin` kann der Server nicht erkennen. Der TV nimmt dann `classic-city` und schreibt eine Warnung in die Konsole.

### 2.5 Beispiel: vollständige eigene Edition in gut 20 Zeilen

`src/server/monopoly/editions/wg.local.json`:

```json
{
  "id": "wg",
  "extends": "classic",
  "title": "WG-Edition",
  "note": "Wer putzt, zahlt keine Miete",
  "currency": { "symbol": "Bier" },
  "labels": { "house": "Zimmer", "houses": "Zimmer", "hotel": "Penthouse", "jail": "Putzdienst" },
  "groups": { "g1": { "name": "Keller", "color": "#7a5a45" } },
  "tiles": {
    "1": { "name": "Fahrradkeller" },
    "39": { "name": "Balkon mit Abendsonne", "short": "Balkon", "price": 420 }
  },
  "cards": {
    "chance": {
      "c12": { "text": "Pfand weggebracht. Du bekommst 50 Bier.", "effect": { "type": "money", "amount": 50 } },
      "c14": null
    }
  },
  "tokens": { "list": [
    { "id": "ich", "name": "Eigene Figur", "type": "cast" },
    { "id": "toaster", "name": "Toaster", "type": "glb", "file": "toaster.glb" },
    { "id": "katze", "name": "Mimi", "type": "standee", "file": "mimi.png" }
  ] },
  "theme": { "lighting": "sunset", "palette": { "accent": "#ff8a4c" } }
}
```

### 2.6 `classic.json`

Eigene Feldnamen und Kartentexte **[Entschieden 25.12.2026]**, Zahlen nach dem bekannten Standard (2W6, 1500 Startgeld).

| Gruppe (Haus) | Felder: Preis · Miete leer / 1 / 2 / 3 / 4 / Hotel |
|---|---|
| g1 Braun (50) | 1 Hinterhof 60 · 2/10/30/90/160/250 — 3 Kiesweg 60 · 4/20/60/180/320/450 |
| g2 Hellblau (50) | 6 Mühlenweg, 8 Ahornweg 100 · 6/30/90/270/400/550 — 9 Lindenallee 120 · 8/40/100/300/450/600 |
| g3 Pink (100) | 11 Ateliergasse, 13 Galerieufer 140 · 10/50/150/450/625/750 — 14 Bühnenplatz 160 · 12/60/180/500/700/900 |
| g4 Orange (100) | 16 Marktgasse, 18 Brunnenplatz 180 · 14/70/200/550/750/950 — 19 Alte Gerberei 200 · 16/80/220/600/800/1000 |
| g5 Rot (150) | 21 Domstraße, 23 Kaiserring 220 · 18/90/250/700/875/1050 — 24 Löwenplatz 240 · 20/100/300/750/925/1100 |
| g6 Gelb (150) | 26 Messeallee, 27 Funkturmplatz 260 · 22/110/330/800/975/1150 — 29 Glaspassage 280 · 24/120/360/850/1025/1200 |
| g7 Grün (200) | 31 Uferpromenade, 32 Jachthafen 300 · 26/130/390/900/1100/1275 — 34 Villenviertel 320 · 28/150/450/1000/1200/1400 |
| g8 Blau (200) | 37 Sternwarte 350 · 35/175/500/1100/1300/1500 — 39 Skyline-Tower 400 · 50/200/600/1400/1700/2000 |

Bahnhöfe je 200: 5 Tramdepot, 15 Fernbahnhof, 25 Busbahnhof, 35 Flughafen. Werke je 150: 12 Solarpark, 28 Wasserturm. Steuern: 4 Stadtabgabe 200, 38 Nobelsteuer 100. Ereignis: 7, 22, 36. Gemeinschaft: 2, 17, 33.

| Stapel | 16 Karten (Effekte, Texte entstehen in M1) |
|---|---|
| `chance` c01–c16 | `move` 0, 24, 11, 39, 5 · zweimal `nearest` Bahnhof ×2 · `nearest` Werk ×2 · `steps` −3 · `jail` · `pardon` · `money` +50, +150, −15 · `repairs` 25/100 · `each` −50 |
| `chest` g01–g16 | `move` 0 · `jail` · `pardon` · `money` +200, +100, +100, +100, +50, +25, +20, +10, −50, −50, −100 · `each` +10 · `repairs` 40/115 |

## 3. Schicht B: Drop-in-Assets

### 3.1 Ordner und Suche

```text
public/assets/monopoly/
  <id>/                 eingecheckt
  local/<id>/           von Git und Docker-Image ausgeschlossen
    board/   center.png  table.png  frame.png  logo.png
    tiles/   0.png … 39.png
    cards/   chance.png  chest.png
    tokens/  beliebige .glb .gltf .png .webp
    models/  diorama.glb  house.glb  hotel.glb  jail.glb
    audio/   music.mp3  roll.mp3  buy.mp3  rent.mp3  build.mp3  jail.mp3  auction.mp3  win.mp3 …
```

- Je Slot gilt der erste Treffer: `local/<id>` → `<id>` → `local/<Eltern>` → `<Eltern>` → … → prozeduraler Ersatz.
- Bilder als `.png`, `.webp` oder `.jpg`, Modelle als `.glb` oder `.gltf`, Ton als `.mp3`, `.ogg` oder `.wav`. Groß- und Kleinschreibung ist beim Suchen egal, geliefert wird der echte Dateiname (Windows und Linux verhalten sich sonst verschieden).
- `.gitignore`: `/public/assets/monopoly/local/` und `/src/server/monopoly/editions/*.local.json`. `.dockerignore`: `public/assets/monopoly/local`, wie beim `custom-pack`.
- Alle Dateien unter `public/` kann jeder abrufen, der den Server erreicht. Das steht auch in der Anleitung.

**Kein 404 per Konstruktion:** `src/server/monopoly/assets.ts` listet die Ordner unter `dist/assets/monopoly` (nur dort liegt, was Express wirklich ausliefert, auch im Docker-Image) und baut daraus ein `AssetManifest` mit fertigen URLs.
Der Client lädt ausschließlich, was darin steht. Fehlt der Ordner, ist das Manifest leer. Dateien über 25 MB werden mit Meldung ausgelassen **[Annahme]**.

```ts
type AssetManifest = {
  board: Partial<Record<"center" | "table" | "frame" | "logo", string>>;
  tiles: Record<number, string>;
  cards: Partial<Record<"chance" | "chest", string>>;
  models: Partial<Record<"diorama" | "house" | "hotel" | "jail", string>>;
  tokens: Record<string, string>;          // Token-ID → URL
  audio: Partial<Record<"music" | Sfx, string>>;
};
```

### 3.2 Laden und Ersatzkette

`src/client/monopoly/scene/resources.ts` lädt vor dem Aufbau alles parallel (`Promise.allSettled`, höchstens 6 s). Bis dahin steht über dem HUD „Die Stadt wird aufgebaut …“, die Partie läuft am Server schon.
Jeder Slot fällt **einzeln** zurück: Datei → prozedural → bei Szenenfehler 2D-Brett. Was nach 6 s oder nach dem Verlassen eintrifft, wird sofort freigegeben. Fehler erscheinen je Datei einmal als Warnung in der Konsole.

| Slot | Ersatz |
|---|---|
| Token | die `Cast.ts`-Figur des Spielers |
| `board/*` | Zeichnung des Themes; `center.png` liegt als Bodenbild unter der Mittelwelt |
| `tiles/<i>` | gemaltes Icon des Feldtyps; das Bild füllt die Bildfläche der Feldseite, Name und Preis bleiben |
| `cards/*` | gezeichneter Kartenrücken |
| `models/*` | `buildCenterpiece` bzw. `buildBuilding` des Themes, Gefängnisgitter der Engine |
| `audio/*` | prozeduraler Klang (8) |

### 3.3 Modelle (`.glb`)

`fitModel(object, target)` in `scene/models.ts`, eine Funktion für alle Slots:

1. `updateMatrixWorld(true)`, dann `new Box3().setFromObject(object, true)`. Leere, nicht endliche oder flache Boxen (größte Kante < 1e-6) gelten als Fehler → Ersatz.
2. Ein gemeinsamer Skalierungsfaktor, der kleinste aus Zielhöhe/Höhe und Zielfläche/Breite bzw. Tiefe. Nie verzerren.
3. Hülle `Group` anlegen: x/z auf die Boxmitte, `min.y` auf 0 (bodenbündig), danach `yaw`.

| Slot | Zielhöhe | höchste Breite/Tiefe (Feldbreite = 1) |
|---|---|---|
| Token | 0,95 × `height` (0,5 … 1,5) | 0,62 |
| `house` / `hotel` | 0,30 / 0,42 | 0,20 / 0,50 |
| `jail` | 0,90 | 1,05 |
| `diorama` | 3,2 | 8,2 × 8,2 |

- Schatten an, Farbtexturen in sRGB. Ohne Umgebungskarte würden metallische Materialien schwarz, deshalb wird `metalness` auf 0,3 begrenzt.
- Mehrere Instanzen teilen Geometrie und Material. Skelettmodelle werden mit `SkeletonUtils.clone` kopiert. Animationsclips laufen nur beim `diorama`, alle als Schleife **[Annahme]**.
- Es gibt keine Decoder für Draco, KTX2 oder Meshopt, damit nichts dazukommt. Solche Dateien scheitern mit „toaster.glb ist komprimiert (Draco), bitte unkomprimiert exportieren“ und fallen zurück.

### 3.4 Spielfiguren

| Typ | Aufbau |
|---|---|
| `cast` | `candidate(k, character, 0, true)` aus `studio/Cast.ts`, Beine über `k.tube` wie in `mansion/Figures.ts`, Maßstab 0,30. `Cast.ts` und `hunt/models.ts` bleiben unverändert. |
| `glb` | `fitModel`, `base: false` lässt den Sockelring weg |
| `standee` | Bild auf 2 × 512 px begrenzt, transparenter Rand abgeschnitten. Vorder- und Rückseite als `PlaneGeometry` mit `alphaTest` (Rückseite gespiegelt), dazwischen acht eng gestaffelte, abgedunkelte Lagen als plastische Kante, Gesamtdicke 0,06. Steckt in einer runden 3D-Base. |

Alle drei liefern dieselbe Form, die Szene kennt den Typ danach nicht mehr:

```ts
type TokenFigure = { root: Object3D; update(t: number, dt: number, pose: TokenPose): void; dispose(): void };
type TokenPose = { mood: "idle" | "hop" | "cheer" | "jail" | "broke"; hop: number; active: boolean; online: boolean; moving: boolean };
```

- Der Sockelring trägt immer die Platzfarbe `colors[(seat − 1) % 8]` aus `duel/Booths.tsx`, mit `toneMapped: false`, sonst verblasst sie unter ACES. Am Handy ist es dieselbe Farbe.
- `cast` bewegt Arme, Kopf und Beine. `glb` und `standee` zeigen dieselben Stimmungen über Strecken, Kippen und Drehen der ganzen Figur.
- **Wahl:** Bei `assign: "choose"` zeigt das Handy im Setup die Liste als Kacheln (Bild beim Standee, `icon` oder Name beim Modell). Jede Figur gibt es einmal, wer zuerst tippt, hat sie; nur `cast` ist mehrfach frei. Wer nicht wählt, bekommt beim Start die nächste freie. Der TV zeigt dafür keine zusätzliche Option. Mit `"cast"` allein erscheint keine Auswahl.

### 3.5 Aufräumen

`disposeTree` aus `three/dispose.ts` gibt nur sechs Texturarten frei. `.glb`-Materialien haben mehr (`normalMap`, `roughnessMap`, `metalnessMap` …). `scene/models.ts` bekommt deshalb ein eigenes `disposeModel(root)`:
alle Eigenschaften eines Materials mit `isTexture`, `skeleton.dispose()`, `ImageBitmap.close()`, jede Ressource genau einmal. `three/dispose.ts` bleibt, wie es ist.

Beim Verlassen: Schleife stoppen → `theme.dispose()` → Figuren, Modelle, Texturen, Kit → Sonne mit `sun.dispose()` (ihre Schattenkarte zählt als Textur) → `release(renderer, scene, extra, report)`.
Ziel ist ein Eintrag in `window.__couch3d.releases` mit `geometries: 0, textures: 0`. Die Szene hängt an der Partie-ID, ein Theme-Wechsel ist also immer Abbau plus Neuaufbau.

## 4. Schicht C: Theme-Plugins

### 4.1 Schnittstelle

```ts
// src/client/monopoly/themes/types.ts
export interface MonopolyThemePlugin {
  readonly id: string;
  buildEnvironment(ctx: ThemeContext): ThemePart & { sun?: DirectionalLight }; // Himmel, Licht, Tisch, Nebel, Tone Mapping
  buildBoardFrame(ctx: ThemeContext): ThemePart;                 // Sockel, Randprofil, Fläche der Brettmitte
  renderTileFace(canvas: HTMLCanvasElement, tile: PublicTile, edition: PublicEdition, extra: TileExtra): void;
  buildCenterpiece(ctx: ThemeContext): ThemePart;                // lebendige Mittelwelt
  buildBuilding(kind: "house" | "hotel", ctx: ThemeContext): Object3D; // ein Muster, die Szene kopiert es
  dispose(): void;                                               // alles, was nicht über ctx.own lief
}
export type ThemePart = { root: Object3D; update?(dt: number, state: ThemeState): void };
export type ThemeContext = {
  renderer: WebGLRenderer; scene: Scene; kit: Kit;               // kit() aus hunt/models.ts
  edition: PublicEdition; palette: Palette; lighting: "day" | "sunset" | "night"; boardStyle: BoardStyle;
  images: { center?: Texture; table?: Texture; frame?: Texture; logo?: Texture };
  layout: typeof layout;                                         // Maße und tilePose(i), siehe 7.1
  keepOut: { dice: Circle; chance: Rect; chest: Rect };          // hier nichts über 0,05 Höhe bauen
  own<R extends { dispose(): void }>(resource: R): R;            // wird beim Abbau automatisch freigegeben
};
export type TileExtra = { index: number; group?: { name: string; color: string }; image?: CanvasImageSource; price?: string };
export type ThemeState = { t: number; moving: boolean; phase: Phase; actorColor?: string; party: boolean };
```

- `themes/registry.ts` sammelt per `import.meta.glob("./*.theme.ts")` alle Dateien ein und lädt nur die gewählte. Ein neues Theme ist damit **eine einzelne Datei** mit `export default (): MonopolyThemePlugin => …`, ohne Eintrag in einer Liste. Größere Themes legen Hilfsdateien in einen Unterordner. Für den Typ genügt `/// <reference types="vite/client" />` in der Registry.
- Die Engine baut Spielfelder, Besitzstreifen, Hypotheken, Figuren, Würfel, Kartenstapel und Kamera. Das Theme liefert nur Aussehen. `models/*.glb` ersetzt die Theme-Teile in der Engine, Plugins müssen das nicht behandeln.
- `ThemeState` enthält nur Öffentliches. Wirft ein Plugin beim Aufbau, baut die Szene mit `classic-city` neu; wirft auch das, folgt das 2D-Brett. Wirft ein `update`, ruht nur dieser Teil.
- `renderTileFace` malt in ein leeres Canvas, 320 × 512 px je Feld, 512 × 512 px je Ecke, die Unterkante zeigt nach außen. Besitz und Hypothek sind eigene Meshes, Feldtexturen werden deshalb nie neu gezeichnet. Rund 37 MB Grafikspeicher mit Mipmaps (gerechnet).

### 4.2 `classic-city`

Warmer Spielzeug-Look nach dem Vorbild von `hunt/looks.ts`: `ACESFilmicToneMapping`, Sonne von schräg vorn, kühles Gegenlicht, `HemisphereLight`, weiche Schatten (`PCFShadowMap`, 2048 px, `radius` 3, `normalBias` 0,04 wie in Bumper Balls und Heiße Kartoffel).

- **Tisch und Brett:** Holztisch mit unscharfem Zimmerhintergrund, Sockel 0,35 hoch mit gerundetem Randprofil. `boardStyle` wechselt Material und Kantenform.
- **Mittelstadt:** Park mit Brunnen und Editions-Logo (`logo.png` als Schild, sonst der Titel), 14–18 kleine Häuser und Läden mit Markisen, zwei höhere Türme hinten, Bäume, Laternen, Bänke. Vorn bleibt der Würfelplatz frei, links und rechts liegen schräg die Kartenstapel.
- **Leben:** eine Tram auf festem Rundkurs, drei Mini-Autos, plätschernder Brunnen, wehende Fahnen, einzelne Vögel. Alles rein aus `t`, ohne Zufall je Bild. Autos halten nicht für Spielzüge, der Verkehr ist nur Kulisse.
- **Presets:** `day` hell und warm · `sunset` tiefe Sonne, lila Schatten · `night` Mondlicht, leuchtende Fenster und Laternen (Emission, keine weiteren Lichtquellen).
- **Höhe:** vorn höchstens 0,8, nach hinten bis 3,2. So verdeckt die Stadt in der Übersicht kein Feld der hinteren Reihe.
- **Budget:** höchstens 200 Draw Calls und 300 000 Dreiecke für die ganze Szene. Gleiches (Bäume, Laternen, Fenster) über `kit().batch()` oder `InstancedMesh`.

## 5. Regeln

### 5.1 Setup

| Option | Werte | Standard |
|---|---|---|
| Edition | alle erkannten; nur eine vorhanden → nur ihr Name | Klassik |
| Modus | Turbo / Klassik | Turbo |

- Der TV zeigt genau diese zwei Optionen und „Los geht’s“. Nötig sind zwei verbundene Mitspieler, auch Bots zählen.
- Es spielen die ersten sechs Verbundenen nach Platz, die übrigen schauen zu. Bots sitzen in der Lobby ohnehin hinter den Menschen. „Revanche“ übernimmt Edition, Modus und Figuren, startet sofort und holt Zuschauer der letzten Partie nach vorn **[Annahme]**.
- Wer später beitritt, schaut zu. Das Startrecht wird ausgelost, danach geht es nach Platz.
- **Turbo:** Jeder erhält zwei Straßen geschenkt, eine aus der billigeren und eine aus der teureren Hälfte. Keine Auslosung vervollständigt eine Farbgruppe **[Annahme]**. `intro` zeigt die Verteilung.

### 5.2 Zug

1. **Würfeln** (2W6). Bei Pasch folgt nach dem Abwickeln ein weiterer Wurf. Der dritte Pasch in Folge führt ohne Bewegung ins Gefängnis.
2. **Ziehen.** Wer Los erreicht oder überschreitet, bekommt das Gehalt. „Rücke vor“ zählt mit, rückwärts und der Weg ins Gefängnis nicht.
3. **Abwickeln:**

| Feld | Folge |
|---|---|
| frei | Geld reicht → `buy`: kaufen oder ablehnen. Abgelehnt oder zu wenig Geld → sofort Auktion |
| fremd | Miete, automatisch abgebucht. Keine Miete bei Hypothek. Auch wer im Gefängnis sitzt, kassiert. |
| Straße | Grundmiete, doppelt bei kompletter Gruppe ohne Gebäude, sonst nach Häusern |
| Bahnhof / Werk | nach Anzahl im Besitz / Augensumme des letzten Wurfs × 4 bzw. × 10 |
| Steuer, Karte | zahlen bzw. Karte ziehen; ein Kartenzug kann erneut ein Feld auslösen |
| `gotojail` | ins Gefängnis, der Zug endet, auch nach Pasch |

4. **Verwalten und handeln**, dann „Zug beenden“.

### 5.3 Auktion

- Teilnehmen alle, die nicht ausgeschieden sind und mindestens `bidSteps[0]` besitzen, auch wer gerade abgelehnt hat.
- Die Uhr startet mit 12 s, jedes Gebot setzt sie auf 6 s. Ein Gebot nennt den **Zielbetrag**: Zwei gleichzeitige „+50“ überbieten sich nicht, das zweite verfällt.
- Gültig: ganze Zahl, mindestens Stand + `bidSteps[0]`, höchstens das eigene Bargeld. Wer führt, bietet nicht gegen sich selbst. Passen gilt bis zum Ende.
- Ende bei Ablauf oder wenn nur noch der Führende übrig ist. Ohne Gebot bleibt das Feld bei der Bank.

### 5.4 Bauen, Hypothek

- **Bauen:** komplette Gruppe, keine Hypothek darin, Stufen (0–4 Häuser, 5 = Hotel) dürfen sich höchstens um eins unterscheiden. Rückbau ebenso gleichmäßig, die Bank zahlt 50 %.
- **Hypothek:** 50 % des Preises (abgerundet), nur wenn die ganze Gruppe unbebaut ist. Ablösen kostet Hypothek + 10 % (aufgerundet).
- Gebäude sind nicht knapp, der Vorrat der Bank ist unbegrenzt **[Entschieden 25.12.2026]**.
- **Wann:** jederzeit auch außerhalb des eigenen Zugs, mit zwei Grenzen. Solange Würfel rollen, eine Figur zieht oder eine Karte offen liegt, ist der Besitz gesperrt, damit niemand auf einen Wurf hin baut. In Auktion, Handel und Schulden darf man nur Geld beschaffen (Rückbau, Hypothek), nicht ausgeben.

### 5.5 Gefängnis

Zu Beginn des Zugs: würfeln, Kaution zahlen oder Karte einsetzen. Ein Pasch befreit und zieht, ohne weiteren Wurf. Nach dem dritten Fehlversuch ist die Kaution fällig, dann wird mit diesem Wurf gezogen. Wer zahlt oder die Karte nutzt, würfelt normal mit Pasch-Regel.

### 5.6 Handel

- Nur wer am Zug ist, in `turn` und `manage`, oder wer Schulden hat. Höchstens drei Angebote je Zug **[Annahme]**.
- Beide Seiten geben etwas: Grundstücke (auch mit Hypothek), Geld, Gefängnis-Frei-Karten. Straßen einer Gruppe mit Gebäuden sind ausgeschlossen. Eine Hypothek wandert ohne Aufschlag mit **[Annahme]**.
- Der Entwurf liegt nur im Handy des Anbietenden. Erst „Anbieten“ schickt ihn ab, dann sehen ihn alle am TV.
- 30 s zum Antworten, danach gilt er als abgelehnt. Beim Annehmen prüft der Server alles neu. Passt etwas nicht mehr, verfällt das Angebot mit Hinweis. Angebotene Grundstücke sind so lange gesperrt.

### 5.7 Schulden und Bankrott

- Reicht das Geld für Miete, Steuer, Karte oder Pflichtkaution nicht, beginnt `debt`. Konten sind nie negativ.
- Möglichkeiten: Häuser verkaufen, Hypotheken aufnehmen, handeln, dann „Begleichen“, oder „Bankrott erklären“ mit Rückfrage.
- **An einen Spieler:** Gebäude werden zu 50 % verkauft. Geld, Grundstücke samt Hypothek und Karten gehen an den Gläubiger.
- **An die Bank:** Grundstücke werden frei und hypothekenfrei, Karten kehren unter ihren Stapel zurück. Es folgt keine Auktion.
- Mehrere Schulden (Karte `each`) werden der Reihe nach abgewickelt, auch wenn der Schuldner nicht am Zug ist. Geht jemand bankrott, erhält der Gläubiger dieses Eintrags alles, seine weiteren Einträge verfallen **[Annahme]**.

### 5.8 Ende

- Bleibt eine Person übrig, gewinnt sie. Die anderen folgen in umgekehrter Reihenfolge ihres Ausscheidens.
- **„Partie auswerten“** (Host, am TV und am Handy mit Host-Rechten, mit Rückfrage) beendet jederzeit. Offene Auktionen und Angebote verfallen.
- **Gesamtvermögen** = Geld + Preis je Grundstück (mit Hypothek nur die Hälfte) + Baukosten − offene Schulden. Gleichstand teilt den Rang.
- **Rundenlimit:** Turbo wird nach 20 Runden automatisch ausgewertet, sofern nicht vorher jemand gewinnt. Klassik läuft bis zum letzten Spieler **[Entschieden 25.12.2026]**. Eine Runde ist vorbei, wenn alle Verbliebenen einmal am Zug waren. Der TV zeigt „Runde 7/20“ und kündigt die letzte an. Editionen ändern das über `rules.turboRoundLimit`.

### 5.9 Zustandsautomat

```text
setup ─begin─▶ intro (nur Turbo) ─▶ turn ─roll─▶ rolling ─▶ moving ─┬─ frei, Geld reicht ─▶ buy ─ablehnen─▶ auction ─┐
                 ▲                   ▲                              ├─ frei, zu wenig ──────────────────▶ auction ─┤
                 │                   │                              ├─ Karte ─▶ card ─▶ moving | notice ───────────┤
                 │                   │                              ├─ Miete/Steuer ─▶ notice ─┬───────────────────┤
                 │                   │                              │        zu wenig Geld ─▶ debt ────────────────┤
                 │                   └──────── Pasch ───────────────┼─────────────────────────────── manage ◀──────┘
                 └────────────────── nächster Spieler ◀─ end ───────┴─────────────────────────────────┘
turn | manage | debt ─offer─▶ trade ─Antwort oder Zeit─▶ zurück           letzter Spieler | evaluate | Rundenlimit ─▶ finished
```

| Phase | Frist | Läuft sie ab |
|---|---|---|
| `intro` | 6 s | weiter |
| `turn` (auch im Gefängnis) | 45 s | würfeln |
| `rolling` | 1,8 s | weiter |
| `moving` | je Feld 220 ms, zusammen höchstens 2,8 s; ins Gefängnis 1,4 s | abwickeln |
| `card` | 6 s, der Spieler kann früher „Weiter“ tippen | Effekt ausführen |
| `notice` (Zahlung zeigen) | 1,8 s | weiter |
| `buy` | 30 s | ablehnen → Auktion |
| `auction` | 12 s, je Gebot 6 s | Zuschlag |
| `trade` | 30 s | ablehnen |
| `manage` | 40 s | Zug beenden |
| `debt` | 90 s | Notverkauf, sonst Bankrott |

- Ein 100-ms-Takt zählt eine eigene Spielzeit, in der Pause steht sie. `notify()` nur bei echten Änderungen, die Clients rechnen Uhren aus `left` weiter.
- `step` steigt bei jedem Phasenwechsel. Zahlungen bucht der Server beim Eintritt in `notice`, nicht am Ende.
- `trade` merkt sich Phase und Restzeit, zu der es zurückkehrt. `debt` merkt sich, was danach kommt (`manage` oder nach der Pflichtkaution die Bewegung).

### 5.10 Randfälle

| Fall | Verhalten |
|---|---|
| Doppeltipp auf Bauen | Befehle nennen die **Zielstufe**, der zweite ist wirkungslos |
| Gebot trifft nach Zuschlag ein | `auction.n` passt nicht mehr, wird ignoriert |
| Niemand kann bieten | keine Auktion, das Feld bleibt frei |
| Karte zieht auf Los / über Los / auf Gefängnis | Gehalt genau einmal; `move` auf Feld 10 heißt nur zu Besuch |
| `nearest` steht schon auf einem passenden Feld | gemeint ist das nächste danach |
| Kartenstapel leer | Ablage neu mischen, gehaltene Frei-Karten fehlen darin. Bleibt nichts übrig, passiert nichts. |
| Mietempfänger im Gefängnis oder offline | bekommt Miete |
| Pasch, der ins Gefängnis oder in den Bankrott führt, und Pasch, der aus dem Gefängnis befreit | kein weiterer Wurf |
| Aktiver Spieler geht bankrott | Zug endet, Zähler für Pasch zurück |
| Letzte zwei, einer bankrott während fremder Schulden | sofort `finished` |
| `parkingPot` | Steuern und Kartenzahlungen an die Bank sammeln sich, wer auf Feld 20 landet, bekommt sie |

### 5.11 Ausfälle

- **TV weg:** Die Partie pausiert mit allen Fristen und läuft mit der Restzeit weiter (Muster `kniffel.ts`). Ebenso, wenn Menschen mitspielen und keiner von ihnen verbunden ist. Sonst spielten Bots und Autopilot allein zu Ende **[Annahme]**.
- **Spieler weg:** Nach 10 s Offline-Zeit übernimmt der Autopilot die anstehende Entscheidung, weitere folgen nach je 1,5 s. Kehrt die Person zurück, gehört ihr sofort die nächste, auch mitten in einer Phase mit voller Restzeit.
- Der Autopilot gibt nie freiwillig Geld aus: würfeln, nicht kaufen, bei Auktionen passen, Handel ablehnen, Zug beenden, Schulden über `nextRelief` tilgen. Dieselben Schritte gelten bei Zeitablauf, dort aber nur für diese eine Entscheidung.

## 6. Server, Protokoll, Bots

### 6.1 Dateien

| Datei | Inhalt |
|---|---|
| `src/shared/monopoly.ts` | Typen, Fristen, reine Regeln: `rentOf`, `canBuild`, `canSell`, `canMortgage`, `worth`, `raisable`, `nextRelief`, `tradeProblem`, `money(edition, n)`. Einzige Wertung für Server, Bot und Anzeige. |
| `src/server/monopoly/editions.ts`, `assets.ts` | laden, zusammenführen, prüfen; Assets auflisten |
| `src/server/monopoly/editions/classic.json` | Standardspiel |
| `src/server/monopoly/monopoly.ts` | Klasse `Monopoly`: Takt, Phasen, Eingaben, `dispose()` |
| `src/server/monopoly/bank.ts` | einzige Stelle, die Konten und Besitz ändert; Buchungen sind alles oder nichts |
| `src/server/monopoly/cards.ts` | Stapel mit Ablage, Effekte |
| `src/server/monopoly/view.ts` | einzige Projektion |
| `src/server/bots/games/monopoly.ts` | Bot-Adapter |

Konstruktor: `(roster: () => Person[], notify, online: (seat) => boolean, previous?, { rng, editions, assets })` mit `Person = { seat, name, character, bot }`. `rng` ist `cryptoRng` aus `tavern/rng.ts`, Tests geben `seeded(n)` und feste Editionen vor.

### 6.2 Aktionen

```ts
monopoly: (id: string, step: number, action: MonopolyAction) => void;   // ein Event, ClientEvents und gameEvents

type MonopolyAction =
  | { type: "setup"; edition: string; mode: "turbo" | "classic" }       // Host, setup
  | { type: "begin" } | { type: "evaluate" }                            // Host
  | { type: "token"; token: string }                                    // Handy, setup
  | { type: "roll" } | { type: "bail" } | { type: "pardon" }            // turn
  | { type: "buy" } | { type: "decline" }                               // buy
  | { type: "next" } | { type: "end" }                                  // card · manage
  | { type: "bid"; n: number; to: number } | { type: "pass"; n: number } // auction
  | { type: "build" | "sell"; tile: number; to: number }                // to = Zielstufe 0 … 5
  | { type: "mortgage" | "redeem"; tile: number }
  | { type: "offer"; to: number; give: Bundle; get: Bundle }
  | { type: "answer"; n: number; accept: boolean } | { type: "withdraw"; n: number }
  | { type: "pay" } | { type: "bankrupt" };                             // debt
type Bundle = { tiles: number[]; cash: number; pardons: number };
```

- Der Platz kommt aus der Sitzung, alles andere ist ungeprüft. Falsche Partie, Phase, Person oder Werte werden still ignoriert.
- `step` muss passen, **außer** bei `bid`, `pass`, `answer`, `withdraw`, `build`, `sell`, `mortgage`, `redeem` und `evaluate`. Sie nennen Nummer oder Zielzustand selbst und sind damit wiederholbar. Sonst gingen Tipps wartender Spieler verloren, sobald gleichzeitig die Phase wechselt.

### 6.3 Ansicht

```ts
export type MonopolyView = {
  id: string; step: number; paused: boolean;
  phase: "setup" | "intro" | "turn" | "rolling" | "moving" | "card" | "notice" | "buy" | "auction" | "trade" | "debt" | "manage" | "finished";
  setup: { edition: string; mode: "turbo" | "classic" };
  editions?: { id: string; title: string; note: string }[];             // nur setup
  tokens?: { id: string; name: string; cast?: true; image?: string; icon?: string; takenBy?: number; mine?: true }[]; // nur setup, nur bei Auswahl
  edition: PublicEdition;                                               // ohne Kartentexte
  assets?: AssetManifest;                                               // nur TV
  round: number; rounds?: number; lastRound?: boolean; actor?: number; doubles: number; again: boolean;
  dice?: [number, number] | null;                                       // rolling: am Handy null
  clock?: { left: number; total: number }; autopilot?: boolean;
  seats: { seat: number; name: string; character: number; online: boolean; token?: string; tile: number;
           cash: number; worth: number; pardons: number; jail?: number; out?: number }[];
  deeds: Record<number, { owner: number; level: number; mortgaged?: true }>;
  move?: { n: number; seat: number; from: number; to: number; kind: "walk" | "back" | "jail"; ms: number };
  card?: { n: number; deck: "chance" | "chest"; text: string; seat: number };
  auction?: { n: number; tile: number; price: number; leader?: number; active: number[]; passed: number[] };
  trade?: { n: number; from: number; to: number; give: Bundle; get: Bundle };
  debt?: { seat: number; to?: number; amount: number; reason: string };
  log: { n: number; kind: LogKind; seat: number; other?: number; tile?: number; amount?: number }[]; // letzte 8
  results?: { seat: number; rank: number; worth: number }[]; reason?: "last" | "evaluated" | "rounds";
  me?: { seat: number; spectator: boolean; can: Can };                  // nur Handy und Bots
};
type Can = { roll?: true; bail?: true; pardon?: true; buy?: true; decline?: true; next?: true; end?: true; pay?: true; bankrupt?: true;
             bids?: number[]; pass?: true; answer?: true; withdraw?: true; partners?: number[];
             build: number[]; sell: number[]; mortgage: number[]; redeem: number[]; tradable: number[] };
```

- `me.can` stammt aus denselben Funktionen wie die Serverprüfung. Das Handy blendet danach Knöpfe ein, der Bot wählt daraus.
- `edition` steht bewusst in jeder Ansicht, geschätzt 6–8 KB. Monopoly sendet nur bei Aktionen und nicht mit 20 Hz, ein eigener Abruf mit Ladezustand und Versionsabgleich lohnt sich nicht. Clients merken sich abgeleitete Dinge an `edition.rev`.
- TV-Overlays, Geldflüge und Klänge entstehen aus neuen `log`- und `n`-Einträgen, nie beim ersten Bild nach dem Verbinden.

### 6.4 Zero-Leak-Grenzen

| Geheim | Wo | Wann sichtbar |
|---|---|---|
| Reihenfolge beider Stapel und Ablagen | `#secret` in `Monopoly` | nie, nur die gezogene Karte ab `card` |
| nächster Wurf | existiert nicht: `rng` wird erst bei `roll` gefragt | TV ab `rolling` für die Animation, alle ab `moving` |
| Handelsentwurf | nur im React-Zustand des Handys | alle ab `offer` |
| Startspieler, Turbo-Lose | gezogen bei `begin` | sofort öffentlich |

Geld, Besitz und Frei-Karten sind wie am echten Tisch öffentlich. `view(0)` enthält ebenfalls nichts aus `#secret`, denn das Handy mit Host-Rechten bekommt daraus abgeleitete Daten. Bots sehen nur `view(seat)`, `monopoly` kommt nicht in `tvFields`.

### 6.5 Registrierung

| Stelle | Änderung |
|---|---|
| `shared/protocol.ts` | `monopoly?` in `View`, Event, `kind` in `start`, `OrderEvent` |
| `shared/gameCatalog.ts` | Eintrag hinter `kniffel`: Kategorie `coop-bluff`, 2–6, `supportsSpectators`, „30–90 Min.“ (Schätzung), Tags 3D/Brettspiel/Handel; `allGameKinds` |
| `server/lobby.ts` | `Room`, `gameFields`, beide Zweige in `view()`, `dispatch`, `start` (Prüfung, Abräumen, Zweig mit sofortigem `begin` bei Revanche), `leave` |
| `server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter |
| `server/desk.ts` | Setup mit Edition und Modus, `more`: „Partie auswerten“ mit Rückfrage, Endstand mit „Revanche“ |
| `client/main.tsx` | Routing auf `MonopolyGame`, ID-Kette für `GameMenu` |
| `client/music.ts` | Track `monopoly`, Zweig in `resolveMusic` (M2) |
| `.gitignore`, `.dockerignore` | siehe 3.1 |

`GameMenu.tsx`, `settings.ts`, `three/*`, `studio/Cast.ts` und `hunt/models.ts` bleiben unverändert. Neue Pakete kommen nicht dazu, `GLTFLoader` und `SkeletonUtils` stecken in `three/examples/jsm`.

### 6.6 Bot-Verhalten

`TurnAdapter` mit `cue`/`act`, je Denkzeit höchstens eine Aktion. **Reserve** = größerer Wert aus Gehalt und 60 % der teuersten Miete auf den nächsten zwölf Feldern.

| Lage | Entscheidung |
|---|---|
| kaufen | wenn danach die halbe Reserve bleibt, bei letzter Karte einer Gruppe auch darunter |
| bieten | bis Preis × 1,0; × 1,3 ab dem zweiten Feld der Gruppe, × 1,6 zum Vervollständigen, × 1,2 zum Blockieren. Nie unter die halbe Reserve, kleinster Schritt, zufällige Denkzeit |
| bauen | nur im eigenen Zug und oberhalb der Reserve, erst überall drei Häuser, teuerste Miete je Euro zuerst |
| ablösen | erst ab dreifacher Reserve, damit kein Hin und Her entsteht |
| Handel annehmen | wenn der eigene Wert mindestens 10 % steigt. Eine Gruppe vervollständigt er anderen nur im Tausch gegen eine eigene. |
| Handel anbieten | höchstens einmal je Runde: das letzte fehlende Feld gegen Geld oder ein entbehrliches Feld |
| Gefängnis | solange über 40 % der Felder frei sind: Karte, dann Kaution, sonst würfeln. Später bleibt er sitzen. |
| Schulden | `nextRelief` Schritt für Schritt: Hypothek außerhalb kompletter Gruppen, Häuser mit dem kleinsten Mietverlust, restliche Hypotheken, dann „Begleichen“. Reicht auch `raisable` nicht: Bankrott |

Jede Aktion verändert den Zustand oder beendet die Phase, und die Fristen aus 5.9 laufen auch für Bots. Damit gibt es keine Sackgasse.

## 7. TV

### 7.1 Brett und Bewegung

`src/client/monopoly/layout.ts` und `motion.ts` sind rein und ohne `three`. 3D und 2D-Brett lesen beide daraus.

- Feld 1 × 1,6, Ecke 1,6 × 1,6, Kantenlänge 12,2, Mitte 9 × 9. Los liegt vorn rechts, gezogen wird im Uhrzeigersinn.
- `tilePose(i)`: Seite `s = floor(i/10)`, `k = i % 10`, Punkt `(k ? 5 − k : 5,3 ; 5,3)` um `−s · 90°` um die Hochachse gedreht.
- Jedes Feld ist ein eigener, leicht abgesetzter Block (Höhe 0,08, Fuge 0,03). Feldflächen mit `toneMapped: false`, damit Texturfarben stimmen, und sie nehmen Schatten an.
- **Besitz:** 0,14 breiter Streifen in Platzfarbe an der Außenkante mit kleinem Figurenkopf, Farbe steht nie allein. **Hypothek:** Feld entsättigt, gekippte Plakette „Hypothek“ in Rot.
- **Mehrere Figuren:** feste Stellplätze für 1–6 (Mitte, nebeneinander, Dreieck, 2 × 2, 2 × 3). Ab vier Figuren Maßstab 0,24 statt 0,30. Wer zieht, kommt auf den freien Platz, die übrigen rücken in 0,2 s nach. Feld 10 hat getrennte Plätze für Insassen und Besuch.
- **Hüpfen:** je Feld ein Bogen (Höhe 0,45) mit Stauchen beim Landen, am Eckfeld Drehung um 90° während des Sprungs. Rückwärts mit Blick nach vorn. Ins Gefängnis: hoher Bogen quer über die Stadt, dann fallen die Gitter.

### 7.2 Würfel, Häuser, Karten

- **Würfel:** zwei Würfel mit Kantenlänge 0,55, elfenbeinfarben mit dunklen Augen, Vorbild `kniffel/Scene.ts`: feste Bahn mit zwei Aufprallen über den Würfelplatz, Endlage aus der Augenzahl. Keine Physik, das Ergebnis stimmt damit immer mit dem Server überein.
- **Gebäude:** wachsen in 0,35 s mit Überschwinger aus dem Boden, Staubring, beim Verkauf schrumpfen sie. Das Hotel ersetzt vier Häuser mit einer kurzen Drehung.
- **Karte:** hebt in 0,5 s vom Stapel ab, dreht sich zur Kamera und wächst. Dann blendet das 2D-Overlay mit dem scharfen Text darüber, zum Schluss legt sie sich unter den Stapel.

### 7.3 Kamera

`camera.ts` wählt rein aus der Ansicht ein Ziel, die Szene folgt mit kritisch gedämpfter Feder (Halbwertszeit ca. 0,35 s).

| Zustand | Wann | Bild |
|---|---|---|
| Overview | `turn`, `manage`, `trade`, `finished` | 3/4-Ansicht, ca. 50° Höhe, ganzes Brett zwischen den HUD-Spalten; nach 8 s Ruhe kaum merkliches Schwenken |
| Center | `rolling`, `card` | näher auf Würfelplatz bzw. Stapel |
| Follow | `moving` | hinter der Figur, blickt ein Feld voraus, dreht an Ecken höchstens 45° |
| Property | `buy`, `auction`, Bauen, `notice` | Feld in der unteren Bildmitte, das Overlay steht darüber |
| Jail | Gefängniszug | Ecke 10 |

Mindestens 1,2 s je Einstellung, damit die Kamera bei schnellen Botzügen nicht springt. `prefers-reduced-motion`: feste Übersicht, Figuren und Würfel springen ins Ziel, keine Kulissenbewegung.

### 7.4 HUD (1280 × 720)

In der Übersicht ist ein Feld nur rund 60 px breit, Feldtexte sind aus 3 m nicht lesbar. **Alles Spielwichtige steht deshalb im Overlay**, das Brett zeigt Farben, Symbole, Besitz und Häuser.

- **Spielerkarten:** drei links, drei rechts, je 212 × 128 px. `Avatar`, Name, `<BotTag seat />`, Kontostand (mindestens 28 px), Besitz-Pips je Farbgruppe (Rahmen = fehlt, gefüllt = im Besitz, Punkt = bebaut), Symbole für Gefängnis, offline, Autopilot. Aktiv: leuchtender Rahmen und Uhr. Ausgeschieden: grau.
- **Frei:** unten links 76 × 76 px für das Zahnrad von `GameMenu`. Die linke Spalte endet darüber.
- **Mitte oben:** Statuszeile „Ada würfelt noch einmal“, Runde, „Letzte Runde!“. Oben rechts klein „Partie auswerten“.
- **Overlays in der Mitte**, immer nur eines: Grundstückskarte mit Mietstaffel · Auktion mit Stand, führender Person, Uhr und Gebotsleiste · Kartentext · Handel in zwei Spalten · Schulden mit Fehlbetrag · Zahlung „Ada zahlt 120 € an Ben“. Schrift mindestens 24 px.
- **Geldbewegung:** Beträge fliegen als Zahl zwischen den Spielerkarten, der Kontostand zählt hoch oder runter.
- **Endstand:** Rangliste mit Vermögen, die Siegerfigur jubelt vor der Stadt, „Revanche“ und „Zur Spielauswahl“.
- **Ohne WebGL:** `Plan.tsx` zeichnet dasselbe Brett als 11 × 11-CSS-Raster mit `Avatar`-Köpfen, Besitzstreifen und Häusern, Würfel und Karten in der Mitte. HUD und Overlays sind dieselben, alles bleibt spielbar.

### 7.5 Client-Dateien

| Datei | Inhalt |
|---|---|
| `MonopolyGame.tsx` | Einstieg, routet Setup, TV, Handy |
| `Setup.tsx`, `Screen.tsx`, `Hud.tsx`, `Dialogs.tsx`, `Plan.tsx` | TV |
| `Pad.tsx`, `pad/Turn.tsx`, `pad/Estate.tsx`, `pad/Trade.tsx` | Handy |
| `layout.ts`, `motion.ts`, `camera.ts`, `cues.ts` | reine Funktionen |
| `sound.ts`, `monopoly.css` | Ton, Stile (alles unter `.monopoly`) |
| `scene/` `scene.ts`, `board.ts`, `dice.ts`, `cards.ts`, `buildings.ts`, `tokens.ts`, `standee.ts`, `models.ts`, `resources.ts` | 3D, geladen über `useScene`, Schleife über `startLoop` |
| `themes/` `types.ts`, `registry.ts`, `classic-city.theme.ts`, `classic-city/` | Schicht C |

Nur `scene/` und `themes/` importieren `three`. Vorphase, Endstand und Kopfzeile nutzen die Bausteine aus `src/client/show/`.

## 8. Ton (nur TV, ab M2)

- `cues.ts` leitet Klänge rein aus zwei aufeinanderfolgenden Host-Ansichten ab, `sound.ts` spielt sie über `output(ctx)`. Eigener `AudioContext`, Start nach Klick oder wenn `gestured()` gilt, `dispose()` schließt ihn.
- Prozedural: Würfelpoltern, Hüpfer (Tonhöhe steigt je Feld), Kasse beim Kauf, Münzen bei Miete, Hammer beim Bau, Karte, Gitter, Auktionsglocke mit Zuschlag, Handschlag, Bankrott, Fanfare.
- **Eigene Effekte:** einmal laden, `decodeAudioData`, höchstens 10 s. Scheitert eine Datei, spielt der prozedurale Klang.
- **Musik:** neuer Track `monopoly` in `music.ts`. `calm` in Setup, Handel und Endstand, `normal` im Spiel, `rush` in Auktion und Schulden, in der Pause inaktiv.
- **Eigene Musik:** `<audio loop>` über `createMediaElementSource` an `musicOutput(ctx)`, also ohne die ganze Datei zu dekodieren. `music.ts` bekommt dafür `takeover(track | null)`: Erst wenn die Datei wirklich läuft, schweigt der prozedurale Loop. Bei Fehler oder `dispose()` kommt er zurück. `resolveMusic` bleibt eine reine Funktion der Ansicht.

## 9. Handy (reines 2D)

`height: calc(100dvh - var(--remote, 0px))`, `touch-action: none`, Safe Areas, Kontextmenü aus, **kein Scrollen**. Muss ab 375 × 600 passen. Querformat: Aktion links, Reiter rechts.

1. **Kopfzeile:** Figur, Name, Geld, Uhr.
2. **Aktionsfläche** (obere Hälfte), je nach `me.can`:

| Lage | Inhalt |
|---|---|
| am Zug | großer Knopf „Würfeln“, bei Pasch „Noch einmal würfeln“ |
| Gefängnis | „Würfeln (Versuch 2 von 3)“, „Kaution · 50 €“, „Karte einsetzen“ |
| Kauf | Grundstückskarte, „Kaufen · 200 €“, „Versteigern“ |
| Auktion | Stand, wer führt, `+10` `+50` `+100` mit dem Zielbetrag darunter, „Passen“ |
| Handel | beide Seiten im Vergleich, „Annehmen“, „Ablehnen“ |
| Schulden | Fehlbetrag, Vorschlag „Als Nächstes: Hypothek auf Kiesweg · +30 €“, „Begleichen“, „Bankrott“ mit Rückfrage |
| nach dem Zug | „Zug beenden“ |
| wartend | wer dran ist und was gerade passiert |

3. **Reiter** Zug · Mein Besitz · Handel. Verlangt das Spiel eine Antwort (Auktion, Angebot, Schulden), springt das Handy auf „Zug“ und vibriert kurz, falls unterstützt. Ein begonnener Handelsentwurf bleibt dabei erhalten.

- **Mein Besitz:** zehn Kacheln (acht Farbgruppen, Bahnhöfe, Werke) im 2 × 5-Raster mit Anzahl und Stufe. Antippen öffnet die Gruppe mit bis zu vier Grundstücken, je Zeile Knöpfe mit Betrag: `Haus +`, `Haus −`, `Hypothek`, `Ablösen`. Ein Tipp genügt, gesperrte Knöpfe nennen den Grund („Erst Ahornweg ausbauen“).
- **Handel:** Mitspieler als Chips, darunter Umschalter „Du gibst“ / „Du bekommst“. Grundstücke als farbige Chips (mindestens 44 px hoch), Geld mit −/+ in den Stufen aus `bidSteps`, Frei-Karte als Schalter. Zusammenfassung und „Anbieten“ stehen fest unten.
- **Zuschauer und Ausgeschiedene:** Spielerliste mit Geld und Vermögen, Antippen zeigt den Besitz, dazu die letzten Ereignisse.
- Knöpfe reagieren auf `onPointerDown` plus `onClick` mit `e.detail === 0`. Ohne Verbindung ist alles gesperrt, mit Hinweis.

## 10. Meilensteine und Prüfungen

**M1 – spielbarer Kern**
- Editions-Loader mit `extends`, Prüfung, `classic.json`; `shared/monopoly.ts`; Engine mit Würfeln, Pasch, Kauf, Miete, Gefängnis, Steuern, Karten, Sieg, „Partie auswerten“
- Registrierung nach 6.5 samt `desk.ts`, einfacher Bot (würfeln, kaufen, Gefängnis, Zug beenden), nötige Einträge in den zentralen Tests
- `MonopolyThemePlugin`, Registry, einfache `classic-city`, Brett mit Feldtexturen, `Cast.ts`-Figuren mit Beinen und Sockelring, Würfel, Übersicht und Follow, `dispose()`; Handy mit Aktionsfläche
- Vorläufig: Abgelehnte Felder bleiben frei, wer nicht zahlen kann, ist sofort bankrott, im Setup ist nur „Klassik“ wählbar, Ausfall des TV pausiert schon.

**Stand M1 (25.12.2026):** umgesetzt, geprüft nur mit `npm run typecheck`. Tests, Build und Browser sind nicht gelaufen. Abweichungen und Ergänzungen:
- Turbo ist schon wählbar, Standard bleibt bis M2 Klassik. Turbo heißt in M1 nur: Auswertung nach `turboRoundLimit` Runden, noch ohne geschenkte Straßen und `intro`.
- `assets.ts` gibt es bereits: Der TV bekommt die Dateiliste, der Client lädt eigene Bilder, Modelle, Figuren und Töne aber erst ab M2/M3.
- Kartentexte kennen die Platzhalter `{amount}`, `{house}`, `{hotel}` und `{tile}`. So passen Beträge und Feldnamen auch in Editionen, die nur Währung oder Namen ändern.
- `level` (Häuser, Hotel) ist in Miete, Vermögen und Reparaturkarten schon eingerechnet, gebaut wird ab M2.
- Kamera: Übersicht und Follow. Ohne WebGL bleibt das HUD spielbar, das 2D-Brett folgt in M3. Kein eigener Ton, der Lobby-Track läuft weiter.

**M2 – vollständige Regeln**
- Auktion, Bauen mit 3D-Häusern, Rückbau, Hypothek, Handel, Schulden und Bankrott, Turbo mit Rundenlimit als neuer Standard
- alle drei Reiter am Handy, vollständige Bot-Taktik, Ton und Musik samt eigenen Audiodateien (`assets.ts` entsteht hier)

**Stand M2 (25.12.2026):** umgesetzt, geprüft nur mit `npm run typecheck`. Tests, Build und Browser sind nicht gelaufen, `tests/music.test.ts` ist nur im Code ergänzt. Abweichungen und Ergänzungen:
- `rules.turboStartingProperties` (0–4) ersetzt den früheren Namen `turboDeal`.
- Neu in der Ansicht: `notice` nennt das Ereignis, das die Phase zeigt. `log` kann schon weiter sein, weil andere nebenbei bauen. Gebaute Häuser und Hypotheken stehen am TV als kurze Zeile unter der Runde.
- Ein Handel endet immer mit einer kurzen `notice` (perfekt, abgelehnt, zurückgezogen, hinfällig) und kehrt dann mit alter Restzeit zurück. Handeln kann man nur mit Verbundenen. Wer Schulden hat, darf kein Geld weggeben.
- In der Auktion bleibt im Rennen, wer das nächste Gebot mit Rückbau oder Hypotheken noch aufbringen könnte. Die Knöpfe zeigen nur, was das Bargeld hergibt.
- Bots bieten weit unter ihrer Grenze in großen Schritten, damit Auktionen kurz bleiben, und fragen nach demselben Feld höchstens alle vier Runden.
- `tradable` steht nicht in `me.can`, Handy, Server und Bot rechnen es mit derselben Funktion aus `shared/monopoly.ts`.
- Eigene Töne und Musik (`audio/*`) werden geladen. `bid`, Zuschlag und Geldeingang bleiben immer prozedural. Eigene Bilder, Modelle und Figuren folgen in M3.
- Offen bis M4: Der Autopilot nach 10 s Offline-Zeit. Bis dahin entscheidet bei Getrennten der Ablauf der Phasenfrist.

**M3 – Anpassung und Schliff**
- `GLTFLoader` mit `Box3`, Standees, Figurenwahl, eigene Texturen und Modelle, Ersatzkette
- lebendige Mittelstadt, drei Lichtstimmungen, Kamera, Karten-Flip, Reduced Motion, 2D-Brett, Querformat, Zuschaueransicht
- **`docs/monopoly-customization.md`**, höchstens zwei Seiten: 20-Zeilen-JSON, Ordnerbaum mit Größenangaben, Theme in einer Datei Schritt für Schritt, häufige Fehlermeldungen. Als Beweis entsteht das Beispiel daraus einmal lokal und wird nicht eingecheckt.

**Stand M3 (25.12.2026):** umgesetzt, geprüft nur mit `npm run typecheck`. Tests, Build und Browser sind nicht gelaufen, Bildwirkung, Bildrate, freier Blick auf die hintere Reihe und `window.__couch3d` sind also noch ungesehen. Abweichungen und Ergänzungen:
- `Seat.token` fehlt bei der eigenen Figur, statt immer gesetzt zu sein. Die Wahl läuft über die Aktion `{ type: "token" }` vom Handy, eine Revanche mit derselben Edition behält sie.
- `assets.ts` prüft bei `.gltf` auch die Nachbardateien (`.bin`, Bilder). Fehlt eine, entfällt das Modell mit Meldung, sonst gäbe es doch eine 404.
- Der Kopf auf den Besitzstreifen ist immer die Lobby-Figur der Person, auch wenn sie mit einem Modell oder Aufsteller spielt.
- Kamera: zusätzliche Einstellung `finale` mit Siegerpodest auf dem Würfelplatz. Feld- und Ereignis-Overlays liegen am 3D-Brett oben, das Feld darunter; bei reduzierter Bewegung wieder in der Mitte.
- Die gezogene 3D-Karte hebt ab und dreht sich, danach blendet der gestochen scharfe Text darüber ein.
- `diorama.glb` ersetzt die ganze Stadt. Würfelplatz und Kartenstapel frei zu halten, ist Sache des Modells.
- Handy: `pad/Figures.tsx` (Figurenwahl) und `pad/Watch.tsx` (Zuschauer und Bankrotte, folgt ohne Auswahl der Person am Zug). Bei Kauf, Auktion, Handel und Schulden rücken die Mitspieler in eine Zeile.
- Das Theme-Beispiel aus `docs/monopoly-customization.md` lief durch die Typprüfung, das JSON-Beispiel wurde noch nicht geladen.

**M4 – Robustheit**
- Pause, Autopilot für Zug, Auktion, Handel und Schulden, nahtlose Rückkehr
- `tests/monopoly.test.ts`, README-Abschnitt, Absatz in `CLAUDE.md`

**Stand M4 (25.12.2026):** umgesetzt. `npm run typecheck`, `npm run build` und die sechs Testdateien aus der Tabelle unten sind einmal gelaufen, alle 105 Tests bestanden. Das JSON-Beispiel und der Figuren-Block aus `docs/monopoly-customization.md` werden im Test aus der Anleitung gelesen und geladen. Nicht geprüft sind Bild, Ton, Bedienung und `window.__couch3d` im Browser, echte Handys und die volle Suite. Abweichungen und Ergänzungen:
- Statt `autopilot` für die ganze Partie steht `auto` an jedem Platz (`Seat.auto`), weil mehrere zugleich getrennt sein können. TV-Karte und Statuszeile zeigen „Autopilot“.
- Der Autopilot (`cover` in `monopoly.ts`) nutzt dieselben Fortsetzungen wie der Fristablauf. Schulden tilgt er Schritt für Schritt über `relieve`, der Fristablauf erledigt dieselben Schritte auf einmal.
- Die Pause ohne verbundene Menschen zählt nur, wer noch im Spiel ist: Bankrotte und Zuschauer halten nichts an. „Partie auswerten“ geht auch in der Pause.
- Die zentralen Tests waren schon seit M1 und M2 aktuell und blieben unverändert.

| Wann | Befehle |
|---|---|
| nach M1, M2, M3 | nur `npm run typecheck` |
| einmal am Ende von M4 | `npm run typecheck` · `npm run build` · `node --test tests/monopoly.test.ts tests/leave.test.ts tests/catalog.test.ts tests/music.test.ts tests/bots.test.ts tests/remote.test.ts` |

Kein Browser-Skript, keine Massensimulation, kein Fuzzing, kein Vitest. Die volle Suite vor dem Merge aus `AGENTS.md` bleibt davon unberührt.

**`tests/monopoly.test.ts`** (`node:test`, `seeded`, `t.mock.timers`):
1. Editionen: `classic` ist gültig, `extends` ändert nur Genanntes, Typwechsel und `null`, Kreis und falscher Pfad werden mit Meldung übersprungen, leeres Asset-Manifest ohne Ordner, Figuren-Vorgabe `cast`.
2. Rechnen: Mieten (Gruppe, Häuser, Bahnhof, Werk, Hypothek), gleichmäßiges Bauen, Rückbau, Ablösen mit 10 %, Vermögen.
3. Auktion: gleichzeitige Gebote, Bargeldgrenze, Passen, ohne Gebot. Handel: Annahme, gesperrte Gruppe, veraltetes Angebot.
4. Gefängnis: dritter Pasch, drei Versuche, Karte. Bankrott an Spieler und an die Bank, Schuldenfolge, Sieg, automatische Auswertung nach `turboRoundLimit`.
5. Ausfälle: TV-Pause hält die Restzeit, Autopilot nach 10 s, Rückkehr übernimmt sofort.
6. Zero-Leak: Kein JSON von `view(0…n)` enthält Kartentexte außer der gezogenen; Handys sehen in `rolling` keine Augen.

**Zentrale Tests:**

| Datei | Änderung |
|---|---|
| `leave.test.ts` | `"monopoly"` in `fields`, `["monopoly", 2]` in `kinds` |
| `music.test.ts` | Track in der erwarteten Liste |
| `bots.test.ts` | ein Eintrag in `cases`, vorgeschrieben für jeden registrierten Adapter. `host` startet und ruft ab Runde 8 `evaluate`, damit der Durchlauf sicher endet. |
| `catalog.test.ts`, `remote.test.ts` | keine Änderung, sie gehen den Katalog selbst durch. `remote.test.ts` verlangt deshalb den Eintrag in `desk.ts` schon ab M1. |

Weil bis M4 nur die Typprüfung läuft, fallen Regelfehler erst dann auf. Nach jedem Meilenstein lohnt sich darum eine kurze Partie am echten TV mit Bots, besonders ein Blick auf 1280 × 720, 390 × 844 und den Eintrag in `window.__couch3d`.

## 11. Entschieden (25.12.2026)

1. **Rundenlimit:** Turbo wird nach 20 Runden automatisch ausgewertet, Klassik läuft bis zum letzten Spieler (5.8). „Partie auswerten“ gibt es in beiden Modi.
2. **Feldnamen:** `classic.json` nutzt die eigenen Namen aus 2.6. Andere Namen gehören in eine private `*.local.json`.
3. **Gebäudevorrat:** unbegrenzt, ohne Versteigerung knapper Häuser (5.4).

Ebenfalls bestätigt: Dateiliste statt 404 (3.1), eigenes `disposeModel` bei unverändertem `three/dispose.ts` (3.5), Spielwichtiges im 2D-Overlay (7.4), Eintrag in `desk.ts` ab M1 (6.5).
