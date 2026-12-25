# Spec: „Heiße Kartoffel“ – Aufgabe lösen, weiterwerfen, nicht erwischt werden

Stand: 25.12.2026 · Status: Design-Fragen entschieden, M1 bis M4 umgesetzt, Optik danach überarbeitet, mit Bots im Browser durchgespielt, Ton und echte Handys noch offen · intern `kind: "potato"`, Raumfeld `room.potato`, Wurzelklasse `.potato`, CSS-Präfix `pt-`

Eine explosive Kartoffel fliegt von Figur zu Figur. Wer sie hält, löst am Handy eine kurze Aufgabe und wirft sie dann weiter. Wann sie explodiert, weiß nur der Server.
2–8 Personen, 3D am TV, reines 2D am Handy.

Technische Vorlagen sind „Augen auf!“ (100-ms-Takt, `step`, geheimer Zustand in `#`-Feldern) und Bumper Balls (Figuren mit Beinen, eine Runde direkt in den Endstand). Eigene Festlegungen sind mit **[Annahme]** markiert, Schätzwerte mit **[Schätzung]**.

**Nicht enthalten:** weitere Optionen am TV, Punkte über mehrere Partien, Power-ups, Reaktionen für Zuschauer, End-Awards.

## 1. Regeln und Ablauf

### 1.1 Setup (TV)

- Einzige Option ist der **Modus**:

| Modus | Regel | Dauer |
|---|---|---|
| `1 Runde` (Standard) | Eine Explosion. Wer die Kartoffel dann hat, verliert, alle anderen sind gerettet. | im Schnitt 33 s, höchstens 49 s |
| `K.O.` | Wen es erwischt, der scheidet aus. Weiter mit einer neuen Kartoffel, bis eine Person übrig ist. | im Schnitt 55 s zu dritt, 3:20 zu acht (höchstens 4:44) |

- „Los geht’s“ braucht zwei verbundene Mitspieler (Menschen oder Bots) und nimmt alle auf, die dann verbunden sind.
- Ein Raum fasst höchstens acht Mitspieler. Zuschauer sind deshalb nur Personen, die **nach** „Los geht’s“ beitreten. Sie sehen „Du bist bei der nächsten Partie dabei.“
- „Nochmal“ im Endstand startet mit demselben Modus sofort die nächste Partie, ohne Setup (Muster Bumper Balls in `lobby.ts`).

### 1.2 Zustandsautomat

```text
setup ─begin─▶ countdown ─▶ solve ─gelöst─▶ aim ─Ziel gewählt─▶ flight ─┬─ gelandet ─▶ solve (neuer Besitzer)
                  ▲           │              │                          │
                  │           └── Zündzeit abgelaufen ──┬───────────────┘ (erst bei der Landung)
                  │                                     ▼
                  └────── K.O., noch ≥ 2 übrig ◀── Explosion ──▶ sonst direkt finished
                            (Phase boom, 3,5 s)
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `countdown` | 3 s | „3… 2… 1…“. Der Startbesitzer steht fest und ist schon zu sehen, seine Aufgabe noch nicht. Die Zündzeit läuft noch nicht. |
| `solve` | offen | Der Besitzer löst seine Aufgabe. |
| `aim` | offen | Der Besitzer wählt ein Ziel. Entfällt, wenn es nur eines gibt. |
| `flight` | 400 ms | Die Kartoffel fliegt. Niemand kann etwas tun. |
| `boom` | 3,5 s | Nur im K.O. zwischen zwei Kartoffeln: Explosion, „Ada ist raus!“, wie viele noch drin sind. |
| `finished` | – | Explosion, danach blendet der TV die Endkarte ein (4.4). Es gibt keinen Zwischenbildschirm. |

- `solve` und `aim` haben bewusst kein eigenes Zeitlimit: Wer trödelt, riskiert die Explosion. Hängen kann die Runde nicht, weil die Zündzeit immer weiterläuft.
- **Startbesitzer:** zufällig (`Rng` aus `src/server/tavern/rng.ts`) unter den aktiven, gerade verbundenen Mitspielern, im K.O. bei jeder Kartoffel neu.
- `step` steigt bei jedem Phasenwechsel. Jede Aktion nennt den erwarteten `step`, Verspätetes läuft ins Leere.

### 1.3 Zündzeit

Die Zündzeit ist die Summe von vier Abschnitten, einer je Hitzestufe. Jeder Abschnitt wird **unabhängig** gezogen, alles in Ticks zu 100 ms:

| Stufe | Name | Dauer | Ziehung in Ticks |
|---|---|---|---|
| 0 | Warm | 6–13 s | `60 + int(71)` |
| 1 | Heiß | 5–11 s | `50 + int(61)` |
| 2 | Sehr heiß | 4–10 s | `40 + int(61)` |
| 3 | Kritisch | 2–12 s, im Schnitt 5,6 s | `20 + n`; `n` zählt Fehlversuche mit Chance 1/40, höchstens 100 |

Gesamt 17–46 s, im Mittel 30,1 s. Das ergibt etwa acht Würfe je Kartoffel **[Schätzung: 2,3 s Aufgabe, 0,9 s Zielen, 0,4 s Flug]**.
Im K.O. wird jeder Abschnitt mit 0,75 malgenommen und auf Ticks gerundet, im Mittel also 22,6 s. So warten Ausgeschiedene nicht zu lange. **[Annahme]**

**Warum niemand den Moment ausrechnen kann:**

- Lägen die Stufen bei festen Anteilen der Zündzeit (25/50/75 %), wäre sie nach dem ersten Stufenwechsel bekannt, und auch leichtes Rauschen ließe sie gut schätzen.
- Hier sagt ein Wechsel nur, dass der vorige Abschnitt vorbei ist. Über die folgenden Abschnitte verrät er nichts, auch nicht in Verbindung mit allen früheren.
- In Stufe 3 ist die Gefahr nach den ersten 2 s in jedem Tick gleich groß (2,5 %). Wer lange überlebt hat, weiß also nicht mehr als vorher. Erst an der Obergrenze von 12 s endet das, dort landen 8 % der Kartoffeln.
- Offen bleibt nur, was die Regeln jedem sagen: In den Stufen 0–2 und in den ersten 2 s von Stufe 3 (K.O.: 1,5 s) explodiert nichts. Diese Zeit brauchen Bild und Ton, damit „kritisch“ überhaupt ankommt.

Die Zündzeit zählt in `solve`, `aim` und `flight`. In `countdown`, `boom` und in der Pause steht sie.

### 1.4 Weitergabe und Explosion

1. Ziel ist jeder **andere aktive** Mitspieler, auch wer gerade geworfen hat oder getrennt ist.
2. **Wer geworfen hat, ist sicher.** Es zählt die Reihenfolge am Server: Nimmt er den Wurf an, bevor der Tick die Zündzeit beendet, ist der Werfer raus aus der Sache.
3. **Läuft die Zündzeit im Flug ab, explodiert die Kartoffel bei der Landung beim Empfänger.** In der Luft explodiert nie etwas. Der Flug dauert dabei genauso lange wie sonst, vorher ist also nichts zu merken.
4. Läuft die Zündzeit in `solve` oder `aim` ab, trifft es den Besitzer.
5. **Gibt es nur ein Ziel** (zu zweit oder im K.O. unter den letzten beiden), fliegt die Kartoffel mit der letzten richtigen Eingabe sofort los, ohne `aim`. K.O. zu zweit endet nach einer Explosion, läuft also wie `1 Runde` mit kürzerer Zündzeit.
6. Im K.O. bleiben Ausgeschiedene auf ihrem Platz im Kreis sitzen, bekommen keine Kartoffel mehr und sind kein Ziel.

### 1.5 Endstand

- `1 Runde`: „Erwischt: Ada!“ und „Alle anderen sind gerettet.“ Zu zweit: „Ben gewinnt!“
- `K.O.`: „Ben gewinnt!“ und die Rangliste nach umgekehrter Reihenfolge des Ausscheidens.
- Neben jedem Namen steht die Zahl der Würfe. Sie hat keinen Einfluss auf das Ergebnis.

### 1.6 Ausfälle

| Fall | Verhalten |
|---|---|
| TV getrennt | `paused: "tv"`: Zündzeit, Flug, Countdown und Aktionen ruhen. Nach der Rückkehr geht es ohne Vorlauf an derselben Stelle weiter, weil der Besitzer zum Lösen nur sein Handy braucht. |
| Kein Mitspieler verbunden | `paused: "players"`, wie oben. Bots zählen als verbunden. |
| Besitzer getrennt | Die Zündzeit läuft weiter, sonst wäre Trennen ein Trick. Nach 3 s am Stück offline übernimmt der **Autopilot**: Er braucht 4 s und wirft dann auf ein zufälliges aktives Ziel, möglichst ein verbundenes. |
| Wer schon länger als 3 s offline ist, fängt | Autopilot sofort, also Wurf nach 4 s |
| Besitzer kommt zurück | Autopilot endet sofort. Aufgabe, Fortschritt und Zielwahl stehen wie zuvor auf dem Handy. |
| Neuer Spieler mitten in der Partie | schaut zu |
| Host wählt „Spiel beenden“ | `leave` → `dispose()`, sofort zurück zur Spielauswahl |

`paused` und der Autopilot werden aus den Verbindungen abgeleitet. Gezählt wird nur je Platz, wie lange er am Stück getrennt ist, und wie lange der Autopilot schon arbeitet.
Der Autopilot steckt im Spiel und gilt für getrennte Menschen. Bots spielen dagegen über ihren Adapter (3.5).

## 2. Die sechs Mikro-Aufgaben

### 2.1 Gemeinsame Regeln

- Bei jeder Landung und nach dem Countdown zieht der Server eine Aufgabe. Den Typ, den dieselbe Person zuletzt hatte, lässt er aus.
- `makeTask(rng, kind)` erzeugt Aufgabe und Lösung, `check(task, done, input)` ist die einzige Wertung und liefert `hit`, `miss` oder `void` (unklar oder ungültig, ohne Folgen). Beide sind rein und stehen in `src/server/potato/tasks.ts`.
- Fortschritt ist `done` von `total` und steht in `doing` (3.3). Jede Eingabe nennt in `at` den Schritt, für den sie gedacht ist. Ein doppelter Tipp trifft dadurch nie versehentlich den nächsten Schritt.
- **Fehler:** `misses` steigt, der Server ignoriert 400 ms lang Eingaben, das Handy blitzt kurz rot und schüttelt sich. Bei `prefers-reduced-motion` bleibt nur der rote Rahmen.

```ts
export type PotatoTask =
  | { kind: "color"; want: ColorId; tiles: ColorId[] }
  | { kind: "math"; text: string; options: number[] }
  | { kind: "swipe"; want: Dir[] }
  | { kind: "order"; want: SymbolId[]; keys: SymbolId[] }
  | { kind: "bar"; from: number; to: number }
  | { kind: "item"; want: ItemId; tiles: ItemId[] };
```

`PotatoTask` ist das, was das Handy des Besitzers bekommt. Die Rechenlösung steht nur in der Server-Fassung der Aufgabe. Bei den übrigen Aufgaben ist die Lösung für den Besitzer ohnehin zu sehen.

### 2.2 Die Aufgaben

| | Inhalt | `total` | Eingabe | Nach einem Fehler |
|---|---|---|---|---|
| `color` Farbe antippen | 4–6 Kacheln, eine gesucht | 1 | `tap` mit Kachelindex | gleiche Aufgabe |
| `math` Kopfrechnen | drei Aufgaben nacheinander, je 4 Antworten | 3 | `tap` mit Antwortindex | neue Rechnung, Fortschritt bleibt |
| `swipe` Wischen | eine Richtung oder zwei nacheinander | 1–2 | `swipe` mit `dx`, `dy` | zurück zur ersten Richtung |
| `order` Reihenfolge | 3–4 Symbole auf 6 Tasten | 3–4 | `tap` mit Tastenindex | zurück zum ersten Symbol, Tasten bleiben |
| `bar` Balken stoppen | Marker trifft grüne Zone | 1 | `stop` mit `t` | Marker läuft weiter |
| `item` Gegenstand finden | 6 oder 9 Bilder, eines stimmt | 1 | `tap` mit Bildindex | gleiche Aufgabe |

**1. `color`** – Acht Farben mit festem Symbol: Rot ●, Blau ■, Gelb ▲, Grün ◆, Lila ★, Orange ✚, Rosa ♥, Braun ⬢.
Oben steht „Tippe auf **Grün ◆**“ in neutraler Schrift, jede Kachel trägt ihr Symbol (als SVG). Rot und Orange sowie Rosa und Lila kommen nie zusammen vor, für sechs Kacheln reicht das genau.

**2. `math`** – `a + b` mit beiden Zahlen 2–12 und Ergebnis bis 20, oder `a − b` mit `a` 5–20, `b` 2–12 und Ergebnis ab 1. Falsche Antworten liegen um 1, 2, 3 oder 10 daneben, sind nie negativ und immer verschieden.
Das Handy bekommt immer nur die aktuelle Rechnung, dazu „2/3“ als drei Punkte. Eine neue Rechnung nach einem Fehler macht Durchprobieren teurer als Rechnen.

**3. `swipe`** – Großer Pfeil auf einer Fläche, die fast den ganzen Bildschirm füllt. Bei zwei Richtungen stehen beide Pfeile da, der aktuelle groß. Zwei gleiche Richtungen nacheinander kommen nicht vor.
`swipeDir(dx, dy)` in `src/shared/potato.ts` gilt für Handy und Server: mindestens 48 CSS-Pixel Weg, höchstens 30° neben der Achse. Zu kurz oder zu schräg ist **kein Fehler**, das Handy sendet nichts und zeigt „Deutlicher wischen“.
Gesendet wird beim Loslassen oder schon ab 96 Pixel Weg, je Berührung einmal. Der Server prüft Zahlen auf Endlichkeit und Grenzen.

**4. `order`** – Pool aus acht Symbolen: Blitz, Mond, Sonne, Wolke, Herz, Stern, Tropfen, Blatt. Die gesuchte Folge steht oben und hakt sich ab, ohne Wiederholung eines Symbols. Darunter sechs gemischte Tasten (3 × 2), die übrigen sind Ablenkung.

**5. `bar`** – Der Marker läuft gleichmäßig hin und her, 1,1 s je Richtung, Start links. `barAt(t)` in `src/shared/potato.ts` liefert seine Lage 0–1 für Anzeige und Wertung.
Die Zone ist 0,24 breit (264 ms) und beginnt zwischen 0,25 und 0,72. Gewertet wird mit 0,04 Puffer auf jeder Seite (je 44 ms).

*Ausgleich der WLAN-Latenz:* Das Handy schickt den Zeitpunkt `t`, den es beim Tippen angezeigt hat (ms seit Beginn von `solve`). Der Server vergleicht mit seiner eigenen Zeit `now` und klemmt `t` auf `now − 400 … now + 50`. Damit zählt, was die Person gesehen hat.
Wer das ausnutzt, gewinnt höchstens 400 ms, das ist unter Leuten auf einer Couch vertretbar. `now` ist genauer als der Takt: Spielzeit plus `performance.now()` seit dem letzten Tick.

**6. `item`** – 24 eigene SVG-Bilder, flach, zwei bis vier Farben, dunkle Kontur, auch bei 90 px sofort zu erkennen:
Regenschirm, Gitarre, Rakete, Schlüssel, Banane, Fahrrad, Brille, Kaktus, Anker, Trommel, Leiter, Schere, Teekanne, Schneemann, Heißluftballon, Fliegenpilz, Wecker, Segelboot, Zylinder, Kamera, Hammer, Donut, Zahnbürste, Eistüte.
„Finde: **Regenschirm**“ und ein volles Raster aus 6 (2 × 3) oder 9 (3 × 3) verschiedenen Bildern. Ähnliche Paare sind schon durch die Auswahl vermieden.

### 2.3 Touch-Layout

```text
Hochformat 390 × 844                       Querformat 844 × 390
┌──────────────────┐ ┌──────────────────┐  ┌────────────────────────────────┐
│ 🥔 DU HAST SIE!  │ │ Wohin damit?     │  │ Tippe auf  │ ┌────┐┌────┐┌────┐│
│ Tippe auf Grün ◆ │ │ ┌──────┐┌──────┐ │  │ Grün ◆     │ │ ●  ││ ◆  ││ ▲  ││
│ ┌──────┐┌──────┐ │ │ │ Ben  ││ Cem  │ │  │            │ └────┘└────┘└────┘│
│ │  ●   ││  ◆   │ │ │ └──────┘└──────┘ │  │ ● ○ ○      │ ┌────┐┌────┐┌────┐│
│ └──────┘└──────┘ │ │ ┌──────┐┌──────┐ │  │            │ │ ■  ││ ★  ││ ⬢  ││
│ ┌──────┐┌──────┐ │ │ │ Dana ││ Emil │ │  │            │ └────┘└────┘└────┘│
│ │  ▲   ││  ■   │ │ │ └──────┘└──────┘ │  └────────────────────────────────┘
│ └──────┘└──────┘ │ └──────────────────┘
└──────────────────┘    aim
```

- Anweisung oben (Hochformat) oder links (Querformat, ein Drittel), Eingabe füllt den Rest. Raster aus `grid` mit `1fr`, nie scrollend, Kacheln mindestens 64 × 64 px.
- `100dvh`, `touch-action: none`, `user-select: none`, `env(safe-area-inset-*)`, Kontextmenü unterdrückt. Keine Aufgabe öffnet die Bildschirmtastatur.
- `onPointerDown` plus `onClick` mit `detail === 0`. Bei `swipe` alternativ die Pfeiltasten.
- Wechselt der Bildschirm zu `solve` oder `aim`, sind Eingaben 250 ms gesperrt. So wirft der letzte Tipp der Aufgabe nicht aus Versehen auf jemanden.

## 3. Server, Protokoll und Bots

### 3.1 Dateien

```text
src/shared/potato.ts                  Typen, Konstanten, Farben, Symbole, Gegenstände, swipeDir, barAt
src/server/potato/potato.ts           Klasse Potato: 100-ms-Takt, act(), view(seat), dispose()
src/server/potato/fuse.ts             makeFuse(rng, mode) und heatAt(fuse, ticks), beide rein
src/server/potato/tasks.ts            nextKind, makeTask, totalOf, check, projectTask
src/server/bots/games/potato.ts       Bot-Adapter
src/client/potato/PotatoGame.tsx      Weiche TV/Handy
src/client/potato/Screen.tsx          TV: Setup, HUD, Endkarte
src/client/potato/Stage.tsx           Canvas mit useScene, Namensschilder, 2D-Ersatz
src/client/potato/Plan.tsx            2D-Ersatz ohne WebGL (M3)
src/client/potato/motion.ts           reine Funktionen: Plätze im Kreis, Wurfbogen, Ablauf der Explosion
src/client/potato/bits.ts             Teilchenvorrat für 3D-Bühne und 2D-Ersatz, ohne three
src/client/potato/scene/              scene.ts, Figures.ts, Potato3d.ts, Set.ts, Fx.ts – nur hier wird three importiert
src/client/potato/Pad.tsx             Handy: Warten, Zielen, Endstand, Zuschauer
src/client/potato/Tasks.tsx           die sechs Aufgaben
src/client/potato/icons.tsx           Farbsymbole, Folgesymbole, Pfeile
src/client/potato/items.tsx           24 Gegenstände
src/client/potato/parts.tsx           Hitzeanzeige, Platzfarbe, Schlagzeile des Endstands
src/client/potato/sound.ts, potato.css
tests/potato.test.ts
```

**Unverändert benutzt:** `studio/Cast.ts`, `hunt/models.ts` (`kit`, `texture`), `three/` (`useScene`, `startLoop`, `release`, `track`, `project`, `place`), `show/parts.tsx` (`Setup`, `Encore`, `PadHead`, `Wait`, `Lost`), `Avatar`, `BotTag`, `colors` aus `duel/Booths.tsx`, `createClock` aus `eyes/clock.ts`.

**Abweichung vom Auftrag:** `useAutoSeats.ts` bleibt außen vor. Der Hook verteilt Sitze, wenn mehr Leute da sein können als Plätze. Hier passen immer alle acht an den Start, und `begin` nimmt wie bei Bumper Balls alle Verbundenen auf.

### 3.2 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.potato`, `"potato"` in `start`, Event `potato(id, step, action)` |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, Aufräumen in `lobby`, im allgemeinen Startteil und in `leave`, eigener Startzweig mit sofortigem `begin` bei „Nochmal“ |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter. Nicht in `tvFields`. |
| `src/shared/gameCatalog.ts` | Eintrag nach `ice` und in `allGameKinds`: „Heiße Kartoffel“, `show`, 2–8, „1–4 Min.“, Tags `3D`, `Tempo`, `Minispiele`, Akzent `#ff8a4c` |
| `src/client/main.tsx` | Routing und `gameId`-Kette. Der Hinweis „alle anderen Spiele ab zwei“ stimmt schon. |
| `src/client/music.ts` | Track `potato` und Zweig in `resolveMusic` (M2) |
| `tests/leave.test.ts`, `bots.test.ts` | Einträge zusammen mit der Registrierung (M1), `music.test.ts` mit dem Track (M2). `catalog.test.ts` leitet alles aus dem Katalog ab. |

### 3.3 Aktionen und Ansicht

```ts
export type PotatoMode = "single" | "ko";
export type PotatoAction =
  | { type: "setup"; mode: PotatoMode } | { type: "begin" }        // nur Host, nur setup
  | { type: "tap"; at: number; pick: number }                      // color, math, order, item
  | { type: "swipe"; at: number; dx: number; dy: number }
  | { type: "stop"; t: number }                                    // bar
  | { type: "throw"; to: number };                                 // aim

export type PotatoView = {
  id: string; step: number; mode: PotatoMode;
  phase: "setup" | "countdown" | "solve" | "aim" | "flight" | "boom" | "finished";
  paused?: "tv" | "players";
  elapsed: number;                          // Spielzeit seit Beginn der Phase in ms
  heat: 0 | 1 | 2 | 3;                      // bleibt in boom und finished auf dem letzten Stand
  holder?: number;                          // countdown, solve, aim; in boom und finished: wen es erwischt hat
  flight?: { from: number; to: number };
  doing?: { kind: TaskKind; done: number; total: number; misses: number }; // solve, öffentlich
  auto?: true;                              // Autopilot ist am Zug
  seats: { seat: number; name: string; character: number; online: boolean; throws: number }[];
  guests: number;                           // Anzahl der Zuschauer
  out: number[];                            // Ausgeschiedene in dieser Reihenfolge
  me?: { task?: PotatoTask; targets?: number[] }; // eigenes Handy; fehlt bei Zuschauern
};
```

- `me.task` steht nur beim Besitzer in `solve`, `me.targets` nur beim Besitzer in `aim`.
- `seat` kommt immer aus der Sitzung. `act` prüft `step`, Phase, Besitzer, `at`, Sperre und Wertebereiche und ignoriert alles andere stillschweigend.
- `notify()` läuft nur bei sichtbaren Änderungen: Phase, Hitzestufe, Countdown-Zahl, Fortschritt, Fehler, Modus, Autopilot, Pause. Es gibt keine Ansicht pro Takt.
- `elapsed` lässt nach dem Neuladen Marker, Flug und `boom` an der richtigen Stelle einsteigen. In `finished` läuft kein Takt mehr, dort bleibt es bei 0.

**Reihenfolge im Takt:** Pause prüfen → Offline-Zeiten zählen → Zündzeit und `elapsed` weiterzählen → Landung → Explosion → Autopilot → Phasenende. So ist jeder Grenzfall aus 1.4 eindeutig.

### 3.4 Zero-Leak-Grenze

- Die Abschnitte und der Stand der Zündzeit stehen nur im privaten Feld `#fuse`. `heatAt` ist die einzige Stelle, an der daraus etwas nach außen geht, und liefert nur die Stufe.
- Nichts davon steht in Ansichten, Logs oder Fehlermeldungen, auch nicht nach der Explosion.
- **Kein Umweg:** Ist die Zündzeit im Flug schon abgelaufen, ändert sich bis zur Landung keine Ansicht. Tickgeräusch, Rauch und Musik hängen am TV allein von `heat` ab.
- Die Aufgabe selbst geht nur an den Besitzer. Alle anderen sehen Typ und Fortschritt.
- **Beweis im Test:** Zwei Partien mit gleichem Zufall und gleichen Eingaben, aber verschiedenem letztem Abschnitt liefern bis zur Explosion für TV, Besitzer, Wartende und Zuschauer dieselben Ansichten (ohne `id`).

### 3.5 Bot-Adapter

`TurnAdapter<PotatoView, { from?: number }>`, sieht nur `view(seat)`. Der Schlüssel ist `step/done/misses`, nach jedem Schritt oder Fehler beginnt also eine neue Denkzeit.

| Aufgabe | Zeit je Eingabe (normal) | Fehlerquote |
|---|---|---|
| `color` | 1,1–2,2 s | 6 % |
| `math` | 1,3–2,6 s | 10 % |
| `swipe` | 0,7–1,3 s | 5 % |
| `order` | erste 1,2–2,0 s, danach 0,5–0,9 s | 6 % |
| `bar` | wartet auf den nächsten Durchgang des Markers, ± 220 ms gestreut | ergibt sich aus der Streuung |
| `item` | 1,4–3,0 s | 8 % |
| `aim` | 0,5–1,3 s | – |

- Bei `pace: "fast"` halbieren sich die Zeiten, außer bei `bar`. Nach einem Fehler sind es mindestens 600 ms, damit die Sperre vorbei ist. Alle Zahlen sind Startwerte.
- **Ziel:** in einem von drei Fällen zurück an die Person, von der die Kartoffel kam, sonst zufällig unter den verbundenen Zielen.
- Der Bot rechnet und wählt nur aus `me.task`. Die Zündzeit kennt er so wenig wie alle anderen.

## 4. Fernseher, Ton und Handy

### 4.1 Bühne und Figuren

```text
┌──────────────────────────────────────────────────────────────┐
│ K.O. · Kartoffel 2                       Noch 4 im Spiel     │
│                     [Cem BOT]                                │
│          [Ben]         🧍          [Dana]                    │
│            🧍     ·  ·  🥔 ·  ·      🧍                       │
│                 ·              ·                             │
│              🧍                  🧍                           │
│            [Ada]               [Emil]                        │
│                                                              │
│  ⚙ frei      ADA HAT SIE!  rechnet 2/3        ▮▮▮▯ SEHR HEISS │
└──────────────────────────────────────────────────────────────┘
```

- Runde Zirkusbühne in einem Garten: Dielen mit rot-weißem Rand, Teppich mit Sonnenstrahlen und Kartoffel-Medaillon, dazu gemähter Rasen, Lattenzaun, Hecke, Blumen, Strohballen, Kartoffelkisten und Wimpel mit Lichterkette. Dahinter (`scene/Garden.ts`) Publikum aus Kartoffeln mit Partyhüten, zwei gestreifte Zelte, Sonnenblumen, Kürbisse, Luftballons und Schmetterlinge. Das Publikum zeigt die Miene der Hitzestufe und jubelt nach dem Knall. Bei dieser Neigung ist kein Himmel zu sehen, der Rasen füllt den Hintergrund. Alles prozedural, keine externen Dateien.
- Renderer mit `ACESFilmicToneMapping`, Belichtung etwa 1,15, warmes Hauptlicht, weiches Himmelslicht, kühles Randlicht. Leuchtende Effekte und Platzfarben mit `toneMapped: false`, sonst verblassen sie.
- Das Hauptlicht wirft echte Schatten (eine Schattenkarte, 1024 px). Weiche Flächen am Boden kommen dazu, damit alles steht; die der Kartoffel wird mit der Höhe größer und blasser.
- **Kamera:** 35° Neigung, fester Ausschnitt um den ganzen Kreis, leichtes Folgen zur Kartoffel (höchstens 0,4 m).
- **Kreis:** Ellipse 4,4 × 2,6 m, Winkel `(i + 0,5) · 360° / n` ab vorn. An den Seiten stehen die Vorderen etwas weiter außen und die Hinteren weiter innen, damit kein Schild ein Gesicht verdeckt. Zu zweit stehen sich beide links und rechts gegenüber. Die Plätze bleiben die ganze Partie über fest.
- **Figuren:** `candidate(k, character, 0, true)` aus `Cast.ts`. In dieser Form hat die Figur keine Beine, `Figures.ts` ergänzt sie wie `ice/scene/Figures.ts`. Dazu ein Bodenring in Platzfarbe.
- **Blick:** Grundrichtung ist die Kamera, von dort dreht sich jede Figur höchstens 50° zur Kartoffel. So bleiben auch die vorderen Gesichter sichtbar.
- **Namen:** DOM-Schilder über `project`/`place` mit Platzfarbe, `<BotTag seat />` und „getrennt“. Bei Ausgeschiedenen blassen sie ab, hinter der Endkarte verschwinden sie.

**Wurf (400 ms):** Parabel von Hand zu Hand, 2,2 m hoch, mit zwei Drehungen und kurzer Leuchtspur. Ein dünner Bogen zeigt das Ziel ab dem Abwurf. Der Werfer hüpft und schwingt die Arme, der Empfänger streckt sie aus und federt beim Fangen nach.
Kommt die Landung wegen des Takts etwas später, wartet die Kartoffel in den Händen. Der Bogen selbst läuft immer gleich schnell.

### 4.2 Hitzestufen und Explosion

| Stufe | Kartoffel | Rauch und Funken | Figur und Licht |
|---|---|---|---|
| 0 Warm | braun, wippt leicht | – | hält sie locker |
| 1 Heiß | Orange-Schimmer | helle Wölkchen, 3 je Sekunde | wirft sie von Hand zu Hand |
| 2 Sehr heiß | orange, wackelt deutlich | dichter grauer Rauch, 10 je Sekunde, ab und zu Funken | tritt von einem Bein aufs andere |
| 3 Kritisch | rot (`emissive`), pulsiert, zittert | dunkler Rauch, Funkenregen | rotes Punktlicht auf der Figur, hektisches Zappeln |

- **Gesicht:** Die Kartoffel lächelt bei „Warm“, wird bei „Heiß“ unsicher, beißt bei „Sehr heiß“ die Zähne zusammen und schreit bei „Kritisch“. `face.ts` hält Umriss und Mienen als Pfade; 3D-Bühne, 2D-Ersatz und Handy zeichnen alle daraus.
- **Licht:** Mit jeder Stufe wird es vom Nachmittag zum glühenden Abend, die Lichterkette geht an, der Bildrand glüht. Auch das hängt nur an der Stufe. Nach dem Knall ist es sofort wieder Tag.
- Das rote Pulsieren bleibt unter 2,5 Hz und ist weich, es blitzt nie. Tempo und Stärke hängen nur von der Stufe ab, nie von der verstrichenen Zeit.
- **Explosion (2,4 s):** Comic-Stern mit „BUMM!“, Druckwelle am Boden, Lichtschein, kurzer heller Feuerball, 18 kleine Rauchballen, die erst dicht sind und sich dann zusammenziehen, Kartoffelstücke mit Schwerkraft, Kamerawackeln 0,5 s. Die Figur fällt um, setzt sich berußt wieder auf und blinzelt. Unter ihr bleibt ein Rußfleck. Die anderen ducken sich und jubeln dann, im Endstand regnet Konfetti auf sie.
- Im K.O. bleibt die Figur grau und berußt sitzen, ihr Ring ist farblos.
- Teilchen liegen in einem festen Vorrat (`InstancedMesh`, höchstens 160). Im Betrieb wird nichts neu angelegt.

### 4.3 Lebenszyklus, Ersatz und weniger Bewegung

- `useScene` lädt `scene/scene.ts` per `import()`, das Setup lädt schon vor. Beim Verlassen stoppt die Schleife, entfernt die Schilder und ruft `release()` für Geometrien, Materialien, Texturen und Kontext.
- **Ohne WebGL oder bei `webglcontextlost`:** `Plan.tsx` zeigt denselben Kreis mit `Avatar`-Köpfen, darüber zeichnet ein 2D-Canvas Kartoffel, Bogen, Rauch und Explosion. Beide lesen `motion.ts`.
- **`prefers-reduced-motion`:** kein Kamerawackeln, kein Zittern und Pulsieren, höchstens ein Viertel der Teilchen. Die Kartoffel gleitet ohne Drehung, die Explosion ist ein Standbild mit Überblendung. Der Marker beim Balken läuft weiter, sonst wäre die Aufgabe nicht spielbar.

### 4.4 HUD und Endkarte

- Unten mittig groß: „ADA HAT SIE!“ mit Platzfarbe und Tätigkeit („rechnet 2/3“, „zielt …“, „Autopilot übernimmt“). Unten rechts die Hitze mit vier Balken **und** Wort. Schrift mindestens 28 px bei 1280 × 720, lesbar aus 3 m.
- Oben Modus und im K.O. „Noch 4 im Spiel“, im Countdown die große Zahl.
- Unten links bleiben 72 × 72 px für das Zahnrad frei.
- **Endkarte:** erscheint 2,6 s nach Beginn von `finished`, erst dann gibt es „Nochmal“ (groß) und „Zur Spielauswahl“. Nach dem Neuladen steht die Karte sofort da, ohne die Explosion zu wiederholen (Muster `watched` in `ice/Screen.tsx`).

### 4.5 Ton (nur TV, ab M2)

- `sound.ts` leitet alles aus Übergängen der Host-Ansicht ab und spielt über `output(ctx)`. Stumm beim ersten Stand und 1 s nach dem Wiederverbinden, `dispose()` beim Verlassen.

| Anlass | Klang |
|---|---|
| `flight` beginnt / endet | Zischen mit steigender Tonhöhe / weiches Plopp |
| Hitzestufe | Ticken mit 1,5 / 2,5 / 4 / 7 Schlägen je Sekunde, ab Stufe 1 leises Brutzeln, je Stufe lauter |
| Fortschritt / Fehler | kurzer Klick / dumpfer Ton |
| Explosion | tiefer Schlag, Rauschen, kleine Pause |
| `finished` | `K.O.` und zu zweit: Fanfare. `1 Runde` ab drei Personen: erleichterter Dreiklang |

- Das Ticken läuft in `solve`, `aim` und `flight` durch und verstummt in der Pause. Innerhalb einer Stufe wird es nicht schneller, sonst klänge es wie ein Countdown.
- **Musik:** Track `potato`, treibende Polka in e-Moll, `bpm` 122, `calmBpm` 104, `rushBpm` 146. Setup, `boom` und Endstand `calm`, Countdown und Stufe 0–1 `normal`, Stufe 2–3 `rush`, in der Pause inaktiv. Die Musik-Engine selbst bleibt unverändert, ihre drei Stufen genügen.

### 4.6 Handy

| Lage | Anzeige |
|---|---|
| Wartend | „Ada hat die Kartoffel“ mit `Avatar`, Hitze als Farbe, Balken und Wort, darunter „Halt dich bereit!“ |
| Kartoffel fliegt zu mir | „FANG!“ über den ganzen Bildschirm, `navigator.vibrate(60)` |
| Besitzer | sofort die Aufgabe (2.3), schmaler Hitzestreifen am oberen Rand, dann Zielwahl |
| Erwischt | „BUMM!“, `navigator.vibrate([80, 60, 200])` |
| Ausgeschieden | „Du bist raus · Platz 4“, danach wie wartend ohne „Halt dich bereit“ |
| Zuschauer | wie wartend, dazu „Du bist bei der nächsten Partie dabei.“ |
| Pause / offline | „Pause – der Fernseher ist getrennt“ / „Verbindung unterbrochen“, Eingaben gesperrt |

- Vibration nur, wenn der Browser sie anbietet. Safari auf dem iPhone tut das nicht, dort trägt der volle Farbwechsel das Signal.
- Statuswechsel laufen über `aria-live`. Fortschritt und Fehler kommen nur vom Server.

## 5. Meilensteine und Prüfung

**M1 – spielbarer Durchstich**
- Engine mit Zündzeit, allen Phasen für `1 Runde`, Zero-Leak-Ansichten, TV-Pause und `dispose()`.
- Aufgaben `color`, `math` und `bar`: ein Tipp, mehrere Schritte und Zeitmessung.
- Bot-Adapter samt Registry, vollständige Registrierung (3.2), Einträge in `leave.test.ts` und `bots.test.ts`.
- 3D-Basisbühne mit Figuren im Kreis, Wurfbogen und einfacher Explosion, HUD, Endkarte, Handy im Hochformat. Ohne WebGL steht vorerst nur ein Hinweis.
- Prüfung: ausschließlich `npm run typecheck` (vorher einmal `npm ci` im neuen Worktree).

**M2 – vollständiger Inhalt**
- `swipe`, `order`, `item` mit allen 24 Bildern, Bot-Zeiten dafür.
- K.O.-Modus mit `boom`, Rangliste und Moduswahl im Setup. Der Katalog nennt ab dann „1–4 Min.“, bis dahin „unter 1 Min.“
- Alle vier Hitzestufen an TV und Handy, `sound.ts`, Musik-Track, Eintrag in `music.test.ts`.
- Prüfung: ausschließlich `npm run typecheck`.

**M3 – Feinschliff**
- Rauch, Funken, Glühen, Explosion und Kamerawackeln nach 4.2, Posen der Figuren.
- `Plan.tsx`, `prefers-reduced-motion`, Hoch- und Querformat, Zuschauer-Ansicht.
- Prüfung: ausschließlich `npm run typecheck`.

**M4 – Ausfälle und Tests**
- Schonfrist, Autopilot, Wiederverbinden, beide Pausen, Grenzfälle aus 1.4 und 1.6.
- `tests/potato.test.ts`, README (Regeln und tatsächlich ausgeführte Prüfungen), Absatz in `CLAUDE.md`.
- Prüfung einmalig am Ende:

```powershell
npm run typecheck
npm run build
node --test tests/potato.test.ts tests/leave.test.ts tests/bots.test.ts tests/music.test.ts tests/catalog.test.ts
```

### 5.1 Verbindliche Testregeln

- **Kein** Headless-Browser-Skript (`scripts/potato-browser.mjs` o. ä.).
- **Keine** Massensimulation, keine Fuzz-Tests.
- **Genau eine** neue Testdatei `tests/potato.test.ts` mit `node:test` und `t.mock.timers`, kein Vitest.
- Zentrale Tests nur anfassen, soweit die Registrierung es verlangt. Die vorhandenen Bot-Durchläufe in `bots.test.ts` bekommen dafür eine Zeile.
- Nach M1, M2 und M3 läuft nur `npm run typecheck`. Die volle Suite (`npm test`) gehört laut `AGENTS.md` einmal vor den Merge, nicht zu M4.
- Aussehen, Ton und Spielgefühl belegt kein Test. Das zeigt erst eine Partie an TV und Handy.

### 5.2 Inhalt von `tests/potato.test.ts`

1. **Zündzeit:** 200 gezogene Zündzeiten je Modus liegen abschnittsweise in den Grenzen, streuen und folgen dem Seed. `heatAt` wechselt genau an den Abschnittsgrenzen.
2. **Zero-Leak:** erlaubte Feldlisten je Rolle und Phase, dazu der Vergleich zweier Partien aus 3.4, auch mit abgelaufener Zündzeit im Flug.
3. **Aufgaben:** alle sechs Typen mit je vier Seeds: genau eine richtige Antwort, keine doppelten Kacheln, verbotene Farbpaare, Rechenlösung nicht in der Ansicht. Dazu `check` mit richtig, falsch, unklar und ungültig, Schritt-Reset, 400-ms-Sperre, `swipeDir`-Grenzen und das Zeitfenster beim Balken. Kein Typ zweimal hintereinander bei derselben Person.
4. **Weitergabe:** ungültige Ziele, fremde und veraltete Aktionen, Explosion beim Halten, beim Zielen und bei der Landung, Duell. `1 Runde` geht direkt nach `finished`, K.O. läuft bis zu einer Person.
5. **Ausfälle:** beide Pausen halten die Zündzeit an, Schonfrist und Autopilot, Rückkehr mit laufender Aufgabe, ein Ablauf über echte Socket.IO-Verbindungen. Nach `dispose()` und im Endstand läuft kein Takt mehr.

## 6. Entschiedene Fragen (24.12.2026)

1. **Explosion im Flug** trifft den Empfänger bei der Landung. Wer geworfen hat, ist sicher, einen Fangschutz gibt es nicht (1.4).
2. **Bei nur einem Ziel** fliegt die Kartoffel nach der Aufgabe automatisch, ohne Knopf (1.4, Regel 5).
3. **Zündzeit** im Schnitt 30 s, im K.O. 23 s (1.3).
