# Spec: „Bowser's Big Blast“ – ein Zünder ist scharf

Stand: 25.12.2026 · Status: Design-Fragen entschieden, M1 bis M4 umgesetzt (Typprüfung, Build und Tests bestanden, im Browser mit Bots gespielt, Ton noch nicht angehört) · intern `kind: "blast"`, Raumfeld `room.blast`, Wurzelklasse `.blast`, CSS-Präfix `bb-`

In der Mitte grinst eine riesige Bombe, an der farbige Zünd-Hebel hängen. Genau einer ist scharf. Reihum drückt jede Person am Handy einen freien Hebel, dann läuft ein Funke das Kabel entlang: *Pffft* oder *KA-BLAMM*.
Wen es erwischt, der ist raus. Wer als Letzter übrig bleibt, gewinnt. 2–8 Personen, reines 2D an TV und Handy.

Technische Vorlagen sind Heiße Kartoffel (`src/server/potato/potato.ts`: 100-ms-Takt, `step`, `#`-Felder, Schonfrist) und Punktlandung (`src/client/pinpoint/Stage.tsx`: Canvas mit DOM-Köpfen darüber).
Eigene Festlegungen sind mit **[Annahme]** markiert, Schätzwerte mit **[Schätzung]**.

**Nicht enthalten:** weitere Optionen am TV, Sonderhebel, Power-ups, Wetten für Ausgeschiedene, Reaktionen, 3D.

**Gestaltung:** Der Titel gilt nur für dieses private Projekt. Bombe, Bühne und Klänge sind eigene Entwürfe aus Code, ohne externe Dateien und ohne nachgebildete Figuren.

## 1. Regeln und Ablauf

### 1.1 Setup (TV)

- Einzige Option: **Runden `1` (Standard) / `3`**. Darunter ein Satz: „Ein Hebel ist scharf. Wer bleibt übrig?“
- „Los geht’s“ braucht zwei verbundene Mitspieler (Menschen oder Bots) und nimmt alle auf, die dann verbunden sind. Damit stehen die Teilnehmer fest.
- Ein Raum fasst acht Mitspieler. Zuschauer sind deshalb nur Personen, die **nach** „Los geht’s“ beitreten: „Du bist bei der nächsten Partie dabei.“
- „Revanche“ im Endstand übernimmt die Rundenzahl und startet sofort, ohne Setup (Muster `previousPotato` in `lobby.ts`).

### 1.2 Zustandsautomat

```text
setup ─begin─▶ pick ─gedrückt─▶ suspense ─┬─ harmlos ─▶ safe ─▶ pick (nächste Person)
                ▲                         └─ scharf ──▶ explode ─┬─ noch ≥ 2 übrig ─▶ pick (neue Zünder)
                │                                                ├─ letzte Runde ───▶ finished
                └────────────── neue Runde ────── roundEnd ◀─────┴─ noch Runden offen
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `pick` | höchstens 10 s, im ersten Zug mit neuen Zündern 11,5 s | Die Person am Zug wählt. Der Zuschlag überbrückt das Auftauchen der neuen Zünder, gedrückt werden darf sofort. **[Annahme]** |
| `suspense` | 1,4 s · bei 2 freien Zündern 2,0 s · beim letzten 2,4 s | Hebel unten, der Funke läuft. Niemand kann etwas tun. |
| `safe` | 0,9 s | *Pffft!* Der Zünder bleibt unten. |
| `explode` | 2,8 s | *KA-BLAMM!* Die Person scheidet aus. |
| `roundEnd` | 5 s | Nur bei 3 Runden, nach Runde 1 und 2: Rundensieg und Punktestand. |
| `finished` | – | Endstand mit „Revanche“ und „Zur Spielauswahl“. |

- Bei `rounds === 1` folgt auf die letzte Explosion direkt `finished`, `roundEnd` kommt nie vor.
- Die Spannungspause hängt nur davon ab, wie viele Zünder **vor** dem Druck frei waren. Das sieht ohnehin jeder. Sie hängt nie vom Ergebnis ab.
- `step` steigt bei jedem Phasenwechsel. Jede Aktion nennt den erwarteten `step`, Verspätetes läuft ins Leere.

### 1.3 Zahl der Zünder

Wie gefährlich ein Zug ist, hängt nicht von der Wahl ab, sondern davon, wie oft jemand vor der Explosion drankommt. Fair ist es nur, wenn die Zahl der Zünder ein **Vielfaches der aktiven Spieler** ist. Dann hat jede Person beim Start eines Zyklus dieselbe Gefahr.

| Aktive Spieler | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|
| **Zünder** (`plungersFor`) | 4 | 6 | 4 | 5 | 6 | 7 | 8 |
| Risiko je Person und Zyklus | 50 % | 33 % | 25 % | 20 % | 17 % | 14 % | 13 % |
| *Zum Vergleich: Beispiel aus dem Auftrag* | *5* | *5* | *5* | *6* | *7* | *8* | *8* |
| *dort Risiko: wer beginnt / wer zuletzt drankommt* | *60 / 40* | *40 / 20* | *40 / 20* | *33 / 17* | *29 / 14* | *25 / 13* | *13 / 13* |

Mit immer 5 Zündern gewinnt im Finale zu zweit nur in 40 % der Fälle, wer beginnen muss. Das lässt sich durch Rotation nicht ausgleichen, weil es nur dieses eine Finale gibt. Die Spec weicht deshalb vom Beispiel ab (6.1).

`plungersFor(n)` in `src/shared/blast.ts` ist die einzige Stelle für diese Zahlen.

### 1.4 Zünder, Zug und Explosion

1. **Neuer Zyklus** (Rundenbeginn und nach jeder Explosion): Alle Zünder springen heraus, ihre Zahl folgt aus 1.3, die Reihenfolge der Farben wird gemischt, der scharfe Zünder neu gezogen (`Rng` aus `src/server/tavern/rng.ts`).
2. Der scharfe Zünder steht ab Beginn des Zyklus fest. Er wird nicht erst beim Drücken ausgewürfelt.
3. Die Person am Zug drückt einen freien Zünder. Schon gedrückte sind gesperrt, am Handy und am Server.
4. **Spätestens der letzte freie Zünder explodiert.** Er muss trotzdem selbst gedrückt werden (6.3).
5. **Zeit abgelaufen:** Der Server drückt einen zufälligen freien Zünder.

**Zugfolge:** Reihenfolge ist der Sitz, Ausgeschiedene werden übersprungen.

- Runde 1 beginnt bei einer zufälligen Person. Jede weitere Runde beginnt eine Person später in der ursprünglichen Reihenfolge.
- Nach einer Explosion beginnt die nächste aktive Person nach der ausgeschiedenen.

### 1.5 Punkte und Endstand

- Eine Runde bringt je Person **so viele Punkte, wie sie Mitspieler überlebt hat**: zuerst raus 0, Sieg bei fünf Personen 4. Gebucht wird beim Ausscheiden, der Sieg mit der letzten Explosion.
- **1 Runde:** Endstand nach Platzierung, „Ada gewinnt!“. Punkte werden nicht gezeigt.
- **3 Runden:** Es gewinnt die höchste Summe. Gleichstand an der Spitze ist ein geteilter Sieg wie in den anderen Show-Spielen.
- Reine Rundensiege wären zu grob: Bei acht gleich starken Personen stünde es nach drei Runden in 66 % der Partien unentschieden, mit Platzpunkten in 15 % (6.2).

### 1.6 Dauer

| Personen | 2 | 3 | 4 | 6 | 8 |
|---|---|---|---|---|---|
| 1 Runde | 0:16 | 0:37 | 0:53 | 1:34 | 2:24 |
| 3 Runden | 1:00 | 2:00 | 2:50 | 4:50 | 7:20 |

**[Schätzung: 3 s Bedenkzeit je Zug, ohne die längeren Spannungspausen am Zyklusende]** Wer zu acht als Erster rausfliegt, wartet in einer Runde rund zwei Minuten. Auch deshalb ist `1` der Standard.

### 1.7 Ausfälle

| Fall | Verhalten |
|---|---|
| TV getrennt | `paused: "tv"`: Alle Fristen und Aktionen ruhen. Danach geht es an derselben Stelle weiter. |
| Kein Mitspieler verbunden | `paused: "players"`, wie oben. Bots zählen als verbunden. |
| Person am Zug getrennt | Die Uhr läuft weiter. Nach 3 s am Stück offline drückt der Server zufällig, spätestens nach Ablauf der Zugzeit. |
| War beim Zugbeginn schon länger als 3 s offline | Der Server drückt nach 1,2 s, damit am TV erkennbar bleibt, wer dran ist. |
| Person kommt rechtzeitig zurück | Sie wählt selbst, mit der restlichen Zeit. |
| Wartende oder Ausgeschiedene getrennt | ohne Folgen, ihr Schild zeigt „getrennt“ |
| Neue Person mitten in der Partie | schaut zu |
| Host wählt „Spiel beenden“ | `leave` → `dispose()`, zurück zur Spielauswahl |

`paused` wird aus den Verbindungen abgeleitet und nie gespeichert. Gezählt wird nur je Platz, wie lange er am Stück getrennt ist.

## 2. Server und Protokoll

### 2.1 Dateien

```text
src/shared/blast.ts               Typen, Zeiten, plungersFor, suspenseMs, die acht Zünder (Farbe, Name, Symbolpfad)
src/server/blast/blast.ts         Klasse Blast: 100-ms-Takt, act(), view(seat), dispose()
src/server/bots/games/blast.ts    Bot-Adapter
src/client/blast/BlastGame.tsx    Weiche TV/Handy
src/client/blast/Screen.tsx       TV: Setup, HUD, Rundenstand, Endkarte
src/client/blast/Stage.tsx        Canvas-Schleife, darüber Köpfe und Namensschilder als DOM
src/client/blast/BombArt.tsx      Bombe als Standbild für Setup und Handy
src/client/blast/time.ts          Uhr der Phase und Restzeit des Zugs für TV und Handy
src/client/blast/parts.tsx        Symbol, Platz und Sitz für TV und Handy
src/client/blast/motion.ts        reine Funktionen: Plätze, Kabelkurven, Funkenlauf, Beben
src/client/blast/paint/           bomb.ts, plungers.ts, boom.ts, light.ts, backdrop.ts, craft.ts
src/client/blast/Pad.tsx          Handy
src/client/blast/sound.ts         Klänge (M2)
src/client/blast/blast.css
tests/blast.test.ts               Regeln, Zero-Leak und Ausfälle
```

**Unverändert benutzt:** `show/parts.tsx` (`Setup`, `Ranks`, `Encore`, `PadHead`, `Wait`, `Lost`, `hue`), `Avatar`, `BotTag`, `colors` aus `duel/Booths.tsx`, `createClock` aus `eyes/clock.ts`.

**`useAutoSeats.ts` bleibt außen vor.** Der Hook verteilt Sitze, wenn mehr Leute da sein können als Plätze. Hier passen immer alle acht an den Start.

### 2.2 Registrierung

| Datei | Änderung | M |
|---|---|---|
| `src/shared/protocol.ts` | `View.blast`, `"blast"` in `start` und `OrderEvent`, Event `blast(id, step, action)` | 1 |
| `src/shared/gameCatalog.ts` | Eintrag nach `potato` und in `allGameKinds`: „Bowser's Big Blast“, `show`, 2–8, „1–7 Min.“, Tags `2D`, `Nerven`, `Glück`, Akzent `#ff5a36` | 1 |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, Aufräumen in `lobby`, im allgemeinen Startteil und in `leave`, eigener Startzweig | 1 |
| `src/server/desk.ts` | Fall für das Handy mit Host-Rechten: Runden, „Los geht’s“, „Revanche“ | 1 |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter. Nicht in `tvFields`. | 1 |
| `src/client/main.tsx` | Routing und `gameId`-Kette | 1 |
| `src/client/music.ts` | Track `blast` und Zweig in `resolveMusic` | 2 |
| `tests/leave.test.ts`, `tests/bots.test.ts` | je ein Eintrag | 1 |
| `tests/music.test.ts` | Eintrag in der Track-Liste und Zustände | 2 |
| `README.md`, `CLAUDE.md` | Regeln, ausgeführte Prüfungen, Architekturabsatz | 4 |

- `desk.ts` stand nicht im Auftrag, ist aber Pflicht: `tests/remote.test.ts` geht den ganzen Katalog durch und verlangt für jedes Spiel eine Steuerung.
- `catalog.test.ts` leitet alles aus dem Katalog ab und bleibt voraussichtlich unverändert.
- Mehrere andere Spiele entstehen gerade in eigenen Worktrees und ändern dieselben Stellen. Einträge deshalb nur ergänzen, nichts umsortieren. So bleiben Konflikte beim Zusammenführen mechanisch.

### 2.3 Aktionen und Ansicht

```ts
export type BlastRounds = 1 | 3;
export type BlastPhase = "setup" | "pick" | "suspense" | "safe" | "explode" | "roundEnd" | "finished";
export type BlastAction =
  | { type: "setup"; rounds: BlastRounds } | { type: "begin" }   // nur Host, nur setup
  | { type: "press"; plunger: number };                          // nur wer am Zug ist, nur pick

export type BlastView = {
  id: string; step: number; phase: BlastPhase;
  paused?: "tv" | "players";
  rounds: BlastRounds; round: number;       // round ab 1, in setup 0
  elapsed: number;                          // Spielzeit seit Beginn der Phase in ms
  limit?: number;                           // Dauer der Phase in ms, fehlt in setup und finished
  plungers: { look: number; used: boolean }[]; // look: Farbe und Symbol
  turn?: number;                            // Sitz am Zug; in safe und explode: wer gedrückt hat
  pressed?: number;                         // Index, nur suspense, safe und explode
  auto?: "time" | "away";                   // der Server hat gedrückt: Zeit um oder getrennt
  seats: { seat: number; name: string; character: number; online: boolean; points: number }[];
  out: number[];                            // Ausgeschiedene dieser Runde in dieser Reihenfolge
  guests: number;
  me?: { canPress: boolean };               // eigenes Handy, fehlt bei Zuschauern
};
```

- `seat` kommt immer aus der Sitzung. `act` prüft Pause, `step`, Phase, Zug und bei `press`, dass `plunger` eine ganze Zahl im Bereich und noch frei ist. Alles andere wird stillschweigend ignoriert.
- Konstruktor: `new Blast(roster, notify, online, rounds = 1, { rng, arm })`. `arm(count)` legt nur in Tests den scharfen Zünder fest.
- `notify()` läuft nur bei Phasenwechsel, Rundenwahl und geänderter Pause. Die Uhr rechnen TV und Handy aus `elapsed` und `limit` selbst weiter.
- **Reihenfolge im Takt:** Pause prüfen → Offline-Zeiten zählen → `elapsed` weiterzählen → Druck für Getrennte → Phasenende.

### 2.4 Zero-Leak-Grenze

- `#armedIndex` ist ein privates `#`-Feld. Kein Getter, kein Log, keine Fehlermeldung nennt es, `view(seat)` liest es nie.
- Alle Ansichten sind bis auf `me` gleich. Der TV weiß nicht mehr als ein Handy, deshalb kann auch die Steuerung mit Host-Rechten nichts verraten.
- **Kein Umweg über die Spannungspause:** Der Druck wechselt nur nach `suspense`. Ob es knallt, entscheidet der Server erst an deren Ende, und bis dahin sind Ansicht, Dauer und Zeitpunkt jeder Nachricht gleich. Der TV zeichnet und vertont die Pause also zwangsläufig ohne Kenntnis des Ergebnisses.
- Dass der gedrückte Zünder scharf war, zeigt erst `phase: "explode"`. Vorher verrät keine Ansicht, welcher es ist. Nur beim letzten freien Zünder ergibt es sich aus der Regel (1.4). Wird die Partie abgebrochen, erfährt es niemand.
- **Beweis im Test:** Zwei Partien mit gleichem Zufall und gleichen Eingaben, aber anderem scharfen Zünder liefern bis zum Ende der Spannungspause für TV, alle Mitspieler und Zuschauer dieselben Ansichten (ohne `id`).

### 2.5 Bot-Adapter

`TurnAdapter<BlastView>`, sieht nur `view(seat)`.

- `cue`: nur wenn `me.canPress` und keine Pause, Schlüssel ist `step`. Bedenkzeit 1,2–3,2 s, bei höchstens zwei freien Zündern 2,0–4,5 s. Bei `pace: "fast"` 40 % davon. Immer unter den 10 s Zugzeit.
- `act`: zufälliger Zünder mit `used === false`, gezogen mit `ctx.rng`. Mehr ist aus der Ansicht nicht zu holen, Bots sind also genau so gut wie Menschen.

## 3. Fernseher und Ton

### 3.1 Bühne (Canvas 2D, 1280 × 720 logisch)

```text
┌──────────────────────────────────────────────────────────────┐
│ Runde 2/3                                    Noch 4 im Spiel │
│                          * ~                                 │
│                        ╭──┴──╮                               │
│                        │ ◣ ◢ │    grinsende Bombe            │
│                        │ ╲▁╱ │                               │
│                        ╰┬┬┬┬┬╯                               │
│            ╭────────────╯│││╰───────────╮    Kabel           │
│          ┬─┴─┬    ┬─┴─┬  ┬─┴─┬  ┬─┴─┬  ┬─┴─┬                 │
│          │ ★ │    │ ⚡ │  │ ♥ │  │ ✚ │  │ ● │   Zünder        │
│                     ADA WÄHLT …  7                           │
│  ⚙ frei   (Ada) (Ben BOT) (Cem) (Dana)                       │
└──────────────────────────────────────────────────────────────┘
```

- **Zünder:** plastischer Kasten mit T-Griff, 34 px Hub. Gedrückte sind unten, entsättigt und dunkler. Der Platz bleibt sichtbar.
- **Acht Zünder, immer Farbe und Symbol:** Rot Stern, Blau Blitz, Rosa Herz, Grün Kreuz, Gelb Kreis, Lila Mond, Orange Dreieck, Türkis Tropfen. Symbole sind SVG-Pfade in `shared/blast.ts`. Der TV zeichnet sie mit `Path2D`, das Handy als `<path>`, sie sind also überall gleich. Dunkles Symbol auf hellem Feld, die Farbe steht nie allein.
- **Platzfarben** erscheinen nur als Ring um Köpfe und Schilder, nie an Zündern oder Kabeln, weil sich beide Paletten ähneln.
- **Köpfe und Namen** liegen als DOM über dem Canvas (`Avatar`, `<BotTag seat />`), gesetzt per `transform` aus der Zeichenschleife (Muster `pinpoint/Stage.tsx`). Ausgeschiedene bleiben grau und berußt in der Reihe.
- Unbewegtes (Bühne, Vorhang, Kabel in Ruhe) wird einmal gemalt und danach kopiert. Gezeichnet wird mit höchstens doppelter Pixeldichte.
- Schrift mindestens 28 px bei 1280 × 720, nur die Namensschilder in der Reihe 21 px, damit acht nebeneinander passen. Unten links bleiben 72 × 72 px für das Zahnrad frei.

### 3.2 Bewegung (Grundform M1, ausgearbeitet in M3)

`motion.ts` rechnet alles aus Phase, `elapsed` und `limit`. Nach dem Neuladen steigt der TV dadurch an der richtigen Stelle ein, und in der Pause steht alles.

| Phase | Bild |
|---|---|
| `pick` | Kopf der Person am Zug wächst und tritt vor die Zünder, um ihn läuft die Zeit als Ring ab. Die Bombe schaut hin. In den letzten 3 s wird der Ring rot. |
| `suspense` | 0–0,3 s: Kopf tritt an den Zünder. 0,3–0,42 s: Griff knallt nach unten. Danach läuft der Funke bis zum Ende der Phase das Kabel entlang. Die Bombe schwillt bis 12 % an und zittert immer stärker. |
| `safe` | Funke verpufft als Rauchring, Bombe schrumpft und schaut enttäuscht, Kopf hüpft zurück, „Pffft!“ |
| `explode` | kurzes Zusammenziehen, Comic-Stern mit „KA-BLAMM!“, Druckwelle, Rauchballen, Ruß auf Kopf und Bühne, Beben 0,5 s. Wen es erwischt, der fliegt in hohem Bogen berußt zurück in die Reihe, die übrigen zucken zusammen. Dann „ADA IST RAUS!“, die Bombe setzt sich aus dem Rauch neu zusammen. |

- Kommt das Ergebnis über WLAN etwas später, wartet der Funke zitternd am Kabelende. Das passiert in beiden Fällen gleich.
- **Letzte zwei Zünder:** Licht dunkelt ab, Lichtkegel auf die Person, Funke läuft langsamer, Herzschlag. Rechts steht „Nur noch 2 Zünder!“ bzw. „Der letzte Zünder!“. Das alles hängt nur an der Zahl freier Zünder (`isTight` in `shared/blast.ts`, auch für die Musik). Den Takt des Herzschlags teilen sich Bild und Ton (`heartbeats` in `motion.ts`).
- Höchstens 90 Teilchen zugleich, eine Rauchwolke zählt einmal. Sie rechnen nur aus ihrem Alter (`chance` in `motion.ts`), deshalb steht in der Pause alles still. Ruß auf Podest und Dielen bleibt bis zum Rundenende. Kein Vollbildblitz, höchstens drei Helligkeitswechsel pro Sekunde.
- **`prefers-reduced-motion`:** kein Beben, kein Zittern, kein Anschwellen, ein Viertel der Teilchen. Der Funke läuft weiter, die Explosion ist ein Standbild mit Überblendung.

### 3.3 Endstand

- `roundEnd`: „Runde 1 geht an Ada!“, darunter `Ranks` mit den Punkten.
- `finished`: große Siegerfigur, Rangliste, „Revanche“ (groß) und „Zur Spielauswahl“ (`Encore`).

### 3.4 Klänge (nur TV, ab M2)

`sound.ts` leitet alles aus Übergängen der Host-Ansicht ab und spielt über `output(ctx)`. Stumm beim ersten Stand und 1 s nach dem Wiederverbinden, `dispose()` beim Verlassen. Startet ein Handy mit Host-Rechten, schaltet sich der Ton über `gestured()` frei.

| Anlass | Klang |
|---|---|
| neue Zünder | kurzes Rattern, ein Klick je Zünder |
| `pick`, letzte 3 s | Ticken im Sekundentakt |
| `suspense` | schwerer Hebel-Klack, dann britzelndes Rauschen mit steigender Tonhöhe über genau `limit` ms; bei höchstens zwei Zündern dazu Herzschlag |
| `safe` | *Pffft* (fallendes Rauschen) und helles Pling |
| `explode` | tiefer Schlag, breites Rauschen, Nachgrollen |
| `roundEnd` / `finished` | kurze / volle Fanfare |

Der letzte Stand bleibt beim Wechsel zur nächsten Partie erhalten, damit auch die Revanche hörbar beginnt (Muster `show/sound.ts`).
In der Pause bricht das Zischen ab und setzt danach an der passenden Tonhöhe wieder ein.

### 3.5 Musik (ab M2)

- Track `blast`: schleichender Show-Loop in d-Moll, gezupfter Bass, viel Luft auf der Zwei. `bpm` 112, `calmBpm` 94, `rushBpm` 138, 32 Schritte wie alle Tracks. Die Musik-Engine bleibt unverändert.

| Lage | `intensity` | `active` |
|---|---|---|
| `setup`, `roundEnd`, `finished` | `calm` | ja |
| `pick`, `safe` | `normal`, ab zwei freien Zündern `rush` | ja |
| `suspense`, `explode` | `rush` | **nein** – die Stille trägt das Zischen |
| Pause | `calm` | nein |

## 4. Handy

| Lage | Anzeige |
|---|---|
| Am Zug | „Du bist dran!“, Restzeit, große Tasten mit Farbe, Symbol und Name. Gedrückte sind grau, gestrichelt und gesperrt. `navigator.vibrate(60)` |
| Eigene Spannungspause | der gewählte Zünder groß, „Zisch …“, keine Eingabe |
| Harmlos / erwischt | „Pffft! Glück gehabt.“ / „KA-BLAMM! Du bist raus.“ mit `vibrate([80, 60, 200])` |
| Wartend | wer gerade wählt mit `Avatar`, darunter alle Zünder klein mit Stand, dazu „Du bist als Nächstes dran“ |
| Ausgeschieden | „Du bist raus · Platz 4“, sonst wie wartend |
| Zuschauer | wie wartend, dazu „Du bist bei der nächsten Partie dabei.“ |
| Pause / offline | „Pause – der Fernseher ist getrennt“ / „Verbindung unterbrochen“, Tasten gesperrt |

- **Tasten:** Hochformat zwei Spalten, Querformat bis vier, Text links und Raster rechts. Nie scrollend, mindestens 72 × 72 px. Bei acht Zündern im Hochformat also 2 × 4.
- Reihenfolge der Tasten wie am TV von links nach rechts.
- `onPointerDown` plus `onClick` mit `detail === 0`. Eingaben sind in den ersten 250 ms des eigenen Zugs gesperrt, damit kein verirrter Tipp zählt.
- Wer wartet, ausgeschieden ist oder zuschaut, sieht unter den Zündern alle Figuren klein: wer noch drin ist, wer drückt, wer schon rußig ist. Im Querformat steht die Figur links, Text und Stand rechts.
- Beim eigenen Druck färbt sich das ganze Handy: glühend, grün oder rot.
- Höhe `calc(100dvh - var(--remote, 0px))`, `touch-action: none`, `user-select: none`, `env(safe-area-inset-*)`, Kontextmenü unterdrückt.
- Kein optimistisches Bild: Der Zünder gilt erst als gedrückt, wenn der Server es meldet. Statuswechsel laufen über `aria-live`.

## 5. Meilensteine und Prüfung

**M1 – spielbarer Durchstich**
- Engine mit allen Phasen, geheimem Zünder, Ausscheiden, Zyklus-Reset, Zugzeit und Zero-Leak-Ansichten. `dispose()` und einfache TV-Pause.
- Bot-Adapter, Registrierung nach 2.2 samt Einträgen in `leave.test.ts` und `bots.test.ts`.
- TV-Bühne mit Bombe, Kabeln, Zündern, Funkenlauf und einfacher Explosion. Handy mit Tasten im Hochformat. Musik vorerst Lobby-Track.
- Prüfung: nur `npm run typecheck` (vorher einmal `npm ci`, der Worktree hat noch keine `node_modules`).

**M2 – Runden, Tempo, Ton**
- Rundenfluss, Punkte, Rotation, Zünderzahlen (1.3) und die längeren Pausen am Zyklusende rechnet die Engine schon seit M1. M2 prüft sie im Zusammenspiel und ergänzt am TV die Inszenierung der letzten zwei Zünder (3.2).
- `sound.ts`, Track `blast`, Eintrag in `music.test.ts`.
- Prüfung: nur `npm run typecheck`.

**M3 – Feinschliff**
- Bewegung nach 3.2 vollständig, Rauch, Ruß, Beben, `prefers-reduced-motion`.
- Handy im Querformat, Ansichten für Ausgeschiedene und Zuschauer.
- Prüfung: nur `npm run typecheck`.

**M4 – Ausfälle und Tests**
- Schonfrist, Druck für Getrennte, beide Pausen, Wiederverbinden nach 1.7.
- `tests/blast.test.ts`, README, Absatz in `CLAUDE.md`.
- Prüfung einmalig am Ende:

```powershell
npm run typecheck
npm run build
node --test tests/blast.test.ts tests/leave.test.ts tests/bots.test.ts tests/music.test.ts
```

**`tests/blast.test.ts`** – eine Datei, `node:test`, `t.mock.timers`, fester Zufall:

1. Nur die Person am Zug drückt, nur freie Zünder; falscher `step`, falscher Index und doppelter Druck bleiben ohne Folgen.
2. Der letzte freie Zünder explodiert immer (für jede Zünderzahl mit `arm` auf dem zuletzt gedrückten).
3. Nach der Explosion: alle Zünder frei, Zahl nach `plungersFor`, Ausgeschiedene übersprungen, richtige Startperson.
4. `rounds === 1` geht von `explode` direkt nach `finished`; bei 3 folgt `roundEnd`, Punkte und Startperson stimmen.
5. Zero-Leak: kein `armed` in irgendeiner Ansicht jeder Phase, dazu der Zwillingsvergleich aus 2.4.
6. Zugzeit abgelaufen, Schonfrist, Rückkehr vor Ablauf, TV-Pause hält jede Frist an.

Kein Browser-Skript, keine Simulation, kein Vitest. `tests/remote.test.ts` deckt das neue Spiel über den Katalog automatisch mit ab und läuft erst mit der ganzen Suite vor dem Merge.

## 6. Entschiedene Design-Fragen

Am 25.12.2026 jeweils nach der Empfehlung entschieden.

1. **Zünderzahl:** fair als Vielfaches der Spieler (4/6/4/5/6/7/8) oder wie im Beispiel 5 bei 2–4 Personen? **Empfehlung: fair.** Betrifft nur `plungersFor`.
2. **Wertung bei 3 Runden:** Platzpunkte oder reine Rundensiege? **Empfehlung: Platzpunkte**, weil es sonst zu acht meist unentschieden endet.
3. **Letzter Zünder:** selbst drücken, obwohl er sicher explodiert, oder automatisch zünden? **Empfehlung: selbst drücken**, mit der längsten Spannungspause.
