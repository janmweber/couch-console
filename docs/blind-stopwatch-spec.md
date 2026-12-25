# Spec: „Blinde Stoppuhr“ – im Kopf weiterzählen, wenn die Uhr verschwindet

Stand: 25.12.2026 · Status: M1 bis M4 umgesetzt und im Browser angesehen, Probespiel auf echten Geräten offen · Titel „Blinde Stoppuhr“ (nur in `src/shared/gameCatalog.ts`) · intern `kind: "stopwatch"`, Raumfeld `room.stopwatch`, Wurzelklasse `.stopwatch`, CSS-Präfix `sw-`

Der Fernseher nennt eine Zielzeit und startet eine Stoppuhr. Nach 2,00 s klappt eine Blende darüber, ab dann zählen alle im Kopf, während der TV stört. Ein Tipp auf „STOPP!“, wer am nächsten liegt, gewinnt. 2–8 Personen, reines 2D.
Technische Vorlage ist Punktlandung (`src/server/pinpoint/pinpoint.ts`: Takt, `#secret`, Uhrenabgleich, Neustart nach Ausfall). Eigene Festlegungen sind mit **[Annahme]** markiert.

**Nicht enthalten:** weitere Optionen am TV, Schwierigkeitsstufen, Teams, Zweitversuche, Reaktionen, 3D.

## 1. Regeln und Ablauf

### 1.1 Setup (TV)

- Einzige Option: **Runden 1 / 3 / 5**, Standard 1. Darunter ein Satz: „Zähl im Kopf weiter und stopp genau auf der Zielzeit!“
- „Los geht’s“ braucht zwei Verbundene (Menschen oder Bots) und legt die Teilnehmer fest. Wer später kommt, schaut zu.
- „Revanche“ im Endstand übernimmt die Rundenzahl und startet sofort mit neuer ID und null Punkten.
- Acht Plätze decken den ganzen Raum ab, eine Besetzungswahl (`useAutoSeats.ts`) braucht es nicht.

### 1.2 Zustandsautomat

```text
setup ─begin─▶ countdown ─▶ run ─alle gestoppt oder Zeit um─▶ reveal ─┬─ letzte Runde ─▶ finished
                 ▲  ▲        │                                        │
                 │  └────────┘ TV oder alle Handys waren weg          ▼
                 └──────────────────── nächste Runde ───────────── roundEnd
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `countdown` | 4,5 s | 1,5 s Zielzeit groß, danach 3 – 2 – 1 im exakten Sekundentakt. `startAt = phaseAt + 4500` steht von Anfang an fest. |
| `run` | höchstens Zielzeit + 4,5 s | Uhr sichtbar bis 2,00 s, danach blind. Endet 0,7 s nach dem letzten Stopp oder mit dem Timeout. |
| `reveal` | 7,5 s | Gestaffelte Enthüllung (4.3), Punkte werden bei `settled` nach 4,8 s gebucht. |
| `roundEnd` | 3,5 s | Zwischenstand. Entfällt nach der letzten Runde, bei `rounds === 1` also ganz. |
| `finished` | – | Endstand mit Zeiten der letzten Runde. Gleichstand an der Spitze ist ein geteilter Sieg. |

- `step` steigt bei jedem Phasenwechsel, jede Aktion nennt den erwarteten `step`. Verspätetes läuft ins Leere.
- Eine Einzelrunde dauert rund 18–28 s, fünf Runden etwa 2 Minuten.

### 1.3 Zielzeiten

`planRound(rng, used)` zieht aus den zwölf Werten 5,50 s bis 11,00 s in 0,50-s-Schritten, ohne Wiederholung innerhalb einer Partie. `Rng` kommt aus `src/server/tavern/rng.ts`, Tests geben einen Seed vor. Kommende Zielzeiten stehen in keiner Ansicht.

### 1.4 Wertung

```text
gestoppt = auf 10 ms gerundet      d = |gestoppt − Ziel|
Punkte   = pointsFor(d, 500) = round(1000 × 2^−(d/500)^1,5)      d ≥ 2 s oder kein Stopp → 0      d < 100 ms → „Punktlandung!“
```

| d | 0 | 0,01 s | 0,04 s | 0,10 s | 0,20 s | 0,30 s | 0,50 s | 0,75 s | 1,00 s | 1,50 s | ≥ 2 s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Punkte | 1000 | 998 | 984 | 940 | 839 | 725 | 500 | 280 | 141 | 27 | 0 |

- Zu früh und zu spät zählen gleich. `pointsFor` ist die vorhandene Kurve aus `src/shared/pinpoint.ts`.
- Gerundet wird **vor** der Wertung: Gleiche Anzeige heißt gleiche Punkte, und das Abzeichen passt immer zur gezeigten Abweichung (bis ±0,09 s). **[Annahme]**
- Rundensieger ist, wer die meisten Punkte holt, bei Gleichstand alle. Ohne einen einzigen Punkt gewinnt niemand.
- „Punktlandung!“ ist nur ein Abzeichen, keine Zusatzpunkte.

## 2. Zeitmessung

- Zeitbasis ist die monotone Serveruhr. Das neue Event `stopwatchSync(id, reply)` antwortet nur mit der Serverzeit; `useClock` aus `src/client/pinpoint/clock.ts` bekommt dafür den Event-Namen als optionalen Parameter (Standard bleibt `pinpointSync`). Abgeglichen wird in `countdown` und `run`.
- Der TV zeichnet die Uhr aus `Serverzeit − startAt`, unabhängig von Bildrate und Eintreffen der Ansicht.
- Das Handy sendet `{ type: "stop", at }`, `at` ist der Zeitpunkt der Berührung in Serverzeit:

```text
wirksam = clamp(at, Eingang − 150 ms, Eingang) − startAt
```

- Langsames WLAN bis 150 ms kostet also nichts, eine erfundene Zeit bringt höchstens 150 ms. Fehlt `at`, zählt der Eingang; ist es keine endliche Zahl, wird die Aktion ignoriert.
- **Gültig ist ein Stopp von 2,00 s bis Zielzeit + 4,5 s.** Davor ist der Buzzer gesperrt: Eine Fehlberührung würde sonst die einzige Runde ruinieren, und so früh gäbe es ohnehin 0 Punkte. **[Entschieden 25.12.2026]**
- Der erste gültige Stopp ist endgültig. Der Timeout greift 150 ms nach der Grenze, damit ein rechtzeitiger, langsamer Tipp noch ankommt. Danach gilt „Nicht gestoppt“.
- Die Bildverzögerung des Fernsehers bleibt. Sie trifft alle gleich, verschiebt aber bei trägen Geräten alle Zeiten leicht nach hinten.

## 3. Server, Protokoll und Bots

### 3.1 Dateien

```text
src/shared/stopwatch.ts               Typen, alle Spielwerte, judge(), offText()
src/server/stopwatch/stopwatch.ts     Klasse Stopwatch: 50-ms-Takt, act(), view(seat), carry(), dispose()
src/server/stopwatch/plan.ts          Zielzeit und Störplan, rein aus Rng
src/server/bots/games/stopwatch.ts    Bot-Adapter
src/client/stopwatch/StopwatchGame.tsx  Weiche TV/Handy
src/client/stopwatch/Screen.tsx       TV: Setup, Kopfzeile, Karten, Zwischen- und Endstand
src/client/stopwatch/Stage.tsx        Canvas, Bildschleife und Marker der Auflösung
src/client/stopwatch/paint.ts         Showbühne, Chronometer, Blende, Störfeuer
src/client/stopwatch/beam.ts          Zeitstrahl: Skala und Plätze der Marker (rein), Zeichnung
src/client/stopwatch/Cards.tsx        TV: Spielerkarten und Punkteflug
src/client/stopwatch/Pad.tsx          Handy: Buzzer, Ergebnis, Zuschauer
src/client/stopwatch/{cues,sound}.ts  Klänge (M2)
src/client/stopwatch/stopwatch.css
tests/stopwatch.test.ts
```

Aus `src/client/show/parts.tsx` kommen `Setup`, `Ranks`, `Encore`, `PadHead`, `Wait`, `Lost` und `hue`, die Platzfarben also aus `duel/Booths.tsx`.

### 3.2 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.stopwatch`, `"stopwatch"` in `start` und `OrderEvent`, Events `stopwatch(id, step, action)` und `stopwatchSync(id, reply)` |
| `src/shared/gameCatalog.ts` | Eintrag nach `pinpoint` (`show`, 2–8, „1–2 Min.“, Tags `2D`, `Timing`, `Kopfzählen`) und `allGameKinds` |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, Startzweig mit sofortigem `begin` nach einer Vorpartie, Aufräumen an den drei Stellen (`lobby`, Start, `leave`), Handler `stopwatchSync` |
| `src/server/desk.ts` | Runden 1 / 3 / 5, „Los geht’s“ und „Revanche“ für das Handy mit Host-Rechten |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter. **Nicht** in `tvFields` |
| `src/client/main.tsx` | Routing und `gameId`-Kette |
| `src/client/music.ts` | Track `stopwatch` und Zweig in `resolveMusic` (M2) |
| `tests/leave.test.ts`, `music.test.ts`, `bots.test.ts` | je ein Eintrag (M4). `catalog.test.ts` leitet alles aus dem Katalog ab |
| `README.md`, `CLAUDE.md` | Regeln, ausgeführte Prüfungen, Architekturabsatz (M4) |

`feat/balloon-burst`, `feat/shy-guy-says` und `feat/look-away` starten vom selben Stand und fassen voraussichtlich dieselben Listen an. Eigene Einträge stehen deshalb je in einer eigenen Zeile, Konflikte beim Zusammenführen sind trotzdem zu erwarten.

### 3.3 Klasse

```ts
new Stopwatch(roster, notify, online, previous?: { rounds: 1 | 3 | 5 }, options?: { rng?: Rng; now?: () => number; timer?: boolean })
```

- `act(seat, step, action)` ist der einzige Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
- Der Takt prüft nur Fristen, gewertet wird immer die genaue Zeit. Er läuft ab `begin` mit `.unref()` und endet mit `finished` oder `dispose()`.
- `notify()` bei Phasenwechsel, Beginn der Blindphase, Stopp, `settled` und Pause.
- Stoppzeiten und Ergebnisse liegen in `#secret`.

### 3.4 Aktionen und Ansicht

```ts
export type SwAction =
  | { type: "setup"; rounds: 1 | 3 | 5 } | { type: "begin" } // Host
  | { type: "stop"; at?: number };

export type SwResult = {
  seat: number; stoppedMs?: number; offMs?: number; // mit Vorzeichen, fehlen ohne Stopp
  points: number; exact: boolean; winner: boolean;
};

type Shared = {
  id: string; step: number;
  phase: "setup" | "countdown" | "run" | "reveal" | "roundEnd" | "finished";
  paused?: "tv" | "players";
  rounds: number; round: number;
  targetMs?: number; // ab countdown
  blind?: true;      // run ab 2,00 s: Buzzer offen
  settled?: true;
  seats: { seat: number; name: string; character: number; online: boolean; points: number; stopped: boolean }[];
  results?: SwResult[]; // TV ab reveal, Handys ab settled; bleiben bis zum Endstand
};
export type SwTvView = Shared & {
  role: "tv";
  clock?: { now?: number; phaseAt: number; startAt: number }; // Serverzeit in ms, `now` fehlt in run
  noise?: SwNoise[]; // Störplan, nur countdown und run; schon ab countdown, damit der Ton vorausplanen kann
};
export type SwPadView = Shared & { role: "pad"; playing: boolean }; // false: Zuschauer
export type SwView = SwTvView | SwPadView;
```

### 3.5 Zero-Leak

`view(seat)` ist die einzige Stelle für Ansichten und baut jedes Feld einzeln auf.

| Information | TV | Handys und Zuschauer |
|---|---|---|
| Zielzeit der Runde | ab `countdown` | ab `countdown` |
| Kommende Zielzeiten | nie | nie |
| Startzeitpunkt, Störplan | ab `countdown` | nie |
| Wer gestoppt hat | live, nur `stopped` | live, nur `stopped` |
| Eigene und fremde Zeiten, Abweichungen, Punkte | ab `reveal` | ab `settled` |

- In `run` trägt auch die TV-Ansicht keine aktuelle Zeit (`clock.now` fehlt), sonst stünde beim Stopp der Zeitpunkt im Paket. Eine Ansicht nach einem Stopp bei 5,10 s ist damit Feld für Feld gleich wie nach einem bei 7,40 s.
- **Bewusst öffentlich** ist der Moment des Stopps: Der Stempel erscheint sofort. Wer wartet, bis andere stoppen, folgt nur deren Schätzung und liegt eine Reaktionszeit dahinter.

### 3.6 Bots

`TurnAdapter<SwView, { tempo: number }>`, sieht nur `view(seat)`.

- `tempo` ist der persönliche Zählfehler für die ganze Partie, Streuung 4 %. Er wird in `cue` beim ersten Mal gezogen.
- `cue` ab `blind`: Wartezeit `(targetMs − 2000) × (1 + tempo + 4 % Streuung) + 50 ms Streuung`. `act` sendet `stop` ohne `at`.
- Die Streuung ist annähernd normalverteilt (Muster `wobble` in `bots/games/pinpoint.ts`). Überschlagen ergibt das im Mittel 0,29 s Abweichung, rund 740 Punkte und in gut jeder fünften Runde eine Punktlandung.
- „Schnell“ ändert nichts, die Wartezeit ist das Spiel.

### 3.7 Ausfälle

`paused` wird aus den Verbindungen abgeleitet. Bots gelten immer als online.

| Fall | Verhalten |
|---|---|
| TV offline in `countdown` oder `run` | `paused: "tv"`. Nach der Rückkehr beginnt **dieselbe Runde neu** mit neuer Zielzeit und neuem Störplan, alle Stopps verfallen. So auch bei Punktlandung |
| TV offline in `reveal` oder `roundEnd` | Uhr steht und läuft danach an derselben Stelle weiter |
| Alle Teilnehmer offline | wie TV offline, `paused: "players"` |
| Einzelner Spieler offline in `run` | `run` wartet nicht auf ihn. Kommt er vor dem Ende zurück, darf er noch stoppen, sonst „Nicht gestoppt“ |
| Reconnect Handy | aktuelle Ansicht; ein gewerteter Stopp bleibt gesperrt |
| Reconnect TV in `reveal` | springt anhand von `phaseAt` an die richtige Stelle, ohne Klänge nachzuholen |
| Host beendet (`leave`) | `dispose()` stoppt den einzigen Takt |

## 4. Fernseher

### 4.1 Aufbau (1280 × 720)

```text
┌──────────────────────────────────────────────────────────────┐
│ Runde 2/3                                    ZIEL  7,50 s    │
├──────────────────────────────────────────────────────────────┤
│                      ╭───────────────╮                       │
│        6,31          │ ▒▒▒▒▒▒▒▒▒▒▒▒▒ │         „Schon        │
│                      │ ▒▒  ??,??  ▒▒ │          vorbei?“     │
│      ╲ Metronom      │ ▒▒▒▒▒▒▒▒▒▒▒▒▒ │                       │
│                      ╰───────────────╯                       │
│ ⚙    [Ada GESTOPPT!] [Ben …] [Cem …] [Dana GESTOPPT!]        │
└──────────────────────────────────────────────────────────────┘
```

- Ein Canvas in Geräteauflösung (höchstens Faktor 2) per `requestAnimationFrame` zeichnet Uhr, Blende, Störfeuer und Zeitstrahl. Kopfzeile und Spielerkarten liegen als DOM darüber.
- Karten: `Avatar`, Name, `<BotTag seat />`, Platzfarbe. Bei acht Spielern 138 px breit mit 8 px Abstand, beginnend bei x = 88. Unten links bleiben 72 × 72 px für das Zahnrad frei.
- Der Stempel „GESTOPPT!“ sieht für alle gleich aus, ohne Zeit und ohne Reihenfolge.
- Stil: Messing-Chronometer auf dunkler Showbühne mit Scheinwerfern. Ziffern in Tabellenbreite, damit nichts zappelt. Zielzeit und Uhr sind vom Sofa aus lesbar, kleinste Schrift 24 px.

### 4.2 Blende und Störfeuer

- Bis 2,00 s laufen die Ziffern mit Hundertsteln. Exakt bei 2,00 s verschwinden sie, die Blende klappt in 0,25 s zu. Danach zeigt die Uhr nichts, was von der echten Zeit abhängt.
- **Der Server zieht den Störplan** mit demselben `Rng` und gibt ihn dem TV als Liste. Bild und Ton lesen beide daraus. Im Client ist `rng.ts` nicht nutzbar, es importiert `node:crypto`.

```ts
export type SwNoise = // at und ms ab startAt
  | { kind: "digits"; at: number; ms: number; from: number; rate: number; lane: number } // falsche Uhr huscht vorbei
  | { kind: "tempo"; at: number; ms: number; bpm: number }                               // Metronom, Takt der Stör-Ticks
  | { kind: "flash"; at: number; ms: number; text: number };                             // falsches Signal
```

| Störer | Häufigkeit | Regel |
|---|---|---|
| Fake-Ziffern | alle 1,2–2,2 s, je 0,7–1,1 s | Gang 0,7–1,4-fach, durchgehend mindestens 0,6 s neben der echten Zeit |
| Metronom | lückenlos, Wechsel alle 2–3,5 s | 44–54 oder 66–86 Schläge/min, nie nahe am Sekundentakt |
| Blink-Signale | alle 1,6–2,6 s, je 0,8 s | „JETZT!“, „Schon vorbei?“, „Noch lange nicht!“, „Worauf wartest du?“ |

- Der Plan reicht immer bis Zielzeit + 4,5 s und ist um die Zielzeit nicht dichter als sonst. „JETZT!“ erscheint nie im Bereich ± 0,6 s um das Ziel. **Störfeuer darf nie zufällig die Wahrheit sagen.**
- Fake-Ziffern meiden zusätzlich den echten Gang (0,88–1,12-fach), sonst ließen sich an ihnen Sekunden abzählen. Rund ums Ziel steht statt „JETZT!“ ein anderer Text, es entsteht also auch keine auffällige Lücke.
- Kein Vollbild-Blitzen, höchstens zwei Helligkeitswechsel pro Sekunde.

### 4.3 Enthüllung auf dem Zeitstrahl (`reveal`)

1. **0–0,8 s:** Blende auf, die Uhr macht dem Zeitstrahl Platz. Mitte ist die Zielzeit, Skala ± 1 bis ± 2,5 s je nach größter Abweichung. Wer weiter weg liegt, steht am Rand mit Pfeil.
2. **0,8–3,4 s:** Marker mit Avatar, Zeit und Abweichung fallen vom schlechtesten zum zweitbesten herein. „Nicht gestoppt“ kommt zuerst, neben dem Strahl.
3. **4,2 s:** Nach dem Trommelwirbel der Rundensieger, bei Gleichstand alle zugleich.
4. **4,8 s (`settled`):** Punkte fliegen auf die Karten, „Punktlandung!“ erscheint als Stempel am Marker, die Handys zeigen ihr Ergebnis.

- Texte: `offText()` liefert `−0,04 s` (zu früh), `+0,31 s` (zu spät), `±0,00 s` und `Nicht gestoppt`, gleich auf TV und Handy.
- Dicht beieinander liegende Marker weichen auf bis zu vier Ebenen über und vier unter dem Strahl aus, ein Strich zeigt auf die genaue Stelle.
- Der Endstand zeigt bei einer Einzelrunde zusätzlich Zeit und Abweichung.

### 4.4 Weniger Bewegung

Bei `prefers-reduced-motion` gilt derselbe Störplan, aber ruhig gezeichnet: Fake-Ziffern blenden an festen Plätzen ein und aus, Signale stehen ohne Blinken, das Metronom zeigt statt des Pendels zwei Punkte im Wechsel. Blende und Marker blenden über, Punkteflug und Scheinwerferfahrt entfallen.

## 5. Handy

```text
Hochformat 390 × 844                 Querformat 844 × 390
┌──────────────────┐                 ┌───────────────────────────────┐
│ (Ada)    940 P.  │                 │ (Ada) 940 P.  │               │
│ ZIEL             │                 │ ZIEL          │               │
│ 7,50 s           │                 │ 7,50 s        │    STOPP!     │
│ ┌──────────────┐ │                 │               │               │
│ │    STOPP!    │ │                 │ Nur ein Tipp  │               │
│ └──────────────┘ │                 └───────────────────────────────┘
└──────────────────┘
```

| Zustand | Buzzer | Hinweis |
|---|---|---|
| `countdown` | gesperrt, „GLEICH …“ | „Merk dir die Zielzeit und schau auf den Fernseher!“ |
| `run` bis 2,00 s | gesperrt, „MITZÄHLEN …“ | „Noch läuft die Uhr am Fernseher.“ |
| `run`, blind | „STOPP!“ | „Ein Tipp, kein Zurück.“ |
| gestoppt | gesperrt, „GESTOPPT!“ | „Deine Zeit siehst du gleich am Fernseher.“ |
| nicht gestoppt | gesperrt, „ZEIT UM!“ | – |
| ab `settled` | Ergebnis: Zeit, Abweichung, Punkte, Platz | – |

- Das Handy zeigt nie eine laufende Uhr und bewegt oder vibriert nichts im Takt. Die eigene Zeit steht vor `settled` in keiner Ansicht.
- Auslösung über `onPointerDown`, Tastatur über Leertaste oder Eingabe ohne Wiederholungen. Die Fläche sperrt sofort lokal. „GESTOPPT!“ erscheint erst nach Bestätigung des Servers; bleibt sie 1 s aus oder reißt die Verbindung ab, wird die Fläche wieder frei.
- `touch-action: none`, `user-select: none`, kein Kontextmenü, `svh`/`dvh`, `env(safe-area-inset-*)`, kein Scrollen. Die Höhe rechnet mit `calc(100dvh - var(--remote, 0px))`.
- Offline oder in der Pause ist der Buzzer gesperrt und nennt den Grund.
- **Zuschauer** sehen Zielzeit, „3 von 5 haben gestoppt“, Punktestand und ab `settled` alle Ergebnisse, dazu „Du bist bei der nächsten Partie dabei.“

## 6. Ton (nur TV, ab M2)

`cues.ts` leitet alle Klänge rein aus zwei aufeinanderfolgenden Host-Ansichten ab, `sound.ts` spielt sie über `output(ctx)` (Muster `pinpoint/sound.ts`). `show/sound.ts` reicht nicht, es kann weder vorausplanen noch Geplantes abbrechen.

| Anlass | Klang |
|---|---|
| 3 – 2 – 1 | drei Schläge im Sekundentakt |
| 0–2 s | saubere Ticks jede halbe Sekunde, volle Sekunden betont |
| 2,00 s | Klappe zu |
| Blindphase | Stör-Ticks auf den Schlägen der `tempo`-Einträge |
| Stopp | neutraler Buzzer-Klick, für alle gleich |
| `reveal` | Trommelwirbel, je Marker ein Plopp, Fanfare, Akzent bei „Punktlandung!“ |

- Alle Klänge von `run` werden schon mit der `countdown`-Ansicht relativ zu `startAt` geplant. Käme der erste Tick erst mit der Ansicht von `run`, wäre er bis zu 50 ms zu spät. Abgebrochen wird beim Verlassen von `run`, bei Pause und Trennung, nicht beim Wechsel `countdown` → `run`.
- Nach dem Wiederverbinden bleibt es 1 s still. `dispose()` schließt den Audio-Context.
- **Musik:** Track `stopwatch`, tickender Spannungs-Loop, 104 bpm (`calm` 92, `rush` 126). `setup`, `reveal` und `finished` laufen `calm`, `roundEnd` `normal`. In `countdown`, `run` und in der Pause schweigt sie (`active: false`): Ein gleichmäßiger Loop wäre ein ehrliches Metronom und würde das Zählen erleichtern. Punktlandung schweigt aus demselben Grund beim Halten. **[Entschieden 25.12.2026]**

## 7. Meilensteine

**M1 – Grundspiel**
- Zuerst `npm ci` im Worktree, dort fehlen die Pakete noch.
- `shared/stopwatch.ts`, Engine mit allen Phasen, Zeitmessung samt `stopwatchSync`, Wertung, Doppel-Stopp-Schutz, Zero-Leak, `paused` mit Neustart der Runde.
- Bot-Adapter, vollständige Registrierung außer Musik, einfache TV-Uhr mit Blende, Ergebnisliste und Handy-Buzzer.

**M2 – Störfeuer und Ton**
- Störplan in `plan.ts`, alle drei Störer am TV, „Punktlandung!“-Abzeichen, Klänge, Musik-Track.
- **Stand 25.12.2026:** umgesetzt, geprüft nur mit `npm run typecheck`. Der Eintrag in `tests/music.test.ts` kam schon hier dazu und lief erst in M4.
- Bild und Klang der Auflösung teilen sich den Zeitplan aus 4.3 (`dropsOf` und `winnerAt` in `cues.ts`).

**M3 – Feinschliff**
- Chronometer und Blende, gestaffelte Enthüllung auf dem Zeitstrahl, `prefers-reduced-motion`, Hoch- und Querformat, acht Spieler am TV, Zuschauer-Ansicht.
- **Stand 25.12.2026:** umgesetzt, geprüft nur mit `npm run typecheck`. Aussehen, Acht-Spieler-Layout und Handy-Formate wurden erst nach M4 am Bildschirm angesehen.
- „Nicht gestoppt“ steht in einer eigenen Spalte rechts, der Strahl ist dann kürzer. Die Zeile unter der Uhr rückt in der Auflösung in die Kopfzeile und nennt die Rundensieger erst bei `settled`.
- Die Scheinwerfer schwenken nur in Countdown und Auflösung. In `run` stehen sie still, ein gleichmäßiges Pendeln wäre ein Taktgeber.
- Zuschauer sehen je Person, ob sie schon gestoppt hat. Bei einer Einzelrunde entfällt ihr Punktestand, er wäre gleich dem Ergebnis.

**M4 – Robustheit**
- Kapitel 3.7 vollständig samt Anzeige an TV und Handy, `tests/stopwatch.test.ts`, Einträge in den zentralen Tests, README und `CLAUDE.md`.
- **Stand 25.12.2026:** umgesetzt. Typprüfung, Build und die vier Testdateien aus Kapitel 8 bestanden.
- Durchlauf im Browser am selben Tag: Hinweiszeile und Karten teilen sich den unteren Rand (`.sw-foot`), die Beschriftung des Zeitstrahls liegt über den Stielen, und alle Klänge einer Runde rechnen mit einer einmal gelesenen Zeit. Vorher konnte der erste Countdown-Ton knacken.
- Bei der Pause nennt der TV den Grund groß über der Bühne, auch im Zwischenstand. Das Handy zeigt ihn am Buzzer oder über dem Ergebnis, dazu, ob die Runde neu beginnt. Auf der Karte eines getrennten Mitspielers steht „offline“.

## 8. Prüfung

- Nach M1, M2 und M3 ausschließlich `npm run typecheck`.
- Am Ende von M4 einmal `npm run typecheck`, `npm run build` und
  `node --test tests/stopwatch.test.ts tests/leave.test.ts tests/music.test.ts tests/bots.test.ts`.
- `tests/remote.test.ts` prüft den Eintrag in `desk.ts` automatisch über den Katalog, wird aber nicht angefasst und läuft deshalb erst mit der vollen Suite vor dem Merge.
- Kein Browser-Skript, keine Simulationen, kein Vitest. Aussehen, Klang, Störwirkung und Latenz mit echten Handys bleiben bis zu einem Probespiel ungeprüft.

**`tests/stopwatch.test.ts`** (`node:test`, eigene Uhr über `now`, `timer: false`, Seed):

1. **Wertung:** 1000 bei 0, Stützwerte aus 1.4, zu früh = zu spät, 0 ab 2 s und ohne Stopp, Abzeichen bei 0,09 s, nicht bei 0,10 s.
2. **Eingaben:** Doppel-Stopp zählt nicht, `at` in Zukunft und Vergangenheit wird begrenzt, Unsinn, falscher `step`, Zuschauer und ein Stopp vor 2,00 s bleiben wirkungslos.
3. **Timeout:** Ein Stopp genau an der Grenze zählt, danach „Nicht gestoppt“ mit 0 Punkten.
4. **Ablauf:** `rounds === 1` geht von `reveal` direkt nach `finished`, bei 3 liegt `roundEnd` dazwischen, Zielzeiten wiederholen sich nicht.
5. **Zero-Leak:** Zwei Partien mit gleichem Seed und verschiedenen Stoppzeiten liefern in `run` für TV, eigenes und fremdes Handy bis auf die Partie-ID gleiche Ansichten. Handys erhalten Ergebnisse erst ab `settled`, nie `clock` oder `noise`.
6. **Störplan:** Gleicher Seed, gleicher Plan; die Abstandsregeln aus 4.2 gelten.
7. **Ton und Zeitstrahl:** Stör-Ticks sitzen auf den Schlägen des Metronoms, jeder Übergang klingt genau einmal, acht Marker liegen ohne Überschneidung im Bild.
8. **Socket:** Uhrabgleich, Wiederverbinden, getrennter Fernseher und `leave` über echte Verbindungen.
9. **Ausfälle:** Ein getrennter Spieler hält `run` nicht auf, TV-Ausfall beginnt die Runde neu, `reveal` friert ein, nach `finished` und `dispose()` läuft kein Takt mehr.

## 9. Entschiedene Design-Fragen (25.12.2026)

1. **Musik:** Der Loop schweigt in `countdown` und `run`. In der Blindphase sind nur die Stör-Ticks zu hören.
2. **Buzzer:** Er bleibt gesperrt, solange die Uhr sichtbar ist (0–2,00 s).
3. **Wertung:** 500 Punkte bei 0,5 s Abweichung, 0 ab 2 s. Nach dem ersten Probespiel wird nachgezogen, falls nötig.
