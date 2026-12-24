# Spec: Keep Talking and Nobody Explodes 2.0 – Bunker in 3D, Module am Handy

Stand: 13.12.2026 · Status: Meilensteine 1 und 2 umgesetzt (Abweichungen siehe 7 „Umsetzungsstand“), M3–M4 offen ·
Design-Fragen entschieden (Abschnitt 8) · Ausgangslage: 2D-Version umgesetzt (Commit `6350f1a`)

## 0. Einordnung

Seit dem 24.12.2026 trägt das Spiel im UI diesen Titel (vorher „Bombenentschärfung“).

Das Spiel gibt es schon spielbar: Server-Zustandsautomat (`src/server/bomb.ts`), Generator mit
Seed-PRNG und vollständiger Lösungsprüfung (`src/server/bombGen.ts`), Typen und Regeltexte (`src/shared/bomb.ts`)
und ein 2D-Client mit SVG-Bombe (`src/client/Bomb.tsx`, `src/client/bomb/`). Diese Spec beschreibt den Ausbau zur
Version 2.0:

1. **TV in echtem 3D:** Werkbank im dunklen Bunker, erhöhte 3/4-Schrägansicht, prozeduraler Bombenkoffer, der live
   auf die Handys reagiert. Regeln und Hinweise bleiben ein 2D-HUD darüber.
2. **Viertes Modul** (Tastenfeld mit Symbolen). Die Spielerzahl bleibt bei **2–8 Modulträgern** (Entscheidung E1;
   der Auftrag nannte 2–6).
3. **Generator mit Garantie auch bei Disconnects**, belegt durch einen neuen Simulationstest.

Alles Bestehende, das funktioniert, bleibt: Phasen, Plaketten, Strike-System, Finale, Seeds, `check()`. Der heutige
2D-TV wird zum **WebGL-Fallback** und geht damit nicht verloren.

Konventionen wie in `docs/liars-bar-spec.md`: nur prozedurale Grafik (Grundkörper, Canvas-Texturen), synthetischer
Klang, vorhandene couch-console-Figuren, kein Three.js auf Handys. Wo diese Spec eine Regel festlegt, die der Auftrag
offenlässt, steht **[Annahme]**.

---

## 1. Bestandsaufnahme

| Vorgabe aus `CLAUDE.md` / Code | Konsequenz |
|---|---|
| Spielinstanz `room.bomb` ist Single Source of Truth; `update(room)` sendet volle Views | 3D-Szene und HUD sind reine Funktionen der Host-View. Effekte entstehen aus `flash`-Zählern, nicht aus Client-Logik |
| `start(previousId, "bomb", undefined, hard)` existiert, 4. Parameter `hard` gilt nur für die Bombe | Bleibt unverändert. Kein neuer Positionsparameter |
| `defuse(id, stage, move)`; `parse()` säubert untrusted Input; `accepts()` ist die einzige Wertung | Neues Modul nur durch Erweitern von `BombMove`, `parse`, `accepts`, `moves` |
| `check()` zählt jede mögliche Bestätigung durch (≤ 729) | Gilt auch fürs Tastenfeld (64 Folgen). Die Lösbarkeit wird pro Instanz bewiesen, nicht angenommen |
| 100-ms-Takt, `online(seat)`-Callback, Host offline ⇒ Pause, Offline ≥ 5 s ⇒ überbrückt | Bleibt. Ergänzt um sofort offene Plaketten und eine Pause, wenn das ganze Team offline ist (Abschnitt 4.4) |
| Heute 2–8 Spieler | Bleibt: jeder Teilnehmer bekommt ein Modul (E1). 3D-Raster und Figurenbogen müssen 8 Plätze tragen |
| TV-3D nur per `import()`, Fallback bei Fehler/`webglcontextlost`, `dispose()`, Reduced Motion | Gemeinsamer Helper `src/client/three/` (Abschnitt 5.1) |
| 3D-Figuren: `candidate(k, id, turn, booth)` in `studio/Cast.ts` mit `parts` (für die Kneipe additiv ergänzt) | Figuren stehen am Werkbankrand und reagieren (Abschnitt 5.5) |
| `kit()`/`texture()` aus `hunt/models.ts` | Baukasten für Koffer, Werkbank und Bunker, ein Draw-Call pro starrer Gruppe |
| Globale Styles treffen nackte Elemente | Alles unter `.bomb` gescoped, wie bisher in `bomb.css` |

---

## 2. Spielregeln

### 2.1 Mitspieler

- **2–8 Modulträger** (E1). Teilnehmer sind wie überall die Spieler, die beim Start online sind, und jeder
  Teilnehmer bekommt ein Modul und eine Plakette. Ein Raum hat höchstens 8 Spieler, Zuschauer gibt es also nicht.
- Spieler, die später beitreten, sehen wie bisher „Du bist bei der nächsten Partie dabei.“

### 2.2 Ablauf

- Eine Bombe hat **3 Zünder** (Stufen). Vor jedem Zünder läuft `intro` (3 s): Die Module sind sichtbar, aber gesperrt.
- **Zeitdruck 25–45 s pro Zünder** (`stageSeconds`):

  | Regelart | Zünder 1 | Zünder 2 | Zünder 3 |
  |---|---|---|---|
  | Namen (Standard) | 45 s | 35 s | 30 s |
  | Merkmale (Profi) | 45 s | 35 s | 25 s |

  Restzeit wird nicht mitgenommen; jeder Zünder startet mit seiner eigenen festen Zeit (E3, wie heute).
- **Strikes:** Jede falsche Bestätigung kostet 5 s (`penaltyMs`), zündet eine von 3 Strike-LEDs und sperrt das Modul
  dieses Spielers für 600 ms (`cooldownMs`). Bei Strike 3 oder Zeit 0 explodiert die Bombe.
- **Einstellen ist frei, nur Bestätigen zählt.** Kabel wählen, Schalter kippen, Ziffern drehen und Tasten antippen
  passiert lokal am Handy. Erst „Schneiden“, „Übernehmen“ oder „Eingeben“ sendet `defuse`.
- Sind alle Module gelöst oder überbrückt, folgt `cleared` (2,5 s) und dann der nächste Zünder.
- **Finale** nach Zünder 3: Alle Online-Modulträger halten den Knopf am Handy 2 s lang gleichzeitig. Die Zeit läuft
  dabei weiter.
- **Ende:** `defused` mit 1–3 Sternen (3 minus Strikes) oder `exploded`. Nach einer Explosion zeigt der TV für jedes
  offene Modul die Lösung. Revanche heißt „Neue Bombe“: neue Instanz, neuer Seed, gleiche Regelart.

### 2.3 Kommunikationsprinzip (Asymmetrie)

| Information | sichtbar auf |
|---|---|
| Regel jedes Spielers (Text) | nur TV-HUD |
| Inhalt eines Moduls (Farben, Zahlen, Symbole, Stellung) | nur das Handy des Trägers |
| Plakette (Farbe, Symbol, Zahl) | nur das Handy des Trägers; offline ⇒ zusätzlich TV |
| Kabel- und Schalterfarben, geschnittene Kabel, bestätigte Stellungen, gelöst (E2) | TV (3D-Koffer) und alle |
| Kabelnummern, Schaltersymbole, Tastensymbole | nur das Handy des Trägers |

Die Farben am Koffer machen die Szene lesbarer und helfen beim Zurufen („mein rotes Kabel“). Lösbar ist trotzdem nur
mit fremden Plaketten, und die stehen nie am TV, solange ihr Besitzer verbunden ist.

Jede Regel braucht mindestens eine **fremde** Plakette, und jede Plakette wird von mindestens einer Regel gebraucht.
Niemand kann also allein lösen, und niemand ist überflüssig.

---

## 3. Module

Alle vier Module passen auf 390 × 844 ohne Scrollen und ohne Zoom. Der Modulbereich ist ein festes Raster in
`100dvh`; die Plakette sitzt unten in der Daumenzone. Touchflächen sind mindestens 56 px hoch.

### 3.1 Kabel (`wires`) – vorhanden

- **Handy:** 3/4/5 Kabel (Zünder 1/2/3) untereinander, jedes mit Farbe (`tones`), Farbname als Text (hilft bei
  Farbenblindheit) und Nummernschild 1–9. Antippen wählt ein Kabel, „✂ Schneiden“ bestätigt. Geschnittene Kabel
  bleiben sichtbar durchtrennt.
- **Regeln:** „Schneide das Kabel in der Farbe von Ben.“ · „… mit der Zahl von Ben.“ · ab Zünder 3:
  „Kabel in der Farbe von Ben? Schneiden! Sonst das mit der Zahl von Cem.“
- **Lösungsraum:** k Schnitte.
- **3D:** k Kabel **in ihren echten Farben** (E2) mit Klemmen, ohne Nummernschilder. Ein geschnittenes Kabel federt
  auseinander.

### 3.2 Schalter (`switches`) – vorhanden

- **Handy:** 3–4 Kippschalter nebeneinander, jeder mit Symbol und Farbrahmen. Startstellung ist zufällig und nie die
  Lösung. „Übernehmen“ bestätigt.
- **Regeln:** „Nur Schalter mit dem Symbol von Ben nach oben.“ · „Alle Schalter in der Farbe von Ben nach oben, Rest
  nach unten.“ · ab Zünder 3 zwei Symbole.
- **Lösungsraum:** 2^k ≤ 16. Das Ziel ist nie „alle oben“ oder „alle unten“.
- **3D:** k Kippschalter mit Kappen in ihren echten Farben (E2), ohne Symbole. Ihre Stellung folgt erst der
  **bestätigten** Stellung, also dem Serverzustand.

### 3.3 Code-Schloss (`code`) – vorhanden, ab Zünder 2

- **Handy:** 2–3 Ziffernräder (1–9) mit großen ▲/▼-Flächen. „Eingeben“ bestätigt.
- **Regeln:** „Code: Zahl von Ben, dann Zahl von Cem.“ · Zünder 3: „Code: Zahlen von Ben, Cem und Dana, kleinste zuerst.“
- **Lösungsraum:** 9^len ≤ 729.
- **3D:** Kleines Ziffernfenster mit 2–3 Stellen. Es zeigt „– –“, bis eine Eingabe bestätigt ist, danach den
  bestätigten Code. Er ist öffentlich, weil er dann ohnehin verbraucht ist.

### 3.4 Tastenfeld (`keypad`) – NEU, ab Zünder 2

- **Handy:** 4 große Tasten (2 × 2) mit je einem Symbol aus `symbols`. Antippen hängt die Taste an die Folge an. Die
  Taste zeigt dann ihre Position (①②③), ein zweites Antippen nimmt sie wieder heraus. Dazu kommen „Zurücksetzen“
  und „Eingeben“.
- **Aufbau:** Die Tasten enthalten die Symbole von 2–3 referenzierten Plaketten plus Attrappen (Zünder 2: 2 Ziel- +
  2 Attrappen-Tasten; Zünder 3: 3 + 1). Attrappen sind beliebige andere Symbole aus `symbols`. Sie dürfen auch auf
  nicht genannten Plaketten stehen; das macht das Nachfragen sogar wichtiger. Bei 8 Spielern sind alle 8 Symbole
  vergeben, Attrappen kommen dann zwangsläufig von fremden Plaketten.
- **Regeln** (`order`):
  - `"number"`: „Drücke die Symbole von Ben und Cem – kleinere Zahl zuerst.“ Gesucht ist die Reihenfolge nach der
    Zahl der jeweiligen Plakette.
  - `"listed"`: „Drücke das Symbol von Cem, dann das von Ben.“ Gesucht ist die genannte Reihenfolge.
  - Profi: Verweise per Merkmal wie bei den anderen Modulen, aber nie per Symbol, denn das würde die Lösung
    verraten. Diese Regel prüft `check` heute schon allgemein („Verweis verrät die Lösung“).
- **Lösungsraum:** alle Folgen ohne Wiederholung mit Länge 1–4: 4 + 12 + 24 + 24 = **64**. `moves()` zählt sie auf.
- **Warum es Kommunikation erzwingt:** Der Träger sieht Symbole, kennt aber weder die Besitzer noch deren Zahlen.
  Er muss also fragen: „Ben, welches Symbol hast du, und welche Zahl?“
- **3D:** 2 × 2 Tasten ohne Symbole. Bestätigte Tasten leuchten kurz in der gedrückten Reihenfolge auf.

### 3.5 Verteilung der Module

- Zünder 1: Kabel und Schalter. Ab Zünder 2: alle vier Arten.
- Verteilung wie heute über `pool = shuffle(seats.map((_, i) => kinds[i % kinds.length]))`. Damit kommt jede Art
  höchstens ⌈n/Arten⌉-mal vor, und bei 4 oder mehr Spielern ist ab Zünder 2 jede Art dabei.

---

## 4. Generator und Lösbarkeitsgarantie

### 4.1 Aufbau (bestehend, erweitert)

```
generate(seed, seats, stage, hard)
  for attempt 0..49:   build(rng(mix(seed, stage, attempt)), seats, stage, hard && stage > 1)
                       → check(result, seats) leer? ⇒ fertig
  for attempt 50..999: build(…, stage = 1, hard = false)   // Rückfall: einfachste Regeln
  throw                                                     // nachweislich unerreichbar, siehe 4.3
```

1. **Plaketten:** Symbole und Zahlen werden ohne Zurücklegen gezogen (8 Symbole, Zahlen 1–9), Farben mit
   Zurücklegen. Bei n ≤ 8 sind Symbol und Zahl jeder Plakette also eindeutig. 8 ist zugleich die harte Obergrenze
   des Symbolvorrats.
2. **Zyklus:** `order = shuffle(seats)`, und jeder Spieler bekommt den Nachfolger im Zyklus als Partner. Jede Regel
   verweist auf die Plakette ihres Partners, also auf eine fremde. Jede Plakette ist genau einmal Partner, wird also
   gebraucht.
3. **Zusatzverweise** (`extra`) auf weitere Plaketten bei Zünder 3 und beim Code-Schloss; die Stellen wählt der PRNG.
4. **Modul passend zur Regel bauen:** Die Lösung wird zuerst festgelegt, dann werden die Attrappen so gewählt, dass
   sie die Regel nicht erfüllen. Beim Tastenfeld kommen Attrappen aus `symbols` minus den Zielsymbolen; es bleiben
   immer mindestens 5 übrig, genug für eine oder zwei Attrappen.

### 4.2 Unabhängige Prüfung `check(stage, seats)` – die Garantie

`check` vertraut der Konstruktion nicht und prüft jede Instanz vollständig:

| # | Bedingung | Methode |
|---|---|---|
| G1 | Jeder Seat hat genau eine Plakette und ein Modul | Mengenvergleich |
| G2 | Symbole und Zahlen der Plaketten sind paarweise verschieden | `Set`-Größe |
| G3 | Jeder Verweis löst auf **genau einen** Platz auf | `resolve()` |
| G4 | Jede Regel braucht mindestens eine fremde Plakette (n > 1) | Zielmenge ≠ {self} |
| G5 | Jede Plakette wird von mindestens einer fremden Regel gebraucht | Vereinigung der Ziele |
| G6 | Kein Verweis nennt das gesuchte Merkmal selbst | Attributvergleich |
| G7 | **Genau eine** Bestätigung wird angenommen | **alle** `moves(module)` durch `accepts()` |
| G8 | Die Startstellung ist nicht schon die Lösung, das Ziel ist nicht trivial | Schalter, Kabel ungeschnitten |
| G9 | Regelart passt zur Modulart | Vergleich |
| G10 | Regeltext ≤ 80 Zeichen (mit den Namen der Teilnehmer) | `ruleText()` (neu in `check`, damit das HUD nie umbricht) |

Weil G7 den ganzen Lösungsraum aufzählt (höchstens 729 Fälle pro Modul, 8 Module, also < 6 000 `accepts`-Aufrufe
pro Zünder), ist jede ausgelieferte Bombe **mathematisch eindeutig lösbar**, sobald die Plaketten bekannt sind.

### 4.3 Terminierung des Rückfalls (konstruktives Argument)

Der Rückfall baut Zünder-1-Regeln mit Namensverweisen (`by: "seat"`). Diese sind schon durch die Konstruktion
korrekt:

- **Kabel/Zahl:** `tagsWith` zieht k verschiedene Nummern, und genau eine davon ist die Partnerzahl. Also gibt es
  genau einen gültigen Schnitt (G7).
- **Kabel/Farbe:** Genau ein Kabel trägt die Partnerfarbe, alle anderen `otherTone` (G7).
- **Schalter/Symbol:** 3 verschiedene Symbole, genau eines ist das des Partners. Das Ziel ist also 1 von 3 oben,
  nicht trivial. Eine Startstellung, die schon die Lösung ist, wird durch einen gezielten Kipp ausgeschlossen (G8).
- Zyklus ⇒ G4/G5. Namensverweis ⇒ G3/G6.

Damit besteht schon der erste Rückfallversuch. Der Test fordert zusätzlich, dass für 2–8 Spieler × 3 Zünder ×
beide Regelarten über 2 000 Seeds **nie** der Rückfall greift. Eine Statistik der Versuche wird ausgegeben, damit
schlechte neue Vorlagen auffallen.

### 4.4 Disconnects: Lösbarkeit zur Laufzeit

Lösbar ist ein Zünder nur, wenn die Plaketten auch **lesbar** sind. Die Invariante dafür:

> **I1:** Solange der TV online ist, ist jede Plakette eines Teilnehmers entweder auf dem Handy eines verbundenen
> Spielers oder offen im TV-HUD sichtbar.

Regeln dazu (Änderungen gegenüber heute **fett**):

| Situation | Verhalten |
|---|---|
| Spieler geht offline | **Seine Plakette erscheint sofort im HUD** (`open`), nicht erst nach der Gnadenfrist. Dadurch gilt I1 ohne Lücke |
| Offline ≥ 5 s (`graceMs`) während `armed` | Sein Modul wird **überbrückt** (zählt als gelöst). Die Plakette bleibt bis zum Ende des Zünders offen |
| Er kommt im selben Zünder zurück | Bleibt überbrückt, das Handy zeigt „Überbrückt – hilf mit deiner Plakette“ |
| Nächster Zünder | Wird für **alle** Teilnehmer erzeugt, auch für Offline-Spieler. Deren Modul wird nach 5 s wieder überbrückt, die Plakette ist sofort offen. Der Seed bleibt reproduzierbar, keine Neuerzeugung mitten im Zünder |
| Host/TV offline | Pause wie heute: Uhr, Phasenende und Gnadenfristen frieren ein. Ohne TV sind die Regeln unsichtbar |
| **Alle Modulträger offline** | **Pause** (`paused: "team"`), damit nicht alles überbrückt wird und die Bombe von allein „entschärft“ |
| Finale mit Offline-Spielern | Es zählen nur verbundene Spieler (wie heute). Geht jemand beim Halten offline, wird der Haltefortschritt zurückgesetzt |
| Nur noch 1 Spieler online | Spielbar: Alle fremden Plaketten stehen im HUD, der Spieler löst allein weiter |

Damit ist zu **jedem** Zeitpunkt jedes offene Modul eines verbundenen Spielers mit sichtbarer Information
eindeutig lösbar (G7 + I1). Modul-Überbrückung und Plakettenanzeige sind getrennt: Die Plakette eines Abwesenden
fehlt nie, sein Modul blockiert nie.

---

## 5. Darstellung

### 5.1 Gemeinsamer Three.js-Helper (`src/client/three/`, neu)

Kneipe (`tavern/TavernScreen.tsx` + `scene/Scene.ts`) und Quizstudio (`studio/QuizStudio.tsx` + `Scene.ts`)
enthalten heute fast denselben Lader- und Schleifencode. Die Bombe ist das dritte 3D-Spiel und bekommt ihn als
gemeinsamen Helper:

```
src/client/three/
  useScene.ts   React-Hook: useScene(canvasRef, load: () => import(...), read) → "loading" | "ready" | "fallback"
                – lädt die Szene per dynamischem import(), wechselt bei Ladefehler oder webglcontextlost auf "fallback",
                  ruft beim Unmount dispose(); ein stopped-Flag verhindert mount nach Unmount
  loop.ts       startLoop(renderer, draw, { maxFps: 30 }) → stop
                – höchstens ~30 fps, dynamische Auflösung 0,78–1 nach langsamen Frames, Pixelverhältnis ≤ 1,5,
                  Pause bei document.hidden, Reduced Motion: nur rendern, wenn read() ein neues Objekt liefert
  dispose.ts    disposeScene(scene, renderer) – traversiert mit seen-Set: Geometrien, Materialien, map/emissiveMap,
                Points; danach renderer.dispose(). Optional forceContextLoss(), aber erst nach dem Entfernen des
                webglcontextlost-Listeners, sonst springt der Fallback an
  anchors.ts    project(obj, camera, w, h) → {x, y, visible}; schreibt nur CSS-Variablen (--x/--y) an HUD-Schilder,
                und nur bei Kamerabewegung
```

Die Bombe nutzt den Helper von Anfang an. Kneipe und Quizstudio umzustellen ist **nicht** Teil dieses Auftrags
(Altlast-Regel: nicht ungefragt refaktorieren). Die API ist aber so geschnitten, dass das später je ein kleiner
Diff ist. Baukasten und Texturen kommen weiter aus `hunt/models.ts` (`kit()`, `texture()`).

### 5.2 TV: Laden, Fallback, Aufräumen

- `bomb/Screen.tsx` (TV-Komponente, aus `Bomb.tsx` herausgelöst) rendert `<canvas>` + `<Hud>` und lädt
  `bomb/scene/Scene.ts` über `useScene`.
- **Fallback** (`"loading"` und `"fallback"`): der heutige 2D-TV mit SVG-`Device`, `Digits`, `Lamps` und
  Regelliste. Er bleibt unverändert spielbar. Das HUD ist in beiden Fällen dieselbe Komponente; im Fallback steht
  links die SVG-Bombe statt des Canvas.
- `mount(canvas, read, anchors)` gibt `dispose` zurück. Aufgerufen wird es bei Spielauswahl, Revanche (neuer
  `key = game.id`) und Wechsel zum Fallback.
- Handys laden den Chunk nie. Das Browser-Skript prüft die Netzwerkanfragen.

### 5.3 3D-Szene: Bunker und Werkbank

- **Kamera:** erhöht vor der Werkbank, Neigung **≈ 40°** nach unten (zulässig 35°–50°), FOV ≈ 30°. Keine
  Egoperspektive, kein Top-Down. Der Koffer liegt im unteren Bilddrittel mittig, rechts bleibt Platz fürs HUD
  (Regelliste, ca. 38 % Breite). `layout.ts` legt den Abstand so fest, dass Koffer und alle Figuren bei 16:9 im
  Bild sind.
- **Raum:** Betonwände (Canvas-Textur: Fugen, Flecken, Schablonenschrift „B-7“), Rohre und Kabelkanäle an der Decke,
  Stahltür im Dunkel. Kalter blaugrauer Exponentialnebel.
- **Werkbank:** massive Holzplatte mit Stahlrahmen, darauf Zangen, Schraubendreher, Multimeter, Kabelrolle, Thermoskanne.
  Alles nur Deko, ohne Spielinfos.
- **Licht:** eine Gitterlampe über der Bank (warmer SpotLight, weicher Kegel), schwaches Gegenlicht von hinten für
  die Figurensilhouetten, sehr dunkle Hemisphäre. Dazu das rote **Warnlicht** auf dem Koffer (5.4). Keine
  Shadow-Maps, nur Kontaktschatten-Scheiben unter Koffer, Werkzeug und Figuren.
- **Atmosphäre:** Staub im Lichtkegel (`Points`, ≤ 300), Lampe pendelt minimal. Bei Reduced Motion ist beides aus.

### 5.4 Der Bombenkoffer (prozedural)

Ein aufgeklappter Hartschalenkoffer (olivgrün, abgerundete Kanten, Schnallen). Im Deckel und in der Wanne:

| Bauteil | Umsetzung | Quelle in der View |
|---|---|---|
| **7-Segment-Countdown** (2 Stellen, rot) | 7 Box-Segmente je Stelle mit geteilter Geometrie, zwei Materialien (an: emissiv rot, aus: dunkelrot), Tausch nur bei Sekundenwechsel | `seconds` |
| **Strike-LEDs** (3) | kleine Halbkugeln, aus/rot emissiv, beim Zünden kurzes Überstrahlen | `strikes` |
| **Zünder-Pips** (3) | Lämpchen: grau, gelb (aktuell), grün (erledigt) | `stage`, `phase` |
| **Warnlicht** | Kuppel + PointLight. Pulsfrequenz 1 Hz → 4 Hz in den letzten 10 s. Aus bei `cleared`, grün nach `defused` | `seconds`, `phase` |
| **Modulschächte** (2–8) | ein Schacht je Modulträger, Rahmen in Seat-Farbe, Status-LED. Hardware je Art aus 3.1–3.4, Kabel und Schalter in Farbe | `team[]` mit `shape` |
| **Hauptschalter** (Finale) | großer roter Pilzknopf fährt aus der Mitte hoch, LED-Ring zeigt den Haltefortschritt | `phase === "finale"`, `hold` |

Schachtraster nach Spielerzahl (`layout.ts`, reine Mathematik, getestet): 2 → 1 × 2, 3 → 1 × 3, 4 → 2 × 2,
5 → 3 + 2, 6 → 2 × 3, 7 → 4 + 3, 8 → 2 × 4. Ab 7 Plätzen ist der Koffer breiter (Querformat), und die Schächte
sind kleiner; Lesbarkeit liefert dann ohnehin das HUD. Display und Warnlicht liegen im Deckel, die Schächte in der Wanne. Über jedem Schacht hängt
ein HUD-Namensschild (Avatar + Name), verankert per `anchors.ts`.

**Live-Reaktionen** (ausgelöst durch neue `flash.n`, also nur aus Serverzustand):

| Ereignis | 3D | HUD | Ton (nur TV) |
|---|---|---|---|
| Modul gelöst | Schacht-LED grün, grüner Lichtwisch über den Schacht, Abdeckklappe schnappt zu | Regelzeile ✓, kurzes „Modul entschärft“ | aufsteigendes Zwei-Ton-Pling |
| Strike | **Funken** (Partikel-Burst am Schacht, 400 ms), **Kofferwackeln** (Rauschen auf der Position, 300 ms), Strike-LED zündet, Warnlicht blitzt | roter Bildrand, „−5 s“ fliegt vom Display | Zischen + Summer |
| Kabel geschnitten (richtig oder falsch) | betroffenes Kabel federt auseinander | – | Zangenknips |
| Zünder entschärft | alle Schächte grün, Klappen öffnen sich mit neuen Modulen (Übergang während `cleared`) | „Zünder 2 entschärft!“ | Akkord |
| Letzte 10 s | Display flackert, Warnlicht schnell, Kamera schiebt sich langsam heran (≤ 5 %) | Countdown rot pulsierend | Ticken schneller |
| Pause | Szene dunkelt ab, Warnlicht aus | „Pause – Fernseher/Team getrennt“ | stumm |
| `defused` | Warnlicht grün und aus, Display „– –“ grün, Figuren jubeln | Sterne, Restzeit, Strikes | Fanfare |
| `exploded` | Comic-Explosion: weißer Blitz, Deckel springt auf, Konfetti- und Rauchwolke aus Partikeln. Kein Feuer, keine Trümmer | Lösungen pro offenem Modul | gedämpfter Knall + Konfetti-Plopp |

Bei Reduced Motion gibt es kein Wackeln, keine Kamerafahrt und keinen Partikelflug. Zustandswechsel werden dann
nur über Farbe und HUD gezeigt.

### 5.5 Figuren

- Die Modulträger stehen als 3D-Figuren aus `candidate(k, id, turn, true)` (`studio/Cast.ts`) im Halbkreis **hinter**
  der Werkbank und schauen zur Kamera und zum Koffer. Der Platz vor der Bank bleibt frei, also verdeckt nie eine
  Figur den Koffer. Die Reihenfolge entspricht der Schachtreihenfolge, die Figur steht hinter ihrem Schacht. Bei
  7–8 Figuren wird der Bogen weiter, und die Figuren stehen leicht gestaffelt (zweite Reihe erhöht auf einer
  Kiste), damit kein Kopf einen anderen verdeckt.
- Posen über `parts` (wie in der Kneipe): *Arbeiten* (beugt sich vor), *Gelöst* (Daumen hoch), *Strike* (zuckt
  zurück, Hände vors Gesicht), *Überbrückt/offline* (abgedunkelt, Kopf gesenkt), *Finale* (beide Hände auf dem
  Tisch), *Jubel*, *Explosion* (rußiges Gesicht per Materialtönung, Konfetti auf dem Kopf).
- Wiedererkennung im Dunkeln: Materialkopie je Figur, Gegenlicht, Mindesthelligkeit. Seat-Farbe am Schachtrahmen
  und am HUD-Schild (`colors` aus `duel/Booths.tsx`).

### 5.6 TV-HUD (2D-Overlay)

Alle spielrelevanten Infos stehen im DOM und sind aus 3 m bei 1280 × 720 lesbar. Die 3D-Szene ist Bühne, keine
Informationsquelle:

- **Oben links:** großer Countdown (zusätzlich zum 7-Segment), Strike-Lampen, „Zünder 2/3“.
- **Rechts:** Regelliste wie heute (`ruleText`). Pro Zeile Avatar, Name · Modulart, Regeltext, Status
  (… / ✓ / überbrückt / offline). Ab 6 Zeilen kompakter (wie heute `many`); 8 Zeilen müssen bei 1280 × 720 ohne
  Scrollen passen. Regeltexte ≤ 80 Zeichen (G10).
- **Offene Plaketten** (offline/überbrückt) als `BadgeCard` unter der Liste.
- **Hinweiszeile:** „Lest eure Zeile vor und fragt nach den Plaketten!“, im Profi-Modus Erklärung von „vom Herz“.
- **Banner** mittig: „Zünder 1 wird scharf …“, „−5 s“, „Zünder entschärft!“, „Alle Daumen drauf!“, „BUMM!“.
- **Endstand:** Sterne/Lösungen, „Neue Bombe“ und „Zur Spielauswahl“ (wie heute).
- `aria-live` für Überschrift und Strikes.

### 5.7 Handy (2D, Bunker-Stil)

- Kein Three.js. SVG + CSS, dunkles Stahlgrau mit Bernstein-Akzent, Seat-Farbe als Rahmen.
- **Feste Aufteilung** ohne Scrollen: Statusleiste (Name, Zünder, Sekunden, Strikes) · Modul (flexibel) ·
  Bestätigen-Button (≥ 64 px) · Plakette (unten, immer sichtbar außer im Finale).
- Gesperrt bei `!online`, `pending` (bis zur nächsten View), `paused`, `intro` (Schleier „Gleich scharf – schau auf
  den Fernseher!“), Cooldown, gelöst oder überbrückt. Der Grund steht jeweils als Text da.
- Feedback nur aus dem Server: Rand blinkt rot oder grün bei eigenem `flash`, dazu `navigator.vibrate`, wo vorhanden.
- Einstellen per `onClick` (verzeiht Fehlgriffe). Bestätigen per `onClick`, weil der Zeitdruck in Sekunden zählt,
  nicht in Millisekunden. **Halten im Finale** über Pointer-Events mit Abbruch bei `pointercancel`/`lostpointercapture`.
- `touch-action: manipulation`, `user-select: none`, Kontextmenü aus, `env(safe-area-inset-*)`.

---

## 6. Repo-Integration

### 6.1 Protokoll (`src/shared/bomb.ts`, `protocol.ts`)

```ts
// bomb.ts – Ergänzungen
export const stageSeconds = { names: [45, 35, 30], traits: [45, 35, 25] } as const;

export type Rule =
  | …bestehend…
  | { module: "keypad"; refs: Ref[]; order: "number" | "listed" };

export type Module =
  | …bestehend…
  | { kind: "keypad"; keys: number[] };              // Symbol-Indizes, Länge 4

export type BombMove =
  | …bestehend…
  | { kind: "keys"; order: number[] };               // Tasten-Indizes, verschieden, Länge 1–4

// Öffentlicher Zustand eines Moduls – darf jeder sehen (TV, 3D-Koffer)
export type Shape = {
  size: number;                                      // Kabel / Schalter / Stellen / Tasten
  tones?: number[];                                  // Farben der Kabel bzw. Schalter (E2)
  cut?: number[];                                    // geschnittene Kabel
  up?: boolean[];                                    // bestätigte Schalterstellung
  code?: number[];                                   // bestätigter Code
  keys?: number[];                                   // zuletzt bestätigte Tastenfolge (Indizes)
};

export type BombView = {
  …bestehend…
  paused: false | "host" | "team";                   // war boolean
  team: { …bestehend…; online: boolean; shape: Shape }[];
  flash?: { kind: "strike" | "solved"; seat: number; n: number; move: BombMove["kind"] };
};
```

- `ClientEvents.defuse(id, stage, move)` und `start(…, "bomb", undefined, hard)` bleiben gleich. Keine neuen Events.
- **Projektion (Whitelist):** Host bekommt `rules`, `open`, `solutions` (nur nach `exploded`) und **nie**
  `module`/`badge`. Ein Spieler bekommt nur das eigene `module` und `badge`. `shape` enthält Farben (E2), aber
  absichtlich keine Kabelnummern und keine Symbole.

### 6.2 Server

- `bombGen.ts`: Keypad in `build`, `accepts`, `moves`, `refsOf`. In `check` G10 ergänzen (dazu Namen als Parameter).
- `bomb.ts`:
  - `parse` um `keys` erweitern: Ganzzahlen, im Bereich, ohne Duplikate, Länge 1–4.
  - `open` = offline **oder** überbrückt (4.4). `paused`-Grund `"team"`, wenn kein Modulträger online ist.
  - `shape` aus dem Modul ableiten (`tones` beim Erzeugen, `cut`/`up`/`code`/`keys` beim Bestätigen).
    `flash.move` setzen.
- `lobby.ts`: unverändert. Die Bombe nimmt wie heute alle Online-Spieler (≥ 2, ≤ 8).

### 6.3 State-Machine

```mermaid
stateDiagram-v2
  [*] --> intro: start(…, "bomb") · generate(seed, seats, 1)
  intro --> armed: introMs (3 s)
  armed --> armed: defuse falsch → Strike, −5 s, Cooldown
  armed --> armed: defuse richtig → Modul gelöst
  armed --> armed: Offline ≥ 5 s → überbrückt
  armed --> cleared: alle gelöst/überbrückt, Zünder < 3
  cleared --> intro: clearedMs (2,5 s) · generate(seed, seats, stage+1)
  armed --> finale: alle gelöst/überbrückt, Zünder 3
  finale --> finished: alle Online-Träger halten 2 s → defused
  armed --> finished: Zeit 0 oder 3 Strikes → exploded
  finale --> finished: Zeit 0 → exploded
  finished --> [*]: start(id, "bomb") Revanche · start(id, "lobby")
```

Querschnitt: `paused` (Host offline oder ganzes Team offline) friert `deadline`, `phaseEnd` und alle
`offlineSince` ein; Eingaben werden dabei verworfen. Jede Eingabe prüft Spiel-ID, Zünder, Phase, Teilnahme, Cooldown
und `parse`; alles andere wird still ignoriert.

### 6.4 Client-Dateien

```
src/client/three/            useScene.ts, loop.ts, dispose.ts, anchors.ts           (neu, geteilt)
src/client/Bomb.tsx          BombGame: Routing TV/Handy (schlanker)
src/client/bomb/
  Screen.tsx                 TV: Canvas + HUD, Fallback = 2D-Ansicht
  Hud.tsx                    Regelliste, Countdown, Banner, Endstand (aus Bomb.tsx herausgelöst)
  Pad.tsx                    Handy (aus Bomb.tsx herausgelöst)
  Modules.tsx                + Keypad
  Device.tsx, Badge.tsx      unverändert (Fallback bzw. Plakette)
  sound.ts                   + Zangenknips, Zischen, Pling
  bomb.css
  scene/                     nur TV, nur per import()
    Scene.ts                 mount(canvas, read, anchors) → dispose
    Bunker.ts                Raum, Werkbank, Licht, Staub
    Case.ts                  Koffer, 7-Segment, LEDs, Warnlicht, Hauptschalter
    Bays.ts                  Schacht-Hardware je Modulart aus Shape
    Crew.ts                  Figuren aus studio/Cast.ts, Posen
    Effects.ts               Funken, Wackeln, Lichtwisch, Konfetti/Rauch
    layout.ts                Schachtraster, Figurenbogen, Kameraabstand (rein, getestet)
```

---

## 7. Meilensteine

Abschluss jedes Meilensteins: `npm run typecheck`, `npm run build` und `npm test` grün, Browserprüfung bei
390 × 844 und 1280 × 720 mit angesehenen Screenshots, README-Regeln und **tatsächlich** ausgeführte Prüfungen
ergänzt.

### M1 – Regeln, Tastenfeld, Generator-Garantie (TV noch 2D)

- `stageSeconds` je Regelart, Keypad-Modul (Server, Generator, Handy-UI), `open` sofort bei offline, Pause
  `"team"`, `shape` (mit Farben)/`flash.move`/`online` in der View.
- **Tests:**
  - `bomb-gen.test.ts`: 2 000 Seeds × 2–8 Spieler × 3 Zünder × beide Regelarten erfüllen G1–G10, und **nie** greift
    der Rückfall. Keypad-Lösungsraum = 64. Determinismus pro Seed. Rückfall-Konstruktion besteht `check` beim
    ersten Versuch (4.3).
  - `bomb.test.ts`: Keypad richtig und falsch, ungültige `keys` (Duplikate, außerhalb, leer) werden ignoriert. Offline
    ⇒ Plakette sofort in `open`, nach 5 s überbrückt. Team offline ⇒ Pause, Fortsetzung ohne Zeitverlust.
  - **`bomb-sim.test.ts` (neu):** 1 000 seeded Partien mit simulierten Teams (2–8). Jeder Bot sieht nur, was seine
    Rolle wirklich sieht: eigenes Modul aus der eigenen View; Regeln und `open` aus der Host-View; fremde Plaketten
    nur von **verbundenen** Bots („Zuruf“). Zufällige Disconnect-/Reconnect-Pläne, zufällige Fehlbedienung.
    Geprüft wird nach jedem Schritt: I1 gilt (jede Plakette verbunden oder offen); jeder Bot mit offenem Modul kann
    seine Lösung allein aus sichtbarer Information berechnen, und sie stimmt mit `answer()` überein; Strikes ≤ 3; die
    Phasenfolge ist gültig; jede Partie endet; kein Bot ohne Fehlbedienung erzeugt einen Strike; Host-View ohne
    `module`/`badge`; Spieler-View nur mit eigenem `module`/`badge`.
  - `bomb-socket.test.ts`: 8 Spieler ⇒ 8 Module; Projektion je Rolle (Host-`shape` mit `tones`, aber ohne
    Nummern/Symbole); Reconnect liefert dasselbe Modul; `defuse` eines Nicht-Teilnehmers wird ignoriert.
- **Abnahme:** `bomb-browser.mjs full` (3 Handys) und `eight` (8 Handys, Merkmale, Explosion) ohne Überlauf auf
  390 × 844 und 1280 × 720.

#### Umsetzungsstand M1 (Abweichungen von diesem Entwurf)

- **G10 mit festem Platzhalternamen:** `check` misst Regeltexte mit dem achtstelligen `sampleName` statt mit den echten
  Namen. Namen dürfen bis zu 20 Zeichen lang sein; dann würden längere Vorlagen grundlos verworfen, und dieselbe
  Seed-Bombe hinge vom Namen ab. Das HUD bricht längere Zeilen um.
- **Tastenfeld im Profi-Modus immer `"listed"`:** Bei Merkmal-Verweisen per Zahl („von der 5“) würde „kleinere Zahl
  zuerst“ die Reihenfolge verraten. `refsOf` meldet bei `"number"` zusätzlich das Attribut Zahl, damit G6 den Fall
  auch allgemein abfängt. Zusätzliche Prüfung: keine doppelten Symbole auf dem Tastenfeld.
- **Generator-API:** `plan()` liefert Bombe und Versuchsnummer, `fallback()` die Rückfall-Konstruktion. `generate()`
  bleibt unverändert nutzbar. `stageSeconds` ist ein Objekt, die Zeit kommt aus `secondsFor(hard, stage)`.
- **Testumfang:** Im Test laufen 250 statt 2 000 Seeds (10 500 Bomben, ca. 5 s). Ein einmaliger Lauf mit 2 000 Seeds
  (84 000 Bomben, 40 s) war fehlerfrei. In beiden Läufen war jede Bombe beim ersten Versuch gültig. Die Simulation
  läuft mit den vollen 1 000 Bomben (ca. 15 s).
- **`shape.up`** zeigt die aktuelle Serverstellung der Schalter, also vor der ersten Bestätigung die zufällige
  Startstellung. Sie ist ohne Symbole wertlos und entspricht dem, was der 3D-Koffer später zeigen soll.
- **UI-Texte:** „Löschen“ statt „Zurücksetzen“ (passt neben „Eingeben“). Lösungen des Tastenfelds stehen am TV als
  Tastenlage („unten rechts → unten links“), weil der Fernseher die Symbole nicht kennt.
- **Pause** greift in allen Phasen außer `finished`, also auch in `intro` und `cleared`.
- Der Startdialog nennt die Zeiten je Regelart. Der TV markiert offene Plaketten von getrennten Spielern mit
  „· offline“.

### M2 – Three.js-Helper und 3D-Grundszene

- `src/client/three/` (5.1), `bomb/Screen.tsx` mit `useScene`, Fallback = heutiger 2D-TV.
- Bunker, Werkbank, Licht, Koffer mit 7-Segment, Strike-LEDs, Pips, pulsierendem Warnlicht, Schächten für 2–8
  (Hardware je Modulart, Kabel und Schalter in Farbe), HUD-Overlay mit verankerten Namensschildern.
- **Tests:** `bomb-layout.test.ts`: Schachtraster für 2–8 überlappungsfrei, alle Schacht- und Kopfanker bei 16:9 im
  Bild, Kameraneigung im Bereich 35°–50°. Browser: TV mit WebGL (Canvas gerendert, HUD lesbar) und mit
  abgeschaltetem WebGL (Fallback spielbar); Handys laden keinen Three.js-Chunk; fünfmal Lobby ↔ Bombe ohne Fehler,
  `renderer.info.memory` nach `dispose` und erneutem Mount gleich groß.

#### Umsetzungsstand M2 (Abweichungen von diesem Entwurf)

- **Kein eigenes `Hud.tsx`:** Das HUD steckt in `bomb/Screen.tsx`, gemeinsame Bausteine (Lampen, Konfetti, Texte,
  `useFresh`/`useFlash`) in `bomb/util.tsx`, das Handy in `bomb/Pad.tsx`. `Bomb.tsx` routet nur noch.
- **Aufteilung am TV:** Regelliste 44 % statt 38 % der Breite, damit acht Regeln ohne Scrollen passen. Die freie
  Fläche ist ein unsichtbares Element (`.stage-area`); die Szene misst es pro Frame und legt den Bildmittelpunkt per
  `camera.setViewOffset` hinein. Die Kamera-Mathematik steht rein in `scene/layout.ts` (`aim`, `viewOffset`),
  `scene/camera.ts` wendet sie an.
- **Speicherprüfung:** Statt `renderer.info.memory` über mehrere Mounts zu vergleichen (jeder Mount hat einen
  eigenen Renderer), zeichnet `three/dispose.ts` nach dem Freigeben der Szene und vor `renderer.dispose()` den
  Reststand auf (`window.__couch3d`). Erwartet und gemessen: 0 Geometrien, 0 Texturen. Danach gibt
  `forceContextLoss()` den WebGL-Kontext sofort zurück.
- **Mehr als statische Hardware:** Die Schächte zeigen schon den Zustand aus `shape` (geschnittene Kabel, bestätigte
  Schalter, eingegebener Code, gedrückte Tasten), aber noch ohne Animation. Warnlicht-Puls, Abdunkeln in der Pause,
  Staub und das langsame Heranschieben der Kamera in den letzten 10 s sind ebenfalls schon da. Für M3 bleiben
  Funken, Wackeln, Lichtwisch, Hauptschalter, Explosion/Entschärfung in 3D, Figuren und Töne.
- **Keine Kopfanker im Layout-Test:** Figuren kommen erst in M3; der Test prüft Kofferecken und Namensanker der Schächte.
- **Fallback auch beim Laden:** Bis die Szene steht, zeigt der TV die 2D-Bombe.
- **WebGL aus** wird im Browser-Skript per überschriebenem `getContext` simuliert (wie bei der Kneipe).
- Kneipe und Quizstudio nutzen den neuen Helper noch nicht (bewusst nicht umgebaut).

### M3 – Live-Reaktionen und Figuren

- `shape` treibt die Schacht-Hardware (Kabel springen, Schalter kippen, Code, Tastenleuchten). `flash` treibt
  Grün/Funken/Wackeln. Übergang bei `cleared`, Hauptschalter + LED-Ring im Finale, Explosion und Entschärfung,
  Figuren aus `Cast.ts` mit Posen, Tonergänzungen, Reduced-Motion-Pfade.
- **Tests:** Effekt-Ableitung als reine Funktion `effects(prev, next): Effect[]` (`bomb/scene/effects.ts`): neuer
  `flash.n` ⇒ genau ein Effekt am richtigen Schacht; Reload mit gleichem `flash.n` ⇒ kein Effekt; `pause` ⇒ keine
  Effekte. Browser-Screenshots von Strike, Gelöst, Finale, Explosion und Entschärfung bei 1280 × 720.

### M4 – Feinschliff und Spieltest

- Spieltest mit echten Handys im WLAN (3 und 8 Personen). Zeiten in `stageSeconds` und `penaltyMs` danach
  justieren, Regeltexte kürzen, Kontrast und Farbenblindheit prüfen (Farbnamen stehen überall als Text).
- Leistung auf schwachem TV-Browser: dynamische Auflösung greift, ≥ 25 fps in der Übersicht.
- README: Abschnitt Keep Talking and Nobody Explodes (Tastenfeld, Farben am Koffer, Disconnect-Regeln) und Prüfungen.

---

## 8. Entscheidungen

Entschieden am 13.12.2026, vor Meilenstein 1:

| # | Frage | Entscheidung | Wo |
|---|---|---|---|
| E1 | Spielerzahl über 6 | **Limit bleibt bei 8.** Jeder Teilnehmer bekommt Modul und Plakette, keine Zuschauer. 3D-Raster und Figurenbogen für 7–8 | 2.1, 4.1, 5.4, 5.5 |
| E2 | Wie viel zeigt der 3D-Koffer? | **Kabel und Schalter in ihren echten Farben**, dazu geschnittene Kabel und bestätigte Stellungen. Nummern und Symbole bleiben nur am Handy | 2.3, 3.1, 3.2, 6.1 |
| E3 | Restzeit über Zünder hinweg | **Nein.** Jeder Zünder hat seine feste Zeit, Restzeit verfällt | 2.2 |
