# Spec: „Ebbe & Flut“ – 3D-Party-Brettspiel auf der Sonnen-Insel

Stand: 25.12.2026 · Status: Design-Fragen entschieden, M1 geschrieben und typgeprüft, noch nicht gespielt · intern `kind: "party"`, Raumfeld `room.party`, Wurzelklasse `.party`, CSS-Präfix `mp-`

2–4 Personen ziehen mit ihren Tierfiguren über eine Insel, sammeln Münzen und tauschen sie gegen Leuchtperlen. Nach jeder Brett-Runde spielen alle gleichzeitig ein kurzes Minispiel am Handy. Alle drei Runden wechselt das Meer zwischen Ebbe und Flut und verändert die Wege.
3D am TV, reines 2D am Handy.

Technische Vorlagen: Heiße Kartoffel (100-ms-Takt, `step`, geheimer Zustand in `#`-Feldern, Figuren mit Beinen), Punktlandung (Uhrenabgleich, `push(seat)`) und Kniffel (`useAutoSeats`). Eigene Festlegungen sind mit **[Annahme]** markiert, Schätzwerte mit **[Schätzung]**.

### Eigenständigkeit

Das Spiel ist ein Original und keine Nachbildung eines bestehenden Brettspiels. Titel, Figuren (die acht Tiere des Projekts), Brett, Optik, Gegenstände, Klänge und Musik sind eigene Entwürfe. Gegenüber dem Auftrag ändern sich deshalb nur Namen und Aussehen, nicht die Mechanik:

| Auftrag | In dieser Spec |
|---|---|
| Anzeigename | **„Ebbe & Flut“**, Untertitel „Party auf der Sonnen-Insel“ |
| Stern, Stern-Podest, Bonus-Sterne | **Leuchtperle**, **Perlmuschel** (Riesenmuschel, die sich öffnet), **Bonus-Perlen** |
| Goldenes Rohr | **Strudel** (Wasserwirbel trägt die Figur vor die Perlmuschel) |
| Leuchtender Würfelblock über dem Kopf | **Zahlenfass**: zehnseitiges Holzfass, das die Figur mit Anlauf anstößt |
| Doppelwürfel, Wunsch-Würfel | **Doppelfass**, **Wunschfass** |

Interne Namen (`kind`, Dateien, Präfix) bleiben wie im Auftrag. Die Ansagen in den Minispielen macht eine eigene Figur, **Käpt’n Möwe**.

**Nicht enthalten:** weitere Bretter, Team-Modus, Schalter für Zugzeit, Bonus-Perlen, Items oder Gezeiten, Reaktionen für Zuschauer, gespeicherte Partien.

## 1. Brett und Regeln

### 1.1 Aufbau

```text
                          s1 ──▶ s2 ──▶ s3 ──▶ s4        🗼 Leuchtturm
                         ╱     Sandbank (nur Ebbe)  ╲
          w7 ─▶ w8 ─────┘                             └▶ e6 ◀─ e5
     w6 ╱          ╲ w9                    e9 ╱ e8 ◀ e7 ◀┘     ╲ e4
  w5 🛒              w10 ══▶ b1 ══▶ e10                          │
   │   WEST-INSEL     │     Zollbrücke   │      OST-INSEL        │
  w4                 w11 ◀══ b2 ◀══ e11                         e3
     w3 ╲          ╱ w12                 e12 ╲                 ╱ e2
          w2 ◀ w1 ◀ w0 ◀ w13              e13 ─▶ e0 ─▶ e1
                     Start, Steg im Süden
```

- **34 Felder:** zwei Ringe zu je 14 Feldern, 2 Brückenfelder, 4 Sandbankfelder. Der Graph ist gerichtet, Pfeile am Boden zeigen die Laufrichtung.
- Der West-Ring läuft im Uhrzeigersinn (`w0 → w1 → … → w13 → w0`), der Ost-Ring dagegen (`e0 → e1 → … → e13 → e0`). An der Brücke laufen beide nach Süden. So entsteht die Acht, und keine zwei Spuren kreuzen sich.
- Alle starten auf `w0` neben dem Holzsteg.

**Zusätzliche Kanten**

| Weg | Kanten | Wann | Kosten |
|---|---|---|---|
| Brücke nach Osten | `w10 → b1 → e10` | immer | Zoll beim Betreten von `b1` |
| Brücke nach Westen | `e11 → b2 → w11` | immer | Zoll beim Betreten von `b2` |
| Sandbank zum Leuchtturm | `w8 → s1 → s2 → s3 → s4 → e6` | nur Ebbe | kostenlos |

Es gibt also drei Abzweigungen: `w8` (nur bei Ebbe), `w10` und `e11`. Wer auf dem Ring bleiben will, darf das immer.

Die Sandbank führt nur nach Osten **[Annahme]**. Dort ist sie die Abkürzung: Von `w8` zum Leuchtturm-Platz `e7` sind es bei Ebbe 6 Felder, bei Flut 15. Eine Spur zurück nach Westen brächte zu keinem Perlen-Platz einen kürzeren Weg, sie sparte nur den Zoll.

### 1.2 Felder

| Typ | Anzahl | Felder | Wirkung beim Landen |
|---|---|---|---|
| Blau (Welle) | 17 | `w0 w1 w4 w6 w8 w10 w11 e0 e2 e5 e7 e10 e11 b2 s1 s3 s4` | +3 Münzen |
| Rot (Krebs) | 6 | `w2 w7 w13 e1 e6 e13` | −3 Münzen, nie unter 0 |
| Ereignis `?` | 4 | `w3 e4 e9 b1` | siehe 1.5 |
| Shop | 2 | `w5 e8` | öffnet schon beim **Vorbeilaufen** |
| Klau-Stand `K` | 2 | `w12 e3` | siehe 1.6 |
| Duell `VS` | 2 | `w9 e12` | siehe 1.6 |
| Muschelbank | 1 | `s2` | +5 Münzen, auch beim Vorbeilaufen |

- Jeder Typ hat Farbe **und** Symbol, damit niemand Farben unterscheiden können muss.
- Shop und Perlmuschel halten den Zug kurz an und kosten keinen Schritt. Nur beim Landen wären Shops zu selten: 2 von 34 Feldern. **[Annahme]**
- Der Start auf `w0` löst nichts aus.

**Positionen** (x nach Osten, z nach Süden, in Metern). Ringfeld `i` mit `t = i · 360° / 14`: West `(−7,6 − 5,2 · sin t, 4,2 · cos t)`, Ost `(7,6 + 5,2 · sin t, 4,2 · cos t)`.
Dazu `b1 (0 / −0,9)`, `b2 (0 / 0,9)`, `s1 (−2,6 / −5,6)`, `s2 (0,9 / −6,5)`, `s3 (4,4 / −6,7)`, `s4 (7,7 / −6,5)`. Der kleinste Abstand zweier Felder ist 1,8 m, der weiteste Hüpfer 3,6 m. Ein Feld hat 0,8 m Radius.

### 1.3 Ebbe und Flut

- Runde 1–3 ist Ebbe, danach wechselt der Stand nach je drei vollen Runden. Der Wechsel kommt nach dem Minispiel, vor der nächsten Runde.
- Ein `?`-Feld kann ihn sofort auslösen. Danach zählt die Frist neu: Der neue Stand gilt für den Rest der laufenden Runde und drei volle Runden.
- **Flut:** Die Kante `w8 → s1` fehlt. Wer auf der Sandbank steht, wird ans nächste Ufer gespült: von `s1` und `s2` nach `w9`, von `s3` und `s4` nach `e6`. Das Zielfeld löst nichts aus.
- Der TV zeigt immer, wie viele Runden der Stand noch hält.

### 1.4 Zoll

- Startwert 5 Münzen, fällig beim Betreten von `b1` oder `b2`. Der Preis steht am TV auf dem Zollhaus und am Handy auf dem Richtungsknopf.
- Wer zu wenig hat, zahlt, was da ist. Niemand bleibt vor der Brücke hängen.
- `b1` ist das Zollhaus: Wer dort landet, legt den Zoll für alle auf 0, 5 oder 10 fest. Der Wert gilt bis zur nächsten Änderung.

### 1.5 Ereignisse

`w3`, `e4` und `e9` ziehen mit gleicher Chance eines von drei Ereignissen, `b1` löst immer „Zoll ändern“ aus.

| Ereignis | Wirkung |
|---|---|
| Gezeitenwechsel | Ebbe und Flut tauschen sofort |
| Münzregen | alle +3, wer ihn auslöst +6 |
| Platztausch | tauscht die Position mit einem zufälligen Gegner, beide Felder lösen nichts aus |
| Zoll ändern (nur `b1`) | Wahl zwischen 0, 5 und 10 |

### 1.6 Klauen und Duell

- **Klau-Stand:** Ziel und Beute in einer Auswahl. Münzen sind kostenlos: zufällig 4–8, höchstens was das Opfer hat. Eine Perle kostet 30 Münzen Gebühr und braucht ein Opfer mit mindestens einer Perle.
- Wehrt ein Schutzschild ab, ist das Schild verbraucht und die Gebühr kommt zurück.
- **Duell:** Der Auslöser wählt einen Gegner, der Einsatz beträgt `min(10, Münzen A, Münzen B)`. Beide wählen in 6 s verdeckt: **Krabbe** schneidet Netz, **Netz** fängt Möwe, **Möwe** schnappt Krabbe. Bei Gleichstand gibt es genau eine Wiederholung, danach behält jeder sein Geld. Wer nicht wählt, bekommt eine zufällige Wahl.
- Hat jemand 0 Münzen, beträgt der Einsatz 3 und kommt aus der Bank. So fällt das Feld nie aus. **[Annahme]**

### 1.7 Leuchtperlen

- **Sechs feste Plätze:** `w1`, `w6`, `w11`, `e2`, `e7` (Leuchtturm), `e13`. Auf genau einem steht die offene Perlmuschel neben dem Feld.
- Wer das Feld erreicht oder überquert, darf für **20 Münzen** eine Perle kaufen, höchstens eine je Halt. Wer weniger hat, läuft ohne Halt weiter.
- Nach dem Kauf wandert die Muschel zufällig auf einen der fünf anderen Plätze. Der erste Platz ist nie `w1`, weil er direkt hinter dem Start liegt.

### 1.8 Gegenstände

Höchstens drei je Person, einer je Zug, immer vor dem Wurf. Ihr Bestand ist öffentlich.

| Gegenstand | Preis | Wirkung |
|---|---|---|
| Doppelfass | 5 | zwei Fässer 1–10, die Summe zählt |
| Wunschfass | 8 | exakte Zahl 1–6 wählen |
| Strudel | 18 | setzt die Figur auf das Feld direkt vor der Perlmuschel, danach normaler Wurf |
| Schnecken-Fluch | 5 | das Ziel würfelt im nächsten Zug nur 1–3 |
| Tausch-Handschuh | 8 | Position mit einem Gegner tauschen, danach normaler Wurf |
| Schutzschild | 6 | wird aktiviert und wehrt den nächsten Klau oder Fluch ab |

- Alle beginnen mit **15 Münzen und einem Doppelfass** **[Annahme]**. Mit 10 Münzen bleibt zu viert in der kurzen Partie etwa jeder Zweite ohne Perle, mit 15 noch gut jeder Dritte.
- Der Shop bietet immer alle sechs an, ein Kauf je Halt. Mit vollen Taschen zeigt er nur „Taschen voll“ und hält nicht an.
- Das Feld vor der Muschel ist der Vorgänger auf dem Ring, bei `w1` also `w0`.
- Der Fluch wirkt auch auf Doppelfass (zweimal 1–3) und Wunschfass (nur 1–3). Zwei Flüche stapeln nicht, zwei aktive Schilde auch nicht.
- Strudel, Tausch und Wegspülen zählen nicht als gelaufene Felder und lösen kein Feld aus.

### 1.9 Runden, Endspurt, Siegerehrung

- **Rundenzahl:** 5 (Kurz), 10 (Standard), 15 (Lang). Einzige Option im Setup.
- Die Zugfolge wird beim Start ausgelost und bleibt gleich.
- **Endspurt:** In den letzten drei Runden zählen Blau und Rot doppelt (±6). Die Muschelbank bleibt bei +5.
- **Drei Bonus-Perlen** nach der letzten Runde: meiste Minispiel-Siege, meiste gelaufene Felder, meiste benutzte Gegenstände. Bei Gleichstand bekommen alle Führenden eine, bei Höchstwert 0 niemand.
- **Rangfolge:** Perlen, dann Münzen, dann Minispiel-Siege. Danach teilen sich Gleiche den Platz.

**Dauer [Schätzung]:** etwa 9 s je Zug und 27 s je Minispiel. Zu viert sind das rund 65 s je Runde, also etwa 6, 11 oder 17 Minuten.
**Perlen [Schätzung]:** Eine grobe Nebenrechnung ohne Gegenstände, Klau und Bonus ergab zu viert im Schnitt knapp 3, 6,5 und 10 Käufe je Partie. Das ist ein Startwert, kein Beleg für das Spielgefühl.

## 2. Minispiele

### 2.1 Schnittstelle

`src/server/party/games/<name>.ts`, eine Fabrik je Spiel, eingetragen in `games/index.ts` als `Record<PartyGameKind, (ctx: GameContext) => PartyMinigame>`.

```ts
type GameContext = {
  seats: readonly number[];          // 2–4 aktive Plätze
  rng: Rng;
  online(seat: number): boolean;
  notify(): void;                    // sichtbar für alle
  push(seat: number): void;          // nur für diesen Platz
};
type PartyMinigame = {
  readonly done: boolean;
  act(seat: number, action: unknown, at: number): void; // at: Spielzeit, schon begrenzt
  tick(t: number): void;             // ms seit Beginn von mgPlay
  view(seat: number): PartyGameView; // 0 = TV; einzige Projektion
  scores(): { seat: number; score: number }[]; // höher ist besser, 0 = nichts geschafft
};
```

- Minispiele kennen weder Münzen noch Brett. Die Engine rechnet aus `scores()` Plätze und Prämien.
- **Neues Minispiel:** Eintrag in `partyGames`, Fabrik, Handy-Fläche, TV-Bild, Fall im Bot-Adapter, Klänge.
- **Auswahl:** gemischter Beutel mit allen sechs, erst dann ein neuer. Nie zweimal hintereinander dasselbe.
- **Ablauf:** `mgIntro` 4 s (Name, ein Satz, bewegtes Bild) → `mgPlay` → `mgReveal` 4–6 s (Auflösung, Plätze, Münzen).

**Prämien:** 1. +10, 2. +5, 3. +2, 4. nichts.

- Gleichstand: Alle bekommen die **volle** Prämie ihres Platzes, die folgenden Plätze entfallen (1., 1., 3.).
- Wer 0 Punkte hat, bekommt nie eine Prämie. Haben alle 0, gibt es keinen Sieg.
- Jeder erste Platz zählt als Minispiel-Sieg für die Bonus-Perle.

**Zeitmessung:** `partySync` gleicht die Uhren wie bei Punktlandung ab. Eingaben mit `at` begrenzt der Server auf höchstens `lagMs = 150` vor dem Eingang, ohne `at` zählt der Eingang. Zeitkritische Flächen reagieren auf `onPointerDown`.

### 2.2 Fahnen-Wirrwarr

- **Regel:** Käpt’n Möwe hebt die linke (orange) oder rechte (violette) Fahne. Drücke dieselbe Seite. Schüttelt er dabei den Kopf, ist es eine Finte: nichts drücken.
- **Ablauf:** 14 Takte, das Zeitfenster schrumpft von 1.600 auf 650 ms, dazwischen 300 ms Pause. Ab Takt 4 sind etwa 30 % Finten, nie zwei hintereinander. Falsch, zu spät oder bei einer Finte gedrückt heißt raus. Ende, wenn höchstens einer übrig ist oder nach Takt 14. Rund 15–20 s.
- **Handy:** zwei Tasten über die halbe Fläche, je mit Farbe und Pfeil. **TV:** Möwe groß in der Mitte, unten die Figuren; wer raus ist, plumpst ins Wasser.
- **Punkte:** überstandene Takte.
- **Zero-Leak:** Die Folge liegt in `#plan`. In die Ansichten kommt nur der laufende Takt.

### 2.3 Gegen den Pfeil

- **Regel:** Wähle in 3 s verdeckt eine von vier Richtungen. Schaut der Ansager in deine Richtung, bist du raus.
- **Ablauf:** höchstens 6 Durchgänge zu 3 s Wahl und 1,5 s Auflösung. Der Ansager deckt in Durchgang 1–2 eine, in 3–4 zwei, in 5–6 drei Richtungen ab. Ende, wenn höchstens einer übrig ist. Wer nicht wählt, ist raus. Rund 10–27 s.
- **Handy:** Steuerkreuz mit vier großen Flächen, Auswahl bis zum Ablauf änderbar. **TV:** Möwe mit verbundenen Augen, je Figur nur „gewählt“; bei der Auflösung drehen sich alle gleichzeitig.
- **Punkte:** überstandene Durchgänge.
- **Zero-Leak:** Die eigene Wahl sieht nur der eigene Platz (`push`). Die Richtungen des Ansagers werden erst **nach** dem Ablauf der Wahl gezogen, vorher gibt es nichts zu verraten.

### 2.4 Ballon-Abzug

- **Regel:** Halte den Finger gedrückt, solange der Ballon wächst. Lass kurz vor dem Platzen los.
- **Ablauf:** zwei Ballons. Erst 1,5 s „Finger drauf!“, dann wächst der Ballon. Er platzt nach einer geheimen Zeit zwischen 4 und 11 s. Wer dann noch hält oder nie gedrückt hat, bekommt 0. Haben alle losgelassen, zeigt der TV sofort, wie weit es noch gegangen wäre. Höchstens 30 s.
- **Handy:** eine große runde Fläche. `pointercancel` und Verbindungsabbruch gelten als Loslassen. **TV:** ein großer Ballon; wer loslässt, dessen Figur springt mit einer Marke ab.
- **Punkte:** je Ballon Haltezeit in Prozent der Platzzeit, beide addiert.
- **Zero-Leak:** Die Platzzeit steht in `#limit` und erscheint erst nach dem Platzen oder dem letzten Loslassen. Größe, Wackeln und Ton hängen nur von der verstrichenen Zeit ab, nie vom Rest.

### 2.5 Blinde Stoppuhr

- **Regel:** Drücke genau bei der Zielzeit.
- **Ablauf:** Ziel zwischen 6 und 12 s in Schritten von 0,25 s. Der TV zeigt die Uhr 2 s lang, dann verschwindet sie hinter einer Welle. Ein Versuch, Schluss 4 s nach dem Ziel.
- **Störfeuer:** Möwen, Wellen und Hupen kommen in unregelmäßigen Abständen. Nichts darf sich so wiederholen, dass man Sekunden daran abzählen kann, deshalb schweigt auch die Musik.
- **Handy:** ein roter Knopf, danach „Gedrückt!“ ohne Zeit. **TV:** am Ende eine Zeitleiste mit allen Marken.
- **Punkte:** `max(1, 4.000 − Abweichung in ms)`, ohne Druck 0.
- **Zero-Leak:** Drücken geht nur über `push(seat)`. Der TV erfährt bis zur Auflösung weder Zeit noch dass jemand gedrückt hat.

### 2.6 Bomben-Roulette

- **Regel:** Reihum einen Zünder drücken. Einer davon ist scharf.
- **Ablauf:** Je Durchgang ein Zünder mehr als Personen im Spiel, also 5, 4 und 3. Wer den scharfen drückt, ist raus, danach beginnt der nächste Platz mit frischen Zündern. Je Zug 3 s, dann drückt der Autopilot zufällig. Letzter gewinnt. Rund 20 s, höchstens etwa 45 s.
- **Handy:** Wer dran ist, sieht die Zünder als große Kacheln mit Farbe und Zeichen, die übrigen „Ada ist dran“. **TV:** Fass mit denselben Zündern, die Lunte sprüht bei jedem Druck.
- **Punkte:** Reihenfolge des Ausscheidens (1 bis Personenzahl).
- **Zero-Leak:** Der scharfe Zünder steht in `#live` und wird erst nach der Explosion gezeigt. Es gibt keinen Hinweis durch Ton oder Verzögerung.

### 2.7 Der perfekte Schnitt

- **Regel:** Teile die Figur mit einem Strich in zwei gleich große Hälften.
- **Ablauf:** 12 s, alle bekommen dieselbe unregelmäßige Form (20–40 Ecken, aus dem `Rng` erzeugt, überschneidungsfrei). Es zählt die Gerade durch Anfang und Ende des Strichs, verlängert über die ganze Form. Trifft sie die Form nicht, darf man neu ansetzen, sonst gilt der erste Strich. Danach zeigt der TV alle Schnitte nacheinander, je 1,2 s.
- **Handy:** Form bildschirmfüllend, die Gerade folgt dem Finger. Gesendet werden nur Anfang und Ende als ganze Zahlen 0–1000. **TV:** Form als Sandkuchen, darunter „fertig“ je Person.
- **Punkte:** Anteil der kleineren Hälfte in Promille (500 ist perfekt), ohne Schnitt 0.
- **Zero-Leak:** Eigene Linie und Prozentwert gehen erst in `mgReveal` hinaus, auch an den eigenen Platz. Vorher sieht man nur die selbst gezeichnete Linie.

## 3. Server, Protokoll, Bots und Ausfälle

### 3.1 Dateien

| Datei | Inhalt |
|---|---|
| `src/shared/party.ts` | Typen, alle Spielwerte, Graph (`nodes`, `next(node, tide)`, `distance(from, to, tide)`), Preise |
| `src/server/party/party.ts` | Zustandsautomat mit 50-ms-Takt, einziger Besitzer von Münzen und Positionen; `view(seat)` ist die einzige Stelle für Ansichten |
| `src/server/party/auto.ts` | `suggest(view, rng)`: Entscheidung auf dem Brett, genutzt von Autopilot **und** Bot |
| `src/server/party/games/*.ts` | sechs Minispiele, dazu `index.ts` |
| `src/server/bots/games/party.ts` | Bot-Adapter |
| `src/client/party/` | `PartyGame.tsx`, `Screen.tsx`, `Pad.tsx`, `Island.tsx` (2D-Karte), `Hud.tsx`, `motion.ts`, `cues.ts`, `sound.ts`, `clock.ts`, `games/`, `scene/`, `party.css` |

`Cast.ts` und `hunt/models.ts` bleiben unverändert. Nur `scene/` importiert `three`. `Rng`, `seeded` und `shuffle` kommen aus `src/server/tavern/rng.ts`. `clock.ts` baut auf `createClock` und `stampOf` aus `client/pinpoint/clock.ts` auf, mit eigenem Event.

### 3.2 Registrierung

- `protocol.ts`: `party?: PartyView` in `View`, `"party"` in `start`, Events `party` und `partySync`.
- `gameCatalog.ts`: Titel „Ebbe & Flut“, Kategorie `show`, 2–4 Personen, `supportsSpectators: true`, „ca. 6–17 Min.“ (bis zu den Minispielen in M2 „ca. 2–10 Min.“), Tags `3D`, `Brettspiel`, `Minispiele`. Dazu `allGameKinds`.
- `lobby.ts`: `Room`, `gameFields`, beide Zweige in `view()`, `start` (auch das Aufräumen bei allen anderen Spielen), `leave`, `dispatch`, `partySync`.
- `bots/types.ts`: `GameField` und `gameEvents`, **nicht** `tvFields`. `bots/registry.ts`: Adapter.
- `main.tsx`: Route und ID-Liste. `music.ts`: Tracks und `resolveMusic` (M2).

### 3.3 Zustandsautomat

```text
setup ─begin─▶ round ─▶ turn ─Wurf─▶ roll ─▶ move ─┬─ Abzweigung / Muschel / Shop ─▶ ask ─▶ move
                 ▲        ▲                        └─ Schritte verbraucht ─▶ field ─┬─▶ ask / duel ─▶ field
                 │        └──────────── nächster Platz ◀──────────────────────────────┘
                 │                                   │ alle waren dran
                 └─ tide (falls fällig) ◀─ mgReveal ◀─ mgPlay ◀─ mgIntro
                                              │ letzte Runde
                                              └─▶ awards ─▶ finished
```

| Phase | Dauer | Bei Ablauf |
|---|---|---|
| `round` | 1,8 s, erste Endspurt-Runde 3 s | weiter |
| `turn` | 12 s | Wurf ohne Gegenstand |
| `roll` | 1,3 s, Doppelfass 1,9 s | weiter |
| `move` | 300 ms je Feld | weiter |
| `ask` (Weg, Perle, Shop, Ziel, Zoll) | 8 s | `suggest` entscheidet |
| `duel` | 6 s Wahl, 2 s Auflösung | zufällige Wahl |
| `field` | 1,2 s, Klau und Ereignis 2 s | weiter |
| `tide` | 2,6 s | weiter |
| `awards` | 3 × 2,5 s | `finished` |

- Wer zweimal hintereinander eine Frist verstreichen lässt, hat ab dann nur noch 3 s, bis wieder eine eigene Eingabe kommt.
- Der Server berechnet den Weg bis zum nächsten Halt auf einmal und schickt ihn als `walk`. Die Clients spielen ihn ab, es gibt keine Ansicht je Feld.
- `step` steigt bei jedem Phasen- und Zugwechsel. Verdeckte Eingaben in `duel` und `mgPlay` ändern ihn nicht, sonst würden gleichzeitige Eingaben verworfen.
- Reihenfolge im Takt: Pause prüfen → Offline-Zeiten zählen → Spielzeit weiterzählen → Minispiel → Autopilot → Phasenende.
- `phase` enthält `"finished"`. `dispose()` stoppt den Takt, `leave` des Hosts wirkt in jeder Phase sofort.

### 3.4 Protokoll

```ts
party: (id: string, step: number, action: PartyAction) => void;
partySync: (id: string, reply: (now: number) => void) => void; // Spielzeit in ms

type PartyAction =
  | { type: "setup"; rounds?: 5 | 10 | 15; seats?: number[] }    // nur Host
  | { type: "begin" }                                            // nur Host
  | { type: "roll" }
  | { type: "item"; item: PartyItem; target?: number; value?: number }
  | { type: "path"; to: PartyNode }
  | { type: "pearl"; buy: boolean }
  | { type: "shop"; item?: PartyItem }                           // ohne item: weiter
  | { type: "steal"; target: number; loot: "coins" | "pearl" }
  | { type: "rival"; target: number }
  | { type: "toll"; value: 0 | 5 | 10 }
  | { type: "sign"; sign: "crab" | "net" | "gull" }
  | { type: "mg"; input: PartyInput; at?: number };

type PartyInput =
  | { type: "flag"; beat: number; side: "left" | "right" }
  | { type: "look"; round: number; dir: "up" | "down" | "left" | "right" }
  | { type: "down" | "up"; balloon: 0 | 1 }
  | { type: "stop" }
  | { type: "fuse"; round: number; pick: number }
  | { type: "cut"; x1: number; y1: number; x2: number; y2: number };
```

`PartyView` enthält für alle: `id`, `step`, `phase`, `role` (`tv`, `pad`, `watch`), `rounds`, `round`, `rush` (Endspurt), `tide`, `tideLeft`, `toll`, `pearl` (Feld), `seats[]` (Platz, Name, Figur, Feld, Münzen, Perlen, Gegenstände, Schild, Fluch, online, Autopilot), `order`, `active`, `ask` (Art, ohne Auswahl), `roll`, `walk`, `effect` (letztes Ergebnis für Banner und Ton), `mg`, `awards`, `clock`, `elapsed`, `paused`.

- Nur `me` ist persönlich: erlaubte Auswahl, eigene verdeckte Wahl, eigener Stand im Minispiel. Nur der Host bekommt im `setup` die `candidates`.
- `seat` kommt immer aus der Sitzung. `act` prüft `step`, Phase, Teilnahme, Besitz, Preis, Ziel und Wertebereich und ignoriert alles andere stillschweigend.
- `notify()` läuft nur bei sichtbaren Änderungen, nie im Takt.

### 3.5 Setup, Zuschauer, Revanche

- Der Start braucht zwei Verbundene, Bots zählen mit. Bis vier Personen setzt `useAutoSeats` alle Verbundenen, das Setup zeigt dann nur die Rundenzahl und „Los geht’s“.
- Ab fünf Personen wählt der Host vier Plätze. Die übrigen und alle späteren Beitritte sind Zuschauer mit rein öffentlicher Ansicht.
- „Nochmal“ übernimmt Rundenzahl und Plätze und startet sofort, wenn alle Mitspieler noch da sind und niemand sonst wartet. Andernfalls erscheint das Setup mit denselben Werten.

### 3.6 Zero-Leak

| Geheim | Liegt in | Öffentlich ab |
|---|---|---|
| Wahl im Duell und in „Gegen den Pfeil“ | `#picks` | Auflösung |
| Folge der Fahnen | `#plan` | jeweiliger Takt |
| Platzzeit des Ballons | `#limit` | Platzen oder letztes Loslassen |
| gedrückte Zeiten der Stoppuhr | `#marks` | `mgReveal` |
| scharfer Zünder | `#live` | Explosion |
| Schnitte | `#cuts` | `mgReveal` |

- Nichts davon steht in Ansichten, Logs oder Fehlermeldungen. Der eigene Platz sieht höchstens die eigene Eingabe.
- **Kein Umweg:** Bei der Stoppuhr geht auch die Tatsache einer Eingabe nur über `push(seat)`. Ergebnisse von Würfen und Ereignissen zieht der Server erst, wenn sie gezeigt werden.

### 3.7 Bot-Adapter

`TurnAdapter<PartyView, Memory>`, sieht nur `view(seat)`. Öffentliche Angaben wie Fahne, Zielzeit oder Beginn stehen in jeder Ansicht; das Handy blendet sie aus und verweist auf den TV. Der Bot braucht deshalb kein Fernsehbild.

**Brett** (`suggest`, 0,4–1,5 s Denkzeit):

- **Weg:** kürzere `distance` zur Muschel. Die Brücke zählt drei Felder extra, wenn danach keine 20 Münzen übrig wären.
- **Perle:** immer kaufen. Ab 30 Münzen am Klau-Stand eine Perle vom Führenden, sonst Münzen vom Reichsten ohne Schild.
- **Gegenstände:** Strudel ab 20 Münzen und Abstand über 6. Wunschfass, wenn die Muschel 1–6 Felder entfernt ist. Tausch, wenn ein Gegner mindestens 6 Felder näher steht. Fluch auf den Führenden. Schild, sobald keines aktiv ist. Sonst Doppelfass bei Abstand über 8.
- **Shop:** Strudel, wenn danach 20 Münzen bleiben, sonst Schild oder Doppelfass, solange 20 Münzen bleiben oder die Muschel weit weg ist.

**Minispiele:**

| Spiel | Verhalten |
|---|---|
| Fahnen | 350–650 ms Reaktion, 5 % Fehler, bei Finten 10 % |
| Pfeil | zufällige Richtung nach 0,6–2,2 s |
| Ballon | hält zufällig 3–8 s |
| Stoppuhr | Ziel mit Streuung 250 ms |
| Roulette | zufälliger freier Zünder nach 0,7–1,8 s |
| Schnitt | Gerade nahe am Schwerpunkt, Winkel zufällig, Versatz bis 6 % der Breite |

Alle Zahlen sind Startwerte. Bei `pace: "fast"` halbieren sich nur Denkzeiten, nie gemessene Zeiten.

### 3.8 Ausfälle

- **Host offline:** `paused: "tv"`, die Spielzeit steht, Eingaben werden ignoriert. Danach geht es an derselben Stelle weiter. Fällt die Pause in `mgIntro` oder `mgPlay`, beginnt dasselbe Minispiel neu mit frischen Werten, sonst wären Uhr und Takt unfair.
- **Aktiver Spieler offline:** 4 s Schonfrist, dann übernimmt der Autopilot (`auto: true`, am TV sichtbar) mit `suggest`. Bleibt der Platz offline, handelt er in den nächsten Zügen schon nach 1 s.
- **Offline im Minispiel:** Beim Roulette drückt der Autopilot. In den übrigen Spielen zählt eine fehlende Eingabe nach der jeweiligen Regel, alle haben eine feste Obergrenze.
- **Rückkehr:** Die nächste Ansicht enthält den vollen Stand samt offener Auswahl, der Autopilot endet sofort. `walk`, `roll` und Minispiel steigen über `elapsed` an der richtigen Stelle ein.
- Sind alle Handys getrennt, spielt der Autopilot die Partie zu Ende.

## 4. Fernseher, Ton und Handy

### 4.1 Szene

- `scene/scene.ts`, geladen über `useScene`, Schleife aus `three/loop.ts`, Schilder über `anchors.ts`. Alles prozedural, keine externen Dateien.
- **Licht:** `ACESFilmicToneMapping`, Belichtung etwa 1,1, warme Sonne, kühles Gegenlicht, Himmelslicht wie in `hunt/looks.ts`. Himmelskuppel mit weichen Wolken. Feldfarben, Platzfarben und Effekte mit `toneMapped: false`, sonst verblassen sie.
- **Insel:** zwei flache Inseln mit Sandrand und Rasen, `CanvasTexture`s für Sand, Rasen, Holz, Wasser und Felder, weiche Schattenflächen statt Schattenkarte.
- **Wahrzeichen:** Leuchtturm im Nordosten hinter `e5`/`e6`, Zollbrücke mit Zollhaus und Preisschild, Steg an `w0`, zwei Marktstände, Palmen und Felsen. Nichts Hohes steht südlich der Felder, dort würde es Figuren verdecken.
- **Perlmuschel:** 1,4 m breit, blassrosa mit perlmuttfarbenem Rand. Die Perle darin leuchtet weiß-türkis, darüber steht ein schmaler Lichtstrahl, damit man sie aus 3 m findet. Beim Umzug klappt sie zu, taucht ab und öffnet sich am neuen Platz.
- **Figuren:** `candidate(k, character, 0, true)` aus `Cast.ts`, Beine wie in `potato/scene/Figures.ts`, Größe 0,5, Ring in Platzfarbe. Stehen mehrere auf einem Feld, rücken sie auf vier feste Ecken.
- **Zahlenfass:** zehnseitiges Holzfass mit Messingreifen und den Zahlen 1–10. Es rollt neben die Figur, sie nimmt Anlauf und stößt es an, es dreht aus und die Zahl liegt oben. Dazu steht sie groß im HUD. Danach zählt eine Marke über dem Kopf die restlichen Schritte.

**Wasser:** Pegel −0,55 m bei Ebbe, −0,08 m bei Flut, Oberkante der Sandbank −0,25 m, Übergang 1,8 s. Bei Flut liegen die Sandbankfelder sichtbar, aber blass unter Wasser, ein Schild am Abzweig zeigt „Flut“. Wellen und Schaumrand laufen über die Zeit, nicht über den Spielstand.

### 4.2 Kamera

| Anlass | Bild |
|---|---|
| Grundbild, Abzweigung | ganze Insel, etwa 45° Neigung, 35° Bildwinkel |
| Zug | sanft zur aktiven Figur, etwa halber Abstand, folgt den Hüpfern |
| Perlenkauf, Umzug der Muschel | kurz nah heran, dann mit zum neuen Platz |
| Gezeitenwechsel | Schwenk auf Sandbank und Leuchtturm |

Alle Fahrten gedämpft, höchstens 1 s. Der Ausschnitt lässt die vier Karten in den Ecken frei.

### 4.3 HUD

```text
┌──────────────────────────────────────────────────────────────┐
│ [Ada    ●2 ◎14]   SONNEN-INSEL · RUNDE 4/10 · FLUT   [Ben  ] │
│ [▢ ▢ ▢        ]        noch 3 Runden · Zoll 5        [▢ ▢ ▢] │
│                                                              │
│                            (Insel)                           │
│                                                              │
│ [Cem BOT ●0 ◎9]                                      [Dana ] │
│ [▢ ▢ ▢        ]        ADA IST DRAN!                 [▢ ▢ ▢] │
│  ⚙ frei                                                      │
└──────────────────────────────────────────────────────────────┘
```

- Karten mit `Avatar`, Name, `<BotTag seat />`, Perlen, Münzen und drei Plätzen für Gegenstände, Rahmen in der Farbe aus `duel/Booths.tsx`. Die aktive Karte ist größer.
- **Unten links bleiben 72 × 72 px für `GameMenu` frei.** Beide unteren Karten sitzen deshalb 80 px über dem Rand, so bleibt das Bild symmetrisch.
- Banner unten in der Mitte: wer dran ist, was passiert ist („Ben klaut Ada 6 Münzen“). Schrift mindestens 28 px bei 1280 × 720.
- Im Minispiel tritt die Insel zurück, das Minispiel liegt als 2D-Ebene darüber. Die Szene bleibt geladen, zeichnet dann aber nicht. **[Annahme]**
- **Siegerehrung:** drei Bonus-Perlen nacheinander, dann Podest, dann erst „Nochmal“ und „Zur Spielauswahl“.

### 4.4 Lebenszyklus und Ersatz

- `release()` gibt Geometrien, Materialien, Texturen und Kontext frei, `track("party")` meldet an `window.__couch3d`. Nach dem Verlassen müssen dort 0 Geometrien und 0 Texturen stehen.
- **Ohne WebGL oder bei `webglcontextlost`:** `Island.tsx` zeigt dieselbe Insel als 2D-Karte mit `Avatar`-Köpfen. 3D und 2D lesen dieselben reinen Funktionen aus `motion.ts`.
- **`prefers-reduced-motion`:** keine Kamerafahrten, ruhiges Wasser, Figuren gleiten statt zu hüpfen, höchstens ein Viertel der Teilchen. Ballon und Fahnen laufen weiter, sonst wären sie nicht spielbar.
- Teilchen (Konfetti, Spritzer, Münzen) liegen in einem festen Vorrat, höchstens 200.

### 4.5 Ton (nur TV, ab M2)

`cues.ts` leitet alles rein aus zwei aufeinanderfolgenden Host-Ansichten ab, `sound.ts` spielt über `output(ctx)`. Stumm beim ersten Stand und 1 s nach dem Wiederverbinden, `dispose()` beim Verlassen.

| Anlass | Klang |
|---|---|
| Fass | hölzernes Rollen, dumpfer Stopp |
| Hüpfer | kurzer Ton, je Schritt etwas höher |
| Münzen plus / minus | helles Klingeln / fallendes Klimpern |
| Perlenkauf | eigene Fanfare aus vier aufsteigenden Glockentönen |
| Gezeiten | an- oder abschwellendes Rauschen |
| Klau, Schild, Fluch | Huschen, Gong, Blubbern |
| Minispiele | Takt, Ausscheiden, Platzen, Schnitt, Sieg |

**Musik:** zwei neue, selbst komponierte Tracks mit je 32 Schritten. `party` ist ein heiterer Insel-Track in F-Dur (112 bpm), im Endspurt `rush`. `party-mini` ist ein flotter Loop in g-Moll (138 bpm). In `mgPlay` von Ballon und Stoppuhr sowie in der Pause ist die Musik inaktiv.

### 4.6 Handy

| Lage | Anzeige |
|---|---|
| Am Zug | „WÜRFELN“ über die halbe Fläche, darunter bis zu drei Gegenstände |
| Gegenstand mit Ziel oder Zahl | Auswahl als große Kacheln, „Zurück“ |
| Abzweigung | zwei Flächen in Bildrichtung, mit Zoll und Abstand zur Perle |
| Perle, Shop, Klau, Zoll | Kacheln mit Preis; zu teure sind gesperrt und sagen warum |
| Wartend | eigener Bestand und kleine Inselkarte aus `Island.tsx` |
| Minispiel | nur die Eingabefläche, dazu ein Satz Regel im Intro |
| Zuschauer | öffentlicher Spielstand, Inselkarte, „Du schaust zu“ |
| Pause / offline | Hinweis, Eingaben gesperrt |

- Kein WebGL. `touch-action: none`, `user-select: none`, `svh`/`dvh`, `safe-area-inset`, kein Scrollen und Zoomen. Touchflächen mindestens 64 px hoch.
- Hochformat (390 × 844): Aktion unten in Daumennähe. Querformat (844 × 390): Bestand links, Aktion rechts.
- Statuswechsel über `aria-live`. Münzen, Perlen und Ergebnisse kommen immer vom Server.

## 5. Meilensteine und Prüfung

**M1 – spielbares Brett**
- Graph, Gezeiten samt Wegspülen, Brücke mit Zoll, Zustandsautomat ohne Minispiele, Fass, Blau/Rot/Muschelbank, Perlenkauf und Wanderung. `?`, `K`, `VS` und Shop zählen vorerst wie Blau.
- Bot-Adapter fürs Brett mit Registry, vollständige Registrierung (3.2 ohne Musik).
- 3D-Insel mit Figuren, Fass, Pegel in zwei Stufen und vier Karten, Handy im Hochformat. TV-Pause und `dispose()`.
- Prüfung: ausschließlich `npm run typecheck` (vorher einmal `npm ci` im neuen Worktree).

**M2 – vollständiger Inhalt**
- Sechs Gegenstände, Shop, Klau-Stand, Ereignisse, Duell, Endspurt, Bonus-Perlen.
- Minispiel-Engine mit allen sechs Spielen, Zero-Leak und Bot-Verhalten, `partySync`.
- `cues.ts`, `sound.ts`, beide Musik-Tracks.
- Prüfung: ausschließlich `npm run typecheck`.

**M3 – Feinschliff**
- Bewegter Wasserstand, Texturen, weiche Bodenschatten, Kamerafahrten, Konfetti und Spritzer.
- 2D-Ersatz, `prefers-reduced-motion`, Querformat, Zuschauer-Ansicht.
- Prüfung: ausschließlich `npm run typecheck`.

**M4 – Ausfälle und Tests**
- Schonfrist, Autopilot, Rückkehr in jeder Phase, Neustart des Minispiels nach einer TV-Pause.
- `tests/party.test.ts`, README (Regeln und tatsächlich ausgeführte Prüfungen), Absatz in `CLAUDE.md`.
- Prüfung einmalig am Ende:

```powershell
npm run typecheck
npm run build
node --test tests/party.test.ts tests/leave.test.ts tests/catalog.test.ts tests/music.test.ts tests/bots.test.ts
```

### 5.1 Verbindliche Testregeln

- **Kein** Headless-Browser-Skript (`scripts/party-browser.mjs` o. ä.).
- **Keine** Simulation über Hunderte Partien, keine Fuzz-Tests.
- **Genau eine** neue Testdatei `tests/party.test.ts` mit `node:test` und `t.mock.timers`, kein Vitest.
- `leave`, `catalog`, `music` und `bots` nur anfassen, soweit die Registrierung es verlangt. In `bots.test.ts` ist das eine Zeile in `cases` mit einer 5-Runden-Partie.
- Nach M1, M2 und M3 läuft nur `npm run typecheck`. Die volle Suite (`npm test`) gehört laut `AGENTS.md` einmal vor den Merge, nicht zu M4.
- Aussehen, Ton und Spielgefühl belegt kein Test. Das zeigt erst eine Partie an TV und Handy.

### 5.2 Inhalt von `tests/party.test.ts`

1. **Graph und Gezeiten:** 34 Felder, Verteilung aus 1.2, jedes Feld auf den Inseln von jedem anderen erreichbar. `w8 → e7` sind 6 Felder bei Ebbe und 15 bei Flut. Wegspülen, Zoll mit genug und zu wenig Münzen.
2. **Perlen und Gegenstände:** Kauf beim Überqueren und Landen, Wanderung nie auf denselben Platz, Wirkung aller sechs Gegenstände, Schild gegen Klau und Fluch, Grenze von drei Plätzen.
3. **Minispiele:** je Spiel eine Auswertung mit Gleichstand oder Nullrunde, Prämien, Flächenteilung einer bekannten Form.
4. **Zero-Leak:** direkte Prüfung der Ansichten von TV, eigenem Platz, Gegnern und Zuschauern vor und nach der Auflösung, für jede Zeile aus 3.6.
5. **Abschluss:** Endspurt verdoppelt, Bonus-Perlen mit Gleichstand und Höchstwert 0, Rangfolge.
6. **Bots und Ausfälle:** Der Adapter bekommt nur `view(seat)`. Fristablauf, Schonfrist, Autopilot, Rückkehr mit offener Auswahl, TV-Pause auf dem Brett und im Minispiel. Nach `dispose()` läuft kein Takt mehr.

## 6. Entschiedene Fragen (25.12.2026)

1. **Titel** ist „Ebbe & Flut“.
2. **Die Sandbank** führt nur nach Osten (1.1).
3. **Der Shop** öffnet schon beim Vorbeilaufen, höchstens 8 s (1.2).
