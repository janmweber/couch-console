# Spec: „Perfect Slice“ – ein Strich, zwei gleiche Hälften

Stand: 25.12.2026 · Status: Design-Fragen entschieden, M1 bis M4 umgesetzt · intern `kind: "slice"`, Raumfeld `room.slice`, Wurzelklasse `.slice`, CSS-Präfix `sl-`

Auf Fernseher und Handys erscheint gleichzeitig dieselbe schiefe Figur. Alle haben rund 10 Sekunden und genau einen Fingerstrich, um sie in zwei gleich große Hälften zu schneiden.
Danach fällt am TV für jeden Schnitt die Klinge, und die Hälften zeigen ihren Anteil auf 0,1 % genau. 2–8 Personen, 1, 3 oder 5 Runden, eine Runde dauert rund 20 Sekunden.

**Umsetzungsstand:** Alle vier Meilensteine stehen im Code. Geprüft sind Typen, Build und Tests (Zahlen in der README unter „Prüfungen“). Im Browser wurde es an Fernseher- und Handy-Ansicht durchgespielt. Offen sind Flüssigkeit der Animation, Klang und echte Handys.

Technische Vorlage ist „Augen auf!“ (`src/server/eyes/`: 100-ms-Takt, `#secret`, Schonfrist, `settled`). Eigene Festlegungen sind mit **[Annahme]** markiert, die entschiedenen Design-Fragen stehen in Kapitel 8.

**Nicht enthalten:** weitere Optionen am TV, WebGL, Zeitbonus, Korrektur nach dem Loslassen, Figuren mit Löchern, Schneiden per Tastatur, Uhrenabgleich (die Zeit zählt nicht für die Wertung).

## 1. Regeln und Ablauf

### 1.1 Setup und Teilnehmer

- Einzige Option: **Runden 1 / 3 / 5**, Standard 1. Darunter ein Satz: „Ein Strich, zwei gleiche Hälften.“
- „Los geht’s“ braucht zwei Verbundene (Menschen oder Bots) und legt die Teilnehmer fest. Der Raum fasst höchstens acht Personen, niemand muss ausgewählt werden; `useAutoSeats` ist hier unnötig.
- Wer später kommt, schaut zu und ist bei der nächsten Partie dabei.
- „Revanche“ startet sofort mit derselben Rundenzahl, ohne Setup (Muster `previousEyes` in `lobby.ts`).

### 1.2 Zustandsautomat

```text
setup ─begin─▶ countdown ─▶ cut ─alle fertig / Zeit─▶ reveal ─┬─ letzte Runde ─▶ finished
                   ▲                                          │
                   └──────────────── roundEnd ◀─ sonst ───────┘
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `countdown` | 3 s | „Runde 2 von 5“ und 3 · 2 · 1. Die Figur ist noch in keiner Ansicht enthalten. |
| `cut` | 10 s + 300 ms Nachlauf | Figur sichtbar, ein Schnitt je Person. Endet sofort, wenn niemand mehr fehlt. |
| `reveal` | 5,6–8,3 s | Schnitte nacheinander, siehe 1.4. Ab `settled` sind die Punkte gebucht, und erst dann erfahren die Handys ihr Ergebnis. |
| `roundEnd` | 4 s | Zwischenstand, nur zwischen zwei Runden. |
| `finished` | – | Endstand mit den Schnitten der letzten Runde. |

- Nach der letzten Runde folgt auf `reveal` immer direkt `finished`. Damit gilt der Sonderfall `rounds === 1` ohne eigenen Zweig. **[Annahme für 3 und 5 Runden]**
- `step` steigt bei jedem Phasenwechsel, jede Aktion nennt den erwarteten `step`. Verspätetes läuft ins Leere.
- Höchstdauer mit acht Personen: rund 0:22 (1 Runde), 1:13 (3) und 2:04 (5).

### 1.3 Wertung

Der Server rundet den Anteil einmal auf ganze Promille (`p`, 0–1000). **Punkte, Abzeichen und Anzeige rechnen alle mit diesem Wert.** Gleiche Anzeige heißt also immer gleiche Punkte.

`pointsFor(p) = Math.round(1000 × (1 − |p − 500| / 500)⁶)`

| Kleinere Hälfte | 50,0 % | 49,6 % | 49 % | 48 % | 45 % | 40 % | 30 % | 25 % |
|---|---|---|---|---|---|---|---|---|
| Punkte | 1000 | 953 | 886 | 783 | 531 | 262 | 47 | 16 |

- **„Perfekter Schnitt!“** bei weniger als 0,5 Prozentpunkten Abweichung, also `|p − 500| < 5` (49,6 bis 50,4 %). Nur ein Abzeichen, keine Extrapunkte. **[Annahme]**
- **„Daneben!“** (`miss`): Die Linie trifft die Figur nicht oder eine Seite rundet auf 0,0 %. 0 Punkte.
- **„Kein Schnitt“** (`none`): Zeit abgelaufen oder offline. 0 Punkte, aber ein anderer Text.
- Die Rundenwertung gewinnt, wer die meisten Punkte hat, bei Gleichstand alle davon. Gleichstand im Endstand ist ein geteilter Sieg, ohne einen einzigen Punkt gewinnt niemand (`champions` in `show/parts.tsx`).
- **Exponent 6** bleibt nach der Abstimmung in M2: Bei 2,5 / 4 / 6 Prozentpunkten Streuung ergibt er im Schnitt rund 790 / 700 / 590 Punkte. Steilere Kurven (7, 8) trennen gutes und schwaches Augenmaß nicht besser, sie senken nur alle Punkte.
  Das Abzeichen gelingt bei denselben Streuungen in 14 / 9 / 6 % der Schnitte.

### 1.4 Dramaturgie der Auflösung

`revealPlan(results)` ist rein und liefert für Bild und Ton dieselben Zeitpunkte. Aufgedeckt wird vom schlechtesten zum besten Schnitt, bei Gleichstand nach Platz. Die Karten selbst liegen fest in Platzreihenfolge.

| Zeit ab Beginn | Ereignis |
|---|---|
| 0 | Raster mit ganzen Figuren, Trommelwirbel |
| 1,2 s + 0,45 s × Rang | Klinge fällt, Hälften driften 0,7 s auseinander, Prozentwerte erscheinen |
| 0,9 s nach der letzten Klinge | `settled`: Punkte gebucht, Rundensieg hervorgehoben, Handys zeigen das Ergebnis |
| weitere 3 s | Ende |

Bei zwei Personen also `settled` nach 2,55 s und Ende nach 5,55 s, bei acht 5,25 s und 8,25 s.

## 2. Figuren und Geometrie

### 2.1 Koordinaten

- Alles liegt im quadratischen **Feld** `0..1000`, y nach unten. Katalogumrisse sind flache Zahlenlisten `[x0, y0, x1, y1, …]` in diesem System.
- `posed(shape, angle)` in `src/shared/slice.ts` ist die **einzige** Stelle, die eine Figur dreht: Drehung um die Mitte ihres Begrenzungsrechtecks, dann gleichmäßig skaliert, bis der fernste Eckpunkt 440 von der Feldmitte (500, 500) entfernt ist. Keine Drehung ragt damit aus dem Feld.
- **In der Feldmitte liegt bewusst nicht der Flächenschwerpunkt.** Sonst träfe jeder Strich durch die Mitte fast 50 %. Aus demselben Grund gibt es am Handy kein Fadenkreuz und keine Mittelmarke.
- Der Drehwinkel ist ein ganzes Grad aus `rng.int(360)`, gleich für alle und auf TV und Handy gleich ausgerichtet, auch im Querformat.

### 2.2 Der Schnitt

- Die Linie ist die **Gerade durch Anfang und Ende des Fingerstrichs**, über beide Enden hinaus verlängert. Der Weg dazwischen zählt nicht. Die Vorschau zeigt genau diese verlängerte Gerade (Frage 1).
- Das Handy sendet `[x1, y1, x2, y2]` in Feldkoordinaten mit **einer Nachkommastelle**. Ganze Zahlen reichen nicht: Sie verschieben den Anteil um bis zu 0,14 Prozentpunkte, eine Nachkommastelle nur um 0,012 (nachgerechnet an einer Figur mit 300 000 Flächeneinheiten).
- Zur Einordnung: Bei 360 px Feldbreite verschiebt ein CSS-Pixel den Anteil um rund 0,6 Prozentpunkte. „Perfekt“ ist damit möglich, aber selten.
- Mindestlänge 150 Einheiten (rund 54 px bei 360 px Feldbreite). Kürzeres ignorieren Handy und Server gleichermaßen, der Versuch bleibt frei.

### 2.3 Flächen (`src/server/slice/geometry.ts`)

```ts
type Pt = readonly [x: number, y: number];
export function area(poly: readonly Pt[]): number;                         // Shoelace, Betrag
export function clip(poly: readonly Pt[], cut: SliceLine, side: 1 | -1): Pt[]; // Sutherland-Hodgman an einer Halbebene
export function split(poly: readonly Pt[], cut: SliceLine): number;        // Promille der Seite mit Kreuzprodukt ≥ 0
```

- Bei konkaven Figuren kann eine Seite in mehrere Stücke zerfallen. Sutherland-Hodgman verbindet sie dann mit Kanten genau auf der Schnittlinie. Diese heben sich in der Flächenformel auf, **der Anteil bleibt exakt**.
  Nachgerechnet an einer U-Form mit zwei abgetrennten Beinen; beide Seiten ergeben zusammen bei 20 000 Zufallsschnitten die Gesamtfläche bis auf 10⁻⁹.
- Zum **Zeichnen** taugt das Ergebnis wegen dieser Verbindungskanten nicht. Der Client zeichnet die ganze Figur zweimal und beschneidet sie jeweils mit einer Halbebene (4.2).
- Die Flächenrechnung steht bewusst nur unter `src/server/`. Kein Handy und kein TV rechnet selbst einen Anteil aus.

### 2.4 Katalog (`src/shared/sliceShapes.ts`)

```ts
export type SliceShape = { name: string; outline: readonly number[] };
export const sliceShapes = { pizza: { name: "Pizzastück", outline: [/* … */] }, /* … */ } satisfies Record<string, SliceShape>;
export type SliceShapeId = keyof typeof sliceShapes;
```

| Ab | Figuren |
|---|---|
| **M1 (8)** | Pizzastück (mit Biss), Kaktus, Gummiente, Krone (eine Zacke geknickt), Blitz, Rakete, Insel, Eistüte (tropft) |
| **M2 (+16 = 24)** | T-Rex, Wal, Teekanne, Schnecke, Ringelsocke, Banane, Fäustling, Zauberhut, Pilz, Gespenst, Igel, Segelboot, Hähnchenkeule, Croissant, schiefer Tannenbaum, Regenschirm |

Regeln für jede Figur:

1. Ein geschlossener Umriss ohne Selbstüberschneidung und ohne doppelte Nachbarpunkte, 7–70 Punkte, ganze Zahlen in `0..1000`. Rundungen sind feine Vielecke.
2. Fläche nach `posed` mindestens 120 000, damit auch Blitz und Regenschirm genug Fleisch haben.
3. **Keine Löcher und nichts, was wie eines aussieht.** Henkel sind offene Haken. Die gezeigte Fläche ist immer die gewertete.
4. **Keine Spiegelachse.** Jede Figur trägt eine Störung (Biss, Knick, Tropfen), sonst wäre die Lösung geschenkt. Ab 91 % Deckung mit dem eigenen Spiegelbild liegt der Schnitt entlang dieser Achse mindestens 1 Prozentpunkt neben der Mitte.
5. Der Flächenschwerpunkt liegt nach `posed` mindestens 30 Einheiten neben der Feldmitte (siehe 2.1).
6. Zu jeder Figur gehört in `src/client/slice/art.ts` eine Zeichnung in denselben Koordinaten: Flächenfarben, Gesicht, Muster. Sie ist auf den Umriss beschnitten, auch die Konturlinie liegt innen.

Die Folge kommt aus einem gemischten Beutel (`shuffle`), je Partie ohne Wiederholung. Der Rest des Beutels wandert über `carry()` in die Revanche, sonst käme bei einer Runde leicht zweimal dieselbe Figur.
Ist er leer, wird neu gemischt, ohne die Figuren der laufenden Partie und die letzte der vorigen.

## 3. Server, Protokoll und Zero-Leak

### 3.1 Dateien

```text
src/shared/slice.ts               Typen, Spielwerte, posed, pointsFor, revealPlan
src/shared/sliceShapes.ts         Umrisse und Namen
src/server/slice/geometry.ts      area, clip, split
src/server/slice/slice.ts         Klasse Slice: Takt, act(), view(), carry(), dispose()
src/server/bots/games/slice.ts    Bot-Adapter
src/client/slice/SliceGame.tsx    Weiche TV/Handy
src/client/slice/{Screen,Pad,parts}.tsx, clock.ts, slice.css
src/client/slice/{art,paint}.ts   Zeichnungen, Canvas-Helfer
src/client/slice/motion.ts        M3: Posen rein aus der Zeit
src/client/slice/{cues,sound}.ts  M2: Klänge aus Ansichtsübergängen, Web Audio
tests/slice.test.ts
```

### 3.2 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.slice`, `"slice"` in `start` und `OrderEvent`, Event `slice(id, step, action)` |
| `src/shared/gameCatalog.ts` | Eintrag „Perfect Slice“ in `show`: 2–8, „ca. 1 Min.“, Tags `2D`, `Schneiden`, `Ein Strich`; dazu `allGameKinds` |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, Startzweig, Aufräumen in `start("lobby")`, im allgemeinen Teil von `start` und in `leave` |
| `src/server/desk.ts` | Fall `slice`: Rundenwahl, „Los geht’s“, „Revanche“ für das Handy mit Host-Rechten |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`; Adapter |
| `src/client/main.tsx` | Import, `gameId`-Kette, Routing |
| `src/client/music.ts` | M2: Track `slice` und Zweig in `resolveMusic` |
| `tests/leave.test.ts`, `bots.test.ts`, `music.test.ts` | je die Einträge für das neue Spiel; `catalog.test.ts` leitet alles aus dem Katalog ab |

### 3.3 Aktionen und Ansicht

```ts
export type SliceLine = readonly [x1: number, y1: number, x2: number, y2: number];

export type SliceAction =
  | { type: "setup"; rounds: 1 | 3 | 5 } | { type: "begin" } // Host in setup
  | { type: "cut"; line: SliceLine };                        // Teilnehmer in cut, einmalig

export type SliceResult = {
  seat: number;
  outcome: "cut" | "miss" | "none";
  line?: SliceLine;     // fehlt bei none
  share?: number;       // Promille der Seite mit Kreuzprodukt ≥ 0, die andere ist 1000 − share
  points: number;
  perfect: boolean;
  winner: boolean;
};

export type SliceView = {
  id: string; step: number;
  phase: "setup" | "countdown" | "cut" | "reveal" | "roundEnd" | "finished";
  round: number; rounds: 1 | 3 | 5;
  paused?: "tv" | "players";
  clock?: { left: number; total: number };             // countdown, cut
  seats: { seat: number; name: string; character: number; online: boolean; points: number; locked: boolean }[];
  problem?: string;                                    // setup: warum „Los geht’s“ gesperrt ist
  me?: { locked: boolean };                            // fehlt bei Zuschauern
  figure?: { shape: SliceShapeId; angle: number };     // ab cut
  elapsed?: number;                                    // nur TV in reveal: Einstieg in die Animation
  results?: SliceResult[];                             // TV ab reveal, Handys ab settled
  settled?: boolean;
};
```

- **Prüfung von `cut`:** `step`, Phase, Teilnahme, noch kein Schnitt, nicht pausiert, genau vier endliche Zahlen in `−2000..3000` (der Strich darf neben dem Feld beginnen), Mindestlänge. Alles andere wird stillschweigend verworfen. Der Server rundet selbst auf eine Nachkommastelle.
- `notify()` nur bei Phasenwechsel, Schnitt, Verbindungs- oder Pausenwechsel, `settled` und einmal bei 3 s Restzeit für die Musik.

### 3.4 Zero-Leak

Linien, Anteile, Punkte und kommende Figuren liegen in `#secret`. Nur `view(seat)` gibt daraus etwas weiter.

| Phase | TV | Handy, auch das eigene, und Zuschauer |
|---|---|---|
| `countdown` | keine Figur | keine Figur |
| `cut` | Figur, `locked` je Platz | dasselbe; die eigene Linie kommt nicht zurück |
| `reveal` vor `settled` | alle `results` | keine |
| ab `settled` | alle `results` | alle `results` |

- Das Handy vergisst die Linie nach dem Einloggen und zeigt nur „Geschnitten!“. Nach einem Neuladen gibt es also nichts zu sehen, was der Nachbar abschauen könnte.
- **Grenze:** Die Figur selbst ist öffentlich. Wer am Handy ein eigenes Programm schreibt, kann die Lösung ausrechnen. Dagegen hilft kein Protokoll, für das Sofa ist es unerheblich.

### 3.5 Ausfälle (M4, die Grundlage steht ab M1)

- `paused` folgt wie bei „Augen auf!“ aus den Verbindungen: `tv` ohne Fernseher, `players` ohne ein einziges verbundenes Handy (Bots zählen als verbunden). Dann stehen alle Fristen.
- **Pause in `cut`:** Die Handys bekommen keine `figure` mehr, sonst gäbe es Bedenkzeit geschenkt. Schnitte bleiben gültig, ein laufender Strich wird verworfen. Danach geht es mit der Restzeit weiter, mindestens aber 3 s. **[Annahme]**
- **Pause in `countdown`:** Der Countdown beginnt von vorn. In `reveal` und `roundEnd` geht es an derselben Stelle weiter, der TV steigt über `elapsed` ein.
- **Getrenntes Handy in `cut`:** hält die anderen höchstens 3 s auf (`graceMs`), danach zählt es nicht mehr als fehlend. Wer rechtzeitig zurück ist, darf noch schneiden.
- **Verlorener Schnitt:** Bricht die Verbindung beim Loslassen ab, steht nach dem Wiederverbinden `me.locked: false`, und der Versuch ist wieder frei. Offline sendet das Handy nichts, sonst reichte Socket.IO den Schnitt später nach.

## 4. Fernseher

### 4.1 Bild

Reines 2D ohne `three`: Canvas für Figuren und Hintergrund (`bench.ts`), HTML für Namen, Zahlen und Knöpfe. Look: Werkbank mit Holzschneidebrett, warmes Licht, Papierkarten. Im Endstand fallen einmal Papierschnipsel.

- **`cut`:** Figur groß in der Mitte, Restzeit oben, darunter eine Leiste mit `Avatar`, Name, `<BotTag seat />` in Platzfarbe (`hue` aus `show/parts.tsx`). Wer fertig ist, bekommt ein neutrales „Geschnitten!“, für alle gleich.
- **`reveal`:** Raster in Platzreihenfolge. Jede Karte zeigt Namen, zerschnittene Figur und Anteile, etwa `49,7 % / 50,3 %`. Zuerst steht der Anteil der linken Hälfte, bei waagerechtem Schnitt der oberen.

| Personen | 2 | 3 | 4 | 5–6 | 7–8 |
|---|---|---|---|---|---|
| Raster | 2 × 1 | 3 × 1 | 4 × 1 | 3 × 2 | 4 × 2 |

- Bei 1280 × 720 bleiben im Raster 4 × 2 rund 290 × 285 px je Karte, die Anteile stehen dort mit mindestens 22 px.
- Unten links bleibt eine Fläche von 72 × 72 px für das Zahnrad frei.
- `setup`, Zwischenstand und Knöpfe nutzen `Setup`, `Ranks` und `Encore` aus `show/`. Bei einer Runde zeigt der Endstand neben den Punkten auch den Anteil, dafür braucht er eine eigene Liste.

### 4.2 Schnitt-Animation

1. Figur, Hälften und Schatten malt `scene.ts` einmal je Karte und Größe in Offscreen-Ebenen. Danach sind es nur noch `drawImage`-Aufrufe, damit acht Karten 60 FPS halten.
2. Jede Hälfte ist die ganze Zeichnung, beschnitten mit der Halbebene ihrer Seite. Zerfällt eine Seite in mehrere Stücke, driften sie gemeinsam.
3. Klinge: heller Hieb entlang der Linie, 120 ms. Danach gleitet jede Hälfte 36 Einheiten entlang der Normalen und kippt um höchstens 3°, 700 ms weich auslaufend, der Schatten wird dabei weiter.
4. `miss`: Die Klinge fährt am Brett vorbei, die Figur bleibt ganz, „Daneben!“. `none`: keine Klinge, „Kein Schnitt“.
5. Alle Posen stehen in `motion.ts` als reine Funktionen der Zeit seit Phasenbeginn (`elapsed` plus Zeit seit Empfang), am Handy der Zeit seit dem eigenen Hieb.
6. `prefers-reduced-motion`: Die Hälften stehen sofort getrennt, ohne Hieb, Drift und Konfetti. Die Reihenfolge bleibt.

### 4.3 Ton und Musik (M2, nur TV)

- `cues.ts` leitet Klänge rein aus zwei aufeinanderfolgenden Host-Ansichten und `revealPlan` ab, `sound.ts` spielt sie über `output(ctx)`. Jeder Klang versucht vorher `resume()`; das klappt auch, wenn ein Handy mit Host-Rechten startet und am TV früher einmal geklickt wurde. `dispose()` beim Verlassen, nach dem Wiederverbinden 1 s stumm.

| Anlass | Klang |
|---|---|
| Countdown, Beginn von `cut` | drei Holzklicks, dann ein heller Schnapp |
| jemand hat geschnitten | kurzes, für alle gleiches Tock |
| Beginn von `reveal` | Trommelwirbel bis zur ersten Klinge |
| Klinge, Drift | Zischen (gefiltertes Rauschen), dann Knack-Split |
| letzte 3 s in `cut` | Klopfen im Sekundentakt |
| perfekter Schnitt / daneben, kein Schnitt | Klingeln / tiefes Brummen |
| `settled`, Endstand | kurzer Tusch |

- Track `slice` in `music.ts`: quirliger Pizzicato-Loop, G-Dur, rund 118 bpm, `rush` 140. `cut` läuft auf `normal`, ab 3 s Rest auf `rush`, alles Übrige auf `calm`. In `reveal` bleibt der Trommelwirbel so im Vordergrund. Bei `paused` ist der Track inaktiv.

## 5. Handy

- **Fläche:** Das Feld ist das größte Quadrat, das unter (Hochformat) oder neben (Querformat) die Kopfzeile passt. Berührt werden darf die ganze Fläche ringsum, so verdeckt der Finger die Figur nicht. Höhe `calc(100dvh - var(--remote, 0px))`.
- 24 px Rand links und rechts nehmen keinen Strich an, sonst löst iOS dort die Zurück-Geste aus. Wegen der Verlängerung geht nichts verloren.
- `touch-action: none`, `user-select: none`, kein Kontextmenü, `setPointerCapture`. Es zählt nur der erste Finger, weitere werden ignoriert.

| Zustand | Anzeige |
|---|---|
| `countdown` | „Gleich geht’s los“, keine Figur |
| `cut`, frei | Figur, Restzeit, „Zieh einen Strich durch die Figur“ |
| Ziehen | gestrichelte Gerade, über das ganze Feld verlängert; unter der Mindestlänge nur blass angedeutet |
| Loslassen | Klinge zischt durch, 40 ms Vibration, dann „Geschnitten!“ ohne Figur und Linie |
| `reveal` vor `settled` | „Schau auf den Fernseher!“ |
| ab `settled` | eigene Hälften, Anteile, Punkte, Rundenplatz |
| Zuschauer | in `cut` die Figur ohne Eingabe und „3 von 5 haben geschnitten“, später alle Ergebnisse |

- **Zu kurz:** Der Strich verschwindet, der Versuch bleibt frei. Wer seinen Strich abbrechen will, zieht also zum Anfang zurück.
- **`pointercancel`, Größenwechsel oder Drehung, verlorene Verbindung:** Strich verworfen, Versuch frei.
- **Zeit abgelaufen, Finger liegt noch auf:** Das Handy schickt den Strich in diesem Moment ab, der Nachlauf von 300 ms fängt die Laufzeit auf (Frage 2).
- „Geschnitten!“ folgt aus `me.locked` vom Server. Nur der Klingenhieb startet sofort, er sagt nichts über das Ergebnis.

## 6. Bots

Zug-Adapter (`cue`/`act`), sieht ausschließlich `view(seat)`; `slice` kommt nicht in `tvFields`.

- `cue`: in `cut`, nicht pausiert, `figure` vorhanden, `me` noch frei. Schlüssel `step`, Wartezeit normal 2,5–7 s, schnell 0,4–1 s. `solve` passt nicht, es reicht bis 10 s.
- `act`: zufälliger Winkel, Zielanteil `50 % + Streuung`, begrenzt auf 20–80 %. Eine Bisektion über `split` findet dazu den Abstand der Linie, das klappt auch bei konkaven Figuren, weil der Anteil dabei nur steigt. Die Enden liegen 460 Einheiten beiderseits, die Linie ist also immer gültig.
- Die Rechnung nutzt nur die ohnehin sichtbare Figur, keine fremden Schnitte und keine Spielinstanz.
- Jeder Bot zieht je Partie ein Können zwischen 2,5 und 6 Prozentpunkten Streuung (`memory`), damit nicht alle gleich gut sind. Bei jedem zwölften Schnitt rutscht die Hand aus, dann verdoppelt sie sich.

## 7. Meilensteine und Prüfung

| | Inhalt | Prüfung |
|---|---|---|
| **M1** | Zustandsautomat, Geometrie, 8 Figuren, Zero-Leak, Bot, Registrierung samt `desk.ts`, schlichte TV-Ansicht, Handy mit Mini-Tipp-Schutz | nur `npm run typecheck` |
| **M2** | 24 Figuren, Beutel über Revanchen, Punkteformel und Abzeichen abgestimmt, Bot-Können, Klänge, Musik | nur `npm run typecheck` |
| **M3** | Atelier-Optik, Klinge und Drift, Karten für 2–8, `prefers-reduced-motion`, Hoch- und Querformat, Zuschauer | nur `npm run typecheck` |
| **M4** | Pausen, Schonfrist, Wiederverbinden, `tests/slice.test.ts`, README und CLAUDE.md | einmal `npm run typecheck`, `npm run build`, `node --test tests/slice.test.ts` plus angefasste zentrale Tests |

- Vor M1 einmal `npm ci` im Worktree, dort gibt es noch kein `node_modules`.
- Die Einträge in den zentralen Tests entstehen zusammen mit der jeweiligen Registrierung (M1: `leave`, `bots`; M2: `music`), laufen aber erst in M4.
- Kein Browser-Skript, keine Simulationen oder Fuzz-Tests, kein Vitest.

`tests/slice.test.ts` (`node:test`, `t.mock.timers`, `seeded`), sechs Tests:

1. **Katalog:** jede Figur mit gültigem Vieleck ohne Selbstüberschneidung, Mindestfläche, nach `posed` bei mehreren Winkeln im Feld.
2. **Geometrie:** Quadrat 50 : 50 und 75 : 25, konkave U-Form mit zwei abgetrennten Beinen, Umkehr der Strichrichtung ergibt `1000 − share`.
3. **Wertung und Eingaben:** Punkte aus 1.3, Grenze des Abzeichens, daneben = 0. Zu kurz, `NaN`, falscher `step`, Zuschauer und zweiter Schnitt ändern nichts.
4. **Ablauf:** `rounds === 1` geht von `reveal` direkt nach `finished`, die Revanche beginnt mit neuer Figur; bei 3 Runden liegt `roundEnd` dazwischen.
5. **Zero-Leak:** Zwei gleich geseedete Partien mit verschiedenen Schnitten liefern in `cut` für jeden Platz bis auf die ID identische Ansichten, dazu fehlen `results` und `line`. Im Countdown fehlt `figure`, vor `settled` haben Handys keine `results`.
6. **Ausfälle:** Zeitablauf = `none`, ein getrenntes Handy blockiert nur 3 s, TV-Pause hält die Uhr an und verbirgt die Figur, nach der Rückkehr gilt der frühere Schnitt weiter.

**Risiko beim Zusammenführen:** Von demselben Stand (`c4d9e3d`) gehen gerade weitere Spiel-Branches ab (`balloon-burst`, `blind-stopwatch`, `bowsers-big-blast`, `look-away`, `shy-guy-says`). Alle ergänzen dieselben Listen in `protocol.ts`, `gameCatalog.ts`, `lobby.ts`, `main.tsx` und `music.ts`. Zu erwarten sind einfache Konflikte, bei denen beide Seiten bleiben.

## 8. Entschiedene Design-Fragen

Am 25.12.2026 wurde jeweils die Empfehlung gewählt.

1. **Muss der Strich ganz durch die Figur gehen?** Empfehlung: nein, er wird zur Geraden verlängert, und die Vorschau zeigt das. „Daneben!“ bleibt dann echten Fehlschüssen vorbehalten. Alternative: Der Strich muss auf beiden Seiten herausragen, sonst 0 Punkte.
2. **Was gilt, wenn die Zeit abläuft und der Finger noch aufliegt?** Empfehlung: Der Strich zählt so, wie er gerade liegt. Alternative: kein Schnitt, 0 Punkte.
3. **Wie wird aufgedeckt?** Empfehlung: nacheinander vom schlechtesten zum besten Schnitt, bei acht Personen gut 3 s länger. Alternative: alle Klingen gleichzeitig.
