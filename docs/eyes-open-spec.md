# Spec: „Augen auf!“ – hinschauen, merken, richtig tippen

Stand: 24.12.2026 · Status: Design-Fragen entschieden, M1 bis M4 umgesetzt (Branch `feat/eyes-open`) · intern `kind: "eyes"`, Raumfeld `room.eyes`, Wurzelklasse `.eyes`, CSS-Präfix `ey-`

Am TV läuft wenige Sekunden eine lebendige 3D-Szene. Dann fällt der Vorhang, und erst jetzt kommt die Frage, verdeckt am Handy mit vier Antworten.
Zur Auflösung öffnet sich der Vorhang wieder und die Szene zeigt die Lösung. 2–8 Personen, 3, 5 oder 7 Runden.

**Umsetzungsstand:** M1 steht. M2 steht im Code: drei Kulissen, `missing` und `diff` samt Auflösung, Stufen und Aufgabenfolge, Bots, Ton und Musik. Danach kamen Schattenkarte, gemalte Oberflächen und ein neues Jonglieren dazu. Geprüft sind `npm run typecheck` und Standbilder aller drei Kulissen im Browser. 
M3 steht im Code: Zählnummern mit Zählton, Kamerafahrt, Lichtkegel und beschrifteter Vorher/Nachher-Vergleich, 2D-Ersatz ohne WebGL, `prefers-reduced-motion`, Handy im Hoch- und Querformat und Zuschauer-Ansicht. Geprüft ist dafür nur `npm run typecheck`, angesehen wurde noch nichts davon.
M4 steht: Pausen samt Neustart der Runde, Schonfrist, Wiederverbinden und `tests/eyes.test.ts`. `npm run typecheck`, `npm run build` und die fünf Testdateien aus Kapitel 6 sind bestanden (64 Tests).
Offen ist der Durchlauf im ganzen Spiel samt Ton am Fernseher und am Handy, auch mit neu geladenem Fernseher, und ein Blick auf den 2D-Ersatz (Bild und Tempo).

Technische Vorlage ist Augenmaß (`src/server/scale.ts`: 100-ms-Takt, `#secret`, Schonfrist). Eigene Festlegungen sind mit **[Annahme]** markiert, die entschiedenen Design-Fragen stehen in Kapitel 7.

**Nicht enthalten:** weitere Optionen am TV, Antwort ändern, Reaktionen, End-Awards, Serien- oder Tempowertung zwischen Spielern.

## 1. Regeln und Ablauf

### 1.1 Setup (TV)

- Einzige Option: **Runden 3 / 5 / 7**, Standard 5. Darunter ein Satz: „Merk dir alles. Gefragt wird erst, wenn der Vorhang fällt.“
- „Los geht’s“ braucht zwei verbundene Mitspieler (Menschen oder Bots) und legt die Teilnehmer fest. Wer später kommt, schaut zu: „Du bist bei der nächsten Partie dabei.“
- „Nochmal“ im Endstand startet mit derselben Rundenzahl sofort die nächste Partie, ohne Setup (Muster Bumper Balls in `lobby.ts`). Eine andere Rundenzahl gibt es über „Zur Spielauswahl“.

### 1.2 Zustandsautomat

```text
setup ─begin─▶ intro ─▶ watch ─Vorhang─▶ answer ─alle eingeloggt / Zeit─▶ reveal ─┬─ letzte Runde ─▶ finished
                 ▲      a  oder  a ▸ cut ▸ b                                      │
                 └───────────────────────────── nächste Runde ────────────────────┘
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `intro` | 2 s, höchstens 8 s | „Runde 2 von 5“ bzw. „Finale · doppelte Punkte“ vor geschlossenem Vorhang. Dahinter baut der TV die Szene auf und meldet `ready`. Ohne Meldung geht es nach 8 s weiter. **[Annahme]** |
| `watch` | 5,5–8 s | Eine Szene (`a`) oder im Vergleich `a` → 1 s Vorhang (`cut`) → `b`. Der TV zeigt keine Restzeit, der Vorhang soll überraschen. |
| `answer` | 12 s + 300 ms Nachlauf | Frage und vier Antworten. Endet sofort, wenn niemand mehr fehlt. |
| `reveal` | 6 s | Nach 2,5 s (`settled`) werden Punkte gebucht, und erst dann erfahren die Handys ihr Ergebnis. So bleibt der Blick am TV. **[Annahme]** |
| `finished` | – | Rangliste. Gleichstand an der Spitze ist ein geteilter Sieg. |

`step` steigt bei jedem Phasenwechsel, jede Aktion nennt den erwarteten `step`. Verspätetes läuft ins Leere.
Eine Partie dauert höchstens rund 1:25 (3 Runden), 2:20 (5) oder 3:15 (7), dazu kommt gegebenenfalls Ladezeit.

### 1.3 Eskalation

| | Stufe 1 | Stufe 2 | Stufe 3 |
|---|---|---|---|
| Runden bei 3 / 5 / 7 | 1 / 1–2 / 1–2 | 2 / 3–4 / 3–4 | 3 / 5 / 5–7 |
| Aufgaben | `count`, `detail` | alle fünf | alle fünf |
| Sichtzeit eine Szene | 8 s | 6,5 s | 5,5 s |
| Sichtzeit Vergleich A + B | – | 4 + 3 s | 3,5 + 2,5 s |
| Figuren / Requisiten | 4 / 8 | 5 / 11 | 6 / 14 |
| Tiere (Arten) / Ballons | 3–5 (1) / 3–4 | 5–8 (2) / 4–6 | 7–10 (3) / 5–8 |
| Ereignisse / Durchfahrten | 1 / 1 | 2 / 2 | 3 / 3 |
| Dauer einer Durchfahrt | 2,8 s | 2,8 s | 2,2 s |
| Anteil `missing` + `diff` im Topf | – | 2 von 5 | 4 von 7 |

- Die letzte Runde ist immer das Finale: Stufe 3 und doppelte Punkte.
- **Aufgabenfolge:** zufällig aus dem Topf der Stufe, nie zweimal derselbe Typ hintereinander. Jede Partie enthält mindestens ein `event` und einen Vergleich (`missing` oder `diff`).
- Wird es für das Pflicht-Ereignis oder den Pflicht-Vergleich knapp, zieht `nextTask` nur noch aus dem, was fehlt.
- **Kulissen:** gemischter Beutel, nie zweimal dieselbe hintereinander, auch nicht über eine Revanche hinweg.
- Alle Zahlen sind Startwerte und stehen gesammelt in `src/shared/eyes.ts`.

### 1.4 Wertung

`pointsFor(left, finale) = (600 + Math.round(400 × left / 12 000)) × (finale ? 2 : 1)` für die richtige Antwort, sonst 0. `left` ist die Restzeit am Server beim Einloggen, im Nachlauf 0.
Also 600–1000 Punkte, im Finale 1200–2000. Die erste Antwort ist endgültig.

## 2. Szenen-Bauplan und Aufgaben

### 2.1 Ein Plan, eine Wahrheit

```text
rng ─▶ makeRound(rng, set, stufe, typ) ─▶ Plan A, ggf. Plan B ─▶ Frage mit vier Behauptungen
                                              └────── holds(claim, a, b) prüft jede einzeln ──────┘
```

- `makeRound` in `src/server/eyes/scene.ts` ist rein: gleicher `Rng`, gleicher Plan und gleiche Frage. Alles kommt aus `src/server/tavern/rng.ts`.
- Echte Partien nutzen `cryptoRng`, Tests `seeded(n)`. Der Kommentar in `rng.ts` schließt `seeded` für echte Partien aus. Es gibt daher auch keinen Seed, der in eine Ansicht geraten könnte.
- Jede Antwort ist intern eine maschinenlesbare Behauptung (`Claim`). `holds` in `ask.ts` prüft sie allein anhand des fertigen Plans. **Genau eine der vier muss zutreffen**, sonst wird die Runde neu gewürfelt, höchstens 20-mal.
  Danach folgt eine `count`-Aufgabe, die sich immer bauen lässt. Der Generator wirft nie, denn eine Ausnahme im Timer beendete den Server.

```ts
// `EyesPlan` nennt bewusst keine Sichtzeit: Sie verriete einen Vergleich. Der Server hält sie in `Round.sight`.
export type EyesColor = "rot" | "gruen" | "blau" | "lila" | "gelb" | "weiss";
export type EyesItem = { id: number; kind: EyesKind; at: number; color?: EyesColor; sign?: EyesSign }; // at = Stellplatz
export type EyesActor = { who: number; at: number; wears?: EyesWear };                                  // who = Figur 0..7, je höchstens einmal
export type EyesAct = { kind: EyesActKind; who: number; item?: number; t: number; ms: number };         // Ereignis, Zeiten ab Szenenbeginn
export type EyesPass = { kind: EyesVehicle; color: EyesColor; dir: 1 | -1; t: number; ms: number };     // Durchfahrt
export type EyesPlan = { set: EyesSet; items: EyesItem[]; actors: EyesActor[]; acts: EyesAct[]; passes: EyesPass[] };
```

Requisiten, Tiere und Ballons sind alle `items`. Vor der Ausgabe werden sie gemischt und neu nummeriert, damit weder Reihenfolge noch ID auf die Frage deutet. Ein Plan bleibt unter 3 kB.

### 2.2 Regeln für jeden Plan

1. **Feste Stellplätze:** `src/shared/eyesSets.ts` hält je Kulisse Kamera, Fahrspur und Plätze mit Position, Größe und Art (Boden, Tisch, Wand, Wasser, Luft, Figur). Nichts überlappt oder verdeckt sich. Wer Plätze verschiebt, rechnet das mit `screen` nach, einen Test dafür gibt es nicht.
2. **Alles Zählbare ist die ganze Zeit im Bild.** Tiere bewegen sich nur um ihren Platz.
3. **Ruhe am Vorhang:** Ereignisse und Durchfahrten liegen nie in den ersten 0,8 s oder letzten 0,6 s. Durchfahrten sind mindestens 1,4 s sichtbar.
4. **Eindeutig:** Jede Ereignisart, jede Fahrzeugart und jede nach Farbe oder Verbleib gefragte Requisite kommt höchstens einmal vor.
5. **Immer Ablenkung:** Auch eine Zählrunde enthält Ereignis und Durchfahrt. Der Aufbau verrät die Aufgabe nicht.
6. **Tierarten ohne Doppelgänger:** Die `Cast.ts`-Figuren sind selbst Tiere (Fuchs, Panda, Hase, Katze, Koala, Frosch, Bär, Pinguin). „Wie viele Tiere?“ wäre strittig. Gefragt wird deshalb nach der Art, und keine Tierart der Szene gleicht einer Figur.

**Farben:** sechs klar benennbare Töne. Rot/Grün und Blau/Lila bilden je ein Paar, und in den vier Antworten steht aus jedem Paar genau eine Farbe, dazu Gelb und Weiß. So bleiben die Antworten auch bei Rot-Grün-Schwäche unterscheidbar.
Gezogen wird erst die Gruppe (Rot/Grün, Blau/Lila, Gelb, Weiß), dann die Farbe, sonst wären die Paarfarben häufiger richtig. Für `diff` wechselt nie eine Farbe zu ihrem Partner.
**Ballons** tragen nur Rot, Grün, Blau, Lila oder Gelb, nie Weiß, und je Szene höchstens eine Farbe aus jedem Paar.

**Plätze:** Figuren stehen in eigenen Spalten neben dem Tisch und nie davor, die Mitte vorn gehört den Tieren. Diese haben unterschiedliche Tiefen und je Platz eine feste Blickrichtung. Zum Tisch gehen nur Figuren aus der hinteren Reihe. Entgegenkommende Fahrzeuge fahren auf getrennten Spuren, Fahrzeuge folgen einander mit mindestens 0,9 s Abstand.
Dieb und Tollpatsch kommen nie in derselben Szene vor (sie stünden sich im Weg), Tanzen und Hüpfen auch nicht (zu ähnlich).

### 2.3 Die fünf Aufgabentypen

| Typ | Beispielfragen | Lösung aus dem Plan | Falsche Antworten |
|---|---|---|---|
| `count` | „Wie viele Enten waren zu sehen?“ · „Wie viele rote Luftballons gab es?“ | Anzahl der `items` nach Art und ggf. Farbe, 2–8 | vier aufeinanderfolgende Zahlen ab 1, Lage der Lösung zufällig, aufsteigend sortiert |
| `event` | „Wer hat den Kuchen stibitzt?“ · „Wer hat die Vase umgestoßen?“ | `who` des Ereignisses | drei andere Figuren der Szene, bevorzugt solche mit eigenem Ereignis |
| `detail` | „Welche Farbe hatte das vorbeifahrende Auto?“ · „Was fuhr vorbei?“ · „Wer trug den Zylinder?“ · „Welches Symbol war auf dem Schild?“ | `passes`, `wears`, `sign`, `color` | Farben nach 2.2, sonst bevorzugt Werte, die an anderer Stelle vorkamen |
| `missing` | „Welcher Gegenstand ist verschwunden?“ | einziges Item aus A, das in B fehlt | drei Requisiten, die in beiden Szenen stehen |
| `diff` | „Was hat sich verändert?“ | einzige Abweichung: Farbe, getauschtes Objekt oder umgesetzte Figur | drei Aussagen gleicher Bauart über Unverändertes, gemischte Arten |

- Antworten bei `diff` nennen nur Objekt und Art: „Der Sonnenschirm hat eine andere Farbe“, „Die Vase wurde ausgetauscht“, „Der Panda steht woanders“. Mit „ist jetzt grün“ ließe sich allein aus Szene B ausschließen.
- **Vergleichsrunden:** Szene A enthält nur Ereignisse ohne bleibende Wirkung (jonglieren, tanzen, hüpfen), höchstens eins, und höchstens eine Durchfahrt. In B stehen alle wieder an ihrem Platz, `acts` und `passes` sind leer.
  Beides dauert hier 2 s, damit es in die kurze Szene A passt.
  A und B unterscheiden sich bei `items` und `actors` in genau einem Eintrag. Umgesetzte Figuren rücken mindestens 2 m weit.
- Bei `diff` kommt jede Art der Änderung in den Antworten vor und eine doppelt. Die doppelte ist nur in der Hälfte der Fälle die richtige Art, so verrät die Verteilung nichts.
- Bei allen Typen außer `count` wird die Reihenfolge der Antworten gemischt.

### 2.4 Kulissen

| Kulisse | Bild | Requisiten (Auswahl) | Tiere | Durchfahrt | Ereignisse mit Wirkung |
|---|---|---|---|---|---|
| **Party-Wohnzimmer** (`party`) | Tafel mit Kuchen, Sofa, breites Fenster zur Straße | Geschenk, Stehlampe, Gitarre, Globus, Teekanne, Vase, Radio, Wanduhr, Kaktus | Hund, Schildkröte, Papagei | Auto, Bus, Fahrrad hinter dem Fenster | Kuchen stibitzen, Vase umstoßen, Teller fallen lassen |
| **Marktplatz** (`markt`) | Café, zwei Stände, Straße hinten | Kürbis, Brezel, Käserad, Waage, Sonnenschirm, Gießkanne, Schubkarre, Drehorgel, Fass | Taube, Hund, Huhn | Auto, Traktor, Roller | Brezel stibitzen, Blumentopf umstoßen, Eis fallen lassen |
| **Stadtpark** (`park`) | Teich, Picknicktisch mit kariertem Tuch, Parkmauer, Weg hinten | Picknickkorb, Melone, Fußball, Regenschirm, Radio, Vogelhaus, Laterne, Angel, Schlauchboot | Ente, Igel, Eichhörnchen | Fahrrad, Auto, Eiswagen | Melone stibitzen, Korb umstoßen, Ballon fliegen lassen* |

Ballons gibt es überall. *Der wegfliegende Ballon ist türkis, trägt eine Schleife und zählt nie mit, gefragt wird nur nach Farben aus 2.2.
Wer etwas stibitzt, läuft zum Tisch, greift zu, hält die Beute hoch und läuft an seinen Platz zurück. Das ist auch aus 3 m eindeutig.
Je Kulisse sind mindestens 14 Requisiten nötig, jede mit eigener Silhouette. Namen samt Artikel und Mehrzahl stehen neben den Plätzen in `eyesSets.ts`.

## 3. Server, Protokoll und Zero-Leak

### 3.1 Dateien

```text
src/shared/eyes.ts             Typen, Konstanten, Stufen, pointsFor
src/shared/eyesSets.ts         Kulissen: Kamera, Stellplätze, Fahrspur, Namen; screen() projiziert einen Platz ins Bild
src/server/eyes/eyes.ts        Klasse Eyes: Takt, act(), view(), carry(), dispose()
src/server/eyes/scene.ts       makeRound, Bauplan und Szene B
src/server/eyes/ask.ts         Fragen, Claims, holds
src/server/eyes/view.ts        einzige Stelle für Ansichten
src/server/bots/games/eyes.ts  Bot-Adapter
src/client/eyes/EyesGame.tsx   Weiche TV/Handy
src/client/eyes/{Screen,Stage,Plan2d,Pad}.tsx, clock.ts, sound.ts, eyes.css
src/client/eyes/{timeline,juggle}.ts   Posen und Orte je Szenenzeit
src/client/eyes/reveal.ts      Auflösung: Zähltakt, Ausschnitt und Markierungen, rein aus der Zeit
src/client/eyes/marks.ts       Nummern, Ringe, Lichtkegel als HTML über der Bühne, für 3D und 2D
src/client/eyes/show.ts        was die Bühne gerade zeigt, Wechsel nur hinter dem Vorhang
src/client/eyes/scene/{scene,Sets,craft,Props,Goods,Pets,Actors}.ts
src/client/eyes/scene/content.ts       Aufbau und Haltung einer Szene, ohne WebGL
src/client/eyes/scene/{flat,raster}.ts 2D-Ersatz mit eigenem Software-Renderer
tests/eyes.test.ts
```

### 3.2 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.eyes`, `"eyes"` in `start`, Event `eyes(id, step, action)` |
| `src/shared/gameCatalog.ts` | Eintrag „Augen auf!“ in `show`: 2–8, „1–3 Min.“, Tags `3D`, `Beobachten`, `Tempo`; dazu `allGameKinds` |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, Startzweig (nach einer Vorgängerpartie direkt `begin`), Aufräumen in `lobby`, `platformer`, allgemeinem Teil und `leave` |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`; Adapter |
| `src/client/main.tsx` | Routing und `gameId`-Kette |
| `src/client/music.ts` | Track `eyes` und Zweig in `resolveMusic` (M2) |
| `tests/leave.test.ts`, `bots.test.ts`, `music.test.ts` | je die Einträge für das neue Spiel; `catalog.test.ts` leitet alles aus dem Katalog ab |

`src/client/studio/Cast.ts` und `src/client/hunt/models.ts` bleiben unverändert.
skribbl.io (`scribble`) ändert zurzeit im selben Arbeitsverzeichnis fast dieselben zentralen Dateien. „Augen auf!“ entsteht deshalb im eigenen Worktree `couch-console-eyes` (Branch `feat/eyes-open`); beim Zusammenführen bleiben in den zentralen Dateien beide Seiten stehen.

### 3.3 Aktionen und Ansicht

```ts
export type EyesAction =
  | { type: "setup"; rounds: 3 | 5 | 7 } | { type: "begin" } // Host in setup
  | { type: "ready" }                                        // Host in intro: Szene steht hinter dem Vorhang
  | { type: "lock"; choice: number };                        // Teilnehmer in answer, 0..3, einmalig

export type EyesOption = { text: string; color?: EyesColor; character?: number };

export type EyesView = {
  id: string; step: number;
  phase: "setup" | "intro" | "watch" | "answer" | "reveal" | "finished";
  round: number; rounds: 3 | 5 | 7; finale: boolean;
  paused?: "tv" | "players";
  clock?: { left: number; total: number };                   // nur answer
  seats: { seat: number; name: string; character: number; online: boolean; points: number; locked: boolean }[];
  problem?: string;                                          // setup: warum „Los geht’s“ gesperrt ist
  ask?: { text: string; options: EyesOption[] };             // answer, reveal
  stage?: { beat: "a" | "cut" | "b"; elapsed: number; plan: EyesPlan }; // nur TV: intro, watch
  reveal?: {                                                 // TV ab reveal, Handys ab settled
    correct: number;
    answers: { seat: number; choice?: number; points: number }[];
    scene?: { a: EyesPlan; b?: EyesPlan; target: EyesTarget; elapsed: number }; // nur TV
  };
  champions?: number[];                                      // finished
  me?: { locked: boolean };                                  // fehlt bei Zuschauern
};

export type EyesTarget =
  | { type: "items"; ids: number[] } | { type: "act"; index: number } | { type: "pass"; index: number }
  | { type: "actor"; who: number } | { type: "change"; a?: number; b?: number; who?: number }; // ID in A bzw. B oder Figur
```

### 3.4 Zero-Leak

`view.ts` baut jedes Feld einzeln auf. Frage, Typ, Lösung, Plan B und fremde Antworten liegen bis zu ihrer Freigabe nur in `#secret` und stehen nie in Logs.

| Phase | TV | Handys und Zuschauer |
|---|---|---|
| `intro`, `watch` | neutraler Plan der **gerade gezeigten** Szene, sonst nichts. Plan B kommt erst mit `cut` | kein Plan, keine Frage, nur Phase und Runde |
| `answer` | Frage, Antworten, wer eingeloggt ist. **Kein Plan**, der TV behält seine Szene hinter dem Vorhang | dasselbe, dazu `me.locked`. Die eigene Wahl steht nicht darin |
| `reveal` | alles | bis `settled` wie `answer`, danach Lösung, Antworten und Punkte, nie Pläne |

- Dass ein Vergleich läuft, sehen alle gleichzeitig am Vorhang. Vorher fehlt in der Ansicht jeder Hinweis darauf, auch über eine Restzeit.
- Beide Projektionen für `watch` und `answer` bekommen die Lösung gar nicht erst übergeben. Der Test prüft Nichtinterferenz: Zwei Runden mit gleichem Plan und verschiedener Frage ergeben in `watch` identische Ansichten, zwei mit gleicher Frage und anderer Lösung in `answer`.

### 3.5 Uhr und Ausfälle

Ein 100-ms-Takt mit `.unref()` zählt alle Fristen. `notify()` läuft nur bei Phasen- und Szenenwechsel, Einloggen, Pause und einmal bei 5 s Rest für die Musik.

| Fall | Verhalten |
|---|---|
| TV offline | `paused: "tv"`, alle Fristen stehen |
| Kein Teilnehmer online | `paused: "players"`, ebenso |
| Pause in `intro` oder `watch` | Vorhang zu. Danach beginnt dieselbe Runde in derselben Kulisse mit **neuem Plan**, neuer Aufgabe und `intro`. Eine halb gesehene oder eingefrorene Szene wäre unfair. Der neue Plan entsteht schon beim nächsten Takt der Pause, der TV baut ihn nach der Rückkehr auf und meldet erst dann `ready`. **[Annahme]** |
| Pause in `answer` oder `reveal` | läuft an derselben Stelle weiter |
| Handy in `answer` offline | hält die Runde höchstens 3 s auf (`graceMs`, gezählt ab der Trennung, auch wenn sie vor `answer` lag), bis Ablauf der Uhr kann es zurückkehren und noch antworten |
| Reconnect | normale Ansicht; eingeloggt bleibt eingeloggt, der TV baut in `reveal` die Szene neu auf |
| `leave`, neue Partie, Endstand | `dispose()` stoppt den Takt |

### 3.6 Bots

`TurnAdapter<EyesView>`: loggt in `answer` nach der Denkzeit `read` eine zufällige der vier Antworten ein (Schlüssel `step`). In Pause, ohne `me` und nach dem Einloggen ruht er.
Er sieht nur seine Handy-Ansicht und trifft deshalb im Schnitt jede vierte Frage. Mehr ginge nur mit Lösung im Adapter, und die bleibt dort tabu. `<BotTag seat />` steht am TV neben jedem Namen.

## 4. TV

### 4.1 Bild

```text
watch                                              answer
┌────────────────────────────────────────────┐     ┌────────────────────────────────────────────┐
│ Runde 3 von 5                              │     │ ▒▒ Welche Farbe hatte das Auto?       0:09 │
│                                            │     │ ▒                                        ▒ │
│            3D-Szene, bildfüllend           │     │ ▒  A ● Rot            B ● Gelb           ▒ │
│                                            │     │ ▒  C ○ Weiß           D ● Blau           ▒ │
│ ⚙                                          │     │ ⚙     [Ada ✓] [Ben …] [Cem ✓] [Dana BOT ✓] │
└────────────────────────────────────────────┘     └────────────────────────────────────────────┘
```

- Der Vorhang ist ein DOM-Overlay über der Bühne, gilt also auch im 2D-Fallback und deckt ohne Lücke ab, bis die Szene bereit ist. Er öffnet und schließt in 0,4 s. Solange er zu ist, wird nicht gerendert.
- Unten links bleiben 72 × 72 px für das Zahnrad frei. Dort und unter der Rundenanzeige liegt kein Stellplatz.
- Punkte erscheinen erst mit `settled`, danach die Rangliste dieser Runde.

### 4.2 Szene

- **Aufbau:** `useScene` lädt `scene/scene.ts` per `import()`, schon im Setup. Ein Renderer und ein `kit(true)` leben für die ganze Partie, je Runde wird nur der Szeneninhalt getauscht. `startLoop` mit 60 Bildern und Qualitätsstufen wie bei Bumper Balls.
- **Zeit:** `timeline.ts` ist eine reine Funktion von Plan und Szenenzeit und liefert alle Posen und Orte. So kann die Auflösung jede Stelle wiederholen, und 3D und 2D zeigen dasselbe. `clock.ts` läuft lokal weiter und setzt nur bei neuer Phase, neuem `beat` oder ab 400 ms Abweichung neu an.
- **Figuren:** `candidate(k, id, turn, true)` mit eigenen Beinen und Posen über `parts`, Muster `ice/scene/Figures.ts`. Hüte, Schals und Beute hängen als eigene Gruppen an `head` bzw. `arms`.
- **Look:** heller Diorama-Stil mit abgesetztem Sockel und weichem Hintergrund. ACES, Himmelslicht plus drei gerichtete Lichter: warme Sonne, kühle Aufhellung, Randlicht. Werte je Kulisse in `Sets.ts` nach dem Vorbild von `looks.ts`.
  Die Sonne wirft echte weiche Schatten (eine Schattenkarte, 2048²). Nur Gruppen mit `userData.casts` und der Szeneninhalt werfen, Wände und Hintergrund empfangen nur. Fahrzeuge empfangen keine, Ballons werfen nur im Wohnzimmer welche. Unter jedem Objekt liegt zusätzlich ein zarter Kontaktschatten.
  Oberflächen (Dielen, Tapete, Pflaster, Wiese, Teich, Laub, Himmel) malt `scene/craft.ts` beim Aufbau auf Canvas-Texturen mit festem Zufall. Deko bleibt blasser als alles, wonach gefragt wird. ACES entsättigt, die sechs Fragefarben werden deshalb am fertigen Bild abgestimmt.
- **Kamera:** steht in `watch` still, damit nichts aus dem Bild rutscht. Bei anderem Seitenverhältnis bleibt die Breite vollständig sichtbar.
- **Budget:** höchstens 150 Draw-Calls und 200 000 Dreiecke. Starre Gruppen laufen über `batch`.
- **Aufräumen:** je Runde Geometrien des Inhalts, am Ende `release(renderer, scene, [k, …], report)` mit `track("eyes")`. `window.__couch3d` zeigt, ob etwas liegen bleibt.

### 4.3 Auflösung

| Aufgabe | Bild |
|---|---|
| `count` | Nummern 1, 2, 3 … ploppen von links nach rechts an den gezählten Objekten auf, bei Ballons an der Schnur, alles andere wird blasser. Die letzte steht spätestens nach 2,3 s |
| `event` | Ausschnitt mit dem ganzen Schauplatz und Ring um die Figur, das Ereignis läuft noch einmal ab, danach Fahrt zur Figur, Lichtkegel und Name |
| `detail` | Durchfahrt in halbem Tempo mit Kameraschwenk, andere Fahrzeuge fehlen; bei Hut, Schild oder Requisite Fahrt dorthin, Ring und Lichtkegel. Mit `settled` steht die Lösung als Wort daran |
| `missing`, `diff` | Szene wechselt alle 1,2 s zwischen „Vorher“ und „Nachher“ (0,9 s waren zum Lesen zu kurz). Ring und Wort in beiden Bildern: „Der Globus“ → „Weg!“, „Rot“ → „Blau“, „Stand hier“ → „Steht jetzt hier“. Leere Stellen sind gestrichelt |

„Kamerafahrt“ heißt hier: Die Kamera bleibt stehen, `cropOf` vergrößert einen Ausschnitt ihres Bildes (bis 2,2-fach). So ist nie zu sehen, was neben der Kulisse liegt.

Die richtige Antwort leuchtet nach 2,5 s auf, darunter stehen die Figuren derer, die sie gewählt haben. Langsamer als 3 Hz bleibt jeder Wechsel, ein echtes Flimmern gibt es nicht.

### 4.4 Fallback und weniger Bewegung

- **Ohne WebGL** oder nach `webglcontextlost` zeichnet `Plan2d.tsx` denselben Plan auf eine 2D-Canvas. `scene/flat.ts` nutzt dafür dieselben Bauteile, Posen und Markierungen wie die 3D-Bühne, `scene/raster.ts` rechnet sie ohne Grafikkarte in Bilder.
  Die Kulisse entsteht einmal je Szene, danach wird nur neu gerechnet, was sich bewegt (höchstens 30 Bilder je Sekunde, ohne Schatten und Wippen). Alle fünf Aufgaben bleiben lösbar.
- **`prefers-reduced-motion`:** Ereignisse und Durchfahrten laufen, denn sie sind Spielinhalt. Es entfallen Wippen, Kamerafahrten und Vorhangbewegung (kurze Überblendung). Vorher und Nachher wechseln nur einmal, statt der Fahrt gibt es einen Schnitt, und die Nummern erscheinen ohne Ploppen.

### 4.5 Ton (nur TV)

`sound.ts` nach dem Muster von `ice/sound.ts`: Web Audio über `output(ctx)`, ausgelöst durch Übergänge der Host-Ansicht, stumm beim ersten Stand und kurz nach dem Wiederverbinden, `dispose()` beim Verlassen.

- Vorhang-Swoosh auf und zu, Einlogg-Plopp je Spieler, Tick-Tack in den letzten 5 s, Zählton je Nummer, Fanfare, wenn jemand richtig lag, sonst ein absteigendes „Wah-wah“.
- Der Zählton steigt mit jeder Nummer eine Stufe. Bild und Ton nehmen den Takt aus `countAt` in `reveal.ts`.
- In `watch` gibt es keine Klänge zu Ereignissen. Sie würden verraten, wo man hinschauen soll.
- **Musik:** Track `eyes`, schleichender Detektiv-Loop in Moll mit gezupftem Bass (112 / Rush 132 / ruhig 100 BPM). `watch` und `answer` `normal`, ab 5 s Rest `rush`, sonst `calm`, in der Pause inaktiv.

## 5. Handy

```text
Hochformat 390 × 844            nach dem Tippen          Querformat 844 × 390
┌──────────────────────┐        ┌──────────────────┐     ┌──────────────────────────────────┐
│ Welche Farbe    0:09 │        │                  │     │ Welche Farbe hatte das Auto? 0:09│
│ hatte das Auto?      │        │   Eingeloggt     │     │ ┌──────────────┐┌──────────────┐ │
│ ┌──────────────────┐ │        │                  │     │ │ A  ● Rot     ││ B  ● Gelb    │ │
│ │ A  ● Rot         │ │        │   Warte auf      │     │ └──────────────┘└──────────────┘ │
│ ├──────────────────┤ │        │   die anderen    │     │ ┌──────────────┐┌──────────────┐ │
│ │ B  ● Gelb        │ │        │                  │     │ │ C  ○ Weiß    ││ D  ● Blau    │ │
│ │ C …  D …         │ │        │                  │     │ └──────────────┘└──────────────┘ │
└──────────────────────┘        └──────────────────┘     └──────────────────────────────────┘
```

- **Reines 2D.** Handys laden weder Three.js noch Szenen-Code. Wurzel mit `100dvh`, `touch-action: none`, `user-select: none`, ohne Scrollen, `env(safe-area-inset-*)` beachtet.
- `intro`, `watch`: „Schau auf den Fernseher!“, sonst nichts.
- `answer`: Buchstabe A–D und Kachelfarbe auf TV und Handy gleich. **Bei Farbfragen sind die Kacheln neutral** und zeigen ein großes Farbfeld mit Namen, sonst stünde „Rot“ auf einer blauen Fläche. Bei Figuren steht `Avatar` neben dem Namen.
- `onPointerDown` plus `onClick` mit `detail === 0`. Die ersten 250 ms sind gesperrt, damit kein Tipp aus der Wartezeit durchrutscht.
- Der Tipp deckt sofort alles mit „Wird eingeloggt …“ ab, mit `me.locked` heißt es „Eingeloggt – warte auf die anderen“. Die Abdeckung nennt die eigene Wahl nicht. Bricht die Verbindung vor der Bestätigung ab, kehren die Kacheln zurück.
- `reveal`: bis `settled` „Schau auf den Fernseher!“, danach „Richtig! +873“ oder „Leider falsch“ mit der Lösung und dem Platz in der Rangliste. Statuswechsel über `aria-live`.
- **Zuschauer:** Hinweis auf die nächste Partie, in `answer` die Frage ohne Kacheln, danach Lösung und Rangliste. Nichts davon steht nicht auch am Fernseher.

## 6. Meilensteine und Prüfung

**M1 – spielbarer Kern:** Zustandsautomat, `makeRound` mit `count`, `detail` und `event` auf Stufe 1 im Party-Wohnzimmer, `holds`, Zero-Leak-Ansichten, `ready`, Registrierung samt Eintrag in `leave.test.ts`, 3D-Bühne mit Figuren, Vorhang, einfachem Ring als Auflösung und `release`, Handy im Hochformat.
Ohne WebGL steht vorerst nur ein Hinweis. → `npm run typecheck`

**M2 – vollständiger Inhalt:** Marktplatz und Stadtpark, `missing` und `diff`, Stufen, Aufgabenfolge und Finale, Bot-Adapter mit `<BotTag />`, `sound.ts` und Musik-Track, Einträge in `bots.test.ts` und `music.test.ts`. → `npm run typecheck`

**M3 – Feinschliff:** Licht und Farben, Auflösungen aus 4.3, `Plan2d.tsx`, `prefers-reduced-motion`, Handy im Querformat, Zuschauer-Ansicht. → `npm run typecheck`

**M4 – Ausfälle und Tests:** Pausen und Neustart der Runde, Schonfrist, Reconnect, `tests/eyes.test.ts`, README (Regeln, ausgeführte Prüfungen) und Absatz in `CLAUDE.md`. Danach einmalig:

```powershell
npm run typecheck
npm run build
node --test tests/eyes.test.ts tests/catalog.test.ts tests/leave.test.ts tests/music.test.ts tests/bots.test.ts
```

Kein Browser-Skript, keine Massensimulation, kein Vitest. Ob Szenen gut lesbar sind, zeigt nur das Ansehen am Fernseher, das ersetzt kein Test.

**`tests/eyes.test.ts`** (`node:test`, `t.mock.timers`), bewusst schlank:

1. Für alle fünf Typen, drei Kulissen und erlaubten Stufen mit je vier Seeds: gleicher Seed, gleiche Runde, vier verschiedene Antworten, genau eine nach `holds` richtig, `target` zeigt auf die Lösung.
   Dazu die Ruhe am Vorhang und bei Vergleichen genau eine Abweichung und eine ruhige Szene B. Aufgabenfolge und Stufen für 3, 5 und 7 Runden.
2. Punkte bei voller, halber und abgelaufener Zeit, bei falscher und fehlender Antwort, Verdopplung im Finale.
3. Zero-Leak: Feldlisten jeder Ansicht für TV, Spieler und Zuschauer, Plan B erst ab `cut`, Handys nie mit Plan. Wer was tippt, ändert vor `reveal` keine Ansicht.
4. Ablauf: ungültige und doppelte Aktionen, vorzeitiges Ende, Zeitablauf, `ready` und 8-s-Grenze, Schonfrist, neuer Plan nach Pause in `intro` und `watch`, Fortsetzung in `answer` und `reveal`, Revanche.
5. Nach `dispose()` und im Endstand läuft kein Takt mehr.
6. Über echte Verbindungen: Wiederverbinden, verspätete Trennung, TV-Pause, „Nochmal“ und `leave` in jeder Phase.

## 7. Entschiedene Fragen (24.12.2026)

1. **Zählfragen nach Tierart**, nie „Wie viele Tiere?“, weil die Figuren selbst Tiere sind (2.2, Regel 6).
2. **Sichtzeit im Vergleich:** A und B teilen sich die Sichtzeit der Stufe, 4 + 3 s bzw. 3,5 + 2,5 s (1.3).
3. **Drei Kulissen**, dafür dicht ausgestattet (2.4). Eine vierte braucht später nur einen Eintrag in `eyesSets.ts` und einen Aufbau in `Sets.ts`.
