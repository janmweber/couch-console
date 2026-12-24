# Spec: „Kritzel-Bluff“ – Zeichnen, lügen, entlarven

Stand: 24.12.2026 · Status: freigegeben, M1 bis M4 umgesetzt · Titel „Kritzel-Bluff“ / „Doodle Bluff“ · intern `kind: "draw"`, Raumfeld `room.draw`

Alle zeichnen gleichzeitig einen geheimen, absurden Bildtitel auf dem Handy. Danach hängt der TV Bild für Bild in die
Galerie, die anderen erfinden falsche Titel und müssen den echten finden. 3–8 Personen, reines 2D, kein WebGL.
Name, Gestaltung und alle Texte sind eigenständig; die Vorbilder erscheinen nicht im UI, und es werden keine Titel übernommen.
Eigene Festlegungen, die der Auftrag offen lässt, sind mit **[Annahme]** markiert.

## 1. Regelwerk, Punkte, Phasen und Edge Cases

### 1.1 Setup (TV)

| Option | Werte | Standard |
|---|---|---|
| Sprache | Deutsch / English | Deutsch |
| Bilder je Spieler (`rounds`) | 1; bei 3–4 Spielern auch 2 | 1 |
| Zeichenzeit | 45 / 60 / 75 s | 60 s |
| Prompt-Packs (Mehrfachauswahl) | `skurril`, `bissig`, ggf. eigenes Pack | `skurril` |
| „Lacher“-Likes | an / aus | an |

- **Zwei Bilder** gibt es nur bei 3–4 verbundenen Spielern, damit große Runden nicht zu lang werden. Ab fünf ist die Option gesperrt; maßgeblich ist die
  Zahl bei „Los geht’s“, der Server spielt dann mit einem Bild.
- Ein Sprachwechsel setzt die Packs auf den Standard der Sprache (`skurril` bzw. `en-quirky`), wie in `cah`. Das letzte aktive
  Pack lässt sich nicht abwählen.
- Mitspieler sind alle beim `start` Verbundenen. „Los geht’s“ nimmt nur die dann Verbundenen mit und braucht mindestens drei.
  Spätere Beitritte schauen zu: „Du bist bei der nächsten Partie dabei.“
- Gesperrt ist „Los geht’s“ auch, wenn die Packs weniger als `Spieler × Runden` Prompts enthalten. Der TV nennt den Grund.
- Eine Revanche übernimmt Optionen und die Liste bereits ausgeteilter Prompts. Reichen die übrigen nicht, beginnt die Liste neu. **[Annahme]**

### 1.2 Ablauf

```text
setup ─begin─▶ draw ─alle fertig / Zeit / Host─▶ bluff ─▶ vote ─▶ reveal ─┬─ Partie zu Ende ─▶ finished
                ▲ │                               ▲                       │
                │ └─ kein einziges Bild ─▶ *      └──── nächstes Bild ────┤
                └──────────────── nächste Runde ──────────────────────────┘
* nächste Runde, sonst finished
```

1. **Zeichnen (`draw`, gleichzeitig)** – Jeder bekommt einen anderen Prompt und eine zugeloste 4-Farben-Palette. Zwei Pinsel, kein
   Radiergummi, **einmal pro Bild** „Letzter Strich zurück“. „Fertig“ braucht mindestens einen Strich und ist endgültig.
2. **Lügen (`bluff`, 45 s)** – Das nächste Bild in zufälliger Reihenfolge erscheint auf der Staffelei und zeichnet sich in
   2 s selbst nach (Teil der 45 s). Alle außer dem Künstler schreiben einen falschen Titel mit 1–60 Zeichen. Abgaben sind endgültig.
3. **Abstimmen (`vote`, 30 s)** – Echter Titel und Lügen stehen gemischt als A, B, C … am TV. Alle außer dem Künstler wählen den vermeintlich
   echten; die eigene Lüge ist gesperrt. Stimme und optionaler Lacher gehen **gemeinsam in einer Aktion** ab. So kann die Phase
   nicht schließen, während jemand noch den Lacher vergeben will. **[Annahme]**
4. **Enthüllen (`reveal`)** – Der Server schaltet Takte (`beat`) weiter, automatisch oder per Host-Knopf:

| `beat` | Inhalt | Dauer |
|---|---|---|
| `trap` (0–7×) | je eine Lüge **mit** Stimmen: erst die Reingefallenen, dann der Autor; wenigste Stimmen zuerst | 3 s, ab vier Fallen 2,2 s |
| `truth` | echter Titel, Künstler, richtige Rater; zugleich die Autoren der Lügen ohne Stimmen | 4 s |
| `laughs` | Lacher je Titel; entfällt ohne Lacher | 2,5 s |
| `scores` | Punktezuwachs und neuer Stand | 8 s, dann nächstes Bild |

5. **Finale (`finished`)** – Podest, Award „Meiste Lacher“ und Museums-Galerie mit allen Bildern, dazu „Revanche“ und „Zur Spielauswahl“.

Bluff- und Abstimmzeit sind feste Konstanten. Sind alle fertig, endet eine Phase sofort. Eine Partie dauert rechnerisch höchstens rund
6 Minuten (3 Spieler, 1 Bild) bis 16 Minuten (4 Spieler mit 2 Bildern oder 8 Spieler mit einem), wenn jede Uhr ausläuft.

**Nachlauf:** Nach Ablauf der Uhr nimmt der Server noch 1 s lang Eingaben an. Das Handy schickt bei 0 von selbst, was da ist: den
laufenden Strich, den getippten Titel oder die gewählte Stimme. So geht nichts Halbfertiges verloren.

`step` steigt bei jedem Phasenwechsel und jedem `beat`, nicht bei Abgaben. Jede Aktion nennt den erwarteten `step`; Doppelklicks
und verspätete Pakete laufen ins Leere.

### 1.3 Punkte

| Ereignis | Punkte |
|---|---|
| Echten Titel gefunden | **+1000** für den Rater |
| Jemand fällt auf deine Lüge herein | **+500** je Stimme für den Lügner |
| Jemand findet den echten Titel | **+500** je Stimme für den Künstler |
| Lacher auf deine Lüge | **+100** je Lacher |

Beispiel mit 5 Spielern: Zwei finden den Titel, zwei fallen auf Bens Lüge herein, die dazu einen Lacher bekommt.
Die Rater erhalten je 1000, der Künstler 1000, Ben 1100. Lacher entscheiden also knappe Partien, ersetzen aber keinen guten Bluff.

- Berechnet wird beim Schließen von `vote`; in Ansichten erscheinen die neuen Punkte erst mit `scores`.
- **Gleiche Lügen** (gleicher `titleKey`) gibt es nicht: Wer eine schon abgegebene Lüge tippt, bekommt sie zurück (1.4). Entschieden mit dem Auftrag zu M2, vorher war Zusammenlegen vorgesehen.
- Lacher auf den echten Titel oder eine Haus-Lüge werden gezeigt, zählen aber für niemanden. Der echte Titel darf nicht gesperrt werden, sonst wäre er erkennbar.
- Haus-Lügen kassieren nichts: „Das Haus gewinnt.“ Wer nicht abstimmt, bekommt nichts und verliert nichts.
- Gleichstand an der Spitze oder beim Award: geteilter Sieg. Ohne Lacher entfällt der Award.

### 1.4 Titel-Vergleich, Original-Sperre und Haus-Bluff

Alle Funktionen liegen in `src/shared/draw.ts`:

- **`cleanTitle(input)`** nutzt `cleanText` aus `shared/cah.ts` und begrenzt zusätzlich auf 60 Zeichen.
- **`titleKey(text)`**: Kleinschreibung, `ä→ae`, `ö→oe`, `ü→ue`, `ß→ss`, übrige Akzente und Satzzeichen weg, führenden Artikel weg, Leerraum zusammenfassen.
- **`tooClose(a, b)`**: gleicher Schlüssel oder nur ein Tippfehler entfernt (Levenshtein ≤ 1 ab 8 Zeichen, ≤ 2 ab 15). Ohne diese
  Toleranz stünden zwei fast gleiche Titel zur Wahl und würden das Original an alle verraten.
- **`display(text)`** vereinheitlicht **am Server**: äußere Anführungszeichen, Schlusspunkt und führendes „ein/eine/einen“ bzw. „a/an“ weg, dann alles in
  Großbuchstaben. Nur den ersten Buchstaben zu ändern genügt im Deutschen nicht: „Trauriger steuerberater“ wäre sofort als Handy-Eingabe erkennbar.
  Der echte Titel läuft durch dieselbe Funktion; seine Originalschreibweise erscheint erst ab `truth`.

**Original-Sperre:** Ist eine Lüge `tooClose` zum Original, wird sie nicht gespeichert. Nur dieses Handy zeigt „Zu nah am Original –
denk dir eine Lüge aus!“ und behält den Text im Feld. Am TV ist davon nichts zu sehen. Die Person kennt nun den Titel und darf ihn später
wählen: Das ist die Belohnung für den Treffer. **[Annahme]**

**Schon vergeben:** Hat jemand anderes dieselbe Lüge (gleicher `titleKey`) bereits abgegeben, wird sie genauso zurückgegeben, mit „Diese Lüge gibt es schon –
denk dir eine andere aus!“.

**Haus-Bluff:** Beim Wechsel zu `vote` füllt der Server auf **mindestens 4 Optionen** auf. Reihenfolge: eigene `decoys` des Prompts, dann `decoys`
noch nicht ausgeteilter Prompts der aktiven Packs, zuletzt aus `skurril` bzw. `en-quirky`. Zu nahe Treffer an vorhandenen Optionen werden übersprungen.
Bei drei Spielern ist deshalb immer mindestens eine Haus-Lüge dabei, sonst bliebe jedem nur eine 50:50-Wahl. Ab vier greift das
Auffüllen nur, wenn eine Lüge fehlt. Keine Haus-Lüge hängt in einer Partie zweimal.

### 1.5 Verbindungsabbrüche und Sonderfälle

| Fall | Verhalten |
|---|---|
| Spieler offline in `draw`, `bluff`, `vote` | 15 s Schonfrist, danach wartet das vorzeitige Ende nicht mehr auf ihn. Die Uhr begrenzt ohnehin. Wer vor Phasenende zurückkommt, darf noch. |
| Zeichnung nicht bestätigt, aber mindestens ein Strich | Das Bild zählt wie abgegeben. |
| Kein Strich | Das Bild entfällt, ohne Punkte. Fehlen alle Bilder: weiter zur nächsten Runde oder ins Finale („Leere Wände“). |
| Künstler offline, während sein Bild hängt | Läuft normal weiter, er bekommt seine Punkte. Der TV macht daraus keinen Hinweis auf ihn. |
| Niemand lügt oder stimmt ab | Haus-Lügen füllen auf; ohne Stimmen folgt direkt `truth`. |
| Weniger als 2 Spieler online | In `reveal` kein automatischer Wechsel zum nächsten Bild („Warten auf Mitspieler“); der Host darf trotzdem weiter. |
| Alle Spieler offline | Uhren, Takte und Schonfristen stehen (`waiting`), der Host darf trotzdem weiter. |
| TV offline | `paused`: Uhren und Aktionen ruhen, Handys zeigen „Fernseher getrennt“. Ausnahme: `strokes` wird noch angenommen, damit der laufende Strich erhalten bleibt. |
| Host will weiter | „Ohne Nachzügler weiter“ (`close`) in `draw`, `bluff`, `vote`, mit zweitem Klick zur Bestätigung. |
| Host beendet | `leave(id)` in jeder Phase, `dispose()` stoppt den Takt. |

## 2. Zeichenformat und Prompt-Packs

### 2.1 Vektorformat

```ts
export type DrawStroke = {
  c: 0 | 1 | 2 | 3;   // Farbe in der Palette des Bildes
  w: 0 | 1;           // dünn (10) oder dick (32), in Rastereinheiten
  p: number[];        // x0, y0, x1, y1, … ganzzahlig 0..1000
};
```

Das Papier ist **quadratisch**. Damit sind beide Achsen gleich skaliert, und dieselbe Zeichnung passt unverzerrt ins Hochformat, ins Querformat
und auf den TV. Ein einzelner Punkt (`p.length === 2`) ist ein Klecks.

| Grenze (Server) | Wert |
|---|---|
| Punkte je Strich | 1–300 |
| Striche je Bild | 200 |
| Punkte je Bild | 4000 |

- **Ausdünnung am Handy:** beim Zeichnen Mindestabstand 4 Einheiten, beim Absetzen Ramer-Douglas-Peucker mit ε = 2, dann runden. Überlange Striche teilt das
  Handy am letzten Punkt. Ist das Budget leer, zeigt es „Farbe leer“ und erlaubt nur noch „Fertig“.
- **Prüfung:** `readStroke(value)` in `shared/draw.ts` ist die einzige Prüfung: `c`, `w` gültig, `p` Array mit gerader Länge, nur Ganzzahlen von 0 bis 1000.
  Die Funktion baut jeden Strich feldweise neu auf und verwirft Unbekanntes. Ist ein Strich ungültig oder ein Limit überschritten, ignoriert der Server die ganze Aktion.
- **Größe (gerechnet):** höchstens rund 45 kB JSON pro Bild, bei 60 Strichen mit je 12 Punkten etwa 7 kB. Das liegt weit unter dem 1-MB-Limit von Socket.IO.
- **Paletten:** `palettes` in `shared/draw.ts`, 8–10 Einträge `{ paper, colors: [4] }`. Jede enthält eine sehr dunkle Farbe, alle Farben haben mindestens 3:1 Kontrast zum Papier und
  unterscheiden sich auch in der Helligkeit. Der Server lost je Bild einen Index aus.

**Strichweise Übertragung:** Das Handy schickt jeden fertigen Strich sofort mit `{ type: "strokes", from, strokes }`. Der Server hält den Entwurf und hat
bei Zeitablauf immer den letzten Stand. `from` ist der Index des ersten Strichs: Schon vorhandene überspringt der Server, eine Lücke ignoriert er. Dafür gibt es
kein `notify()`, denn niemand sonst sieht den Entwurf.

**Geheimhaltung:** Gespeicherte Striche bleiben während `draw` auf dem Server. Zurück gehen sie nur an das Handy, das sie gezeichnet hat (`me.strokes`). TV, Mitspieler und
Zuschauer erhalten weder Striche noch deren Anzahl, nur „fertig“ je Platz. Erst `bluff` gibt das jeweils aktuelle Bild an den TV; die übrigen bleiben weiter geheim.

**Wiederverbinden:** Socket.IO schickt gepufferte Events vor dem `resume` ab, sie gingen also verloren. Deshalb sendet das Handy offline nichts, sondern
nach der Rückkehr alle Striche ab `me.strokes.length`. Nach einem Neuladen startet es mit `me.strokes`. „Zurück“ ist offline gesperrt.

### 2.2 Prompt-JSON

Eine Datei pro Pack unter `src/server/draw/prompts/<id>.json`:

```json
{
  "id": "skurril",
  "lang": "de",
  "title": "Skurril",
  "note": "Alltag mit Dachschaden",
  "prompts": [
    { "id": "skurril-001", "text": "Giraffe mit Halskrause", "decoys": ["Kran mit Nackenschmerzen", "Tierarzt gibt auf"] }
  ]
}
```

`prompts.ts` prüft beim Laden mit `packProblems(pack)`:

- `lang` bekannt, IDs eindeutig und mit Pack-ID als Präfix, Texte sauber und nicht doppelt (nach `titleKey`).
- `text` und `decoys` 1–60 Zeichen, ohne Schlusszeichen und unbestimmten Artikel am Anfang. Höchstens 2 `decoys`, keiner `tooClose` zum eigenen `text`.

Mitgelieferte Packs haben immer genau 2 `decoys`; ein Fehler darin bricht den Serverstart ab. **`custom.local.json`** (`"id": "custom"`, `lang` und `decoys` optional,
ohne `lang` in beiden Sprachen sichtbar) wird bei jeder neuen Partie frisch gelesen, ist per `.gitignore` ausgeschlossen und wird bei Fehlern mit Log-Meldung ausgelassen.

| Pack | Prompts | Standard | ab |
|---|---|---|---|
| `skurril` | 60 (M1: 24) | an | M1 |
| `bissig` | 40 | aus | M2 |
| `en-quirky` | 60 | an | M2 |
| `en-biting` | 40 | aus | M2 |

### 2.3 Schreibregeln

- **Zeichenbar:** ein erkennbares Motiv plus **ein** Störfaktor. Kein Wortspiel, das nur geschrieben funktioniert.
- **Kurz:** 2–6 Wörter, ohne Artikel am Anfang, als Bildtitel formuliert. Das Lügenfeld zeigt denselben Stil als Hinweis („ohne Artikel, wie ein Bildtitel“).
- **Haus-Lügen** passen zum selben Bild, sind gleich lang und gleich absurd wie das Original. Sie beschreiben, was man auf einer schlechten Zeichnung davon auch sehen könnte.
- **`bissig`:** rabenschwarz, ab 18; Tod, Sex, Familie, Geld. Die Pointe trifft Verhalten, Institutionen und Doppelmoral, nicht Menschen wegen Herkunft, Religion, Behinderung
  oder Sexualität. Nichts Sexuelles mit Minderjährigen, keine realen Privatpersonen.
- Englische Packs sind eigenständig geschrieben, nicht übersetzt.

### 2.4 Beispiel-Prompts

| ID | Text | Haus-Lügen |
|---|---|---|
| `skurril-001` | Giraffe mit Halskrause | Kran mit Nackenschmerzen · Tierarzt gibt auf |
| `skurril-002` | Schneemann in der Sauna | Letzter Aufguss im Februar · Bademeister schmilzt dahin |
| `skurril-003` | Toaster mit Höhenangst | Briefkasten auf dem Zehnmeterbrett · Mutprobe im Küchenstudio |
| `skurril-004` | Krake beim Händeschütteln | Spinne mit acht Terminen · Betriebsrat begrüßt sich selbst |
| `bissig-001` | Bestatter mit Treuekarte | Zehnter Sarg gratis · Vertreterbesuch im Hospiz |
| `bissig-002` | Enkel misst Omas Wohnung aus | Makler am Sterbebett · Erbschaft mit Zollstock |
| `bissig-003` | Samenspender beim Familientreffen | Vierzig Kinder, ein Kinn · Vatertag in der Stadthalle |
| `bissig-004` | Sensenmann beim Seniorenbingo | Letzte Runde im Speisesaal · Hauptgewinn für Zimmer zwölf |

## 3. Dateistruktur, Protokoll und Zero-Leak

### 3.1 Neue Dateien

```text
src/shared/draw.ts               Typen, Konstanten, Paletten, readStroke, cleanTitle, titleKey, tooClose, display
src/server/draw/draw.ts          Klasse Draw: Phasen, Regeln, 250-ms-Takt, view(seat), carry(), dispose()
src/server/draw/prompts.ts       Laden, packProblems, Auswahl, Haus-Lügen
src/server/draw/prompts/*.json   skurril, bissig, en-quirky, en-biting
src/client/draw/DrawGame.tsx     Weiche TV/Handy
src/client/draw/Screen.tsx       TV: Setup, Bühne, Enthüllung, Finale
src/client/draw/Pad.tsx          Handy: alle Ansichten
src/client/draw/Sketch.tsx       Touch-Canvas mit Werkzeugen
src/client/draw/Ranks.tsx        Rangliste für Endstand, Handy und Zuschauer
src/client/draw/paint.ts         zeichnet Striche auf einen 2D-Context (TV, Handy, Galerie), auch bis Fortschritt t
src/client/draw/util.ts          Uhr, Platzfarben, kleine Helfer
src/client/draw/sound.ts         vier Klänge, useDrawSound(), dispose()
src/client/draw/i18n.ts          Texte DE/EN
src/client/draw/draw.css         alles unter .draw
tests/draw.test.ts
```

### 3.2 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.draw`, `"draw"` in `start`, Event `draw` |
| `src/server/lobby.ts` | Feld in `Room`; beide Zweige von `view()`; `character`-Sperre; `start`: `previous`-Kette, Aufräumen in den Zweigen `lobby` und `platformer` sowie im allgemeinen Teil, `kind`-Prüfung, Mindestzahl 3, eigener Zweig mit `previousDraw?.carry()`; `leave`: Kette, `dispose()`, `delete`; Handler `draw` mit `active?.connection === socket`. Das Limit von acht Plätzen bleibt. |
| `src/shared/gameCatalog.ts` | Eintrag nach `cah`: Kategorie `show`, 3–8, „5–15 Min.“, Tags `2D`, `Zeichnen`, `Bluff`; dazu `allGameKinds` |
| `src/client/main.tsx` | Routing, `gameId`-Kette, Hinweissatz der Lobby („… ab drei“) |
| `src/client/music.ts` | Track `draw` und Zweig in `resolveMusic` (M2) |
| `.gitignore` | `/src/server/draw/prompts/*.local.json` (M2) |
| `tests/leave.test.ts` | `"draw"` in `fields`, `["draw", 3]` in `kinds` (M1) |
| `tests/music.test.ts` | `"draw"` in der Trackliste, wenige Zustände (M2) |
| `tests/catalog.test.ts` | voraussichtlich keine Änderung: Die Erwartungen werden aus dem Katalog abgeleitet, und bei einer Person ist das Spiel nicht startbar |
| `README.md`, `CLAUDE.md` | Regeln, eigenes Pack, Architekturabsatz und nur tatsächlich ausgeführte Prüfungen (M4) |

`GameMenu.tsx` und `settings.ts` bleiben unverändert. „Zurück“ im Setup nutzt wie bei `cah` das Event `leave`.

### 3.3 Event und Aktionen

```ts
draw: (id: string, step: number, action: DrawAction) => void;

export type DrawSetup = { lang: "de" | "en"; rounds: 1 | 2; seconds: 45 | 60 | 75; packs: string[]; laughs: boolean };

export type DrawAction =
  // Host
  | { type: "setup"; setup: DrawSetup }
  | { type: "begin" }
  | { type: "close" }                                         // draw, bluff, vote: ohne Nachzügler weiter
  | { type: "next" }                                          // reveal: nächster Takt bzw. nächstes Bild
  // Spieler in draw
  | { type: "strokes"; from: number; strokes: DrawStroke[] }
  | { type: "undo" }                                          // einmal pro Bild
  | { type: "done" }
  // Alle außer dem Künstler
  | { type: "lie"; text: string }
  | { type: "vote"; option: string; laugh?: string };         // laugh nie auf die eigene Lüge
```

Der Platz kommt immer aus der Sitzung. Ungültiges wird still ignoriert; einzige Rückmeldung ist `me.rejected` bei einer abgelehnten Lüge.
Bei ausgeschalteten Lachern zählt die Stimme, `laugh` wird verworfen.

### 3.4 Ansicht

```ts
export type DrawPhase = "setup" | "draw" | "bluff" | "vote" | "reveal" | "finished";
export type DrawBeat = "trap" | "truth" | "laughs" | "scores";

export type DrawOption = {
  id: string;
  text: string;                               // display(), ab truth beim Original in echter Schreibweise
  // erst in reveal, sobald der jeweilige Takt erreicht ist:
  isReal?: boolean;
  authors?: (number | "house")[];
  voters?: number[];
  laughs?: number;
};

export type DrawPicture = { title: string; artist: number; palette: number; strokes: DrawStroke[] };

export type DrawView = {
  id: string; lang: "de" | "en"; phase: DrawPhase; step: number;
  paused: boolean; waiting: boolean;
  round: number; rounds: 1 | 2; laughs: boolean;
  clock?: { left: number; total: number };    // ms, nur draw, bluff, vote
  seats: { seat: number; name: string; character: number; online: boolean; points: number; drawn?: boolean }[]; // drawn nur in draw
  progress?: { done: number; total: number }; // bluff, vote: nur Zahlen, nie wer
  picture?: { index: number; count: number; palette: number; strokes?: DrawStroke[]; artist?: number }; // strokes nur TV, artist ab truth
  options?: DrawOption[];                     // ab vote, in gemischter Reihenfolge = A, B, C …
  reveal?: { beat: DrawBeat; option?: string; gains?: { seat: number; points: number }[] }; // gains erst bei scores
  champions?: number[];                       // finished
  jokers?: { seats: number[]; laughs: number }; // finished: „Meiste Lacher“
  gallery?: DrawPicture[];                    // finished, nur TV
  exhibited?: { title: string; artist: number }[]; // nur Zuschauer: am TV schon aufgelöste Bilder, ohne Striche
  setup?: DrawSetup & { available: { id: string; title: string; note: string; count: number }[]; problem?: string };
  me?: {                                      // nur eigenes Handy; fehlt bei Zuschauern
    role?: "artist" | "guesser";              // bluff, vote, reveal
    prompt?: string;                          // eigener Titel: in draw, danach nur beim Künstler
    palette?: number; strokes?: DrawStroke[]; undo?: boolean; done?: boolean; // nur draw
    lie?: string;
    rejected?: { n: number; reason: "original" | "taken" }; // n zählt abgelehnte Versuche in diesem Bild
    own?: string; voted?: string; laughed?: string; // Options-IDs ab vote
  };
};
```

Die Uhr läuft auf den Clients lokal weiter. `notify()` kommt nur bei Phasen- und Taktwechseln, Abgaben, Pausen und einmal bei 10 s Rest (für Musik und Warnfarbe),
nicht jede Sekunde. So gehen die Zeichnungen nicht unnötig oft über die Leitung.

### 3.5 Zero-Leak

`Draw.view(seat)` ist die einzige Stelle für Ansichten und baut jedes Feld einzeln auf, nie per Spread aus internen Objekten.

| Phase | Öffentlich | Nur eigenes Handy |
|---|---|---|
| `draw` | wer fertig ist | eigener Prompt und Entwurf |
| `bluff` | Bild (TV), Anzahl der Abgaben | eigene Lüge; beim Künstler Rolle und Titel |
| `vote` | anonyme Optionen, Anzahl der Stimmen | eigene Lüge, Stimme und Lacher |
| `reveal` | nur, was der aktuelle `beat` schon aufgedeckt hat | – |

- **Keine Haken an Avataren in `bluff` und `vote`:** Wer nie „fertig“ wird, wäre der Künstler. Deshalb gibt es nur „3 von 5“, und `total` bleibt immer
  `Spieler − 1`, auch wenn jemand offline geht.
- Das eigene Handy muss wissen, dass es der Künstler ist; das steht nur dort als `me.role`. Das Feld `artist` existiert vor `truth` in keiner Ansicht.
- Optionen bekommen nach dem Mischen neue Zufalls-IDs. Reihenfolge und ID verraten weder Abgabezeit noch Herkunft; Haus-Lügen sind unmarkiert.
- Zuschauer bekommen mit `exhibited` Titel und Künstler der schon aufgelösten Bilder. Das laufende Bild zählt erst ab `truth` dazu; Striche sind nie dabei.
- Durch Ausschluss ist der letzte Künstler einer Runde erratbar. Das gehört zum Spiel.

## 4. TV-Galerie, Audio und Handy

### 4.1 TV (1280 × 720, aus 3 m lesbar)

Dunkler Ausstellungsraum, warmer Spot von oben, Bild im Goldrahmen auf einer Staffelei. Wand, Licht und Rahmen sind CSS-Verläufe, das Bild ist ein 2D-Canvas in Gerätepixeln.
Das helle Papier ist die hellste Fläche. Gold steht nur für Original und Sieger.

```text
┌──────────────────────────────────────────────────────────────┐
│ Bild 2 von 4                                       0:24      │
│   ╔══════════════════╗     A  SCHNEEMANN IN DER SAUNA        │
│   ║                  ║     B  KARTOFFEL MIT ZAHNSCHMERZEN    │
│   ║   Zeichnung      ║     C  MEIN EX IM URLAUB              │
│   ║   ca. 480 × 480  ║     D  GEIST SUCHT SEIN HANDTUCH      │
│   ╚══════════════════╝                                       │
│      ┌ Ohne Titel ┐         2 von 3 haben abgestimmt         │
│ ⚙    [Ada 1500] [Ben 2100] [Cem 500] [Dana 0]     [Weiter]   │
└──────────────────────────────────────────────────────────────┘
```

- **Setup:** Galerie-Eingang mit den fünf Optionen aus 1.1, ohne Scrollen bei 720 px Höhe.
- **`draw`:** eine leere Staffelei je Spieler mit Avatar; „fertig“ dreht das Bild mit der Rückseite nach vorn. Große Uhr.
- **`bluff`:** Bild groß in der Mitte, Museumsschild darunter mit „Ohne Titel“. Der Zeitraffer leitet seinen Fortschritt aus der Uhr ab
  (`total − left`, 2000 ms), verteilt nach Strichlänge. Nach einem Neuladen läuft er deshalb nicht noch einmal ab.
- **`vote`:** Bild links, bis zu 8 Optionen rechts. Schrift 34 px bei vier, mindestens 20 px bei acht zweizeiligen Titeln.
- **`reveal`:** `trap`: Karte hebt sich, Avatare der Reingefallenen rutschen darunter, Stempel „ERWISCHT!“, dann der Autor mit Punkten. `truth`: Spot auf die Karte, Goldrand,
  das Museumsschild bekommt Titel und Künstler. `laughs`: 😂-Zähler ploppen auf.
- **`finished`:** Podest links, Galerie rechts mit höchstens 8 Miniaturen, also ohne Blättern. Ein Klick zeigt ein Bild groß. Das ist reiner Anzeigezustand am TV.
- Punkteleiste mit `Avatar` und `colors[seat - 1]` aus `Booths.tsx`. Unten links bleiben 72 × 72 px für das Zahnrad frei.
- `prefers-reduced-motion`: Bild sofort fertig, Überblenden statt Bewegung. Die Takte bleiben gleich lang.

### 4.2 Audio (nur TV, ab M2)

`sound.ts` folgt `cah/sound.ts`: eigener `AudioContext`, Ausgang über `output(ctx)`, Auslöser nur Übergänge der Host-Ansicht, stumm beim ersten Stand
und nach dem Wiederverbinden, `dispose()` beim Verlassen.

| Klang | Auslöser |
|---|---|
| `scratch` | leises Stiftkratzen während des Zeitraffers (ohne Zeitraffer kein Klang) |
| `trap` | kurzer Trommelwirbel, dann Pling mit dem Stempel |
| `truth` | warmer Jubel-Akkord |
| `laugh` | Plopp mit kurzem Kichern bei `laughs` |

Musik: Track `draw`, langsamer Galerie-Jazz mit etwa 84 BPM. `draw` und `vote` `normal`, `bluff`, `reveal`, `setup` und `finished` `calm`, bei höchstens 10 s Rest `rush`, in der Pause inaktiv.

### 4.3 Handy

**Zeichnen**, hoch (390 × 844) und quer (844 × 390):

```text
┌─────────────────┐   ┌───────────────────────────────────────┐
│ Dein Titel 0:41 │   │ Dein Titel │                 │ ● ● ● ● │
│ ┌─────────────┐ │   │ Schneemann │     Papier      │dünn/DICK│
│ │   Papier    │ │   │ in der     │                 │ ↶ 1×    │
│ └─────────────┘ │   │ Sauna      │                 │         │
│  ●  ●  ●  ●     │   │ 0:41       │                 │ [Fertig]│
│ dünn DICK  ↶ 1× │   └───────────────────────────────────────┘
│    [ Fertig ]   │
└─────────────────┘
```

- Pointer-Events mit `setPointerCapture`, nur der erste Finger zeichnet; `getCoalescedEvents()`, falls vorhanden. `pointercancel` und `lostpointercapture` beenden den Strich regulär.
- Die ganze Ansicht ist `position: fixed` mit `100dvh`, `touch-action: none`, `overscroll-behavior: none`, `user-select: none`, `-webkit-touch-callout: none` und ohne Kontextmenü. 16 px Rand
  halten Abstand zur Zurück-Geste.
- Farben und Pinsel mindestens 52 px, Auswahl zusätzlich durch Ring und `aria-pressed`. „Fertig“ fragt einmal nach.
- Drehen beendet den laufenden Strich und zeichnet aus den Vektordaten neu. Auch die lokale Anzeige nutzt `paint.ts`, das Bild sieht am TV also genauso aus.

**Übrige Ansichten:**

- **Lüge:** großes Textfeld (mindestens 16 px, sonst zoomt iOS), Zähler bis 60, „Abschicken“. Die Ablehnung erscheint per `aria-live` am Feld.
- **Abstimmung:** Liste mit denselben Buchstaben wie am TV, eigene Lüge gesperrt und als „Deine Lüge“ beschriftet. Daneben je Titel ein 😂-Knopf, höchstens einer aktiv. Ein Knopf „Abgeben“.
- **Künstler:** „Dein Bild hängt. Pokerface! Tipp ruhig ein bisschen mit.“, in Farbe und Helligkeit wie die Eingabeansicht, damit ein Seitenblick nichts verrät.
- **Enthüllung:** eigenes Ergebnis erst, wenn der TV den Takt zeigt. **Zuschauer:** Phase, Fortschritt und Punktestand.
- Offline oder `paused`: alles gesperrt, Status sichtbar.

## 5. Meilensteine

### 5.1 Prüfregeln (verbindlich)

- **Kein** Headless-Browser-Skript (`scripts/draw-browser.mjs` o. ä.), **keine** Partien-Simulationen und Fuzz-Tests, **keine** eigene Leak-Suite.
- **Genau eine** neue Testdatei: `tests/draw.test.ts` mit `node:test`. Sie entsteht in M4.
- Zentrale Tests nur ändern, soweit die Registrierung es verlangt (3.2).
- **Nach M1, M2 und M3 ausschließlich `npm run typecheck`.** Am Ende von M4 einmalig `npm run typecheck`, `npm run build` und
  `node --test tests/draw.test.ts tests/leave.test.ts tests/music.test.ts` (plus `tests/catalog.test.ts`, falls angefasst).
- Die volle Suite `npm test` gehört nicht zu diesem Plan; sie bleibt der Schritt vor dem Merge nach `AGENTS.md`.
- Optik, Klang und Touch-Gefühl prüft ein Mensch am TV und an echten Handys. Was nicht geprüft wurde, steht so in der README.

### 5.2 M1 – Spielbarer Kern

- Registrierung nach 3.2 (ohne Musik), Typen, Zustandsautomat mit allen Phasen, Takten und Uhren samt Nachlauf.
- Strichprüfung, strichweise Übertragung, einmaliges Zurück, Punkte nach 1.3 (Lacher noch ohne Wirkung), `view(seat)` nach 3.5.
- Pack `skurril` mit 24 Prompts samt Prüfung beim Laden. Setup mit festen Standardwerten und „Los geht’s“.
- TV: fertiges Bild im einfachen Rahmen, Optionskarten, Enthüllung, Endstand, Revanche. Handy: alle Ansichten funktional.
- Übergang bis M2: Ohne jede Lüge entfällt `vote`, `reveal` zeigt nur das Original.

*Fertig, wenn* drei Handys eine Partie samt Revanche durchspielen können, `leave` in jeder Phase greift und der Typecheck sauber ist.

#### Umsetzungsstand M1

- Umgesetzt wie beschrieben. Geprüft ist nur `npm run typecheck`; Server und Oberfläche wurden noch nicht gestartet, `tests/leave.test.ts` ist ergänzt, aber nicht gelaufen.
- Die Typen enthalten nur, was schon wirkt: Sprache, Lacher, `setup`, `close`, `paused`, `waiting`, `rejected` und Galerie kommen mit M2 bzw. M4. Fest eingestellt sind ein Bild je Person, 60 s und `skurril`.
- Vorgezogen: `carry()` mit den ausgeteilten Prompts, die Sperre für zwei Bilder ab fünf Spielern und das Nachsenden von Strichen nach einer Unterbrechung. Ohne Letzteres
  wären nach einem kurzen Abbruch alle weiteren Striche als Lücke verworfen worden.
- Alle Prompts einer Partie werden beim Start gezogen, damit sich in der zweiten Runde nichts wiederholt.
- Bis M2 können zwei gleiche Lügen oder das versehentlich getippte Original doppelt zur Wahl stehen. Bis dahin läuft am TV die Lobby-Musik.

### 5.3 M2 – Inhalt und Optionen

- Vier Packs in vollem Umfang, `custom.local.json`, Schreibregeln aus 2.3, Englisch-Modus mit `i18n.ts`.
- Original-Sperre, Ablehnen gleicher Lügen, Haus-Bluff, Lacher samt Punkten und Award.
- Alle Setup-Optionen, `carry()` für Revanchen, Museums-Galerie, `sound.ts`, Track `draw`, `tests/music.test.ts`.

*Fertig, wenn* jede Option wirkt, eine Revanche sie behält und jedes Bild mindestens vier Optionen hat.

#### Umsetzungsstand M2

- Umgesetzt wie beschrieben. Geprüft ist nur `npm run typecheck`; Server, Oberfläche und Klang liefen noch nicht, `tests/music.test.ts` ist ergänzt, aber nicht gelaufen.
  Umfang, doppelte Titel, Länge und Schlusszeichen der vier Packs sind nur per Textsuche geprüft, nicht mit `packProblems`. Ein Fehler darin bräche den Serverstart ab.
- Gleiche Lügen werden abgelehnt statt zusammengelegt. Deshalb trägt `me.rejected` neben dem Zähler einen Grund.
- Vorgezogen aus M3: der Zeitraffer in `bluff`, weil `scratch` ohne ihn keinen Anlass hätte. Bei `prefers-reduced-motion` entfallen beide.
- `display` kennt die Sprache (sonst verlöre „An der Bar“ seinen Anfang) und vereinheitlicht Apostrophe, die Handytastaturen anders setzen als die Packs.
- Offen bis M4: `close`, `paused`, `waiting` und die Schonfrist; die Musik kennt deshalb noch keine Pause.

### 5.4 M3 – Feinschliff

- Vernissage-Optik nach 4.1, Zeitraffer, Dramaturgie der Takte mit abgestimmten Klängen, `prefers-reduced-motion`.
- Zeichenfläche im Hoch- und Querformat, Paletten-Feinabstimmung, Zuschauer-Ansicht.
- Sprachdurchgang über alle Prompts und Haus-Lügen: Lässt sich das Original am Stil erkennen, wird die Lüge umgeschrieben.

*Fertig, wenn* TV und Handy bei 1280 × 720, 390 × 844 und 844 × 390 ohne Scrollen auskommen (acht Optionen, 60-Zeichen-Titel) und der Typecheck sauber ist.

#### Umsetzungsstand M3

- Umgesetzt wie beschrieben. Geprüft ist nur `npm run typecheck`. Server und Oberfläche liefen nicht: Die Layouts für 1280 × 720, 390 × 844 und 844 × 390 sind
  gerechnet, nicht angesehen. Optik, Bildschirmtastatur und Touch-Gefühl muss ein Mensch prüfen.
- TV: Spot, Staffelei und Goldrahmen, das Bild wandert von der Mitte (`bluff`) nach links. In `reveal` hebt sich die Karte des Takts: erst die Reingefallenen, mit dem Pling der
  Stempel, dann der Autor mit Punkten. Diese Punkte leitet der TV aus den schon aufgedeckten Stimmen ab; der Punktestand ändert sich weiter erst mit `scores`.
  Dafür liegen die Punktwerte jetzt in `shared/draw.ts`. Gold tragen am TV nur Rahmen, Original und Sieger.
- `prefers-reduced-motion`: Alle Auftritte haben in `draw.css` eine gleichnamige Fassung, die nur überblendet. Die Takte bleiben gleich lang.
- Handy: Das Lügenfeld folgt über `visualViewport` der Bildschirmtastatur. In der Abstimmung stehen Kopf und Knopf fest, bei Platzmangel scrollt nur die Liste.
- Der Künstler bekommt in `bluff` und `vote` dieselbe Eingabe wie alle anderen, nur ohne Wirkung („Nur Tarnung“). Es wird nichts gesendet.
- Zuschauer sehen Phase, Fortschritt, Titel oder Punktestand und dank des neuen Felds `exhibited` die schon enthüllten Bilder als Titelliste.
- Sprachdurchgang: 334 von 400 Haus-Lügen neu geschrieben, weil Pointen („Nur die Spitzen, bitte“) neben den sachlichen Bildtiteln sofort auffielen.
  Doppelte, Länge und Satzzeichen hat das Umschreibskript geprüft, nicht `packProblems`. Prompts und IDs sind unverändert.
- Paletten: Die drei bunten Farben liegen jetzt in der Helligkeit klar auseinander, jede hat rechnerisch mindestens 3,3:1 Kontrast zum Papier.

### 5.5 M4 – Ausfälle und Tests

- Schonfrist, `paused`, `waiting`, Host-Weiter mit Bestätigung, Nachsenden der Striche nach dem Wiederverbinden (2.1), alle Fälle aus 1.5.
- README, `CLAUDE.md` und `tests/draw.test.ts` mit gemockten Timern:

1. **Packs:** alle JSON-Dateien ohne `packProblems`, Mindestumfang nach 2.2, keine doppelten Texte über Packs einer Sprache; ein kaputtes Pack wird erkannt.
2. **Striche:** gültige Eingabe wird übernommen, Fremdfelder entfallen; falsche Farbe, ungerade Länge, Kommazahlen, Werte außerhalb 0–1000 und Überschreitung jedes Limits werden
   ignoriert; `from` überspringt Doppeltes; zweites „Zurück“ bleibt wirkungslos.
3. **Titel:** Original mit anderer Schreibweise, Artikel, Umlaut-Umschrift und Tippfehler wird abgelehnt, eine echte Lüge angenommen; Haus-Lügen füllen auf vier Optionen.
4. **Punkte:** ein Bild mit richtigem Rater, Falle, abgelehnter doppelter Lüge und Lachern; eigene Lüge ist für Stimme und Lacher gesperrt.
5. **Ausfälle:** Zeitablauf in jeder Phase, Bild ohne Strich wird übersprungen, Offline-Spieler blockiert nach 15 s nicht, TV-Pause hält die Uhr an, Rückkehr liefert den Entwurf.
6. **Zero-Leak:** direkte Assertions auf TV- und Handy-Ansichten. In `draw` kein fremder Prompt und kein Strich außer dem eigenen, auch nicht am TV; in `bluff` kein Originaltitel außer beim Künstler; in `bluff` und `vote`
   kein `artist`, `isReal`, `authors` oder `voters`; in `reveal` nichts, was der aktuelle Takt noch nicht zeigt.

*Fertig, wenn* die Befehle aus 5.1 einmalig bestanden sind und README nur das nennt, was wirklich lief.

#### Umsetzungsstand M4

- Umgesetzt wie beschrieben. `npm run typecheck`, `npm run build` und `node --test tests/draw.test.ts tests/leave.test.ts tests/catalog.test.ts tests/music.test.ts` bestehen (36 Tests,
  davon 15 in `tests/draw.test.ts`). Vor dem Merge lief einmal die volle Suite `npm test`: 489 Tests, 487 bestanden, 2 übersprungen.
- `closeIfDone` entscheidet für `draw`, `bluff` und `vote`, ob noch jemand fehlt. Eine Rückkehr setzt die Schonfrist zurück; in der Pause und ohne ein einziges Handy ruht sie.
- `waiting` gilt in jeder laufenden Phase ohne verbundenes Handy, dazu bei `scores` mit nur einem, sofern noch ein Bild oder eine Runde folgt.
- Handy: Die Pause legt sich über die gesperrte Eingabe, Text und laufender Strich bleiben erhalten. Was bei Uhr 0 wegen einer Unterbrechung nicht ankam, wird nach der Rückkehr
  nachgeschickt, solange der Nachlauf dauert. Striche gleicht das Handy nach Inhalt ab, nicht nur nach Anzahl. Ein Doppeltipp auf „Zurück“ nimmt nur noch einen Strich zurück.
- `loadCustom(file)` nimmt für Tests einen Pfad an, damit kein echtes `custom.local.json` angefasst wird.
- Ein kompakter Test läuft über echte Socket.IO-Verbindungen, weil sich nur dort zeigt, dass ein spätes Trennen die neue Sitzung nicht abmeldet.
- Nicht geprüft: Oberfläche, Klang und Touch-Gefühl an TV und Handys, auch nicht Pausenansicht und „Ohne Nachzügler weiter“.

## 6. Entscheidungen (23.12.2026)

1. **Titel:** „Kritzel-Bluff“ / „Doodle Bluff“.
2. **Lacher:** +100 Punkte je Lacher plus Award am Ende.
3. **Haus-Lügen:** immer auf mindestens vier Titel auffüllen.
4. **Tempo:** Standard ein Bild je Spieler, zwei nur bei 3–4 Spielern.
