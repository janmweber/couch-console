# UNO anpassen

Drei Stufen, jede für sich nutzbar: **Karten und Regeln** (eine JSON-Datei), **Bilder, Figuren, Modelle und Töne** (Dateien in einen Ordner legen), **eigene 3D-Welt** (eine TypeScript-Datei).
Was fehlt oder kaputt ist, ersetzt das Spiel einzeln durch das Original. Meldungen dazu stehen in der Server-Konsole, bei Bildern und Modellen in der Browser-Konsole am TV.

| Geändert | Gilt ab |
|---|---|
| JSON in `editions/` | der nächsten Vorbereitung, ohne Neustart |
| Dateien in `public/assets/uno/` | dem nächsten `npm start`, denn erst der Build kopiert sie nach `dist/` |
| Theme in `src/client/uno/themes/` | dem nächsten `npm start` |

## 1. Eigene Edition als JSON

Datei `src/server/uno/editions/wg.local.json` anlegen. `id` heißt wie die Datei ohne `.local.json` (a–z, 0–9, `-`). Dateien mit `.local` bleiben privat, Git ignoriert sie.
Nur Änderungen eintragen, alles andere kommt aus `classic`. Danach im Setup am TV die „WG-Edition“ wählen.

```json
{
  "id": "wg",
  "extends": "classic",
  "name": "WG-Edition",
  "subtitle": "Wer verliert, spült",
  "labels": { "uno": "FEIERABEND!", "skip": "Klopause" },
  "colors": {
    "green": { "name": "Schimmel", "hex": "#5f9e3a", "symbol": "♣" },
    "blue": { "name": "Abwasch", "hex": "#2f7fd1" }
  },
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
  "theme": {
    "lighting": "night",
    "tableStyle": "wood",
    "palette": { "accent": "#ff8a4c", "cardBack": "#5a2746" }
  }
}
```

- **Farben:** `red`, `yellow`, `green`, `blue` sind feste IDs, Name, Farbe und Symbol sind frei.
- **Standardkarten** (`0`–`9`, `skip`, `reverse`, `draw2`, `wild`, `wild4`) änderst du unter `cards`, neue Karten kommen nach `customCards`. `null` entfernt eine Karte. `count` zählt je Farbe, bei `"color": "wild"` insgesamt.
- **Regeln** gelten für beide Modi, unter `rules.classic` und `rules.chaos` nur für einen: `stacking`, `jumpIn`, `sevenSwap`, `zeroRotate`, `drawUntilPlayable` (`true`/`false`), `unoPenalty` (0–10), `startingHand` (3–10).
- **Aussehen** unter `theme`: `lighting` = `day`, `sunset`, `night` · `tableStyle` = `felt`, `wood`, `dark` · `palette` = `room`, `felt`, `rim`, `accent`, `cardBack`, `ink`, jeweils als `#rrggbb`.
- **Längen:** Editionsname 24 Zeichen, Kartenname 20, Beschriftung und Farbname 16, `flavorText` 60.

**Effekt-Bausteine**, höchstens drei je Karte und jeder nur einmal:

| Baustein | Wirkung |
|---|---|
| `{ "type": "draw", "amount": 2 }` | nächste Person zieht 1–10 Karten und setzt aus |
| `{ "type": "skip", "count": 1 }` | 1–3 Personen setzen aus |
| `{ "type": "reverse" }` | dreht die Richtung |
| `{ "type": "wild" }` | Farbe wählen; genau dann Pflicht, wenn `"color": "wild"` gesetzt ist |
| `{ "type": "swapHand" }` | Hand mit einer gewählten Person tauschen |
| `{ "type": "rotateHands" }` | alle Hände wandern weiter; nicht zusammen mit `swapHand` |
| `{ "type": "discardColor" }` | legt alle eigenen Karten dieser Farbe mit ab; nicht bei `wild` |
| `{ "type": "targetDraw", "amount": 2 }` | eine gewählte Person zieht 1–10 Karten, setzt aber nicht aus |

## 2. Eigene Bilder, Figuren, Modelle und Töne

Ordner mit der ID der Edition anlegen: `public/assets/uno/local/wg/` (privat) oder `public/assets/uno/wg/` (eingecheckt). Der Dateiname entscheidet, eintragen musst du nur Figuren. Auch `classic` selbst lässt sich so umgestalten.

```text
wg/
  cards/   back.png                    512 × 768, Kartenrücken
           red_7.png  blue_skip.png    512 × 768, ganze Vorderseite einer Karte: <farbe>_<karte>
           wild4.png  petze.png        512 × 768, ganze Vorderseite von wild-Karten
           pizza.png  7.png            512 × 512, transparent: nur das Motiv in der Mitte farbiger Karten
  table/   felt.png                    2048 × 2048, Tischfläche von oben, sichtbar ist der Kreis darin
           rim.png                     1024 × 256, Tischrand, wiederholt sich achtmal
           logo.png                    rund 1000 × 300, transparent, liegt vorn auf dem Tisch
  tokens/  toaster.glb  mimi.png       Spielfiguren, Namen frei
  models/  table.glb  room.glb  prop.glb
  audio/   music.mp3  play  draw  skip  reverse  plus2  plus4  wild  swap  jump  uno  catch  win
```

Bilder dürfen `.png`, `.webp` oder `.jpg` sein, Modelle `.glb` oder `.gltf`, Töne `.mp3`, `.ogg` oder `.wav`, je Datei bis 25 MB. Fehlende Karten werden gezeichnet, beides mischt sich beliebig.

**Figuren** stehen zusätzlich in der JSON-Datei. Gewählt wird vor dem Start am Handy:

```json
"tokens": { "list": [
  { "id": "ich", "name": "Eigene Figur", "type": "cast" },
  { "id": "toaster", "name": "Toaster", "type": "glb", "file": "toaster.glb", "icon": "🍞", "yaw": 90 },
  { "id": "katze", "name": "Mimi", "type": "standee", "file": "mimi.png", "height": 1.1 }
] }
```

- **`cast`** ist die eigene Figur aus der Lobby und als einzige mehrfach wählbar. Ohne `tokens` sitzen immer diese Figuren am Tisch.
- **`standee`** macht aus einem freigestellten Bild einen Aufsteller auf farbigem Sockel. Transparenter Hintergrund, etwa 512 px hoch.
- **`glb`** wird automatisch skaliert, zentriert und auf den Hocker gestellt. `yaw` dreht in Grad, bis die Figur nach vorn schaut. `height` (0,5–1,5) ändert bei beiden Arten die Größe.
- Jede andere Figur gibt es einmal. Wer nicht wählt, bekommt die erste freie der Liste. `"assign": "seat"` verteilt stattdessen nach Platz.

**Modelle** kommen von selbst auf Maß:

| Datei | Maß | Hinweis |
|---|---|---|
| `table.glb` | 6,4 breit | höchster Punkt = Tischfläche, Deko darauf gehört nach `prop.glb`; Hocker und Ring bleiben |
| `room.glb` | höchstens 24 × 24 | ersetzt Boden, Wand und Möbel, das Licht bleibt; Mitte und vorn frei lassen |
| `prop.glb` | höchstens 1,6 | steht auf dem Beistelltisch hinten links |

- **Export** als glTF 2.0 **ohne** Draco-, Meshopt- oder KTX2-Kompression, möglichst unter 20 000 Dreiecken je Figur.
- **Abschalten:** `"table": { "logo": null }` (ebenso `models`, `audio`) unterdrückt eine geerbte Datei, ein Dateiname statt `null` nennt eine andere.

> Alles unter `public/` kann jeder abrufen, der den Server erreicht, auch aus `local/`. Leg dort nichts Vertrauliches ab.

## 3. Eigene 3D-Welt

Eine Datei `src/client/uno/themes/<name>.theme.ts` genügt, sie wird von selbst gefunden. Am einfachsten übernimmst du `classic-table` und ersetzt einzelne Teile, hier den Raum durch einen Nachthimmel (`weltraum.theme.ts`):

```ts
import * as T from "three";
import classicTable from "./classic-table.theme.ts";
import type { UnoThemePlugin } from "./types.ts";

export default (): UnoThemePlugin => ({
  ...classicTable(),
  id: "weltraum",
  buildEnvironment({ scene, renderer, kit: k }) {
    renderer.toneMapping = T.ACESFilmicToneMapping;
    scene.background = new T.Color("#0b0a24");
    const root = new T.Group();
    const sun = new T.DirectionalLight("#cfd8ff", 2.4);
    sun.position.set(-5, 12, 6);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8 });
    root.add(sun, new T.HemisphereLight("#8f9bff", "#2a1840", 1.3));
    const stars = new T.Group();
    for (let i = 0; i < 90; i++) k.ball(stars, "#fff6d8", Math.sin(i * 2.4) * (6 + (i % 7)), -1 - (i % 5), Math.cos(i * 2.4) * 9, 0.05);
    k.batch(stars, true); // true = leuchtet
    root.add(stars);
    return {
      root,
      sun,
      update(_, { t, moving }) {
        if (moving) stars.rotation.y = t * 0.02;
      },
    };
  },
});
```

In der Edition `"theme": { "plugin": "weltraum" }` eintragen, dann `npm start`.

| Teil | Aufgabe |
|---|---|
| `buildEnvironment` | Raum, Himmel, Licht; gibt die Sonne als `sun` zurück |
| `buildTable` | Tisch und Hocker, auf Wunsch eigene Plätze als `anchors` |
| `buildDirectionRing` | zeigt Richtung und Farbe aus dem Zustand |
| `onCardEffect` | Effekt zu `plus2`, `plus4`, `skip`, `reverse`, `wild`, `swap`, `rotate`, `jump`, `uno`, `caught`, `win`; höchstens 3 s |
| `renderCardFace`, `renderCardBack` | malen eine Karte in ein Canvas |
| `dispose` | gibt frei, was weder unter `root` hängt noch über `ctx.own` lief |

- **Maße:** Der Tisch steht in der Mitte, `y = 0` ist der Boden, `+z` zeigt zum Betrachter. Tischhöhe, Radien und Plätze stehen in `ctx.layout`. Vor dem Tisch nichts Hohes bauen.
- **Karten:** Eigene Kartenzeichnung gehört nach `themes/<name>.cards.ts`, ohne `three`, und mit `...cards` ins Theme. Nur so zeichnen auch HUD und Handy sie.
- **Aus der Edition:** `ctx.palette`, `ctx.lighting`, `ctx.tableStyle`, `ctx.images` (felt, rim, logo) und `ctx.models` (table, room, prop). Wer `buildEnvironment` oder `buildTable` ersetzt, muss diese Bilder und Modelle selbst einhängen, sonst bleiben sie unsichtbar.
- **Aufräumen:** Alles unter `root` gibt die Engine frei. Eigene Texturen für Raum und Tisch über `ctx.own(…)` anlegen, in Effekten nicht. Bilder und Modelle aus `ctx` nie selbst freigeben.
- **Bewegung** nur aus `t` und nur, solange `moving` gilt. Sonst wünscht das Gerät reduzierte Bewegung.
- Wirft ein Theme beim Aufbau einen Fehler, übernimmt `classic-table`, danach der 2D-Tisch.

## Häufige Meldungen

| Meldung | Lösung |
|---|---|
| `id: muss „wg“ heißen wie die Datei` | `id` und Dateiname angleichen |
| `extends: „clasic“ gibt es nicht` | Tippfehler in der Eltern-ID |
| `Expected ',' or '}' …` | JSON-Syntax: Komma fehlt oder ist zu viel, Kommentare sind nicht erlaubt |
| `cards.pizza: ist keine Standardkarte …` | eigene Karten gehören nach `customCards` |
| `braucht bei color „wild“ den Effekt wild` | `{ "type": "wild" }` ergänzen |
| `labels.unno: ist unbekannt und wird ignoriert` | Tippfehler im Schlüssel, der Rest gilt trotzdem |
| `tokens/toaster.glb fehlt, es gilt der Ersatz` | Datei liegt woanders oder `npm start` fehlt noch; die Figur steht dann nicht zur Wahl |
| `… ist komprimiert (Draco) …` | ohne Kompression neu exportieren |
| `… größer als 25 MB` | Texturen verkleinern |
| `UNO-Theme „x“ gibt es nicht` | Datei muss `x.theme.ts` heißen, danach `npm start` |
