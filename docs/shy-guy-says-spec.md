# Spec: „Shy Guy Says“ – Flaggen heben, Finten widerstehen

Stand: 25.12.2026 · Status: M1 bis M4 umgesetzt, im Browser mit Bots geprüft · Titel „Shy Guy Says“ (nur in `src/shared/gameCatalog.ts`) · intern `kind: "flags"`, Raumfeld `room.flags`, Wurzelklasse `.flags`, CSS-Präfix `fl-`

Ein Ansager auf der TV-Bühne hebt im Takt eine rote (links) oder blaue (rechts) Flagge, alle heben am Handy dieselbe. Das Tempo steigt, Finten kommen dazu. Wer falsch drückt, bei einer Finte zuckt oder zu langsam ist, fliegt.
2–8 Personen, reines 2D. Technische Vorlage ist Punktlandung (`#secret`, `push(seat)`, Rollen `tv` und `pad`), der Rundenablauf kommt von Bumper Balls. Eigene Festlegungen sind mit **[Annahme]** markiert, alle Zeiten und Quoten sind Startwerte bis zum ersten Probespiel.

**Nicht enthalten:** weitere Optionen am TV, Reaktionen für Ausgeschiedene, Spaß-Titel, Uhrenabgleich, 3D.

## 1. Regeln und Ablauf

### 1.1 Setup (TV)

- Einzige Option: **Runden 1 / 3 / 5**, Standard 1. Darunter ein Satz: „Heb dieselbe Flagge wie der Ansager. Aber fall nicht auf ihn herein!“
- „Los geht’s“ braucht zwei verbundene Mitspieler (Menschen oder Bots) und legt die Teilnehmer fest. Wer später kommt, schaut zu und ist bei der nächsten Partie dabei.
- „Revanche“ im Endstand übernimmt die Rundenzahl und startet sofort: neue ID, null Punkte, kein Setup.

### 1.2 Zustandsautomat

```text
setup ─begin─▶ countdown ─▶ play ─Runde entschieden─┬─ letzte Runde ─▶ finished
                 ▲   ▲        │                     └─ sonst ─▶ roundEnd ─┐
                 │   └────────┘ TV war weg                                │
                 └──────────────────── nächste Runde ─────────────────────┘
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `countdown` | 3 s, vor Runde 1 5 s | 3-2-1. Vor Runde 1 vorher 2 s Regelkarte: rot = links, blau = rechts, beide = nicht drücken. |
| `play` | höchstens rund 1 Min., danach Stechen | Folge von Takten (1.3), bis die Runde entschieden ist. |
| `roundEnd` | 3,5 s | Rundensieger, Punkte, Gesamtstand. **Entfällt nach der letzten Runde**, bei `rounds === 1` also ganz. |
| `finished` | – | Siegerehrung, Rangliste, großer Knopf „Revanche“. |

- Nach dem letzten Ausscheiden bleibt `play` noch 1,4 s stehen, damit der Sturz zu sehen ist. Erst dann folgt `roundEnd` oder `finished`.
- `step` steigt bei jedem Phasenwechsel, nicht bei jedem Takt (Begründung in 2.2). Jede Aktion nennt den erwarteten `step`.

### 1.3 Ein Takt

```text
Signal            letzte Bewegung                      Urteil            nächstes Signal
  │ Flagge(n) hoch     │                                  │                    │
  ├──── 0–220 ms ──────┼───── Fenster ─────┬── 100 ms ────┼────── Ruhe ────────┤
  │  (nur bei Finten)  │  nach Stufe       │  Kulanz      │  Ergebnis, 2 Ticks │
```

- **Das Fenster beginnt mit der letzten Bewegung** der Flaggen. Ein Seitenwechsel kostet deshalb keine Reaktionszeit.
- Es zählt der **erste** Druck je Takt, er ist endgültig. Doppeltes Tippen und beidhändiges Hämmern bringen nichts.
- Drücken in der Ruhe zwischen zwei Takten bleibt folgenlos. Die Tasten sperren dabei nicht, sonst wäre das Entsperren ein Signal. **[Annahme]**
- Geurteilt wird für alle gemeinsam am Ende des Takts. Ein sofortiges „Falsch!“ würde den anderen die Lösung verraten.
- Fliegt jemand, dauert die Ruhe 900 ms länger. Vor einer neuen Stufe kommen 600 ms mit „Schneller!“ dazu.

### 1.4 Kommandos und Finten

| `kind` | Bewegung | Richtig ist |
|---|---|---|
| `echt` | eine Flagge geht hoch und bleibt oben | diese Seite |
| `zuck` | eine Flagge geht hoch und wird nach `hold` eingezogen | nicht drücken |
| `wechsel` | eine Flagge geht hoch, wird nach `hold` eingezogen, im selben Moment geht die andere hoch | die zweite Seite |
| `doppel` | beide Flaggen gehen gleichzeitig hoch | nicht drücken |

`judge(kind, side, press)` in `src/shared/flags.ts` ist die einzige Wertung und kennt nur `ok`, `wrong`, `feint` und `late`. `side` ist bei `wechsel` die zweite Seite.
Das Ergebnis hängt nie davon ab, ob ein Druck knapp vor oder nach einer Zwischenbewegung eintraf: Bei `zuck` ist jeder Druck falsch, bei `wechsel` jeder auf die erste Seite. Netzschwankungen entscheiden dort also nichts.

**Seite und Farbe:** Links ist immer links **aus Sicht der Zuschauer** und immer rot, auf TV und Handy gleich. Der Ansager wird nicht gespiegelt.

### 1.5 Eskalation

| Stufe | Takte | Fenster | Ruhe | Taktlänge | Finten | davon `zuck` / `doppel` / `wechsel` | `hold` |
|---|---|---|---|---|---|---|---|
| 1 | 3 | 1400 ms | 900 ms | 2,40 s | – | – | – |
| 2 | 3 | 1150 ms | 800 ms | 2,05 s | – | – | – |
| 3 | 4 | 950 ms | 700 ms | 1,75 s | 20 % | alle `zuck` | 140 ms |
| 4 | 4 | 800 ms | 620 ms | 1,52 s | 25 % | 1 : 1 : 0 | 160 ms |
| 5 | 4 | 680 ms | 560 ms | 1,34 s | 30 % | 1 : 1 : 1 | 180 ms |
| 6 | 4 | 570 ms | 500 ms | 1,17 s | 35 % | 1 : 1 : 1 | 200 ms |
| 7 | 12, dann Stechen | 480 ms | 460 ms | 1,04 s | 40 % | 1 : 1 : 1 | 220 ms |

- Die Takte ergeben zusammen 49 s, mit Zuschlägen für Stufenwechsel und Stürze höchstens rund eine Minute. Fünf Runden dauern also höchstens gut fünf Minuten, meist deutlich weniger.
- **`hold` wächst mit der Stufe**, weil eine länger stehende Finte schwerer ist: Nach 140 ms lässt sich ein Druck noch abbrechen, nach 220 ms ist der Finger oft schon unterwegs.
- Seite und Art werden je Takt unabhängig gezogen, ohne Ausgleich. Regeln wie „nie viermal links“ ließen sich mitzählen.
- Der Rhythmus einer Stufe ist gleichmäßig und öffentlich. Man weiß, *wann* etwas kommt, aber nie, *was*.

### 1.6 Ausscheiden, Gleichstand und Stechen

1. Wer im Takt falsch liegt, ist raus. Bleibt genau eine Person übrig, gewinnt sie die Runde.
2. **Fallen alle Verbliebenen im selben Takt**, ist niemand davon raus. Es beginnt das **Stechen** unter genau diesen Personen, mit 1,2 s Ansage „Stechen! Der Langsamste fliegt.“
3. Das Stechen beginnt auch, wenn nach dem 12. Takt der Stufe 7 noch mindestens zwei stehen.
4. Im Stechen kommen nur `echt`-Takte, die Stufe bleibt stehen. Wer falsch liegt, fliegt. Liegen alle richtig, fliegt die langsamste Reaktion, gemessen am Eingang am Server.
5. Liegen alle daneben oder sind alle exakt gleich schnell, zählt der Takt als ergebnislos. Nach **drei ergebnislosen Takten hintereinander** teilen sich die Verbliebenen den Rundensieg.

Damit endet jede Runde sicher, auch wenn niemand drückt oder nie jemand einen Fehler macht.

### 1.7 Punkte

- **Ein Punkt je überlebtem Mitspieler**, also für jeden, der in einem früheren Takt ausgeschieden ist. Wer im selben Takt fliegt, bekommt gleich viel. Der Rundensieg bringt damit immer die meisten Punkte.
- `finished` nennt die Sieger als `champions` vom Server: bei einer Runde die Rundensieger, sonst alle mit der höchsten Punktzahl. Ein geteilter Sieg ist möglich.
- `champions()` und `verdict()` aus `show/parts.tsx` passen hier nicht: Teilen sich alle den Sieg, hat niemand Punkte, und es hieße „Niemand hat gepunktet“.

## 2. Server

### 2.1 Dateien

```text
src/shared/flags.ts                 Typen, Tempotabelle, alle Spielwerte, judge(), Texte für Ausscheiden
src/server/flags/beat.ts            drawBeat(rng, tempo, sudden): Art, Seite, Bewegungen eines Takts
src/server/flags/flags.ts           Klasse Flags: act(), tick(), view(seat), carry(), dispose()
src/server/bots/games/flags.ts      Bot-Adapter
src/client/flags/FlagsGame.tsx      Weiche TV/Handy
src/client/flags/Screen.tsx         TV: Setup, Kopfzeile, Rundenende, Endstand
src/client/flags/Stage.tsx          Canvas mit Bildschleife, Avatare und Namensschilder als DOM darüber
src/client/flags/stage/{host,crew,backdrop,fx}.ts   Ansager · Plattformen und Flaggen · Kulisse · Teilchen
src/client/flags/motion.ts          reine Kurven: Arm, Hüpfer, Sturz aus der verstrichenen Zeit
src/client/flags/Pad.tsx            Handy: zwei Tasten, Ausgeschieden, Zuschauer
src/client/flags/{cues,sound}.ts, flags.css
tests/flags.test.ts
```

Aus `src/client/show/parts.tsx` kommen `Setup`, `Ranks`, `Encore`, `PadHead`, `Wait`, `Lost` und `hue`, die Platzfarben also aus `duel/Booths.tsx`.

### 2.2 Klasse und Zeit

```ts
new Flags(roster, notify, online, push, previous?: { rounds: FlagsRounds }, options?: { rng?: Rng; now?: () => number; timer?: boolean })
```

- `act(seat, step, action)` ist der einzige Eingang. `seat` kommt aus der Sitzung, der Rest ist ungeprüft und wird feldweise gelesen.
- **Ein Timer:** `setTimeout` auf die nächste Frist, höchstens 100 ms voraus. So treffen Signale genau, und eine Trennung des TV fällt trotzdem sofort auf. `tick()` arbeitet alles Fällige ab, Tests rufen es mit eigener Uhr selbst auf.
- **Gewertet wird die Eingangszeit**, nie der Takt des Timers. Das Fenster läuft ab dem tatsächlichen Versand der Bewegung, ein verspäteter Timer kostet also niemanden Zeit.
- **Kulanz 100 ms** (`lagMs`) auf jedes Fenster, für alle gleich, als Ausgleich für WLAN und TV. Der TV zeigt sie nicht an. Einen Uhrenabgleich wie in Punktlandung braucht es nicht, weil nur eine Schwelle zählt. Allein im Stechen kann ein langsames WLAN einige Millisekunden kosten. **[Annahme]**
- **Die Aktion nennt keinen Takt.** Hängt die Ansicht am Handy kurz, würde ein richtiger Druck sonst als veraltet verworfen, obwohl die Person nur auf den TV schaut. Der Server ordnet nach Eingang zu. Ein Druck, der erst nach dem Urteil eintrifft, ist folgenlos, weil die Person dann schon raus ist.
- `notify()` bei Phasenwechsel, jeder Bewegung der Flaggen, Urteil und Beginn des Stechens. Ein Druck geht nur per `push` an das eigene Handy und den TV (`push(0)`).

### 2.3 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.flags`, `"flags"` in `start` und in `OrderEvent`, Event `flags(id, step, action)` |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, eigener Startzweig mit `push` und sofortigem `begin` nach einer Vorpartie, Aufräumen in `lobby`, im allgemeinen Teil und in `leave` |
| `src/server/desk.ts` | Runden, „Los geht’s“ und „Revanche“ für das Handy mit Host-Rechten |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter. **Kein** Eintrag in `tvFields` |
| `src/shared/gameCatalog.ts` | Eintrag vor `ice`: `show`, 2–8, „1–5 Min.“, Tags `2D`, `Tempo`, `Finten`; dazu `allGameKinds` |
| `src/client/main.tsx` | Routing und `gameId`-Kette |
| `src/client/music.ts` | Track `flags` und Zweig in `resolveMusic` (M2) |
| `README.md`, `CLAUDE.md` | Regeln, ausgeführte Prüfungen, Architekturabsatz (M4) |

`desk.ts` stand nicht im Auftrag, ist aber laut `CLAUDE.md` Pflicht: Ohne den Fall fehlen dem Handy mit Host-Rechten die Knöpfe.

### 2.4 Aktionen und Ansicht

```ts
export type Side = "left" | "right"; // left = rot, right = blau
export type FlagsAction =
  | { type: "setup"; rounds: 1 | 3 | 5 } | { type: "begin" } // Host
  | { type: "press"; side: Side };

export type FlagsOut = "wrong" | "feint" | "late" | "slow" | "gone"; // slow: Stechen, gone: getrennt
export type FlagsSeat = {
  seat: number; name: string; character: number; online: boolean; points: number;
  alive: boolean; // steht in dieser Runde noch
  out?: FlagsOut; // Grund, ab dem Urteil
  place?: number; // Platz in dieser Runde, sobald er feststeht
  gain?: number; // Punkte dieser Runde, sobald sie entschieden ist
  press?: Side; // TV: laufender Takt, sofort. Handys: erst nach dem Urteil
};
export type FlagsBeat = {
  n: number; // zählt in der Runde hoch
  moves: number; // Bewegungen bisher, 1 ab dem Signal
  left: boolean; right: boolean; // welche Flaggen gerade oben sind
  open: boolean; // false ab dem Urteil
  answer?: Side | "none"; // ab dem Urteil
};
type Shared = {
  id: string; step: number; phase: "setup" | "countdown" | "play" | "roundEnd" | "finished";
  paused?: "tv" | "players";
  rounds: 1 | 3 | 5; round: number;
  tempo: number; // 1–7
  sudden?: true; // Stechen
  seats: FlagsSeat[]; // setup: alle im Raum, danach die Teilnehmer
  beat?: FlagsBeat;
  clock?: { left: number; total: number }; // countdown, Fenster ohne Kulanz oder Ruhe, in ms
  winners?: number[]; // sobald die Runde entschieden ist
  champions?: number[]; // finished
};
export type FlagsView =
  | (Shared & { role: "tv" })
  | (Shared & { role: "pad"; me?: { alive: boolean; press?: Side } }); // me fehlt bei Zuschauern
```

### 2.5 Zero-Leak

`view(seat)` ist die einzige Stelle für Ansichten und baut jedes Feld einzeln auf. Zwei Regeln tragen den Schutz:

1. **Kommende Takte existieren nicht.** `drawBeat` würfelt erst im Moment des Signals. Es gibt keine Liste, die durchsickern könnte.
2. **Bewegungen gehen einzeln hinaus.** Der laufende Takt liegt in `#beat`, die Ansicht zeigt nur, welche Flaggen *gerade* oben sind. Bis zum Einziehen ist eine Finte Feld für Feld gleich einem echten Kommando, auch `clock`. `kind` steht nie in einer Ansicht.

| Information | TV | eigenes Handy | fremde Handys, Zuschauer |
|---|---|---|---|
| Zeitpunkt des nächsten Signals | ja (Rhythmus) | ja | ja |
| Art und Seite kommender Takte | nie | nie | nie |
| Aktuelle Flaggenstellung | ab der Bewegung | ab der Bewegung, wird **nicht angezeigt** | ebenso |
| Dass es eine Finte ist | erst durch die sichtbare Bewegung | ebenso | ebenso |
| Druck im laufenden Takt | sofort | nur der eigene | erst ab dem Urteil |
| Richtig oder falsch | ab dem Urteil | ab dem Urteil | ab dem Urteil |

- Die Flaggenstellung steht auch in der Handy-Ansicht, weil der Bot strikt auf `view(seat)` handelt. Sie ist in diesem Moment für alle am TV zu sehen. Ein manipuliertes Handy könnte sie auswerten, das bleibt bewusst offen.
- Der TV zeigt gehobene Spieler-Flaggen sofort. Abschauen lohnt nicht: Der Ansager zeigt dasselbe früher.
- Mimik, Klang und Ausholbewegung sind bei Finte und echtem Kommando gleich, bis die Flagge zurückgeht.

### 2.6 Bot-Adapter

`TurnAdapter<FlagsView, Memory>`, nur mit `view(seat)`, ohne Fernsehbild. Schlüssel ist `Runde:n:moves`, gewürfelt wird je Schlüssel einmal und im Gedächtnis gemerkt, weil `cue` bei jeder Ansicht erneut fragt.

- **Reaktionszeit** ab der Bewegung: normalverteilt um `380 ms + 0,17 × Fenster`, Streuung 60 ms, mindestens 240 ms. Das ergibt im Mittel 618 ms in Stufe 1 und 462 ms in Stufe 7. Dort sind rund 2 % der Drucke zu spät.
- **Falsche Seite:** 2 % je Takt.
- **`zuck`, `wechsel`:** Bei der zweiten Bewegung fällt der Bot mit 6 % (Stufe 3) bis 18 % (Stufe 7) herein: Er behält den Schlüssel, der alte Timer läuft weiter. Sonst bricht er ab (`cue` liefert nichts) oder reagiert mit neuem Schlüssel auf die zweite Seite.
- **`doppel`:** 8 % drücken trotzdem.
- `act` prüft an der frischen Ansicht, dass der Takt offen ist, der Bot steht und noch nicht gedrückt hat.
- Das Bot-Tempo „Schnell“ wirkt hier nicht: Schnellere Reaktionen wären stärkeres Spiel, nicht kürzere Denkzeit. **[Annahme]**

Hereinfallen kann nur, wer in diesem Takt schon auf die erste Flagge reagieren wollte. Gewürfelt wird das einmal je Bewegung.

### 2.7 Ausfälle

| Fall | Verhalten |
|---|---|
| TV offline in `countdown` oder `play` | `paused: "tv"`. Der laufende Takt verfällt ohne Urteil. Nach der Rückkehr 3 s `countdown`, dann weiter mit denselben Stehenden, derselben Stufe und demselben Zählerstand |
| TV offline in `roundEnd` | Uhr steht und läuft danach weiter |
| Alle Teilnehmer offline | wie TV offline, `paused: "players"` |
| Einzelnes Handy offline | Der Takt läuft weiter. Ohne Druck gilt die normale Wertung: raus beim nächsten echten Kommando (`gone`), Finten übersteht man. Keine Schonfrist, sonst ließen sich schwere Takte per Flugmodus überspringen **[Annahme]** |
| Handy kommt zurück | aktuelle Ansicht. Wer noch steht, spielt sofort weiter, ein liegender Finger zählt nicht |
| Alle Verbliebenen fallen gleichzeitig, einige offline | Ins Stechen kommen nur die Verbundenen. Ist es genau eine Person, gewinnt sie. Ist niemand davon verbunden, teilen sie sich die Runde |
| Rundenbeginn | Aufgestellt werden nur Verbundene. Sind es weniger als zwei, endet die Partie mit dem aktuellen Stand |
| Reconnect TV | Ansicht stellt Flaggen, Stürze und Stand ohne Nachholen von Klang und Animation her |
| Host beendet (`leave`) oder Partie vorbei | `dispose()` stoppt den einzigen Timer |

`paused` wird aus den Verbindungen abgeleitet, Bots gelten immer als online.

## 3. Fernseher

### 3.1 Aufbau (1280 × 720)

```text
┌──────────────────────────────────────────────────────────────┐
│ Runde 1/3            SHY GUY SAYS             Tempo ▮▮▮▯▯▯▯  │
│                          ___                                 │
│                 ◀🚩     (o o)     🚩▶                         │
│                    \____/|█|\____/                           │
│                     ▬▬▬▬▬▬▬▬▬▬▬▬  (Fenster läuft ab)         │
│   ◀🚩        🚩▶        ◀🚩                                   │
│   (Ada)     (Ben)     (Cem)      (Robo)      (Dana)          │
│  ▀▀▀▀▀▀▀   ▀▀▀▀▀▀▀   ▀▀▀▀▀▀▀    ▀▀▀▀▀▀▀     ▀▀▀▀▀▀▀          │
│ ⚙               Welche Flagge?                               │
└──────────────────────────────────────────────────────────────┘
```

- Ein Canvas in Geräteauflösung (höchstens Faktor 2), logische Größe 1280 × 720, `requestAnimationFrame`. Darüber liegen als DOM `Avatar`, Name, `<BotTag seat />` und Status, damit sie scharf und vorlesbar bleiben (Muster `pinpoint/Stage.tsx`).
- Ansager: Mitte x = 640, y 90–390, Flaggen ±170 px. Er bekommt die größte freie Fläche, nichts darf seine Flaggen verdecken.
- Plattformen: eine Reihe, y 430–640, x 50–1230, je Platz höchstens 190 px breit, bei acht Personen 147 px. Sie stehen in Sitzreihenfolge und rücken beim Ausscheiden nicht auf.
- Unten links bleiben 72 × 72 px für das Zahnrad (`GameMenu`) frei. Schrift mindestens 24 px, Namen mindestens 20 px.
- Die Kulisse wird einmal gemalt und danach kopiert.

### 3.2 Farben und Symbole

| | links | rechts |
|---|---|---|
| Farbe | Rot `#e5383b` | Blau `#2f6fed` |
| Form | Dreieckswimpel | Rechteckflagge |
| Zeichen | ◀ | ▶ |
| Handy | LINKS / ROT | RECHTS / BLAU |

- Form, Zeichen und Seite unterscheiden die Flaggen auch ohne Farbe. Das gilt für Ansager, Spieler-Flaggen und Tasten gleich.
- Die Plattform trägt die Platzfarbe aus `Booths.tsx`, die gehobene Flagge immer die Kommandofarbe. Zwei Platzfarben sind selbst rot und blau, deshalb darf die Platzfarbe nie auf der Flagge erscheinen.

### 3.3 Ansager und Choreografie

- **Eigene Figur**, keine Nachbildung der Nintendo-Figur: ein kleiner, schüchterner Tambourmajor mit viel zu großem Hut, unter dem nur die Augen hervorschauen.
- Ruhe: Er wippt im Takt, zwei Ticks holen zum Signal aus. Diese Ausholbewegung ist immer dieselbe.
- Signal: Der Arm ist nach 80 ms oben, das Einziehen dauert ebenso lang. Die Bühne reagiert allein auf die neue Flaggenstellung, nie auf eine Vorausberechnung.
- Nach dem Urteil: Häkchen oder Kreuz je Plattform, die Arme sinken. Ist jemand auf eine Finte hereingefallen, kichert er hinter dem Hut hervor.
- **Ausscheiden (900 ms):** Die Plattform klappt weg, die Figur rudert mit den Armen und rutscht nach unten aus dem Bild. Je Grund ein kurzer Text: „Falsche Flagge!“, „Reingefallen!“, „Zu langsam!“, „Am langsamsten!“, „Verbindung weg“. Danach bleibt ein abgedunkelter Kopf mit Platzierung stehen.
- **Endstand:** Sieger groß in der Mitte mit beiden Flaggen, Konfetti, darunter die Rangliste und die Knöpfe „Revanche“ (groß, mit Fokus) und „Zur Spielauswahl“. Bei einer Runde ordnet die Rangliste nach Ausscheiden, sonst nach Punkten.

### 3.4 Weniger Bewegung

Bei `prefers-reduced-motion` entfallen Wippen, Wackeln, Takt-Impulse, Konfetti und Rutschpartie, Ausgeschiedene blenden aus. Die Flaggenbewegung bleibt, sie ist das Spiel.

## 4. Handy

```text
Hochformat 390 × 844            Querformat 844 × 390
┌─────────────────┐             ┌──────────────────────────────┐
│ (Ada)     3 Pkt │             │ (Ada)                  3 Pkt │
│┌───────┐┌──────┐│             │┌─────────────┐┌─────────────┐│
││       ││      ││             ││      ◀      ││      ▶      ││
││   ◀   ││  ▶   ││             ││    LINKS    ││   RECHTS    ││
││ LINKS ││RECHTS││             ││     ROT     ││    BLAU     ││
││  ROT  ││ BLAU ││             │└─────────────┘└─────────────┘│
││       ││      ││             └──────────────────────────────┘
│└───────┘└──────┘│
└─────────────────┘
```

- Die Tasten liegen **immer nebeneinander**, auch im Hochformat, sonst stimmen Links und Rechts nicht. Sie füllen alles unter der Kopfzeile.
- Auslösung über `onPointerDown`, dazu `onClick` nur bei `detail === 0` für die Tastatur. Gesendet wird normal, nicht `volatile`.
- „Gedrückt“ zeigt das Handy sofort aus dem eigenen Finger (Taste sinkt ein, `navigator.vibrate(15)`). Bestätigt (`me.press`), richtig und raus kommen nur vom Server.
- **Kein Kommando am Handy:** Es zeigt weder Flaggenstellung noch Fenster oder Tempo, nur „Schau auf den Fernseher!“. Zwischen den Takten ändert sich nichts.
- Ausgeschieden: „Raus!“ mit Grund und Platz, dazu wie viele noch stehen. Die Tasten verschwinden erst mit dem Urteil.
- Zuschauer: wer noch steht, Gesamtstand und „Du bist bei der nächsten Partie dabei.“
- Offline und in der Pause sind die Tasten gesperrt und nennen den Grund.
- `touch-action: none`, `user-select: none`, kein Kontextmenü, Höhe `calc(100dvh - var(--remote, 0px))` mit `svh` als Rückfall, `env(safe-area-inset-*)`, kein Scrollen und Zoomen.

## 5. Ton (nur TV, ab M2)

`cues.ts` leitet alle Klänge rein aus zwei aufeinanderfolgenden Host-Ansichten ab, `sound.ts` spielt sie über `output(ctx)`. Beim ersten Stand und eine Sekunde nach dem Wiederverbinden bleibt es still, `dispose()` schließt den Audio-Context.

| Anlass | Klang |
|---|---|
| `countdown` | drei Töne und ein höherer bei Null |
| Ruhe | zwei Holz-Ticks im letzten Stück vor dem Signal, zeitlich aus `clock.left` |
| Flagge geht hoch | Swoosh, links tiefer, rechts höher; bei beiden Flaggen beide |
| Flagge wird eingezogen | Finten-Quiek, erst mit der zweiten Bewegung |
| Urteil | ein gemeinsames Pling, wenn jemand richtig lag; je Ausgeschiedenem eine Tröte, leicht versetzt |
| neue Stufe, Stechen | kurzer Aufwärtslauf, Trommelwirbel |
| Runden- und Partieende | kurze und lange Fanfare |

**Musik:** Track `flags`, treibender Marsch-Loop mit 132 bpm, `rush` 156. `setup`, `roundEnd` und `finished` laufen `calm`, `countdown` und Stufe 1–3 `normal`, ab Stufe 4 und im Stechen `rush`, in der Pause still.
Die Musik hat eine eigene Uhr und läuft **nicht** taktgleich mit den Kommandos. Den Takt geben deshalb die Holz-Ticks vor, die Musik bleibt perkussiv zurückhaltend.

## 6. Meilensteine

**M1 – Grundspiel**
- `shared/flags.ts`, Engine mit allen Phasen, Tempotabelle, `echt`-Takten, Wertung, Stechen, Punkten und Ansichten nach 2.5. Takte sind schon als Folge von Bewegungen angelegt, M2 ergänzt nur Arten.
- Registrierung nach 2.3 ohne Musik, Bot-Adapter ohne Finten, spielbare TV-Bühne und Handy mit zwei Tasten.
- Von 2.7 nur das Nötigste: TV-Pause ohne Absturz, Offline zählt als kein Druck, `dispose()`.

**M2 – Finten und Ton**
- `zuck`, `doppel`, `wechsel` nach 1.5, verfeinerte Bots, `cues.ts`, `sound.ts`, Track `flags`.
- **Stand 25.12.2026:** umgesetzt, geprüft nur mit `npm run typecheck`. Quoten, Mischung und `hold` stehen in `tempos`, die Regelkarte nennt jetzt auch „beide = nicht drücken“.
  Der Abstand der Holz-Ticks beträgt 40 % der Ruhe der Stufe. `tests/music.test.ts` ist um den Track ergänzt, aber noch nicht gelaufen. Klang, Mischung und Schwierigkeit sind ungehört und ungespielt.

**M3 – Feinschliff**
- Choreografie, Sturz, Takt-Impulse, Konfetti und Siegerehrung, `prefers-reduced-motion`, Hoch- und Querformat, acht Personen am TV, Zuschauer-Ansicht.
- **Stand 25.12.2026:** umgesetzt, geprüft nur mit `npm run typecheck`, im Browser noch nicht angesehen. Wippen, Lichter und Holz-Ticks nehmen denselben Abstand aus `tickGap` in `motion.ts`.
  Zusätzlich verdunkelt sich die Bühne im Stechen. Häkchen und Kreuz folgen jetzt der Antwort, nicht dem Ausscheiden: Vor einem Stechen sehen alle ihr Kreuz.
  Abweichungen von 3.1: Bei acht Personen steht der Grund des Ausscheidens in 20 statt 24 px, sonst passt „Am langsamsten!“ nicht in den Platz. Lange Namen werden abgeschnitten statt kleiner.

**M4 – Robustheit**
- 2.7 vollständig, `tests/flags.test.ts`, Einträge in den zentralen Tests, README und `CLAUDE.md`.
- **Stand 25.12.2026:** umgesetzt. Typprüfung, Build und die vier Testdateien aus Kapitel 7 sind bestanden (83 Tests). `tests/flags.test.ts` prüft zusätzlich die Quoten der Finten, die Bots und die Klänge.
  Offen sind die vollständige Suite vor dem Merge und ein Probespiel mit TV und Handys.

## 7. Prüfung

- Nach M1, M2 und M3 ausschließlich `npm run typecheck`.
- Am Ende von M4 einmal `npm run typecheck`, `npm run build` und
  `node --test tests/flags.test.ts tests/leave.test.ts tests/music.test.ts tests/bots.test.ts`.
- Angefasst werden `leave.test.ts` (Feld und Spiel), `music.test.ts` (Track) und `bots.test.ts` (ein Durchlauf). `catalog.test.ts` leitet alles aus dem Katalog ab und bleibt unverändert.
- `tests/remote.test.ts` prüft die Knöpfe aus `desk.ts` ebenfalls über den Katalog und erfasst das Spiel ohne Änderung. Nach der Vorgabe läuft sie hier nicht mit, sondern erst mit der vollen Suite vor dem Merge.
- Kein Browser-Skript, keine Massensimulation, kein Vitest. Aussehen, Spielgefühl und Latenz bleiben damit bis zu einem Probespiel mit echtem TV und Handys ungeprüft.

**`tests/flags.test.ts`** (`node:test`, eigene Uhr über `now`, `timer: false`, fester `Rng`):

1. `judge` für alle vier Arten mit beiden Seiten und ohne Druck; nur der erste Druck zählt.
2. Fenstergrenze: genau auf `Fenster + 100 ms` zählt, 1 ms später nicht. Bei `wechsel` läuft das Fenster ab der zweiten Bewegung. Drücken in der Ruhe ist folgenlos.
3. Gleichzeitiges Ausscheiden: Stechen mit genau diesen Personen, die Langsamste fliegt, geteilter Sieg nach drei ergebnislosen Takten, Stechen nach dem letzten Takt der Stufe 7.
4. `rounds === 1` geht nach dem Sturz direkt in `finished`, bei 3 kommt `roundEnd` genau zweimal. Punkte bei gleichzeitigem Ausscheiden.
5. Zero-Leak: Bis zum Einziehen sind die Ansichten von `zuck`, `wechsel` und `echt` gleich. Nie steht `kind` darin. Drückt jemand, ändern sich fremde Handy-Ansichten bis zum Urteil nicht.
6. Falsche ID, falscher `step`, ungültige Seite, Zuschauer und Host-Befehle vom Handy bleiben wirkungslos.
7. Ausfälle: TV-Pause verwirft den Takt und behält den Stand, ein getrenntes Handy hält nichts auf, Rückkehr mit aktuellem Stand, `dispose()` hinterlässt keinen Timer.

## 8. Entschiedene Design-Fragen (25.12.2026)

1. **Beide Flaggen gleichzeitig oben:** nicht drücken.
2. **Alle Verbliebenen fallen im selben Takt:** Stechen, in dem pro Takt die langsamste Reaktion fliegt (1.6).
3. **Punkte bei 3 und 5 Runden:** ein Punkt je überlebtem Mitspieler (1.7).
