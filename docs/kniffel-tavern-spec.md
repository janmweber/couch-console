# Spec: „Kniffel“ – Würfelklau in der Spelunke

Stand: 20.12.2026 · Status: freigegeben, M1 und M2 umgesetzt · intern `kind: "kniffel"`, Raumfeld `room.kniffel`, CSS-Wurzel `.kniffel`

Eigenständiges Spiel für 2–6 Personen am Tisch von „Liar's Bar“. Alle würfeln auf **einen gemeinsamen
Wertungsblock** und klauen sich die Felder. Der klassische Einzelblock ist eine Setup-Option. Seit dem 24.12.2026 heißt das Spiel „Kniffel“, „Klau-Kniffel“ ist der Name des Standardmodus.
Eigene Festlegungen, die der Auftrag offenließ, sind mit **[Annahme]** markiert. Entschiedene Fragen: Abschnitt 8.

## 1. Regeln

### 1.1 Setup (TV)

| Option | Werte | Standard |
|---|---|---|
| Modus | Klau-Kniffel / Klassik | Klau-Kniffel |
| Zugtimer | aus / 30 s / 45 s | 30 s |
| Rundenlänge | Kurz / Standard | Standard |
| Am Tisch | 2–6 der Verbundenen, per Antippen | die ersten sechs |

**Seit dem 24.12.2026** zeigt der TV nur noch Modus und Länge. Der Zugtimer gilt mit seinem Standard, der Server nimmt ihn über `setup`
weiterhin an. Passen alle an den Tisch, sitzen automatisch alle Verbundenen (`src/client/useAutoSeats.ts`); die Auswahl erscheint
erst ab sieben Personen.

Wer nicht am Tisch sitzt oder später beitritt, schaut zu. Eine Revanche übernimmt die Optionen und führt
zurück ins Setup, wie in der Kneipe.

### 1.2 Zug

1. Wurf 1 wirft alle fünf Würfel. Danach sperrt oder entsperrt der aktive Spieler beliebige Würfel.
2. Wurf 2 und 3 werfen nur die freien Würfel. Sind alle fünf gesperrt, ist `Würfeln` deaktiviert.
3. Ab Wurf 1 darf jederzeit eingetragen werden. Nach Wurf 3 lassen sich keine Würfel mehr sperren.
4. Der Startspieler wird ausgelost, danach geht es in Tischreihenfolge.

Der Zugtimer gilt für den ganzen Zug und steht still, solange Würfel rollen.

### 1.3 Die 13 Kategorien (beide Modi)

| Kategorie | Bedingung | Punkte | Typ |
|---|---|---|---|
| Einser … Sechser | mindestens ein passender Würfel | Summe der passenden | Summe |
| Dreierpasch / Viererpasch | 3 bzw. 4 gleiche | Summe aller Würfel | Summe |
| Full House | 3 + 2; fünf gleiche zählen auch **[Annahme]** | 25 | Fixwert |
| Kleine Straße | 4 in Folge | 30 | Fixwert |
| Große Straße | 5 in Folge | 40 | Fixwert |
| Kniffel | 5 gleiche | 50 | Fixwert |
| Chance | immer | Summe aller Würfel | Summe |

### 1.4 Klau-Kniffel (Standard)

Drei Sätze:

> **Frei?** Jeder Wurf mit Punkten nimmt das Feld ein.
> **Besetzt?** Wer mehr Punkte wirft, klaut es. Gleichstand reicht nicht.
> **Versiegelt?** Full House, Straßen und Kniffel knackt nur ein Kniffel.

- **Summenfelder** (Einser–Sechser, Pasche, Chance): Strikt mehr Punkte ersetzen den Eintrag. Das gilt auch für
  eigene Felder („Verbessern“): Es zählt der neue Wert statt des alten. Der Vorbesitzer verliert die Punkte sofort.
- **Fixwert-Felder** sind ab dem Eintragen versiegelt. Nur **fünf gleiche** knacken sie. Wer einen Kniffel wirft, hat
  die Wahl, immer genau ein Eintrag:
  - das **freie Kniffel-Feld** für 50 Punkte einnehmen, **oder**
  - ein beliebiges **fremdes versiegeltes Feld** (Full House, Straße oder Kniffel) direkt übernehmen. Es zählt sofort
    mit seinem Fixwert (25/30/40/50) für den neuen Besitzer, der Vorbesitzer verliert die Punkte. Das Feld **bleibt beim
    neuen Besitzer** und ist wieder versiegelt, bis der nächste Kniffel es knackt, **oder**
  - ein gewöhnliches Feld nach den normalen Regeln, etwa Sechser oder Viererpasch.

  Knacken geht auch, solange das Kniffel-Feld noch frei ist. Eigene versiegelte Felder lassen sich nicht knacken, und ein
  **freies** Straßenfeld füllt ein Kniffel nicht.
- **Niete:** 0 Punkte verändern nie ein Feld. Ist nach Wurf 3 kein einziges Feld nutzbar, endet der Zug
  automatisch als Niete. Einen Knopf zum freiwilligen Verzichten gibt es nicht, denn jeder mögliche Eintrag bringt
  Punkte.
- **Punktestand** ist immer die Summe der eigenen Felder. Er wird daraus berechnet und nie separat gespeichert, so
  können Block und Punkte nicht auseinanderlaufen. Den Oberteil-Bonus gibt es in diesem Modus nicht.
- **Ende** nach einer festen Zugzahl pro Spieler, nicht bei vollem Block. Die letzte Runde wird angekündigt.
  Bei Gleichstand gewinnt, wer mehr Felder hält, sonst teilen sich alle den Sieg.

| Spieler | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|
| Züge je Spieler, Standard (gesamt) | 10 (20) | 7 (21) | 5 (20) | 4 (20) | 4 (24) |
| Züge je Spieler, Kurz (gesamt) | 7 (14) | 5 (15) | 4 (16) | 3 (15) | 3 (18) |

Geschätzt mit 20 s je Zug (etwa 14 s Entscheidung, 6 s Animation) dauert Standard 7–8 Minuten und Kurz 5–6 Minuten.
Das ist Kalkulation, keine Messung; schöpft jeder den 30-s-Timer aus, werden es bis etwa 14 Minuten. Alle Zugzahlen
stehen in einer Tabelle in `shared/kniffel.ts`, damit sie nach der ersten Couch-Runde leicht anzupassen sind.

### 1.5 Klassik-Kniffel

- Ebenfalls 2–6 Spieler, kein Solo-Modus.
- Eigener Block pro Spieler. Jeder Zug füllt genau ein leeres Feld; 0 Punkte streichen es.
- +35 Bonus ab 63 Punkten in Einser–Sechser.
- Kniffel-Bonus: Steht das eigene Kniffel-Feld schon auf 50, bringt jeder weitere Kniffel zusätzlich +50. Eingetragen
  wird er ganz normal. Eine Joker-Regel für Straßen gibt es nicht. **[Annahme]**
- Standard: 13 Züge, also bei vier Spielern rund 17 Minuten. Kurz: 7 Züge, 7 der 13 Felder nach Wahl, Bonus schon
  ab 42 Punkten **[Annahme]**.
- Sieg nach Gesamtpunkten, Gleichstand wird geteilt. Das Setup zeigt die geschätzte Dauer an.

### 1.6 Autopilot und Ausfälle

- **Zeitablauf:** Wurde noch nicht gewürfelt, würfelt der Server einmal. Danach trägt er den besten Wert ein.
  - Klau: größter Vorsprungsgewinn. Frei zählt der Punktwert, Verbessern die Differenz, Klauen eigene Punkte plus
    Verlust des Opfers.
  - Klassik: meiste Punkte. Ist überall 0, wird das erste freie Feld in der Reihenfolge Einser, Zweier, …, Chance
    gestrichen.
- **Aktiver Spieler offline:** Nach 10 s übernimmt der Autopilot, auch bei Timer „aus“; ein früherer Zugablauf bleibt
  bestehen. Kehrt er vorher zurück, spielt er normal weiter. Sein Platz und seine Felder bleiben erhalten.
- **TV offline:** Die Partie pausiert und läuft mit der Restzeit weiter.
- **Andere Spieler oder Zuschauer offline:** kein Einfluss, nur das Schild wird blass.

## 2. Server und Protokoll

### 2.1 Dateien

| Datei | Inhalt |
|---|---|
| `src/shared/kniffel.ts` | Typen, Konstanten, Kategorien, reine Regeln: `score(category, dice)`, `options(…)`, `totals(…)`, `turnsFor(mode, length, n)` |
| `src/server/kniffel.ts` | Klasse `Kniffel`: Setup, Zustandsautomat, Autopilot, `view(seat)`, `dispose()` |
| `tests/kniffel.test.ts` | einzige neue Testdatei |

`options` ist die **einzige Wertung**: Server-Prüfung, Autopilot, Handy-Vorschau und TV-Block nutzen dasselbe Ergebnis.

### 2.2 Zustandsautomat

```
setup → turn ⇄ rolling          (bis zu drei Würfe)
        turn → entry → turn     (nächster Spieler) … → finished
        rolling → entry         (Klau: nach Wurf 3 kein Feld nutzbar = Niete)
```

| Phase | Ende | Dauer |
|---|---|---|
| `setup` | `begin` vom Host | – |
| `turn` | `roll`, `enter` oder Zeitablauf | Zugtimer |
| `rolling` | automatisch | 1,5 s |
| `entry` (Ergebnis zeigen) | automatisch | normal 1,6 s · geklaut/geknackt 2,6 s · Niete 1,8 s |
| `finished` | Revanche oder Auswahl | – |

- Ein 100-ms-Takt erhöht eine eigene Spielzeit `time`; ohne TV bleibt sie stehen. Damit pausieren alle Fristen
  ohne Sonderfälle. `notify()` nur bei echten Änderungen, nicht je Takt. Uhren interpoliert der Client aus `left`.
- `Director` aus der Kneipe wird nicht genutzt, weil er an deren Beat-Typen hängt. `Rng`/`cryptoRng`/`seeded` aus
  `server/tavern/rng.ts` schon, wie es Hunt und Mansion bereits tun.
- `step` steigt bei jedem Wurf und jedem Zugende, **nicht** beim Sperren. So verwirft der Server Doppeltipps auf
  `Würfeln`, ohne schnelle Tipps auf mehrere Würfel zu verlieren.

### 2.3 Nachrichten

```ts
export type KniffelAction =
  | { type: "setup"; setup: KniffelSetup }  // Host, nur setup
  | { type: "begin" }                       // Host, nur setup, 2–6 verbundene Plätze
  | { type: "hold"; die: number }           // schaltet einen Würfel um, nach Wurf 1 und 2
  | { type: "roll" }
  | { type: "enter"; category: Category }
  | { type: "react"; kind: KniffelReaction }; // M2
// ClientEvents
kniffel: (id: string, step: number, action: KniffelAction) => void;
```

Die Identität kommt aus der Sitzung. Spiel-ID, `step`, Phase, aktiver Platz, Würfelindex und Kategorie werden
geprüft, alles Unpassende wird still ignoriert. `react` ist vom `step` ausgenommen.

### 2.4 Ansicht (Kern)

```ts
type Entry = { seat: number; points: number };
type Option = { points: number; kind: "free" | "steal" | "crack" | "improve" | "low" | "sealed" | "dud" | "strike"; from?: number };
export type KniffelView = {
  id: string; step: number; paused: boolean;
  phase: "setup" | "turn" | "rolling" | "entry" | "finished";
  setup: KniffelSetup; candidates?: Candidate[];            // candidates nur im Setup
  seats: { seat: number; name: string; character: number; online: boolean; points: number; bonus?: number }[];
  actor?: number; round: number; rounds: number; rolls: number; // rolls = 0…3 schon gewürfelt
  dice: { value: number | null; held: boolean }[];
  clock?: { left: number; total: number }; autopilot?: boolean;
  beat?: { n: number; ms: number; elapsed: number };         // rolling und entry
  sheet?: Record<Category, Entry | null>;                    // Klau
  sheets?: Record<number, Record<Category, number | null>>;  // Klassik, je Platz
  options?: Record<Category, Option>;                        // nur turn ab Wurf 1
  last?: { n: number; kind: Option["kind"]; seat: number; category?: Category; points: number; from?: number; lost?: number };
  reactions?: { n: number; seat: number; kind: KniffelReaction }[]; // M2, nur Host, letzte 8
  winners?: number[]; me?: { seat: number; spectator: boolean };
};
```

Geheime Daten gibt es nicht. Eine Ausnahme dient der Spannung: Während `rolling` kennt nur der TV die Zielwerte, Handys
erhalten für rollende Würfel `null` und zeigen „Rollt …“.

### 2.5 Registrierung

| Stelle | Änderung |
|---|---|
| `shared/protocol.ts` | `kniffel?` in `View`, Event, `kind` in `start` |
| `shared/gameCatalog.ts` | Eintrag direkt hinter `tavern` (Kategorie `coop-bluff`, 2–6, Zuschauer, „5–8 Min.“) und `allGameKinds` |
| `server/lobby.ts` | `Room`, beide Zweige von `view()`, Sperre in `character`, `previous`-Ketten in `start` **und** `leave`, `kind`-Prüfung, Abräumen mit `dispose()` in allen drei `start`-Pfaden (Lobby, Super Mario Bros., übrige), Event-Handler |
| `client/main.tsx` | Routing auf `KniffelGame`, ID-Kette für `GameMenu` |
| `client/music.ts` | Zweig in `resolveMusic`, siehe 5 |
| `GameMenu.tsx`, `settings.ts` | **keine Änderung**: Menü und Lautstärke sind generisch |

„Zurück“ im Setup sendet das vorhandene `leave(id)`, ein eigener `back`-Sonderfall in der Lobby entfällt.

## 3. Geteilter Spelunken-Look

### 3.1 Befund in `src/client/tavern/scene/`

| Baustein | Wiederverwendbar? |
|---|---|
| `Bar.ts` `buildBar` (Raum, Tisch, Lampe, Licht, Staub) | ja, spielneutral |
| `layout.ts` (`seatSpot`, `inward`, Tischmaße) | ja, 1–6 Plätze im Hufeisen |
| `Camera.ts` `Rig`/`Shot` | ja |
| `Patrons.ts` `patron` (`Cast.ts`-Figur, Stuhl, Posen) | ja, Posen `turn`, `play`, `accuse`, `relief`, `cheer` reichen |
| `Props.ts` `diceKit`, `cup`, `cardKit` | ja |
| `Scene.ts` | nein: Renderer, Schleife, Schilder und Kneipenregeln stecken in einer Funktion |

### 3.2 Helper `src/client/saloon/room.ts`

Eine dünne Fassade, die diese Bausteine **importiert, nicht verschiebt**. Unter `src/client/tavern/` ändert sich
dadurch keine Zeile.

```ts
export function openRoom(canvas: HTMLCanvasElement, options: {
  name: string;                                             // für track()
  seats: { seat: number; character: number; color: string }[];
  plates?: Map<number, HTMLElement>;                        // Namensschilder je Platz
  panel?: number;                                           // Anteil rechts, den das HUD belegt
}): {
  scene: T.Scene; kit: Kit;
  guests: { seat: number; angle: number; patron: Patron }[];
  light(level: number): void;                               // zusätzliches Frontlicht
  overview(): Shot;                                         // Einstellung mit allen Gästen
  own<R extends { dispose(): void }>(resource: R): R;       // Würfel-, Karten-Kits usw.
  start(draw: (frame: Frame) => Look, key?: () => unknown): void; // Look = Kamera, Abdunkeln, Wackeln, Schilder
  dispose(): void;
};
```

- Nutzt `three/loop.ts` (`startLoop`), `three/dispose.ts` (`track`, `release`) und `three/useScene.ts`, die die Bombe
  bereits verwendet. `release` gibt Geometrien, Texturen und den WebGL-Kontext frei.
- `panel` verschiebt das Bild per `camera.setViewOffset`, sodass der Tisch mittig in der freien Fläche links steht.
- Der Helper kennt weder Würfel noch Regeln. **Blackjack** ruft später `openRoom` auf, hängt `cardKit` über
  `own` ein und bringt eigene Regeln, eigenes HUD und eigenen `kind` mit. Mehr wird dafür jetzt nicht gebaut.

## 4. Oberflächen

### 4.1 Client-Dateien

| Datei | Inhalt |
|---|---|
| `src/client/kniffel/KniffelGame.tsx` | Einstieg, routet Setup, TV, Handy |
| `…/Setup.tsx`, `…/Screen.tsx`, `…/Pad.tsx` | Vorphase, TV mit HUD, Controller |
| `…/Sheet.tsx` | Wertungsblock für TV (Klau und Klassik) |
| `…/Scene.ts` | Würfelteller, Würfel, Kamerafahrten, Posen |
| `…/sound.ts`, `…/kniffel.css` | M2 Ton, Stile |

Flache Würfel kommen von `Die` aus `tavern/Dice.tsx`, mit eigenen Regeln unter `.kniffel .die`. Die Platzfarbe ist
überall `colors[Tischindex]` aus `duel/Booths.tsx`. Farbe steht nie allein: Figur oder Name ist immer dabei.

### 4.2 3D-Szene (TV)

- **Würfelteller** in der Tischmitte: Filzscheibe (Radius 1,2, dunkelgrün) mit Holzrand. Davor an der freien
  Vorderkante die **Ablage**, eine Leiste mit fünf festen Mulden.
- **Würfel:** `diceKit`, auf Kantenlänge 0,46 skaliert. In der Nahfahrt sind das rechnerisch knapp 80 px bei 720p.
- **Wurf (1,5 s):** Freie Würfel verschwinden im Becher (`cup`) des aktiven Platzes, er schüttelt, dann fliegen sie
  in den Teller, prallen zweimal auf und rollen aus. Das ist eine Animation ohne Physik: Der Zielwert wird im Becher per
  `show()` nach oben gelegt, die Drehung läuft auf eine reine Hochachsen-Drehung zu. Der Wurf endet damit immer exakt auf
  dem Serverwert. Fünf Landeplätze mit kleinem Versatz verhindern Überschneidungen.
- **Gesperrt:** Der Würfel gleitet in 0,25 s in seine Mulde, gerade ausgerichtet, mit weichem Lichtfleck in
  Spielerfarbe. Entsperrt gleitet er zurück.
- **Kamera:** Zwischen den Zügen die 3/4-Übersicht (ca. 42°) mit allen Figuren, beim Würfeln und Entscheiden eine ruhige
  Nahfahrt auf Teller und Ablage (ca. 50°). Höhere Winkel vermeiden wir, weil sonst die Lampe ins Bild ragt.
- **Licht:** Der Kegel der Kneipe bleibt, dazu kommt über `light()` Fülllicht auf Tisch und Gesichter. Abnahme
  per Screenshot bei 1280 × 720: Augen und Figuren klar erkennbar.
- **Reaktionen (M2):** aktiver Gast `turn`, beim Wurf `play`; beim Klauen Dieb `cheer`, Opfer `accuse`, kurzer Schwenk auf
  das Opfer; Kniffel: alle `cheer`, Lampe schwingt, leichtes Kamerawackeln.
- **`prefers-reduced-motion`:** keine Fahrten, kein Wackeln, Würfel springen direkt ins Ziel.

### 4.3 HUD (TV, 1280 × 720)

- **Rechts, ca. 30 %:** der Wertungsblock mit 13 Zeilen: Kategorie, Besitzer (Figur, Name, Farbbalken), Punkte, Schloss
  bei versiegelten Feldern. Schrift mindestens 20 px.
  - Während eines Zugs zeigt jede nutzbare Zeile dezent den aktuellen Wert („24 klaut“).
  - Beim Klauen blitzt die Zeile auf, die Besitzerfarbe wischt über, „−18 Mia / +24 Ben“ schwebt auf.
  - Klassik: gleiche Zeilen als Matrix mit einer Spalte je Spieler (ca. 42 % Breite), aktive Spalte hervorgehoben.
- **Oben links:** Runde („Runde 3/5“, „Letzte Runde!“), aktiver Spieler, Zugtimer als Balken, Restwürfe.
- **Unten Mitte:** die fünf Würfel gestochen scharf in 2D, gesperrte in Spielerfarbe gerahmt.
- **Über den Köpfen:** Namensschild mit Punkten, per `three/anchors.ts`; in der Nahfahrt ausgeblendet, dann steht
  die Rangliste als Zeile oben.
- **Frei halten:** 48-px-Zahnrad unten links (Standardplatz, anders als in der Kneipe).
- **Ohne WebGL** (Ladefehler, `webglcontextlost`): dasselbe HUD auf dunklem Verlauf, mit großen 2D-Würfeln und der
  Gästereihe anstelle der Szene. Voll spielbar.
- **Finale:** Sieger mit Pokal, Rangliste, `Revanche` und `Zur Spielauswahl`.

### 4.4 Handy (2D, 390 × 844, muss ab 375 × 600 ohne Scrollen passen)

Aktiver Spieler, von oben nach unten (`100svh`, Safe Areas beachtet):

1. **Kopfzeile:** „Du bist dran“, eigene Punkte, Timer.
2. **Fünf Würfel-Buttons** (mindestens 60 px). Tippen sperrt oder entsperrt, gesperrt = Rahmen in Spielerfarbe, Schloss,
   leicht abgesenkt. `aria-pressed`.
3. **`Würfeln · noch 2`**, volle Breite. Nach Wurf 3: „Jetzt eintragen“, deaktiviert.
4. **13 Kategorien in zwei Spalten** (links Einser–Sechser, rechts die übrigen sieben), Zeilen mindestens 44 px hoch:

   | Anzeige | Bedeutung | Antippbar |
   |---|---|---|
   | *Frei* +18 | freies Feld | ja |
   | *Klauen!* 24 > 18 | fremdes Feld in Besitzerfarbe, auch „Knacken!“ beim Kniffel | ja |
   | *Verbessern* +6 | eigenes Feld | ja |
   | *Unterboten* 12 ≤ 18 | zu wenig Punkte | nein |
   | *Versiegelt* | Fixwert-Feld vergeben | nein |
   | *Niete* 0 | keine Punkte; in Klassik stattdessen *Streichen* | nein / ja |

5. **Bestätigungsleiste**, immer sichtbar: erst „Feld wählen“, nach dem Antippen „Sechser für 24 klauen“.

**Fehlklick-Schutz:** Eintragen braucht immer zwei Tipps (Feld, dann Leiste); Streichen färbt die Leiste rot. Jeder neue
Wurf löscht die Auswahl, und nach dem Ausrollen ist die Liste 400 ms gesperrt. Die Auswahl ist reiner UI-Zustand, gewertet
wird nur am Server.

**Wartende und Zuschauer:** aktueller Wurf, wer dran ist, letzte Aktion, kompakter Block mit eigenen Feldern und in M2
drei Reaktionen: „Wie mies!“, „Nur Glück!“, „Respekt!“. Cooldown 2 s je Platz, am Server erzwungen. Die
Reaktion steigt am TV als Sprechblase mit Figur auf. Bei `!online` sind alle Knöpfe gesperrt, mit Hinweis
„Verbindung unterbrochen“. Beim eigenen Zugbeginn vibriert das Handy kurz, falls unterstützt.

## 5. Audio (nur TV, M2)

- `kniffel/sound.ts` nach dem Muster von `cah/sound.ts`: eigener `AudioContext` über `output(ctx)`, Klänge rein aus
  Übergängen der Host-Ansicht, `dispose()` beim Verlassen, Freischaltung beim Klick auf „Los geht’s“.
- Klänge: Becher und Würfelklappern (1,5 s), Einrasten beim Sperren, Bleistift beim Eintragen, Klau-Sound (Wisch plus
  fallender Ton), Siegel knacken, Niete (zwei tiefe Töne), Kniffel-Fanfare, Schlussglocke, Plopp für Reaktionen.
- **Musik:** `resolveMusic` gibt für `view.kniffel` den vorhandenen Track `tavern` zurück: `calm` in Setup und Finale,
  `normal` im Spiel, `rush` in der letzten Runde, in der Pause inaktiv. Gleicher Raum, gleiche Stimmung, kein neuer Track.

## 6. Meilensteine

**M1 – spielbares Klau-Kniffel**
- `shared/kniffel.ts`, `server/kniffel.ts`, Registrierung, Musik-Zweig
- Setup (Klassik sichtbar, aber als „Bald“ gesperrt), Timer mit einfachem Autopiloten bei Zeitablauf, Pause ohne TV
- `saloon/room.ts`, 3D-Tisch mit Teller, Ablage, Würfeln und Kamera, 2D-HUD samt Fallback, Handy-Controller
- `tests/kniffel.test.ts`, Einträge in `tests/leave.test.ts`
- Fertig, wenn zwei Handys eine Partie bis zum Endstand samt Revanche spielen können.

**M2 – Klassik und Politur**
- Klassik-Modus mit Streichen, Boni und Matrix-HUD
- Audio, Figuren- und Klau-Effekte, Reaktionen
- Offline-Frist des aktiven Spielers mit Anzeige „Autopilot“
- README-Abschnitt, Ergänzung in `CLAUDE.md`

## 7. Prüfungen (bewusst wenig)

Nur `tests/kniffel.test.ts`, kompakt, mit `seeded` und `t.mock.timers`:
1. Tabelle mit je einem Treffer und einer Niete für alle 13 Kategorien, dazu fünf gleiche als Full House.
2. Einnehmen, klauen, Gleichstand scheitert, verbessern; Punkte des Vorbesitzers sinken.
3. Versiegelt bleibt versiegelt, ein Kniffel knackt; eine Niete ändert kein Feld.
4. Zug: Sperren hält Werte, höchstens drei Würfe, falscher Platz oder alter `step` wirkungslos.
5. Zeitablauf trägt ein, die Partie endet nach der festen Zugzahl mit richtigem Sieger.
6. M2: Klassik mit Bonus, Streichen und Kniffel-Bonus; Offline-Frist.

In `tests/leave.test.ts` kommen `"kniffel"` in `fields` und `["kniffel", 2]` in `kinds` dazu. `tests/catalog.test.ts`
prüft den Eintrag ohne Änderung mit.

| Wann | Befehle |
|---|---|
| nach M1 | `npm run typecheck` · `node --test tests/kniffel.test.ts` |
| einmalig am Ende von M2 | `npm run typecheck` · `npm run build` · `node --test tests/kniffel.test.ts tests/leave.test.ts tests/catalog.test.ts` |

Dazu je Meilenstein ein kurzer Blick auf TV (1280 × 720) und Handy (390 × 844) im Browser. Keine Simulationen, kein
Browser-Skript, keine E2E-Suite. Die in `AGENTS.md` vorgesehene volle Suite vor dem Merge bleibt davon unberührt und
ist nicht Teil der Meilensteine.

## 8. Entschieden (20.12.2026)

1. **Fixwert-Felder:** Ein Kniffel knackt fremde versiegelte Felder, sie bleiben danach beim neuen Besitzer (1.4).
2. **Eigene Felder:** Verbessern ist mit strikt mehr Punkten erlaubt (1.4).
3. **Klassik allein:** vorerst nein, beide Modi brauchen 2–6 Spieler (1.5).
4. **Autopilot bei Zeitablauf** gehört zu M1, die Offline-Frist (1.6) zu M2.
