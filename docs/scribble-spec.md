# Spec: „skribbl.io“ – Live zeichnen und raten

Stand: 24.12.2026 · Status: freigegeben, M1 und M2 umgesetzt, im Browser noch nicht geprüft · Titel „skribbl.io“ (Deutsch und Englisch) · intern `kind: "scribble"`, Raumfeld `room.scribble`, CSS unter `.scribble`

Eine Person zeichnet am Handy ein geheimes Wort, der TV zeichnet live mit, alle anderen tippen ihre Lösung. 2–8 Personen, reines 2D.
Technische Vorlage ist Drawful (`draw`). Dessen Dateien bleiben unverändert. Eigene Festlegungen sind mit **[Annahme]** markiert.

**Nicht enthalten:** Flood-Fill, Hintergrundfarbe, End-Awards, Galerie, eigene Wörter in der Lobby, Reaktionen.

## 1. Regeln

### 1.1 Setup (TV)

| Option | Werte | Standard |
|---|---|---|
| Sprache | Deutsch / English | Deutsch |
| Wort-Packs (mindestens eins) | Packs der Sprache, ggf. eigenes Pack | `klassik` bzw. `en-classic` |
| Runden | 1 / 2, jeder zeichnet einmal pro Runde | 1 |

- Fest und ohne Schalter: Wortwahl 10 s, Zeichenzeit 80 s, Auflösung 4 s, automatische Hinweise.
- Ein Sprachwechsel setzt die Packs auf den Standard der Sprache.
- Mitspieler sind alle beim `start` Verbundenen, „Los geht’s“ nimmt die dann Verbundenen mit (mindestens zwei). Wer später kommt, sieht „Du bist bei der nächsten Partie dabei.“
- Gesperrt ist „Los geht’s“ auch, wenn die Packs weniger als `Spieler × Runden + 2` Wörter enthalten. Der TV nennt den Grund.
- Eine Revanche übernimmt Sprache, Packs, Runden und die Liste schon gezeichneter Wörter und landet wie bei Drawful im vorausgefüllten Setup. **[Entschieden 24.12.2026]**

### 1.2 Ablauf

```text
setup ─begin─▶ choose ─Wort gewählt / Zeit─▶ paint ─alle erraten / Zeit / Host─▶ reveal ─┬─▶ finished
                 ▲ └─ Zeichner offline / Host ─▶ nächster Zug                            │
                 └───────────────────────── nächster Zeichner ───────────────────────────┘
```

1. **`choose` (10 s):** Der Zeichner sieht drei Wörter. Nach Ablauf wählt der Server eins davon. Die Reihenfolge der Zeichner wird bei „Los geht’s“ ausgelost und gilt für beide Runden. **[Annahme]**
2. **`paint` (80 s):** Zeichnen und Raten gleichzeitig. Endet sofort, wenn mindestens ein Rater getroffen hat und kein verbundener Rater mehr offen ist.
3. **`reveal` (4 s):** Wort, fertiges Bild und Punkte dieses Zugs. Danach nächster Zeichner oder `finished` mit Rangliste, „Revanche“ und „Zur Spielauswahl“. Gleichstand an der Spitze ist ein geteilter Sieg.

Ein Zug dauert höchstens 94 s, eine Runde also rund 3 Minuten zu zweit und 12,5 Minuten zu acht.
`step` steigt bei jedem Phasenwechsel. Jede Aktion nennt den erwarteten `step`, Verspätetes läuft ins Leere.

### 1.3 Wortmaske und Hinweise

- TV und Rater sehen je Buchstabe einen Strich; Leerzeichen und Bindestriche stehen offen da.
- Höchstens `floor(0,4 × Buchstaben)` werden aufgedeckt: die aufgerundete Hälfte bei 50 % Restzeit (40 s), der Rest bei 25 % (20 s). Positionen zufällig.
- Der Server verschickt die fertige Maske, nie das Wort mit einer Liste verdeckter Stellen.

### 1.4 Raten

`judge(guess, word)` in `src/shared/scribble.ts` ist die einzige Wertung und liefert `hit`, `near` oder `miss`.

- **Schlüssel:** baut auf `titleKey` aus `shared/draw.ts` auf (Kleinschreibung, `ß→ss`, Satzzeichen und führender Artikel weg) und entfernt Leerzeichen. Jeder Text hat zwei Schlüssel, einmal mit `ä→ae` und einmal mit `ä→a`.
- **`hit`:** Ein Schlüssel stimmt überein. „Känguru“, „Kaenguru“ und „kanguru“ treffen alle.
- **`near`:** Levenshtein 1 ab 5 Buchstaben, höchstens 2 ab 8. Ebenso, wenn der Tipp die Lösung enthält (als eigenes Wort oder ab 4 Buchstaben auch als Wortteil), sonst stünde sie mit „großer Hund“ im Ticker.
- **`miss`:** alles andere.

| Ergebnis | Eigenes Handy | TV |
|---|---|---|
| `hit` | „Erraten! +420“, Eingabe gesperrt | „Ada hat es erraten!“, nie das Wort |
| `near` | „Knapp daneben!“ | nichts |
| `miss` | „Leider nein“ | Name und Tipp kurz im Ticker |

Zwischen zwei Tipps liegt je Platz 1 s. Das Handy sperrt so lange das Absenden und behält den Text, der Server ignoriert Schnelleres.

### 1.5 Punkte

- **Rater:** `100 + 10 × round(40 × Restzeit / 80 s)`, also 100–500.
- **Zeichner:** `500 × Treffer / (Treffer + verbundene Rater ohne Treffer)`, auf Zehner gerundet. Wer offline ist und nicht getroffen hat, senkt die Quote nicht. **[Entschieden 24.12.2026: Höchstwert 500]**
- Der Punktestand ändert sich erst mit `reveal`.

### 1.6 Ausfälle

| Fall | Verhalten |
|---|---|
| TV offline | `paused`: Uhr und Aktionen ruhen |
| Weniger als zwei Mitspieler online | `waiting`: Uhr steht, der Host kann überspringen oder beenden |
| Zeichner offline in `choose` | Ist er bei Ablauf der 10 s nicht zurück, entfällt der Zug ohne Auflösung |
| Zeichner offline in `paint` | Uhr läuft weiter, nach 10 s am Stück offline folgt `reveal`; erzielte Treffer zählen |
| Rater offline | hält das Zugende nicht auf |
| Host: „Zug überspringen“ | `choose` → nächster Zug, `paint` → `reveal` (mit Rückfrage per zweitem Klick), `reveal` → weiter. Der Knopf steht in diesen Phasen immer bereit, auch wenn der Zeichner online ist |
| Reconnect | TV und Zeichner erhalten mit der normalen Ansicht das komplette Bild |

`paused` und `waiting` werden wie bei Drawful aus den Verbindungen abgeleitet, nicht gespeichert.

## 2. Live-Canvas

### 2.1 Format

```ts
export type ScribbleStroke = {
  c: number;   // 0..11 Farbe, 12 = Radierer (Papierfarbe)
  w: 0 | 1 | 2; // 8, 20, 48 Einheiten breit
  p: number[]; // x0, y0, x1, y1, … ganzzahlig 0..1000
};
```

Gleiches quadratisches Papier wie bei Drawful, `grid`, `maxStrokes` (200), `maxStrokePoints` (300) und `maxPoints` (4000) kommen aus `shared/draw.ts`.
Zwölf feste Farben: Schwarz, Grau, Braun, Rot, Orange, Gelb, Hell- und Dunkelgrün, Hell- und Dunkelblau, Lila, Rosa. Der Radierer ist ein normaler Strich.

### 2.2 Übertragung

```ts
{ type: "ink"; at: number; from: number; c: number; w: number; p: number[] } // at = Strichindex, from = Punktindex
{ type: "undo" }  // letzter Strich, beliebig oft
{ type: "clear" } // alles; am Handy erst mit zweitem Tipp
```

- Das Handy schickt alle 80 ms die neuen Punkte und den Rest beim Absetzen, höchstens 60 Punkte je Aktion. Jedes Stück wird vorher mit `simplify` ausgedünnt. Ab 300 Punkten beginnt am letzten Punkt ein neuer Strich.
- `readInk` ist die einzige Prüfung und baut die Aktion feldweise neu auf. `applyInk` hängt das Stück an, am Server wie am Handy, und nimmt nur zwei Fälle an: neuer Strich (`at` = Anzahl, `from` = 0) oder Fortsetzung des letzten genau an dessen Ende. Alles andere wird ignoriert.
- **Nicht `volatile`**, anders als bei Sticks: Ein verlorenes Stück risse eine Lücke, die alle folgenden ungültig macht.
- **Es gilt immer der Server.** Das Handy übernimmt `me.strokes` nur beim Einhängen und nach Unterbrechung oder Pause. Offline und in der Pause ist die Fläche gesperrt, einen Abgleich wie in `Sketch.tsx` braucht es nicht.

### 2.3 Gezieltes Senden mit `push(seat)`

`notify()` schickt alle Ansichten an alle. Bei zwölf Strichstücken pro Sekunde bekäme auch der Zeichner jedes Mal sein ganzes Bild zurück. `Scribble` erhält deshalb von `lobby.ts` einen
zweiten Callback `push(seat)`, der dieselbe vollständige `view` an genau einen Platz schickt. Es gibt also kein neues Server-Event und keine Delta-Kette.

| Anlass | Empfänger |
|---|---|
| `ink`, `undo`, `clear` | `push(0)` |
| `miss` | `push(0)` und `push(seat)` |
| `near` | nur `push(seat)` |
| Treffer, Hinweis, 10 s Rest, Phasenwechsel | `notify()` |

Gerechnet sind das am TV bei vollem Budget rund 32 kB je Ansicht, also etwa 400 kB/s, bei üblichen Zeichnungen ein Bruchteil.
Der TV zeichnet bei jeder Ansicht das ganze Bild neu, ohne Zwischenbilder.

**Uhr:** Der Server zählt in 250-ms-Schritten, und der TV bekommt beim Zeichnen zwölf Ansichten pro Sekunde. Damit die Anzeige nicht zwischen zwei Sekunden flackert, setzt `useClock` in `scribble/util.ts` nur bei neuem `step`,
bei Pausenwechsel oder ab 400 ms Abweichung neu an.

## 3. Server, Protokoll und Bots

### 3.1 Dateien

```text
src/shared/scribble.ts                Typen, Konstanten, Farben, readInk, applyInk, maskOf, judge, Punkteformeln
src/server/scribble/scribble.ts       Klasse Scribble: 250-ms-Takt, act(), view(seat), carry(), dispose()
src/server/scribble/words.ts          Laden, packProblems, loadCustom, Ziehen (Muster draw/prompts.ts)
src/server/scribble/words/*.json      klassik, schwer, en-classic, en-hard
src/server/bots/games/scribble.ts     Bot-Adapter
src/client/scribble/ScribbleGame.tsx  Weiche TV/Handy
src/client/scribble/Screen.tsx        TV
src/client/scribble/Pad.tsx           Handy: Wortwahl, Raten, Warten, Zuschauer
src/client/scribble/Sketch.tsx        Zeichenfläche mit Werkzeugen
src/client/scribble/parts.tsx         Uhr, Wortmaske, Rangliste, Hinweisfläche
src/client/scribble/paint.ts          paint und paintStroke für 13 Farben und 3 Pinsel
src/client/scribble/{util,i18n,sound}.ts, scribble.css
tests/scribble.test.ts
```

**Aus `draw` importiert:** `fit`, `simplify` (`client/draw/paint.ts`), `calm`, `seatColor`, `time` (`client/draw/util.ts`), `titleKey`, `grid` und die Grenzen (`shared/draw.ts`).
**Klein nachgebaut**, weil dort fest an vier Farben und zwei Pinsel gebunden oder nicht exportiert: `paint`/`paintStroke`, `useClock`, Levenshtein.

### 3.2 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.scribble`, `"scribble"` in `start`, Event `scribble(id, step, action)` |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, eigener Startzweig mit `push`, Aufräumen in `lobby`, `platformer`, allgemeinem Teil und `leave` |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter |
| `src/shared/gameCatalog.ts` | Eintrag nach `draw`: `show`, 2–8, „3–13 Min.“, Tags `2D`, `Zeichnen`, `Raten`; dazu `allGameKinds` |
| `src/client/main.tsx` | Routing und `gameId`-Kette; der Lobby-Hinweis („alle anderen ab zwei“) stimmt schon |
| `src/client/music.ts` | Track `scribble` und Zweig in `resolveMusic` (M2) |
| `.gitignore` | `/src/server/scribble/words/*.local.json` |
| `tests/leave.test.ts`, `bots.test.ts`, `music.test.ts` | je die Einträge für das neue Spiel; `catalog.test.ts` leitet alles aus dem Katalog ab |

### 3.3 Aktionen und Ansicht

```ts
export type ScribbleSetup = { lang: "de" | "en"; packs: string[]; rounds: 1 | 2 };

export type ScribbleAction =
  | { type: "setup"; setup: ScribbleSetup } | { type: "begin" } | { type: "skip" } // Host
  | { type: "choose"; index: 0 | 1 | 2 } | Ink | { type: "undo" } | { type: "clear" } // Zeichner
  | { type: "guess"; text: string }; // Rater

export type ScribbleView = {
  id: string; lang: "de" | "en"; step: number;
  phase: "setup" | "choose" | "paint" | "reveal" | "finished";
  paused: boolean; waiting: boolean;
  turn: number; turns: number; // „Zug 3 von 8“
  clock?: { left: number; total: number };
  seats: { seat: number; name: string; character: number; online: boolean; points: number; solved?: boolean }[];
  drawer?: number;
  mask?: (string | null)[]; // paint; null = verdeckter Buchstabe
  strokes?: ScribbleStroke[]; // paint, reveal; nur TV
  ticker?: { n: number; seat: number; text?: string }[]; // paint; nur TV, letzte fünf; ohne text = Treffer
  reveal?: { word: string; gains: { seat: number; points: number }[] };
  champions?: number[];
  setup?: ScribbleSetup & { available: { id: string; title: string; note: string; count: number }[]; problem?: "players" | "words" };
  me?: { // nur eigenes Handy; fehlt bei Zuschauern
    options?: string[]; // choose, nur Zeichner
    word?: string; strokes?: ScribbleStroke[]; // paint, nur Zeichner
    last?: { n: number; result: "hit" | "near" | "miss"; text: string; points?: number }; // paint, nur Rater
  };
};
```

### 3.4 Zero-Leak

`view(seat)` ist die einzige Stelle für Ansichten und baut jedes Feld einzeln auf.

- `options` und `word` stehen vor `reveal` nur in `me` des Zeichners, nie in Logs.
- Treffer gehen ohne Text an den TV. Ein `near` löst bei niemand anderem auch nur eine Nachricht aus.
- Die übrigen beiden Wörter bleiben auch in `reveal` geheim.
- Rater und Zuschauer erhalten keine Striche, das Bild gibt es am TV.

### 3.5 Bots

`TurnAdapter<ScribbleView, Memory>`, sieht nur `view(seat)` und braucht kein Fernsehbild.

- **Zeichner:** wählt nach `think` ein zufälliges Wort, kritzelt 2–4 gültige Striche (je eine `ink`-Aktion, Schlüssel `step/Anzahl`) und wartet dann.
- **Rater:** tippt alle 10–18 s ein Wort aus den mitgelieferten Packs der Sprache, nie zweimal dasselbe im Zug. In einem von fünf Fällen wählt er eines, das zur Maske passt. So trifft er gelegentlich, ohne die Lösung zu kennen. Beides sind Startwerte.
- Nach einem Treffer ruht er. Wörter aus dem eigenen Pack kennt er nicht.
- **[Entschieden 24.12.2026]** Keine Sonderregel in der Engine: Auch Bot-Züge dauern bis zu 80 s, „Zug überspringen“ kürzt ab.

## 4. Wort-Packs

```json
{ "id": "klassik", "lang": "de", "title": "Klassik", "note": "Für alle", "words": ["Gießkanne", "Känguru"] }
```

| Pack | Wörter | Inhalt |
|---|---|---|
| `klassik` / `en-classic` | je ca. 110 | Gegenstände, Tiere, Orte, Essen |
| `schwer` / `en-hard` | je ca. 70 | Zusammengesetztes, Berufe, Handlungen, einfache Begriffe |

- `packProblems` prüft: Sprache bekannt, 3–24 Zeichen, nur Buchstaben, Leerzeichen und Bindestrich, kein Artikel am Anfang, keine doppelten Schlüssel (auch zwischen den Packs einer Sprache). Fehler in mitgelieferten Packs brechen den Serverstart ab.
- `custom.local.json` (`"id": "custom"`, `lang` optional) wird bei jeder neuen Partie frisch gelesen und bei Fehlern mit Log-Meldung ausgelassen.
- Nur das gewählte Wort gilt als verbraucht. Sind weniger als drei frische übrig, beginnt die Liste neu, ohne die Wörter der laufenden Partie.
- Englische Packs werden eigenständig zusammengestellt, nicht übersetzt.

| Wort | Pack | Maske | Hinweise 40 s + 20 s |
|---|---|---|---|
| Gießkanne | `klassik` | `_ _ _ _ _ _ _ _ _` | 2 + 1 |
| Känguru | `klassik` | `_ _ _ _ _ _ _` | 1 + 1 |
| Achterbahn | `klassik` | `_ _ _ _ _ _ _ _ _ _` | 2 + 2 |
| Flaschenpost | `schwer` | `_ _ _ _ _ _ _ _ _ _ _ _` | 2 + 2 |
| Schlafwandler | `schwer` | `_ _ _ _ _ _ _ _ _ _ _ _ _` | 3 + 2 |
| octopus | `en-classic` | `_ _ _ _ _ _ _` | 1 + 1 |
| lighthouse | `en-classic` | `_ _ _ _ _ _ _ _ _ _` | 2 + 2 |
| ice cream | `en-classic` | `_ _ _   _ _ _ _ _` | 2 + 1 |
| time machine | `en-hard` | `_ _ _ _   _ _ _ _ _ _ _` | 2 + 2 |
| tug-of-war | `en-hard` | `_ _ _ - _ _ - _ _ _` | 2 + 1 |

## 5. Oberfläche

```text
TV 1280 × 720                                        Handy 390 × 844
┌──────────────────────────────────────────────┐     ┌──────────────┐  ┌──────────────┐
│ Zug 2 von 4    _ _ _ E _ _ _          0:38   │     │ Känguru 0:38 │  │ _ _ _ E 0:38 │
│ ┌────────────────────┐   Ben: Hase           │     │ ┌──────────┐ │  │ [Tipp…] [➤]  │
│ │                    │   Cem hat es erraten! │     │ │  Papier  │ │  │              │
│ │    Bild live       │   Dana: Maus          │     │ └──────────┘ │  │ Knapp        │
│ │                    │                       │     │ ●●●●●● Farben│  │ daneben!     │
│ └────────────────────┘                       │     │ ●●●●●●       │  │              │
│ ⚙   [Ada ✎] [Ben] [Cem ✓] [Dana]  [Überspr.] │     │ • ● ⬤ ⌫ ↶ 🗑 │  │              │
└──────────────────────────────────────────────┘     └──────────────┘  └──────────────┘
                                                        Zeichner           Rater
```

- **TV:** Punkteleiste mit `Avatar`, Platzfarbe und `<BotTag seat />`, unten links 72 × 72 px für das Zahnrad frei. In `choose` steht groß „Ada sucht ein Wort aus“, das nächste Bild beginnt leer.
- **Zeichner:** im Querformat Papier links, Werkzeuge rechts. Touchflächen mindestens 44 px. Papier mit `touch-action: none`; Undo und Leeren sind gesperrt, solange der Finger zeichnet.
- **Rater:** Eingabe ganz oben, damit die Bildschirmtastatur nichts verdeckt. Der Fokus bleibt nach dem Absenden im Feld, Autokorrektur ist aus.
- **Schreibweise:** Buchstaben der Maske erscheinen wie im Pack, ohne `text-transform`, sonst würde aus „ß“ ein „SS“.
- **Weniger Bewegung:** Tickerzeilen und Ergebnis erscheinen dann ohne Animation.
- **Ton (nur TV):** fünf Klänge über `output(ctx)`: Zugbeginn, Treffer, Hinweis, Auflösung mit und ohne Treffer. Ausgelöst nur durch Übergänge der Host-Ansicht, stumm beim ersten Stand und kurz nach dem Wiederverbinden.
- **Musik:** `paint` `normal`, ab 10 s Rest `rush`, sonst `calm`, in der Pause inaktiv.

## 6. Meilensteine und Prüfung

**M1 – spielbar auf Deutsch**
- Engine mit allen Phasen, Live-Striche mit `push`, Maske ohne Hinweise, `hit` und `miss`, Punkte, Zero-Leak, TV-Pause, `waiting` und „Zug überspringen“.
- `klassik` mit rund 40 Wörtern, TV- und Handy-Oberfläche in Hoch- und Querformat, Zuschauer-Hinweis, Bot-Adapter, Registrierung samt Einträgen in `leave.test.ts` und `bots.test.ts`.
- Schon in M1 zählt ein Tipp, der die Lösung enthält, als `near` und geht nicht in den Ticker. Die Tippfehler-Toleranz folgt in M2.
- Prüfung: ausschließlich `npm run typecheck`.

**M2 – vollständig**
- Alle vier Packs, `custom.local.json`, Sprachwahl, Hinweise, „Knapp daneben“, `sound.ts`, Musik, `prefers-reduced-motion`, Schonfrist und Reconnect, Tests.
- README (Regeln, eigenes Pack, ausgeführte Prüfungen) und Absatz in `CLAUDE.md`.
- Prüfung einmal am Ende: `npm run typecheck`, `npm run build` und
  `node --test tests/scribble.test.ts tests/leave.test.ts tests/catalog.test.ts tests/music.test.ts tests/bots.test.ts`. Die volle Suite läuft auf Wunsch nicht.

**`tests/scribble.test.ts`** (`node:test`, `t.mock.timers`), kein Browser-Skript, keine Simulation:

1. Mitgelieferte Packs sind gültig, fehlerhafte eigene werden abgewiesen.
2. `readInk`, Anhängen, Lücken, Grenzen, Undo und Clear.
3. Maske mit Leerzeichen und Bindestrich, Hinweise bei 40 s und 20 s, höchstens 40 %.
4. `judge` mit Umlauten, `ß`, Artikel, Tippfehlern und enthaltenem Wort; Punkte und Zeichnerquote.
5. Timeout in `choose` und `paint`, vorzeitiges Zugende, Schonfrist, Pause, Überspringen und Reconnect mit vollem Bild.
6. Zero-Leak: Vor `reveal` enthält keine serialisierte Ansicht außer der des Zeichners Wort oder Optionen. `near` erreicht nur den eigenen Platz, Treffer stehen ohne Text im Ticker.
