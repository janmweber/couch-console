# Spec: „Balloon Burst“ – pumpen, bis kurz vor dem Knall

Stand: 25.12.2026 · Status: Design-Fragen entschieden (Kapitel 8), M1 bis M4 umgesetzt; Typprüfung, Build und die Tests aus Kapitel 7 bestanden, eine Partie im Browser durchgespielt; Ton und Spielgefühl noch nicht an echten Geräten geprüft · intern `kind: "balloon"`, Raumfeld `room.balloon`, Wurzelklasse `.balloon`, CSS-Präfix `bl-`

Alle halten gleichzeitig den Pumpen-Knopf am Handy gedrückt. Der Ballon platzt bei einer geheimen Grenze, die für alle dieselbe ist. Wer am knappsten darunter loslässt, gewinnt. Wer platzt, bekommt nichts.
2–8 Personen, reines 2D an TV und Handy.

Technische Vorlage ist Punktlandung (`src/server/pinpoint/pinpoint.ts`): Halten mit `down`/`up`/`cancel`, `#secret`, `push(seat)`, Schonfrist, Neustart nach Ausfall. Eigene Festlegungen sind mit **[Annahme]** markiert, die Entscheidungen aus Kapitel 8 mit **[Entschieden]**.

**Nicht enthalten:** weitere Optionen am TV, Wahl des Ballon-Typs, Zweitversuche, Siegerbonus, Power-ups, 3D.

## 1. Regeln und Ablauf

### 1.1 Setup (TV)

- Einzige Option: **Runden 1 / 3 / 5**, Standard 1. Darunter: „Pumpt so lange ihr euch traut. Wer platzt, geht leer aus.“
- „Los geht’s“ braucht zwei verbundene Mitspieler (Menschen oder Bots) und nimmt alle auf, die dann verbunden sind.
- Ein Raum fasst höchstens acht Mitspieler, also spielen immer alle mit. `useAutoSeats` wird nicht gebraucht. Zuschauer sind nur Personen, die nach „Los geht’s“ beitreten.
- „Revanche“ im Endstand startet mit derselben Rundenzahl sofort die nächste Partie, ohne Setup.

### 1.2 Zustandsautomat

```text
setup ─begin─▶ countdown ─▶ pump ─alle fertig oder Zeit um─▶ reveal ─┬─ letzte Runde ─▶ finished
                 ▲  ▲         │                                      │
                 │  └─────────┘ TV oder alle Handys waren weg        ▼
                 └──────────────────── nächste Runde ──────────── roundEnd
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `setup` | offen | Rundenzahl, Start |
| `countdown` | 4 s | Ballon-Typ mit Hinweis, dann 3 – 2 – 1. Pumpen ist gesperrt |
| `pump` | höchstens `maxMs + 4 s` | Alle pumpen. Endet, sobald alle losgelassen haben |
| `reveal` | 9,2 s | Synchrones Aufblasen (Kapitel 5.2), Punkte bei 7,6 s (`settled`) |
| `roundEnd` | 4 s | Gesamtstand, nur **zwischen** zwei Runden |
| `finished` | offen | Endstand mit „Revanche“ und „Zur Spielauswahl“ |

Nach der letzten Runde folgt auf `reveal` immer direkt `finished`. Damit ist `rounds === 1` kein Sonderfall. **[Annahme]** Eine Runde dauert rund 20 s, drei Runden rund 70 s, fünf rund 2 Minuten.

### 1.3 Ballon-Typen

| Typ | `minMs`–`maxMs` | Hinweis am TV | Aussehen |
|---|---|---|---|
| `classic` Klassik | 4–9 s | „Platzt irgendwann zwischen 4 und 9 Sekunden.“ | runder Ballon |
| `mega` Mega-Kugel (M2) | 6–14 s | „Hält viel aus: 6 bis 14 Sekunden.“ | breiter, dickes Gummi, langsames Wabern |
| `thin` Dünnhaut (M2) | 2–6 s | „Hauchdünn: 2 bis 6 Sekunden!“ | länglich, fast durchsichtig, zittert früh |

- Die Grenze `burstMs` wird je Runde gleichverteilt aus dieser Spanne gezogen: `minMs + rng.int(maxMs - minMs + 1)`. Sie gilt für alle und wird jede Runde neu gezogen.
- **Die Spanne ist öffentlich, die Grenze nicht. [Entschieden]** Ohne Spanne wäre die Standardpartie mit einer Runde reines Raten, weil niemand weiß, ob ein Ballon 2 oder 20 Sekunden hält.
- Folge: 1 Runde ein zufälliger Typ, 3 Runden jeder Typ einmal in zufälliger Reihenfolge, 5 Runden jeder mindestens einmal und nie zweimal hintereinander. In M1 gibt es nur `classic`.

## 2. Wertung

```text
geplatzt  ⇔  holdMs ≥ burstMs
pct       =  floor(1000 · holdMs / burstMs) / 10          eine Nachkommastelle, höchstens 99,9
Punkte    =  round(1000 · (pct / 100)³)                   geplatzt oder kein Versuch: 0
```

| Ergebnis | 50 % | 70 % | 84,2 % | 90 % | 96,8 % | 99,9 % | geplatzt |
|---|---|---|---|---|---|---|---|
| Punkte | 125 | 343 | 597 | 729 | 907 | 997 | 0 |

- **Warum hoch drei? [Entschieden]** Zählte einfach der Prozentwert, wäre es über mehrere Runden am besten, praktisch immer am unteren Ende der Spanne loszulassen, also fast ohne Risiko. Mit der dritten Potenz liegt die beste Haltedauer bei etwa 24 % (Klassik), 26 % (Mega-Kugel) und 37 % (Dünnhaut) der Spanne. Das ist zugleich die Platz-Wahrscheinlichkeit. Gierig sein lohnt sich also, aber nicht grenzenlos.
- Gerechnet wird mit dem **angezeigten** Prozentwert. Gleiche Anzeige heißt gleiche Punkte.
- **Rundensieger** ist, wer die meisten Punkte holt, bei Gleichstand alle.
- **Alle geplatzt [Entschieden]:** 0 Punkte für alle, kein Rundensieger, der TV zeigt „Der Ballon gewinnt!“. Bei `rounds === 1` steht das auch im Endstand, „Revanche“ ist dann die Antwort. Weil alle dieselbe Grenze haben, kommt das nicht selten vor: Bei angenommen 30 % Platzern je Person sind es überschlägig 22 % der Runden zu zweit, 15 % zu viert und 10 % zu acht.
- Wer gar nicht gepumpt hat, liest „Nicht gepumpt“ und bekommt 0 Punkte. Haben alle entweder nicht gepumpt oder sind geplatzt, gewinnt ebenfalls niemand.

## 3. Halten und Zeitmessung

Das Handy misst die Dauer selbst aus `event.timeStamp`, der Server begrenzt sie auf das, was er gesehen hat. Eine gemeinsame Uhr ist nicht nötig, es gibt also kein eigenes Sync-Event.

```text
Spanne  = Eingang(up) − Eingang(down)
holdMs  = clamp(gemeldet, Spanne − 150 ms, Spanne + 150 ms), höchstens maxMs
```

- `down` gilt nur in `pump` und nur mit freiem Versuch. `up` ist endgültig, danach ist der Platz gesperrt.
- Ignoriert werden: `up` ohne `down`, doppeltes `down`, negative oder nicht endliche `holdMs`, falsche ID, falscher `step`, Zuschauer.
- Unter 150 ms gilt als Fehlberührung, der Versuch bleibt frei.
- `cancel` (Browser nimmt den Finger weg, App im Hintergrund) und eine Trennung während des Haltens verwerfen den Versuch. Er darf neu beginnen, solange `pump` läuft. Das verrät nichts und nützt niemandem, weil bis `reveal` keiner erfährt, ob er schon geplatzt wäre.
- Wer `maxMs` erreicht, wird 150 ms später automatisch gesperrt, damit ein rechtzeitiges Loslassen noch ankommt. `maxMs` ist öffentlich und für alle gleich, die Sperre verrät die Grenze also nicht.
- Läuft das Fenster ab, zählt bei Haltenden die Dauer bis zum Fensterende. Ein kurz davor losgelassener Finger hat noch 150 ms, um anzukommen.
- Liegt der Finger schon im Countdown auf dem Knopf, beginnt das Pumpen mit dem Start von `pump` von selbst, gemessen ab diesem Moment am Handy. **[Annahme]** Sonst liefe ein früher Finger ins Leere.

## 4. Server, Protokoll und Bots

### 4.1 Dateien

```text
src/shared/balloon.ts                Typen, Konstanten, Ballon-Typen, judge(), Texte, pctAt()/runAt() der Auflösung
src/server/balloon.ts                Klasse Balloon: 100-ms-Takt, act(), view(seat), carry(), dispose(), planKinds()
src/server/bots/games/balloon.ts     Bot-Adapter
src/client/balloon/BalloonGame.tsx   Weiche TV/Handy
src/client/balloon/Screen.tsx        TV: Setup, Kopfzeile, Endkarte
src/client/balloon/Stage.tsx         Canvas mit Bildschleife, Avatare und Schilder als DOM darüber
src/client/balloon/draw.ts           Zeichner für Kulisse, Pumpe, Schlauch, Ballon, Platzer
src/client/balloon/Pad.tsx           Handy: Knopf, Ergebnis, Zuschauer
src/client/balloon/sound.ts          Klänge, nur TV (M2)
src/client/balloon/balloon.css
tests/balloon.test.ts
```

Wiederverwendet werden `Setup`, `Ranks`, `Encore`, `PadHead`, `Wait`, `Lost` und `hue` aus `src/client/show/parts.tsx` (Platzfarben aus `duel/Booths.tsx`), `Avatar`, `BotTag` sowie die reinen Helfer `tone`, `shade`, `glow`, `shadow`, `ease` aus `pinpoint/stage/craft.ts` und `chaos`, `spray` aus `pinpoint/stage/fx.ts`. An Punktlandung selbst ändert sich nichts.

### 4.2 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.balloon`, `"balloon"` in `start`, `OrderEvent`, Event `balloon(id, step, action)` |
| `src/shared/gameCatalog.ts` | Eintrag nach `pinpoint`: Titel „Balloon Burst“, `show`, 2–8, „1–2 Min.“, Tags `2D`, `Nervenkitzel`, `Ein Finger`; dazu `allGameKinds` |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, eigener Startzweig mit `push` und sofortigem `begin` nach einer Vorpartie, Aufräumen in `lobby`, im allgemeinen Teil und in `leave` |
| `src/server/desk.ts` | Fall `balloon`: Runden, „Los geht’s“, „Revanche“. Ohne ihn könnte ein Handy mit Host-Rechten das Spiel nicht bedienen, und `tests/remote.test.ts` schlüge fehl |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter. **Nicht** in `tvFields` |
| `src/client/main.tsx` | Routing und `gameId`-Kette |
| `src/client/music.ts` | Track `balloon` und Zweig in `resolveMusic` (M2, bis dahin läuft die Lobby-Musik) |
| `tests/leave.test.ts`, `tests/bots.test.ts` | je ein Eintrag. `bots.test.ts` verlangt für jeden Adapter einen Durchlauf |
| `tests/music.test.ts` | Track in der erwarteten Liste (M2) |
| `README.md`, `CLAUDE.md` | Regeln, ausgeführte Prüfungen, Architekturabsatz (M4) |

`tests/catalog.test.ts` und `tests/remote.test.ts` leiten alles aus dem Katalog ab und bleiben unverändert.

### 4.3 Klasse

```ts
new Balloon(roster, notify, online, push, previous?: { rounds: 1 | 3 | 5 }, options?: { rng?: Rng; now?: () => number; timer?: boolean })
```

- `act(seat, step, action)` ist der einzige Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
- `step` steigt mit jeder Phase und weist verspätete Aktionen ab.
- Der Takt prüft nur Fristen. Gewertet wird mit der genauen Eingangszeit.
- `notify()` bei Phasenwechsel, abgeschlossenem Pumpen, Pause und `settled`. Beginn und Abbruch gehen nur per `push(seat)` an das eigene Handy.
- `burstMs`, Haltedauern, Ergebnisse und kommende Typen liegen in `#secret`. Zufall kommt aus `Rng` in `src/server/tavern/rng.ts`.

### 4.4 Aktionen und Ansicht

```ts
export type BalloonKind = "classic" | "mega" | "thin";
export type BalloonRounds = 1 | 3 | 5;

export type BalloonAction =
  | { type: "setup"; rounds: BalloonRounds } | { type: "begin" } // Host
  | { type: "down" } | { type: "up"; holdMs: number } | { type: "cancel" };

export type BalloonResult = {
  seat: number;
  outcome: "safe" | "bust" | "none";
  pct?: number; // nur safe
  overMs?: number; // nur bust: so viel zu lang
  points: number;
  winner: boolean;
};

type Shared = {
  id: string; step: number;
  phase: "setup" | "countdown" | "pump" | "reveal" | "roundEnd" | "finished";
  paused?: "tv" | "players";
  rounds: BalloonRounds; round: number;
  balloon?: BalloonKind; // ab countdown
  seats: { seat: number; name: string; character: number; online: boolean; points: number; done: boolean }[];
  results?: BalloonResult[]; // TV ab reveal, Handy ab settled, dann bis finished
  burstMs?: number; // zusammen mit results: „Grenze: 6,4 s“
};
export type BalloonTvView = Shared & { role: "tv"; clock?: { now: number; phaseAt: number }; settled?: true };
export type BalloonPadView = Shared & {
  role: "pad";
  me?: { state: "ready" | "holding" | "done" }; // fehlt bei Zuschauern
};
export type BalloonView = BalloonTvView | BalloonPadView;
```

`clock` genügt dem TV für Countdown und Auflösung: Beim Eintreffen der Ansicht gilt `Beginn = performance.now() − (now − phaseAt)`.

### 4.5 Zero-Leak

`view(seat)` ist die einzige Stelle für Ansichten und gibt jedes Feld einzeln frei.

| Information | TV | eigenes Handy | fremde Handys, Zuschauer |
|---|---|---|---|
| Ballon-Typ und Spanne | ab `countdown` | ab `countdown` | ab `countdown` |
| Kommende Typen | nie | nie | nie |
| `burstMs` | ab `reveal` | ab `settled` | ab `settled` |
| Jemand hat noch nicht gedrückt oder hält gerade | nie, in beiden Fällen „Pumpt…“ | nur man selbst | nie |
| Losgelassen | sofort „Gestoppt!“ | sofort | sofort |
| Haltedauer, Prozent, Platzer, Punkte | ab `reveal` | ab `settled` | ab `settled` |

- **Nichts geschieht im Moment der Grenze:** keine Ansicht, kein `notify()`, keine Änderung am Handy. Wer drüber ist, pumpt ahnungslos weiter. Jede sichtbare Reaktion wäre für alle anderen am Sofa die Lösung.
- Pulsieren und Vibration hängen allein von der eigenen Haltedauer ab, mit derselben Kurve für jeden Typ (Kapitel 6).
- Fensterende und automatische Sperre hängen nur am öffentlichen `maxMs`.
- „Gestoppt!“ verrät ungefähr, wann jemand losgelassen hat. Das ist gewollt und erzeugt Druck, sagt aber nichts über die Grenze.

### 4.6 Bots

`TurnAdapter<BalloonView, Memory>`, liest ausschließlich `view(seat)`, also Typ, Phase und eigenen Zustand. Die Spanne steht öffentlich in `shared/balloon.ts`.

- Zuerst `down` nach 0,2–0,9 s, dann `up` nach der gewählten Dauer `minMs + q · (maxMs − minMs)`.
- **M1:** `q` = 25 % ± 12 %.
- **M2:** Jeder Bot zieht einmal je Partie ein Temperament: vorsichtig (`q` um 10 %), normal (25 %), gierig (40 %), je Runde mit ± 8 % Streuung. Da die Grenze gleichverteilt ist, entspricht `q` ungefähr seiner Platz-Wahrscheinlichkeit, im Mittel also rund 25 %.
- Das Tempo „Schnell“ verkürzt nur das Warten vor `down`, nie die Haltedauer.

### 4.7 Ausfälle (M4)

| Fall | Verhalten |
|---|---|
| TV offline in `countdown` oder `pump` | `paused: "tv"`. Danach beginnt **dieselbe Runde neu** mit `countdown`, gleichem Typ und neuer Grenze, alle Versuche verfallen |
| TV offline in `reveal` oder `roundEnd` | Uhr steht und läuft danach weiter, Ergebnisse bleiben |
| Alle Mitspieler offline | wie TV offline, `paused: "players"` |
| Einzelnes Handy offline in `pump` | Ein laufender Versuch verfällt. Die Runde wartet höchstens 3 s am Stück auf es, danach zählt „Nicht gepumpt“ |
| Reconnect Handy | aktuelle Ansicht. Wer losgelassen hatte, bleibt gesperrt. Sonst braucht es eine neue Berührung |
| Reconnect TV in `reveal` | springt anhand von `clock` an die richtige Stelle, ohne Klänge nachzuholen |
| `leave`, neue Partie, `finished` | `dispose()` stoppt den einzigen Takt |

`paused` wird jeden Takt aus den Verbindungen abgeleitet. Bots gelten immer als online. M1 enthält bereits Pause, Neustart und `dispose()`, M4 vervollständigt Schonfrist und Reconnect-Fälle.

## 5. Fernseher

### 5.1 Aufbau (1280 × 720)

```text
┌──────────────────────────────────────────────────────────────┐
│ 2/3  MEGA-KUGEL      Hält viel aus: 6 bis 14 Sekunden        │
├──────────────────────────────────────────────────────────────┤
│       ◯                 ◯                 ◯                  │
│                ◯                 ◯                 ◯         │
│      ┆         ┆        ┆        ┆        ┆        ┆         │
│     (Ada)    (Ben)    (Cem)   (Dana)   (Eli)    (Finn)       │
│    Pumpt…  Gestoppt!  Pumpt…   Pumpt… Gestoppt!  Pumpt…      │
│ ⚙                                                            │
└──────────────────────────────────────────────────────────────┘
```

- Ein Canvas in Geräteauflösung (höchstens Faktor 2), `requestAnimationFrame`, Ziel 60 Bilder je Sekunde. `Avatar`, Name, `<BotTag seat={…} />` und Punkte liegen als DOM darüber (Muster `pinpoint/Stage.tsx`).
- 2–8 Stationen gleichmäßig nebeneinander. Ab fünf stehen die Ballons abwechselnd hoch und tief, damit sie sich auch bei vollem Druck nicht überdecken. Größter Radius bei acht Personen rund 95 px.
- Unterhalb von `y = 645` steht nichts Wichtiges. Damit bleibt der Platz für das Zahnrad (`GameMenu`, unten links) frei. Schrift mindestens 24 px, Prozentwerte mindestens 40 px.
- Kulisse: Jahrmarktbude am Abend mit Lichterketten und gestreifter Markise. Sie wird einmal in ein eigenes Canvas gemalt und danach nur kopiert.
- **Während `pump`** sehen alle Ballons gleich aus: klein, schlaff, mit derselben Bewegung für alle. Dazu nur „Pumpt…“ oder „Gestoppt!“.

### 5.2 Synchron-Auflösung (`reveal`)

| Zeit | Inhalt |
|---|---|
| 0–0,8 s | „Jetzt wird aufgeblasen!“ |
| 0,8–6,4 s | **Lauf:** Alle Ballons wachsen gemeinsam von 0 auf 100 %. Wer losgelassen hat, bleibt bei seinem Wert stehen (`84,2 %`). |
| ab 6,4 s | **Knall:** Alle übrigen haben 100 % erreicht und platzen nacheinander im Abstand von 110 ms, die gierigste Person zuletzt. Text: „Geplatzt! 1,3 s zu lang“ |
| 7,6 s | `settled`: Punkte, Hervorhebung des Rundensiegers, „Grenze: 6,4 s“ |
| 9,2 s | Ende |

- Der Lauf wird zum Schluss langsamer, die Spannung liegt so auf den letzten Prozenten. Mit `k` = Anteil der Laufzeit gilt `p = 1,5·k − 0,5·k²` und umgekehrt `k = 1,5 − √(2,25 − 2·p)`. Beide Funktionen (`pctAt`, `runAt`) stehen in `shared/balloon.ts`, Bild und Ton lesen daraus.
- Der Lauf dauert immer gleich lang, auch wenn alle früh gestoppt haben. Nach dem letzten Stopp wächst dann nur noch ein gestrichelter Ring um die Ballons weiter: So prall wäre es gegangen.
- Rötung und Zittern beginnen bei 80 % und hängen nur am aktuellen Druck. Bis zum Knall lässt sich nicht erkennen, wer noch rechtzeitig stoppt.
- Ab `reveal` kennt der Browser am TV alle Ergebnisse. Das ist unkritisch, niemand kann mehr etwas ändern.

### 5.3 Endstand

Endkarte über der Bühne mit Rangliste, bei einer Runde samt Prozentwert je Person. Überschrift: `verdict()` aus `show/parts.tsx`, ohne einen einzigen Punkt „Der Ballon gewinnt!“. Darunter „Revanche“ und „Zur Spielauswahl“.

### 5.4 Feinschliff (M3)

- **Ballon:** Verlauf in Platzfarbe, Glanzlicht, Knoten, Schatten. Mit dem Druck kommen Dehnungsstreifen, Wackeln und rote Hitze-Tönung.
- **Platzer:** Blitz, Gummifetzen in Platzfarbe, kurzer Bildstoß. **Sieger:** Konfetti. Teilchen folgen nur aus ihrem Alter und stehen deshalb in der Pause still.
- **Foto-Finish:** Maßstab hinter den Ballons, Strich und Prozentwert an der Stelle des Stopps, Hervorhebung der knappsten Leistung.
- **`prefers-reduced-motion`:** kein Zittern, kein Bildstoß, keine Teilchen. Das Wachsen bleibt, es ist der Inhalt. Ein geplatzter Ballon wechselt zu einem ruhigen „Geplatzt!“-Schild.

### 5.5 Ton (nur TV, ab M2)

`sound.ts` spielt prozedural über `output(ctx)` aus `settings.ts`, abgeleitet aus Übergängen der Host-Ansicht. Beim ersten Stand und 1 s nach dem Wiederverbinden bleibt es still, `dispose()` schließt den Audio-Context. Startet ein Handy mit Host-Rechten das Spiel, wird der Ton über `gestured()` freigeschaltet.

| Anlass | Klang |
|---|---|
| Countdown, Start | drei Töne, dann ein hoher |
| `pump` | gleichmäßiges Luft-Zischen für alle zusammen, je „Gestoppt!“ ein Klick |
| `reveal`, Lauf | Gummi-Knarzen, Tonhöhe steigt mit `pctAt` |
| Stopp / Platzer | Plopp / satter Knall |
| `settled` | Fanfare, bei „Der Ballon gewinnt!“ ein entweichender Ballon |

**Musik:** eigener Track `balloon`, fröhlicher Jahrmarkt-Loop (`bpm` 124, `calmBpm` 106, `rushBpm` 144). `setup`, `roundEnd` und `finished` laufen `calm`, `countdown` `normal`, `pump` `rush`. In `reveal` und in der Pause schweigt sie, damit Knarzen und Knall wirken.
Anders als bei Punktlandung darf die Musik beim Halten laufen: Wer Takte mitzählt, trifft seine gewünschte Dauer genauer, die Grenze kennt er trotzdem nicht. **[Annahme]**

## 6. Handy

```text
Hochformat 390 × 844             Querformat 844 × 390
┌──────────────────┐             ┌───────────────────────────────┐
│ (Ada)            │             │ (Ada)      1/1 · Klassik      │
│ 1/1 · Klassik    │             │ ┌───────────────────────────┐ │
│ ┌──────────────┐ │             │ │     GEDRÜCKT HALTEN       │ │
│ │   GEDRÜCKT   │ │             │ │       ZUM PUMPEN!         │ │
│ │ HALTEN ZUM   │ │             │ └───────────────────────────┘ │
│ │   PUMPEN!    │ │             └───────────────────────────────┘
│ └──────────────┘ │
└──────────────────┘
```

| Lage | Knopf |
|---|---|
| `countdown` | „GLEICH GEHT’S LOS“, gesperrt, Hinweis zum Ballon-Typ darunter |
| `pump`, bereit | „GEDRÜCKT HALTEN ZUM PUMPEN!“ |
| `pump`, hält | „PUMPT… LOSLASSEN ZUM STOPPEN“, Pulsieren wird schneller und kräftiger |
| losgelassen | sofort gesperrt: „GESTOPPT! Schau auf den Fernseher“ |
| ab `settled` | „96,8 % · +907“ oder „GEPLATZT! 1,3 s zu lang“, dazu der Platz |
| Pause, offline | gesperrt mit Grund |

- Ein Knopf füllt alles unter der Kopfzeile. `onPointerDown` mit `setPointerCapture`, Ende über `pointerup`, nur der erste Finger zählt. `pointercancel`, `blur` und `visibilitychange` senden `cancel`. Tastatur: Leertaste oder Eingabe, `event.repeat` wird ignoriert.
- „Gedrückt“ und „losgelassen“ zeigt das Handy sofort aus dem eigenen Finger, den bestätigten Stand und alle Ergebnisse nur vom Server.
- **Druckgefühl:** `1 − e^(−t / 3500 ms)` steuert Pulstempo (900 auf 250 ms) und Ausschlag, dazu je Puls `navigator.vibrate` mit 10–25 ms. Keine Zahl, kein Balken, keine Marke für `maxMs`. Safari auf dem iPhone vibriert nicht, dort trägt das Bild allein.
- Bei `prefers-reduced-motion` wird die Fläche nur stetig dunkler, ohne Puls.
- `touch-action: none`, `user-select: none`, `-webkit-touch-callout: none`, kein Kontextmenü, `svh`/`dvh`, `env(safe-area-inset-*)`, Höhe abzüglich `var(--remote, 0px)` für die Leiste der Host-Rechte.
- **Zuschauer** sehen „3 von 5 haben gestoppt“, ab `settled` alle Ergebnisse und immer „Du bist bei der nächsten Partie dabei.“

## 7. Meilensteine und Prüfung

**M1 – spielbarer Durchstich**
- `shared/balloon.ts` und Engine mit allen Phasen, Typ `classic`, Wertung, Haltedauer-Prüfung, Zero-Leak-Ansichten, Pause mit Neustart, `dispose()`.
- Basis-Bot, vollständige Registrierung (4.2) samt `desk.ts`, Einträge in `leave.test.ts` und `bots.test.ts`.
- TV-Basisbühne mit Setup, Synchron-Auflösung und Endkarte, Handy-Knopf. Runden 1 / 3 / 5 funktionieren bereits.
- Prüfung: nur `npm run typecheck`, vorher einmal `npm ci` im neuen Worktree.

**M2 – Vielfalt und Ton**
- `mega` und `thin` mit Folge und Aussehen, Bot-Temperamente, `sound.ts`, Musik-Track, Eintrag in `music.test.ts`.
- Stand 25.12.2026: umgesetzt. Bei fünf Runden bringen die ersten drei jeden Typ einmal, danach folgt nie derselbe zweimal hintereinander. Die Einträge in `music.test.ts` bestehen seit M4.
- Prüfung: nur `npm run typecheck`.

**M3 – Feinschliff**
- Kapitel 5.4, Layout mit acht Personen, Hoch- und Querformat, Zuschauer-Ansicht.
- Stand 25.12.2026: umgesetzt, aber noch auf keinem Bildschirm angesehen. Abgelesen wird an der Oberkante des Ballons, die rote Linie am Maßstab ist die Grenze. Ab fünf Personen stehen Zwischenstand und Endstand am TV in zwei Spalten.
- Prüfung: nur `npm run typecheck`.

**M4 – Ausfälle und Tests**
- Kapitel 4.7 vollständig, `tests/balloon.test.ts`, README und `CLAUDE.md`.
- Stand 25.12.2026: umgesetzt, die Prüfungen unten sind bestanden. Bleibt ein Finger über eine Trennung hinweg auf dem Knopf, zählt er danach nicht mehr. Die falsche Partie-ID prüft der Raum, dafür enthält die Testdatei einen kurzen Ablauf mit echten Verbindungen.
- Prüfung einmalig am Ende:

```powershell
npm run typecheck
npm run build
node --test tests/balloon.test.ts tests/leave.test.ts tests/bots.test.ts tests/music.test.ts
```

### 7.1 Verbindliche Testregeln

- **Kein** Headless-Browser-Skript, **keine** Simulationen oder Fuzz-Tests, **kein** Vitest.
- **Genau eine** neue Testdatei mit `node:test`, eigener Uhr über `now` und `timer: false`. Zentrale Tests nur anfassen, soweit die Registrierung es verlangt.
- Die volle Suite gehört laut `AGENTS.md` einmal vor den Merge, nicht zu M4. Erst dort laufen auch `catalog.test.ts` und `remote.test.ts` mit.
- Aussehen, Ton, Vibration und Spielgefühl belegt kein Test. Das zeigt erst eine Partie an TV und Handy.

### 7.2 Inhalt von `tests/balloon.test.ts`

1. **Wertung:** 1 ms unter der Grenze, genau auf der Grenze (geplatzt), Rundung, gleiche Anzeige gibt gleiche Punkte, geteilter Sieg, „alle geplatzt“ ohne Sieger, „Nicht gepumpt“.
2. **Haltedauer:** Begrenzung auf ± 150 ms, `up` ohne `down`, doppeltes `down`, ungültige Werte, Fehlberührung, `cancel`, automatische Sperre bei `maxMs`, Loslassen am Fensterende, falsche ID, falscher `step`, Zuschauer.
3. **Ballon-Typen:** Grenze liegt je Typ in der Spanne, Folge bei 1, 3 und 5 Runden.
4. **Ablauf:** `rounds === 1` geht von `reveal` direkt nach `finished`, bei drei Runden liegt `roundEnd` nur dazwischen, Punkte werden genau einmal gebucht. `runAt` ist die Umkehrung von `pctAt`.
5. **Zero-Leak:** Zwei Partien mit gleichen Eingaben und verschiedener Grenze liefern bis zum Ende von `pump` bis auf die ID gleiche Ansichten und gleich viele `notify()`. Während `pump` fehlen `burstMs` und `results` überall, fremde Ansichten ändern sich durch `down` nicht.
6. **Ausfälle:** Schonfrist, Zeitablauf, Neustart der Runde mit neuer Grenze nach TV-Ausfall, stehende Uhr in `reveal`, Reconnect gesperrt und frei, kein Takt nach `dispose()` und `finished`.

## 8. Entschiedene Design-Fragen (25.12.2026)

1. **Spanne anzeigen:** ja. Der TV nennt vor jeder Runde, zwischen wie vielen Sekunden der Ballon platzt (1.3).
2. **Punktekurve:** Prozentwert hoch drei, damit sich Risiko auch über mehrere Runden lohnt (Kapitel 2).
3. **Alle geplatzt:** „Der Ballon gewinnt!“, niemand siegt, es gibt keine automatische Wiederholung (Kapitel 2).
