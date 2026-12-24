# Spec: „Augenmaß“ – Größen schätzen per Slider

Stand: 23.12.2026 · Status: freigegeben, M4 umgesetzt · intern `kind: "scale-guess"`, Raumfeld und Ansicht `scale`, Event `scale`, CSS-Wurzel `.sg`

Alle sehen dasselbe Referenzobjekt und skalieren am Handy verdeckt ein Zielobjekt daneben. Der Fernseher legt erst zur
Auflösung alle Tipps übereinander und lässt dann die echte Größe einrasten. 1–8 Personen, reines 2D.
Eigene Festlegungen, die der Auftrag offenließ, sind mit **[Annahme]** markiert, Abweichungen vom Auftrag stehen in Abschnitt 7.

## 1. Regeln und Mathematik

### 1.1 Setup und Teilnehmer

| Option | Werte | Standard |
|---|---|---|
| Runden | 1 / 5 / 8 | 1 |

- Mit „Los geht’s“ spielen alle mit, die dann verbunden sind (mindestens eine Person). Es gibt keine Auswahl am Tisch.
- Ein Raum hat höchstens acht Plätze. Zuschauer sind deshalb nur Personen, die während der Partie beitreten.
- **Solo:** dieselben Regeln ohne Rundenbonus. Der Endstand zeigt Punkte, mittlere Abweichung und den besten Tipp.
- Eine Revanche behält die Rundenzahl und meidet die Objekte der letzten Partie, solange genug andere übrig sind.

### 1.2 Phasen

```text
setup ─begin─▶ intro ─2,5 s─▶ guess ─alle eingeloggt / Zeit─▶ reveal ─7–9 s─▶ intro (nächste Runde)
                                                                        └─ letzte Runde ─▶ finished
```

| Phase | Dauer | Fernseher | Handy |
|---|---|---|---|
| `setup` | bis `begin` | Rundenzahl, Mitspieler, Kurzregel | „Gleich geht’s los“ |
| `intro` | 2,5 s | beide Objekte in getrennten Rahmen, gleich groß, nur mit Namen, ohne Hinweis auf die Messachse | Rundentyp und beide Namen |
| `guess` | 20 s | dieselben neutralen Karten, Countdown, Einlogg-Status | Bühne, Slider, „Einloggen“ |
| `reveal` | 7–9 s | Tipps, dann Wahrheit mit Maßlinien (1.7) | bis zum Einrasten „Schau auf den Fernseher“, danach das eigene Ergebnis |
| `finished` | bis Revanche | Rangliste und Auszeichnungen | eigener Platz und eigene Auszeichnungen |

Die Partie dauert bei 1 / 5 / 8 Runden höchstens etwa 0,5 / 2,6 / 4,2 Minuten (Rechenwert, volle 20 s und 9 s je Runde).

**Gleich groß in `intro` und `guess`** heißt: Beide Objekte werden in ein gleich großes Quadrat eingepasst, sodass ihre jeweils
**längere** Seite gleich lang ist. Der Rahmen hängt nur vom `aspectRatio` ab, nie von einer echten Größe.

### 1.3 Rundentypen

`r = sizeMm(Ziel) / sizeMm(Referenz)` ist das wahre Verhältnis, gemessen an den Bezugsachsen beider Objekte.

Eine einzelne Runde ist immer Klassik. Kette und Zoom-Schock gibt es erst ab fünf Runden.

| Typ | Runden bei 5 / 8 | Verhältnis | Besonderheit |
|---|---|---|---|
| `classic` Klassik | alle übrigen | 1 : 5 bis 5 : 1, mindestens Faktor 1,1 | verschiedene Kategorien |
| `chain` Kette | 3 / 4, 7 | wie Klassik | das Ziel der Vorrunde wird Referenz |
| `zoom` Zoom-Schock | letzte Runde | 1 : 12 bis 12 : 1, mindestens Faktor 3 | Basispunkte zählen doppelt |

- In der Kette kennt die Couch die Größe der Referenz aus der letzten Auflösung. Der Fernseher zeigt nur das Banner
  „Kette: bekannt aus Runde 3“, nicht noch einmal das Maß.
- Beinahe-gleich-Paare (Faktor 1,1 bis 1,25, etwa Mensch und T-Rex-Schädel) sind gewollte Fallen, aber höchstens eine pro Partie.

### 1.4 Slider

Normierter Wert `s ∈ [0, 1]`, Fenster `[fMin, fMax]`, Spannweite `K = fMax / fMin`:

```text
f(s) = fMin · (fMax / fMin)^s          Faktor der Anzeige: Zielachse / Referenzachse
s(f) = ln(f / fMin) / ln(fMax / fMin)
t    = f(s) des Tipps
```

Gleiche Strecke bedeutet gleichen Faktor. Mit `K = 24` ist eine Verdopplung immer 21,8 % des Sliderwegs, ein Feinschritt
`±0,005` ändert die Größe um 1,6 %. Der nächste erreichbare Wert liegt also höchstens 0,8 % neben der Wahrheit.

**Fenster je Runde (Server):**

```text
W  = ln 24                       feste Spannweite, bei allen Typen gleich
F  = 60                          äußerste Darstellung: fMin ≥ 1/60 und fMax ≤ 60
lo = max(0,18; 1 − (ln F − ln r) / W)
hi = min(0,82; (ln r + ln F) / W)
sTrue  = lo + (hi − lo) · u      u gleichverteilt, Auflösung mindestens 2^32 Schritte
fMin   = r · 24^(−sTrue), gerundet auf 4 gültige Stellen
fMax   = fMin · 24, gerundet auf 4 gültige Stellen
start  = 0,10 + 0,80 · u'        eigener Zufallswert, unabhängig von sTrue
```

- Gerechnet wird überall mit den **gerundeten** Grenzen, am Server wie am Handy. So sehen beide denselben Faktor.
- `sTrue` darf nicht auf einem groben Raster liegen. Bei 0,01er-Schritten blieben nur 65 Kandidaten für `r`, und man
  könnte prüfen, welcher davon zu runden Größen passt.
- Die Grenze `F` hält beide Objekte sichtbar. Ohne sie wäre die Referenz am oberen Anschlag bei `r = 12` nur noch 1/163 so
  groß wie das Ziel. In der Klassik bleibt für `sTrue` mindestens eine Spanne von 0,60, im Zoom-Schock von 0,33.
- **Alle** erhalten dasselbe Fenster und dieselbe Startposition. Eigene Fenster je Spieler wären schlechter: Wer zwei Fenster
  vergleicht, könnte `r` enger eingrenzen.

**Was das Fenster verrät:** `r` liegt immer zwischen `fMin · 24^0,18` und `fMin · 24^0,82`, der genaue Wert ist nicht berechenbar.
Probelauf mit dem Katalog aus 3.4 und je 20 000 bis 40 000 Runden, Basispunkte im Mittel:

| Strategie ohne Schätzen | Klassik | Zoom-Schock (vor Verdopplung) |
|---|---|---|
| Startposition einloggen | 354 | 357 |
| immer Slidermitte | 466 | 507 |
| nur wissen, was größer ist, dann stets derselbe Faktor (2,2 bzw. 5,9) | 601 | 637 |
| dazu das Fenster per Rechner optimal ausnutzen | 723 | 706 |

Das Fenster bringt einem Rechner also höchstens rund 120 Punkte gegenüber gesundem Menschenverstand. Der Rest der
Punkte kommt aus der Punkteformel, nicht aus einem Leck.

### 1.5 Wertung

```text
e = |ln(t / r)|
P = round(1000 · exp(−3,5 · e²))       im Zoom-Schock verdoppelt
```

| Faktor daneben (egal in welche Richtung) | 1,03 | 1,1 | 1,25 | 1,5 | 2 | 3 |
|---|---|---|---|---|---|---|
| Basispunkte | 997 | 969 | 840 | 562 | 186 | 15 |

- **Rundenbonus:** +100 für den kleinsten Fehler `e`, nur bei mindestens zwei Tipps. Bei exakt gleichem `e` erhalten ihn alle
  Betroffenen. Er wird im Zoom-Schock nicht verdoppelt **[Annahme]**.
- **Punktlandung:** Abzeichen ohne Extrapunkte bei `e < ln 1,03` (≈ 0,02956).
- **Kein Tipp:** 0 Punkte, keine Silhouette, zählt nicht für Bonus und Auszeichnungen.
- **Anzeige der Abweichung:** immer in Prozent des wahren Maßes, `pct = round(|t / r − 1| · 100)`: „34 % zu groß“,
  „22 % zu klein“, bei `pct = 0` „0 % · Punktlandung!“. Nie als Faktor und nie ohne Zahl. Ein Tipp mit Abzeichen und `pct > 0`
  zeigt die Prozentzahl und dazu „Punktlandung!“. Die Punkte bleiben symmetrisch nach `e`, auch wenn 2× als „100 % zu groß“
  und 0,5× als „50 % zu klein“ erscheinen.
- **Sieg:** höchste Punktzahl, Gleichstand wird geteilt.

### 1.6 Auszeichnungen

| Titel | Bedingung |
|---|---|
| Laser-Auge | kleinster Fehler `e` eines einzelnen Tipps |
| Größenwahnsinnig | größtes `ln(t / r)`, mindestens `ln 1,1` |
| Minimalist | kleinstes `ln(t / r)`, höchstens `−ln 1,1` |

Jede nennt Person, Runde, Objekt und Abweichung. Eine Person kann mehrere bekommen; bei Gleichstand gilt der frühere Tipp, danach der
kleinere Platz. Erfüllt niemand die Bedingung, entfällt der Titel.

### 1.7 Ablauf der Auflösung

Mit `n` Tipps, alle Zeiten ab Beginn von `reveal`:

```text
Vorlauf  600 ms
Tipps    je d = min(600; 3600 / n) ms, größte Abweichung zuerst, bei Gleichstand nach Platz
snapAt = 600 + n · d + 300              Wahrheit rastet ein, Punkte werden gebucht
total  = max(7000; snapAt + 4500)       n = 1: 7,0 s · n = 8: 9,0 s
```

### 1.8 Ausfälle

| Fall | Verhalten |
|---|---|
| Spieler offline in `guess` | Nach 3 s wartet niemand mehr auf ihn (kurze Sperre des Handys) **[Annahme]**. Sein letzter Entwurf zählt, sonst kein Tipp. |
| Rückkehr vor Ende von `guess` | Bühne mit letztem Entwurf, oder die Sperre, falls schon eingeloggt |
| Rückkehr später | aktuelle Phase, in der nächsten Runde normal dabei |
| Fernseher offline | alles pausiert mit Restzeit, Handys zeigen „Pause – der Fernseher fehlt“ |
| Alle Mitspieler offline | ebenfalls Pause, damit keine Leerrunden laufen; gilt auch im Solo |
| Host beendet | vorhandenes `leave(id)` in jeder Phase, `dispose()` stoppt den Takt |

## 2. Server, Protokoll und Zero-Leak

### 2.1 Dateien

| Datei | Inhalt |
|---|---|
| `src/shared/scale.ts` | Typen, Konstanten, reine Mathematik: `factor`, `positionOf`, `box`, `fit`, `errorOf`, `basePoints`, `revealTiming` |
| `src/shared/scaleCatalog.ts` | öffentliche Metadaten der Objekte, alphabetisch nach `id` |
| `src/client/scale/art/*.ts` | SVG-Daten je Kategorie (reine Daten in `.ts`, damit der Node-Test sie laden kann; `.tsx` kann er nicht) |
| `src/server/scaleData.ts` | **geheim:** `sizeMm`, `approx`, Quelle je Objekt |
| `src/server/scalePairs.ts` | Planer der Partie und `makeWindow(r, rng)` |
| `src/server/scale.ts` | Klasse `ScaleGuess`: Zustandsautomat, 100-ms-Takt, `dispose()` |
| `src/server/scaleView.ts` | einzige Stelle, an der Ansichten entstehen |
| `src/client/scale/` | `ScaleGame.tsx`, `Screen.tsx`, `Pad.tsx`, `Stage.tsx`, `sound.ts`, `scale.css` |
| `tests/scale.test.ts` | einzige neue Testdatei (M4) |

### 2.2 Änderungen an bestehenden Dateien

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.scale`, `"scale-guess"` in `start`, Event `scale` |
| `src/server/lobby.ts` | Feld in `Room`, beide Ansichten, Sperre in `character`, `previous`-Kette und Mindestzahl 1 in `start` (heute pauschal 2 außer `cah`), Abräumen in den Zweigen `lobby`, `platformer` und allgemein, `leave`, Handler |
| `src/shared/gameCatalog.ts` | Eintrag in `show` mit `minPlayers: 1`, `maxPlayers: 8`, „1–8 Personen“, „3–6 Min.“, dazu `allGameKinds` |
| `src/client/main.tsx` | Route, `gameId`-Kette, Hinweistext unter der Spielauswahl („alle anderen Spiele mindestens zwei“ stimmt dann nicht mehr) |
| `src/client/music.ts` | Zweig in `resolveMusic`, nutzt den vorhandenen Track `estimate`; kein neuer Track |
| `tests/catalog.test.ts` | Solo startbar sind dann `scale-guess` **und** `platformer` |
| `tests/leave.test.ts` | `"scale"` in `fields`, `["scale-guess", 1]` in `kinds` |
| `README.md` | Regeln, Einleitungssatz zur Mindestzahl, in M4 die ausgeführten Prüfungen |

### 2.3 Aktionen

```ts
// ClientEvents
scale: (id: string, step: number, action: ScaleAction) => void;

export type ScaleAction =
  | { type: "setup"; rounds: 1 | 5 | 8 }    // Host, nur setup
  | { type: "begin" }                       // Host, nur setup
  | { type: "draft"; s: number }            // Mitspieler, nur guess
  | { type: "lock"; s: number };            // Mitspieler, nur guess, endgültig
```

- Der Platz kommt immer aus der Sitzung. `step` steigt bei jedem Phasenwechsel, alte Pakete laufen ins Leere.
- `s` muss eine endliche Zahl in `[0, 1]` sein und wird auf vier Nachkommastellen gerundet. Alles andere wird still verworfen.
- **`draft`** sendet das Handy beim Loslassen, nach Feintuning (300 ms gebündelt) und einmal bei Anzeige 0. Ein Entwurf
  löst **nie** `notify()` aus: Sonst sähe jeder an den eintreffenden Ansichten, wer gerade schiebt.
- Nach Anzeige 0 nimmt der Server noch 300 ms lang `draft` und `lock` an, danach wertet er den letzten Entwurf. So zählt auch, wer
  beim Ablauf noch zieht.
- `lock` löst `notify()` aus, denn der Einlogg-Status ist öffentlich. Haben alle Erwarteten eingeloggt, folgt sofort `reveal`.

### 2.4 Ansicht

```ts
export type ScalePhase = "setup" | "intro" | "guess" | "reveal" | "finished";
export type ScaleKind = "classic" | "chain" | "zoom";

export type ScaleView = {
  id: string;
  step: number;
  phase: ScalePhase;
  paused?: "tv" | "players";
  round: number;
  rounds: 5 | 8 | 12;
  kind?: ScaleKind;
  pair?: { ref: string; target: string };              // nur IDs aus dem öffentlichen Katalog
  clock?: { left: number; total: number };             // nur guess
  beat?: { elapsed: number; total: number; snapAt: number }; // nur reveal
  seats: { seat: number; name: string; character: number; online: boolean; points: number; locked: boolean }[];
  reveal?: ScaleReveal;
  awards?: ScaleAward[];                               // nur finished
  average?: number;                                    // nur finished im Solo: mittlere Abweichung in Prozent
  winners?: number[];                                  // nur finished
  me?: ScaleMe;                                        // nur Handy
};

export type ScaleReveal = {
  refMm: number; refApprox: boolean;
  targetMm: number; targetApprox: boolean;
  ratio: number;
  tips: { seat: number; factor: number; error: number; points: number; bonus: boolean; bullseye: boolean }[];
};

export type ScaleMe = {
  seat: number;
  spectator: boolean;
  window?: { fMin: number; fMax: number };             // nur guess, nur solange nicht eingeloggt
  start?: number;                                      // wie window
  draft?: number;                                      // eigener letzter Entwurf, wie window
};

export type ScaleAward = {
  kind: "laser" | "mega" | "mini";
  seat: number; round: number; target: string; factor: number; ratio: number;
};
```

`tips` steht schon in Aufdeckreihenfolge. `points` in `seats` steigt erst bei `snapAt`, sonst verriete die Rangliste das Ergebnis.

### 2.5 Wer bekommt was

| Feld | Fernseher | Mitspieler | Zuschauer |
|---|---|---|---|
| Paar-IDs, Rundentyp, Uhr, `locked` | ab `intro` | ab `intro` | ab `intro` |
| `window`, `start`, eigener `draft` | nie | in `guess` bis zum Einloggen | nie |
| eigener Tipp nach dem Einloggen | ab `reveal` | erst ab `snapAt` | erst ab `snapAt` |
| `sizeMm`, `r`, fremde Tipps | ab `reveal` | erst ab `snapAt` | erst ab `snapAt` |
| `sTrue`, Plan der nächsten Runden | nie | nie | nie |

Der Fernseher braucht alle Werte schon zu Beginn der Auflösung für Reihenfolge und Kamera. Die Handys bekommen sie zum Einrasten in einer
zweiten Ansicht, damit niemand die Pointe vom Handy abliest.

### 2.6 Zero-Leak-Garantie

1. **Trennung im Code:** `sizeMm` steht nur in `scaleData.ts`. `src/client` und `src/shared` importieren nichts aus `src/server`.
2. **Whitelist statt Spread:** `scaleView.ts` baut jedes Feld einzeln auf. Runde, Plan, `r`, `sTrue` und Tipps liegen in einem
   `#secret`-Feld. `projectPublic` bekommt es gar nicht, nur `projectReveal` und `projectMe`.
3. **Keine Maße in der Zeichnung:** Die längere Seite jeder `viewBox` ist immer 1000. Eine in Millimetern gezeichnete `viewBox` wie
   `0 0 85.6 54` wäre bereits die Lösung.
4. **Keine Maße im Text:** keine Längen in Namen, IDs oder Kommentaren des Client-Katalogs. Deshalb „Kleiner Seecontainer“ statt
   „20-Fuß-Container“ und „Diskette“ ohne Zollangabe. Mengenangaben wie „1-Euro“ sind erlaubt.
5. **Keine Ordnung nach Größe:** Katalog, SVG-Daten und IDs sind alphabetisch bzw. sprechend, nie nach Größe nummeriert.
6. **Kein Vorladen einzelner Objekte:** Alle Zeichnungen kommen in einem gemeinsamen Chunk. Einzelne Anfragen würden kommende Runden verraten.
7. **Neutrales Raster:** Ein Kästchen ist ein Zehntel der Referenzachse, nie eine echte Länge.

**Grenze der Garantie:** Größen realer Dinge lassen sich nachschlagen. Geschützt ist die Partie gegen Blicke in Netzwerk, Speicher und
Bundle, nicht gegen eine Suchmaschine. Die 20 Sekunden sind dagegen das wirksamste Mittel.

### 2.7 Lebenszyklus

- Ein `setInterval` mit 100 ms (`.unref()`) zählt alle Fristen in Spielzeit herunter, wie in `kniffel.ts`. Bei Pause bleibt die
  Spielzeit stehen. `notify()` folgt nur bei Setup-Änderung, Phasenwechsel, Einloggen, Einrasten, Pausenwechsel und einmal bei 5 s Restzeit (4.5).
- Der Takt startet mit `begin` und endet in `finished` und `dispose()`.
- Konstruktor wie bei `Kniffel`: `(players, notify, online, previous?, rng = cryptoRng)`. `carry()` liefert Rundenzahl und zuletzt
  benutzte Objekte für die Revanche. `Rng` kommt aus `src/server/tavern/rng.ts`.
- Ein Wechsel des Verbindungsstatus braucht keinen eigenen Aufruf: Der Takt liest `online(seat)`.

## 3. Kalibrierung, Katalog und Paarung

### 3.1 Objektvertrag

```ts
// src/shared/scaleCatalog.ts – öffentlich
export type ScaleObject = {
  id: string;
  name: string;
  category: ScaleCategory;
  axis: "height" | "width" | "diameter";
  anchor: "bottom" | "center";
  aspectRatio: number;      // Breite / Höhe der viewBox
};

// src/client/scale/art/*.ts – öffentlich
// `calibrate` in art/draw.ts vermisst den Umriss und legt ihn randlos in die Box aus dem Katalog.
export type Art = {
  width: number; height: number;                // Ursprung 0 0, längere Seite = 1000
  base: Tone;                                   // Grundton des Umrisses
  silhouette: string;                           // geschlossener Umriss, nur M L C Q Z in absoluten Koordinaten
  layers: { d: string; tone: Tone; line?: number }[]; // `line` = Strich statt Fläche, Tone = feste Palette, höchstens etwa 40 Pfade
};

// src/server/scaleData.ts – geheim
export type ScaleSize = { sizeMm: number; approx: boolean; source: string };
```

**Randlos heißt:**

- Der Umriss berührt alle vier Kanten der `viewBox`, Toleranz 0,5 % der jeweiligen Seite. Keine `layers` ragen hinaus.
- `sizeMm` misst genau die Kante, die `axis` nennt: `width` die Breite, `height` die Höhe der Box. Eine Schulterhöhe taugt
  nur, wenn die Schulter der höchste Punkt der Zeichnung ist (Elefant mit gesenktem Kopf).
- `diameter` nur bei runden Objekten mit `aspectRatio` 1. Anbauten wie Henkel oder Antennen schließen `diameter` aus.
- Frontal- oder Seitenansicht ohne Perspektive. Die zweite Dimension weicht höchstens 3 % vom echten Seitenverhältnis ab.
- Konturlinien liegen **innen**: doppelte Strichstärke, mit dem eigenen Umriss als `clipPath` beschnitten. Ein mittiger 3-px-Strich
  würde ein 40 px großes Objekt um gut 7 % vergrößern.

### 3.2 Von Achse und Seitenverhältnis zu Pixeln

Box eines Objekts, bezogen auf Bezugsachse = 1:

| `axis` | Breite `w` | Höhe `h` |
|---|---|---|
| `height` | `aspectRatio` | 1 |
| `width` | 1 | `1 / aspectRatio` |
| `diameter` | 1 | 1 |

Referenz `(w1, h1)`, Ziel `(w2, h2)`, Bühne `B × H` in CSS-Pixeln, Abstand `g` (Handy 20, TV 40), Faktor `f`:

```text
uRuhe = min(0,50 · (B − g) / w1;  0,62 · H / h1)
u(f)  = min(uRuhe;  (B − g) / (w1 + f · w2);  H / max(h1, f · h2))

Referenz: Breite u · w1,      Höhe u · h1
Ziel:     Breite u · f · w2,  Höhe u · f · h2
```

- `u` gilt für Referenz, Ziel und Raster zugleich. Das Verhältnis der Achsen auf dem Schirm ist damit immer exakt `f`, für `f = r`
  also exakt das Verhältnis der `sizeMm`. Pixelwerte werden nicht gerundet.
- **Auto-Zoom:** Kleine Ziele lassen die Referenz in Ruhe (`uRuhe`). Wird das Ziel zu breit oder zu hoch, greift einer der beiden anderen
  Terme, und alles schrumpft gemeinsam. `u(f)` ist stetig, es gibt keinen Sprung.
- **Breit gegen hoch:** Breite und Höhe werden getrennt geprüft. Ein Baguette stößt an die Breite, ein Fernsehturm an die Höhe.
- **Ausrichtung:** Stehen beide Objekte (`anchor: "bottom"`), teilen sie eine Standlinie. Hat eines `center`, liegen beide auf einer
  gemeinsamen Mittellinie. Das Paar wird waagerecht zentriert.
- **Raster:** Kästchen `u / 10`. Unter 14 px wird jeweils verdoppelt, die wegfallenden Zwischenlinien blenden vorher weich aus
  (nur beim Verdoppeln liegen die groben Linien immer auf den feinen).
- **Winzige Objekte:** Unter 14 px Achslänge zeigt ein Fundpfeil mit Namen auf das Objekt. Das Objekt selbst wird nie vergrößert.

Beispiel Handy, Bühne 358 × 400, Referenz Pizza (1 × 1), Ziel Weinflasche (0,25 × 1), `f = 0,94`: `uRuhe = min(169; 248) = 169`, die anderen
Terme sind größer. Pizza 169 × 169 px, Flasche 39,7 × 158,9 px, Achsverhältnis 158,9 / 169 = 0,94.

### 3.3 Paarung

Der Server plant beim `begin` die ganze Partie und hält den Plan geheim.

1. Finale zuerst ziehen (`zoom`), danach Runde 1 bis n − 1. In Kettenrunden ist die Referenz das Ziel der Vorrunde.
2. Erlaubt ist ein Paar nur, wenn
   - das Verhältnis im Band des Rundentyps liegt (Vergleich mit Toleranz 1e-9),
   - die Kategorien verschieden sind; Ausnahme: Bauwerk mit Bauwerk,
   - das kleinere Objekt beim **wahren** Verhältnis auf der Referenzbühne 358 × 400 mindestens 12 px misst,
   - beide Objekte in dieser Partie neu sind (in der Kette nur das Ziel).
3. Zusätzlich gelten je Partie: höchstens ein Beinahe-gleich-Paar, höchstens zwei reine Bauwerk-Paare, und in mindestens einem Drittel der
   Runden ist das Ziel größer, in mindestens einem Drittel kleiner.
4. Führt ein Zug in eine Sackgasse, beginnt der Planer neu, bis zu 60-mal je Stufe:

| Stufe | Regeln |
|---|---|
| 0 | alle, dazu keine Objekte der letzten Partie |
| 1 | ohne letzte Partie und ohne Punkt 3 |
| 2 | Objekte dürfen nach vier Runden wiederkommen |
| 3 | Objekte dürfen jederzeit wiederkommen, nur nicht dasselbe Paar |

Bauwerke brauchen keine Sonderregel: Das Band 1 : 5 trennt sie von selbst vom Haushalt.

**Probelauf** mit dem Katalog aus 3.4 (Wegwerfskript, 150 Partien je Länge, ohne Rücksicht auf eine vorige Partie): etwa 635 erlaubte Paare
für Klassik, 519 für den Zoom-Schock. Stufe 0 gelang immer, im Mittel nach 1 bis 2 Versuchen, höchstens nach 6. Jedes Objekt
hat mindestens drei Klassik-Partner. Mit den 20 Startobjekten aus M1 gelingen 5 und 8 Runden auf Stufe 0.

### 3.4 Katalog (100 Objekte)

`sizeMm` steht hier als Arbeitsgrundlage für `scaleData.ts` und gehört in keine Datei unter `src/client` oder `src/shared`. „≈“ setzt `approx`
und erscheint so auch in der Auflösung. `aspectRatio` ist ein Richtwert, verbindlich ist die fertige Zeichnung nach 3.1. „M1“ = Startkatalog.

**Alltag & Haushalt** (14)

| `id` | Name | `axis` | `anchor` | `aspectRatio` | `sizeMm` | M1 |
|---|---|---|---|---|---|---|
| `euromuenze` | 1-Euro-Münze | `diameter` | center | 1 | 23,25 |  |
| `golfball` | Golfball | `diameter` | bottom | 1 | 42,67 | ● |
| `batterie` | AA-Batterie | `height` | bottom | 0,287 | 50,5 |  |
| `zauberwuerfel` | Zauberwürfel | `height` | bottom | 1 | 57 |  |
| `kreditkarte` | Kreditkarte | `width` | center | 1,586 | 85,6 | ● |
| `fussball` | Fußball | `diameter` | bottom | 1 | ≈ 220 | ● |
| `schallplatte` | Schallplatte (LP) | `diameter` | center | 1 | 302 |  |
| `geige` | Geige | `width` | center | 2,85 | ≈ 590 |  |
| `waschmaschine` | Waschmaschine | `height` | bottom | 0,706 | 850 | ● |
| `europalette` | Europalette | `width` | bottom | 8,333 | 1200 |  |
| `zimmertuer` | Zimmertür | `height` | bottom | 0,433 | 1985 | ● |
| `telefonzelle` | Rote Telefonzelle | `height` | bottom | 0,36 | 2515 |  |
| `konzertfluegel` | Konzertflügel | `width` | bottom | 2,7 | 2740 |  |
| `fussballtor` | Fußballtor | `width` | bottom | 3 | 7320 |  |

**Tiere & Urzeit** (15)

| `id` | Name | `axis` | `anchor` | `aspectRatio` | `sizeMm` | M1 |
|---|---|---|---|---|---|---|
| `marienkaefer` | Marienkäfer | `width` | center | 1,25 | ≈ 7 |  |
| `honigbiene` | Honigbiene | `width` | center | 1,6 | ≈ 13 |  |
| `bienenelfe` | Bienenelfe (Kolibri) | `width` | center | 1,5 | ≈ 57 |  |
| `igel` | Igel | `width` | bottom | 1,7 | ≈ 250 |  |
| `kaiserpinguin` | Kaiserpinguin | `height` | bottom | 0,42 | ≈ 1000 | ● |
| `strauss` | Strauß | `height` | bottom | 0,6 | ≈ 2500 |  |
| `albatros` | Wanderalbatros | `width` | center | 7 | ≈ 3100 |  |
| `elefant` | Afrikanischer Elefant | `height` | bottom | 1,5 | ≈ 3200 | ● |
| `weisserhai` | Weißer Hai | `width` | center | 3,2 | ≈ 4500 |  |
| `giraffe` | Giraffe | `height` | bottom | 0,5 | ≈ 5300 | ● |
| `trex` | T-Rex | `width` | bottom | 3 | ≈ 12 300 | ● |
| `blauwal` | Blauwal | `width` | center | 5,5 | ≈ 25 000 | ● |
| `walauge` | Blauwal-Auge | `diameter` | center | 1 | ≈ 109 |  |
| `trexzahn` | T-Rex-Zahn | `height` | center | 0,3 | ≈ 300 |  |
| `trexschaedel` | T-Rex-Schädel | `width` | bottom | 1,5 | ≈ 1500 |  |

**Essen & Trinken** (11)

| `id` | Name | `axis` | `anchor` | `aspectRatio` | `sizeMm` | M1 |
|---|---|---|---|---|---|---|
| `reiskorn` | Reiskorn | `width` | center | 3,5 | ≈ 7 |  |
| `kaffeebohne` | Kaffeebohne | `width` | center | 1,35 | ≈ 10 |  |
| `huehnerei` | Hühnerei | `height` | bottom | 0,77 | ≈ 57 |  |
| `getraenkedose` | Getränkedose | `height` | bottom | 0,578 | 115,2 | ● |
| `brezel` | Brezel | `width` | center | 1,35 | ≈ 160 |  |
| `banane` | Banane | `width` | center | 2,2 | ≈ 190 |  |
| `masskrug` | Maßkrug | `height` | bottom | 0,8 | ≈ 200 |  |
| `weinflasche` | Weinflasche | `height` | bottom | 0,25 | ≈ 300 | ● |
| `pizza` | Pizza | `diameter` | center | 1 | ≈ 320 | ● |
| `bierfass` | Bierfass (Keg) | `height` | bottom | 0,767 | ≈ 532 |  |
| `baguette` | Baguette | `width` | center | 10 | ≈ 650 |  |

**Technik & Fahrzeuge** (13)

| `id` | Name | `axis` | `anchor` | `aspectRatio` | `sizeMm` | M1 |
|---|---|---|---|---|---|---|
| `diskette` | Diskette | `height` | center | 0,957 | 94 |  |
| `cd` | CD | `diameter` | center | 1 | 120 |  |
| `gameboy` | Game Boy | `height` | bottom | 0,608 | 148 |  |
| `fahrrad` | Fahrrad | `width` | bottom | 1,7 | ≈ 1800 | ● |
| `kaefer` | VW Käfer | `width` | bottom | 2,713 | 4070 | ● |
| `formel1` | Formel-1-Auto | `width` | bottom | 5,8 | ≈ 5500 |  |
| `seecontainer` | Kleiner Seecontainer | `width` | bottom | 2,338 | 6058 |  |
| `doppeldecker` | Londoner Doppeldeckerbus | `width` | bottom | 1,913 | 8380 | ● |
| `a380` | Airbus A380 | `width` | center | 3,02 | 72 700 |  |
| `iss` | Raumstation ISS | `width` | center | 1,49 | 109 000 |  |
| `saturn5` | Saturn-V-Rakete | `height` | bottom | 0,16 | 110 600 |  |
| `windrad` | Windrad | `height` | bottom | 0,6 | ≈ 200 000 |  |
| `titanic` | Titanic | `width` | bottom | 5 | 269 000 |  |

**Natur & Körper** (10)

| `id` | Name | `axis` | `anchor` | `aspectRatio` | `sizeMm` | M1 |
|---|---|---|---|---|---|---|
| `auge` | Menschliches Auge | `diameter` | center | 1 | ≈ 24 |  |
| `fichtenzapfen` | Fichtenzapfen | `width` | center | 3,2 | ≈ 130 |  |
| `straussenei` | Straußenei | `height` | bottom | 0,83 | ≈ 150 |  |
| `hand` | Menschliche Hand | `height` | center | 0,55 | ≈ 190 |  |
| `oberschenkel` | Oberschenkelknochen | `width` | center | 5 | ≈ 480 |  |
| `mensch` | Erwachsener Mensch | `height` | bottom | 0,3 | ≈ 1750 | ● |
| `sonnenblume` | Sonnenblume | `height` | bottom | 0,3 | ≈ 2000 |  |
| `kaktus` | Saguaro-Kaktus | `height` | bottom | 0,45 | ≈ 12 000 |  |
| `eiche` | Alte Eiche | `height` | bottom | 1 | ≈ 25 000 |  |
| `mammutbaum` | Riesenmammutbaum | `height` | bottom | 0,38 | 83 800 |  |

**Bauwerke & Monumente** (13)

| `id` | Name | `axis` | `anchor` | `aspectRatio` | `sizeMm` | M1 |
|---|---|---|---|---|---|---|
| `mauer` | Segment der Berliner Mauer | `height` | bottom | 0,333 | 3600 |  |
| `moai` | Moai der Osterinsel | `height` | bottom | 0,4 | ≈ 4000 |  |
| `hollywood` | Buchstabe des Hollywood-Schriftzugs | `height` | bottom | 0,8 | 13 700 |  |
| `brandenburgertor` | Brandenburger Tor | `height` | bottom | 2,404 | ≈ 26 000 | ● |
| `christus` | Christusstatue in Rio (ohne Sockel) | `height` | bottom | 0,93 | 30 000 |  |
| `pisa` | Schiefer Turm von Pisa | `height` | bottom | 0,35 | 57 000 |  |
| `freiheitsstatue` | Freiheitsstatue (mit Sockel) | `height` | bottom | 0,3 | 92 990 | ● |
| `bigben` | Big Ben | `height` | bottom | 0,14 | 96 000 |  |
| `cheops` | Cheops-Pyramide (heute) | `height` | bottom | 1,66 | 138 750 |  |
| `koelnerdom` | Kölner Dom | `height` | bottom | 0,4 | 157 000 |  |
| `eiffelturm` | Eiffelturm | `height` | bottom | 0,379 | 330 000 | ● |
| `fernsehturm` | Berliner Fernsehturm | `height` | bottom | 0,09 | 368 000 |  |
| `burj` | Burj Khalifa | `height` | bottom | 0,2 | 828 000 |  |

**Belegt** per Websuche am 23.12.2026: Bierfass (532 mm), Blauwal-Auge, T-Rex, T-Rex-Schädel, Mauersegment (3,60 × 1,20 m), Routemaster
(8,38 × 4,38 m), Golfball, Fußball, Getränkedose, Weinflasche, Türblatt, Waschmaschine, VW Käfer, Elefant, Giraffe, Blauwal, Brandenburger Tor,
Freiheitsstatue, Eiffelturm, Christusstatue (30 m Figur, 8 m Sockel), Cheops-Pyramide (heute 138,75 bis 139 m). Die Quellen zum Blauwal-Auge reichen von 8 bis 20 cm; hier gilt der
Guinness-Wert von 10,9 cm. Kaiserpinguin: Die oft genannten 115 cm sind die Körperlänge, stehend gemessen sind es eher 81 bis 97 cm, andere Quellen reichen höher; gerundet gilt ≈ 100 cm.
**Alle übrigen Werte stammen aus Allgemeinwissen**, aus dem Startkatalog Kreditkarte, Pizza, Mensch und die typische Fahrradlänge. Der Rest wird beim Eintragen geprüft, je mit Quelle in `source`.

**Erweiterung vom 24.12.2026** (24 Objekte, die Tabellen darüber zeigen die ersten 76)

| `id` | Name | Kategorie | `axis` | `anchor` | `aspectRatio` | `sizeMm` |
|---|---|---|---|---|---|---|
| `ameise` | Rote Waldameise | tiere | `width` | center | 2,2 | ≈ 7 |
| `ananas` | Ananas | essen | `height` | bottom | 0,43 | ≈ 300 |
| `atomium` | Atomium | bauwerke | `height` | bottom | 0,85 | 102.000 |
| `basketballkorb` | Basketballkorb | alltag | `height` | bottom | 0,456 | ≈ 3950 |
| `brachiosaurus` | Brachiosaurus | tiere | `height` | bottom | 1,6 | ≈ 13.000 |
| `dartscheibe` | Dartscheibe | alltag | `diameter` | center | 1 | 451 |
| `einkaufswagen` | Einkaufswagen | alltag | `height` | bottom | 0,95 | ≈ 1000 |
| `empirestate` | Empire State Building | bauwerke | `height` | bottom | 0,29 | 443.200 |
| `erdbeere` | Erdbeere | essen | `height` | center | 0,8 | ≈ 35 |
| `flamingo` | Rosaflamingo | tiere | `height` | bottom | 0,52 | ≈ 1300 |
| `fliegenpilz` | Fliegenpilz | natur | `height` | bottom | 0,8 | ≈ 150 |
| `gluehbirne` | Glühbirne | alltag | `height` | center | 0,571 | ≈ 105 |
| `gummibaer` | Gummibärchen | essen | `height` | bottom | 0,58 | ≈ 21 |
| `heissluftballon` | Heißluftballon | technik | `height` | center | 0,72 | ≈ 25.000 |
| `kokospalme` | Kokospalme | natur | `height` | bottom | 0,55 | ≈ 22.000 |
| `krokodil` | Leistenkrokodil | tiere | `width` | bottom | 6,3 | ≈ 5000 |
| `legostein` | Legostein | alltag | `width` | bottom | 2,79 | 31,8 |
| `londoneye` | London Eye | bauwerke | `height` | bottom | 0,889 | 135.000 |
| `orca` | Orca | tiere | `width` | center | 2,65 | ≈ 7500 |
| `schaedel` | Menschlicher Schädel | natur | `height` | center | 0,7 | ≈ 220 |
| `smartphone` | Smartphone | technik | `height` | center | 0,485 | ≈ 148 |
| `triumphbogen` | Triumphbogen in Paris | bauwerke | `height` | bottom | 0,905 | 49.540 |
| `wassermelone` | Wassermelone | essen | `width` | bottom | 1,3 | ≈ 300 |
| `zeppelin` | Zeppelin „Hindenburg“ | technik | `width` | center | 5,4 | 245.000 |

Per Websuche nachgeschlagen, mit Quelle in `source`. **Nicht belegt** und aus Allgemeinwissen: Ananas, Einkaufswagen, Erdbeere,
Smartphone und Schädel, dazu beim Basketballkorb die Höhe der Brettunterkante. Mehrere nachgeschlagene Werte sind Mittelwerte aus
breiten Spannen (etwa Krokodil, Wassermelone, Fliegenpilz) und tragen deshalb „≈“.

## 4. Oberfläche

### 4.1 Stil

Bauzeichnung trifft Museumsposter: warmes Papier, feines Raster, dunkle Tinte, eine Signalfarbe nur für die Wahrheit.

| Rolle | Wert |
|---|---|
| Papier / Tinte | `#f4f1e8` / `#1d2430` |
| Raster / Nebentext | `#c9d3da` / `#4d5a68` |
| Wahrheit und Maßlinien | `#c8321f` |
| Objekte | fünf gedeckte Töne plus Tinte |
| Spieler | `colors` aus `src/client/duel/Booths.tsx`, immer mit dunkler Kontur und Name |

Die Platzfarben sind auf Papier zu hell für Text. Namen stehen deshalb in Tinte neben einem Farbpunkt und dem `Avatar`.

### 4.2 Fernseher (1280 × 720)

```text
┌──────────────────────────────────────────────────────────────┐
│ Runde 4 / 8 · KETTE                                     0:14 │
│  ┌───────────────────────┐      ┌───────────────────────┐    │
│  │        [Pizza]        │  →   │    [Waschmaschine]    │    │
│  └───────────────────────┘      └───────────────────────┘    │
│  „Wie groß ist die Waschmaschine neben der Pizza?“            │
│ ⚙       (Ada ✓)  (Ben …)  (Cem ✓)  (Dana offline)            │
└──────────────────────────────────────────────────────────────┘
```

- Links unten bleiben 72 × 72 px für das `GameMenu` frei, die Spielerleiste beginnt rechts davon.
- Objektnamen ab 36 px, Uhr 64 px, Maße in der Auflösung ab 40 px, sonst nichts unter 22 px.
- **Auflösung:** Referenz links, rechts liegen alle Tipps auf derselben Achse übereinander. Jede Silhouette: Platzfarbe mit 16 %
  Deckkraft, volle Kontur, größte hinten. Schildchen mit Name und Abweichung stehen rechts an Führungslinien und weichen einander
  aus (mindestens 34 px Abstand).
- **Kamera in zwei Einstellungen:** Bis `snapAt` passt sie sich nur an Referenz und Tipps an, nicht an die Wahrheit, sonst verriete der
  leere Platz sie. Beim Einrasten fährt sie auf Referenz, Wahrheit und alle Tipps bis Faktor 3. Wer weiter danebenliegt, wird
  angeschnitten und behält sein Schild („Ben 1.300 % zu groß“). Ein Quatsch-Tipp macht so die Auflösung nicht unlesbar.
- **Einrasten:** Das farbige Original fährt auf seine Größe, dann ziehen sich Maßlinien mit Endstrichen auf: „32 cm“, „85 cm“,
  dazu „2,7-mal so groß“. Punkte zählen hoch, „Punktlandung!“ stempelt neben den Namen.
- **Maße:** unter 1 cm in mm, unter 1 m in cm, sonst in m mit zwei, ab 10 m mit einer und ab 100 m ohne Nachkommastelle.
- **Endstand:** Rangliste links, bis zu drei Auszeichnungen als Museumsschilder rechts, darunter „Revanche“ und „Zur Spielauswahl“.

### 4.3 Handy

```text
Hochformat 390 × 844            Querformat 844 × 390
┌──────────────────┐            ┌──────────────────────────┬──────┐
│ Runde 4/8   0:14 │            │ Runde 4/8           0:14 │  +   │
│ ┌──────────────┐ │            │ ┌──────────────────────┐ │  ┃   │
│ │              │ │            │ │                      │ │  ●   │
│ │  Ref   Ziel  │ │            │ │     Ref     Ziel     │ │  ┃   │
│ │──────────────│ │            │ │──────────────────────│ │  −   │
│ └──────────────┘ │            │ └──────────────────────┘ │      │
│ Pizza  Waschm.   │            │ Pizza    Waschmaschine   │ [OK] │
│ [−]━━━━━●━━━[+]  │            └──────────────────────────┴──────┘
│ [   Einloggen   ]│
└──────────────────┘
```

- **Bühne:** ein einziges `<svg>` mit zwei Gruppen und einem Raster-`<pattern>`. Beim Ziehen setzt ein `requestAnimationFrame` nur
  `transform`-Attribute, ohne React-Rendern. Ein `ResizeObserver` liefert `B × H`; Drehen des Handys behält `s`.
- **Slider:** eigenes Element mit `role="slider"`, `setPointerCapture` und mindestens 64 px Greifhöhe. Gezogen wird **relativ**: Der Griff
  springt nicht zum Finger, egal wo man ansetzt. Quer liegt er senkrecht am rechten Daumen, oben ist größer.
  Kein `<input type="range">`, denn `style.css` formatiert nackte `input`-Elemente und iOS verlangt dort einen Treffer auf den Griff.
- **Feintuning:** `−` und `+` ändern `s` um 0,005, gehalten nach 400 ms wiederholt. Pfeiltasten tun dasselbe.
- **Keine Zahl:** Das Handy zeigt den Faktor nie an, es geht ums Augenmaß. `aria-valuetext` nennt nur die Reglerstellung in Prozent.
- **Einloggen:** erst nach der ersten Bewegung aktiv, damit niemand versehentlich die Startposition abgibt. Danach endgültig, ohne „Doch noch ändern“: Das würde die
  Bühne wieder zeigen und den Schutz vor Blicken aufweichen.
- **Anti-Spicken:** Nach dem Einloggen verschwinden Bühne und Slider, es bleibt „Eingeloggt – warte auf andere“ mit Zähler. Der
  Server schickt `window`, `start` und `draft` dann nicht mehr, auch ein Neuladen holt die Bühne nicht zurück.
- **Haptik:** kurzes `navigator.vibrate` bei jeder Verdopplung und beim Einloggen, wo der Browser es unterstützt (iOS nicht).
- **Nicht verfügbar:** Offline oder in der Pause sind alle Knöpfe gesperrt und der Status sichtbar. Statuswechsel per `aria-live`.
- **Zuschauer:** Paarnamen und Einlogg-Status, nach dem Einrasten Ergebnis und Rangliste, dazu „Du bist bei der nächsten Partie dabei.“

### 4.4 CSS-Isolation

- Wurzel `.sg` (dazu `sg-tv` oder `sg-pad`), jede weitere Klasse beginnt mit `sg-`. Zustände stehen in `data-`Attributen: Globale
  Klassen wie `.on`, `.card`, `.pad` und `.option` aus `style.css` träfen sonst mit.
- Knöpfe werden wie in `cah.css` über `.sg :where(button) { all: unset; … }` zurückgesetzt, `:hover` und `:active` ohne `transform`.
  `<i>`, `<b>`, `<em>` und `<section>` werden nicht verwendet.
- SVG-IDs (`clipPath`, `pattern`) erhalten je Instanz ein Präfix aus `useId()`.
- Handy: `touch-action: none`, `user-select: none`, `100dvh`, `env(safe-area-inset-*)`, kein Kontextmenü, kein Scrollen.
- **Bewegung reduzieren:** gleiche Zeiten und Reihenfolge, aber Einblenden statt Fahren, Wachsen und Stempeln. Punkte springen direkt auf den Endwert.

### 4.5 Ton (nur Fernseher)

`src/client/scale/sound.ts` nach dem Muster von `cah/sound.ts`: eigener `AudioContext` über `output(ctx)`, `unlock()` bei Klicks am TV,
`dispose()` beim Verlassen. Klänge folgen aus Übergängen der Host-Ansicht, nie beim ersten Stand oder nach dem Wiederverbinden.

| Klang | Auslöser |
|---|---|
| `tick` | letzte fünf Sekunden in `guess` |
| `plop` | jemand loggt sich ein |
| `tape` Maßband-Surren | jede Silhouette, Tonhöhe steigt zur knappsten hin |
| `snap` | Wahrheit rastet ein |
| `bullseye` | mindestens eine Punktlandung, ersetzt `snap` |
| `fanfare` | Wechsel nach `finished` |

Handys bleiben wie im ganzen Projekt stumm. Slider-Ticks gibt es deshalb nur als Haptik. Musik: `estimate`, in `setup`, `reveal` und `finished`
`calm`, in den letzten fünf Sekunden `rush`, in der Pause aus. Die Host-Ansicht kommt nur bei Änderungen, `resolveMusic` sieht den
Countdown also nicht: Der Server schickt dafür bei 5 s Restzeit eine Ansicht zusätzlich.

## 5. Meilensteine

**M1 – Spielbare Partie.** Protokoll, Lobby, Katalogeintrag, Engine mit allen Phasen, Slider-Mathematik, Fenster, `scaleView.ts`, die 20 mit „●“
markierten Objekte, TV mit Silhouetten und Maßlinien, Handy mit Slider und Einloggen, Solo und Mehrspieler, `dispose()`, Pause ohne TV. Alle Runden sind
Klassik. Entwürfe mit Nachlauf, Sperrbildschirm, die 3-Sekunden-Regel und beide Pausen gehören schon dazu, weil der Zustandsautomat sie ohnehin braucht. Die zwei Zeilen in `tests/catalog.test.ts` und `tests/leave.test.ts` werden angepasst, aber erst in M4 ausgeführt.
*Fertig, wenn* eine Person und eine Gruppe je eine Partie samt Revanche spielen können. *Prüfung: nur `npm run typecheck`.*

*Umsetzungsstand M1 (23.12.2026):* Code vollständig, `npm run typecheck` fehlerfrei. Tests, Build und Browser liefen wie vereinbart nicht: Weder ein
Spielablauf noch Zeichnungen und Layout wurden bisher angesehen. Vorgezogen aus M3 sind die gestaffelte Aufdeckung, beide Kameraeinstellungen, das Querformat und
die Zuschaueransicht. Offen bleiben Hochzählen und Stempel, im Solo-Endstand mittlere Abweichung und bester Tipp (beides M3) sowie die
Zusatzansicht bei 5 s Restzeit (M2, nur für die Musik). Nach dem Einrasten verlieren die Tipps ihre Tönung und behalten die Kontur, sonst verdecken sie das Original.
Ergänzende Dateien: `src/client/scale/Reveal.tsx`, `util.ts` und `art/draw.ts`.

**M2 – Inhalt und Mechanik.** Voller Katalog mit geprüften Quellen, Kette, Zoom-Schock mit doppelten Punkten, vollständiger Planer, Feintuning,
Raster-Überblendung und Fundpfeil, Klänge und Musikzweig, Zeichnungen als eigener Chunk per `import()`.
*Fertig, wenn* 12 Runden ohne Wiederholung laufen und die letzte doppelt zählt. *Prüfung: nur `npm run typecheck`.*

*Umsetzungsstand M2 (23.12.2026):* 76 Objekte, Kette, Zoom-Schock und Planer, Feintuning samt Haptik je Verdopplung,
Raster-Überblendung, Fundpfeil, TV-Ton, Musikzweig mit Zusatzansicht bei 5 s, Zeichnungen per `import()`. `npm run typecheck` ist
fehlerfrei; ein Wegwerfskript hat nur die Seitenverhältnisse aller Umrisse gegen den Katalog gemessen (höchstens 2,1 % daneben).
**Nicht geprüft:** Aussehen der Zeichnungen, Layout, Ton, ein Spielablauf und der Planer. **Offen:** Die neuen Maße stammen
überwiegend aus Allgemeinwissen und sind nicht einzeln nachgeschlagen, `source` sagt das je Eintrag.
Ergänzende Dateien: `src/client/scale/art/load.ts`.

**M3 – Politur.** Feinschliff an Aufdeckung und Kamera, Maßband- und Stempel-Effekt, Auszeichnungen, Solo-Auswertung, Hoch- und Querformat,
„Bewegung reduzieren“, Zuschaueransicht.
*Fertig, wenn* alle Ansichten aus 4.2 und 4.3 umgesetzt sind. *Prüfung: nur `npm run typecheck`.*

*Umsetzungsstand M3 (23.12.2026):*
- **Endstand:** Auszeichnungen (1.6) als Museumsschilder mit Objektbild, links Rangliste, im Solo die mittlere Abweichung; das
  Laser-Auge heißt dort „Bester Tipp“. Handys zeigen Platz und eigene Auszeichnungen.
- **Auflösung:** neuester Tipp hervorgehoben, Maßband wird ausgezogen und rastet ein, Maße erscheinen mit dem Band,
  Stempel und Strahlenkranz bei Punktlandung, Punkte zählen hoch und der Zugewinn steht über jedem Schild.
- **Übergänge:** Kette (altes Ziel wandert, dann erscheint das neue), Zoom-Schock als Vollbild-Ankündigung, Frage unter den
  Karten als „Wie groß wäre „Ziel“ neben „Referenz“?“ (so braucht der Katalog keine Artikel).
- **Handy:** eigene Zuschaueransicht mit Objekten, Einlogg-Status und nach dem Einrasten Maßen und Rangliste; kleinere Griffe
  auf schmalen Geräten, quer über die volle Höhe. Unter 360 px Höhe stehen „+“ und „−“ abweichend von 4.3 neben dem Regler.
- **Bewegung reduzieren:** nur Einblenden, keine Kamerafahrt, kein Strahlenkranz, Punkte springen.

`npm run typecheck` ist fehlerfrei. **Nicht geprüft:** Aussehen, Layout auf TV und Handys, Animationen und ein Spielablauf –
alle Maße sind nur gerechnet. Tests, Build und Browser folgen in M4.
Ergänzende Datei: `src/client/scale/Plaque.tsx`.

**M4 – Ausfälle und Test.** Alle Fälle aus 1.8, README und eine kompakte Datei `tests/scale.test.ts`:

1. **Mathematik:** `factor` und `positionOf` sind Umkehrungen, Verdopplung ist überall gleich weit, 2× und 0,5× geben gleich viele Punkte, Verdopplung im
   Finale, `sTrue` im erlaubten Bereich, `fit` hält beide Objekte in der Bühne und das Verhältnis exakt.
2. **Zero-Leak:** In `intro` und `guess` enthält keine Ansicht (TV, Mitspieler, Zuschauer) Schlüssel außerhalb der Whitelist oder die Werte von
   `sizeMm`, `r`, `sTrue` oder fremden Tipps. Handys erhalten sie auch in `reveal` erst ab `snapAt`. Keine Datei unter `src/client/scale` oder `src/shared/scale*` importiert aus `src/server`.
3. **Katalog:** mindestens 60 Objekte, IDs in Metadaten, Zeichnungen und Größentabelle deckungsgleich, `viewBox` und Umriss nach 3.1, keine Längen
   in Namen, Plan für 1, 5 und 8 Runden ohne Wiederholung.
4. **Übergänge:** alle eingeloggt, Zeitablauf mit und ohne Entwurf, Spieler offline und zurück, TV-Pause mit Restzeit, `dispose()`.

Kein Browser-Skript, keine Simulations- oder Fuzz-Tests, keine E2E-Suite. Am Ende einmalig:

- `npm run typecheck`
- `npm run build`
- `node --test tests/scale.test.ts tests/catalog.test.ts tests/leave.test.ts tests/music.test.ts`

*Umsetzungsstand M4 (23.12.2026):*
- **Härtung:** Eine Tipprunde wartet immer auf verbundene Mitspieler. Vorher konnte sie ohne jemanden enden, der nach der
  Schonfrist zurückkam, wenn vor dem nächsten Takt jemand einloggte. Nach Funkloch oder Pause sendet das Handy seinen Stand
  noch einmal, falls der letzte Entwurf unterwegs verloren ging.
- **Unverändert bestätigt:** Zuschauer-Ansicht, Pause ohne Fernseher oder Handys, `leave` und `dispose()`.
- `deviation` und `deviationText` liegen jetzt in `src/shared/scale.ts`, damit der Node-Test sie laden kann.
- `tests/scale.test.ts` (10 Tests) deckt die vier Punkte oben ab. `tests/catalog.test.ts` und `tests/leave.test.ts` waren schon
  seit M1 angepasst, `tests/music.test.ts` hat keinen Eintrag für „Augenmaß“ und blieb unverändert.

`npm run typecheck`, `npm run build` und die vier Testdateien (29 Tests) sind bestanden, die komplette Suite lief nicht.
**Weiterhin nicht geprüft:** Aussehen und Layout auf TV und Handys, Animationen, Ton, ein Spielablauf im Browser und echte
Handys. Offen bleibt auch das Nachschlagen der Maße, deren `source` „Allgemeinwissen“ nennt.

## 6. Risiken

| Risiko | Gegenmittel |
|---|---|
| 100 gute Zeichnungen sind der größte Aufwand | feste Palette, wenige Pfade, M1 mit 20 Objekten als Stilprobe; ab 60 fertigen Objekten ist das Spiel vollständig |
| Zeichnung ungenau, Wertung wirkt unfair | Objektvertrag 3.1 mit automatischem Umrisstest |
| Ruckeln auf alten Handys | nur `transform` ändern, höchstens etwa 40 Pfade je Objekt, keine Filter |
| Streit über Größen lebender Tiere | „≈“ in der Auflösung, eine Quelle je Wert |

## 7. Abweichungen vom Auftrag

- **Beispiele für den Zoom-Schock:** Mensch und T-Rex-Schädel liegen mit 1,75 m zu 1,50 m fast gleichauf, Golfball und Blauwal-Auge bei etwa
  1 : 2,6. Beides sind gute Klassik-Paare, aber kein Extremverhältnis. Im Finale stehen deshalb Paare wie Mensch und T-Rex (1 : 7).
- **Zuschauer bei mehr als acht Personen** sind nicht möglich, die Lobby lässt höchstens acht zu. Zuschauer gibt es nur als Nachzügler.
- **`sTrue` zwischen 0,18 und 0,82** gilt immer. Bei Verhältnissen ab etwa 1 : 4,4 ist der Bereich zusätzlich enger, damit nichts unsichtbar klein wird.
- **Keine Achsenbeschriftung:** `axis` dient nur der Kalibrierung. „gemessen: Höhe“ und Ähnliches wird nirgends
  angezeigt (nach dem M1-Test gestrichen), das Feld `label` ist entfallen. Die Maßlinien der Auflösung zeigen die Achse.

## 8. Entschieden am 23.12.2026

1. **Wertung strenger:** Exponent 3,5 statt 2,2. Genaue Tipps (10–25 % daneben) bringen weiter rund 840–970 Punkte, Faktor 1,5 noch 562 und Faktor 2 nur 186.
2. **„Einloggen“ ist endgültig.**
3. **20 Sekunden je Runde,** fest und ohne Schalter im Setup.

**Geändert am 24.12.2026:** Rundenzahl 1 / 5 / 8 mit Standard 1 statt 5 / 8 / 12 mit Standard 8. Die Umsetzungsstände in Abschnitt 5 nennen noch die alten Zahlen.
