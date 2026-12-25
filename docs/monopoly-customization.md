# Monopoly anpassen

Drei Stufen, jede für sich nutzbar: **Text und Regeln** (eine JSON-Datei), **Bilder, Figuren und Töne** (Dateien in einen Ordner legen), **eigene 3D-Welt** (eine TypeScript-Datei).
Was fehlt oder kaputt ist, ersetzt das Spiel durch das Original. Meldungen dazu stehen in der Server-Konsole, bei Modellen und Bildern in der Browser-Konsole am TV.

## 1. Eigene Edition als JSON

Datei `src/server/monopoly/editions/wg.local.json` anlegen. `id` heißt wie die Datei ohne `.local.json` (a–z, 0–9, `-`). Dateien mit `.local` bleiben privat, Git ignoriert sie.
Nur Änderungen eintragen, alles andere kommt aus `classic`. **Aktiv ist die Datei schon in der nächsten Vorbereitung**, ohne Neustart.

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
    "1": { "name": "Fahrradkeller", "short": "Radkeller" },
    "39": { "name": "Balkon mit Abendsonne", "short": "Balkon", "price": 420 }
  },
  "cards": {
    "chance": {
      "pfand": { "text": "Pfand weggebracht. Du bekommst {amount}.", "effect": { "type": "money", "amount": 50 } },
      "c04": null
    }
  },
  "theme": { "lighting": "sunset", "boardStyle": "wood", "palette": { "accent": "#ff8a4c" } }
}
```

- **Felder** zählen ab Los (0) im Uhrzeigersinn, Ecken sind 0, 10, 20 und 30. Straßen haben `group` (`g1`–`g8`), `price`, `rent` (6 steigende Werte: leer, 1–4 Häuser, Hotel) und `mortgage` (sonst halber Preis). `icon` ist ein Emoji.
- **Karten:** neue ID = zusätzliche Karte, bekannte ID = ändern, `null` = entfernen. Eine Liste statt eines Objekts ersetzt den ganzen Stapel (4 bis 40 Karten). Platzhalter: `{amount}`, `{house}`, `{hotel}`, `{tile}`.
  Effekte: `money` und `each` (`amount`, auch negativ), `move` (`to`), `steps` (`by`), `nearest` (`kind`: `station`/`utility`, `rent`), `repairs` (`house`, `hotel`), `jail`, `pardon`.
- **Regeln** unter `rules`: `cash`, `salary`, `bail`, `bidSteps`, `doubleSalaryOnGo`, `parkingPot`, `turboStartingProperties` (0–4), `turboRoundLimit` (0 = ohne).
- **Aussehen** unter `theme`: `lighting` = `day`, `sunset`, `night` · `boardStyle` = `classic`, `wood`, `dark` · `palette` = `board`, `tile`, `ink`, `frame`, `accent`, `table`.
- **Längen:** Titel und Namen 24 Zeichen, `short` 12, Währung 8, Kartentext 140.

## 2. Eigene Bilder, Figuren und Töne

Ordner mit der ID der Edition anlegen: `public/assets/monopoly/local/wg/` (privat) oder `public/assets/monopoly/wg/` (eingecheckt). Der Dateiname entscheidet, eintragen musst du nur Figuren. Auch `classic` selbst lässt sich so umgestalten.
**Neue Dateien gelten erst nach einem neuen `npm start`**, weil der Build sie nach `dist/` kopiert.

```text
wg/
  board/   center.png  2048 × 2048, Boden unter der Stadt     table.png  1024 × 1024, Tisch
           frame.png   1024 × 1024, Brettrand                 logo.png   rund 960 × 270, transparent, Tafel im Park
  tiles/   0.png … 39.png   rund 320 × 240 (Ecken 512 × 390), Bildfläche des Felds
  cards/   chance.png  chest.png   768 × 512, Kartenrücken
  tokens/  toaster.glb  mimi.png   Spielfiguren, Namen frei
  models/  house.glb  hotel.glb  jail.glb  diorama.glb (ersetzt die ganze Stadt)
  audio/   music.mp3  roll  hop  buy  rent  build  sell  card  jail  auction  trade  bankrupt  win
```

Bilder dürfen `.png`, `.webp` oder `.jpg` sein, Modelle `.glb` oder `.gltf`, Töne `.mp3`, `.ogg` oder `.wav`, je Datei bis 25 MB. Figuren kommen zusätzlich in die JSON-Datei:

```json
"tokens": { "list": [
  { "id": "ich", "name": "Eigene Figur", "type": "cast" },
  { "id": "toaster", "name": "Toaster", "type": "glb", "file": "toaster.glb", "icon": "🍞", "yaw": 90 },
  { "id": "katze", "name": "Mimi", "type": "standee", "file": "mimi.png", "height": 1.1 }
] }
```

- **`standee`** macht aus einem freigestellten Bild einen Aufsteller auf farbigem Sockel. Transparenter Hintergrund, etwa 512 px hoch.
- **`glb`** wird automatisch skaliert, zentriert und auf den Boden gestellt. `height` 0,5–1,5, `yaw` dreht in Grad, bis die Figur nach vorn schaut, `base: false` lässt den farbigen Ring weg.
- **`cast`** ist die eigene Figur aus der Lobby und als einzige mehrfach wählbar. Gewählt wird vor dem Start am Handy, `"assign": "seat"` verteilt stattdessen nach Platz.
- **Export** als glTF 2.0 **ohne** Draco-, Meshopt- oder KTX2-Kompression, möglichst unter 20 000 Dreiecken je Figur. Ein `diorama` hat 8,2 × 8,2 Feldbreiten Platz und wird höchstens 3,2 hoch. Lass vorn Mitte (Würfel) und vorn links und rechts (Karten) frei und halte es hinten niedrig, sonst verdeckt es Felder.
- **Abschalten:** `"board": { "logo": null }` (ebenso `models`, `audio`) unterdrückt eine geerbte Datei, ein Dateiname statt `null` nennt eine andere.

> Alles unter `public/` kann jeder abrufen, der den Server erreicht, auch aus `local/`. Leg dort nichts Vertrauliches ab.

## 3. Eigene 3D-Welt

Eine Datei `src/client/monopoly/themes/<name>.theme.ts` genügt, sie wird von selbst gefunden. Am einfachsten übernimmst du `classic-city` und ersetzt einzelne Teile, hier die Stadt durch einen Vulkan (`vulkan.theme.ts`):

```ts
import * as T from "three";
import classicCity from "./classic-city.theme.ts";
import type { MonopolyThemePlugin } from "./types.ts";

export default (): MonopolyThemePlugin => ({
  ...classicCity(),
  id: "vulkan",
  buildCenterpiece({ kit: k }) {
    const root = new T.Group();
    const rock = new T.Group();
    k.tube(rock, "#5b4a45", 0, 0.7, -1.2, 1.8, 1.4, 0.5, 9);
    k.batch(rock);
    const lava = new T.Group();
    k.ball(lava, "#ff7a2c", 0, 0, 0, 0.45);
    k.batch(lava, true); // true = leuchtet
    lava.position.set(0, 1.4, -1.2);
    root.add(rock, lava);
    return {
      root,
      update(_, { t, moving }) {
        if (moving) lava.scale.setScalar(1 + 0.05 * Math.sin(t * 3));
      },
    };
  },
});
```

In der Edition `"theme": { "plugin": "vulkan" }` eintragen, dann `npm start`.

| Teil | Aufgabe |
|---|---|
| `buildEnvironment` | Himmel, Licht, Tisch; gibt die Sonne als `sun` zurück |
| `buildBoardFrame` | Sockel, Rand, Boden der Brettmitte |
| `renderTileFace` | malt ein Feld in ein Canvas, Unterkante nach außen |
| `buildCenterpiece` | die Welt in der Mitte, 9 × 9 Feldbreiten |
| `buildBuilding` | ein Haus und ein Hotel als Muster |

- Eine Einheit ist eine Feldbreite, `y = 0` die Brettfläche, `+z` zeigt zum Betrachter. In `ctx.keepOut` (Würfel, Karten) nichts höher als 0,05 bauen, hinten niedrig bleiben.
- `ctx.palette`, `ctx.lighting`, `ctx.boardStyle` und `ctx.images` kommen aus der Edition. Eigene Texturen über `ctx.own(…)` anlegen, dann räumt die Engine sie auf. Alles unter `root` wird ohnehin freigegeben.
- Bewegung nur aus `t` und nur, solange `moving` gilt. Sonst wünscht das Gerät reduzierte Bewegung.
- Wirft ein Theme einen Fehler, übernimmt `classic-city`.

## Häufige Meldungen

| Meldung | Lösung |
|---|---|
| `id: muss „wg“ heißen wie die Datei` | `id` und Dateiname angleichen |
| `extends: „clasic“ gibt es nicht` | Tippfehler in der Eltern-ID |
| `Expected ',' or '}' …` | JSON-Syntax: Komma fehlt oder ist zu viel, Kommentare sind nicht erlaubt |
| `tiles.39.rent: muss ansteigen` | sechs Werte, jeder größer als der davor |
| `labels.hous: ist unbekannt und wird ignoriert` | Tippfehler im Schlüssel, der Rest gilt trotzdem |
| `tokens/toaster.glb fehlt, es gilt der Ersatz` | Datei liegt woanders oder `npm start` fehlt noch |
| `… ist komprimiert (Draco) …` | ohne Kompression neu exportieren |
| `… größer als 25 MB` | Texturen verkleinern |
| `Monopoly-Theme „x“ gibt es nicht` | Datei muss `x.theme.ts` heißen, danach `npm start` |
