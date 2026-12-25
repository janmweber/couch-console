# Spec: „Punktlandung“ – fünf Disziplinen, ein Finger

Stand: 24.12.2026 · Status: umgesetzt (M1 bis M4), im Browser durchgespielt, Ton und echte Handys noch nicht geprüft · Titel „Punktlandung“ (engl. „Pinpoint“) · intern `kind: "pinpoint"`, Raumfeld `room.pinpoint`, Wurzelklasse `.pinpoint`, CSS-Präfix `pp-`

Drei oder fünf kurze Geschicklichkeits-Disziplinen, bei denen nur Gefühl und Timing zählen. Alle spielen gleichzeitig, jeder mit einem Finger am Handy. 2–8 Personen, reines 2D.
Technische Vorlagen sind Augenmaß (`src/server/scale.ts`: Takt, `#secret`, Schonfrist), Bumper Balls (Rollen `tv` und `pad`) und skribbl.io (`push(seat)`). Eigene Festlegungen sind mit **[Annahme]** markiert.

**Nicht enthalten:** weitere Optionen am TV, Auswahl einzelner Disziplinen, Zweitversuche, doppelte Finalpunkte, Reaktionen, End-Awards, 3D.

## 1. Regeln und Ablauf

### 1.1 Setup (TV)

- Einzige Option: **Disziplinen 3 / 5**, Standard 5. Darunter ein Satz: „Ein Finger, ein Versuch: Wer landet am genauesten?“
- „Los geht’s“ braucht zwei verbundene Mitspieler (Menschen oder Bots) und legt die Teilnehmer fest. Wer später kommt, schaut zu: „Du bist bei der nächsten Partie dabei.“
- Bei 5 kommen alle Disziplinen in zufälliger Reihenfolge, bei 3 eine Auswahl ohne Wiederholung mit mindestens einer Tipp- und einer Halte-Disziplin. **[Annahme]**
- „Revanche“ im Endstand übernimmt die Wahl und startet sofort mit neuer ID, neuer Reihenfolge und null Punkten (Muster Reaktionsduell in `lobby.ts`). Eine andere Anzahl gibt es über „Zur Spielauswahl“.

### 1.2 Zustandsautomat

```text
setup ─begin─▶ intro ─▶ play ─alle Ergebnisse stehen fest─▶ reveal ─┬─ letzte Disziplin ─▶ finished
                 ▲  ▲     │                                         │
                 │  └─────┘ TV oder alle Mitspieler waren weg       │
                 └──────────────── nächste Disziplin ───────────────┘
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `intro` | 4,5 s | Titel, Regel in einem Satz, Bedingung der Runde und **Probelauf** (1.3). |
| `play` | Tippen: bis alle stehen, höchstens 7,6 s · Halten: höchstens 10 s | Beginnt 400 ms nach dem Phasenwechsel (`startAt`), damit alle Geräte den Start vorher kennen. Endet, sobald alles feststeht. |
| `reveal` | Tippen 5 s · Halten 6 s | Foto-Finish mit Messlinien (5.3). Punkte werden erst bei `settled` gebucht, also nach 2,2 s bzw. 4 s. |
| `finished` | – | Treppchen und Rangliste. Gleichstand an der Spitze ist ein geteilter Sieg. |

`step` steigt bei jedem Phasenwechsel, jede Aktion nennt den erwarteten `step`. Verspätetes läuft ins Leere.
Fünf Disziplinen dauern höchstens rund 1:40, drei höchstens rund 1:00.

### 1.3 Probelauf

Bremsweg, Fließrate und Wurfkraft wechseln jede Runde. Ohne Anhaltspunkt wäre der erste Versuch geraten, denn der Bremsweg liegt je nach Runde zwischen 24 und 68 m.
Deshalb führt in jedem `intro` eine graue Testfigur die Mechanik **einmal mit den echten Werten der Runde** vor, aber nicht am echten Ziel. **[Entschieden 24.12.2026]**

- Die Szene hat je Disziplin einen festen Maßstab. Was man im Probelauf als Länge sieht, gilt genauso in `play`.
- Das Ziel (Kante, Glasgröße, Absprunghöhe, Zielmarke) erscheint erst mit `play`. Zahlen zum Probelauf stehen nirgends.
- Zeitplan: 0–1 s Titel, danach Vorführung (Halten in Echtzeit, 0,9–1,5 s), ab 3,3 s bleibt nur das Ergebnis stehen.

### 1.4 Punkte

`pointsFor(d, h)` in `src/shared/pinpoint.ts` ist die einzige Wertung. `d` ist der Abstand zum Ideal, `h` die Halbwertsweite der Disziplin:

```text
Punkte = round(1000 × 2^−(d/h)^1,5)      Bust oder d ≥ 4h → 0      d ≤ h/10 → „Punktlandung!“
```

| d | 0 | h/10 | h/4 | h/2 | h | 1,5 h | 2 h | 3 h |
|---|---|---|---|---|---|---|---|---|
| Punkte | 1000 | 978 | 917 | 783 | 500 | 280 | 141 | 27 |

- Gewertet wird der ungerundete Wert, angezeigt der gerundete. Genau auf der Kante oder genau 100 % ist kein Bust.
- Disziplin-Sieger ist, wer die meisten Punkte holt, bei Gleichstand alle. Ohne einen einzigen Punkt gewinnt niemand.
- „Punktlandung!“ ist nur eine Hervorhebung, keine Zusatzpunkte.

## 2. Die fünf Disziplinen

### 2.1 Physik

Alle Bahnen sind **geschlossene Formeln** in `src/shared/pinpoint.ts`, ohne Integration und ohne Zeitschritt. Server und TV rechnen dasselbe, das Ergebnis hängt weder vom Takt noch von der Bildrate ab.
`src/server/pinpoint/plan.ts` zieht mit `Rng` aus `src/server/tavern/rng.ts` zuerst die ideale Zeit `T` und die Bedingungen, das Ziel folgt daraus. So bleibt jede Runde lösbar und gleich lang. Gezogen wird in ganzen Millisekunden und Zentimetern, `g` = 9,81.

| | `cliff` Klippen-Bremse | `parachute` Spätzünder | `glass` Randvoll | `bowling` Ziel-Bowling | `catapult` Katapult-Treffer |
|---|---|---|---|---|---|
| Eingabe | einmal tippen | einmal tippen | halten | halten | halten |
| Ideal `T` | 2,4–3,6 s | 3,2–4,4 s | 2,0–3,6 s | 1,5–2,6 s | 1,5–2,6 s |
| Zufall | Tempo `v` 24–34 m/s, Bremse `a` 12 (trocken) oder 8,5 m/s² (nass) | Bremsstrecke `b` 18–34 m | Glas `V` 300–500 ml | Ziel `L` 12–22 m | Ziel `L` 30–60 m, Wind `W` ±(3–12) m/s |
| Zustand nach `t` | Weg `v·t`, Bremsweg `s = v²/2a` | Fall `g·t²/2` | Menge `f·(t + 0,25 s)`, davon 0,25 s Nachlauf | Tempo wächst mit `t`, Rollweg `k·t²` | Tempo wächst mit `t`, Abwurf 45°, Weite `k·t²·(1 + 0,2·W/g)` |
| Ziel daraus | Kante bei `v·T + s` = 82–190 m | Höhe `g·T²/2 + b` = 68–129 m | `f = V/(T + 0,25 s)` | `k = L/T²`, fasst Schwung und Reibung zusammen | `k = L/((1 + 0,2·W/g)·T²)`, fasst Spannung und Schwerkraft zusammen |
| Abstand `d` | Rest bis zur Kante | Resthöhe nach dem Abbremsen | fehlende Prozent | vor oder hinter der Marke | vor oder hinter dem Bullseye |
| Bust | über die Kante | tiefer als `b` geöffnet | über 100 % | – | – (ab 28 m daneben 0 Punkte) |
| `h` | 3 m | 4 m | 10 % | 3 m | 7 m |
| `h` als Zeitfehler | ca. 100 ms | ca. 105 ms | ca. 300 ms | ca. 175 ms | ca. 155 ms |
| Punktlandung | ≤ 0,3 m | ≤ 0,4 m | ≤ 1 % | ≤ 0,3 m | ≤ 0,7 m |
| Bedingung am TV | „110 km/h · Nass“ | „Kleiner Schirm“ / „Großer Schirm“ | „Dünner“ / „Kräftiger Strahl“ | „Schnelle“ / „Stumpfe Bahn“ | „Gegenwind 7 m/s“ mit Pfeil |
| Probelauf zeigt | Bremsspur in voller Länge | Bremsstrecke am Schirm | Menge im Messbecher nach kurzem Strahl | Rollweg nach kurzem Laden | Wurfweite **bei Windstille** |

- **Kein Tippen:** Das Auto fährt in den Abgrund, der Springer schlägt auf. Beides ist ein Bust.
- **Nach dem Öffnen** gleitet der Springer die Resthöhe in höchstens 1,2 s zu Boden, bei `d` = 0 setzt er genau am Ende der Bremsstrecke auf.
- **Halten:** höchstens 6 s, danach lässt der Server los. Diese Grenze ist für alle Runden gleich und verrät daher nichts. Unter 150 ms gilt als Fehlberührung, der Versuch bleibt frei.
- **Probelauf beim Halten:** Haltedauer zufällig 0,9–1,5 s, höchstens 80 % von `T`.
- Der Wind steht als Zahl mit Pfeil da, seine Wirkung muss man selbst einschätzen. Das ist der Kniff der Disziplin.

Die Formeln für Bremsweg, Schirm und Wurf wurden gegen eine schrittweise Integration gerechnet und stimmen überein. Bei angenommener menschlicher Streuung (35 ms beim Tippen, 5 % beim Halten, leichte Vorsicht vor dem Bust)
liegt der Schnitt je nach Disziplin bei 610–800 Punkten, mit 16–20 % Busts und 6–14 % Punktlandungen. Das sind Startwerte, die nach dem ersten Spielen am echten TV nachgezogen werden.

### 2.2 Anzeige der Werte

| Disziplin | Beispiele |
|---|---|
| `cliff` | `4 cm`, ab 1 m `1,4 m`, `Abgestürzt!` |
| `parachute` | `0,6 m`, `Bruchlandung!` |
| `glass` | `99,1 %`, `Übergelaufen!` |
| `bowling`, `catapult` | `12 cm zu kurz`, `1,8 m zu weit`, ab `4h` `Weit daneben!` |
| nicht gedrückt (Halten) | `Kein Versuch` |

`valueText(discipline, result)` in `src/shared/pinpoint.ts` liefert diese Texte für TV und Handy.

## 3. Zeitmodell

### 3.1 Gemeinsame Uhr

- Zeitbasis ist die monotone Serveruhr (`performance.now()` am Server, in Tests ersetzbar).
- Neues Event `pinpointSync(id, reply)` antwortet nur mit der Serverzeit. TV und Handy fragen beim Einhängen sofort und danach in `intro` und `play` alle 400 ms. Aus den letzten zehn Antworten gilt die mit der kürzesten Laufzeit:
  `Versatz = Serverzeit + Laufzeit/2 − lokale Zeit`. Bis zur ersten Antwort dient `clock.now` aus der Ansicht.
- **Der TV zeichnet Tipp-Disziplinen in Serverzeit**, nicht verzögert: Die Bahn vor dem Tippen ist eine feste Formel und lässt sich exakt vorausberechnen. Trifft ein Tippen mit etwas Verspätung ein, gleicht der TV die Figur über 120 ms auf die neue Bahn an.
- Die Bildverzögerung des Fernsehers selbst bleibt. Sie trifft alle gleich.

### 3.2 Tippen (`cliff`, `parachute`)

Das Handy sendet `{ type: "tap", at }`, `at` ist der Zeitpunkt der Berührung (`event.timeStamp`) in Serverzeit. Der Server wertet:

```text
wirksam = clamp(at, Eingang − 150 ms, Eingang)      Tippzeit = wirksam − startAt
```

- Langsames WLAN bis 150 ms kostet damit nichts. Eine erfundene Zeit bringt höchstens 150 ms und nie einen Zeitpunkt in der Zukunft. Fehlt `at`, zählt der Eingang. **[Entschieden 24.12.2026]**
- Ist `at` angegeben, aber keine endliche Zahl, wird die Aktion ignoriert. Ebenso jedes Tippen vor `startAt`, der Versuch bleibt dann frei. Halten darf man schon ab dem Phasenwechsel, sonst liefe ein früher Finger ins Leere.
- Das erste gültige Tippen ist endgültig. Wer nicht tippt, gilt erst 150 ms nach dem Sturz als gescheitert, damit ein rechtzeitiges, aber langsames Tippen noch zählt.

### 3.3 Halten (`glass`, `bowling`, `catapult`)

Das Handy sendet `{ type: "down" }` und `{ type: "up", holdMs }`, gemessen aus den beiden `event.timeStamp`. Hier braucht es keine gemeinsame Uhr:

```text
Spanne = Eingang(up) − Eingang(down)      gewertet = clamp(holdMs, Spanne − 150 ms, Spanne + 150 ms), höchstens 6 s
```

- Übliche Schwankungen im WLAN verfälschen die Haltedauer also nicht. Manipuliert ist sie um höchstens 150 ms, und das ohne Rückmeldung, ob es geholfen hat.
- `up` ohne `down`, doppeltes `down` und nicht endliche oder negative `holdMs` werden ignoriert.
- `{ type: "cancel" }` (Browser nimmt den Finger weg, App im Hintergrund) und eine Trennung während des Haltens verwerfen den Versuch. Er darf im selben Zeitfenster neu beginnen. Das ist kein Vorteil, weil bis `reveal` niemand ein Ergebnis sieht.
- Läuft das Fenster ab, während noch jemand hält, zählt die Dauer bis zum Fensterende. Ein kurz davor losgelassener Finger hat noch 150 ms, um anzukommen.

### 3.4 Keine versteckten Stoppuhren

In Halte-Disziplinen gibt es während `play` nichts, woran sich Sekunden abzählen lassen: keine Restzeit in Ziffern, keine pulsierende Animation, keinen Takt in der Musik. **[Annahme]**
3 s vor Schluss erscheint am TV nur „Letzte Chance!“ (`rush`).

## 4. Server, Protokoll und Bots

### 4.1 Dateien

```text
src/shared/pinpoint.ts                  Typen, Konstanten, Bahnformeln, pointsFor, valueText, Texte je Disziplin
src/server/pinpoint/pinpoint.ts         Klasse Pinpoint: 50-ms-Takt, act(), view(seat), carry(), dispose()
src/server/pinpoint/plan.ts             Disziplinfolge und Rundenwerte aus Rng
src/server/bots/games/pinpoint.ts       Bot-Adapter
src/client/pinpoint/PinpointGame.tsx    Weiche TV/Handy
src/client/pinpoint/Screen.tsx          TV: Setup, Kopfzeile, Bühne, Rangliste, Endstand
src/client/pinpoint/Stage.tsx           Canvas, Bildschleife, Avatare und Schilder als DOM darüber
src/client/pinpoint/stage/{cliff,glass,parachute,bowling,catapult}.ts   je ein Zeichner
src/client/pinpoint/stage/fx.ts         Teilchen, Spuren, Messband (M3)
src/client/pinpoint/Pad.tsx             Handy: Touch-Fläche, Ergebnis, Zuschauer
src/client/pinpoint/{clock,cues,sound}.ts, pinpoint.css
tests/pinpoint.test.ts
```

Aus `src/client/show/parts.tsx` kommen `Setup`, `Ranks`, `Encore`, `PadHead`, `Wait`, `Lost` und `hue`, die Platzfarben also aus `duel/Booths.tsx`.

### 4.2 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.pinpoint`, `"pinpoint"` in `start`, Events `pinpoint(id, step, action)` und `pinpointSync(id, reply)` |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, eigener Startzweig mit `push` und sofortigem `begin()` nach einer Vorpartie, Aufräumen in `lobby`, allgemeinem Teil und `leave`; `pinpointSync` als eigener Handler neben `quiz` und `duel` |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents` (ohne `pinpointSync`), `tvFields`, Adapter |
| `src/shared/gameCatalog.ts` | Eintrag vor `ice`: `show`, 2–8, „1–2 Min.“, Tags `2D`, `Timing`, `Ein Finger`; dazu `allGameKinds` |
| `src/client/main.tsx` | Routing und `gameId`-Kette |
| `src/client/music.ts` | Track `pinpoint` und Zweig in `resolveMusic` (M2) |
| `tests/leave.test.ts`, `music.test.ts`, `bots.test.ts` | Einträge für das neue Spiel; in `bots.test.ts` auch die Liste der Spiele mit Fernsehbild (fünf statt vier). `catalog.test.ts` leitet alles aus dem Katalog ab |
| `README.md`, `CLAUDE.md` | Regeln, ausgeführte Prüfungen, Architekturabsatz (M4) |

### 4.3 Klasse und Takt

```ts
new Pinpoint(roster, notify, online, push, previous?: { rounds: 3 | 5 }, options?: { rng?: Rng; now?: () => number; timer?: boolean })
```

- `act(seat, step, action)` ist der einzige Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft und wird feldweise gelesen.
- Der Takt prüft nur Fristen. Gewertet wird immer mit der genauen Eingangszeit, nie mit dem Takt.
- `notify()` bei Phasenwechsel, Tippen, abgeschlossenem Halten, `rush` und `settled`. Beginn und Abbruch des Haltens gehen nur per `push(seat)` an das eigene Handy.
- Der geheime Zustand liegt in `#secret` (Rundenwerte, Haltedauern, Ergebnisse, kommende Disziplinen).

### 4.4 Aktionen und Ansicht

```ts
export type PinDiscipline = "cliff" | "glass" | "parachute" | "bowling" | "catapult";

export type PinAction =
  | { type: "setup"; rounds: 3 | 5 } | { type: "begin" } // Host
  | { type: "tap"; at?: number } // cliff, parachute
  | { type: "down" } | { type: "up"; holdMs: number } | { type: "cancel" }; // glass, bowling, catapult

export type PinFacts = // Bedingung der Runde, öffentlich und gerundet
  | { kind: "cliff"; kmh: number; wet: boolean } | { kind: "parachute"; big: boolean }
  | { kind: "glass"; strong: boolean } | { kind: "bowling"; fast: boolean } | { kind: "catapult"; wind: number };

export type PinDemo = // Probelauf
  | { kind: "cliff"; v: number; skid: number } | { kind: "parachute"; brake: number }
  | { kind: "glass"; holdMs: number; ml: number } | { kind: "bowling" | "catapult"; holdMs: number; reach: number };

export type PinResult = {
  seat: number; value?: number; // m bzw. %, mit Vorzeichen; fehlt ohne Versuch
  points: number; bust: boolean; bullseye: boolean; winner: boolean;
};

type Shared = {
  id: string; step: number; phase: "setup" | "intro" | "play" | "reveal" | "finished";
  paused?: "tv" | "players";
  rounds: number; round: number; // rounds: in setup die Auswahl, danach die Zahl der gespielten Disziplinen
  seats: { seat: number; name: string; character: number; online: boolean; points: number; done: boolean }[];
  discipline?: PinDiscipline; facts?: PinFacts; // ab intro
  results?: PinResult[]; // Handy: erst nach settled, TV: ab reveal
};
export type PinTvView = Shared & {
  role: "tv";
  clock?: { now: number; startAt?: number; phaseAt: number }; // Serverzeit in ms
  demo?: PinDemo;    // intro, play
  target?: number;   // ab play: Kante m, Höhe m, Glas ml, Zielmarke m
  taps?: { seat: number; t: number }[]; // nur Tipp-Disziplinen, ab play: ms nach startAt
  rush?: true; settled?: true;
};
export type PinPadView = Shared & {
  role: "pad";
  me?: { state: "ready" | "holding" | "done" | "missed" }; // missed: nicht getippt; fehlt bei Zuschauern
};
export type PinView = PinTvView | PinPadView;
```

Aus `demo`, `target` und `taps` berechnet der TV jede Bahn selbst. Eine eigene Übertragung von Positionen gibt es nicht.

### 4.5 Zero-Leak

`view(seat)` ist die einzige Stelle für Ansichten und baut jedes Feld einzeln auf.

| Information | TV | eigenes Handy | fremde Handys, Zuschauer |
|---|---|---|---|
| Kommende Disziplinen | nie | nie | nie |
| Probelauf in Zahlen | ab `intro` (als Bild) | nie | nie |
| Ziel | ab `play` | nie | nie |
| Ideale Zeit `T` | nie | nie | nie |
| Tippen anderer (`cliff`, `parachute`) | live, sichtbar als bremsendes Auto | nur „fertig“ | nur „fertig“ |
| Jemand hält gerade | nie | nur man selbst | nie |
| Haltedauer, Füllstand, Rollweg, Weite, Überlaufen | ab `reveal` | ab `settled` | ab `settled` |
| Punkte | ab `reveal`, gebucht bei `settled` | ab `settled` | ab `settled` |

- **Was der TV zeigt, ist öffentlich.** Aus Probelauf und Ziel ließe sich die ideale Zeit in `play` theoretisch ausrechnen. Vor `play` fehlt das Ziel, und kein Handy erhält je eine dieser Zahlen.
- In Halte-Disziplinen zeigt der TV je Platz nur „bereit“ oder „fertig“. Beginn und Dauer des Haltens sind auch am Ton nicht zu erkennen.
- Bei `cliff` und `parachute` bleiben die anderen bewusst sichtbar, das gemeinsame Rasen ist der Reiz. Wer erst auf das Bremsen der Nachbarn reagiert, verliert etwa eine Reaktionszeit.

### 4.6 Bots

`TurnAdapter<PinView, Memory>` mit Fernsehbild (`tvFields`): Der Bot sieht Probelauf und Ziel wie ein Mensch am Tisch, nie `T` oder `#secret`, und schätzt daraus mit den Formeln aus `shared/pinpoint.ts` seine Zeit.

- **Tippen:** `cue` in `play` mit Wartezeit `startAt − now + Schätzung`, Streuung 60 ms und im Mittel 60 ms zu früh. Die Aktion geht ohne `at` hinaus.
- **Halten:** erst `down` nach 0,5–2,5 s, dann `up` nach der geschätzten Dauer mit 7 % Streuung, bei `glass` im Mittel 6 % zu früh.
- Das ergibt rechnerisch 16–19 % Busts und im Schnitt 510–710 Punkte. Das Tempo „Schnell“ verkürzt nur das Warten vor `down`.

### 4.7 Ausfälle

| Fall | Verhalten |
|---|---|
| TV offline in `intro` oder `play` | `paused: "tv"`. Nach der Rückkehr beginnt **dieselbe Disziplin neu** mit `intro` und neuen Werten, alle Versuche verfallen. **[Entschieden 24.12.2026]** |
| TV offline in `reveal` | Uhr steht und läuft nach der Rückkehr weiter, Ergebnisse bleiben |
| Alle Mitspieler offline | wie TV offline, `paused: "players"` |
| Einzelner Spieler offline, Tippen | Auto oder Springer läuft weiter. Kommt er rechtzeitig zurück, darf er noch tippen |
| Einzelner Spieler offline, Halten | laufender Versuch verfällt. `play` wartet höchstens 3 s am Stück auf ihn, danach „Kein Versuch“ |
| Reconnect Handy | aktuelle Ansicht mit `me.state`. Ein liegender Finger zählt nicht, es braucht eine neue Berührung |
| Reconnect TV in `reveal` | springt anhand von `phaseAt` an die richtige Stelle, ohne Klänge nachzuholen |
| Host beendet (`leave`) oder Partie vorbei | `dispose()` stoppt den einzigen Takt |

`paused` wird aus den Verbindungen abgeleitet, nicht vom Client gemeldet. Bots gelten immer als online.

## 5. Fernseher

### 5.1 Aufbau (1280 × 720)

```text
┌──────────────────────────────────────────────────────────────┐
│ 2/5  KLIPPEN-BREMSE              ☔ 110 km/h · Nass          │
├──────────────────────────────────────────────────────────────┤
│ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬(Ada)🚗                        ┃       │
│ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬░░░░░(Ben)🚗           ┃       │
│ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬(Cem)🚗                        ┃       │
│ ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬(Dana)🚗                       ┃       │
│ ⚙                                                            │
└──────────────────────────────────────────────────────────────┘
```

- Ein Canvas in Geräteauflösung (höchstens Faktor 2), gezeichnet per `requestAnimationFrame`. Avatare, Namen, `<BotTag seat />` und Punktestände liegen als DOM darüber (Muster `ice/Plan.tsx`), Messlinien und Messwerte zeichnet der Canvas.
- Unten links bleiben 72 × 72 px für das Zahnrad frei. Schrift mindestens 24 px, Messwerte 40 px.
- Stil: illustrierte Kulissen mit Licht, Schatten und dunklen Konturen. Klippe am Abendhimmel (bei Nässe Regenwetter), Bar, Felder von oben, Neonhalle und Turnierwiese vor der Burg. Farbe nie allein, der Avatar steht immer dabei.
- Die Kulisse ist unbewegt und wird nur einmal gemalt (`backdrop()`), danach kopiert. Auch der Windsack steht still (3.4).
- Jede Disziplin hat ein Zeichen (`Icon.tsx`), gleich in Vorbereitung, Kopfzeile, Regelkarte und am Handy. Am Handy wechselt dazu die Hintergrundfarbe.
- Figuren sind größer als maßstäblich. Gemessen wird an einem festen Punkt: Stoßstange, Fußsohle, Kugelmitte, Einschlag.

### 5.2 Anordnung je Disziplin

| Disziplin | 2–8 Spieler | Fester Maßstab |
|---|---|---|
| `cliff` | waagerechte Spuren untereinander, Kante rechts, Start je nach Runde weiter links oder rechts | 200 m auf 1180 px |
| `parachute` | senkrechte Spalten, gemeinsame Bodenlinie | 135 m auf 540 px |
| `glass` | Gläser nebeneinander auf einer Theke, in `play` hinter Milchglas | 500 ml auf 360 px |
| `bowling` | waagerechte Bahnen mit Zielmarke, in `play` stehen die Kugeln am Start | 30 m auf 1100 px |
| `catapult` | eine gemeinsame Wiese, Katapulte gestaffelt links, Einschläge als Fähnchen verschiedener Höhe | 85 m auf 1180 px |

Was über den Bildrand hinausginge, bleibt am Rand mit Pfeil und Messwert stehen.

### 5.3 Foto-Finish (`reveal`)

1. **Lauf:** Bei Halte-Disziplinen fällt die Verdeckung, und alle Gläser füllen sich, Kugeln rollen und Geschosse fliegen gleichzeitig in 2,6 s, im Zeitraffer mit gleichem Faktor für alle. Bei Tipp-Disziplinen fährt das Bild in 0,6 s an die Kante bzw. den Boden heran.
2. **Messung (1,6 s bzw. 1,4 s):** Messlinien wachsen von der schlechtesten zur besten Leistung, dazu Trommelwirbel. Jede endet mit ihrem Wert.
3. **`settled`:** Der Disziplin-Sieger wird hervorgehoben, „Punktlandung!“ erscheint als Stempel, `+783` fliegt vom Namensschild in den Gesamtstand, der in der Kopfleiste Titel und Hinweis ablöst, und er sortiert sich um.

Der Endstand zeigt ein Treppchen für die ersten drei Ränge, die übrige Rangliste und die Knöpfe „Revanche“ und „Zur Spielauswahl“.

### 5.4 Weniger Bewegung

Bei `prefers-reduced-motion` entfallen Teilchen, Wackeln, Zoomfahrt und Punkteflug. Die Bewegung der Autos und Springer bleibt, sie ist das Spiel.

## 6. Handy

```text
Hochformat 390 × 844                 Querformat 844 × 390
┌──────────────────┐                 ┌───────────────────────────────┐
│ (Ada)       1 240│                 │ (Ada) 1 240  2/5 Randvoll     │
│ 2/5 · Randvoll   │                 │ ┌───────────────────────────┐ │
│ ┌──────────────┐ │                 │ │                           │ │
│ │              │ │                 │ │  HALTEN ZUM EINSCHENKEN   │ │
│ │  HALTEN ZUM  │ │                 │ │                           │ │
│ │ EINSCHENKEN  │ │                 │ └───────────────────────────┘ │
│ │              │ │                 └───────────────────────────────┘
│ └──────────────┘ │
└──────────────────┘
```

| Disziplin | bereit | gedrückt | gelockt |
|---|---|---|---|
| `cliff` | TIPPEN ZUM BREMSEN! | – | GEBREMST! |
| `parachute` | FALLSCHIRM ÖFFNEN! | – | SCHIRM IST OFFEN! |
| `glass` | HALTEN ZUM EINSCHENKEN | LÄUFT … | EINGESCHENKT! |
| `bowling` | HALTEN & LOSLASSEN | LÄDT … | GEWORFEN! |
| `catapult` | HALTEN & LOSLASSEN | SPANNT … | ABGESCHOSSEN! |

- Eine Fläche füllt alles unter der Kopfzeile. Auslösung über `onPointerDown`, bei Halte-Disziplinen mit `setPointerCapture`, Loslassen über `pointerup`. Nur der erste Finger zählt.
- `pointercancel`, `visibilitychange` und `blur` senden `cancel`. Tastatur: Leertaste oder Eingabe, Wiederholungen (`event.repeat`) werden ignoriert.
- Wer gar nicht getippt hat, liest „ZU SPÄT!“ statt des gelockten Textes.
- „Gedrückt“ zeigt das Handy sofort aus dem lokalen Finger, ohne Zahl, Balken oder fortschreitende Animation. „Gelockt“ und Ergebnisse kommen nur vom Server.
- Kurzes `navigator.vibrate` beim Drücken und beim Einloggen. Auf iPhones gibt es das nicht, dort bleibt es beim sichtbaren Eindrücken.
- `intro`: Regel in einem Satz und „Schau auf den Fernseher“, die Fläche ist schon da, aber gesperrt. Nach `settled`: eigener Wert, Punkte und Rang.
- `touch-action: none`, `user-select: none`, kein Kontextmenü, `svh` und `env(safe-area-inset-*)`, kein Scrollen in Hoch- und Querformat.
- Offline oder in der Pause ist die Fläche gesperrt und nennt den Grund.
- **Zuschauer** sehen Disziplin, Punktestand und nach `settled` alle Ergebnisse, dazu „Du bist bei der nächsten Partie dabei.“

## 7. Ton, Meilensteine und Prüfung

### 7.1 Ton (nur TV)

`cues.ts` leitet alle Klänge rein aus zwei aufeinanderfolgenden Host-Ansichten ab, `sound.ts` spielt sie prozedural über `output(ctx)`. Beim ersten Stand und kurz nach dem Wiederverbinden bleibt es still. `dispose()` schließt den Audio-Context.

| Anlass | Klang |
|---|---|
| Start von `play` | Signalton |
| `cliff` | Motoren, je Tippen quietschende Reifen, Absturz mit Aufprall |
| `parachute` | anschwellendes Windrauschen, je Tippen Schirm-Plopp, Bruchlandung |
| `glass` | Gluckern und Überschwappen, nur im Probelauf und in `reveal` |
| `bowling` | Rollen und Ausklingen, nur im Probelauf und in `reveal` |
| `catapult` | Spannen, Abschuss und Einschlag, nur im Probelauf und in `reveal` |
| Messung, `settled` | Trommelwirbel, Fanfare, eigener Akzent bei „Punktlandung!“ |

**Musik:** eigener Track `pinpoint`, flotter Spielshow-Loop mit 126 bpm. `setup`, `reveal` und `finished` laufen `calm`, `intro` `normal`, `play` beim Tippen `rush`. Beim Halten schweigt sie (`active: false`, siehe 3.4), ebenso in der Pause.

### 7.2 Meilensteine

**M1 – Grundspiel mit `cliff` und `glass`**
- `shared/pinpoint.ts`, Engine mit allen Phasen, Zeitmodell samt `pinpointSync`, Zero-Leak-Ansichten, Probelauf, Registrierung.
- Spielbare TV-Grundansicht und Handy-Fläche. Die Folge nutzt nur die zwei vorhandenen Disziplinen, die Auswahl 3 / 5 ist bis M2 gesperrt.

**M2 – alle Disziplinen**
- `parachute`, `bowling`, `catapult`, Auswahl 3 / 5 mit Zufallsfolge, Bot-Adapter, Ton und Musik.

**M3 – Feinschliff**
- Teilchen, Bremsspuren, Spritzer, Windstreifen, Messband, `prefers-reduced-motion`, Hoch- und Querformat, TV-Layout mit acht Spielern, Zuschauer-Ansicht.

**M4 – Robustheit**
- Kapitel 4.7 vollständig, `tests/pinpoint.test.ts`, Einträge in den zentralen Tests, README und `CLAUDE.md`.

### 7.3 Prüfung

- Nach M1, M2 und M3 ausschließlich `npm run typecheck`.
- Am Ende von M4 einmal `npm run typecheck`, `npm run build` und
  `node --test tests/pinpoint.test.ts tests/catalog.test.ts tests/leave.test.ts tests/music.test.ts tests/bots.test.ts`. Die volle Suite läuft für dieses Spiel nicht.
- Kein Browser-Skript, keine Massensimulation, kein Vitest. Aussehen, Spielgefühl und Latenz am echten TV mit echten Handys bleiben damit bis zu einem Probespiel ungeprüft.

**`tests/pinpoint.test.ts`** (`node:test`, eigene Uhr über `now`, `timer: false`):

1. Alle fünf Disziplinen: Beim idealen Zeitpunkt 1000 Punkte, knapp daneben weniger, Bust-Grenze auf beiden Seiten, `d ≥ 4h` gibt 0, symmetrische Wertung bei `bowling` und `catapult`.
2. Tippen: `at` in Zukunft und Vergangenheit wird begrenzt, vor `startAt` und nach dem ersten Tippen ignoriert, langsames Tippen kurz vor dem Sturz zählt noch.
3. Halten: `holdMs` außerhalb der Spanne wird begrenzt, `up` ohne `down`, ungültige Werte, Fehlberührung, 6-s-Grenze, Loslassen am Fensterende, `cancel`.
4. Folge: fünf verschiedene bei 5, drei verschiedene mit Tippen und Halten bei 3. Falsche ID, falscher `step`, Zuschauer und Host-Befehle vom Handy bleiben wirkungslos.
5. Zero-Leak: Handy-Ansichten enthalten nie `demo` oder `target`. In `intro` fehlt das Ziel auch am TV. Hält oder überläuft jemand, bleiben alle anderen Ansichten bis `reveal` unverändert.
6. Übergänge: vorzeitiges Ende, Schonfrist, Neustart der Disziplin nach TV-Ausfall, eingefrorenes `reveal`, Reconnect je Phase, geteilter Sieg, `dispose()` ohne verbleibenden Takt.

## 8. Entschiedene Design-Fragen (24.12.2026)

1. **Probelauf im `intro`:** ja, dafür dauert die Phase 4,5 s statt rund 3 s.
2. **TV-Ausfall mitten in einer Disziplin:** dieselbe Disziplin beginnt mit neuen Werten von vorn.
3. **WLAN-Ausgleich beim Tippen:** Es zählt der Zeitpunkt der Berührung, höchstens 150 ms vor dem Eingang.
