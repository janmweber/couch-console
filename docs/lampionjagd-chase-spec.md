# Mario Chase – technische Spec (Neubau, 3D-Split-Screen, 1 gegen 1–4)

Stand: 19.12.2026 · Status: **Meilenstein 1 bis 4 umgesetzt** (Design-Entscheidungen in Kapitel 5).

„Mario Chase“ wird von Grund auf neu gebaut: Ein **Läufer** entkommt 1–4 **Fängern**. Die Fänger teilen
sich den Fernseher im Split-Screen und müssen sich laut zurufen, wo der Läufer steckt. Alle spielen mit ihrer normalen
Lobbyfigur; der Läufer trägt einen leuchtenden Lampion, die Fänger bunte Kappen und Umhänge. Vorbild ist die
asymmetrische Verfolgungsjagd aus *Mario Chase*. Karten, Figuren, Klänge und Zahlenwerte sind eigene Entwürfe.
Seit dem 24.12.2026 trägt das Spiel im UI den Namen des Vorbilds (vorher „Lampionjagd“), fremde Figuren verwendet es nicht.

Der Neubau ersetzt das alte Spiel an derselben Stelle: `kind: "hunt"`, Raumfeld `room.hunt`, View-Feld `hunt`,
Event `hunt`, Anzeigename „Mario Chase“. Es gibt nie zwei Jagd-Spiele nebeneinander.

| Konvention | Vorbild im Repo |
| --- | --- |
| Spielklasse mit `id`, `phase`, `view(seat)`, `notify()`, `online(seat)`, `sync()`, `dispose()` | `src/server/mansion.ts` |
| Geheimer Zustand nur in `#secret`, alle Projektionen in einer Datei | `src/server/mansionView.ts` |
| Kreis gegen Kacheln, Drehratenbegrenzung | `move`/`turn` in `src/server/mansionPhysics.ts` (unverändert importiert) |
| Sichtlinien und Kegelpolygon | `clearLine`, `fan`, `angleDiff` in `src/shared/heist.ts` |
| Rollen-Rotation mit Zuschauern | `planRound`/`pendingThieves` in `src/server/heistRotation.ts` mit `max: 5` |
| Zufall mit Seed für Tests | `cryptoRng`/`seeded` in `src/server/tavern/rng.ts` |
| 3D-Lifecycle, Schleife, Freigabe | `useScene`, `startLoop`, `release`/`track` in `src/client/three/` |
| Stehende 3D-Figuren mit Beinen | `candidate(k, character, 0, true)` aus `src/client/studio/Cast.ts`, Aufbau wie `hunterFigure()` in `src/client/mansion/Figures.ts` |
| Schwebender Stick | `src/client/mansion/Stick.tsx` (unverändert importiert) |
| Nähe-Puls mit Vibration und Randleuchten | `useHeartbeat`/`buzz`/`canVibrate` in `src/client/mansion/heartbeat.ts` |
| Web-Audio nach Host-Klick | `unlock`/`context`/`release` in `src/client/bomb/sound.ts`, Mixer-Muster `mansion/sound.ts` |

### 0.1 Was ersetzt wird, was bleibt

| Datei | Schicksal |
| --- | --- |
| `src/client/hunt/models.ts` | **Bleibt unverändert, am selben Pfad.** `kit()`, `texture()` und `Kit` werden von `bomb`, `duel` und `mansion` importiert, außerdem von `heist`, `studio` und `tavern`. |
| `src/shared/fair.ts` | Entfällt in M1. Wird nur vom alten Spiel importiert: `protocol.ts`, `server/hunt.ts`, `client/hunt/*`, `tests/hunt.test.ts`. |
| `src/client/hunt/`: `Cover.ts`, `Fair.ts`, `Harbor.ts`, `HuntGame.tsx`, `Map.tsx`, `Plush.ts`, `TV.tsx`, `hunt.css` | Entfallen in M1 oder werden neu geschrieben. Nur das Prinzip der Fragment-Verdeckung zieht um (3.5). Die Fuchs- und Dachsfiguren aus `Plush.ts` werden ersatzlos durch die Lobbyfiguren abgelöst (3.4). |
| `src/server/hunt.ts` | Wird vollständig neu geschrieben, Pfad und Klassenname `Hunt` bleiben. |
| `tests/hunt.test.ts`, `tests/hunt-socket.test.ts` | Werden durch neue Tests ersetzt. |
| `src/client/studio/Cast.ts`, `src/client/mansion/Figures.ts` | Bleiben unverändert. `candidate()` wird importiert, `Figures.ts` ist nur Vorlage. |
| Event `steer` | Entfällt, ersetzt durch `huntStick` (2.8). |
| `CLAUDE.md`, README, `docs/lampionjagd/*.png` | Textstellen zu `fair.ts`, 25 Hz und Regeln in M1 anpassen, in `CLAUDE.md` auch die Ausnahme bei den Platzfarben (5.1); Bilder und Prüfungen in M4. |

### 0.2 Festgelegte Auslegungen

1. **Startgatter in der Mitte:** Die Fänger starten in einem geschlossenen Pavillon auf dem Zentralplatz. Damit ist der Start
   zu allen vier Zonen gleich weit, und die geschlossenen Gatter sperren zugleich die Sicht auf den Läufer.
2. **Zonenfarben sind reserviert:** Rot, Gelb, Grün und Blau bedeuten überall nur Zonen, auch nicht „heiß/kalt“ bei den Metern.
   Gold-Orange steht überall für den Läufer: Kostüm, eigener Marker, Meterzahl und Nähe-Puls.
3. **Der Stern gehört nur dem Läufer.** Fänger können ihn bewachen, aber nicht einsammeln.
4. **Die Steuerung der Fänger bleibt „hoch = laufen, seitlich = lenken“** wie im bisherigen Spiel, ergänzt um Umdrehen, Lenkhilfe und
   Zielhilfe (1.5).

---

## 1. Regelwerk

### 1.1 Überblick

- 2–5 aktive Spieler: genau ein Läufer, die übrigen 1–4 (`f`) sind Fänger. Bei 6–8 Online-Spielern spielen 5, der Rest
  schaut zu und rückt mit der Rotation nach, falls sie an ist (1.10).
- **Fänger gewinnen**, sobald einer den Läufer fängt (1.6). **Der Läufer gewinnt**, wenn die Zeit abläuft.
- Nur der Läufer hat eine Karte, und zwar auf seinem Handy. Die Fänger sehen ihre Kachel am Fernseher, die Zone, in der sie
  stehen, und ihre Entfernung zum Läufer in ganzen Metern. Eine Richtung oder Minimap gibt es nicht.

### 1.2 Phasen

| Phase | Dauer | Inhalt |
| --- | --- | --- |
| `setup` | offen | Host wählt am TV: Läufer (Tipp oder „Zufall“), Arena, Besetzung bei > 5. Button „Jagd beginnen“. Dauer, Rotation und Zonen-Hinweis haben seit dem 24.12.2026 keinen Knopf mehr, die Befehle nimmt der Server weiterhin an. |
| `brief` | **8 s** | Vorsprung. Der Läufer läuft frei. Die Fänger stehen im Pavillon, das TV zeigt je Kachel die eigene Figur vor dem verschlossenen Gatter und den Countdown. Keine Meterzahl. |
| `chase` | **2:00** oder **2:30** | Jagd, Server-Takt 50 ms (20 Hz). Vorgabe mit Rotation 2:00, ohne 2:30; eine manuelle Wahl bleibt fest (`manual`, wie in Luigi's Ghost Mansion). |
| `result` | 9 s, dann bis zur Host-Wahl | Fang-Zeitlupe (2,4 s) und Jubel (1,3 s), dann Gesamtkarte mit der gelaufenen Route, Punkte. Danach `ready`: „Nächste Runde“ / „Serie beenden“. |
| `finished` | – | Endstand der Serie, Revanche oder Spielauswahl. |

Alles bleibt **eine** Instanz mit `round`. Eine Revanche ist `start(id, "hunt")`: neue Instanz, Punkte 0, Einstellungen
bleiben, nächster Läufer nach Sitzreihenfolge.

### 1.3 Spannungsbogen einer Runde (T = Rundendauer)

| Zeitpunkt | Ereignis |
| --- | --- |
| 0 | „LOS!“. Kollision und Sichtsperre der Gatter entfallen im ersten Takt, sichtbar versinken sie in 0,6 s im Boden. |
| T/2 − 5 s | Ansage „Gleich erscheint der Stern!“, Lichtsäule über der Mitte baut sich auf. |
| T/2 | **Stern erscheint** in der Mitte, bleibt höchstens **25 s** (1.7). |
| 30 s Rest | **Endspurt:** Musik 112 → 140 bpm, Uhr pulsiert. Zonen-Hinweis bei 30, 20 und 10 s Rest (1.8). |
| 10 s Rest | Countdown-Schläge. |
| 0 s Rest | „Entkommen!“. Ein Fang im selben Takt zählt vor dem Zeitablauf. |

### 1.4 Raster, Maßstab, Kacheln

- Eine Kachel ist 1 m. Jede Arena misst **32 × 22 Kacheln**. Koordinaten `x` (Ost), `z` (Süd), `yaw = atan2(dz, dx)`.
- Bewegung ist stufenlos: Kreis (Radius 0,35 m) gegen Kachel-Rechtecke mit Teilschritten ≤ 0,2 m (`mansionPhysics.move`).

| Kachel | Zeichen | Begehbar | Sicht | Wirkung |
| --- | --- | --- | --- | --- |
| Boden | `.` `L` `F` | ja | frei | `L` Startplatz Läufer, `F` Startplatz Fänger |
| Hecke, Bude, Wand | `#` | nein | gesperrt | Höhe 2,6 m |
| Wahrzeichen, Säule | `o` | nein | gesperrt | 4–6 m hoch, füllt den Grundriss bis 2,6 m Höhe |
| Gatter | `G` | erst ab `chase` | erst ab `chase` frei | danach normaler Boden |
| Wasser, Schlamm | `w` | ja | frei | Tempo × 0,65 für beide Rollen, sichtbare Spritzer (M3) |
| Turbo-Streifen | `=` | ja | frei | Tempo × 1,35 für beide Rollen (M3) |
| Rutsche | `>` `<` `^` `v` | nur vom Anfang aus | frei | Einbahn: trägt mit 6,5 m/s bis zum Ende, Stick wirkungslos (M3) |

**Rutschen ohne Physik-Umbau:** Die `solid`-Funktion wird je Figur gebildet. Wer nicht rutscht, kann nur die Anfangskachel
in Pfeilrichtung betreten, alle anderen Rutschkacheln gelten als fest. Wer rutscht, sieht die eigene Rutsche als frei.
Seitlich liegen immer Wände. Das passt in die vorhandene Signatur `move(x, z, dx, dz, r, solid)`.

**Zonen:** `zoneOf(x, z)` liefert `mitte` für Spalte 11–20 und Zeile 7–14, sonst den Quadranten. Jede Zone hat Farbe,
Bodenmuster, Symbol und Wahrzeichen, sodass sie auch bei Farbfehlsichtigkeit eindeutig bleibt:

| Zone | Lage | Farbe | Symbol / Bodenmuster |
| --- | --- | --- | --- |
| Rot | Nordwest | `#e5484d` | ● Punkte |
| Gelb | Nordost | `#f5e02e` (Zitronengelb, deutlich vom Gold-Orange des Läufers getrennt) | ▲ Zickzack |
| Grün | Südwest | `#35b56a` | ■ Karos |
| Blau | Südost | `#3b82f6` | ≈ Wellen |
| Mitte | Zentralplatz | `#e9dfc7` | ★ heller Sandstein, Ringmosaik |

### 1.5 Bewegung und Skalierung

**Läufer:** absoluter Stick, Handy oben = Norden. Tempo proportional zur Auslenkung, voll ab 0,85, Totzone 0,12. Er hat
weder Sprint noch Sprung. Seine Werkzeuge sind Karte, Haken und Stern.

**Fänger** (`src/server/huntSteer.ts`): Der Stick wirkt relativ zur Blickrichtung. `θ` ist der Winkel zu „hoch“, rechts positiv,
also `atan2(x, −y)`, weil `Stick.tsx` `y` nach unten sendet. Volles Tempo gibt es schon ab **halber Auslenkung** (0,5), Totzone 0,12.

| Stickrichtung | Tempo | Drehrate |
| --- | --- | --- |
| \|θ\| ≤ 6° | voll | 0: kleine Abweichungen des Daumens lenken nicht |
| 6° < \|θ\| ≤ 60° | voll | 205°/s · ((\|θ\| − 6°) / 59°)^1,2 |
| 60° < \|θ\| ≤ 145° | bis 110° linear von 1,0 auf 0,45 | ab 65° volle 205°/s |
| \|θ\| > 145°, mindestens halbes Tempo | 0,45 | **Umdrehen:** genau einmal 180° mit 300°/s, Drehseite beim Eintritt fest |

- **Umdrehen** dauert 0,6 s. Kurz zurückziehen genügt, die Drehung läuft auch nach dem Loslassen zu Ende. Wer weiter zieht, läuft
  danach in die neue Richtung, statt sich im Kreis zu drehen.
- **Lenkhilfe** (`guide`, nur bis 45° Neigung): Ist der Weg 1,4 m voraus versperrt, dreht die Figur zur nächsten freien Richtung.
  Die Seite, zu der der Daumen neigt, hat Vorrang; ist dort nur Wand, läuft sie daran entlang. Sind ohne Neigung beide Seiten fast gleich
  weit weg (Gabelung), entscheidet der Mensch. In eine Rutsche lenkt die Hilfe nie. Sie kennt nur den Grundriss.
- **Zielhilfe** des Hechtsprungs (`aim`): Ist der Läufer für diesen Fänger sichtbar, höchstens 2,8 m entfernt und höchstens 30° neben der
  Blickrichtung, geht der Sprung mit Vorhalt dorthin. Sie liest nur `seen`, also was der Fernseher zuletzt zeigte. Mit Stern ruht sie.

**Skalierung** nach Zahl der Fänger `f` der Runde (`scale(f, arena)`, Tempi nach M3, Sprungradien mit der Zielhilfe um etwa 13 % verkleinert; die Startwerte stehen darunter):

| f | Spieler | Läufer | Fänger | Sprungradius | Besonderheit | TV |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 2 | 4,3 m/s | **4,6 m/s** | 1,00 m | Zonen-Glocke alle 15 s (1.8) | 1 Kachel |
| 2 | 3 | 4,5 m/s | 4,6 m/s | 1,10 m | – | 2 Kacheln |
| 3 | 4 | 4,6 m/s | 4,7 m/s | 0,95 m | – | 3 Kacheln + Infofeld |
| 4 | 5 | 4,5 m/s | 4,5 m/s | 0,80 m | – | 4 Kacheln |

Dazu `arenaTempo`: Im Moor laufen die Fänger mit Faktor **0,95**, sonst 1,0 (Turbo-Streifen helfen dem Verfolger, der Schlamm
bremst die Flucht). Die Tempi sind nach M3 fast gleich; weil die Fänger zu mehreren sind und der Läufer sich nur an Zonen-Rufen
und Metern vorbeischleichen muss, gleichen Zahl der Jäger und Sprungradius die Verhältnisse aus: Je mehr Fänger, desto kleiner
der Sprungradius. Ein einzelner Fänger bleibt etwas schneller als der Läufer, weil er nicht einkreisen kann.

*Startwerte vor M3 (Läufer / Fänger / Sprung):* 4,1 / 4,8 / 1,15 · 4,5 / 4,2 / 1,15 · 4,8 / 3,7 / 0,95 · 5,0 / 3,5 / 0,85 m/s.

**Was die Vorprüfung zeigt:** Für diese Spec liefen einfache Bots außerhalb des Repos (40 Runden je Feld, T = 2:00, Zuruf nur
als Zone mit 1,2 s Verzögerung). Fangquote in Prozent:

| f | Lampion-Garten | Moor- & Brückenpark | Winter-Hafen |
| --- | --- | --- | --- |
| 1 | 23 | 15 | 85 |
| 2 | 43 | 33 | 65 |
| 3 | 78 | 90 | 63 |
| 4 | 93 | 98 | 78 |

**Die Startwerte waren damit nicht ausbalanciert.** Zwei Fänger funktionierten in Garten und Moor. Drei und vier Fänger
gewannen trotz des engen Berührungsradius und des gebremsten Tempos zu oft, und im Hafen dominierte schon ein einzelner.
Gut 85 % der Fänge gelangen den Bots per Hechtsprung; der Berührungsradius allein (0,60 statt 0,75 m) änderte die Quoten
kaum. Die Bots lenken fehlerfreier als Menschen im Split-Screen, die Quoten überschätzen die Fänger also vermutlich, und bei 40
Runden schwankt jeder Wert um mehrere Prozentpunkte.

**M3: Bot-Simulation im Repo** (`tests/hunt-bots.ts`, `tests/hunt-sim.test.ts`). Läufer- und Fängerbots nutzen nur, was ein Mensch in
der Rolle hat: Läufer Karte, Fänger Sichtfeld, Meterzahl mit 5-Takt-Raster und Zonen-Rufe mit 1,2 s Verzögerung. Dazu kommen ein
„Menschenfaktor“ (`human`): 4 Takte Reaktionszeit, 0,1 rad Lenkwackeln und 10 % übersehene Sichtungen. Die Fänger teilen
Sichtungen als Zuruf, schneiden dem Läufer den Weg ab und springen nur bei < 2,2 m in Blickrichtung. 60 feste Seeds je Arena und `f`, T = 120 s, Standardfehler ≈ ±6 Punkte (bei 120 Seeds ±4,5). Fangquote:

| f | Lampion-Garten | Moor- & Brückenpark | Winter-Hafen | Mittel | Ø Dauer |
| --- | --- | --- | --- | --- | --- |
| 1 | 37 % | 40 % | 58 % | 45 % | 91 s |
| 2 | 42 % | 50 % | 33 % | 42 % | 86 s |
| 3 | 42 % | 60 % | 28 % | 43 % | 81 s |
| 4 | 47 % | 63 % | 30 % | 47 % | 77 s |

Der Test (`npm test`) verlangt je Feld 25–75 % und je `f` ein Mittel von 38–62 %, damit das Rauschen der 60 Seeds ihn nicht kippt.
Das Ziel bleibt 30–70 % je Feld und 40–60 % im Mittel. Eine längere Messreihe (120 Seeds) lag bei Garten 41 / 39 / 43 / 48 %, Moor
35 / 53 / 64 / 65 % und Hafen 53 / 34 / 31 / 31 %; **der Hafen liegt bei drei und vier Fängern am unteren Rand** (28–34 %).

**Nachmessung mit einfacherer Steuerung** (Lenkkurve, Lenkhilfe, Zielhilfe; dieselben 60 Seeds, die Tabelle und die Punkte darunter
stammen von vorher):

| f | Lampion-Garten | Moor- & Brückenpark | Winter-Hafen | Mittel | Ø Dauer |
| --- | --- | --- | --- | --- | --- |
| 1 | 37 % | 52 % | 70 % | 53 % | 82 s |
| 2 | 48 % | 62 % | 68 % | 59 % | 73 s |
| 3 | 60 % | 62 % | 45 % | 56 % | 70 s |
| 4 | 55 % | 60 % | 55 % | 57 % | 66 s |

Lenkkurve und Lenkhilfe ändern die Quoten der Bots wenig, die Zielhilfe hob sie um 10 bis 20 Punkte. Deshalb sind die
Sprungradien kleiner als nach M3.

**Was die Simulation zeigte und wie die Werte entstanden:**

- Die Startwerte aus der Vorprüfung lieferten mit diesen Bots bei f = 1 ≈ 96 % (der Fänger zu stark) und bei f = 2 ≈ 21 %. Nahe
  Tempogleichheit reagiert die Quote empfindlich: Schon ±0,3 m/s verschieben sie um mehr als 20 Punkte. Deshalb liegen alle Tempi
  nun nah beieinander (4,3–4,7 m/s).
- **Ein Fänger im Hafen:** 98 % mit den Startwerten (4,8 m/s gegen 4,1 m/s). Mit 4,6 m/s gegen 4,3 m/s Läufer liegt die Quote bei
  58 %; im Garten bei 37 %, im Moor bei 40 %. Der Hafen ist bei f = 1 damit die fängerfreundlichste Arena, noch innerhalb des
  Korridors. Ist ein Fänger dort in echten Runden zu stark, ist das Fängertempo im Hafen die nächste Schraube.
- **Drei und vier Fänger:** Der Sprungradius sinkt mit der Fängerzahl (1,25 → 1,10 → 0,90 m), die Tempi bleiben bei 4,5–4,7 m/s.
  Der Hafen ist bei f ≥ 2 läuferfreundlich, solange das Fängertempo unter dem des Läufers liegt; ab etwa Gleichstand kippt es.
- **Moor:** bevorzugt die Fänger um etwa +20 Punkte; der Faktor 0,95 bringt die Quoten in den Korridor.
- Der Sprungradius allein änderte die Quoten wenig, das Fängertempo viel (wie schon in der Vorprüfung).
- **Grenzen:** Die Bots sind großzügig (gemeinsame Sichtungen, kein Daumen-Chaos). Menschen im Split-Screen sind eher schwächer; es
  zählt der Eindruck der ersten echten Serie (Abnahme M3). Dann zuerst `arenaTempo` oder die Fängertempi um je 0,1 m/s verschieben.

### 1.6 Fangen und Hechtsprung

| Größe | Wert |
| --- | --- |
| Fang durch Berührung | Mittelpunktabstand < **0,60 m**. Bewusst eng: Die Figuren berühren sich ab 0,70 m, gefangen ist erst, wer sich deutlich überschneidet. |
| Hechtsprung | **0,35 s** (7 Takte) mit **7,5 m/s** geradeaus, etwa 2,6 m; Richtung beim Absprung fest |
| Fangradius im Sprung | nach Tabelle 1.5 (0,80–1,10 m), wirkt nur während der 7 Flugtakte |
| Erholung nach Fehlsprung | **0,9 s** (18 Takte): Tempo × 0,25, Drehrate × 0,5, keine Fangwirkung |
| Wandaufprall im Sprung (Aufprallwinkel über **30°**) | Sprung endet, 0,4 m Rückprall, **0,9 s** (18 Takte) benommen, steht still |
| Eingabepuffer | Ein Druck in den letzten 3 Takten der Erholung löst direkt danach aus |

- **Aufprallwinkel:** gemessen zwischen Flugrichtung und Wand. Bis 30° streift der Springer die Wand nur und gleitet an ihr entlang
  weiter. Sonst würde in einem Gang schon ein leicht schräger Sprung mit Benommenheit enden.
- Jeder Fang verlangt `clearLine` zwischen den Mittelpunkten, damit niemand über eine Mauerecke greift.
- Springen lohnt sich nicht als Fortbewegung: Ein Zyklus dauert 1,25 s und ergibt 2,7–3,0 m/s statt 3,5–4,8 m/s.
- Wasser bremst den Sprung nicht. Auf einer Rutsche ist kein Absprung möglich.
- Sind in einem Takt mehrere Fänger nah genug, zählt der geringste Abstand, bei Gleichstand der kleinere Sitz.

**Fänger gegen Fänger:** Normale Berührung schiebt beide weich auseinander (Mindestabstand 0,70 m, Wände gehen vor). Trifft
ein Springer einen Mitspieler, enden beide Bewegungen, beide prallen 0,6 m zurück und trudeln **0,5 s**. Das Ereignis `boing`
löst Sternchen und einen Federklang aus. Läufer und Fänger schieben einander nie: Entweder ist es ein Fang oder nichts.

### 1.7 Stern (M2)

- Erscheint einmal pro Runde bei T/2 in der Mitte des Platzes bei (16, 11), also dort, wo der Pavillon stand.
- Der Läufer nimmt ihn bei Abstand < **1,1 m**. Nach **25 s** verschwindet er ungenutzt.
- Wirkung **6 s**: Tempo × 1,25 und unverwundbar. Berührt ihn ein Fänger, prallt dieser 1,0 m zurück und ist 1,0 s
  benommen (`abprall`).
- TV-Ansage für alle: „DER LÄUFER HAT DEN STERN! AUSWEICHEN!“ mit 6-s-Balken und eigener Musik, danach „STERN VORBEI!“. Die
  Aufnahme verrät bewusst, dass der Läufer gerade in der Mitte ist. Wohin er danach läuft, verrät sie nicht.
- Erscheinen und Verschwinden hängen nur von der Uhr ab, nie von Positionen.

### 1.8 Entfernung und Zonen-Hinweise

**Meterzahl:** `meters(d) = max(1, ceil(d))` aus der Luftlinie, Wände zählen nicht. Sie ändert sich nur alle **5 Takte**
(250 ms). Das verhindert Flackern und begrenzt die Information. In `brief`, für Offline-Fänger und ab `result` gibt es keine.

| Meter | Stufe | Darstellung (bewusst keine Zonenfarben) |
| --- | --- | --- |
| ≥ 16 | weit | Weiß, klein, 0 Flammen |
| 9–15 | näher | helles Gold `#ffd9a0`, 1 Flamme |
| 5–8 | nah | Gold-Orange `#ff9d1e`, 2 Flammen, größer |
| ≤ 4 | ganz nah | dunkle Schrift auf Gold-Orange, 3 Flammen, pulsierend |

Der Puls nutzt `useHeartbeat(nearOf(m), …)` mit `nearOf(m) = clamp((13 − m) / 11, 0, 1)`. Er beginnt bei 12 m und wird bis
2 m immer schneller (Periode von gut 1,1 s bis 0,35 s).

**Zonen-Hinweis:** Das Ereignis `zone` nennt nur die Zone des Läufers, nie eine Koordinate. Der TV-Rand blitzt 1,5 s in der
Zonenfarbe, dazu steht groß „BLAU ≈“. Es kommt

- im Endspurt bei 30, 20 und 10 s Rest, am Server abschaltbar (Vorgabe an, kein Knopf im Setup),
- bei `f = 1` zusätzlich als **Zonen-Glocke** alle 15 s bis zum Endspurt (5.3). Der Schalter betrifft sie nicht.

Das Läufer-Handy warnt 3 s vorher: „Gleich blitzt deine Zone!“.

**„HIER!“-Ruf (M2):** Ein Fänger markiert seine **eigene** Zone am TV. 2 s lang leuchten sein Kachelrahmen und ein Schild
„PIA: HIER! GELB ▲“. Abklingzeit 4 s.

### 1.9 Siegbedingungen und Punkte

Prüfung am Takt-Ende: 1. Fang → `gefangen` · 2. Uhr 0 → `entkommen`. Bricht der Host ab oder bleibt der Läufer 90 s weg, endet
die Runde mit `aborted` ohne Punkte.

| Wer | Punkte |
| --- | --- |
| Läufer | +1 je volle 20 s überlebt, +1 für den Stern, **+3** bei `entkommen` |
| jeder Fänger der Runde | **+3** bei `gefangen` |
| der erfolgreiche Fänger | zusätzlich **+2** |

In einer vollen Serie ist jeder einmal Läufer. Getrennte Fänger erhalten Teampunkte nur, wenn sie beim Fang online sind.
Gleichstände bleiben Gleichstände.

### 1.10 Rotation

`planRound` aus `heistRotation.ts` mit `max: 5`; `thief` entspricht dem Läufer. Jeder Online-Spieler der Serie ist genau einmal Läufer,
wartende Zuschauer rücken zuerst nach, Offline-Spieler werden übersprungen. In `result` ist die Vorschau
`next = { round, runner, cast, watchers }` öffentlich. Eine abgebrochene Runde zählt als Läufer-Runde dieser Person.

**Umsetzung (M3, Standard geändert am 24.12.2026):** Die Rotation ist per Befehl `rotation` umschaltbar und standardmäßig **aus**, auch mit
Zuschauern (vorher an, sobald jemand zuschaute). Das Setup zeigt keinen Schalter mehr. Mit Rotation gilt `defaultSeconds` = 120 s, sonst 150 s, solange die Dauer nicht von Hand gewählt wurde. Die Serie behält ID, Punkte und
Einstellungen; jede Runde bekommt eine neue `round`-Nummer (das Handy-Protokoll prüft sie bei jedem Befehl). Nach jeder Runde bleibt
`result` stehen, bis der Host `next` oder `end` sendet; der Server erkennt über `preview()`, ob noch jemand an der Reihe ist, sonst
wird die Serie `finished`. Am TV zeigt die Ergebniskarte „Runde 2 von 4“, die Vorschau mit Läufer und Zuschauern, **Nächste Runde**
und **Serie beenden**; die Handys sagen „Runde 2: Du bist der Läufer.“. „Neue Serie“ (Revanche) startet eine frische Instanz mit
Punktestand 0. **Bekannte Grenze:** `planRound` setzt Spieler, die schon Läufer waren, für den Rest der Serie nicht mehr ein, wenn
Zuschauer dazukommen. Bei 8 Spielern laufen deshalb die Runden 2 bis 4 die ursprünglichen Zuschauer (Tests in `hunt-m3.test.ts`).

### 1.11 Arenen (`src/shared/huntMaps.ts`, öffentlich)

Das Zentrum jeder Karte enthält den Pavillon: `G` als Rand von Spalte 13–18 und Zeile 9–12, innen `F` in Spalte 14–17 und
Zeile 10–11. Die Fänger starten der Reihe nach auf (14,10) Blick Nordwest, (17,11) Südost, (17,10) Nordost, (14,11) Südwest.
Der Läufer startet auf einem zufälligen der vier `L`, je eines pro Zone und 15–16 m von der Mitte entfernt.

**Arena 1: Lampion-Garten** (`garten`, M1). Doppelt gespiegelt, alle Wege mindestens zwei Kacheln breit.

```
   0         1         2         3
   01234567890123456789012345678901
00 ################################
01 #.........##........##.........#
02 #.L.......##........##.......L.#
03 #..##.........####.........##..#
04 #..##...oo....####....oo...##..#
05 #.......oo............oo.......#
06 #...........##....##...........#
07 ##..##......##....##......##..##
08 ##..##..##............##..##..##
09 #.......##...GGGGGG...##.......#
10 #............GFFFFG............#
11 #............GFFFFG............#
12 #.......##...GGGGGG...##.......#
13 ##..##..##............##..##..##
14 ##..##......##....##......##..##
15 #...........##....##...........#
16 #.......oo............oo.......#
17 #..##...oo....####....oo...##..#
18 #..##.........####.........##..#
19 #.L.......##........##.......L.#
20 #.........##........##.........#
21 ################################
```

Wahrzeichen: Rot **Pagode** (8,4), Gelb **Riesensonnenblume** (22,4), Grün **Froschbrunnen** (8,16), Blau
**Koi-Laterne** (22,16). Koordinaten nennen jeweils die linke obere von vier Kacheln.

**Arena 2: Moor- & Brückenpark** (`moor`, M3). Um 180° drehsymmetrisch, mit Schlamm, Turbo-Streifen und einzelnen
Abkürzungen von einer Kachel Breite. Holzstege und kleine Brücken sind reine Optik.

```
   0         1         2         3
   01234567890123456789012345678901
00 ################################
01 #......##..........##..........#
02 #.L....##..==..==..##....oo.L..#
03 #..##......####..........oo.##.#
04 #..##..oo..####..##..##.....##.#
05 #......oo........##..##..ww....#
06 ##..ww......##...........ww..###
07 ##..ww..##..##......##.......###
08 #.......##..........##..==.....#
09 #..==........GGGGGG.....==..##.#
10 #..==..##....GFFFFG.........##.#
11 #.##.........GFFFFG....##..==..#
12 #.##..==.....GGGGGG........==..#
13 #.....==..##..........##.......#
14 ###.......##......##..##..ww..##
15 ###..ww...........##......ww..##
16 #....ww..##..##........oo......#
17 #.##.....##..##..####..oo..##..#
18 #.##.oo..........####......##..#
19 #..L.oo....##..==..==..##....L.#
20 #..........##..........##......#
21 ################################
```

Wahrzeichen: Rot **Riesenfliegenpilz** (7,4), Gelb **Bienenkorb** (25,2), Grün **Moorfrosch** (5,18), Blau
**Wasserrad** (23,16).

**Arena 3: Winter-Hafen** (`hafen`, M3). Um 180° drehsymmetrisch, mit vier Einbahn-Rutschen und engeren Gassen.

```
   0         1         2         3
   01234567890123456789012345678901
00 ################################
01 #..............................#
02 #.L............##............L.#
03 #....##........##........##....#
04 #....##..###.............##....#
05 ##.......>>>..oo........oo....##
06 #...oo...###..oo..##....oo.....#
07 #...oo............##...........#
08 #.......##..##........###..##..#
09 #..##...##...GGGGGG...>>>..##..#
10 #............GFFFFG...###......#
11 #......###...GFFFFG............#
12 #..##..<<<...GGGGGG...##...##..#
13 #..##..###........##..##.......#
14 #...........##............oo...#
15 #.....oo....##..oo..###...oo...#
16 ##....oo........oo..<<<.......##
17 #....##.............###..##....#
18 #....##........##........##....#
19 #.L............##............L.#
20 #..............................#
21 ################################
```

Wahrzeichen: Rot **Leuchtturm** (4,6), Gelb **Hafenkran** (24,5), Grün **Riesentanne** (6,15), Blau **Schneemann**
(26,14). Die beiden `oo` bei (14,5) und (16,15) sind neutrale Bojenstapel ohne Zonenfarbe. Torbögen stehen als Optik an
den Eingängen der Rutschen.

### 1.12 Kartenvalidierung (`tests/hunt-maps.test.ts`)

Die drei Grundrisse erfüllen die Regeln 1–8 bereits; das wurde beim Entwurf mit einem Skript außerhalb des Repos geprüft. Der
Test übernimmt alle neun Regeln:

1. **Form:** 22 Zeilen zu 32 Zeichen, Rand komplett `#`, nur bekannte Zeichen, 4 × `L` (eines je Zone), 8 × `F`, 16 × `G`.
2. **Symmetrie:** `garten` doppelt gespiegelt, `moor` und `hafen` 180°-drehsymmetrisch; Pfeile drehen mit.
3. **Erreichbarkeit:** Ohne Rutschen bilden alle Bodenkacheln genau eine zusammenhängende Fläche. Rutschen sind nie nötig.
4. **Keine Falle für einen Fänger:** Für jede Bodenkachel wird ihr 3 × 3-Umfeld gesperrt. Vom Rest dürfen höchstens 4 Kacheln
   abgeschnitten sein. Das schließt Sackgassen und Engstellen aus, die ein einzelner Fänger zumachen könnte.
5. **Breite:** In `garten` gehört jede Bodenkachel zu einem freien 2 × 2-Block. `moor` und `hafen` dürfen schmalere Wege haben.
6. **Rutschen:** Seiten fest, Kachel davor und dahinter Boden, Länge 3.
7. **Sicht:** Im Mittel sieht man von einer Bodenkachel höchstens 25 % der Fläche, von keiner mehr als 45 %. Gemessen (Mittel /
   Maximum): `garten` 18 / 38 %, `moor` 22 / 42 %, `hafen` 16 / 28 %.
8. **Fairness:** Die vier Außenzonen unterscheiden sich um höchstens 5 % der Bodenfläche. Jede grenzt an beide Nachbarzonen mit
   mindestens 2 und an die Mitte mit mindestens 6 begehbaren Kacheln.
9. **Bewegung:** Ein Kreis mit Radius 0,35 m kommt mit `move` von jedem `L` in jede Zone, auch bei 6,5 m/s ohne Durchtunneln.

---

## 2. Server-autoritative Simulation

### 2.1 Dateien

| Datei | Inhalt |
| --- | --- |
| `src/shared/hunt.ts` | Typen, Konstanten, `scale(f)`, `grid()`, `solidFor()`, `opaque()`, `zoneOf()`, `meters()`, `nearOf()`, `layout(f)`, `inView()`, `sees()`. Re-exportiert `clearLine`, `fan`, `angleDiff` aus `./heist.ts`. Nur erasable TypeScript. |
| `src/shared/huntMaps.ts` | Drei Grundrisse, Namen, Wahrzeichen, Themen-Schlüssel. |
| `src/server/hunt.ts` | Klasse `Hunt`: Zustandsautomat, Takt, Regeln. Läufer-Zustand ausschließlich in `#secret`. |
| `src/server/huntView.ts` | Einzige Stelle für Projektionen: `projectHost`, `projectWatch`, `projectChaser`, `projectRunner`. |

Eine eigene `huntPhysics.ts` ist nicht nötig. `move` und `turn` sind spielneutral und werden aus `mansionPhysics.ts`
importiert. Das Auseinanderschieben der Fänger ist eine kleine Funktion in `hunt.ts`, die ihr Ergebnis durch `move` schickt.

### 2.2 Konstanten (Auszug)

```ts
export const width = 32, depth = 22, tps = 20, maxPlayers = 5;
export const body = 0.35;
export const runnerRules = { dead: 0.12, full: 0.85 };
export const chaserRules = { dead: 0.12, full: 0.85, slow: 0.35,
  turn: (205 * Math.PI) / 180 / tps, uturn: (300 * Math.PI) / 180 / tps };
export const leap = { ticks: 7, speed: 7.5, recover: 18, recoverSpeed: 0.25, recoverTurn: 0.5,
  wall: 18, rebound: 0.4, buffer: 3 };
export const touch = 0.6, bump = { ticks: 10, push: 0.6 };
export const star = { x: 16, z: 11, reach: 1.1, soon: 5 * tps, stay: 25 * tps, ticks: 6 * tps,
  speed: 1.25, stun: 20, push: 1 };
export const ground = { water: 0.65, turbo: 1.35, slide: 6.5 };
export const distEvery = 5, hintAt = [30, 20, 10], bellEvery = 15 * tps;
export const here = { show: 2 * tps, cool: 4 * tps };
export const runnerLook = { color: "#ff9d1e", mark: "◆" };
export const chaserLooks = [                                                  // Index = slot
  { color: "#f6f3ff", mark: "☾", name: "Weiß" }, { color: "#a24bf5", mark: "♣", name: "Violett" },
  { color: "#ff6ec7", mark: "♥", name: "Pink" }, { color: "#2fe0e0", mark: "✚", name: "Türkis" }];
export const view = { boom: 3.6, reserve: (20 * Math.PI) / 180, ring: 0.8, samples: 12 };
export const durations = [120, 150] as const;
export const defaultSeconds = (rotation: boolean) => (rotation ? 120 : 150);   // solange !setup.manual
export const briefTicks = 8 * tps, resultTicks = 9 * tps, replayTicks = 24, revealEvery = 10;
export const staleTicks = 8, returnShield = 1 * tps, runnerOfflineTicks = 90 * tps;
export const eventTicks = 3 * tps, maxEvents = 24;
```

### 2.3 Takt

Ein `setInterval(50 ms).unref()` mit Nachhol-Schleife über `performance.now()`, höchstens 5 Takte am Stück (wie `Mansion`).
Alle Dauern stehen in Takten. Reihenfolge pro Takt:

1. **Verbindung und Pause** (2.9). In Pause nur bei Zustandswechsel und für den Sekundenzähler senden.
2. **Eingaben:** letzter Stick je Sitz, älter als `staleTicks` → Stillstand. Je Sitz höchstens eine Aktion (`leap`, `here`).
3. **Läufer** bewegen (Kachelwirkung, Stern-Tempo, Rutsche). In `brief` bewegt sich nur er.
4. **Fänger** bewegen: Erholung/Benommenheit, Sprung, Drehen, Laufen.
5. **Fänger untereinander:** auseinanderschieben, `boing`.
6. **Stern:** erscheinen, aufnehmen, ablaufen.
7. **Fang oder Abprall** (1.6, 1.7).
8. **Sichtbarkeit** je Fänger (2.5), **Meterzahl** alle 5 Takte, **Zonen-Hinweis** nach Uhr.
9. **Aufzeichnung** für Route (alle 10 Takte) und Zeitlupe (Ringpuffer 24 Takte, alle Figuren).
10. **Siegbedingungen**, Uhr, Alterung von Ereignissen und Banner.
11. Genau **ein** `notify()`.

In `setup`, `result` und `finished` sendet der Server nur bei Änderungen. So geht die Route nicht 20-mal pro Sekunde über die
Leitung.

### 2.4 Fang ohne Durchtunneln

Ein Springer bewegt sich pro Takt 0,375 m, der Läufer höchstens 0,42 m (Stern auf Turbo-Streifen bei 5,0 m/s). Geprüft wird
deshalb der kleinste Abstand beider Bewegungsstrecken innerhalb des Takts, nicht nur der Endpunkt. Hat eine der Figuren im
Takt eine Wand berührt, zählt nur der Endpunkt.

### 2.5 Sichtbarkeit des Läufers je Fänger

Der Server entscheidet pro Fänger und Takt mit reinen Funktionen aus `shared/hunt.ts`:

```
inView(h, p, f):   // Keil der TV-Kamera in der Draufsicht, von der hintersten möglichen Kameraposition aus
  vorn = (p.x − h.x)·cos(yaw) + (p.z − h.z)·sin(yaw) + view.boom
  quer = |−(p.x − h.x)·sin(yaw) + (p.z − h.z)·cos(yaw)|
  → vorn > 0  und  quer ≤ vorn · tan(layout(f).hfov / 2 + view.reserve) + view.ring

sees(h, p, f):     inView(h, p, f)  und  clearLine(h → q) für mindestens einen von 13 Punkten q
                   (Mittelpunkt und 12 Punkte auf dem Kreis mit Radius 0,8 m um den Läufer)
```

- **Maßgeblich ist immer die Fängerfigur, nie ihre Kamera.** Die Kamera schwebt 3,6 m hinter ihr und könnte um Ecken schauen.
  Solange keine Fängerfigur selbst eine Sichtlinie hat, verlässt die Position den Server nicht Richtung TV.
- Der Ring erfasst auch Umhang und Lampion, die hinter einer Ecke hervorschauen. Zwischen zwei Punkten bleiben höchstens 2,7 cm
  unerfasst. Dafür muss die ganze Läuferfigur in einen Zylinder mit 0,8 m Radius passen (3.4). Punkte in einer Wand gelten als verdeckt.
- Der Keil der hintersten Kamera enthält den Keil jeder näheren. Die Reserve von 20° gleicht Drehung und Glättung am TV aus.
- `sees` ist absichtlich etwas großzügiger als das Bild. Die pixelgenaue Grenze zieht die Verdeckung am TV (3.5).
- Kosten: höchstens 4 × 13 kurze `clearLine`-Aufrufe pro Takt.

### 2.6 Zero-Leak-Split

**Geheim in `#secret`:** Position, Blickrichtung, Stick und Startplatz des Läufers, Route, Ringpuffer der Zeitlupe, exakte
Abstände.

| Empfänger | Läuferposition | Entfernung | Sonst |
| --- | --- | --- | --- |
| **Host (TV)** | `runner` nur in Takten, in denen mindestens ein Fänger `sees` erfüllt, mit `by` = Liste dieser Sitze | `meters` je Fänger | alle Fänger, Stern, Ereignisse |
| **Fänger-Handy** | nie, auch nicht bei Sicht | nur die eigene Zahl | eigener Zustand und eigene Zone, keine Koordinaten |
| **Zuschauer-Handy** | nie | nie | Fängerpositionen, Uhr, Stern |
| **Läufer-Handy** | eigene | – | alle Fänger, Stern |
| Host, Läufer, Zuschauer ab `result` | Route | – | Auflösung; Zeitlupe nur am Host |

Regeln:

1. **Whitelist:** Die Projektionen bauen ihre Objekte Feld für Feld. `projectHost`, `projectChaser` und `projectWatch` bekommen
   `#secret` nicht als Parameter. `Hunt` legt für sie nur die fertigen Werte `meters` und `seen` ab. `seen` ist in jedem Takt ohne
   Sicht `undefined`, der Schlüssel `runner` fehlt dann im JSON.
2. **`by` ist verbindlich.** Der TV zeichnet den Läufer nur in den Kacheln aus `by`, auch wenn er die Position für eine andere
   Kachel bereits kennt.
3. **Ein Frame pro Takt.** In `brief` und `chase` löst kein Spielerkommando ein zusätzliches `notify()` aus.
4. **`brief` ohne Läufer:** `projectHost` lässt `runner` und `meters` in dieser Phase immer weg. Die geschlossenen Gatter ergäben
   dasselbe, die Regel hängt aber nicht daran.
5. **Keine verräterischen Nebeneffekte.** Lampion-Schein, Funkenspur, Spritzer, Staub und Schritte des Läufers sind **keine
   Server-Ereignisse**. Der TV leitet sie aus `runner` ab und zeigt sie nur in den Kacheln aus `by`.
6. **Keine Wechselwirkung ohne Kontakt:** Tempo, Drehung und Kollision der Fänger hängen nicht vom Läufer ab. Ausnahmen sind Fang
   und Stern-Abprall.
7. **Zeitpläne nur nach Uhr.** Der Startplatz wird immer mit genau einem Zufallswurf bestimmt, danach nutzt die Runde keinen
   Zufall mehr.
8. **Stille Ablehnung:** Ungültige Läufer-Eingaben erzeugen weder Fehler noch öffentliche Spuren. Kein Logging des Läufers.
9. Koordinaten laufen durch eine Rundung auf 3 Nachkommastellen, damit gleiche Fakten bytegleiche Payloads ergeben.

**Gewollte öffentliche Information** über den Läufer: Meterzahlen, Zonen-Hinweise, Stern-Aufnahme und -Abprall. Aus mehreren
Meterzahlen lässt sich seine Lage eingrenzen, das ist das Spiel. Der Host-Payload enthält gegenüber dem Bild zusätzlich nur die
20°-Reserve und die Teile der Läuferfigur, die erst am TV pixelgenau verdeckt werden.

### 2.7 Determinismus

Gleicher Seed und gleiche Eingabefolge ergeben bis auf die zufällige Spiel-ID dieselbe Payload-Folge. Tests rufen `step()`
direkt auf (`timer: false`).

### 2.8 Protokoll

```ts
// View.hunt?: HuntView · start(..., kind) behält "hunt"
export type HuntArena = "garten" | "moor" | "hafen";
export type Zone = "rot" | "gelb" | "gruen" | "blau" | "mitte";
export type Outcome = "gefangen" | "entkommen" | "aborted";
export type Pose = "run" | "leap" | "recover" | "stun" | "slide";

export type Chaser = {
  seat: number; slot: 0 | 1 | 2 | 3;           // slot = Farbe, Symbol und Kachel
  x: number; z: number; yaw: number; speed: number;
  pose: Pose; zone: Zone; online: boolean;
};
export type HuntEvent = {                      // Ereignisse tragen nie Koordinaten
  id: number; tick: number;
  kind: "los" | "stern" | "sternfang" | "sternende" | "abprall" | "boing" | "wand" | "fehlsprung"
    | "hier" | "zone" | "endspurt";
  seat?: number;                               // nur Fänger: abprall, boing, wand, fehlsprung, hier
  zone?: Zone;                                 // hier: Zone des Rufers · zone: Zone des Läufers
};

type Base = {
  id: string; arena: HuntArena; phase: "setup" | "brief" | "chase" | "result" | "finished";
  round: number; rounds: number; tick: number; seconds: number;
  paused?: "host" | "laeufer" | "team"; waited?: number;
  members: { seat: number; name: string; character: number; runner: boolean; points: number }[];
  star: { state: "none" | "soon" | "on" | "held" | "gone"; left: number };
  outcome?: Outcome; caught?: number;          // Sitz des erfolgreichen Fängers
  next?: { round: number; runner: number; cast: number[]; watchers: number[] };
};
type Public = Base & {
  chasers: Chaser[]; events: HuntEvent[]; banner?: { text: string; ticks: number }; watchers: number[];
  setup: { runner?: number; random: boolean; seconds: number; manual: boolean; rotation: boolean; hints: boolean };
  board: { seat: number; points: number; round: number }[]; ready: boolean;
  reveal?: { x: number; z: number }[];                                        // erst ab "result"
};
export type HuntHostView = Public & {
  role: "host";
  runner?: { x: number; z: number; yaw: number; speed: number; pose: "run" | "slide"; by: number[] };
  meters?: { seat: number; m: number }[];                                     // nur "chase"
  replay?: { runner: number[]; chasers: { seat: number; at: number[] }[] };   // ab "result", nur bei "gefangen"
};
export type HuntWatchView = Public & { role: "watch" };
export type HuntRunnerView = Public & { role: "runner"; self?: { x: number; z: number; yaw: number } };
export type HuntChaserView = Base & {
  role: "chaser";
  self: { seat: number; slot: number; zone: Zone; pose: Pose; left: number; hereCool: number; online: boolean;
    meters?: number };
};
export type HuntView = HuntHostView | HuntWatchView | HuntRunnerView | HuntChaserView;

export type HuntCommand =
  // Host
  | { type: "runner"; seat: number } | { type: "random" } | { type: "arena"; arena: HuntArena }
  | { type: "seconds"; seconds: 120 | 150 } | { type: "rotation"; on: boolean } | { type: "hints"; on: boolean }
  | { type: "watch"; seat: number; on: boolean }
  | { type: "begin" } | { type: "next" } | { type: "end" } | { type: "wait" } | { type: "abort" }
  // Fänger
  | { type: "leap" } | { type: "here" };

// ClientEvents (ersetzt die alten Signaturen von hunt und steer)
hunt: (id: string, round: number, cmd: HuntCommand) => void;
huntStick: (id: string, round: number, x: number, y: number) => void;   // volatile, höchstens 20 Hz
```

`replay.runner` und `replay.chasers[].at` sind flache Listen `x, z, yaw` je Takt.

- **Validierung** in `command(seat, id, round, cmd)` und `stick(seat, id, round, x, y)`: Spiel-ID, Runde, Phase, Rolle, Typen,
  Wertebereiche, Vektorlänge ≤ 1. In Pause gelten nur `wait` und `abort`. Identität nur aus `active.seat`. Ungültiges wird still
  verworfen.
- `leap` und `here` werden normal gesendet, der Stick `volatile` mit Wiederholung alle 100 ms (bringt `Stick.tsx` mit).
- Ereignisse sind ein Ringpuffer (3 s, höchstens 24) mit fortlaufender `id`. Clients spielen jede `id` genau einmal.
- **Budget:** Host ≤ 2 kB, Läufer und Zuschauer ≤ 1,8 kB, Fänger ≤ 0,8 kB je Takt. Die Karte wird nie gesendet, nur ihr Schlüssel.
  `reveal` umfasst bei 2:30 rund 320 Punkte, etwa 7 kB, und geht nur bei Änderungen in `result`/`finished` hinaus.

### 2.9 Lobby und Disconnects

**Lobby (`src/server/lobby.ts`, `src/client/main.tsx`):**

- `Room.hunt` bleibt, `view()` liefert die neue Projektion. `room.hunt?.sync()` kommt in `update()` dazu.
- `start("hunt")`: Die Grenze „höchstens 5“ an **beiden** Stellen entfernen (`lobby.ts` und `disabled` in `main.tsx`). Besetzung = erste
  5 Online-Spieler, Rest Zuschauer. Arena, Dauer, Rotation und Hinweise der letzten Serie übernehmen.
- Das neue Spiel hat einen Dauertakt. Deshalb muss `room.hunt?.dispose()` auf jedem Weg laufen, der `room.hunt` löscht oder ersetzt: im
  `lobby`-Zweig, im `platformer`-Zweig und gemeinsam mit Heist und Luigi's Ghost Mansion ab „Ab hier ist die Anfrage gültig“.
- `leavable()` wie in Luigi's Ghost Mansion: Rückkehr zur Auswahl aus `setup`, aus fertigem `result` und aus `finished`. Das alte Kommando
  `back` entfällt.
- Der Sonderfall `active.room.hunt?.input(…)` im `disconnect`-Handler entfällt; der neue Server fragt `online(seat)` ab.
- Neue Handler `hunt` und `huntStick` mit `active?.connection === socket`-Guard.
- Spielliste: `["hunt", "Mario Chase", "3D-Split-Screen · 1 gegen alle · 2–5 Personen"]`.

| Wer fehlt | Verhalten in `brief`/`chase` |
| --- | --- |
| **Host** | Pause `host`: alles eingefroren, weiter bei Rückkehr. |
| **Läufer** | Pause `laeufer` mit *Weiter warten* (`{type:"wait"}`) / *Runde abbrechen*, nach 90 s (`runnerOfflineTicks`) automatisch `aborted`, in der Serie als gelaufene Runde ohne Punkte. *Weiter warten* startet die 90 s neu. |
| **ein Fänger** | Die Runde läuft weiter. Die Figur steht grau und durchlässig, fängt nicht, blockiert nicht, hat keine Meterzahl und trägt nichts zu `by` bei. Seine Kachel zeigt „getrennt“. Nach der Rückkehr geht es an derselben Stelle weiter; fangen kann er erst nach 1 s wieder. |
| **alle Fänger** | Pause `team`, der Host kann abbrechen. Gilt auch bei `f = 1`. Rückkehr eines einzigen Fängers hebt sie auf. |

Die Skalierung und die Kachelaufteilung bleiben während einer Runde fest, auch wenn ein Fänger wegfällt. Reconnect liefert sofort
die vollständige rollenspezifische Ansicht. Eine Pause hängt nur am Verbindungsstatus und verrät nichts über den Läufer.

**Umsetzung (M4).** `Hunt.halt()` leitet die Pause in jedem Takt aus dem aktuellen Verbindungsstatus ab (Vorrang Host > Läufer > Team; Läufer- und Team-Pause nur in `brief`/`chase`). `command()` und `stick()` prüfen gegen `halt()`, nicht gegen den zuletzt gesendeten Wert, damit die erste Eingabe nach der Rückkehr zählt. Ein getrennter Fänger durchläuft `drop()`: Stick, Wunsch, Puffer und Ruf werden gelöscht, ein laufender Hechtsprung geht in `recover`, danach gilt `returnShield`. In einer Pause friert alles ein (der Stern-Boost zählt nur nicht pausierte Zeit), es wird nur bei Zustandswechsel und bei vollen Sekunden des Wartezählers gesendet; ein erneutes *Weiter warten* löst höchstens einen Frame pro angezeigtem Zähler aus. Der Abbruch nach 90 s sendet keinen eigenen Frame. Wer mitten in `brief`/`chase` beitritt, ist Zuschauer und bekommt `idle = 1`, rückt in der Rotation also nach Wartezeit nach. Veraltete Sticks (`staleTicks`) und Eingaben mit alter Partie- oder Rundennummer ändern nichts.

---

## 3. Darstellung

### 3.1 Dateien (`src/client/`)

`Hunt.tsx` (Weiche TV/Handy, Setup- und Ergebnis-Karten) und unter `hunt/`: `models.ts` (unverändert), `TV.tsx` (lazy,
`useScene`), `scene.ts` (Renderer, Kacheln, Schleife), `cameras.ts`, `looks.ts` (Licht und Farben je Arena), `Arena.ts` (setzt die
Welt zusammen) mit `Walls.ts`, `portals.ts` (Lage der Torbögen, ohne Three.js), `Portals3d.ts`, `Lanterns.ts`, `Backdrop.ts`,
`Landmarks.ts`, `geometry.ts` und `textures.ts`, dazu `Figures.ts`, `Cover.ts`, `Fx.ts`, `replay.ts` (Zeitlupe), `cues.ts` (Auslöser der Klänge, ohne Web Audio testbar), `Hud.tsx`, `Plan.tsx` (SVG: Läufer, Zuschauer, Vorschau, Auflösung), `Radar.tsx` (2D-Fallback), `Pads.tsx`,
`sound.ts`, `hunt.css`. Alles CSS liegt unter `.hunt`. Die Klassen `mv-stick*` aus `Stick.tsx` bekommen dort eigene Regeln, damit das
Spiel nicht von `mansion.css` abhängt.

### 3.2 Split-Screen

Ein Renderer, eine Szene, eine Canvas, je Fänger ein `setViewport` + `setScissor`. `layout(f)` liegt in `shared`, weil auch der
Server den Öffnungswinkel braucht:

| f | Aufteilung | Kachel | vertikal | horizontal (`hfov`) |
| --- | --- | --- | --- | --- |
| 1 | Vollbild | 16:9 | 55° | 85,6° |
| 2 | links / rechts | 8:9 | 72° | 65,7° |
| 3 | 2 × 2, viertes Feld = Infofeld | 16:9 | 55° | 85,6° |
| 4 | 2 × 2, Uhr in der Bildmitte | 16:9 | 55° | 85,6° |

- Das Spielfeld am TV behält 16:9 (Balken bei anderen Fenstern), damit `hfov` überall gilt. Kachelgrenzen werden auf ganze Pixel
  gerundet, dazwischen liegt ein 4 px breiter dunkler Steg.
- Das Infofeld bei drei Fängern zeigt Uhr, Runde, Namen mit Symbol und Stern-Status, **keine Karte**.
- Kachelreihenfolge = `slot` = Sitzreihenfolge und bleibt während der Runde fest.

**Kamera je Fänger:** 3,6 m hinter der eigenen Figur, 2,4 m hoch, Blickpunkt 2,2 m vor ihr auf 1,0 m Höhe. Versperrt eine Wand den Weg nach
hinten (Sichtlinientest mit 0,3 m Abstand), fährt die Kamera sofort heran und mit 6 m/s wieder zurück. Unter 1,5 m hebt sie sich über
die Schulter. Position und Blick folgen mit `1 − exp(−dt · 18)`. Der Öffnungswinkel bleibt konstant. `prefers-reduced-motion`: kein
Wackeln, kein Nachschwingen.

**`brief`:** feste Kamera im Pavillon, schräg von vorn auf die eigene Figur, dahinter das verschlossene Gatter mit großem Countdown.
In den letzten 1,5 s schwenkt sie hinter die Figur.

**`result`:** Bei `gefangen` spielt eine Vollbildkamera die 24 Takte aus `replay` mit halbem Tempo ab (2,4 s), mit Konfetti beim
Treffer und jubelnden Fängern (1,3 s). Die Kamera schwebt dabei über den Hecken und wählt die Seite mit freier Sicht auf Läufer und
Fänger, ohne Pfeiler oder Torbogen davor. Danach folgt die Gesamtkarte aus der Vogelperspektive mit der Route als wachsender Lampionkette. Bei `prefers-reduced-motion`
und nach dem Neuladen im Ergebnis entfällt die Zeitlupe, die Gesamtkarte erscheint sofort.

**Leistung:** Ziel 60 Bilder/s bei f ≤ 2 und mindestens 30 bei f = 4 auf einem Laptop mit Grafikbeschleunigung.

- `startLoop(…, { maxFps: 60 })`. Die eingebaute Auflösungsanpassung reagiert erst bei Frames über 80 ms, für eine Verfolgungsjagd zu
  spät. `scene.ts` misst deshalb selbst den Mittelwert über 2 s und startet die Schleife bei Bedarf mit der nächsten Stufe neu:
  `maxPixelRatio` 1,5 → 1,1 → 0,8, danach `maxFps` 30. `loop.ts` bleibt unverändert.
- **Langsame Bildschirme:** Verkürzt eine niedrigere Stufe die Bildzeit um weniger als 5 %, begrenzt der Bildschirm selbst (z. B. ein
  Fernseher mit 30 Hz). Dann kehrt `scene.ts` zur vollen Auflösung zurück und regelt in dieser Runde nicht weiter.
- Statische Welt über `kit().batch()` mit höchstens 45 Draw-Calls je Kachel, dazu höchstens 65 für alle Figuren (3.4). Keine Schattenkarten, Kantenglättung nur bei f ≤ 2, Dunst in
  Horizontfarbe ab 26 m, Partikel als `Points` mit festen Puffern.

### 3.3 Arena

Alles entsteht im Code, ohne Bild- oder Modelldateien. Farben, Sonne, Himmel und Dunst stehen je Arena in `looks.ts`. Eine neue Arena
braucht dort einen Eintrag und ihre Wahrzeichen; Wände, Böden, Torbögen und Himmel entstehen aus dem Raster.

- **Licht:** ACES-Tonwertkurve, schräge warme Sonne, schwaches kühles Gegenlicht, Himmelslicht mit warmem Rückschein vom Boden. Der
  Dunst hat die Horizontfarbe der Himmelskuppel. Dahinter liegen Wolken, Hügel und Bäume, alles außerhalb des Spielfelds.
- **Farbtreue:** ACES entsättigt. Böden, Rollenfarben (Umhang, Krone, Lampion, Ring), Funken und der Lichtstrahl des Sterns tragen
  deshalb `toneMapped: false`. `sunlit()` gleicht die Böden so ab, dass die gemalte Zonenfarbe auf dem Schirm ankommt.
- **Böden:** je Zone eine `CanvasTexture` mit 512 × 512 Pixeln, `anisotropy` und passender `bumpMap`: Fliesen mit Fugen und Fase im
  Muster aus 1.4. Die Mitte ist Sandstein mit einem Kompass-Mosaik.
- **Wände:** gemauerter Sockel bis 0,54 m mit Fliesenband in der Farbe der Zone, die **vor** der Fläche liegt, darüber eine Zierhecke
  mit runder Oberkante. Pfeiler an Ecken und in langen Wänden, einige mit Papierlampion. Wände füllen ihre Kacheln bis zum Rand. Nichts
  ragt unter 2,6 m mehr als 8 cm (`proud`) in den Weg, sonst widersprächen sich Bild, Kollision und `Cover.ts`.
- **Torbögen** an den Zonenübergängen tragen Schilder mit Farbe, Symbol, Name und Pfeil sowie Lampionketten. `findPortals()` leitet
  sie aus dem Raster ab. Querbalken und Schilder hängen ab 3 m Höhe, also über Figuren und Kamera.
- **Schatten ohne Schattenkarten:** Wandtexturen werden nach unten dunkler, eine Bodentextur dunkelt den Saum um alle Wände ab, Figuren
  stehen auf einem weichen runden Schatten unter ihrem Farbring.
- **Wahrzeichen** sind 4–6 m hoch und ragen über die 2,6 m hohen Wände, damit sie aus der Ferne Orientierung geben.
- **Stimmung:** `garten` sonniger Sommertag, `moor` Dämmerung mit Bodennebel bis 0,3 m, `hafen` Schnee und Polarlicht.

### 3.4 Figuren (`Figures.ts`)

Jeder Spieler erscheint am TV als seine **Lobbyfigur**. Avatar, Handy und 3D-Figur passen dadurch zusammen. Grundlage ist
`candidate(k, character, 0, true)` aus `Cast.ts` ohne Stuhl, im Maßstab 0,5 und mit Beinen wie in `mansion/Figures.ts`. `character` steht
bereits in `members`. Das Protokoll braucht dafür kein neues Feld.

**Maße** (an allen acht Figuren nachgemessen): 1,3–1,6 m hoch, Radius beim Laufen 0,33–0,40 m, mit gehobenen Armen 0,41 m. Das passt zum
Kollisionsradius von 0,35 m. Der Hase ist wegen der Ohren am höchsten und bleibt unter der Wandhöhe.

**Kostüm des Läufers** (Gold-Orange `#ff9d1e`, Symbol ◆):
- **Lampion-Krone:** goldener Reif mit kleiner gerippter Papierlaterne obenauf. Ohren ragen daran vorbei.
- **Goldener Umhang** mit dunklem Saum, an den Schultern befestigt, etwa 0,55 m lang.
- **Lampion auf dem Rücken:** gerippter Papierlampion an einem kurzen Tragebügel auf Schulterhöhe, über dem Umhang. Er leuchtet
  selbst (`MeshBasicMaterial`), dazu kommen ein weicher Lichthof und ein Lichtfleck am Boden.
- **Funkenspur** bei Stern und im Endspurt: höchstens 24 Funken, Lebensdauer 0,3 s. Beim Stern zusätzlich ein heller Schimmer.

**Kostüm der Fänger** (Farbe und Symbol nach `slot`, `chaserLooks`):
- **Schirmkappe** in Fängerfarbe, Symbol vorn. Die Kappe sitzt am Kopf (`parts.head`) und nickt mit; Ohren bleiben sichtbar.
- **Flatternder Umhang** in Fängerfarbe, etwa 0,5 m lang, mit dunklem Saum. Der Saum hält Weiß auch im Schnee des Hafens lesbar.
- **Symbol-Plakette** (Ø 0,22 m) auf dem Rücken zwischen den Schultern. Die eigene Kamera schaut fast immer auf den Rücken.
- **Farbring** am Boden wie in Luigi's Ghost Mansion.

Die Lobbyfiguren haben eigene Fell- und Hemdfarben, darunter Orange, Pink und Blau. Deshalb tragen Kappe, Umhang, Plakette und Ring die
Rolle, nie das Fell. Ein Fänger mit der Figur „Fuchs“ darf nicht wie der Läufer wirken: Krone, Lampion und Gold-Orange gibt es nur
beim Läufer.

**Animationen** über `parts` (`body`, `head`, `arms`); `buzz()` und `pose()` gehören dem Quizstudio und bleiben ungenutzt. Die Kopfhöhe
(`head.position.y`, Grundwert 2,112) setzt die Szene in jedem Frame selbst, weil `candidate()` sie nicht vorbelegt.

| Pose | Bewegung | ab |
| --- | --- | --- |
| Laufen | Körper wippt, Beine und Arme schwingen gegengleich, Takt und Ausschlag nach `speed`, Neigung in Kurven | M1 |
| Umhang | Netz mit 5 × 6 Feldern, Wellen nach Tempo und Drehung, höchstens 50° abgespreizt | M1 |
| Hechtsprung | Figur kippt um die Hüfte nach vorn, Arme gestreckt, flacher Bogen; landet als **Bauchplatscher** | M1 |
| Erholung | liegt kurz, stemmt sich hoch, schüttelt den Kopf | M1 |
| Wandaufprall, `boing`, `abprall` | kurz gestaucht, taumelt rückwärts; kreisende Sternchen ab M2 | M1 / M2 |
| Staubwolke beim Bauchplatscher und in engen Kurven | Partikel am Boden | M2 |
| Jubel | Arme hoch, Hüpfer: Fänger bei `gefangen`, Läufer bei `entkommen` | M2 |
| Rutschen | sitzend, Arme hoch, Umhang waagerecht | M3 |
| Offline | grau und halbtransparent, Farbring blass | M1 |

`prefers-reduced-motion`: Umhang hängt ruhig mit leichter Biegung, kein Wippen, keine Funken.

**Technik:**
- Lokales „vorn“ von `candidate()` ist +z, also `root.rotation.y = π/2 − yaw` wie in Luigi's Ghost Mansion.
- Beine sind hier **zwei** eigene Gruppen mit Drehpunkt an der Hüfte; in `mansion/Figures.ts` sind sie ein starres Stück.
- Eine Figur braucht 12–13 Draw-Calls, fünf Figuren höchstens 65 je Kachel.
- Eigener `kit` für die Figuren: `kit(true)` bei f ≤ 2 (6.000–8.000 Dreiecke je Figur), `kit()` bei f ≥ 3 (1.000–1.500).
- Die Läuferfigur bleibt mit Umhang, Krone, Lampion, Lichthof und Funken in jeder Pose im Zylinder mit 0,8 m Radius (2.5).
- Interpolation zwischen Takten mit `1 − exp(−dt · 18)`. Beim Wiedererscheinen springt der Läufer ohne Gleiten an die gesendete Position.
  Verschwindet er, verschwinden auch alle Funken sofort. Es gibt keine Nachspur und keine „zuletzt gesehen“-Markierung.

### 3.5 Verdeckung des Läufers am TV (`Cover.ts`)

Drei Schichten:

1. **Server:** keine Position ohne Sicht einer Fängerfigur (2.5).
2. **Kachel:** `runnerFigure.visible = runner?.by.includes(seat)` vor jedem `render()` einer Kachel.
3. **Fragment:** Alle Materialien der Läuferfigur werden geklont und per `onBeforeCompile` ergänzt. Der Shader
   verfolgt die Strecke vom Fänger zum Fragment (nur x/z) durch eine 32 × 22-Textur der undurchsichtigen Kacheln und verwirft das Fragment, wenn eine davon im Weg ist. Das ist
   dieselbe Rastertraversierung wie `clearLine`, höchstens 56 Schritte, und kostet nur auf Läufer-Pixeln.

Schicht 3 gilt für **alles**, was zum Läufer gehört: Körper, Krone, Umhang, Lampion, Lichthof, Lichtfleck, Bodenschatten, Funken, Staub und
Spritzer. Das Klonen ist nötig, weil `kit()` dasselbe Material für alle Figuren verwendet. Die Wandhöhe spielt keine Rolle: Was die
Fängerfigur in der Draufsicht nicht sieht, erscheint auch nicht über eine Wand hinweg. Der Läufer erhält kein DOM-Schild. Standpunkt im
Shader ist die geglättete Fängerposition dieser Kachel. `customProgramCacheKey` trennt die Materialien von denen der übrigen Szene.

**Der Lampion ist keine Lichtquelle.** Ein echtes `PointLight` würde Wände und Boden um die Ecke aufhellen und den Läufer verraten. Sein
Schein besteht deshalb nur aus eigenen Flächen, die dieselbe Verdeckung durchlaufen.

### 3.6 HUD je Kachel (DOM-Overlay, lesbar aus 3 m bei 1280 × 720)

- **Oben links:** `Avatar`, Symbol und Name in der Fängerfarbe, zugleich Rahmenfarbe der Kachel.
- **Oben rechts:** aktuelle Zone als Schild „GELB ▲“. Ein Wechsel wird erst nach 0,3 s gezeigt, damit es an Grenzen nicht flackert.
- **Unten Mitte:** Meterzahl `12 m` (≥ 56 px, bei f ≥ 3 ≥ 44 px) mit Flammen nach 1.8. Kein Pfeil, keine Seitenbetonung.
- **Unten rechts:** Hechtsprung bereit / Erholungsring.
- **Global:** Uhr (≥ 56 px, letzte 30 s pulsierend), Stern-Balken, Banner (`aria-live="assertive"`), Ton-Schalter, Rundenzähler.
- Meterzahlen werden Screenreadern nur beim Wechsel der Stufe gemeldet (`aria-live="polite"`).

**Lifecycle:** `useScene(canvas, load, "Mario Chase")`, Key `id:round:arena`. Beim Unmount: Schleife stoppen, Listener entfernen,
`release(renderer, scene, [kit, texturen, cover, fx], track("hunt"))`. Bei Ladefehler oder `webglcontextlost` erscheint der
**2D-Fallback `Radar.tsx`**: gleiche Kachelaufteilung, je Fänger ein mitgedrehter Ausschnitt von 8 m Radius, hell nur innerhalb des
`fan()`-Polygons seiner Sichtlinie. Der Läufer erscheint nur in Kacheln aus `by`. Auch im Fallback gibt es also keine Gesamtkarte.

### 3.7 Prozedurales Audio (`sound.ts`, nur TV)

Mixer nach `mansion/sound.ts` auf `context()`, freigeschaltet durch `unlock()`, eigener Stummschalter (`couch:hunt:mute`), `dispose()` und
`release()` beim Verlassen. Alle Auslöser stehen in der Host-Ansicht.

| Klang | Synthese | Auslöser |
| --- | --- | --- |
| Musik | Marimba aus Dreieck-Tönen, pentatonisch, Bass und Shaker; 112 bpm, im Endspurt 140 | `chase` |
| Trommelschicht | Tom (Sinus-Sweep), lauter bei kleiner Meterzahl | kleinster Wert in `meters` ≤ 8 (steht ohnehin am TV) |
| Countdown, Gatter | Holzblock, Kettenrasseln, Gong | `brief`, `los` |
| Schritte, Spritzer der Fänger | Rauschburst mit Tiefpass | Fängerposition und Kachel |
| Schritte des Läufers | heller Doppelklick mit leisem Papierrascheln | nur solange `runner` gesendet wird |
| Hechtsprung / daneben / Wand | Whoosh / Bauchplatscher / Gong mit Vibrato | `pose`, `fehlsprung`, `wand` |
| Zusammenstoß | Feder, Tonhöhen-Sweep mit Vibrato | `boing`, `abprall` |
| Stern | Glitzer-Arpeggio, 6 s schnelle Melodie, Ausklang | `stern`, `sternfang`, `sternende` |
| Zonen-Hinweis | je Zone ein eigener Glockenton | `zone` |
| „HIER!“ | Pfiff, je Fänger eine Tonhöhe | `hier` |
| Ausgang | Fanfare / schelmisches Kichern | `gefangen` / `entkommen` |

Handys bleiben stumm, nur Fänger-Handys vibrieren.

### 3.8 Handys (reines 2D)

Gemeinsam: **Querformat** (844 × 390) zuerst; im Hochformat Hinweis „Für beide Daumen quer halten“ und ein gestapeltes, voll bedienbares
Layout. `touch-action: none`, kein Auswählen, kein Kontextmenü, `100dvh`, `env(safe-area-inset-*)`. Aktionen über `onPointerDown` plus
`onClick` bei `e.detail === 0`. Bei `!available` ist alles gesperrt, mit Statuszeile.

**Läufer (`RunnerPad`):**

```
┌───────────────────────────────────────────────────────────────┐
│ ◐ Abblenden        1:24            ★ Stern in 0:24            │  44 px
├────────────────┬──────────────────────────────────────┬───────┤
│  Stickfläche   │  Karte 494 × 340 px (15,4 px/Kachel) │ ROT ● │
│  links 40 %    │  4 Zonenfarben, Wahrzeichen,         │ Zone  │
│                │  ich ◆, Fänger mit Blickkegel        │       │
└────────────────┴──────────────────────────────────────┴───────┘
```

- Die Karte füllt die volle Höhe und liegt rechts vom Daumen, sodass er sie kaum verdeckt. Figuren sind größer als maßstäblich
  (mindestens 18 px).
- Der eigene Marker ist gold-orange (◆). Fänger erscheinen mit Symbol, Farbe und Kegel: `fan()` mit dem Winkel `hfov` aus `layout(f)`, gezeichnet bis 12 m. Springende und
  benommene Fänger sind erkennbar, getrennte grau.
- Wasser, Turbo und Rutschen sind eingezeichnet. Stern: Countdown, „IN DER MITTE!“, Restzeit der Wirkung.
- **Anti-Spicken:** dunkler Grund, Zonen mit höchstens 35 % Helligkeit. Der Schalter „Abblenden“ senkt alles auf etwa 10 % und blendet
  den eigenen Marker aus; solange ein Daumen aufliegt, erscheint er gedimmt. Gespeichert unter `couch:hunt:dim`.

**Fänger (`ChaserPad`):**

```
┌───────────────────────────────────────────────────────────────┐
│ ♥ PIA       GELB ▲             1:24              ⚙ Vibration  │  44 px
├───────────────────────┬──────────────┬────────────────────────┤
│   Stickfläche 42 %    │     12 m     │    ╭──────────────╮    │
│   ↑ laufen            │   2 Flammen  │    │ HECHTSPRUNG  │    │
│   ←→ lenken           │   [ HIER! ]  │    ╰──────────────╯    │
│   ↓ Kehrtwende        │              │        Ø 170 px        │
└───────────────────────┴──────────────┴────────────────────────┘
```

- **HECHTSPRUNG** sendet sofort beim Auflegen. Während Sprung, Erholung und Benommenheit zeigt der Knopf einen Restring aus `self.left`.
- **HIER!** (mindestens 96 × 64 px) mit Abklingring, weit genug vom Sprungknopf entfernt.
- **Nähe-Puls:** `useHeartbeat` taktet ein gold-oranges Randleuchten (funktioniert auf iOS ohne Vibration) und, wo vorhanden,
  `navigator.vibrate`. Schalter „Vibration“ (`couch:hunt:vibrate`). `prefers-reduced-motion`: ruhiges Leuchten statt Pulsieren.
- Auf dem Handy steht nie, ob der Läufer gerade im Bild ist. Dafür schaut man auf den Fernseher.

**Zuschauer (`WatchPad`):** Karte mit Fängern, Uhr und Stern, dazu „Der Läufer bleibt geheim. Schau auf den Fernseher!“ und die Vorschau
für die nächste Runde.

---

## 4. Umsetzungsplan

Jeder Meilenstein endet mit `npm run typecheck`, `npm run build`, `npm test` und einem spielbaren Stand. In die README kommen nur
tatsächlich ausgeführte Prüfungen.

### M1: Engine, Lampion-Garten, Split-Screen, Basis-Pads, Leak-Grundtest

- **Server:** `shared/hunt.ts`, `shared/huntMaps.ts` (nur `garten`), `Hunt` mit allen fünf Phasen, Läufer- und Fängerbewegung, Gatter,
  Berührungsfang, Hechtsprung mit Erholung, Wandaufprall und `boing`, Meterzahl, `sees`, Punkte, Skalierung. Projektionen für alle vier
  Rollen. Lobby-Umbau samt `dispose()`. Pause bei Host oder Läufer offline mit Abbruchknopf, inaktive Fänger.
- **Client:** 3D-Arena mit vier Zonen, Wahrzeichen und Wandstreifen, Cast-Figuren mit beiden Kostümen und den
  M1-Posen aus 3.4, 1–4 Kacheln, Kameras, dreistufige Verdeckung, HUD, Setup-, Vorsprung- und Ergebnis-Karten (Route ja, Zeitlupe noch nicht), 2D-Fallback, `RunnerPad` mit Abblenden, `ChaserPad`, einfaches
  `WatchPad`.
- **Aufräumen:** alte Dateien nach 0.1 samt `Plush.ts` entfernen, `CLAUDE.md` und README-Regeln anpassen.
  `models.ts`, `Cast.ts` und `mansion/Figures.ts` bleiben ohne Diff.
- **Noch nicht enthalten:** Rotation (fest aus), zweite und dritte Arena, Stern, „HIER!“, Zonen-Hinweise und -Glocke, Ton.
- **Tests:** `hunt-maps` (Regeln 1–9 für `garten`), `hunt.test.ts` (Phasen, Stickkurve, Sprung, Puffer, Aufprall, kein Fang durch Ecken,
  Fang im letzten Takt, Skalierung), `hunt-socket.test.ts`, `hunt-leak.test.ts` als **Grundtest** (Beweise 1 und 5 aus M4).
- **Abnahme:** Host und 1–4 Handys spielen je einmal `gefangen` und `entkommen`; 1280 × 720, 844 × 390 und 390 × 844 angesehen. Bildrate mit
  f = 4 gemessen. Bombe, Duell, Quizstudio, Kneipe, Museum und Luigi's Ghost Mansion laden ihre 3D-Szenen weiterhin.

### M2: Stern, Ruf, Audio, Effekte, Endspurt

- Stern mit Abprall, „HIER!“, Zonen-Hinweis und Zonen-Glocke, Endspurt, Banner, kompletter Mixer, Fang-Zeitlupe, Konfetti,
  Staubwolken, Funkenspur, Sternchen, Jubel, Nähe-Puls mit Vibration und Randleuchten.
- **Tests:** Zeitplan des Sterns unabhängig von Positionen, Unverwundbarkeit und Abprall, Abklingzeiten, Hinweise genau bei 30/20/10 s und
  nur als Zone, `nearOf`, `replay` erst ab `result`. Der Leak-Grundtest wird um diese Felder erweitert.
- **Abnahme:** Ton, Zeitlupe und Reduced Motion geprüft, Nähe-Puls auf je einem Android- und iOS-Gerät.

### M3: Arena 2 und 3, Rotation, Balance (umgesetzt)

**Stand:** Beide Arenen mit Spezialfeldern laufen serverseitig (`paceAt`, Rutschen als Zwangsbewegung) und am TV (`looks.ts` mit
Dämmerung und Bodennebel bzw. Polarlicht und Sternen, `tiles.ts` für Wasser, Turbo, Rutschen samt Torbögen und Nebel, acht neue
Wahrzeichen und der Bojenstapel in `Landmarks.ts`, Pinienkulisse im Hafen, Rutsch-Pose in `Figures.ts`, Spritzer über `Fx.ts`
bzw. `trail()` am Läufer). Kartenwahl und Rotation im Setup, Serienkarte am TV. Browserlauf: `scripts/hunt-browser.mjs`. Der
Prüfhaken (`window.__probeEnabled`) in `scene.ts` rendert dafür dieselbe Kachel mit verdecktem Läufer und ohne Läufer und liefert Pixel-Hashes.

- `moor` und `hafen` mit Wasser, Turbo und Rutschen, Arenawahl, Rotation mit Zuschauern ab 6 Spielern, Serienwertung.
- **Tests:** `hunt-maps` für alle drei Arenen, Kachelwirkungen, Rutsche nur vorwärts und ohne Hängenbleiben, Rotation (jeder genau einmal
  Läufer, 6–8 Spieler), **`hunt-sim.test.ts`** mit Bots aus `tests/hunt-bots.ts` über mindestens 60 Seeds je Feld.
- **Balance-Ziel:** Fangquote je Arena und `f` zwischen 30 und 70 %, Mittel der Arenen je `f` zwischen 40 und 60 %. Die Bots nutzen nur
  Daten, die ein Mensch in dieser Rolle hat, und teilen Zonen mit Verzögerung. Das Ergebnis steht als Tabelle im Testprotokoll, danach
  werden die Werte in 1.5 ersetzt.
- **Abnahme:** eine komplette Serie mit mindestens drei Personen. Widerspricht deren Eindruck der Bot-Quote, zählt der Eindruck.

### M4: Robustheit, vollständiger Zero-Leak-Beweis, Browserlauf (umgesetzt)

Umsetzung und Testlage: `tests/hunt-m4.test.ts` (Ausfälle), `tests/hunt-leak.test.ts` mit Hilfsfunktionen in `tests/hunt-proof.ts` (Beweise 1–8, Zero-Leak-Serie über alle Arenen, Determinismus, Nichtinterferenz, Frequenz), `tests/hunt-socket.test.ts` (Frames echter Sockets), `scripts/hunt-browser.mjs` (Browserlauf, nutzt dieselbe Prüfung `audit`). Die Details der Abnahme stehen in der README.

- 90-s-Automatik, *Weiter warten*, Team-Pause, Rückkehr mitten in Sprung, Stern und Auflösung, Beitritt während der Runde.
- **`tests/hunt-leak.test.ts`**:
  1. *Sichtbarkeit:* In jedem Takt berechnet der Test `sees` aus der echten Läuferposition neu. `runner` steht genau dann im Host-Payload,
     wenn mindestens ein Online-Fänger ihn sieht, und `by` stimmt exakt. Läufe über alle Arenen und `f = 1–4` müssen beide Fälle oft genug
     enthalten. In `brief` fehlen `runner` und `meters` immer.
  2. *Nichtinterferenz Host:* zwei Läufe mit gleichem Seed und gleichen Fänger-Eingaben, aber verschiedenen Läuferwegen ohne Kontakt und
     ohne Stern-Aufnahme, Zonen-Hinweise aus. In Takten, in denen ihn in keinem Lauf jemand sieht, sind die Host-Payloads ohne `meters`
     bytegleich, bei gleichen Meterzahlen vollständig.
  3. *Nichtinterferenz Handys:* dieselben Läufe. Fänger-Payloads sind ohne `self.meters` in **jedem** Takt bytegleich, auch wenn der Läufer am
     TV sichtbar ist. Zuschauer-Payloads sind es vollständig.
     Beide Vergleiche enden mit dem ersten Sprung, bei dem die Zielhilfe (1.5) greifen konnte: Er hängt vom Läufer ab, aber nur von dem Ort,
     den der Fernseher einen Takt vorher zeigte.
  4. *Wertsuche:* Eine Fuzz-Serie mit Stern, Hinweisen und Fängen. Keine exakte Läuferkoordinate in Fänger- oder Zuschauer-Payloads, beim Host
     nur in `runner`. Vor `result` gibt es weder `reveal` noch `replay`.
  5. *Schema:* Whitelist der Schlüssel je Rolle, rekursiv. `meters` nur beim Host und beim Eigentümer, ganzzahlig, Änderung nur alle 5 Takte.
     Ereignisse ohne Koordinaten.
  6. *Frequenz:* Läufer- und Fängereingaben erzeugen keinen zusätzlichen Frame.
  7. *Socket:* Die Prüfungen 4 und 5 laufen zusätzlich über aufgezeichnete `view`-Frames echter Sockets, inklusive Reconnect.
  8. *Determinismus:* Gleicher Seed und gleiche Eingaben ergeben die gleiche Hash-Folge.
- **Verdeckung:** Ein TypeScript-Zwilling der Shader-Traversierung wird per Fuzz gegen `clearLine` geprüft. Den Shader selbst prüft der
  Browserlauf: dieselbe Szene mit vollständig verdecktem Läufer (samt Lampion und Funken) und ohne Läufer gerendert muss pixelgleich sein.
  Außerdem misst er für alle acht Figuren, dass die Läuferfigur im 0,8-m-Zylinder bleibt.
- **`scripts/hunt-browser.mjs`** (Vorlage `mansion-browser.mjs`): TV 1280 × 720 und Handys 844 × 390 in getrennten Profilen, Eingaben über die
  Oberfläche, je ein Durchlauf mit f = 1, 2, 3 und 4, Screenshots, Leak-Prüfung der Frames, erzwungener WebGL-Verlust mit Fallback. Nach der
  Rückkehr in die Lobby meldet `window.__couch3d.releases` 0 Geometrien und 0 Texturen.
- README mit neuen Bildern und Prüfungen.

### Risiken

| Risiko | Gegenmaßnahme |
| --- | --- |
| Vier Ansichten ruckeln auf schwacher Grafik | Budget und Stufen aus 3.2; Messung mit f = 4 schon in M1 |
| Drei und vier Fänger sind zu stark (Vorprüfung 1.5) | Stellschrauben und Zielkorridor in M3, Abnahme mit echten Spielern |
| WLAN-Verzögerung beim Hechtsprung | vergrößerter Radius, 0,35 s Flugzeit, Eingabepuffer; keine Vorhersage am Client |
| Fänger mit oranger Fuchs-Figur wird mit dem Läufer verwechselt | Rolle nur über Kostüm: Lampion und Krone gegen Kappe, Umhang, Plakette und Ring (3.4); in M1 mit genau dieser Besetzung ansehen |
| Läufer verrät sich durch ein helles Handy | Abblenden, gedeckte Farben |

---

## 5. Design-Entscheidungen (19.12.2026)

1. **Eigene Fängerfarben:** Weiß ☾, Violett ♣, Pink ♥ und Türkis ✚, der Läufer leuchtendes Gold-Orange ◆. Die Platzfarben 1–4 im Repo sind Blau,
   Rot, Grün und Gelb und damit genau die vier Zonen. Dieses Spiel weicht deshalb bewusst von der Regel „Farbe je Spielerplatz“ in
   `CLAUDE.md` ab.
2. **Berührung fängt, der Hechtsprung fängt weiter:** Körperkontakt gilt ab 0,60 m, absichtlich eng. Der Sprung gibt Schub und reicht 0,85–1,15 m
   weit; Fehlschlag und Wandaufprall kosten je 0,9 s. Bei drei und vier Fängern sind Tempo und Sprungradius schon im Startwert gesenkt (1.5).
3. **Eins gegen eins mit Zonen-Glocke:** Der einzelne Fänger ist schneller als der Läufer, und ab M2 nennt alle 15 s eine Glocke dessen Zone. Keine
   computergesteuerten Helfer.
4. **Lobbyfiguren statt Fuchs und Dachs:** Alle Figuren kommen aus `Cast.ts` und tragen ein Rollenkostüm (3.4). `Plush.ts` entfällt,
   `src/client/hunt/models.ts` bleibt unangetastet.
