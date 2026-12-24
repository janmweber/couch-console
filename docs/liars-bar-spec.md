# Spec: „Liar's Bar“ – Bluff-Spiele mit Revolver und Gift

Stand: 18.12.2026 · Status: Meilensteine 1–3 umgesetzt (Liar's Deck Klassisch, Teufelskarte, Chaos; Liar's Dice Klassisch, Traditionell), dazu die optionale Einstellung **Echtes Deck (52)** für Liar's Deck Klassisch (6.7). Abweichungen siehe 10 „Umsetzungsstand M1/M2/M3“ und „Umsetzungsstand Echtes Deck“ · M4a Liar's Poker umgesetzt (Regeln in 7a, Abweichungen in „Umsetzungsstand M4a“) · M4b Bluff-Automat offen

## 0. Einordnung und Abgrenzung

Dieses Spielpaket bildet die **Spielmechaniken** des Bluff-und-Roulette-Genres nach, wie sie der Auftrag
beschreibt: Karten-Bluff mit Tischkarte und Revolver, Würfel-Bluff mit Gift, später Poker mit Kugeln und
Bluff-Slots. Regeln, Zugfolge und Spannungsbogen folgen dem Auftrag als Regelquelle.

Figuren, Grafik, Musik und Look sind **eigenständig**. Seit dem 24.12.2026 tragen Spiel und Modi im UI die Namen des Vorbilds
(vorher „Zur letzten Kugel“ mit Kartenbluff, Würfelbluff und Kugelpoker):

- Titel im UI: **„Liar's Bar“**. Interner `kind`: `"tavern"`.
- Modi: **Liar's Deck** (`deck`), **Liar's Dice** (`dice`), **Liar's Poker** (`poker`), **Bluff-Automat** (`slots`).
- Varianten: Liar's Deck *Klassisch / Teufelskarte / Chaos*, Liar's Dice *Klassisch / Traditionell*.
- Figuren: die vorhandenen couch-console-Figuren – am TV als 3D-Figuren (`candidate()` aus `src/client/studio/Cast.ts`),
  auf dem Handy als `Avatar`/`Face` aus `src/client/Character.tsx`. Keine fremden Charaktere.
- Grafik nur prozedural: am TV eine Three.js-Szene aus Grundkörpern und zur Laufzeit erzeugten Canvas-Texturen,
  auf den Handys SVG/CSS. Klang nur synthetisch (Web Audio). Keine fremden Assets, Modelle, Logos, Schriftzüge
  oder Musik. Aus dem Vorbild stammen nur die Namen.

Wo der Auftrag eine Regel offenlässt, steht hier eine Entscheidung mit der Markierung **[Annahme]**.
Alle Annahmen sind in Abschnitt 11 gesammelt.

---

## 1. Bestandsaufnahme: was das Repo vorgibt

| Vorgabe aus `CLAUDE.md` / Code | Konsequenz für dieses Paket |
|---|---|
| Ein Spiel pro Raum, Feld in `Room` (`room.duel \| quiz \| hunt \| bomb`), keine Registry | Neues Feld `room.tavern`; *ein* Feld für alle Modi, Modus/Variante steckt in der Instanz |
| `update(room)` schickt jeder Verbindung die vollständige rollenspezifische `View` | Projektion pro Seat ist die zentrale Anti-Cheat-Stelle (Abschnitt 4) |
| Server ist Single Source of Truth, Timer am Server | Auch die **Dramaturgie-Zeiten** (Trommel, Aufdecken) laufen am Server (Director, Abschnitt 3.4) |
| `start(previousId, kind, …)`, Teilnehmer = online beim Start, ≥ 2 Spieler | Wie Mario Chase: `start(…, "tavern")` öffnet eine Vorphase `setup` am TV; dort wählt der Host Modus, Variante und Tischplätze |
| Eingaben prüfen Spiel-ID, Runde, Phase, Teilnahme; Identität nur aus der Sitzung | Jede Aktion trägt `id` + `turn` (Zugzähler); `seat` kommt aus `active.seat` |
| Bombe pausiert ohne TV (`online(0)`), überbrückt Offline-Spieler nach Gnadenfrist | Gleiches Muster: Host offline ⇒ Pause; Spieler offline ⇒ Zuguhr läuft, Autopilot bei Ablauf |
| Zufall über `node:crypto` | Standard-RNG `randomInt`; im Test injizierbar (wie `seed` der Bombe) |
| Nur erasable TS, `.ts`-Importe, `import type` | Gilt für alle neuen Dateien, keine `enum`s – String-Unions |
| Handys laden kein 3D, TV-3D nur per dynamischem Import, Fallback bei Fehler/`webglcontextlost`, `dispose()` beim Unmount | TV: Three.js-Szene per `import()` wie im Quizstudio (`QuizStudio.tsx` → `Scene.ts`); Handys: reines 2D, der Three.js-Chunk wird dort nie geladen |
| Alle 8 Figuren existieren bereits in 3D: `candidate(k, id, turn, booth)` in `studio/Cast.ts`, gebaut mit dem Baukasten `kit()` aus `hunt/models.ts` (Kugeln, Röhren, Boxen, pro starre Gruppe ein Draw-Call) | Figuren werden wiederverwendet statt neu modelliert (Abschnitt 3.9) |
| Quizstudio-Renderschleife: max. ~30 fps, dynamische Auflösung bei langsamen Frames, statisches Bild bei Reduced Motion | gleiches Muster für die Kneipe |
| Globale Styles treffen nackte Elemente; `<i>` nicht als Deko | Alles unter `.tavern` scopen, eigene CSS-Datei |
| Spielerfarben konsistent (`colors` in `duel/Booths.tsx`) | Sitzfarbe am Tisch = Farbe des Seats |

---

## 2. Dateistruktur und Integration

### 2.1 Neue Dateien

```
src/shared/tavern/
  types.ts        Modus, Variante, TavernView, TavernAction, Beat, Phasen (nur Typen + Konstanten)
  deck.ts         Kartenränge, Deck-Zusammensetzung je Variante, isTruthful(), validPlay()  – rein, ohne IO
  dice.ts         Gebot, Gebotsordnung higher(), countMatches(), minRaise()               – rein, ohne IO
  timing.ts       Alle Dramaturgie- und Uhrzeiten in ms (eine Stelle zum Tunen)
  text.ts         Deutsche Bezeichnungen (Ränge, Varianten, Ansagen)

src/server/tavern/
  tavern.ts       Klasse Tavern: Fassade für lobby.ts (id, phase, view(seat), act(seat,id,turn,action))
  table.ts        Turn-Manager: Sitzreihenfolge, lebend/raus, nextActor(), Zuguhr, Pause, Autopilot-Auslöser
  director.ts     Beat-Warteschlange: zeitgesteuerte Dramaturgie-Schritte, pausierbar
  revolver.ts     Revolver-Modul (rein): laden, abdrücken, öffentliche Anzeige
  poison.ts       Gift-Modul (rein): Leben, trinken
  rng.ts          Rng-Interface { int(max) }, shuffle(); Standard = node:crypto
  deck.ts         DeckGame: Liar's Deck (basic | devil | chaos)
  dice.ts         DiceGame: Liar's Dice (basic | traditional)
  autopilot.ts    Zugwahl bei Zeitablauf je Modus (deterministisch prüfbar)

src/client/tavern/
  TavernGame.tsx  Einstieg: routet setup / deck / dice auf Screen (TV) oder Pad (Handy)
  Setup.tsx       TV: Modus-/Variantenwahl, Tischplätze; Handy: „Gleich geht's los“
  TavernScreen.tsx  TV: lädt die 3D-Szene per import(), legt das HUD darüber, schaltet auf Fallback um
  Hud.tsx         TV: 2D-Overlay (Tischkarte, Namensschilder, Trommelstand, Banner, Uhr, Pause)
  Flat.tsx        TV-Fallback ohne WebGL: HUD + flache Sitzreihe mit Avatar, gleiche Infos
  DeckPad.tsx     Handy Liar's Deck
  DicePad.tsx     Handy Liar's Dice
  TriggerPad.tsx  Handy: Abzug (gedrückt halten) / Zielwahl
  Peek.tsx        Hold-to-Peek-Baustein (Karten und Becher)
  Cards.tsx       SVG-Karten fürs Handy (Rückseite, Ränge, Joker, Teufel, Meister, Chaos)
  Dice.tsx        SVG-Würfel und Becher fürs Handy (M3)
  Drum.tsx        kleine SVG-Trommel fürs Handy und HUD
  useBeat.ts      Hook: liefert (kind, Fortschritt 0..1) zum aktuellen view.beat
  sound.ts        Prozedurale Web-Audio-Klänge (nur TV)
  tavern.css      Alles unter .tavern gescoped (TV-HUD und Handy)
  scene/          Nur TV, nur per dynamischem import() erreichbar – Handys laden das nie
    Scene.ts      mount(canvas, read) → dispose: Renderer, Renderschleife, Qualitätsregelung
    Bar.ts        Raum: runder Holztisch, Hängelampe, Lichtkegel, Regale/Fässer im Dunkel, Nebel, Staub
    Textures.ts   Canvas-Texturen: Holzmaserung, Kerben, Kartenvorder-/rückseiten, Würfelaugen, Etiketten
    Patrons.ts    Sitzplätze: Figuren aus studio/Cast.ts, Kneipenstuhl, Posen und Reaktionen
    Props.ts      Karten, Revolver mit Trommel, Mündungsblitz; später Becher, Würfel, Giftflaschen
    Director.ts   Client-Seite der Beats: Animationen und Kameraeinstellungen je Beat-Art
    Camera.ts     Kamera-Rig: Übersicht, Fokus, Aufdecken, Roulette, Sieg; weiche Fahrten
    layout.ts     Sitzwinkel je Spielerzahl, 3D-Ankerpunkte für das HUD (reine Mathematik, testbar)

tests/
  tavern-revolver.test.ts     Revolver- und Gift-Modul
  tavern-table.test.ts        Turn-Manager, Uhr, Pause, Autopilot, Director
  tavern-deck.test.ts         Liar's Deck Klassisch inkl. aller Edge Cases
  tavern-deck-variants.test.ts  Teufelskarte und Chaos (M2)
  tavern-dice.test.ts         Liar's Dice (M3)
  tavern-sim.test.ts          Seeded Simulation vieler Partien: Terminierung, Invarianten, keine Lecks
  tavern-socket.test.ts       Socket.IO: Rechte, Projektion je Rolle, Reconnect, Revanche

scripts/tavern-browser.mjs    Chrome-headless-Durchlauf nach Muster bomb-browser.mjs (390×844 und 1280×720)
```

### 2.2 Änderungen an bestehenden Dateien

**`src/shared/protocol.ts`**
- `import type { TavernView, TavernAction } from "./tavern/types.ts";`
- `View.tavern?: TavernView`
- `ClientEvents.tavern: (id: string, turn: number, action: TavernAction) => void`
- `start`-`kind` um `"tavern"` erweitern. **Keine** neuen Positionsparameter: Konfiguration läuft über die Vorphase.

**`src/server/lobby.ts`**
- `Room.tavern?: Tavern`
- `view()`: `tavern: room.tavern?.view(seat)` für Host und Spieler.
- `previous` in `start` um `room.tavern` ergänzen; **jeder** Start-Zweig (inkl. `lobby`, `bomb`, `hunt`, `quiz`, `duel`) löscht `room.tavern`.
- `kind === "tavern"`: `room.tavern = new Tavern(players, () => update(room), (seat) => !!room.members[seat]?.connection, room.tavern?.setup)` – die vorige Einstellung wird für die Revanche übernommen (wie `room.hunt?.arena`).
- `character`: auch bei `room.tavern` gesperrt.
- Neuer Handler:
  ```
  socket.on("tavern", (id, turn, action) => {
    if (active?.connection !== socket) return;
    const room = active.room, game = room.tavern;
    if (!game || game.id !== id) return;
    if (active.seat === 0 && action?.type === "back" && game.phase === "setup") { delete room.tavern; update(room); return; }
    game.act(active.seat, turn, action);   // validiert alles Weitere selbst
  });
  ```
  (Pseudocode zur Orientierung; finale Form in M1.)

**`src/client/main.tsx`**
- Wie Bombe/Mario Chase: `if (view?.tavern) return <TavernGame key={view.tavern.id} … />`.
- Spielliste im `Host`: Eintrag `["tavern", "Liar's Bar", "Bluffen · Revolver & Gift · 2–4 Personen"]`, Start direkt per `socket.emit("start", null, "tavern")` (Auswahl folgt am TV in der Vorphase).

**`src/client/studio/Cast.ts`** (rein additiv, Quizstudio unverändert): `candidate()` gibt zusätzlich
`parts: { body, head, arms, gaze }` zurück, damit die Kneipe eigene Posen setzen kann. Kein Umbau der
bestehenden Figurgeometrie.

**`README.md`**: Spielregeln je Modus/Variante, tatsächlich ausgeführte Prüfungen.

### 2.3 Lobby-Auswahl (Vorphase `setup`)

1. Host klickt „Liar's Bar“ → Instanz in Phase `setup`. Kandidaten = beim Start online.
2. TV zeigt **Modus** (Kacheln) und **Variante** (Kacheln mit Kurzregel). Nur wenn mehr Leute da sind als Plätze, kommt als dritte Spalte **Tisch** dazu
   (Kandidaten als Figuren; antippen = Platz nehmen/aufstehen). Sonst sitzen automatisch alle Verbundenen (`src/client/useAutoSeats.ts`).
   Nicht verfügbare Modi (Bluff-Automat) werden nicht angezeigt. Zugzeit, Deck und Joker haben seit dem 24.12.2026 keinen Knopf mehr;
   sie gelten mit ihrem Standard, der Server nimmt sie über `setup` weiterhin an.
3. Grenzen je Modus erzwingt der Server (Tabelle 2.4). Standardbelegung: die ersten *max* Kandidaten nach Seat.
4. Handys zeigen „Du sitzt am Tisch“ bzw. „Du schaust zu“ und die gewählte Variante in einem Satz.
5. „Runde geben“ (Host) → nur möglich, wenn alle Gewählten online sind (wie Hunt `begin`). „Zurück“ → Spielauswahl.
6. Revanche (`start(id, "tavern")` nach `finished`) öffnet wieder `setup` mit den vorigen Einstellungen vorausgewählt; der Host kann direkt „Runde geben“.

Setup-Aktionen des Hosts: `{ type: "setup", mode, variant, seats, clock, cards?, jokers? }`, `{ type: "begin" }`, `{ type: "back" }` (siehe 3.6).
`cards` ist `"classic"` (Standard, auch wenn das Feld fehlt) oder `"full"` (Echtes Deck, 6.7); `jokers` (Standard `false`)
gilt nur zusammen mit `"full"`. Bei Teufelskarte, Chaos und Liar's Dice setzt der Server `cards` stets auf `"classic"`.

### 2.4 Tischgrößen (regelkonform)

| Modus / Variante | Spieler | Begründung |
|---|---|---|
| Liar's Deck Klassisch | 2–4 | 20 Karten à 5 je Spieler – mehr geht nur mit anderem Deck |
| Liar's Deck Klassisch mit **Echtem Deck (52)** | 2–6 | 52 (54) Karten werden komplett verteilt, 9–27 je Spieler |
| Liar's Deck Teufelskarte | 2–4 | wie Klassisch |
| Liar's Deck Chaos | 2–4 | 12 Karten à 3 je Spieler |
| Liar's Dice (beide) | 2–4, optional **bis 6** („Großer Tisch“) | Regeln skalieren ohne Änderung; Gebotsgrenze wächst mit |
| Liar's Poker (M4) | 2–6 | Hold'em skaliert; Detailregeln in M4 |
| Bluff-Automat (M4) | 2–4 | offen bis M4 |

**Entschieden:** Sind mehr Spieler online als der Modus erlaubt, setzt der Host die Höchstzahl an den Tisch
(Standard: die ersten nach Seat), alle anderen **schauen zu**. Wird der Tisch durch eine Umstellung kleiner (Modus, Variante
oder zurück von „Echtes Deck“ auf „Klassisch“), behält der Server die ersten Plätze nach Seat und setzt die übrigen auf
Zuschauer; ein Setup mit zu vielen Plätzen entsteht so nie. Zuschauer-Handys zeigen nur die öffentliche
Ansicht (Tischkarte, letzter Zug, Trommelstände) und „Du schaust zu – nächste Partie bist du dabei“.

---

## 3. Gemeinsame Core-Engine

### 3.1 Schichten

```
lobby.ts ──act()/view()──▶ Tavern (Fassade, Phase setup, Projektion)
                             │
                             ├─ Table      Sitze, Reihenfolge, lebend, Zuguhr, Pause, Autopilot-Trigger
                             ├─ Director   Beats (Dramaturgie-Zeitleiste), ein Timer, pausierbar
                             ├─ Revolver   je Sitz (Liar's Deck, Poker)
                             ├─ Poison     je Sitz (Liar's Dice)
                             └─ Mode       DeckGame | DiceGame (| PokerGame | SlotsGame)
```

Internes Interface für Modi (nur im Paket, keine globale Registry):

```ts
interface Mode {
  readonly kind: TavernMode;
  begin(): void;                                   // erste Runde geben
  act(seat: number, action: TavernAction): boolean; // true = Zustand geändert (bereits validiert: id, turn)
  autopilot(seat: number): TavernAction;           // Zug bei Zeitablauf
  project(seat: number): ModeView;                 // Whitelist-Projektion, siehe Abschnitt 4
}
```

### 3.2 Turn-Manager (`table.ts`)

- Zugreihenfolge = aufsteigender Seat, zyklisch („im Uhrzeigersinn“ am TV).
- `alive(seat)`, `eliminate(seat, cause)`, `nextAlive(from, predicate)` – sucht ab `from + 1` zyklisch den ersten Sitz, der lebt **und** `predicate` erfüllt.
- `turn`: monoton steigender Zähler. Er erhöht sich bei **jedem** Wechsel, der Eingaben erlaubt (neuer Zug, neues Abzugsfenster, neue Zielwahl). Aktionen mit falschem `turn` werden still verworfen → schützt vor Doppel-Taps und verspäteten Paketen.
- `actors: number[]`: wer gerade handeln darf (meist ein Sitz; beim gleichzeitigen Abzug mehrere).
- **Zuguhr**: `clock = { seats, endsAt, total }`. In der View als `left`/`total` (ms ab Sendezeitpunkt); das Handy zählt lokal herunter, der Server sendet nicht jede Sekunde.
- Ablauf der Uhr ⇒ `Mode.autopilot(seat)` wird wie eine echte Aktion ausgeführt (gleiche Validierung). Ein Banner „Autopilot“ erscheint am TV.
- **Pause**: Host offline ⇒ `paused = true`, Uhr und Director frieren ein (Restzeiten werden gespeichert, wie `pausedAt` in der Bombe). Host wieder online ⇒ weiter.
- Takt: kein Dauertakt. Ein `setInterval` von 500 ms prüft nur Präsenz (Host-Pause, Offline-Zeiten); alle Fristen laufen über einzelne `setTimeout`s mit `.unref()`.

### 3.3 Revolver-Modul (`revolver.ts`)

```ts
type Revolver = {
  chambers: boolean[];  // Länge 6, true = scharf. GEHEIM, verlässt nie den Server
  pulls: number;        // bisherige Abzüge = aktuelle Kammer-Position (öffentlich)
};
load(rng, bullets = 1): Revolver   // Kugel(n) auf zufällige Kammern 0..5 verteilen
pull(r): "click" | "bang"          // prüft chambers[pulls], dann pulls++
odds(r): { live: number; left: number }  // öffentlich: z. B. 1 von 4 – nur bei bullets = 1 ohne Geheimnis ableitbar
```

- Liar's Deck: jeder Spieler erhält zu Partiebeginn **einen** Revolver mit genau **einer** Kugel. Kein Nachladen, kein Weiterdrehen auf Zufall: jeder Abzug rückt genau eine Kammer weiter. Wahrscheinlichkeiten 1/6, 1/5, 1/4, 1/3, 1/2, 1/1.
- Der Stand bleibt über alle Runden bis zum Ausscheiden. Spätestens der 6. Abzug ist tödlich.
- Öffentlich ist nur `pulls` (TV: Trommel mit `pulls` leeren Kammern, Text „Kammer 3/6“). Die Kugelposition wird nirgends projiziert – auch nicht an den Host – und erst nach einem `bang` als „Kammer 4“ gezeigt.
- Mehrere Kugeln (`bullets > 1`) sind bereits vorgesehen für Liar's Poker (M4).

### 3.4 Director (Dramaturgie am Server)

Damit alle Bildschirme synchron sind und niemand vor Ende einer Animation handeln kann, liegt die Zeitleiste am Server.

```ts
type Beat = {
  n: number;          // fortlaufend; neues n = neue Animation starten
  kind: BeatKind;
  seat?: number;      // Hauptperson (Kamera-Ziel)
  ms: number;         // Gesamtdauer
  elapsed: number;    // bereits vergangen beim Senden (Reconnect springt vor)
};
type BeatKind =
  | "deal" | "play" | "accuse" | "flip" | "verdict"
  | "aim" | "spin" | "click" | "bang" | "devil" | "chaos"
  | "roll" | "lift" | "count" | "drink" | "survive" | "poisoned"
  | "roundEnd" | "victory";
```

- `director.queue([{ kind, seat, ms, run }])`: Schritte laufen nacheinander; `run` ändert den Zustand **zum Beginn** des Beats und ruft `notify()`.
- **Kein Vorab-Leck:** Ergebnisse werden erst im Beat projiziert, in dem sie gezeigt werden. Beispiel: Ein `bang` wird intern beim Eintritt in die Auflösung berechnet, erscheint aber erst mit dem Beat `bang` in der View. Click und Bang haben bis zum Ergebnis-Beat identische Dauern; die Herzschlagpause ist zufällig, aber unabhängig vom Ergebnis.
- Pausierbar (Host offline) mit gespeicherter Restzeit.
- Clients reagieren nur auf `beat.n`-Wechsel; bei Reconnect wird mit `elapsed` vorgespult statt neu gestartet.

### 3.5 Gift-Modul (`poison.ts`)

```ts
type Poison = { lives: number };  // Start 2
drink(p): "survive" | "dead"      // lives--, 0 ⇒ dead
```
Deterministisch: zwei getrunkene Flaschen = ausgeschieden. Öffentlich: `lives` (TV und alle Handys).

### 3.6 Aktionen (eine Union für alle Modi)

Siehe Abschnitt 5.1. Validierungsreihenfolge in `Tavern.act`:
1. `action` ist Objekt mit bekanntem `type` (Payload ist untrusted).
2. `turn === table.turn`, sonst ignorieren.
3. Rolle: Setup-Aktionen nur Seat 0; Spielaktionen nur Sitz in `actors`.
4. Phase passt zur Aktion.
5. Modusspezifische Prüfung (`Mode.act`), die eine **saubere Kopie** baut (wie `parse` in der Bombe).
Alles Ungültige wird still verworfen (Repo-Konvention).

### 3.7 Sound-Engine (`src/client/tavern/sound.ts`, nur TV)

Aufbau wie `bomb/sound.ts` (Freischaltung per Host-Klick auf „Runde geben“), aber mit Bausteinen:
`noise(color, ms)`, `env(attack, decay)`, `filter(type, freq, q)`, `reverb()` (Impulsantwort aus Rauschen generiert).

| Klang | Synthese | Beat |
|---|---|---|
| Raumton (Loop) | braunes Rauschen leise + 50-Hz-Brummen + seltenes Glasklirren (kurze Sinus-Partials) | dauerhaft, abschaltbar |
| Kartenrascheln | 3–6 kurze bandpassgefilterte Rauschbursts | `deal`, `play` |
| Karte umdrehen | Rauschburst + Klick (Hochpass) | `flip` |
| „LÜGNER!“-Stich | tiefer Schlag + verstimmter Dreiklang Sägezahn | `accuse` |
| Trommel drehen | Ratschenklicks mit abnehmender Frequenz (12 → 3 Hz) | `spin` |
| Herzschlag | zwei Sinus-Thumps 55/45 Hz, Tempo steigt mit `pulls` | Pause vor Abzug |
| Leerer Klick | kurzer Rechteck-Impuls + Metallresonanz | `click` |
| Schuss | weißes Rauschen, Tiefpass, harte Hüllkurve + Hall | `bang` |
| Würfelbecher | zufällige Klackerbursts, dann dumpfer Schlag | `roll` |
| Becher heben | leiser Rauschwisch | `lift` |
| Zählen | aufsteigende Holzklicks je Treffer | `count` |
| Gift-Gluckern | Sinusglissando mit 6-Hz-Amplitudenmodulation | `drink` |
| Sieg | gedämpfte Kneipen-Glocke (Inharmonische Partials) | `victory` |

TV hat Lautstärke/Stumm-Schalter. Handys bleiben stumm; optional `navigator.vibrate` (nur wo vorhanden) bei „Du bist dran“ und beim eigenen Abzug.

### 3.8 Darstellung am TV: 3D-Szene

Der Fernseher rendert die Kneipe in echtem 3D mit Three.js (schon Abhängigkeit des Repos). Die Handys bleiben 2D (3.10).

#### 3.8.1 Laden, Fallback, Aufräumen

- `TavernScreen.tsx` lädt `scene/Scene.ts` per `import()` – genau wie `QuizStudio.tsx`. Bis die Szene steht, und
  dauerhaft bei Ladefehler oder `webglcontextlost`, zeigt der TV `Flat.tsx` (HUD + flache Sitzreihe mit `Avatar`).
  Das HUD ist in beiden Fällen dasselbe, das Spiel bleibt also ohne WebGL voll spielbar.
- `mount(canvas, read)` liefert eine `dispose()`-Funktion. Sie stoppt `requestAnimationFrame`, durchläuft die Szene
  und gibt alle Geometrien, Materialien **und Canvas-Texturen** frei, ruft `kit.dispose()` und `renderer.dispose()`
  auf. Aufgerufen wird sie beim Unmount: Rückkehr in die Spielauswahl, Revanche (neuer `key` = neue Instanz),
  Wechsel zum Fallback. Ein Test im Browser-Skript wechselt mehrmals Lobby ↔ Partie und prüft per
  `renderer.info.memory`, dass Geometrien und Texturen nicht anwachsen.
- `read()` liefert pro Frame die **öffentliche** Host-View (siehe Abschnitt 4) plus Beat-Fortschritt. Die Szene ist
  eine reine Funktion davon und hält keinen eigenen Spielzustand: ein Reconnect des TV baut sie korrekt neu auf.
- Renderschleife wie im Quizstudio: höchstens ~30 fps, dynamische Auflösung (Faktor 0,78–1) bei mehreren langsamen
  Frames, Pixelverhältnis begrenzt, kein Rendern bei `document.hidden`; bei `prefers-reduced-motion` nur rendern,
  wenn sich die View ändert.

#### 3.8.2 Perspektive und Sitzordnung

- **Erhöhte 3/4-Schrägansicht:** Kamera vor dem Tisch, Neigung **≈ 42°** nach unten (zulässig 35°–50°),
  schmales Sichtfeld (~28°) für wenig Verzerrung. Keine Egoperspektive, kein 90°-Top-Down.
- **Hufeisen-Sitzordnung:** Der Platz an der Kameraseite bleibt frei, sonst würde eine Figur mit dem Rücken den
  Tisch verdecken. Die Plätze liegen auf dem hinteren Bogen und schauen zur Kamera bzw. zur Tischmitte:

  | Spieler | Sitzwinkel (0° = gegenüber der Kamera, positiv = rechts) |
  |---|---|
  | 2 | −70°, +70° |
  | 3 | −95°, 0°, +95° |
  | 4 | −105°, −35°, +35°, +105° |
  | 5 | −112°, −56°, 0°, +56°, +112° |
  | 6 | −120°, −72°, −24°, +24°, +72°, +120° |

  Zugreihenfolge läuft am TV von links nach rechts; der Sprung vom rechten zum linken Ende wird bei
  Zugwechsel mit einem kurzen Lichtschweif über den Tisch gezeigt.
- Die freie Vorderkante gehört dem Geschehen: dort liegt der Stapel der Runde, dort werden Karten aufgedeckt
  und Becher gehoben – also immer im Bild und nie verdeckt.
- `layout.ts` berechnet Kameraabstand so, dass bei 16:9 alle Plätze samt Namensschild sichtbar sind
  (bei 2–4 Spielern engerer Ausschnitt, bei 6 weiter). Unit-Test: alle Kopf-Ankerpunkte liegen im Bild.

#### 3.8.3 Raum und Licht

- **Tisch:** runder Zylinder mit gefaster Kante, Holzmaserung als Canvas-Textur (Jahresringe, Kerben, Brandflecke,
  Glasränder), leichter Glanz. Darunter dunkler Bohlenboden.
- **Licht:** eine Hängelampe (Schirm als Kegel, glühende Birne emissiv) über der Mitte. Ein warmer `SpotLight`
  (≈ 2700 K, Kegel ≈ 35°, weiche Kante) beleuchtet Tischplatte und Figuren bis zur Brust. Dazu ein schwaches
  kaltes Gegenlicht von hinten, damit Silhouetten der Figuren auch am Rand lesbar bleiben, und eine sehr dunkle
  Hemisphäre als Grundhelligkeit.
- **Raum im Schatten:** dunkelbrauner Exponentialnebel; am Rand nur Andeutungen in Low-Poly: Flaschenregal,
  Fässer, eine Tür mit Lichtschlitz. Nichts davon trägt Spielinfos.
- **Atmosphäre:** Staubpartikel im Lichtkegel (`Points`, wenige hundert), Lampe pendelt sehr leicht, Licht flackert
  selten minimal. Alles aus bei Reduced Motion.
- **Schatten:** keine Shadow-Maps in M1 (Leistung auf Smart-TVs), stattdessen weiche Kontaktschatten-Scheiben unter
  Figuren, Karten und Props wie `shadow()` im Quizstudio. Echte Schatten des Spots als optionale Stufe in M2.

#### 3.8.4 Kameraeinstellungen

Die Kamera bleibt standardmäßig auf der **Übersicht** (alle Plätze sichtbar) und fährt nur bei Spannungsmomenten
heran. Fahrten mit weicher Kurve (600–900 ms), danach Rückkehr zur Übersicht. Bei Reduced Motion: harter Schnitt
statt Fahrt, kein Wackeln.

| Einstellung | Ausschnitt | Beats |
|---|---|---|
| Übersicht | ganzer Tisch, 42° | Standard: `deal`, `play`, Züge, `roundEnd` |
| Fokus | ~60 % Abstand auf einen Platz, Tisch davor im Bild | `accuse` (auf Beschuldigten), Zugbeginn optional kurz |
| Aufdecken | steiler (~55°) auf die Vorderkante, Karten bildfüllend | `flip`, `verdict`, `lift`, `count` |
| Roulette | nah auf die Figur mit Revolver, Raum dunkler, Lampe rückt ins Bild | `spin`, Spannungspause, `click`/`bang` |
| Gruppe | weiter Schwenk über alle Schützen | `devil`, `chaos` (M2) |
| Sieg | langsame Kreisfahrt um den Gewinner | `victory` |

#### 3.8.5 3D-Props

- **Karten:** dünne Quader, Vorder- und Rückseite als Canvas-Texturen (eigene Gestaltung: Rückseite mit
  Ornament in Kneipenrot, Ränge als großes A/K/D, Joker als eigenes Narrenkappen-Symbol, Teufel, Meister, Chaos).
  Jeder Platz hat einen verdeckten Fächer mit so vielen Karten wie `cards`. Legen = Karten fliegen im Bogen zur
  Vorderkante; Aufdecken = gestaffeltes Umdrehen. Vorderseiten-Texturen existieren nur für öffentlich
  aufgedeckte Ränge.
- **Tischkarte:** steht groß in einem Halter in der Tischmitte, zusätzlich im HUD.
- **Revolver:** pro Platz einer, er liegt vor der Figur. Aus Grundkörpern: Trommel mit sechs Kammerbohrungen,
  Lauf, Griff, Abzug. Abgefeuerte Kammern sind an der Trommel markiert (`pulls`). Beim Roulette nimmt die Figur
  ihn auf; die Trommel dreht sich beim Beat `spin` sichtbar. `bang`: kurzer Mündungsblitz (emissives Sprite +
  Punktlicht für ~80 ms) und Bildschirmblitz im HUD. Comicstil, kein Blut.
- **Später (M3):** Lederbecher (Kegelstumpf), abgerundete Würfel mit Augen-Textur, Giftflaschen aus
  transparentem Material mit grün leuchtender Flüssigkeit und eigenem Etikett.

### 3.9 Die vorhandenen Figuren in 3D

Das Repo hat die acht Figuren (Fuchs, Panda, Hase, Katze, Koala, Frosch, Bär, Pinguin) bereits zweimal:
- 2D als SVG in `Character.tsx` (`Face`), Farben aus `coats[id]` (Fell) und `shirts[id]` (Oberteil);
- 3D im Quizstudio als `candidate(k, id, turn, booth)` in `studio/Cast.ts`: Körper, Kopf, Arme als getrennte
  Gruppen aus Kugeln/Röhren/Boxen, mit denselben Farben und Merkmalen (Fuchs-/Katzenohren, Hasenohren,
  Panda-Augenflecken, Froschaugen, Pinguin-Schnabel und -Latz, Bärenschnauze, Blinzeln).

**Umsetzung:**
1. **Wiederverwenden statt neu modellieren.** Die Kneipe ruft `candidate(k, id, turn, true)` auf. Mit
   `booth = true` entfallen der Quizstuhl und die Beine – genau richtig, weil die Figur hinter dem Tisch sitzt und
   nur Oberkörper, Kopf und Arme zu sehen sind. Die Figuren sind damit sofort dieselben wie im Quizstudio.
2. **Eigener Kneipenstuhl** in `Patrons.ts`: dunkler Holzstuhl mit hoher Lehne aus dem gleichen Baukasten,
   ersetzt den lila Studiostuhl. Hinter jeder Figur eine schmale Lehne in **Seat-Farbe** als Platzkennung
   (gleiche Farbe wie Namensschild und Handy).
3. **Posen** über die neuen `parts` (body, head, arms, gaze) – eine kleine Posenbibliothek in `Patrons.ts`:
   - *Warten*: leichtes Atmen, Kopf folgt dem, der am Zug ist; Blinzeln wie im Quizstudio.
   - *Am Zug*: beugt sich vor, Hände am Kartenfächer.
   - *Legen*: rechter Arm schiebt nach vorn (zeitgleich mit den fliegenden Karten).
   - *Anklagen*: lehnt sich vor, Arm zeigt auf den Beschuldigten.
   - *Roulette*: rechter Arm hebt den Revolver an die Schläfe, Kopf leicht geneigt, Augen zu; Zittern steigt mit
     `pulls` (bei Reduced Motion aus).
   - *Erleichtert* nach `click`: sackt zusammen, kurzer Jubel-Arm wie `pose(cheer)`.
   - *Ausgeschieden* nach `bang`: kippt seitlich auf die Lehne, Augen geschlossen (`gaze.scale.y`), Figur wird
     abgedunkelt und entsättigt; der Stuhl bleibt besetzt als stilles Mahnmal, der Revolver liegt am Boden.
   - *Gift* (M3): Arm führt die Flasche zum Mund; bei der zweiten Flasche grüne Tönung und Zusammensacken.
   - *Sieg*: beide Arme hoch wie im Quizstudio.
4. **Wiedererkennbarkeit im Dunkeln:** Die Figuren nutzen Lambert-Material mit Vertex-Farben. Für das warme Licht
   bekommt jede Figur eine eigene Materialkopie, deren `color` als Multiplikator dient (Abdunkeln/Tönen beim
   Ausscheiden, ohne Geometrie anzufassen). Das kalte Gegenlicht und eine Mindesthelligkeit halten Fell- und
   Shirtfarben auch am Tischrand unterscheidbar. Abnahmekriterium: auf dem 1280×720-Screenshot ist jede der
   acht Figuren eindeutig erkennbar.
5. **Requisiten an den Händen:** Kartenfächer, Revolver und Flasche hängen an der Armgruppe, damit sie den Posen
   ohne Extra-Rechnung folgen.

### 3.10 Handys: 2D im Kneipenstil

- Kein Three.js, keine Canvas-Szene. SVG + CSS, flach und schnell.
- Stil passend zur TV-Szene: fast schwarzer Hintergrund mit dezenter Holzmaserung (CSS-Verlauf), warmes
  Bernstein als Akzent, „Lampenschein“ als radialer Verlauf hinter dem Kartenfächer, Seat-Farbe als Rahmen.
- Karten, Trommel und Würfel als flache SVGs in derselben Gestaltung wie die 3D-Texturen, damit TV und Handy
  zusammenpassen. Oben die eigene Figur als `Avatar`.
- Große, kontrastreiche Buttons (≥ 64 px hoch, Daumenzone unten); „LÜGNER!“ in Signalrot.

---

## 4. Anti-Cheat: Zustandsprojektion

**Grundsatz:** `view(seat)` baut jede Antwort **per Whitelist** aus öffentlichen Feldern plus den privaten Feldern genau dieses Sitzes. Interne Objekte werden nie gespreadet oder direkt durchgereicht.

| Daten | Server intern | Host/TV | Eigener Controller | Fremder Controller |
|---|---|---|---|---|
| Eigene Handkarten (Rang + ID) | ✔ | ✘ | ✔ | ✘ |
| Handkartenanzahl je Spieler | ✔ | ✔ | ✔ | ✔ |
| Gelegte Karten (Ränge) | ✔ | nur aufgedeckter letzter Zug | ebenso | ebenso |
| Restdeck / nicht ausgeteilte Karten | ✔ | ✘ | ✘ | ✘ |
| Revolver: Kugelposition | ✔ | ✘ (erst nach `bang`) | ✘ | ✘ |
| Revolver: `pulls` | ✔ | ✔ | ✔ | ✔ |
| Eigene Würfel | ✔ | ✘ (bis Aufdecken) | ✔ | ✘ (bis Aufdecken) |
| Gift-Leben | ✔ | ✔ | ✔ | ✔ |
| Zielwahl (Chaos, vor Auflösung) | ✔ | ✘ | eigene | ✘ |
| Erlaubte Aktionen (`legal`) | – | ✘ | ✔ | ✘ |

Weitere Regeln:
- **Karten-IDs** werden pro Runde zufällig vergeben (z. B. `randomUUID().slice(0, 8)`), damit eine ID nie den Rang verrät. Der Stapel ist öffentlich nur als Anzahl.
- Der Host-Browser ist ein öffentlicher Bildschirm: er bekommt **keine** geheimen Daten (auch nicht für „Debug“).
- Zuschauer-Handys bekommen die Host-Projektion ohne Link/QR (nur öffentlich).
- Die 3D-Szene bekommt nur, was in der Host-View steht. Verdeckte Karten sind in 3D reine Rückseiten ohne
  Ranginformation; Vorderseiten-Texturen entstehen erst aus öffentlich aufgedeckten Rängen. Der Revolver zeigt
  nur abgefeuerte Kammern (`pulls`), nie die Kugel.
- Test (M1): In `tavern-socket.test.ts` wird jede empfangene View als JSON serialisiert und geprüft, dass (a) keine fremden Karten-IDs/Ränge, (b) kein Feld `chambers`/Kugelposition, (c) beim Host keine `hand`/`dice` vorkommen. `tavern-sim.test.ts` prüft dasselbe über tausende simulierte Züge.

---

## 5. Event-Schemas (TypeScript)

Alle Typen in `src/shared/tavern/types.ts`. Bezeichner englisch, UI-Texte deutsch.

### 5.1 Client → Server

```ts
export type TavernMode = "deck" | "dice" | "poker" | "slots";
export type DeckVariant = "basic" | "devil" | "chaos";
export type DiceVariant = "basic" | "traditional";
export type ClockSetting = 0 | 20 | 30 | 45; // Sekunden pro Zug, 0 = ohne Uhr (nur Offline-Autopilot)

export type TavernSetup =
  | { mode: "deck"; variant: DeckVariant; seats: number[]; clock: ClockSetting }
  | { mode: "dice"; variant: DiceVariant; seats: number[]; clock: ClockSetting; big: boolean };

export type TavernAction =
  // Host, Phase "setup"
  | { type: "setup"; setup: TavernSetup }
  | { type: "begin" }
  | { type: "back" }
  // Host, jederzeit außer setup/finished: offline-Spieler aufgeben lassen
  | { type: "forfeit"; seat: number }
  // Liar's Deck
  | { type: "play"; cards: string[] }      // 1–3 (Chaos: genau 1) eigene Karten-IDs
  | { type: "liar" }                       // letzten Zug anfechten
  // Liar's Dice
  | { type: "bid"; count: number; face: number }
  | { type: "spotOn" }                     // nur Traditionell
  // Abzug / Ziel
  | { type: "trigger" }                    // Abdrücken (Phase "trigger")
  | { type: "aim"; target: number };       // Ziel wählen (Phase "aim", Chaos)

// protocol.ts
tavern: (id: string, turn: number, action: TavernAction) => void;
```

### 5.2 Server → Client (`View.tavern`)

```ts
export type TavernPhase =
  | "setup"     // Vorphase am TV
  | "deal"      // Karten geben / Würfel werfen (nur Beats)
  | "turn"      // ein Spieler ist am Zug
  | "reveal"    // Aufdecken (nur Beats)
  | "aim"       // Chaos: Ziel(e) wählen
  | "trigger"   // Schütze(n) müssen abdrücken
  | "resolve"   // Abzüge/Gift auflösen (nur Beats)
  | "roundEnd"  // Zwischenstand (nur Beats)
  | "finished";

export type TavernSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  alive: boolean;
  out?: "shot" | "poison" | "forfeit";
  pulls?: number;      // Revolver: bisherige Abzüge (0..6)
  lives?: number;      // Gift: 0..2
  cards?: number;      // Liar's Deck: Handkartenanzahl
  dice?: number;       // Liar's Dice: Würfelanzahl (immer 5, für spätere Varianten offen)
};

export type DeckRank = "ace" | "king" | "queen" | "joker" | "devil" | "master" | "chaos";
export type Card = { id: string; rank: DeckRank };

export type DeckTable = {
  tableRank: "ace" | "king" | "queen";
  pile: number;                                   // verdeckt liegende Karten dieser Runde
  last?: { seat: number; count: number };         // anfechtbarer letzter Zug
  reveal?: {
    seat: number;                                 // Ausspielender
    accuser: number;
    forced: boolean;                              // Pflichtanklage
    cards: DeckRank[];                            // erst ab Beat "flip"
    truthful?: boolean;                           // erst ab Beat "verdict"
    special?: "devil" | "master" | "chaos";
  };
  shots?: {                                       // Auflösung, schrittweise befüllt
    shooter: number;                              // wessen Revolver
    target: number;                               // wer getroffen würde (Basic: = shooter)
    result?: "click" | "bang";                    // erst ab eigenem Beat
    chamber?: number;                             // nur bei "bang"
  }[];
};

export type Bid = { count: number; face: number };
export type DiceTable = {
  total: number;                                  // Würfel im Spiel
  bid?: Bid & { seat: number };
  history: (Bid & { seat: number })[];            // Gebote dieser Runde
  reveal?: {
    call: "liar" | "spotOn";
    caller: number;
    bid: Bid & { seat: number };
    dice?: { seat: number; faces: number[] }[];   // erst ab Beat "lift"
    counted?: number;                             // läuft beim Beat "count" hoch
    drinkers?: number[];                          // erst ab Beat "drink"
  };
};

export type Legal = {
  play?: { min: number; max: number; devilAlone: boolean };
  liar?: boolean;
  forcedLiar?: boolean;                           // nur noch „LÜGNER!“ möglich
  bid?: { min: Bid; maxCount: number };
  spotOn?: boolean;
  trigger?: boolean;
  aim?: number[];                                 // erlaubte Ziele
};

export type TavernView = {
  id: string;
  mode: TavernMode;
  variant: DeckVariant | DiceVariant;
  phase: TavernPhase;
  round: number;
  turn: number;
  paused: boolean;
  seats: TavernSeat[];                            // nur Tischplätze, Reihenfolge = Zugreihenfolge
  actors: number[];                               // wer gerade handeln muss
  clock?: { left: number; total: number };        // ms, gemeinsam für alle actors
  autopilot?: number;                             // Seat, für den gerade automatisch gespielt wurde
  beat?: Beat;
  deck?: DeckTable;
  dice?: DiceTable;
  winner?: number | null;                         // null = niemand überlebt
  setup?: TavernSetup & { candidates: number[] }; // Phase setup (alle sehen die Auswahl)
  // Nur für den jeweiligen Spieler:
  me?: {
    seat: number;
    spectator: boolean;
    hand?: Card[];
    dice?: number[];
    aimed?: number;                               // eigene Zielwahl (Chaos)
    legal: Legal;
  };
};
```

Konvention: Felder, die „erst ab Beat X“ gefüllt sind, setzt der Director in seinem `run` des jeweiligen Beats. So kann kein Client das Ergebnis vorab aus der View lesen.

---

## 6. Modus 1: Liar's Deck

### 6.1 Klassisch – Regeln

- **Deck:** 6 × Ass, 6 × König, 6 × Dame, 2 × Joker (Joker passen immer) = 20 Karten.
- **Rundenstart:** Alle Karten zurück, mischen, Tischkarte zufällig aus {Ass, König, Dame}, jeder **lebende** Spieler erhält 5 Karten. Bei 2–3 Spielern bleiben Karten unbenutzt und geheim.
- **Startspieler:** Runde 1 zufällig unter den Lebenden. Danach Regel 6.3.
- **Zug** des Spielers am Zug (er hat ≥ 1 Karte):
  - gibt es einen anfechtbaren letzten Zug: **„LÜGNER!“** *oder* 1–3 Karten legen (Legen = dem Vorgänger glauben);
  - sonst (erster Zug der Runde): 1–3 Karten legen.
  Gelegte Karten gelten als Behauptung „alles Tischkarte“.
- **Anfechtung** betrifft nur den **letzten** Zug (`last`). Frühere Züge bleiben ungeprüft verdeckt.
- **Aufdecken:** Alle Karten des letzten Zugs werden umgedreht. Wahr ⇔ jede Karte ist Tischkarte oder Joker.
  - wahr ⇒ der **Ankläger** muss abdrücken;
  - mindestens eine falsch ⇒ der **Beschuldigte** muss abdrücken.
- **Abzug:** siehe 3.3. `bang` ⇒ ausgeschieden. Danach Rundenende.
- **Partieende:** ≤ 1 Spieler lebt. Sieger = letzter Lebender.

### 6.2 Edge Cases (alle in `tavern-deck.test.ts`; für das echte Deck zusätzlich in `tavern-deck-full.test.ts`)

| # | Fall | Verhalten |
|---|---|---|
| E1 | Spieler mit 0 Karten | ist für den Rest der Runde sicher und wird bei der Zugwahl übersprungen |
| E2 | Der letzte Zug war der letzte Kartenzug des Beschuldigten (er hat jetzt 0) | Anfechtung bleibt erlaubt; er muss bei Lüge abdrücken |
| E3 | **Pflichtanklage:** Nach einem Zug von P ist der nächste Spieler Q der **einzige** Lebende mit Karten | Q darf nicht legen; einzige Aktion ist „LÜGNER!“ (`legal.forcedLiar`). Auto nach `forcedMs` (siehe Timing), damit kein Deadlock entsteht |
| E4 | Nach einem Zug hat **niemand** mehr Karten (kann nach Invariante nicht vorkommen) | Defensiv: nächster Lebender nach P klagt automatisch an. Simulationstest belegt, dass der Fall nie eintritt |
| E5 | „LÜGNER!“ ohne `last` (erster Zug) | ignoriert |
| E6 | Aktion von jemandem, der nicht in `actors` ist | ignoriert |
| E7 | 0 oder > 3 Karten, doppelte IDs, fremde IDs | ignoriert |
| E8 | Veralteter `turn` / falsche Spiel-ID / falsche Phase | ignoriert |
| E9 | Spieler hat keine passende Karte | muss trotzdem legen oder anfechten (Bluff erzwungen) |
| E10 | 6. Abzug | immer `bang` |
| E11 | Ausgeschiedener Spieler | bekommt keine Karten mehr, wird übersprungen, bleibt als leerer Stuhl sichtbar |
| E12 | Ankläger bzw. Beschuldigter offline in Phase `trigger` | Abzugsuhr läuft, Autopilot drückt ab (Abschnitt 8) |
| E13 | Aufgeben (`forfeit`) während Runde | Spieler scheidet ohne Abzug aus; war sein Zug der anfechtbare `last`, verfällt die Anfechtbarkeit (der nächste legt frei); war er am Zug, geht der Zug weiter. ≤ 1 lebt ⇒ Ende |

**Invariante** (Simulationstest): Wenn Phase `turn` ist, gibt es genau einen Actor, der lebt und Karten hat; ist `last` gesetzt, ist `last.seat ≠ actor`.

### 6.3 Startspieler der nächsten Runde

Bezugsspieler B:
- Klassisch: der Spieler, der abgedrückt hat.
- Teufelskarte (alle anderen schießen): der Ausspielende der Teufelskarte → Start beim nächsten Lebenden **nach** ihm. **[Annahme]**
- Chaos: das (letzte) Ziel.

Start = B, wenn B lebt; sonst `nextAlive(B)`.

### 6.4 State-Machine Liar's Deck

```mermaid
stateDiagram-v2
  [*] --> setup
  setup --> deal: begin (Host, alle Gewählten online)
  deal --> turn: Beats deal (Mischen, Tischkarte, Austeilen)
  turn --> turn: play (Karten legen) → nextActor
  turn --> reveal: liar | Pflichtanklage | Autopilot
  reveal --> trigger: Basic/Devil – Schütze(n) feststehen
  reveal --> aim: Chaos – Zielwahl nötig
  aim --> trigger: alle Ziele gewählt / Uhr abgelaufen
  trigger --> resolve: alle abgedrückt / Uhr abgelaufen
  resolve --> roundEnd: alle Abzüge gezeigt
  roundEnd --> deal: ≥ 2 leben
  roundEnd --> finished: ≤ 1 lebt
  finished --> [*]
```

Beat-Folge je Übergang:
- `deal`: `deal` (2000 ms; TV: Tischkarte erscheint groß, Karten fliegen zu den Plätzen).
- `turn → turn`: `play` (800 ms, Karten rutschen zur Mitte) – danach neuer `turn`.
- `turn → reveal`: `accuse` (1200 ms, „LÜGNER!“-Schriftzug, Kamera zu Beschuldigtem) → `flip` (600 ms je Karte, gestaffelt) → `verdict` (1500 ms, „WAHR“ / „GELOGEN“, Kamera zum Schützen).
- `trigger`: keine Beats, wartet auf `trigger`-Aktion(en). TV: Figur hält den Revolver an die Schläfe (stilisiert), Herzschlag.
- `resolve` je Schuss: `spin` (1500 ms) → Spannungspause (600–1800 ms zufällig, ergebnisunabhängig) → `click` (1000 ms) oder `bang` (2500 ms).
- `roundEnd`: 2000 ms Zwischenstand (Trommeln aller Spieler).
- `finished`: `victory` (Gewinner im Lampenlicht), danach Buttons „Revanche“/„Spielauswahl“ am TV.

### 6.5 Teufelskarte (M2)

- Deck: Klassisch + **1 × Teufel** = 21 Karten; bei 4 Spielern bleibt 1 Karte ungeteilt (der Teufel ist also nicht in jeder Runde im Spiel). **[Annahme]** – alternativ ersetzt der Teufel einen Joker; per Konstante umschaltbar.
- Der Teufel darf **nur allein** gelegt werden (`legal.play.devilAlone`). Kombination ⇒ ignoriert; UI verhindert sie.
- Ungeprüft gelegt: keine Wirkung, er verschwindet im Stapel.
- Durch „LÜGNER!“ aufgedeckt: Beat `devil` (die Teufelskarte schwebt über die Tischmitte, das Lampenlicht kippt
  ins Rote, Kamera-Einstellung „Gruppe“). **Alle anderen lebenden Spieler** außer dem Ausspielenden – inklusive Ankläger – müssen abdrücken. Der Teufel zählt dabei nicht als „Lüge“ des Ausspielenden; er drückt nicht ab.
- Gleichzeitiger Abzug: Phase `trigger` mit mehreren `actors`; jeder drückt selbst. Auflösung danach nacheinander in Sitzreihenfolge ab dem Ausspielenden (Spannung), Ergebnis unabhängig von der Reihenfolge.
- Kann nicht zu 0 Überlebenden führen (Ausspielender schießt nicht).
- Autopilot spielt den Teufel nie freiwillig.

### 6.6 Chaos (M2)

- Deck: 5 × König, 5 × Dame, 1 × Meister, 1 × Chaos = 12 Karten. Tischkarte zufällig König oder Dame. 3 Karten je Spieler, **genau 1 Karte pro Zug**.
- **„Auf Gegner schießen“** statt Selbstschuss. Jeder benutzt den **eigenen** Revolver (`pulls` des Schützen steigt); trifft die Kugel, scheidet das **Ziel** aus.
- Auflösung nach „LÜGNER!“:
  - **Normale Karte, gelogen:** Ankläger wählt ein Ziel (beliebiger lebender Gegner) und drückt ab.
  - **Normale Karte, wahr:** Der Beschuldigte wählt ein Ziel und drückt ab. **[Annahme]** (Auftrag nennt nur den Lügen-Fall.)
  - **Meister:** Der Ausspielende wählt sein Ziel und drückt ab (unabhängig davon, wer angeklagt hat). Meister zählt nicht als Tischkarte. **[Annahme]**
  - **Chaos:** Alle Lebenden wählen gleichzeitig je ein Ziel (nicht sich selbst) und drücken ab. Auflösung in Sitzreihenfolge; ein bereits Getroffener kann trotzdem noch selbst schießen (gleichzeitig). **[Annahme]**
- Zielwahl in Phase `aim` (geheim bis zur Auflösung). Ohne Wahl bei Uhrablauf: zufälliges lebendes Ziel.
- **Alle tot** (z. B. 2 Spieler schießen sich bei Chaos gegenseitig): `winner = null`, Ansage „Das Haus gewinnt.“
- Startspieler nächste Runde: letztes Ziel (bzw. nächster Lebender).

---

### 6.7 Option „Echtes Deck (52)“ (nur Klassisch)

Optionale Einstellung von Liar's Deck Klassisch. **Standard bleibt das 20er-Deck** (`cards: "classic"`).

- **Setup (TV), bis zum 24.12.2026** (seitdem ohne Knopf, nur noch am Server wählbar): In der Spalte „Variante“ steht unter „Deck“ die Wahl **Klassisch (Standard)** | **Echtes Deck (52)**.
  Bei Teufelskarte und Chaos ist „Echtes Deck“ deaktiviert („nur bei Klassisch“). Nur bei aktivem echtem Deck erscheint
  der Schalter **+2 Joker** (Standard: aus). Tischgröße: Klassisch 2–4, Echtes Deck 2–6 (2.4). Wer beim Zurückschalten
  auf Klassisch über vier hinaus sitzt, schaut zu.
- **Deck:** 4 Farben (♠ Pik, ♥ Herz, ♦ Karo, ♣ Kreuz) × 13 Werte (2–10, Bube, Dame, König, Ass) = 52 Karten, also genau
  **vier echte Treffer** je Wert. Mit „+2 Joker“ 54 Karten; Joker passen wie im 20er-Deck immer.
- **Rundenstart:** Alle Karten werden gemischt und **komplett** reihum an die Lebenden verteilt, beginnend beim
  Startspieler. Geht die Teilung nicht auf, erhalten die Spieler ab dem Startspieler je eine Karte mehr (Differenz ≤ 1;
  `shares()` in `shared/tavern/deck.ts`). Der Server lost genau **einen Tischwert** aus allen 13 Werten aus; er gilt für die
  ganze Runde, eine freie Wertansage gibt es nicht.
- **Ablauf unverändert:** Zug (1–3 Karten verdeckt legen oder „LÜGNER!“), Aufdecken, Roulette, Startspielerregel 6.3,
  E1–E13, Pflichtanklage, Autopilot, Pause und Aufgeben gelten wörtlich wie in 6.1/6.2. Nach jeder Auflösung wird neu
  gemischt, komplett verteilt und ein neuer Tischwert gelost.
- **Projektion:** `Card.suit` steht nur in der eigenen Hand. `DeckTable.full = { hits: 4, jokers: 0 | 2 }` ist öffentlich.
  `reveal.suits` (Farben passend zu `reveal.cards`, Joker `null`) erscheint wie `cards` erst mit Beat `flip`. Karten-IDs
  sind je Runde neu und unabhängig von Wert und Farbe.
- **Handy:** Bis sechs Karten bleibt der Fächer. Ab sieben Karten zeigt das Handy ein Kachelraster (höchstens sieben
  Spalten, ohne Scrollen und Zoomen), sortiert nach Wert, dann Farbe, Joker am Ende. Beim Ansehen (Hold-to-Peek) tragen
  echte Treffer und Joker einen goldenen Rahmen; verdeckt verrät das Raster nichts. Die Auswahl bleibt 1–3 Karten.
- **TV:** Die Tischkarte heißt in der Mehrzahl („KÖNIGE“) mit „4 im Deck (+ 2 Joker) · n am Stapel“. Die Schilder
  zeigen die Kartenzahl als Zahl. 3D-Kartentexturen für alle 52 Karten entstehen bei Bedarf auf Canvas (Wert und
  Farbsymbol in Rot oder Schwarz im Spelunken-Papierstil), werden je Wert und Farbe zwischengespeichert und beim
  Verlassen freigegeben.

## 7. Modus 2: Liar's Dice (M3)

### 7.1 Klassisch

- Jeder lebende Spieler: 5 Würfel (je Runde neu geworfen, Server) und 2 Leben (Giftflaschen).
- Zug: **Gebot** (`count` × `face`) *oder* **„LÜGNER!“** auf das letzte Gebot.
- Gebotsordnung: neues Gebot ist höher ⇔ `count > alt.count` (beliebige Augenzahl) **oder** `count == alt.count && face > alt.face`. `face ∈ 1..6`, `1 ≤ count ≤ total`.
- Erstes Gebot der Runde: beliebig gültig; „LÜGNER!“ erst ab dem ersten Gebot.
- Auflösung: Alle Becher heben, passende Würfel (`face`) zählen.
  - `gezählt ≥ count` ⇒ **Ankläger** trinkt;
  - `gezählt < count` ⇒ **Bieter** trinkt.
- 2. Flasche ⇒ ausgeschieden. Partieende bei ≤ 1 Lebendem.
- Höchstgebot erreicht (`count == total`, `face == 6`): nur noch „LÜGNER!“ (bzw. „PUNKTGENAU!“) möglich.

### 7.2 Traditionell

- **Einsen sind Joker** für jede andere Augenzahl. Bei einem Gebot auf Einsen zählen nur Einsen.
- Gebotsordnung bleibt wie oben (Einsen sind die niedrigste Augenzahl). **[Annahme]** – keine Halbierungsregel aus anderen Würfelbluff-Traditionen.
- Zusätzliche Aktion **„PUNKTGENAU!“** auf das letzte Gebot:
  - `gezählt == count` ⇒ **alle anderen** Lebenden trinken je eine Flasche;
  - sonst trinkt der Rufer.
  - Kann mehrere gleichzeitig eliminieren; der Rufer überlebt immer ⇒ nie 0 Überlebende.

### 7.3 Startspieler, Edge Cases

- Startspieler nächste Runde: wer zuletzt getrunken hat (bei „PUNKTGENAU!“-Treffer: der Rufer), falls tot der nächste Lebende.
- Gebot ≤ letztes Gebot, `count > total`, `face` außerhalb 1..6, Nicht-Ganzzahl ⇒ ignoriert.
- „PUNKTGENAU!“ in Klassisch ⇒ ignoriert.
- Würfelanzahl bleibt 5 (Lebenssystem statt Würfelverlust).

### 7.4 State-Machine Liar's Dice

```mermaid
stateDiagram-v2
  [*] --> setup
  setup --> deal: begin
  deal --> turn: Beat roll (alle Becher schütteln)
  turn --> turn: bid → nächster Lebender
  turn --> reveal: liar | spotOn | Autopilot
  reveal --> resolve: Beats lift → count
  resolve --> roundEnd: Beats drink (je Trinker) → survive | poisoned
  roundEnd --> deal: ≥ 2 leben
  roundEnd --> finished: ≤ 1 lebt
```

Beats: `roll` 1800 ms · `accuse` 1200 ms · `lift` 1200 ms · `count` 350 ms je Treffer (Würfel leuchten nacheinander auf, Zähler läuft) · `verdict` 1500 ms · `drink` 2000 ms · `survive`/`poisoned` 1500/2500 ms.

---

## 7a. Modus 3: Liar's Poker (M4a)

Regel-Nachtrag vom 18.12.2026, vom Auftraggeber entschieden (K1–K4 in Abschnitt 11). Variante: **Hold'em** (`poker`/`holdem`), 2–6 am Tisch.

### 7a.1 Regeln

- **Karten:** echtes 52er-Blatt ohne Joker, je Hand neu gemischt. Jeder lebende Spieler erhält **2 Handkarten** (geheim),
  dazu kommen **5 Gemeinschaftskarten** (öffentlich): Flop 3, Turn 1, River 1.
- **Einsatz = Kugeln.** Jede Hand legt jeder Lebende **1 Kugel** ein (Ante, K1). Höchstens **6 Kugeln** – mehr passt
  nicht in die Trommel. Es gibt keinen Kugelvorrat; jeder kann immer bis 6 mitgehen, also keine Nebentöpfe.
- **Setzrunden:** Preflop, Flop, Turn, River. Wer am Zug ist, hat genau eine dieser Aktionen:
  - **Schieben** – nur wenn der eigene Einsatz dem Höchsteinsatz entspricht;
  - **Mitgehen** – eigener Einsatz steigt auf den Höchsteinsatz;
  - **Erhöhen** – um genau **1 Kugel** über den Höchsteinsatz (nur unter 6);
  - **All-in** – sofort auf 6 Kugeln (nur unter 6);
  - **Aussteigen** – sofort mit dem **eigenen bisherigen Einsatz** abdrücken (K3, Revolver frisch geladen);
  - **Feiglingsausstieg** – siehe unten.
  Eine Setzrunde endet, wenn jeder Spieler, der noch in der Hand ist, in dieser Runde gehandelt hat und alle den
  Höchsteinsatz halten. Steht der Höchsteinsatz bei 6 und alle halten ihn, entfallen die weiteren Setzrunden; die
  restlichen Gemeinschaftskarten werden direkt aufgedeckt.
- **Reihenfolge:** Startspieler der ersten Hand zufällig, danach rotiert er zum nächsten Lebenden. Jede Setzrunde
  beginnt beim Startspieler (bzw. dem nächsten, der noch in der Hand ist).
- **Revolver:** Für jeden Schuss wird die Trommel frisch mit so vielen Kugeln geladen, wie der Einsatz verlangt, und
  gedreht. Trefferchance = Kugeln / 6; mit 6 Kugeln ist der Schuss sicher tödlich. Es gibt keinen Abzugsstand über
  Hände hinweg.
- **Showdown** nach dem River: Alle, die noch in der Hand sind, decken auf; gewertet wird die beste Fünferkombination
  aus 7 Karten (Rangfolge: Höchste Karte, Paar, Zwei Paare, Drilling, Straße, Flush, Full House, Vierling,
  Straight Flush; Ass auch unten in der Straße A-2-3-4-5; Farben sind gleichwertig). Die beste Hand überlebt
  ohne Schuss; **alle anderen drücken mit dem Höchsteinsatz ab** (K3). **Gleichstand:** alle Besten sind sicher.
- **Ohne Showdown:** Ist nur noch einer in der Hand, gewinnt er sie, ohne aufzudecken; niemand sonst schießt mehr.
- **Feiglingsausstieg (K4):** einmal pro Partie und Spieler, nur im **ersten eigenen Zug einer Hand**: aussteigen,
  ohne abzudrücken. Öffentlich sichtbar, wer ihn schon verbraucht hat.
- **Tausch (K4):** einmal pro Hand und Spieler, im eigenen Zug, solange der River noch nicht liegt: eine Handkarte
  gegen die oberste Karte des Restdecks tauschen. Kostenlos; der Zug geht danach weiter. Öffentlich ist nur, **dass**
  getauscht wurde.
- **Partieende:** ≤ 1 Spieler lebt. Da der Handgewinner nie schießt, überlebt immer mindestens einer (außer durch
  Aufgeben).

### 7a.2 Edge Cases

| # | Fall | Verhalten |
|---|---|---|
| P1 | Aussteigen des Vorletzten in der Hand | Er schießt; der Letzte gewinnt die Hand ohne Aufdecken |
| P2 | Schieben bei offenem Einsatz, Erhöhen/All-in bei 6, Mitgehen ohne Differenz | ignoriert |
| P3 | Feiglingsausstieg nach eigener Aktion in dieser Hand oder zum zweiten Mal in der Partie | ignoriert |
| P4 | Tausch nach dem River, zweiter Tausch in der Hand, fremde Karten-ID | ignoriert |
| P5 | Ausgeschiedene | bekommen keine Karten, setzen nicht, bleiben als leerer Stuhl sichtbar |
| P6 | Verlierer offline in Phase `trigger` | Abzugsfrist 10 s, dann drückt der Autopilot ab |
| P7 | Aufgeben (`forfeit`) | wie E13 in Liar's Deck: scheidet ohne Schuss aus; am Zug ⇒ der Nächste ist dran; ≤ 1 lebt ⇒ Ende |
| P8 | Gleichstand am Showdown | alle gleich Besten sicher, die anderen schießen |

**Autopilot:** schiebt, wenn möglich, sonst geht er mit. Er steigt nie aus, erhöht nie, tauscht nie. Abzug wie überall.

### 7a.3 Projektion

| Daten | Host/TV | Eigener Controller | Fremder Controller |
|---|---|---|---|
| Eigene Handkarten | ✘ (bis Showdown) | ✔ | ✘ (bis Showdown) |
| Gemeinschaftskarten | erst mit Beat `board` | ebenso | ebenso |
| Restdeck, getauschte Karten, Karten von Aussteigern | ✘ | ✘ | ✘ |
| Einsatz je Platz, Höchsteinsatz, ausgestiegen, Feigling verbraucht, getauscht | ✔ | ✔ | ✔ |
| Showdown-Hände mit Name der Kombination | ab Beat `flip` | ebenso | ebenso |
| Handgewinner | ab Beat `verdict` | ebenso | ebenso |
| Kugelposition in der Trommel | ✘ | ✘ | ✘ |

Eine Hand, die nicht aufgedeckt wurde (Aussteiger, kampfloser Gewinner), bleibt für immer geheim.

### 7a.4 State-Machine Liar's Poker

```mermaid
stateDiagram-v2
  [*] --> setup
  setup --> deal: begin
  deal --> turn: Beat deal (2 Karten je Platz, Ante)
  turn --> turn: check / call / raise / allin (Beat bet) · swap (ohne Beat)
  turn --> resolve: fold (Beats fold → load → spin → suspense → click | bang)
  resolve --> turn: noch ≥ 2 in der Hand
  turn --> turn: Setzrunde fertig (Beat board: Flop/Turn/River)
  turn --> reveal: River-Setzrunde fertig
  reveal --> trigger: Beats flip → verdict, Verlierer stehen fest
  trigger --> resolve: alle abgedrückt / Uhr abgelaufen
  resolve --> roundEnd
  turn --> roundEnd: nur noch einer in der Hand
  roundEnd --> deal: ≥ 2 leben
  roundEnd --> finished: ≤ 1 lebt
```

---

## 8. Reconnect, Disconnect, Aussteigen

| Situation | Verhalten |
|---|---|
| Handy verliert kurz die Verbindung | Spiel läuft weiter. TV markiert den Platz „offline“. Handy zeigt Overlay „Verbindung weg – Controls gesperrt“ (`!available`). Nach Reconnect: komplette View inkl. eigener Karten/Würfel; laufende Animationen springen per `beat.elapsed` an die richtige Stelle |
| Offline-Spieler ist am Zug | Zuguhr läuft normal; bei Ablauf spielt der Autopilot. Bei Einstellung „ohne Uhr“ (`clock = 0`) gilt für Offline-Spieler trotzdem eine Frist von 30 s |
| Offline-Spieler muss abdrücken / zielen | Abzugsfrist (10 s) läuft; danach automatischer Abzug bzw. zufälliges Ziel |
| Host (TV) offline | `paused = true`: alle Uhren und Beats frieren ein, Handys zeigen „Pausiert – Fernseher getrennt“. Weiter, sobald der Host zurück ist |
| Spieler kommt nicht wieder | Host kann nach ≥ 30 s Offline-Zeit „Aufgeben lassen“ (`forfeit`) → ausgeschieden ohne Abzug (E13). Ansonsten spielt der Autopilot bis zum Ende mit |
| Neue Verbindung derselben Sitzung | wie überall: alte Verbindung wird getrennt; späte Disconnects der alten ändern nichts (`active?.connection === socket`) |
| Später Beitritt | „Du bist bei der nächsten Partie dabei.“ |

**Autopilot** (`autopilot.ts`, deterministisch mit injiziertem RNG):
- Liar's Deck: bei Pflichtanklage „LÜGNER!“; sonst genau 1 Karte legen – bevorzugt eine passende (Tischkarte/Joker), sonst zufällig, nie den Teufel, wenn eine andere Karte da ist. Ruft nie freiwillig „LÜGNER!“.
- Liar's Dice: minimales gültiges Gebot (`minRaise`); ist keins mehr möglich, „LÜGNER!“.
- Abzug: drückt ab. Ziel: zufälliger lebender Gegner.

---

## 9. Controller- und TV-UX

### 9.1 Handy (Controller)

Fester Viewport `100dvh`, kein Scrollen/Zoomen (`touch-action: none`, `user-select: none`, Kontextmenü aus, Safe-Area-Ränder), Einhandbedienung: alle Aktionen im unteren Drittel.

Aufbau Liar's Deck:
```
┌──────────────────────────┐
│ Tisch: DAME   Kammer 2/6 │  Statusleiste (eigener Revolver, Tischkarte)
│ Ben legte 2 Karten       │  letzter Zug
├──────────────────────────┤
│                          │
│   [Kartenfächer 5 ▢▢▢▢▢] │  verdeckt; Daumen auflegen = aufdecken (Peek)
│                          │
├──────────────────────────┤
│ [   LÜGNER!   ] (rot)    │  nur wenn legal.liar
│ [ 2 Karten legen ]       │  aktiv bei 1–3 gewählten
└──────────────────────────┘
```
- **Am Zug:** ganzer Rand pulsiert in Seat-Farbe, Text „Du bist dran“, Uhrbalken, optional Vibration. Nicht am Zug: Aktionsflächen ausgegraut mit „Ada ist dran“.
- **Hold-to-Peek (Karten):** Karten sind standardmäßig verdeckt. Solange ein Finger auf dem Fächer liegt, sind sie offen. Antippen ohne Ziehen (`pointerdown` und `pointerup` auf derselben Karte, < 10 px Bewegung) wählt/abwählt die Karte; gewählte Karten sind hochgeschoben und bleiben auch verdeckt erkennbar (Markierung, nicht der Rang). Über den Fächer streichen = nur spicken. Beim Seitenwechsel (`visibilitychange`) sofort verdeckt.
- Pflichtanklage: nur noch ein großer Button „LÜGNER! (Pflicht)“.
- **Abzug (`TriggerPad`):** Trommel mit eigenem Stand, Button „Gedrückt halten zum Abdrücken“ (800 ms halten, Fortschrittsring) – verhindert versehentliches Auslösen. Ergebnis erst, wenn der TV-Beat es zeigt.
- **Zielwahl (Chaos):** große Figurenkacheln der lebenden Gegner.
- Liar's Dice: Becher verdeckt, gedrückt halten = Becher hebt sich. Gebot über zwei große Stepper (Anzahl ±, Augenzahl als 6 Würfel-Buttons), vorbelegt mit `legal.bid.min`; Buttons „Bieten“, „LÜGNER!“, „PUNKTGENAU!“ (nur Traditionell).
- Zeitkritische Buttons nach Repo-Regel: `onPointerDown` + `onClick` mit `e.detail === 0`; Halte-Buttons über Pointer-Events mit Abbruch bei `pointercancel`.
- Alle Aktionen normal emitten (keine `volatile`), da einzeln und wichtig.
- `aria-live` für „Du bist dran“, Urteil, eigenes Ausscheiden.

### 9.2 TV (Host): 2D-HUD über der 3D-Szene

Alle spielrelevanten Infos stehen als **DOM-Overlay** über dem Canvas – nie nur in der 3D-Szene, damit sie aus 3 m
bei 1280 × 720 lesbar bleiben, unabhängig von Licht und Kamerafahrt:
- **Tischkarte** oben mittig groß (Karte + Wort „DAME“, ≥ 12 % Bildhöhe).
- **Namensschilder** je Platz in Seat-Farbe mit Trommelstand „Kammer 2/6“ (kleine `Drum`-Grafik) bzw. zwei
  Flaschen, Handkarten-/Würfelanzahl, Offline-Marker. Position folgt dem 3D-Kopfanker des Platzes
  (`layout.ts` projiziert ihn). Damit React nicht pro Frame rendert, schreibt die Renderschleife nur
  CSS-Variablen (`--x`, `--y`) an die Schilder, und nur, wenn sich die Kamera bewegt hat.
- **Am Zug:** Schild leuchtet, Uhrring um das Schild; in 3D zusätzlich heller Lichtfleck auf dem Platz.
- **Letzter Zug** unten mittig als große Zeile: „Ben legt 2 × DAME“ (Behauptung).
- Liar's Dice: aktuelles Gebot riesig („VIER × ⚄“), darunter die letzten drei Gebote klein.
- **Banner** mittig für Ansagen: „LÜGNER!“, „WAHR“, „GELOGEN“, „KLICK.“, „PENG.“, „PUNKTGENAU!“ – mit
  Textschatten und dunkler Unterlage, damit sie auf jeder Kameraeinstellung lesbar sind.
- Pausen-Overlay, Autopilot-Banner, Host-Menü (Stumm, Aufgeben lassen, Zurück zur Auswahl nur im Endstand).
- Bei Kamera-Nahaufnahmen werden Schilder, die aus dem Bild fallen, am Bildrand angedockt statt zu verschwinden.

### 9.3 Zeiten (`timing.ts`, Startwerte)

| Konstante | Wert |
|---|---|
| `turnMs` | 20/30/45 s oder aus (Standard 30 s, kein Knopf im Setup) |
| `offlineTurnMs` (bei „aus“) | 30 s |
| `forcedMs` (Pflichtanklage) | 8 s |
| `triggerMs` / `aimMs` | 10 s / 12 s |
| `triggerHoldMs` (Handy) | 800 ms |
| `dealMs`, `playMs`, `accuseMs`, `flipMs` (je Karte), `verdictMs` | 2000, 800, 1200, 600, 1500 |
| `spinMs`, `suspenseMs` (zufällig), `clickMs`, `bangMs` | 1500, 600–1800, 1000, 2500 |
| `rollMs`, `liftMs`, `countMs` (je Treffer), `drinkMs` | 1800, 1200, 350, 2000 |
| `roundEndMs`, `victoryMs` | 2000, 3000 |
| `forfeitAfterMs` | 30 s offline |

---

## 10. Meilensteinplan

Abschluss jedes Meilensteins: `npm run typecheck`, `npm run build`, `npm test` grün; Browserprüfung mit `scripts/tavern-browser.mjs` bei 390 × 844 und 1280 × 720 (Screenshots angesehen); README um Regeln und **tatsächlich** ausgeführte Prüfungen ergänzt.

Die Browserprüfung deckt zusätzlich ab: TV mit WebGL (Canvas gerendert, alle Figuren und Schilder im Bild) und
ohne WebGL (Chrome mit `--disable-webgl` → Fallback spielbar); auf dem Handy wird kein Three.js-Chunk geladen
(Netzwerkanfragen prüfen); mehrfacher Wechsel Lobby ↔ Partie ohne wachsende `renderer.info.memory`.

### Meilenstein 1 – Bar-Engine + Liar's Deck Klassisch

Umfang:
- Protokoll- und Lobby-Integration (2.2), Vorphase `setup` mit Modus-/Variantenwahl (nur Liar's Deck Klassisch aktiv), Tischplatzwahl, Zuschauer.
- `table.ts`, `director.ts`, `revolver.ts`, `rng.ts`, `autopilot.ts` (Deck-Teil), `deck.ts` (basic).
- Projektion per Whitelist inkl. zufälliger Karten-IDs.
- TV 3D: `Scene.ts` mit Laden/Fallback/`dispose()`, Raum mit Tisch, Lampe, Lichtkegel und Nebel, Hufeisen-Sitzordnung
  für 2–4 Plätze, Figuren aus `Cast.ts` (additive `parts`) auf Kneipenstühlen mit Posen Warten/Am Zug/Legen/Anklagen/
  Roulette/Erleichtert/Ausgeschieden/Sieg, 3D-Karten mit Flug und Umdrehen, 3D-Revolver mit drehender Trommel,
  Kameraeinstellungen Übersicht/Fokus/Aufdecken/Roulette/Sieg.
- TV-HUD: Tischkarte, Namensschilder mit Trommelstand, Banner, Uhr, Pause, Endstand + Revanche; Fallback `Flat.tsx`.
- Handy: Fächer mit Hold-to-Peek, Legen/LÜGNER, Pflichtanklage, Abzug halten, Status, Offline-Overlay.
- Audio-Grundgerüst: Raumton, Rascheln, Umdrehen, Trommel, Herzschlag, Klick, Schuss.

Tests:
- `tavern-revolver.test.ts`: für jede Kugelposition k ∈ 1..6 fällt der Schuss genau beim k-ten Abzug; `pulls` bleibt über Runden; nie ein 7. Abzug; Kugelposition gleichverteilt (Stichprobe mit gemocktem RNG).
- `tavern-table.test.ts`: `nextAlive` mit Ausgeschiedenen/0-Karten-Spielern; `turn`-Zähler verwirft alte Aktionen; Zuguhr + Autopilot mit `t.mock.timers`; Host-Pause friert Uhr und Beats ein und setzt korrekt fort; Director spielt Beats in Reihenfolge und setzt Ergebnisse erst im passenden Beat.
- `tavern-deck.test.ts`: Deck 20 Karten / Verteilung je 5 / eindeutige IDs; Wahrheitsprüfung inkl. Joker; E1–E13 einzeln; Startspielerregel 6.3; Partieende; Revanche = neue ID, Revolver neu geladen, `pulls` 0.
- `tavern-sim.test.ts`: 2 000 seeded Partien mit 2, 3 und 4 Spielern und zufälligen (gültigen und ungültigen) Aktionen: jede Partie endet, Invariante aus 6.2 gilt nach jedem Schritt, keine View enthält fremde Geheimnisse.
- `tavern-socket.test.ts`: nur Host startet/konfiguriert; Spieler können keine Setup-Aktionen; jede View enthält nur eigene Karten; Host-View ohne `hand`; kein `chambers` irgendwo im JSON; Reconnect liefert die eigene Hand wieder, ohne doppelten Platz; späte Disconnects der alten Verbindung melden nicht ab; zwei Räume isoliert.

Abnahme: Partie mit Host + 3 Handys (bzw. simulierten Controllern) vollständig spielbar inkl. Pflichtanklage und Ausscheiden; kein Geheimnis in fremden Views.

#### Umsetzungsstand M1 (Abweichungen von diesem Entwurf)

- Kein eigenes `Flat.tsx`: Der Fallback ist das HUD im Modus `hud-flat` mit Avatar-Schildern in einer Reihe.
- HUD verdeckt keine Figur: Namensschilder (mit Trommel und Kugelstand) sitzen nicht fest über dem Kopf, sondern
  suchen je Bild den freien Platz am nächsten zum eigenen Kopf (Figuren samt angelegtem Revolver und feste
  HUD-Teile sind Hindernisse). Tischkarte und aufgedeckte Karten wechseln in die Bildecke, die frei ist; Banner und
  Endstand stehen mit 3D-Szene unter dem Gesicht bzw. am rechten Rand. Liegende Revolver liegen weit innen auf dem
  Tisch neben dem Fächer.
- Kein Client-`Director.ts`: Posen, Kameraeinstellungen und Kartenflüge leitet `scene/Scene.ts` direkt aus Beat
  und Fortschritt ab. Dazu kommen `util.ts` (Namen, Farben, Ansagen) und `Drum.tsx` (2D-Trommel).
- Beat-Art `suspense` (600–1800 ms, zufällig) zwischen `spin` und `click`/`bang`. Phase `aim` und die Beats für
  Teufel und Chaos fehlen in den M1-Typen und kommen mit M2.
- `tavern-table.test.ts` ist nicht eigenständig: Sitzfolge, Zugzähler, Uhr, Autopilot und Pause stecken in
  `tavern-deck.test.ts`, Deck und Sitzfolge zusätzlich in `tavern-revolver.test.ts`.
- Simulation mit 800 statt 2 000 Partien, um die Laufzeit der Testsuite klein zu halten. Ein einmaliger Lauf mit 1 500
  Partien war fehlerfrei.
- Aufgeben ist nur in den Phasen `turn` und `trigger` erlaubt. In der Vorphase sind 0–4 Plätze wählbar, „Runde geben“
  braucht mindestens 2 verbundene.
- Die Browserprüfung schaltet WebGL per Skript ab (`getContext` liefert `null`) statt mit `--disable-webgl`, damit
  derselbe Browser beide Wege zeigt. Den Speicher beim Wechsel Lobby ↔ Partie sichert `dispose()` im Code ab.
  `renderer.info.memory` wurde nicht gemessen.
- CSS: Alle Klassen sind unter `.tavern` gebündelt. Global gebündelte Namen anderer Spiele (`.pad`, `.flat`, `.pad-top`)
  werden gemieden, deshalb heißen sie hier `bar-pad`, `hud-flat` und `pad-head`.

### Meilenstein 2 – Teufelskarte, Chaos, Polish

- `deck.ts` um `devil` und `chaos`; Phase `aim`; gleichzeitiger Abzug mehrerer; Schießen auf Gegner (Revolver des Schützen, Treffer beim Ziel); Ausgang „Das Haus gewinnt“.
- Beats `devil`, `chaos`, `aim`; Teufels- und Chaos-Inszenierung am TV.
- Polish: Kamera-Einstellung „Gruppe“ für gleichzeitige Abzüge, Zielen auf Gegner in 3D (Figur dreht sich zum Ziel),
  rotes Teufelslicht, Staub und Rauch im Lichtkegel, Lampenpendeln/-flackern, optionale echte Schatten des Spots,
  feinere Figurenreaktionen (Zittern nach `pulls`, Wegschauen der Nachbarn), Vibration, verfeinerte Klänge
  (Hall, Herzschlag-Tempo nach `pulls`), Reduced-Motion-Pfade, Sitzwinkel für 5–6 Plätze (für M3 vorbereitet).
- Tests `tavern-deck-variants.test.ts`: Teufel nur allein; Teufel aufgedeckt ⇒ alle anderen inkl. Ankläger schießen, Ausspielender nicht; ungeprüfter Teufel ohne Wirkung; Chaos-Deck 12/3, max. 1 Karte; Ziel-Validierung (nur lebende Gegner, nicht man selbst); Meister/Chaos-Auflösung; alle tot ⇒ `winner = null`; Simulation erweitert.

#### Umsetzungsstand M2 (Abweichungen von diesem Entwurf)

- **Zielen und Abdrücken in einem Schritt:** Die Phase `aim` ersetzt für Schüsse auf Gegner die Phase `trigger`. Am Handy
  tippt man ein Ziel an und hält dann den Abzug (0,8 s). Die Aktion `{ type: "aim", target }` ist damit Wahl und Abzug
  zugleich. Danach folgt direkt `resolve`, kein zweites Warten auf `trigger`. Selbstschüsse (Klassisch, Teufel)
  bleiben bei `trigger`.
- **Beat `aim`** gehört zur Auflösung: je Schuss auf einen Gegner `aim` (1400 ms, Schütze dreht sich zum Ziel, Trommel
  rückt) → Spannungspause → `click`/`bang`. Erst mit `aim` wird `shots[i].target` öffentlich. In der Phase `aim` und davor
  ist `target` leer. Das eigene Ziel steht nur in `me.aim` des Schützen.
- **Sonderkarten im Tisch-Projekt:** `reveal.effect` (`devil | master | chaos`) ab dem Umdrehen, `truthful` bleibt dann
  leer. Der Meister nutzt den Beat `verdict` mit der Ansage „MEISTER“. Der Teufel hat den Beat `devil`, die
  Chaoskarte den Beat `chaos`. `legal.play.devilAlone` steht nur in der Variante Teufelskarte, `legal.aim` listet die
  erlaubten Ziele.
- **Neu laden nach Treffer** (Annahme A9).
- **Autopilot:** Hält er nur noch den Teufel, ruft er „Lügner“, solange das geht, und legt ihn erst dann.
- **Polish umgesetzt:**
  - Gruppenansicht für gleichzeitige Abzüge und das Zielen; Zweieransicht von Schütze und Ziel.
  - Figur dreht den Oberkörper zum Ziel; der Revolver zeigt auf den Kopf des Ziels, solange es geheim ist auf die Tischmitte.
  - Rotes Teufelslicht (Spot, Lampenschirm, Lichtkegel); die Sonderkarte schwebt über dem Tisch.
  - Im Chaos flackert und pendelt die Lampe stärker.
  - Zittern nach `pulls` auch beim Zielen; Herzschlag auch in `aim`.
  - Vibration am Handy beim Zielen, wenn man selbst Ziel ist, und beim eigenen Ausscheiden.
  - Klänge für Teufel, Chaos und Hahnspannen.
  - Alle neuen Bewegungen folgen `prefers-reduced-motion`.
- **Nicht umgesetzt aus dem Polish-Paket:**
  - echte Schatten des Spots
  - Wegschauen der Nachbarn
  - Hall in den Klängen
  - 5–6 Plätze am Kartentisch (Sitzwinkel liegen seit M1 in `layout.ts`, Liar's Deck bleibt bei 4)
- **CSS:** `bomb.css` enthält inzwischen ungescopte Klassen `.hud-top`, `.plates` und `.plate`. Die Kneipe nennt
  ihre deshalb `.bar-hud`, `.bar-top`, `.bar-plates` und `.bar-plate`.
- **Browserprüfung:** `scripts/tavern-browser.mjs [Ausgabeordner] [basic|devil|chaos]`.

### Meilenstein 3 – Liar's Dice Klassisch und Traditionell

- `poison.ts`, `dice.ts` (shared + server), Autopilot-Teil, Großer Tisch bis 6 (Sechseck-Layout).
- TV 3D: Lederbecher (Schütteln, gleichzeitiges Heben), Würfel, Zählanimation (passende Würfel leuchten nacheinander),
  Giftflaschen vor jedem Platz, Pose *Gift*; HUD mit Gebotsanzeige. Handy: Becher-Peek, Gebots-Stepper, PUNKTGENAU.
- Tests `tavern-dice.test.ts`: Gebotsordnung (alle Grenzfälle), Gebotsgrenzen, Zählung mit/ohne Einsen-Joker, Gebot auf Einsen, LÜGNER-Ausgänge (≥ / <), PUNKTGENAU (Treffer ⇒ alle anderen trinken, Mehrfach-Ausscheiden; Fehlschlag ⇒ Rufer), PUNKTGENAU in Klassisch ignoriert, Höchstgebot, Startspieler, Projektion der Würfel (vor Aufdecken nur eigene).

#### Umsetzungsstand M3 (Abweichungen von diesem Entwurf)

- **Phasen:** `deal` (Beat `roll`) → `turn` (Beat `bid` nach jedem Gebot) → `reveal` mit den Beats `accuse`, `lift`, einem
  `count` je passendem Würfel (ohne Treffer ein Leerlauf von zwei Zählzeiten) und `verdict` → `resolve` mit `drink`
  und dann `survive` oder `poisoned` je Trinkendem, nacheinander in Sitzreihenfolge → `roundEnd`.
- **Projektion:** `DiceTable.reveal` hat zusätzlich `result` (Endzählung). `result` und `drinkers` erscheinen erst mit
  `verdict`, `dice` und `counted` erst mit `lift`. Die eigenen Würfel stehen in `me.dice`. Gebot und Verlauf sind öffentlich.
  Zahlenwörter („drei Fünfen“) erzeugt `bidText` in `shared/tavern/dice.ts`.
- **Tischgrößen** stehen in `seatLimits` (`shared/tavern/types.ts`). Beim Wechsel auf einen kleineren Tisch behält die
  Vorphase die ersten Plätze.
- **Aufgeben** geht in Liar's Dice nur in der Phase `turn`. Ein stehendes Gebot über mehr Würfel als noch im Spiel
  bleibt gültig und ist dann eben gelogen.
- **Autopilot:** schätzt je Augenzahl die eigenen Treffer plus den Erwartungswert der fremden Würfel (1/6, mit Joker 1/3).
  Liegt das Gebot mehr als einen Würfel darüber, ruft er „Lügner“. Sonst eröffnet oder erhöht er so billig wie möglich
  auf die Augenzahl mit dem größten Polster. „Punktgenau“ ruft er nie.
- **TV 3D:**
  - Lederbecher aus Kegelstümpfen. Beim Wurf schweben und schütteln sie. Beim Heben drehen sie sich um und
    landen mit der Öffnung nach oben an der Tischkante, damit sie weder Würfel noch Gesichter verdecken.
  - Würfel sind am TV erst sichtbar, wenn ihre Werte öffentlich sind.
  - Beim Zählen hüpft der jeweils gezählte Würfel, Treffer bleiben vergrößert, Nichttreffer werden dunkler.
  - Die Kamera schaut dabei steil (58°) von oben.
  - Giftflaschen mit Glas, leuchtender Flüssigkeit und Totenkopf-Etikett. Die getrunkene wandert zum Mund und kippt,
    der Füllstand sinkt.
  - Posen `drink` und `poisoned` (grünlich getönt, zusammengesackt).
  - Becher und aufgedeckte Würfel sind Hindernisse für die Namensschilder. Schilder untereinander zählen bei
    Überdeckung vierfach.
- **HUD:**
  - Gebotsanzeige an Stelle der Tischkarte: Anzahl, großer Würfel, die drei vorigen Gebote und die Würfel im Spiel.
  - Schilder mit Flaschen und Würfelanzahl. Nur in der Phase `reveal` zeigen sie die Würfel des Platzes mit hervorgehobenen Treffern.
  - Flache Ansicht bei 5–6 Plätzen in zwei Reihen.
- **Handy:** Becher gedrückt halten zeigt die Würfel und hebt passende zur gewählten Augenzahl hervor (mit Joker-Hinweis).
  Der Stepper bleibt immer gültig: Wechselt man die Augenzahl, steigt die Anzahl auf das nötige Minimum.
- **Nicht umgesetzt:**
  - eigener Socket.IO-Test für `bid` und `spotOn`
  - Lichtschweif beim Sprung vom rechten zum linken Ende der Zugreihenfolge
  - Wegschauen der Nachbarn
  - Hall in den Klängen

#### Umsetzungsstand Echtes Deck (52)

- **Typen:** `TableRank` umfasst alle 13 Werte (`fullRanks`), `Suit`, `fullDeck(jokers)`, `shares()` und `fullSeats`
  liegen in `shared/tavern/deck.ts`. `tableLimit(setup)` und `fullDeckOn(setup)` in `shared/tavern/types.ts` ersetzen
  den direkten Blick in `seatLimits`. Neue Rangnamen (Zwei … Bube, Mehrzahl „Könige“) stehen in `shared/tavern/text.ts`.
  Der Bube hat das Kürzel „B“ (deutsches Blatt) statt „J“.
- **Server:** `DeckGame` erhält `cards` und `jokers`; `dealFull()` ersetzt für das echte Deck die Verteilung, alles
  andere ist derselbe Code wie im 20er-Deck. Ungültige Werte für `cards`/`jokers` verwerfen das ganze Setup. Zu viele
  Plätze kürzt der Server auf die ersten nach Seat, statt das Setup zu verwerfen.
- **Vorphase am TV:** Die Zeitwahl steht jetzt unten zwischen „Zurück“ und „Runde geben“, damit Variante und Deck
  bei 1280 × 720 in eine Spalte passen. Ab sieben Gästen werden die Gästekacheln kleiner und dreispaltig.
- **3D:** Je Platz liegen höchstens neun Karten als Fächer auf dem Tisch, der Stapel zeigt bis zu 32 Karten. Tischaufsteller
  und gelegte Karten in der Tischmitte sind Hindernisse für die Namensschilder (gilt auch im 20er-Deck).
- **Tests:** `tests/tavern-deck-full.test.ts` (Standard, Umschalten inkl. Rückschalten auf vier, 52-Karten-Integrität
  für 2–6 Spieler mit und ohne Joker über zwei Runden, Tischwert-Verteilung, Wahrheit mit Joker, E1–E9 und E11–E13 – E10 hängt nur am Revolver und steht in
  `tavern-revolver.test.ts` –, Zero-Leak)
  und `tests/tavern-deck-full-sim.test.ts` (1.000 Partien, 2–6 Spieler, mit und ohne Joker).

### Meilenstein 4a – Liar's Poker

Regeln in Abschnitt 7a (Nachtrag vom 18.12.2026).
- `shared/tavern/poker.ts` (Handbewertung, Namen der Kombinationen), `server/tavern/poker.ts` (`PokerGame`), Autopilot-Teil.
- TV 3D: Gemeinschaftskarten in der Tischmitte, zwei verdeckte Handkarten je Platz, Kugeln als Einsatz vor jedem
  Platz, Aufdecken am Showdown, Roulette mit frisch geladener Trommel. HUD: Gemeinschaftskarten und Höchsteinsatz,
  Schilder mit Einsatz und Showdown-Hand. Handy: Handkarten mit Hold-to-Peek und Name der aktuellen Kombination,
  Setzknöpfe, Aussteigen als Halte-Knopf, Feiglingsausstieg, Tausch.
- Tests `tavern-poker.test.ts` (Bewertung aller Kategorien inkl. Ass-unten-Straße, Kicker, Gleichstand; Setzregeln,
  P1–P8, Startspieler, Projektion) und `tavern-poker-sim.test.ts` (Simulation mit Zero-Leak-Prüfung).

#### Umsetzungsstand M4a (Abweichungen von diesem Entwurf)

- **Phasen:**
  - `deal` (Beat `deal`) → `turn` (Beat `bet` nach jedem Setzen, `board` beim Aufdecken einer Straße).
  - Danach entweder `resolve` mit `fold` und dem Schuss des Aussteigers, ohne Beat bei Tausch und Feiglingsausstieg.
  - Oder am Showdown `reveal` mit `flip` und `verdict`, dann `trigger` (alle Verlierer gleichzeitig wie bei der
    Teufelskarte) und `resolve` mit `load`, `spin`, `suspense`, `click` oder `bang` je Schütze, zuletzt `roundEnd`.
  - Der Beat `load` dauert 400 ms plus 250 ms je Kugel. Die Trommel wird für jeden Schuss frisch geladen.
- **Projektion:**
  - `PokerTable` hat `street`, `board`, `bet`, `last` (letzter Zug mit Einsatz) und `showdown` (`hands`, `winners`).
  - Die Hände stehen schon mit dem Beginn des Beats `flip` im View, `winners` erst mit `verdict`.
  - Ein unangefochtener Sieger zeigt nichts.
  - Ausgestiegene haben am TV `cards: 0`, Tote den Einsatz 0.
  - Die eigenen Handkarten stehen in `me.hand`, die Namen der Kombinationen rechnet der Client mit `evaluate` und
    `handName` aus `shared/tavern/poker.ts`.
- **Tausch:** Die alte Karte ist aus dem Spiel und geht nicht zurück ins Deck. Der Tausch hat keinen eigenen Beat. Am TV
  steht „getauscht“ am Schild, die Zuguhr läuft weiter.
- **Feiglingsausstieg:** Er ist erlaubt, solange der Platz in dieser Hand noch nicht gehandelt hat. Er nutzt den Beat
  `fold` mit der Ansage „FEIGLING!“ und ohne Schuss.
- **Autopilot:** schiebt, wenn möglich, sonst geht er mit. Er erhöht nie und steigt nie aus.
- **TV 3D:**
  - Der Einsatz steht als Messingpatronen neben jedem Platz. Neue Kugeln fallen beim Setzen auf den Tisch, beim
    Aussteigen kippen sie um.
  - Die Gemeinschaftskarten liegen an der vorderen Tischkante, damit sie lesbar sind und keine Figur verdecken.
  - Die Trommel am Revolver zeigt die geladenen Kugeln.
  - Am Showdown drehen sich die Handkarten zur Kamera, die Kamera schaut steil (56°) von oben.
  - Gemeinschaftskarten und `.hud-line` sind Hindernisse für die Schilder. `.hud-line` gilt für alle Modi.
- **HUD:**
  - Statt der Tischkarte gibt es eine kompakte Karte oben rechts mit fünf Kartenplätzen, Hand, Straße und
    Höchsteinsatz „n / 6“.
  - Die Schilder zeigen eine Trommel mit Einsatz, „sicher“, „ausgestiegen“ und die Marken „getauscht“ und
    „Feigling verbraucht“.
  - Die Showdown-Hände stehen nur in der Phase `reveal` auf den Schildern. In `trigger` wären sechs Schilder zu groß.
- **Handy:**
  - Im Kopf stehen Kurzformen der Straßen (Preflop, Flop, Turn, River), weil „Vor dem Flop“ nicht in die Kopfzeile passt.
  - Aussteigen ist ein Halteknopf (0,8 s) mit dem Risiko „n zu 6“.
  - ALL-IN erscheint nur, wenn es mehr ist als eine Erhöhung.
  - Beim Abdrücken zeigt die Trommel die geladenen Kugeln.
- **Browserskript:** Variante `poker` von `scripts/tavern-browser.mjs` mit sechs Gästen und einer Zuschauerin. Sie spielt
  über die Oberfläche: ansehen, tauschen, Feiglingsausstieg, Aussteigen per Halten, Erhöhen, ALL-IN, Mitgehen,
  Abdrücken.
- **Nicht umgesetzt:**
  - eigener Socket.IO-Test für die Poker-Aktionen. Sie gehen über das Ereignis `tavern` und sind über `Tavern.act`
    in Fassadentest und Simulation geprüft.
  - Seitentöpfe, weil es keine Chips gibt.

### Meilenstein 4b – Bluff-Automat (Vorplanung)

Vor Beginn ist ein Regel-Nachtrag zu dieser Spec nötig.
- **Bluff-Automat:** 4 Walzen je Spieler (1 öffentlich am TV, 3 privat am Handy), Ansage 1/2/3 Herzen oder Jackpot, „LÜGNER!“ ⇒ Todesdrehung (kein Herz = ausgeschieden), ab 5 Punkten „Hinrichten“ für den Führenden, einmal „Doppeldrehung“. Offene Punkte: Symbolverteilung je Walze, Punktevergabe, Reihenfolge der Ansagen.
- Beide nutzen Table, Director, Projektion und Sound-Engine unverändert.

---

## 11. Annahmen und offene Punkte

| # | Annahme | Wo |
|---|---|---|
| A1 | Legen = Glauben; kein separater „Glauben“-Schritt | 6.1 |
| A2 | Startspieler nach Teufel: nächster Lebender nach dem Ausspielenden | 6.3 |
| A3 | Teufel wird zum 20er-Deck **hinzugefügt** (21 Karten), alternativ als Konstante umschaltbar | 6.5 |
| A4 | Chaos, wahre Karte: Beschuldigter schießt auf Gegner | 6.6 |
| A5 | Meister zählt nicht als Tischkarte; Ausspielender wählt Ziel | 6.6 |
| A6 | Chaos-Karte: gleichzeitige Auflösung, Getroffene schießen noch mit; alle tot ⇒ niemand gewinnt | 6.6 |
| A7 | Liar's Dice Traditionell: strikte Gebotsordnung, keine Einsen-Halbierung | 7.2 |
| A8 | Würfelanzahl bleibt 5, Leben über Giftflaschen | 7.3 |
| A9 | Wer mit dem eigenen Revolver einen Gegner trifft, lädt neu (frische Kugel, Trommel von vorn). Sonst stiege der Abzugszähler im Chaos über 6 | 6.6 |
**Entschieden** (13.12.2026, vor Meilenstein 1):

| # | Entscheidung | Wo |
|---|---|---|
| D1 | Mehr Spieler online als erlaubt: Host setzt die Höchstzahl an den Tisch (Liar's Deck 4), der Rest schaut zu | 2.4 |
| D2 | Zuguhr Standard 30 s mit Autopilot, am Server umstellbar auf 20 s, 45 s oder aus (seit dem 24.12.2026 ohne Knopf); Offline-Spieler haben immer eine Frist | 8, 9.3 |
| D3 | Abdrücken: 0,8 s am eigenen Handy gedrückt halten, automatisch nach 10 s | 9.1, 9.3 |
| D4 | TV in echtem 3D (Three.js) als erhöhte 3/4-Schrägansicht mit HUD-Overlay; Handys 2D | 3.8–3.10, 9.2 |
| D5 | Figuren: vorhandene `candidate()`-Figuren aus dem Quizstudio, additiv um `parts` erweitert | 3.9 |

**Entschieden** (18.12.2026, vor Meilenstein 4a):

| # | Entscheidung | Wo |
|---|---|---|
| K1 | Liar's Poker: Ante 1 Kugel je Hand, Erhöhen um genau 1 Kugel, All-in = 6, keine Blinds | 7a.1 |
| K2 | Meilenstein 4 wird geteilt: erst Liar's Poker (4a), dann Bluff-Automat (4b) | 10 |
| K3 | Aussteigen = sofort mit eigenem Einsatz abdrücken; am Showdown schießen alle außer der besten Hand mit dem Höchsteinsatz, Gleichstand der Besten ist sicher | 7a.1 |
| K4 | Feiglingsausstieg einmal pro Partie im ersten eigenen Zug einer Hand; Tausch einmal pro Hand im eigenen Zug vor dem River, kostenlos | 7a.1 |

Risiken:
- Lecks über IDs oder Timing – abgesichert durch zufällige IDs, Beat-Projektion und Simulationstest.
- WebGL-Leistung auf schwachen Smart-TV-Browsern – abgefangen durch 30-fps-Grenze, dynamische Auflösung, keine
  Shadow-Maps in M1 und den vollwertigen 2D-Fallback.
- Lesbarkeit im Dunkeln – alle Spielinfos stehen im HUD, nicht nur in der Szene; Figuren mit Gegenlicht und Mindesthelligkeit.
- iOS-Audio braucht die Freischaltung per Klick (Host-Klick auf „Runde geben“); `navigator.vibrate` fehlt auf iOS (nur Zusatz).
- `update(room)` sendet alle Views an alle – bei rundenbasiertem Spiel unkritisch, da nur bei Änderungen gesendet wird.
