# Spec: „UNO“ – 3D-Kartentisch mit austauschbaren Editionen und Themes

Stand: 26.12.2026 · Status: M1 bis M4 umgesetzt, Browser und echte Geräte sind nicht geprüft (Stand siehe Abschnitt 7) · intern `kind: "uno"`, Raumfeld `room.uno`, Wurzelklasse `.uno`, CSS-Präfix `un-`

2–8 Personen spielen eine schnelle Runde UNO: 3D-Tisch am TV, die eigenen Karten als reines 2D am Handy.
Karten, Farben, Regeln, Figuren, Bilder, Modelle, Töne und ganze 3D-Welten lassen sich später austauschen, **ohne Engine, Regeln, Protokoll oder Controller anzufassen**.
Festlegungen, die der Auftrag offenließ, sind mit **[Annahme]** markiert. Maße und Zeiten sind gerechnet, noch nicht am Bildschirm gesehen.

**Nicht enthalten:** mehrere Runden mit Punkteziel, Anzweifeln der `+4`, Teams, eigene Effekte per JSON jenseits der Bausteine aus 1.3, Editor-Oberfläche, Theme-Vorschau im Setup.

**Vorbild:** Monopoly (`docs/monopoly-spec.md`) liegt schon auf `main` und löst dieselbe Aufgabe. UNO übernimmt dessen Muster für Editionen, Dateiliste und Themes und beschreibt hier vor allem, was anders ist.

### Abweichungen vom Auftrag, die der Code erzwingt

| Auftrag | Befund | Lösung |
|---|---|---|
| Zuschauer ab Platz 9 | `lobby.ts` lässt höchstens acht Spieler in den Raum | Zuschauer sind alle, die nach dem Start beitreten oder beim Start offline waren |
| Dateiliste nur an den TV | Handys zeigen dieselben Karten | Kartenbilder gehen auch an die Handys, alles Übrige nur an den TV |
| `renderCardFace` im 3D-Plugin | Handys laden kein `three` | Kartenzeichnung liegt in einer eigenen Datei ohne `three`, das Plugin bindet sie ein (2.2) |
| Platzfarben wie überall | Plätze 1–4 haben fast genau Blau, Rot, Grün, Gelb der Karten | Platzfarbe nur an Sitz und `Avatar`-Rand, „am Zug“ ist weiß-gold, die Spielfarbe steht immer mit Symbol und Name |

## 1. Schicht A: Editionen

### 1.1 Laden

`src/server/uno/editions.ts`, Ablauf wie `monopoly/editions.ts`:

1. Alle `*.json` und `*.local.json` in `src/server/uno/editions/` lesen. `id` = Dateiname, Muster `^[a-z0-9][a-z0-9-]{0,31}$`, `local` ist verboten.
2. `extends` auflösen (höchstens vier Ebenen, Kreise werden erkannt), zusammenführen, prüfen, Vorgaben einsetzen, einfrieren. Die Engine kennt nur das fertige `Edition`-Objekt.
3. `classic.json` muss gültig sein, sonst startet der Server nicht. Jede andere fehlerhafte Datei wird mit Meldung übersprungen. Bei doppelter ID gewinnt die Datei ohne `.local`.

Gelesen wird beim Serverstart und bei jedem Öffnen des Setups. Neue Editionen erscheinen also ohne Neustart. Eine laufende Partie behält ihr Objekt.

### 1.2 Schema

```ts
// src/shared/uno.ts, Eingabeform der JSON-Datei. Mit "extends" ist alles außer id optional.
type EditionFile = {
  id: string;
  extends?: string;
  name: string;                                    // höchstens 24 Zeichen
  subtitle?: string;                               // eine Zeile im Setup, höchstens 60 Zeichen
  labels?: Partial<Labels>;
  colors: Record<ColorId, { name: string; hex: Hex; symbol?: string }>; // genau vier
  cards: Record<string, CardDef | null>;           // Standardkarten, in Erweiterungen nur bekannte IDs
  customCards?: Record<string, CardDef | null>;    // zusätzliche Karten, nur neue IDs
  rules?: Partial<Rules> & { classic?: Partial<Rules>; chaos?: Partial<Rules> };
  tokens?: "cast" | TokenSetup;                    // Vorgabe "cast"
  table?: Slots<"felt" | "rim" | "logo">;
  models?: Slots<"table" | "room" | "prop">;
  audio?: Slots<"music" | Sfx>;
  theme?: { plugin?: string; palette?: Partial<Palette>; lighting?: "day" | "sunset" | "night"; tableStyle?: "felt" | "wood" | "dark" };
};
type ColorId = "red" | "yellow" | "green" | "blue";                // feste IDs, Name und Farbe sind frei
type Slots<K extends string> = Partial<Record<K, string | null>>;  // Dateiname statt der Konvention, null schaltet Geerbtes ab
type Sfx = "play" | "draw" | "skip" | "reverse" | "plus2" | "plus4" | "wild" | "swap" | "jump" | "uno" | "catch" | "win";
type Palette = Record<"room" | "felt" | "rim" | "accent" | "cardBack" | "ink", Hex>;

type CardDef = {
  name?: string;                                   // höchstens 20 Zeichen, bei Standardkarten aus labels
  symbol?: string;                                 // großes Zeichen auf der Karte ("7", "🍕"), sonst Icon des Effekts
  color?: "each" | "wild" | ColorId;               // Vorgabe "each": in jeder der vier Farben
  count: number;                                   // bei "each" je Farbe, sonst insgesamt; 0–20
  effects?: Effect[];                              // höchstens drei, jede Art einmal
  points?: number;                                 // 0–99, sonst Ziffernwert, 20 mit Effekt, 50 bei "wild"
  flavorText?: string;                             // höchstens 60 Zeichen, erscheint im Banner, ohne Regelwirkung
};

type Rules = {
  stacking: boolean; jumpIn: boolean; sevenSwap: boolean; zeroRotate: boolean; // siehe 3.1
  drawUntilPlayable: boolean;                      // Vorgabe false
  unoPenalty: number;                              // 0–10, Vorgabe 2
  startingHand: number;                            // 3–10, Vorgabe 7
};

type TokenSetup = {
  assign?: "choose" | "seat";                      // Vorgabe "choose": am Handy vor dem Start wählbar
  list: ({ id: string; name: string } & (
    | { type: "cast" }                             // die eigene couch-console-Figur
    | { type: "glb"; file: string; height?: number; yaw?: number /* Grad */; icon?: string }
    | { type: "standee"; file: string; height?: number }
  ))[];
};
```

`Labels` (je höchstens 16 Zeichen) mit Vorgaben: `uno` „UNO!“, `catch` „Erwischt!“, `skip` „Aussetzen“, `reverse` „Richtungswechsel“, `wild` „Farbwahl“, `pile` „Nachziehstapel“, `draw` „Ziehen“, `jump` „Zwischenwerfen“, `swap` „Handtausch“, `rotate` „Kartenkarussell“.
Die Namen der Standardkarten `skip`, `reverse` und `wild` kommen aus `labels`. Wer dort umbenennt, ändert Karte, Banner und Handy zugleich. Sätze verwenden diese Wörter nur im Nominativ.

**Regeln zusammensetzen:** Vorgabe des Modus ← `rules` ← `rules.classic` bzw. `rules.chaos`. Eine Edition kann also beide Modi oder nur einen ändern. Der Setup-Text entsteht aus dem Ergebnis und stimmt deshalb immer.

### 1.3 Effekt-Bausteine

| Baustein | Wirkung |
|---|---|
| `{ "type": "draw", "amount": 2 }` | Die nächste Person zieht 1–10 Karten und setzt aus. Zählt beim Stapeln mit. |
| `{ "type": "skip", "count": 1 }` | 1–3 Personen setzen aus, `count` ist optional |
| `{ "type": "reverse" }` | dreht die Richtung, zu zweit wie Aussetzen |
| `{ "type": "wild" }` | Farbe wählen; Pflicht bei `color: "wild"` und nur dort erlaubt |
| `{ "type": "swapHand" }` | Hand mit einer gewählten Person tauschen |
| `{ "type": "rotateHands" }` | alle Hände wandern in Spielrichtung weiter |
| `{ "type": "discardColor" }` | legt alle eigenen Karten der Farbe dieser Karte mit ab; nicht bei `wild` |
| `{ "type": "targetDraw", "amount": 2 }` | eine gewählte Person zieht 1–10 Karten, setzt aber nicht aus |

Die Reihenfolge in der Liste ist egal. Der Server wertet immer so aus: `discardColor` → Siegprüfung → `reverse` → `wild` → Zielwahl (`swapHand`, `targetDraw`, dieselbe Person für beide) → `rotateHands` → `draw`, `skip`. `swapHand` und `rotateHands` schließen sich aus.

### 1.4 Zusammenführen und prüfen

Objekte werden feldweise ergänzt, Listen und Einzelwerte ersetzt, `null` entfernt Geerbtes. `effects` ist eine Liste, wird also ganz ersetzt.

`editionProblems(edition): { path, text, fatal }[]` ist rein und ohne Dateizugriff. Meldungen nennen Datei und Pfad:

```text
UNO-Edition wg.local.json übersprungen:
  colors.red.hex: muss eine Farbe wie #e5383b sein
  customCards.pizza.effects.0.amount: muss eine ganze Zahl von 1 bis 10 sein
UNO-Edition wg.local.json, Hinweis: labels.unno ist unbekannt und wird ignoriert
```

| Bereich | Bedingung |
|---|---|
| Farben | genau `red`, `yellow`, `green`, `blue`, Hex `#rrggbb`; sehr ähnliche Farben ergeben einen Hinweis |
| Karten | IDs `^[a-z0-9][a-z0-9-]{0,31}$`; `customCards` darf keine Standard-ID verwenden, `cards` keine unbekannte |
| Deck | höchstens 240 Karten, mindestens 8 × `startingHand` + 20, davon mindestens 10 farbige ohne Effekt |
| Effekte | bekannte Art, vollständige Felder, erlaubte Kombination (1.3) |
| Figuren | Liste mit 1–24 Einträgen, IDs eindeutig, `height` 0,5–1,5 |
| Dateien | nur Dateiname ohne Pfad, passende Endung; eine fehlende Datei ist nur ein Hinweis |

Ein unbekanntes `theme.plugin` erkennt erst der TV. Er nimmt dann `classic-table` und warnt in der Konsole.

### 1.5 Beispiel

`src/server/uno/editions/wg.local.json`, vollständig:

```json
{
  "id": "wg",
  "extends": "classic",
  "name": "WG-Edition",
  "subtitle": "Wer verliert, spült",
  "labels": { "uno": "FEIERABEND!", "skip": "Klopause" },
  "colors": { "green": { "name": "Schimmel", "hex": "#5f9e3a", "symbol": "🧀" } },
  "cards": { "skip": { "symbol": "🚽" } },
  "customCards": {
    "pizza": {
      "name": "Pizza für alle",
      "symbol": "🍕",
      "count": 1,
      "effects": [{ "type": "discardColor" }],
      "flavorText": "Alles muss weg!"
    },
    "petze": {
      "name": "Petze",
      "symbol": "👉",
      "color": "wild",
      "count": 2,
      "effects": [{ "type": "wild" }, { "type": "targetDraw", "amount": 3 }]
    }
  },
  "rules": { "unoPenalty": 3, "chaos": { "zeroRotate": false } },
  "tokens": { "list": [
    { "id": "ich", "name": "Eigene Figur", "type": "cast" },
    { "id": "toaster", "name": "Toaster", "type": "glb", "file": "toaster.glb", "icon": "🍞" },
    { "id": "katze", "name": "Mimi", "type": "standee", "file": "mimi.png" }
  ] },
  "theme": { "lighting": "night", "tableStyle": "wood", "palette": { "accent": "#ff8a4c" } }
}
```

### 1.6 `classic.json`

| ID | Farbe | Anzahl | Effekte | Punkte |
|---|---|---|---|---|
| `0` | jede | 1 je Farbe = 4 | – | 0 |
| `1` … `9` | jede | 2 je Farbe = 72 | – | Ziffer |
| `skip` | jede | 2 je Farbe = 8 | `skip` | 20 |
| `reverse` | jede | 2 je Farbe = 8 | `reverse` | 20 |
| `draw2` | jede | 2 je Farbe = 8 | `draw` 2 | 20 |
| `wild` | `wild` | 4 | `wild` | 50 |
| `wild4` | `wild` | 4 | `wild`, `draw` 4 | 50 |

Zusammen 108. Farben mit Symbolen für Farbenblinde: Rot ▲ `#e5383b`, Gelb ● `#f7b801`, Grün ■ `#2f9e44`, Blau ◆ `#1c7ed6`.
Kartenrücken und Vorderseiten sind eine eigene Zeichnung, ohne Original-Logo oder nachgebaute Originalgrafik.

## 2. Schicht B und C: Assets und Themes

### 2.1 Asset-Ordner

```text
public/assets/uno/
  <id>/                 eingecheckt
  local/<id>/           von Git und Docker-Image ausgeschlossen
    cards/   back.png  red_7.png  blue_skip.png  wild4.png  pizza.png …
    table/   felt.png  rim.png  logo.png
    tokens/  beliebige .glb .gltf .png .webp
    models/  table.glb  room.glb  prop.glb
    audio/   music.mp3  play  draw  skip  reverse  plus2  plus4  wild  swap  jump  uno  catch  win
```

- Je Slot gilt der erste Treffer: `local/<id>` → `<id>` → `local/<Eltern>` → `<Eltern>` → … → prozeduraler Ersatz.
- Bilder `.png`, `.webp`, `.jpg`; Modelle `.glb`, `.gltf`; Töne `.mp3`, `.ogg`, `.wav`; je Datei höchstens 25 MB. Groß- und Kleinschreibung ist beim Suchen egal, geliefert wird der echte Name.
- **Kein 404 per Konstruktion:** `src/server/uno/assets.ts` listet nur `dist/assets/uno`, also genau das, was Express ausliefert. Bei `.gltf` prüft es auch die Nachbardateien. Der Client lädt nur, was in der Liste steht.
- Neue Dateien gelten erst nach `npm start`, weil Vite `public/` beim Build nach `dist/` kopiert. JSON-Dateien wirken sofort.
- Alles unter `public/` kann jeder abrufen, der den Server erreicht. Das steht auch in der Anleitung.

**Kartenbilder** (empfohlen 512 × 768 px):

| Datei | Wirkung |
|---|---|
| `<farbe>_<kartenId>` | ersetzt die ganze Vorderseite dieser einen Karte |
| `<kartenId>` bei `wild`-Karten | ersetzt die ganze Vorderseite |
| `<kartenId>` bei farbigen Karten | nur das Motiv in der Mitte; Farbe, Ecken und Symbol bleiben gezeichnet, sonst wäre die Farbe nicht zu erkennen |
| `back` | Kartenrücken |

Fehlende Karten werden gezeichnet, beides mischt sich also beliebig.

```ts
type AssetManifest = {
  cards: Record<string, string>;                                    // "back", "red_7", "pizza" → URL, auch fürs Handy
  table: Partial<Record<"felt" | "rim" | "logo", string>>;          // ab hier nur TV
  models: Partial<Record<"table" | "room" | "prop", string>>;
  tokens: Record<string, string>;
  audio: Partial<Record<"music" | Sfx, string>>;
};
```

### 2.2 `UnoThemePlugin`

```ts
// src/client/uno/themes/types.ts
export interface UnoThemePlugin {
  readonly id: string;
  buildEnvironment(ctx: ThemeContext): ThemePart & { sun?: DirectionalLight }; // Raum, Himmel, Licht, Nebel, Tone Mapping
  buildTable(ctx: ThemeContext): ThemePart & { anchors?: Partial<TableAnchors> }; // Tisch, Rand, Logo, Hocker, Deko
  renderCardFace(canvas: HTMLCanvasElement, card: CardFace, edition: PublicEdition): void;
  renderCardBack(canvas: HTMLCanvasElement, edition: PublicEdition): void;
  buildDirectionRing(ctx: ThemeContext): ThemePart;                  // liest direction, color und flash aus dem State
  onCardEffect(kind: EffectKind, ctx: EffectContext): (ThemePart & { seconds: number }) | void;
  dispose(): void;                                                   // alles, was nicht über ctx.own lief
}
export type ThemePart = { root: Object3D; update?(dt: number, state: ThemeState): void };
export type ThemeContext = {
  renderer: WebGLRenderer; scene: Scene; kit: Kit;                   // kit() aus hunt/models.ts
  edition: PublicEdition; palette: Palette; lighting: Lighting; tableStyle: TableStyle;
  images: { felt?: Texture; rim?: Texture; logo?: Texture };
  models: { table?: Object3D; room?: Object3D; prop?: Object3D };    // fertig auf Maß, das Theme hängt sie ein
  seats: { seat: number; color: string }[]; layout: typeof layout;   // Maße, siehe 5.1
  own<R extends { dispose(): void }>(resource: R): R;                // wird beim Abbau automatisch freigegeben
};
export type Anchor = { x: number; y: number; z: number; yaw: number };
export type TableAnchors = { seats(count: number): Anchor[]; pile: Anchor; discard: Anchor };
export type ThemeState = {
  t: number; moving: boolean; phase: UnoPhase; direction: 1 | -1; color?: { id: ColorId; hex: string };
  flash: number;                                                     // 1 → 0 nach Farb- oder Richtungswechsel
  penalty: number; actor?: number; party: boolean;
};
export type EffectKind = "plus2" | "plus4" | "skip" | "reverse" | "wild" | "swap" | "rotate" | "jump" | "uno" | "caught" | "win";
export type EffectContext = ThemeContext & { from: Anchor; to?: Anchor; color?: string; amount?: number; moving: boolean };
export type CardFace = { id: string; color?: ColorId; def: PublicCard; image?: HTMLCanvasElement }; // nur das Motiv der Mitte
```

- **Ein Theme ist eine Datei** `themes/<name>.theme.ts` mit `export default (): UnoThemePlugin => …`. `registry.ts` findet sie über `import.meta.glob("./*.theme.ts")` und lädt nur die gewählte.
- **Karten ohne `three`:** Eigene Kartenlayouts liegen in `themes/<name>.cards.ts` (nur Canvas 2D, `renderCardFace` und `renderCardBack`). Das Plugin übernimmt sie mit `...cards`, das Handy lädt nur diese Datei. Fehlt sie, zeichnet das Handy mit `classic-table.cards.ts`. So sehen Karten auf TV und Handy gleich aus.
- Die Engine baut Figuren, Fächer, Stapel, Kartenflug und Kamera. Das Theme liefert nur Aussehen und bekommt nur Öffentliches zu sehen.
- `onCardEffect` gibt einen Teilbaum mit Dauer zurück (höchstens 3 s). Die Engine hängt ihn ein, entfernt ihn danach und gibt ihn frei. `plus2` gilt für Zieheffekte bis 3 Karten, `plus4` ab 4, die genaue Zahl steht in `amount`.
- **Fehler:** Wirft ein Plugin beim Aufbau, baut die Szene mit `classic-table` neu, danach folgt der 2D-Tisch. Wirft ein `update` oder ein Effekt, ruht nur dieser Teil.

### 2.3 `classic-table`

Heller, warmer Spielzeug-Look nach dem Vorbild von `hunt/looks.ts`:

- **Licht:** `ACESFilmicToneMapping`, warme Hauptsonne, kühles Fülllicht, Gegenlicht für die Umrisse, `HemisphereLight`, weiche Schatten (`PCFShadowMap`, 2048 px), dazu gemalte Kontaktschatten unter Tisch, Hockern, Kartenstapeln und Deko (`scene/shade.ts`). Presets in `moods.ts`: `day` hell und freundlich · `sunset` tiefe Sonne durchs Fenster · `night` Lampenlicht und Lichterkette.
- **Raum:** gemütliches Spielzimmer mit runder Wand, Fenster, Regal mit Spieleschachteln, Pflanze und Girlande. Alles hinten und niedrig, nichts vor dem Tisch.
- **Tisch:** rund, tiefer Filz mit Fasern und Verlauf zum Rand, profilierter Holzrand mit Maserung, Leuchtkante in der aktiven Farbe, Logo (`logo.png`, sonst der Editionsname). `tableStyle` wechselt Material und Kante.
- **Richtungsring:** weich leuchtendes Band mit zwölf plastischen Pfeilen um die Tischmitte, läuft in Spielrichtung. Richtungswechsel: Die Pfeile überschlagen sich in 0,35 s und laufen zurück. Farbwahl: Das Band blitzt auf und füllt sich in der neuen Farbe.
- Karten, Ring und Leuchtkante mit `toneMapped: false`, sonst verblassen die vier Farben unter ACES.
- **Effekte:** `+2`/`+4` Schockwelle und Zahl zum Opfer · Aussetzen Sperrschild über der Figur · Richtungswechsel Wirbel · Farbwahl Farbfontäne · Tausch zwei Lichtbögen · UNO goldener Schriftzug über der Figur · Sieg Konfetti.

### 2.4 Laden, `Box3` und Ersatzkette

`scene/resources.ts` lädt vor dem Aufbau alles parallel, höchstens 6 s. Die Partie läuft am Server schon, über dem HUD steht „Der Tisch wird gedeckt …“. Jeder Slot fällt **einzeln** zurück: Datei → prozedural → bei Szenenfehler 2D-Tisch. Zu spät Eintreffendes wird sofort freigegeben.

Modelle laufen über `GLTFLoader` und werden mit `Box3` normalisiert: ein gemeinsamer Maßstab ohne Verzerren, mittig, Unterkante auf 0, dann `yaw`. Leere oder nicht endliche Boxen gelten als Fehler.

| Slot | Zielmaß (Welteinheiten, 5.1) | Ausrichtung |
|---|---|---|
| `tokens/*.glb` | Höhe 1,9 × `height`, Breite höchstens 1,3 | Unterkante auf der Sitzfläche |
| `models/table.glb` | Durchmesser 6,4 | höchster Punkt auf Tischhöhe 1,18; Deko auf der Platte gehört deshalb nach `prop.glb` |
| `models/room.glb` | Grundfläche höchstens 24 × 24 | bodenbündig, ersetzt den Raum, das Licht bleibt |
| `models/prop.glb` | Höhe 1,6, Breite 1,6 | Beistelltisch hinten links |

- Wiederverwendet wird aus `client/monopoly/scene/`: `loadModel`, `fitModel`, `copyModel`, `reason` (`models.ts`), `cutOut`, `createStandee` (`standee.ts`), `paint`, `canvasTexture`, `shrink` (`canvas.ts`). Sie enthalten nichts Monopoly-Eigenes und bleiben unverändert. Änderungen dort wirken dann auch hier, wie schon bei `flags` und `pinpoint/stage/`.
- Draco, Meshopt und KTX2 werden nicht unterstützt. Die Meldung sagt, dass unkomprimiert exportiert werden muss.

### 2.5 Figuren

| Typ | Aufbau |
|---|---|
| `cast` | `candidate(k, character, 0, true)` aus `studio/Cast.ts`, sitzt auf einem Hocker mit Kissen in Platzfarbe |
| `glb` | `copyModel` + `fitModel` auf demselben Hocker |
| `standee` | Bild auf 512 px begrenzt, transparenter Rand abgeschnitten, beidseitig mit plastischer Kante, steckt im farbigen Sockel |

Alle drei liefern `{ root, update(t, dt, pose) }`. Die Szene kennt den Typ danach nicht mehr. `cast` bewegt Kopf, Arme und Oberkörper, die anderen zeigen dieselben Stimmungen durch Kippen, Strecken und Drehen der ganzen Figur.

| Pose | Auslöser |
|---|---|
| `idle` | sonst; Atmen, Blinzeln, Blick zur Person am Zug |
| `turn` | am Zug: vorgebeugt |
| `throw` | Karte abgelegt, 0,4 s |
| `cheer` | UNO gerufen, Sieg |
| `shock` | Strafkarten bekommen oder erwischt: zurückgelehnt, Kopfschütteln |
| `sleep` | offline |

**Figurenwahl:** Bietet die Edition eigene Figuren an, zeigt das Handy im Setup die Kacheln. Jede gibt es einmal, wer zuerst tippt, hat sie; nur `cast` ist mehrfach frei. Wer nichts wählt, bekommt die nächste freie. Mit `"cast"` allein erscheint keine Auswahl.

### 2.6 Aufräumen

`src/client/uno/scene/dispose.ts` ist der eigene Dispose-Helper. `three/dispose.ts` kennt nur sechs Texturarten und bleibt unverändert, `.glb`-Materialien haben mehr (`normalMap`, `roughnessMap` …).

- `disposeTable(parts)` räumt in fester Reihenfolge ab: Schleife stoppen → Effekte → `theme.dispose()` → ganzer Baum → `ctx.own` → Texturcache → Kit → Schattenkarte der Sonne → `release(renderer, scene, [], report)`.
- Das Einsammeln aller Texturen, Skelette und `ImageBitmap`s übernehmen `gather` und `free` aus `monopoly/scene/models.ts`, jede Ressource genau einmal.
- Ziel ist ein Eintrag in `window.__couch3d.releases` mit `geometries: 0, textures: 0`. Die Szene hängt an der Partie-ID, ein Theme-Wechsel ist also immer Abbau plus Neuaufbau.

## 3. Regeln

### 3.1 Setup und Modi

Der TV zeigt genau zwei Optionen und „Los geht’s“. Bei nur einer Edition steht dort nur ihr Name.

| Regel | Chaos (Standard) | Klassik |
|---|---|---|
| `stacking`: Ziehkarten stapeln | ja | nein |
| `jumpIn`: Zwischenwerfen | ja | nein |
| `sevenSwap`: Karte `7` hat `swapHand` | ja | nein |
| `zeroRotate`: Karte `0` hat `rotateHands` | ja | nein |

- Es spielen alle beim Start Verbundenen, mindestens zwei, auch Bots zählen. „Nochmal“ übernimmt Edition, Modus und Figuren und startet sofort.
- Jede Person bekommt `startingHand` Karten. Die erste Ablagekarte ist immer farbig und ohne Effekt, andere wandern zurück und es wird neu gemischt. `0` und `7` lösen als Startkarte nichts aus **[Annahme]**. Wer beginnt, wird ausgelost.

### 3.2 Zug

1. **Legen:** gleiche Farbe, gleiche Karten-ID oder `wild`. `+4` darf man in beiden Modi immer legen, auch mit einer Karte der aktiven Farbe auf der Hand. **[Entscheidung 2]**
2. **Oder ziehen:** eine Karte, bei `drawUntilPlayable` bis eine passt. Ist sie spielbar, darf man genau diese sofort legen oder behalten. Danach ist der Zug vorbei. Ziehen ist auch erlaubt, wenn man legen könnte.
3. **Auswählen:** Die Karte liegt schon, dann fragt das Handy nach Farbe oder Person (`choose`). So sieht der TV sie sofort fliegen, und Zwischenwerfen kostet nur einen Tipp. Gibt es nur ein mögliches Ziel, entfällt die Frage.
4. **Sieg:** Wer keine Karte mehr hat, gewinnt sofort. Handtausch und Karussell der letzten Karte entfallen. Ist sie eine Ziehkarte, zieht die nächste Person die Strafe noch, ohne kontern zu dürfen, denn sie zählt für die Rangliste.

**Rangliste:** Platz 1 für die Person ohne Karten, danach aufsteigend nach Punkten der Restkarten. Gleichstand teilt den Rang.

### 3.3 Richtungswechsel, Ziehkarten, Stapeln

- **Zu zweit** wirkt `reverse` wie Aussetzen: Wer ihn legt, ist gleich noch einmal dran. Entscheidend ist die Zahl der Mitspielenden, Getrennte zählen mit.
- **Klassik:** Die nächste Person zieht automatisch und setzt aus.
- **Chaos:** Die Strafe bleibt liegen (`penalty`). Die nächste Person kontert mit einer Ziehkarte oder nimmt alles und setzt aus.
- **Kontern geht mit gleicher oder höherer Zahl:** `+2` auf `+2`, `+4` auf `+4` und **`+4` auf `+2`**, aber nicht `+2` auf `+4`. Die Farbe spielt dabei keine Rolle. Das gilt genauso für eigene Ziehkarten, etwa `+3`. **[Entscheidung 1]**
- Die Frist ist dieselbe, ob man kontern kann oder nicht. Sonst verriete die Uhr die Hand.

### 3.4 Zwischenwerfen

- Erlaubt mit einer Karte **gleicher ID und gleicher Farbe** wie die oberste. `wild`-Karten sind ausgenommen, weil sie auf jeder Karte dieser Art lägen **[Annahme]**. Auch auf die eigene Karte darf man noch eine gleiche werfen.
- **Fenster:** ab dem Ablegen, bis die nächste Person legt oder zieht. Während `choose` und `drawn` ist es zu.
- **Race:** Jede Karte auf der Ablage hat eine Nummer `n`, `play` nennt sie als `on`. Node verarbeitet die Nachrichten nacheinander: Die erste gültige erhöht `n`, jede weitere passt nicht mehr und verfällt ohne Strafe. Das gilt auch für den regulären Zug der Person, die gerade dran war.
- **Reihenfolge:** Es geht ab der Person weiter, die dazwischengeworfen hat. Ein noch offenes Aussetzen der vorigen Karte wird durch die neue ersetzt, Richtungswechsel wirken beide, Strafen addieren sich.

### 3.5 Handtausch und Karussell

- `7`: Hand mit einer gewählten Person tauschen, auch mit Getrennten. `0`: Jede Hand wandert zur nächsten Person in Spielrichtung.
- Durch Tausch entsteht nie eine Rufpflicht, eine offene verfällt. Wer danach eine Karte hat, wird einfach als „1 Karte“ angezeigt.

### 3.6 UNO rufen und erwischen

Pflicht hat, wer selbst ablegt und danach genau eine Karte hat.

| Zeit nach dem Ablegen | Was geht |
|---|---|
| davor | Mit zwei Karten und einer spielbaren kann man vorab rufen. Das sieht nur das eigene Handy, bis die Karte liegt. Wer dann doch zieht, verliert den Ruf wieder. |
| 0–1,2 s | Schonfrist: Nur die Person selbst kann rufen |
| ab 1,2 s | „ERWISCHT!“ erscheint bei allen anderen, auch der Ruf ist noch möglich. Was zuerst beim Server ankommt, zählt. |
| bis zur nächsten Aktion | Das Fenster schließt, sobald die nächste Person legt oder zieht oder jemand dazwischenwirft, frühestens nach 2,4 s, sofern niemand dazwischenwirft |

- Damit schnelle Bots das Fenster nicht zuschlagen, dauert `settle` ohne Ruf 2,4 s. Mit Ruf geht es sofort normal weiter.
- Erwischt heißt `unoPenalty` Strafkarten, ohne Aussetzen. Ein Ruf ohne Pflicht ist nicht möglich, der Knopf fehlt dann.

### 3.7 Nachmischen und Blockade

- Ist der Nachziehstapel leer, wird die Ablage bis auf die oberste Karte mit `shuffle(rng, …)` neu gemischt, auch mitten im Ziehen. `wild`-Karten verlieren dabei ihre gewählte Farbe.
- Liegen zu wenige Karten bereit, zieht man, was da ist, der Rest verfällt.
- Kann reihum niemand legen oder ziehen, endet die Partie mit `reason: "blocked"`. Es gewinnt, wer die wenigsten Punkte auf der Hand hat **[Annahme]**.

### 3.8 Zustandsautomat

```text
setup ─begin─▶ deal ─▶ turn ─legen─▶ [choose] ─▶ settle ─┬─▶ turn (nächste Person)
                         │  ▲                       ▲    └─ Klassik: Strafe ziehen ─▶ settle
                         │  └── Zwischenwerfen ─────┤
                         ├─ziehen─▶ drawn ─legen────┘
                         │            └─behalten──▶ turn (nächste Person)
                         └─Strafe nehmen─▶ settle ─▶ turn        keine Karte mehr | blockiert ─▶ finished
```

| Phase | Frist | Läuft sie ab |
|---|---|---|
| `deal` | 2,4 s | weiter |
| `turn` | 20 s | ziehen und behalten bzw. Strafe nehmen |
| `drawn` | 8 s, bei unspielbarer Karte 1,2 s | behalten |
| `choose` | 12 s | Farbe bzw. Person nach `auto.ts` |
| `settle` | Ablegen 0,65 s · Ziehen 0,35 s + 0,09 s je Karte, höchstens 1,4 s · Tausch 1,4 s · offener UNO-Ruf 2,4 s · Sieg 1,4 s | weiter |

- Ein 100-ms-Takt zählt eine eigene Spielzeit, in der Pause steht sie. `notify()` nur bei echten Änderungen.
- Richtung und Strafe ändern sich beim Ablegen. Wer als Nächstes dran ist, entscheidet erst das Ende von `settle`. Deshalb bleibt Zwischenwerfen bis dahin widerspruchsfrei.

### 3.9 Randfälle

| Fall | Verhalten |
|---|---|
| Doppeltipp auf eine Karte | Die ID ist nicht mehr auf der Hand, wird ignoriert |
| Zwei werfen gleichzeitig dazwischen | erste Nachricht zählt (3.4) |
| Zwischenwurf trifft auf den regulären Zug | ebenso, der spätere Tipp verfällt |
| Zwischenwurf mit `+2` auf offene Strafe | addiert sich, die Person nach dem Werfer ist dran |
| Zwischenwurf mit der letzten Karte | Sieg |
| `discardColor` leert die Hand | Sieg; bleibt genau eine Karte, gilt die Rufpflicht |
| Ruf und Erwischen treffen gleichzeitig ein | erste Nachricht zählt |
| Zwei erwischen gleichzeitig | nur einmal Strafe |
| `skip` mit `count` ab der Zahl der Mitspielenden | zählt reihum weiter |
| `7` zu zweit | Tausch ohne Rückfrage |

### 3.10 Ausfälle (M4)

- **TV weg** oder kein Mensch mehr verbunden: Alle Fristen stehen, danach geht es mit der Restzeit weiter. `paused` wird aus den Verbindungen abgeleitet.
- **Spieler weg:** Nach 10 s Spielzeit übernimmt der Autopilot, jede Entscheidung nach 1,5 s. Er legt, zieht, wählt Farbe und Person über `suggest` und ruft UNO. Er wirft nie dazwischen und erwischt niemanden.
- **Rückkehr:** Die Person hat sofort wieder das Wort, mit der Restzeit der laufenden Phase.
- `dispose()` stoppt den Takt, auch bei „Spiel beenden“ und Raumwechsel.

## 4. Server, Protokoll, Bots

### 4.1 Dateien

| Datei | Inhalt |
|---|---|
| `src/shared/uno.ts` | Typen, Fristen, reine Regeln: `playable`, `stacks`, `jumps`, `nextSeat`, `pointsOf`, `settleMs`, `sortHand`, `rulesFor(edition, mode)`. Einzige Wertung für Server, Bot und Anzeige. |
| `src/server/uno/editions.ts`, `assets.ts` | laden, zusammenführen, prüfen; Assets auflisten |
| `src/server/uno/editions/classic.json` | Standarddeck |
| `src/server/uno/deck.ts` | Stapel, Ablage, Nachmischen |
| `src/server/uno/uno.ts` | Klasse `Uno`: Takt, Phasen, Eingaben, Effekte, `dispose()`; Hände und Stapel nur in `#secret` |
| `src/server/uno/view.ts` | einzige Projektion |
| `src/server/uno/auto.ts` | `suggest(view)`: ein vernünftiger Zug allein aus `view(seat)`, für Autopilot, Fristablauf in `choose` und als Grundlage der Bots |
| `src/server/bots/games/uno.ts` | Bot-Adapter |

Konstruktor: `(roster: () => Person[], notify, online: (seat) => boolean, push: (seat) => void, previous?: Carry, { rng, editions, assets })`. `rng` ist `cryptoRng` aus `tavern/rng.ts`, Tests geben `seeded(n)` vor.

### 4.2 Aktionen

```ts
uno: (id: string, step: number, action: UnoAction) => void;   // ein Event, ClientEvents und gameEvents

type UnoAction =
  | { type: "setup"; edition: string; mode: "chaos" | "classic" } | { type: "begin" } // Host, setup
  | { type: "token"; token: string }                          // Handy, setup
  | { type: "play"; card: number; on: number }                // auch Zwischenwerfen; on = Nummer der obersten Karte
  | { type: "draw" } | { type: "keep" }                       // draw nimmt auch die Strafe
  | { type: "color"; color: ColorId } | { type: "target"; seat: number } // choose
  | { type: "uno" } | { type: "catch"; seat: number; n: number };
```

- Der Platz kommt aus der Sitzung, alles andere ist ungeprüft. Unpassendes wird still ignoriert.
- `step` muss passen, **außer** bei `play`, `uno` und `catch`. Sie sind über `on`, `n` bzw. den Handstand abgesichert. Sonst gingen schnelle Tipps verloren, sobald gleichzeitig `settle` in `turn` übergeht.

### 4.3 Ansicht

```ts
export type UnoView = {
  id: string; step: number; paused: boolean;
  phase: "setup" | "deal" | "turn" | "drawn" | "choose" | "settle" | "finished";
  setup: { edition: string; mode: "chaos" | "classic" };
  editions?: { id: string; name: string; subtitle: string }[];         // nur setup
  tokens?: TokenChoice[];                                              // nur setup, nur bei Auswahl
  edition: PublicEdition; rules: Rules;
  assets?: AssetManifest | Pick<AssetManifest, "cards">;               // TV alles, Handy nur Karten
  seats: { seat: number; name: string; character: number; token?: string; online: boolean; auto?: true;
           handCount: number; uno?: true }[];                          // Reihenfolge am Tisch
  actor?: number; direction: 1 | -1; color?: ColorId; penalty: number;
  top?: { n: number; card: string; color?: ColorId; seat?: number };
  discard: { card: string; color?: ColorId }[];                        // letzte 5, für den Stapel am TV
  pileCount: number;
  owed?: { seat: number; n: number; open: boolean };                   // UNO-Ruf fehlt; open = erwischbar
  choosing?: "color" | "target";
  clock?: { left: number; total: number };                             // in drawn nur für die eigene Person
  log: UnoEvent[];                                                     // letzte 12 Ereignisse mit Nummer
  results?: { seat: number; rank: number; points: number; cards: number }[]; reason?: "empty" | "blocked";
  me?: { seat: number; spectator: boolean; hand: HandCard[]; drawn?: number; called?: true; can: Can }; // nur Handy und Bots
};
type HandCard = { id: number; card: string; color?: ColorId };
type Can = { play: number[]; jump: number[]; draw?: number; keep?: true; colors?: true; targets?: number[]; uno?: true; catch?: true };
type UnoEvent = { n: number; seat: number; other?: number; amount?: number; card?: string; color?: ColorId;
  kind: "play" | "jump" | "draw" | "penalty" | "skip" | "reverse" | "color" | "swap" | "rotate" | "discard" | "uno" | "caught" | "shuffle" | "win" };
```

- `me.can` stammt aus denselben Funktionen wie die Serverprüfung. Das Handy hebt danach Karten hervor, der Bot wählt daraus.
- Kartenflug, Effekte, Banner und Klänge entstehen aus neuen `log`-Einträgen, nie beim ersten Bild nach dem Verbinden.
- Gesendet wird nur bei Aktionen und Phasenwechseln, nicht im Takt.

### 4.4 Zero-Leak-Grenzen

| Geheim | Wo | Wann sichtbar |
|---|---|---|
| Reihenfolge des Nachziehstapels | `#secret` | nie, öffentlich ist nur `pileCount` |
| fremde Handkarten | `#secret` | nie; am Ende nur Anzahl und Restpunkte |
| gezogene Karte | `me.drawn` | nur für die eigene Person, `log` nennt nur die Anzahl |
| Möglichkeit zum Zwischenwerfen oder Kontern | `me.can` | nur für die eigene Person; Fristen hängen nie davon ab |
| Vorab gerufenes UNO | `me.called`, über `push(seat)` | für alle erst mit der gelegten Karte |

- `view(0)` enthält keine Handkarte, denn das Handy mit Host-Rechten bekommt daraus abgeleitete Daten. `uno` kommt nicht in `tvFields`.
- **Bewusst hingenommen:** Wer nach dem Ziehen länger als 1,2 s überlegt, verrät, dass die Karte spielbar war. Am echten Tisch ist es genauso.

### 4.5 Bots

`TurnAdapter` mit `cue`/`act`, je Denkzeit höchstens eine Aktion, nur aus `view(seat)`. Der Manager führt je Bot einen Timer, deshalb gilt die Rangfolge Zwischenwerfen → UNO rufen → Erwischen → eigener Zug. Jede Zufallsentscheidung fällt einmal je Ereignis und steht im Gedächtnis.

| Lage | Verhalten |
|---|---|
| legen | Hat die nächste Person höchstens zwei Karten: Zieh-, Aussetz- oder Richtungskarte zuerst. Sonst die Farbe mit den meisten eigenen Karten, hohe Punkte zuerst, `wild` zuletzt |
| Farbe | häufigste Handfarbe, bei Gleichstand Zufall |
| kontern | immer, mit der kleinsten passenden Ziehkarte |
| `7` | nur, wenn jemand weniger Karten hat, dann mit der kleinsten Hand |
| `0` | gern, wenn die Hand, die er bekäme, kleiner ist |
| Zwischenwerfen | in 75 % der Fälle nach 0,5–1,3 s |
| UNO rufen | in 88 % der Fälle nach 0,3–0,9 s, sonst vergessen |
| erwischen | je Bot in 60 % der Fälle, 0,5–2 s nach Öffnen des Fensters |

`pace: "fast"` halbiert die Wartezeiten. In M1 spielt der Bot einfach `suggest` und ruft bzw. erwischt nach dieser Tabelle, die Taktik folgt in M2.

### 4.6 Registrierung

| Stelle | Änderung |
|---|---|
| `shared/protocol.ts` | `uno?` in `View`, Event, `kind` in `start`, `OrderEvent` |
| `shared/gameCatalog.ts` | Eintrag bei `kniffel` und `monopoly`: Kategorie `coop-bluff`, 2–8, „2–8 Personen“, „3–10 Min.“ (Schätzung), Tags 3D/Karten/Chaos; `allGameKinds` |
| `server/lobby.ts` | `Room`, `gameFields`, beide Zweige in `view()`, `dispatch`, `start` (Prüfung, Abräumen, Zweig mit sofortigem `begin` bei „Nochmal“), `leave` |
| `server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter |
| `server/desk.ts` | Setup mit Edition und Modus, Endstand mit „Nochmal“ |
| `client/main.tsx` | Routing auf `UnoGame`, ID-Kette für `GameMenu` |
| `client/music.ts` | Track `uno`, Zweig in `resolveMusic` (M2) |
| `.gitignore`, `.dockerignore` | `/src/server/uno/editions/*.local.json`, `/public/assets/uno/local/` |

`studio/Cast.ts`, `hunt/models.ts`, `three/*`, `settings.ts`, `GameMenu.tsx` und alles unter `monopoly/` bleiben unverändert. Neue Pakete kommen nicht dazu.

## 5. TV

### 5.1 Szene

`layout.ts` und `motion.ts` sind rein und ohne `three`. 3D und 2D-Tisch lesen beide daraus.

- **Maße:** Tischhöhe 1,18 (passt zu den Figuren aus `Cast.ts`), Tischradius 3,2, Sitze bei 4,1, Ring bei 1,75. Karte 0,9 × 1,35, Nachziehstapel links und Ablage rechts der Mitte.
- **Sitzordnung:** ein Bogen von 290°, vorn zur Kamera bleibt eine Lücke. Bei acht Personen sind das 2,9 Einheiten Abstand je Sitz. So verdeckt niemand den Tisch, und alle Gesichter bleiben sichtbar; die vordersten Figuren drehen sich halb zur Kamera. Die Kneipe macht es genauso. **[Entscheidung 3]**
- **Kamera:** 3/4-Ansicht, 48° Höhe, Bildwinkel 30°, Abstand rund 16. Der Tisch füllt damit die gut 800 px zwischen den HUD-Spalten. Leichtes Heranfahren bei UNO und Sieg, sonst ruhig.
- **Handfächer:** Jede Figur hält ihre Karten klein und gewölbt vor der Brust, Rückseiten nach außen, höchstens 12 sichtbar. Viele Karten überlappen stärker. Die genaue Zahl steht im HUD.
- **Kartenflug:** Ablegen 0,42 s im flachen Bogen mit Drehung und kleinem Aufprall, Endlage bis ±14° verdreht, fest aus `n` berechnet. Ziehen 0,3 s je Karte, 0,09 s versetzt. Tausch und Karussell: Ganze Fächer wandern in 1,2 s.
- **Budget:** höchstens 220 Draw Calls samt Schatten. Alle Kartenrücken sind eine `InstancedMesh`. Vorderseiten entstehen erst beim Ablegen als 384 × 576 px große `CanvasTexture`, höchstens 16 im Cache (rund 19 MB, gerechnet).
- **`prefers-reduced-motion`:** Karten erscheinen direkt am Ziel und leuchten kurz auf, Ringpfeile stehen, keine Kamerafahrt, keine Partikel.

### 5.2 HUD (1280 × 720)

3D-Karten sind nur rund 76 px breit und aus 3 m nicht sicher lesbar. **Alles Spielwichtige steht deshalb auch im Overlay.**

- **Spielerkarten:** bis zu vier links, vier rechts, je 220 × 112 px, in der Reihenfolge am Tisch (links von unten nach oben, rechts von oben nach unten). `Avatar`, darüber `<BotTag seat />`, Name, Kartenzahl groß (mindestens 32 px). Am Zug: weiß-goldener Rahmen mit Uhr. Eine Karte: pulsierendes „UNO!“ bzw. „1 Karte“. Offline und Autopilot als Symbol.
- **Unten rechts:** oberste Karte groß (112 × 168 px), daneben die aktive Farbe als Fläche mit Symbol und Name, darüber der Richtungspfeil.
- **Mitte oben:** Statuszeile „Ada ist dran“, „Ben wählt eine Farbe …“, bei offener Strafe groß „+6“ mit Hinweis „Kontern oder nehmen“.
- **Aktionsbanner** unten in der Mitte vor dem Tisch, damit beide Stapel frei bleiben, höchstens 1,4 s: „+4 für Cem!“, „Ada wirft dazwischen!“, „Erwischt, Ben!“, bei eigenen Karten Name und `flavorText`. Titel 34 px, Zusatz 24 px, immer nur eines, neue verdrängen alte.
- **Frei:** unten links 76 × 76 px für das Zahnrad von `GameMenu`. Die linke Spalte endet darüber.
- **Endstand:** direkt nach dem letzten Kartenflug. Rangliste mit Restkarten und Punkten, die Siegerfigur jubelt, großer Knopf „Nochmal“, daneben „Zur Spielauswahl“.
- **Ohne WebGL:** `Flat.tsx` zeichnet denselben Tisch als SVG mit `Avatar`-Köpfen, Stapeln, Richtungsring und fliegenden Karten. HUD und Banner sind dieselben, alles bleibt spielbar.

### 5.3 Ton (nur TV, ab M2)

- `cues.ts` leitet Klänge rein aus zwei aufeinanderfolgenden Host-Ansichten ab, `sound.ts` spielt sie über `output(ctx)`. `dispose()` schließt den `AudioContext`.
- Prozedural: Karte legen (Schnalzen), ziehen (Wischen, je Karte), Aussetzen, Wirbel beim Richtungswechsel, `+2` und `+4` mit steigender Wucht bei höherem Stapel, Farbwahl (vier Töne), Tausch, Zwischenwerfen, UNO-Fanfare, Erwischt, Sieg.
- Eigene Dateien ersetzen einzelne Klänge. Scheitert eine, spielt der prozedurale Klang.
- **Musik:** neuer Track `uno`, lockerer Shuffle. `calm` in Setup und Endstand, `normal` im Spiel, `rush`, sobald jemand nur noch eine Karte hat, in der Pause inaktiv. Eigene Musik läuft über `musicOutput(ctx)` und `takeover("uno")`, wie bei Monopoly.

### 5.4 Client-Dateien

| Datei | Inhalt |
|---|---|
| `UnoGame.tsx` | Einstieg, routet Setup, TV, Handy |
| `Setup.tsx`, `Screen.tsx`, `Hud.tsx`, `Stage.tsx`, `Flat.tsx` | TV |
| `Pad.tsx`, `pad/Hand.tsx`, `pad/Choose.tsx`, `pad/Figures.tsx`, `pad/Watch.tsx` | Handy |
| `Card.tsx` | Karte als Canvas bzw. eigenes Bild, für HUD und Handy |
| `cardImages.ts` | eigene Kartenbilder laden und zeichnen, ohne `three`, für HUD, Handy und Szene |
| `layout.ts`, `motion.ts`, `cues.ts` | reine Funktionen |
| `sound.ts`, `uno.css` | Ton, Stile (alles unter `.uno`) |
| `scene/` `scene.ts`, `cards.ts`, `flights.ts`, `figures.ts`, `resources.ts`, `dispose.ts` | 3D, geladen über `useScene`, Schleife über `startLoop` |
| `themes/` `types.ts`, `registry.ts`, `classic-table.theme.ts`, `classic-table.cards.ts`, `classic-table/` | Schicht C |

Nur `scene/` und `themes/` importieren `three`, ausgenommen `*.cards.ts` und `themes/cards.ts` (Registry der Kartenzeichner). Vorphase, Endstand und Kopfzeile nutzen die Bausteine aus `src/client/show/`.

## 6. Handy (reines 2D)

`height: calc(100dvh - var(--remote, 0px))`, `touch-action: none`, Safe Areas, Kontextmenü aus, **kein Scrollen**. Muss ab 375 × 600 passen.

1. **Kopf:** Figur, Name, Uhr. Darunter oberste Karte, aktive Farbe mit Name, Richtung und wer dran ist.
2. **Hand:** immer nach Farbe und Wert sortiert, `wild` am Ende.

| Karten | Darstellung |
|---|---|
| 1–8 | ein Fächer in ein oder zwei Reihen, Karten mindestens 72 px breit |
| ab 9 | eine Reihe je Farbe plus `wild`, Karten überlappen |

   Spielbare Karten stehen angehoben und hell, die übrigen sind abgedunkelt. Finger auflegen hebt eine Karte hervor, wischen wechselt sie, **loslassen legt sie**, wegziehen bricht ab. So bleiben auch 30 überlappende Karten sicher zu treffen. Tastatur: Pfeile und Enter.

3. **Aktionen** unten, je nach `me.can`:

| Lage | Inhalt |
|---|---|
| am Zug | großer Knopf „Ziehen“, bei Strafe „6 Karten nehmen“ |
| gezogen, spielbar | die Karte groß, „Legen“ und „Behalten“ |
| Farbe wählen | Overlay mit vier großen Feldern, Farbe mit Symbol, Name und eigener Anzahl |
| Person wählen | Kacheln mit `Avatar`, Name und Kartenzahl |
| UNO möglich | großer Knopf „UNO!“, danach „Gerufen“ |
| jemand hat vergessen | „ERWISCHT!“ über die volle Breite mit Name |
| Zwischenwerfen möglich | Karte pulsiert, dazu ein großer Knopf „Dazwischen!“ |
| sonst | wer dran ist und was gerade passiert |

- „UNO!“, „ERWISCHT!“ und „Dazwischen!“ reagieren auf `onPointerDown` plus `onClick` mit `e.detail === 0`. Sie liegen an festen Plätzen, damit beim Aufploppen niemand versehentlich etwas anderes trifft.
- Kurzes Vibrieren, wenn man dran ist oder erwischt wurde, falls unterstützt. Ohne Verbindung ist alles gesperrt, mit Hinweis.
- **Querformat:** Hand links, Aktionen rechts.
- **Zuschauer:** oberste Karte, Farbe, Richtung, Spielerliste mit Kartenzahlen, letzte Ereignisse und „Du bist bei der nächsten Partie dabei.“

## 7. Meilensteine und Prüfungen

**M1 – spielbarer Kern (Klassik)**
- Editions-Loader mit `extends`, Prüfung, Dateiliste, `classic.json`; `shared/uno.ts`; Engine mit Klassik-Regeln, Reverse zu zweit, Nachmischen, UNO-Ruf und Erwischen, Ziehen und Legen, Sieg
- Registrierung nach 4.6 ohne Musik, samt `desk.ts` und Einträgen in den zentralen Tests; `auto.ts` und einfacher Bot
- `UnoThemePlugin`, Registry, `classic-table` mit Figuren, Stapeln, Kartenflug, Richtungsring und eigenem Dispose-Helper; HUD; Handy mit Hand und Aktionen
- Vorläufig: Im Setup ist nur Klassik wählbar. Die Pause bei fehlendem TV gibt es schon.

**Stand M1 (26.12.2026):** umgesetzt, `npm run typecheck` ist sauber. Tests, Build und Browser liefen noch nicht; die Einträge in `leave.test.ts` und `bots.test.ts` stehen, sind aber nicht ausgeführt.
- Der Loader prüft schon das ganze Schema. `swapHand`, `rotateHands`, `discardColor`, `targetDraw` und die vier Chaos-Regeln in Klassik melden den Hinweis „wirkt in dieser Version noch nicht“ (M2).
- `modes` in `shared/uno.ts` enthält nur `classic`. Die Typen für Zwischenwerfen, Zielwahl und Figurenwahl (`jump`, `target`, `token`) kommen mit M2 und M3 dazu.
- Die Dateiliste geht an die Clients, geladen werden eigene Bilder, Modelle und Figuren erst in M3. `scene/resources.ts`, `Flat.tsx`, `pad/Choose.tsx`, `pad/Figures.tsx` und `pad/Watch.tsx` fehlen deshalb noch; Farbwahl und eine einfache Zuschaueransicht stehen in `Pad.tsx`.
- `classic-table` kennt bisher nur das Licht `day` und den Stil `felt`, `palette` wirkt schon. Als Effekt gibt es eine schlichte Lichtwelle.
- Ohne WebGL bleibt der Tisch leer, das HUD zeigt aber alles Spielwichtige. Bis M2 läuft die Lobby-Musik weiter.
- Stehen `draw` und `skip` auf derselben Karte, zählt die ziehende Person als erste Aussetzende mit.

**M2 – Chaos und Ton**
- Stapeln, Zwischenwerfen, `7`-Tausch, `0`-Karussell, Chaos als neuer Standard; alle Effekt-Bausteine
- vollständige Bot-Taktik; Klänge und Musik samt eigenen Audiodateien

**Stand M2 (26.12.2026):** umgesetzt, `npm run typecheck` ist sauber. Tests, Build und Browser liefen nicht; der neue Fall in `music.test.ts` ist nicht ausgeführt.
- Chaos ist der Standard, alle vier Chaos-Regeln und alle Effekt-Bausteine wirken. Die M1-Hinweise „wirkt in dieser Version noch nicht“ sind entfernt.
- `effectsFor(card, rules)` in `shared/uno.ts` gibt `7` und `0` ihren Effekt. Die Punkte der Karten bleiben die der Edition. Hat eine Edition dort schon `swapHand` oder `rotateHands`, gilt ihres.
- Zwischenwerfen geht auch auf die aufgedeckte Startkarte **[Annahme]**.
- Bots und `auto.ts` legen einen Tausch, der die eigene Hand vergrößert, nur, wenn sie weder ziehen noch behalten können.
- Am Fernseher zeigen Zieh-Stapel, Tausch-Banner mit beiden Figuren und wandernde Fächer die Chaos-Regeln. Eigene Effekt-Animationen je Karte bleiben bei M3.
- Ton: `cues.ts`, `sound.ts` und der Track `uno`; eigene Dateien aus der Dateiliste ersetzen einzelne Klänge und die Musik. `shuffle` und das Austeilen haben keinen eigenen Slot.

**M3 – Anpassung und Schliff**
- eigene Figuren (`.glb`, Standee) mit Wahl am Handy, eigene Kartenbilder, Tischtexturen und Modelle, Ersatzkette
- Presets `day`/`sunset`/`night`, `palette`, `tableStyle`, Effekte, Reaktionen der Figuren, Reduced Motion, 2D-Tisch, Querformat, Zuschaueransicht
- **`docs/uno-customization.md`**, höchstens zwei Seiten: Copy-Paste-JSON, Ordnerbaum mit Bildgrößen und Neustart-Hinweis, Vorlage für ein eigenes `UnoThemePlugin`, häufige Meldungen

**Stand M3 (26.12.2026):** umgesetzt, `npm run typecheck` ist sauber, auch mit der Theme-Vorlage aus der Anleitung. Tests, Build und Browser liefen nicht; Aussehen, Bildrate und die Freigabe auf 0/0 sind am Gerät noch nicht geprüft.
- `scene/resources.ts` lädt Bilder, Modelle und Figuren höchstens 6 s lang, jeder Platz fällt einzeln zurück. Eigene Ressourcen stehen in `kept`: Ein gescheitertes Theme gibt sie nicht frei, erst das Verlassen der Partie.
- `models` ging neu in den `ThemeContext`, weil nur das Theme Raum und Licht trennen kann. Hat `table.glb` keine Beine, bleibt der eingebaute Fuß.
- Bilder für die ganze Vorderseite zeichnet `cardImages.ts` selbst, bei `wild` mit Rahmen in der gewählten Farbe. Mit eigenem `felt.png` entfällt der aufgedruckte Editionsname.
- Figuren ohne Datei stehen nicht zur Wahl. Eine Wahl ändert `step` nicht, gleichzeitige Tipps gehen also nicht verloren.
- `plus2` und `plus4` laufen zweimal: ohne `to` beim Ablegen mit der Höhe des ganzen Stapels, mit `to` bei der Person, die zieht.
- Von der Wand sieht die Kamera nur den Fuß. Die Stimmungen zeigen sich deshalb an Boden, Fensterlicht, Lampenkegel und der Lichterkette auf niedrigen Pfosten.
- Alle Regeln in `uno.css` stehen unter `.uno`. Die Uhr sitzt am TV an der Figur, weil neben Kartenzahl und „UNO!“ kein Platz war.
- Ab neun Karten zeigt das Handy die gehaltene Karte groß gegenüber dem Finger, und sie wechselt erst 7 px neben ihrem Streifen.
- „Platz 9“ lässt `lobby.ts` weiterhin nicht zu. Die Zuschauer-Ansicht sehen Beitritte nach dem Start.

**M4 – Robustheit**
- Pause, Autopilot samt Farb- und Zielwahl, nahtlose Rückkehr, Timer-Cleanup
- `tests/uno.test.ts`, README-Abschnitt, Absatz in `CLAUDE.md`

**Stand M4 (26.12.2026):** umgesetzt. `npm run typecheck` und `npm run build` sind sauber, die sechs Testdateien aus der Tabelle unten laufen mit 127 Tests durch. Die volle Suite und der Browser liefen nicht.

- Die Pause gilt jetzt auch, wenn kein Mensch am Tisch mehr verbunden ist. Am Fernseher steht dann „Pause: Kein Handy verbunden“.
- Der Autopilot zählt nur Spielzeit, in der Pause also nicht. UNO ruft er ohne die 1,5 s Wartezeit, sonst wäre er in der Schonfrist zu spät dran. Am Fernseher steht an der Figur „🤖 Auto“.
- Behoben: Zwischenwerfen auf die aufgedeckte Startkarte (Stand M2) ging bisher nicht.

Vor dem Merge nach `main` (27.12.2026) kamen die eigenen Miis dazu, und `npm test` lief komplett (789 von 791 bestanden, 2 übersprungen). Der Browser lief weiterhin nicht.

| Wann | Befehle |
|---|---|
| nach M1, M2, M3 | nur `npm run typecheck` |
| einmal am Ende von M4 | `npm run typecheck` · `npm run build` · `node --test tests/uno.test.ts tests/leave.test.ts tests/catalog.test.ts tests/music.test.ts tests/bots.test.ts tests/remote.test.ts` |

Kein Browser-Skript, keine Massensimulation, kein Fuzzing, kein Vitest. Die volle Suite vor dem Merge aus `AGENTS.md` bleibt davon unberührt.

**`tests/uno.test.ts`** (`node:test`, `seeded`, `t.mock.timers`):
1. Editionen: `classic` hat 108 Karten, `extends` ändert nur Genanntes, `null` entfernt, Fehler und Kreis werden mit Pfad gemeldet und übersprungen, die JSON-Vorlage aus `docs/uno-customization.md` lädt ohne Meldung, leere Dateiliste ohne Ordner.
2. Klassik: Farbe, Zahl, `wild`, Reverse zu zweit, Nachmischen, Ziehen und Legen, Punkte und Rangliste.
3. UNO: Ruf vorab und danach, Schonfrist, Erwischen, geschlossenes Fenster.
4. Chaos: Stapeln und Kontern, Race beim Zwischenwerfen, Reihenfolge danach, `7`, `0`, Sieg mit der letzten Karte.
5. Eigene Karten: jeder Baustein einmal, eine Kombination.
6. Bots: Der Adapter handelt allein aus `view(seat)`, ruft, erwischt und wirft dazwischen.
7. Ausfälle: TV-Pause hält die Restzeit, Autopilot nach 10 s in `turn` und `choose`, Rückkehr, `dispose()`.
8. Zero-Leak: `view(0)` und fremde Ansichten enthalten weder Handkarten noch Stapel. Zwei Partien, die sich nur in fremden Händen unterscheiden, liefern dieselbe TV-Ansicht.

**Zentrale Tests:**

| Datei | Änderung |
|---|---|
| `leave.test.ts` | `"uno"` in `fields`, `["uno", 2]` in `kinds` |
| `music.test.ts` | Track in der erwarteten Liste |
| `bots.test.ts` | ein Eintrag in `cases`, Pflicht für jeden registrierten Adapter |
| `catalog.test.ts`, `remote.test.ts` | voraussichtlich keine Änderung, sie gehen den Katalog selbst durch |

Weil bis M4 nur die Typprüfung läuft, fallen Regel- und Bildfehler erst spät auf. Nach jedem Meilenstein lohnt sich deshalb eine kurze Partie mit Bots am echten TV, mit Blick auf 1280 × 720, 390 × 844 und `window.__couch3d`.

## 8. Entscheidungen

Vor Meilenstein 1 geklärt:

1. **Kontern (3.3):** `+4` darf auf `+2`. Gleiche oder höhere Zahl kontert, `+2` auf `+4` nicht.
2. **`+4` in Klassik (3.2):** darf man immer legen, genau wie im Chaos-Modus. Es gibt keine Einschränkung und kein Anzweifeln.
3. **Sitzordnung (5.1):** Bogen mit Lücke vorn statt eines geschlossenen Kreises. Sonst sähe man die vorderen Figuren nur von hinten, und sie verdeckten den Tisch.
