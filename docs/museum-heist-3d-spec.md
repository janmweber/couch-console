# Museums-Einbruch – technische Spec (3D, asymmetrisch 1 gegen alle)

Stand: 15.12.2026 · Status: freigegeben für Meilenstein 1 (Design-Entscheidungen in Kapitel 5).

Grundlage sind `AGENTS.md`, `CLAUDE.md` und die vorhandenen Spiele. Die im Auftrag genannten Specs
(`docs/liars-bar-spec.md`, `docs/boxing-3d-spec.md`, `docs/train-heist-3d-spec.md`) existieren im Repo nicht;
die Konventionen stammen deshalb direkt aus dem Code:

| Konvention | Vorbild im Repo |
| --- | --- |
| Spielklasse mit `id`, `phase`, `view(seat)`, `notify()` | `src/server/hunt.ts`, `src/server/bomb.ts` |
| Rollenspezifische Projektion, Fuchs nur sichtbar wenn gesehen | `Hunt.view()` |
| Fester Server-Takt, Pause bei Host offline, `online(seat)`-Callback | `src/server/bomb.ts` (100 ms) |
| Vorphase mit Rollenwahl am TV, eigenes Setup-Event | Hunt `brief` + Event `hunt` |
| 3D nur am TV, `lazy(() => import(...))`, Fallback-Text, `dispose()` | `src/client/hunt/HuntGame.tsx`, `hunt/TV.tsx` |
| Prozedurale Geometrie mit Geometrie-Cache und Batch-Draws | `kit()` in `src/client/hunt/models.ts` |
| Figuren als 3D | `candidate()` in `src/client/studio/Cast.ts`, `plush()` in `hunt/Plush.ts` |
| Figuren als 2D | `Avatar`/`Face` in `src/client/Character.tsx` |
| Web-Audio nach Host-Klick | `unlock()`/`tone()` in `src/client/bomb/sound.ts` |
| Browserdurchlauf | `scripts/bomb-browser.mjs` |

Interner Spielname (`kind`, Dateien, Event): **`heist`**. Anzeigename: **„Museums-Einbruch“**.

---

## 1. Regelwerk

### 1.1 Überblick

- 2–6 Teilnehmer. Genau einer ist der **Dieb**, alle anderen (1–5) sind das **Sicherheits-Team**.
- Ein Durchgang („Einbruch“) dauert standardmäßig **3:00 min** (am Server wählbar 2:30 / 3:00 / 4:00).
- Das Museum hat **5 Vitrinen**. Ziel des Diebs: standardmäßig **3 Exponate** (am Server wählbar 2 / 3 / 4) stehlen und danach einen **Fluchtschacht** erreichen.
- Sind mehr als 6 Spieler online, spielen 6 mit, die übrigen **schauen zu** (siehe 1.9).
- Der Dieb ist am TV unsichtbar. Das Team sieht ihn nur über **Pings** (kurzes Aufblitzen) und **live**,
  solange ein Lichtkegel ihn erfasst.

### 1.2 Phasen

| Phase | Dauer | Inhalt |
| --- | --- | --- |
| `setup` | offen | Host wählt am TV: Dieb (Tipp auf Spieler oder „Zufall“), Grundriss, bei > 6 Online-Spielern wer zuschaut. Button „Einbruch starten“. Dauer, Beuteziel und Rotation haben seit dem 24.12.2026 keinen Knopf mehr, die Befehle nimmt der Server weiterhin an. |
| `brief` | 12 s | TV zeigt Grundriss mit Vitrinen, Türen, Kegeln und Rollen-Leiste. Der Dieb wählt **geheim** einen von 2–3 Einstiegsschächten (ohne Wahl: zufällig per `randomInt`). Sicherheit sieht ihre Stationen. |
| `heist` | Timer | Eigentliches Spiel, Server-Takt 100 ms. |
| `result` | 7 s | Auflösung: Dieb wird am TV voll eingeblendet, seine gesamte Route wird als Leuchtspur nachgezeichnet (erst **jetzt** darf sie an Host/Sicherheit). Punkte. |
| `finished` | – | Endstand der Serie, Revanche oder Lobby. |

Mit Rotation folgt nach `result` die nächste Runde (`brief` mit neuem Dieb und ggf. neuer Besetzung, siehe 1.9), bis jeder Spieler der Serie einmal Dieb war.
Ohne Rotation (Standard) endet die Serie nach einer Runde. Alles bleibt **eine** Spielinstanz (eine ID); die Runde zählt
`round`. Revanche = `start(id, "heist")` → neue Instanz, Punkte 0 (wie bei allen Spielen).

### 1.3 Siegbedingungen pro Runde

- **Dieb gewinnt (`escaped`)**: Hat ≥ `target` Exponate (Standard 3) und betritt eine Fluchtschacht-Kachel vor Ablauf des Timers.
- **Sicherheit gewinnt (`caught`)**: Festnahme (siehe 1.5).
- **Sicherheit gewinnt (`timeout`)**: Timer läuft ab.
- **Abbruch (`aborted`)**: Host bricht ab (z. B. Dieb dauerhaft offline). Keine Punkte für diese Runde.

Punkte (Serie): Dieb +1 je Exponat, +3 bei Flucht. Jeder Sicherheits-Teilnehmer +2 bei Festnahme, +1 bei Timeout.
Gewertet wird nur, wer zu Rundenbeginn Teilnehmer war. Zuschauer behalten ihren Serienstand.

### 1.4 Dieb

| Größe | Wert |
| --- | --- |
| Schleichen | 2,0 Kacheln/s |
| Sprinten | 3,2 Kacheln/s; nach jeder **3. betretenen Kachel** ein Schritt-Ping |
| Bewegung | 8-Nachbarschaft entlang des Server-Pfads, keine Diagonale an Wandecken vorbei, nie Teleport |
| Wegpunkte | bis zu 4 in der Warteschlange; Tipp ersetzt die Route, Langdruck hängt an |
| Vitrine knacken | auf einer orthogonal angrenzenden Kachel stillstehen, **3,0 s**; jede Bewegung bricht ab (Fortschritt verfällt). Start ist **lautlos**, Abschluss erzeugt Glas-Ping. |
| Tarnung | Ausweich-Ladungen nach Teilnehmerzahl der Runde: **2** bei 2 Spielern, **3** bei 3–4, **4** bei 5–6 (öffentlich sichtbar als ●●●) |
| Gadget *Köder* | 2× pro Runde: erzeugt in einem gewählten Raum eine Schritt-Ping-Folge (3 Pings, Sprint-Takt) – **im Payload nicht von echten Sprint-Schritten unterscheidbar** |
| Gadget *Störsender* | 1× pro Runde, ohne Reichweitenlimit: eine Kamera oder ein Laser fällt 6 s aus. Öffentlich: „KAMERA 2 GESTÖRT“. Kein Positionshinweis, deshalb bewusst ohne Reichweite. |

### 1.5 Fang- und Alarm-Mechanik

**Kegel** (Suchscheinwerfer, Kameras, Wach-Laternen) testen jeden Tick den Mittelpunkt des Diebs (siehe 2.4).

- **Erfasst** (in irgendeinem Kegel): Host und Sicherheit erhalten in diesem Tick die Live-Position (`exposed`).
  Beim Übergang nicht erfasst → erfasst entsteht zusätzlich ein Ping `sicht`.
- **Spot-Lock**: Hält ein **Suchscheinwerfer** den Dieb **2,0 s ununterbrochen**, verliert er 1 Ladung und
  bekommt 2,0 s *Abtauchen* (in dieser Zeit kann kein Scheinwerfer einen neuen Lock aufbauen; Erfassung/Sichtbarkeit
  gilt weiter). Kameras und Laternen bauen **keinen** Lock auf, sie machen nur sichtbar.
- **Wachen-Kontakt**: Eine NPC-Wache auf Abstand ≤ 1,0 Kachel mit freier Sichtlinie:
  - Dieb gerade erfasst **oder** 0 Ladungen → **Festnahme**.
  - sonst: −1 Ladung, Ping `kontakt`, Wache 3 s betäubt (steht still, Laterne aus).
- **Spot-Lock bei 0 Ladungen** → **Festnahme** („Sicherheitsdienst rückt an“). So ist M1 ohne Wachen fangbar.
- **Laser**: Überquert der Dieb eine aktive Laserkante → Ping `laser` (Mittelpunkt der Laserkante), **Alarm 5 s**:
  Sirene, rotes Blinklicht, Ticker „LASER AUSGELÖST – OSTFLÜGEL!“, Scheinwerfer drehen während des Alarms 1,5× schneller.
- **Bodensensor** (`~`): Betreten im **Sprint** → Ping `sensor` + Ticker. Schleichen ist sicher.

Ping-Arten im öffentlichen Payload: `schritt`, `glas`, `laser`, `sensor`, `sicht`, `kontakt`. Position immer
**auf Kachelmitte gerundet** (Laser: Kantenmitte). TV-Effekt 1,8 s (Sonar-Ring + Silhouette), Kartenmarker verblasst über 6 s.

### 1.6 Sicherheits-Werkzeuge

| Station | Werkzeug | Regeln |
| --- | --- | --- |
| **S** Scheinwerfer | 2 schwenkbare Suchscheinwerfer pro Karte | Reichweite 9 Kacheln, halber Öffnungswinkel 14°, **max. 45°/s** Drehung (Alarm 67,5°/s). Spieler gibt Zielwinkel vor, Server dreht mit Maximalrate dorthin. |
| **K** Kameras | 2–3 Kameras | Reichweite 6, halber Winkel 22°, schwenken automatisch ±45° in 8 s. *Fokus*: Kamera hält 6 s eine gewählte Richtung (innerhalb ±60° der Grundausrichtung), danach 10 s Abklingzeit. |
| **T** Türen | 6 Sicherheitstüren | siehe Anti-Camping 1.7 |
| **L** Laser | Gruppen A und B | Muster `A`, `B` oder `Takt` (A/B wechseln alle 2,5 s). **Nie beide gleichzeitig.** Musterwechsel: neue Gruppe flackert 0,8 s (sichtbar, ungefährlich) und wird dann scharf; 4 s Abklingzeit. |
| **W** Wachen | 1 Wache (≤ 3 Sicherheit) bzw. 2 (≥ 4) | 2,2 Kacheln/s. Tipp auf Kachel → Wache läuft per Pfad dorthin und patrouilliert dann auf ihren 4 Nachbarkacheln. Laterne: Reichweite 3, halber Winkel 25°. Wachen reagieren **nie** selbstständig auf den verborgenen Dieb. |

### 1.7 Anti-Camping-Invarianten (Server erzwingt, Tests prüfen)

1. **Höchstens 2 Türen gleichzeitig** verriegelt (bzw. im Schließen).
2. Eine Tür schließt in 0,6 s (sichtbar, Hydraulik-Ton), bleibt **9 s** zu, öffnet automatisch, danach **12 s Abklingzeit**.
3. **Fluchtschächte und Bögen sind nie verriegelbar.** Jede Karte hat ≥ 2 Fluchtschächte.
4. **Erreichbarkeit**: Ein Verriegeln wird abgelehnt, wenn danach (verriegelte Türen = Wand) nicht mehr gilt:
   Jede begehbare Kachel erreicht mindestens einen Fluchtschacht **und** jede noch volle Vitrine.
   Die BFS nutzt nur öffentliche Daten (Karte + Türzustände) – die Ablehnung verrät nichts über den Dieb.
5. Steht der Dieb beim Schließen auf der Türkachel, wird er auf die Kachel zurückgesetzt, von der er kam.
   **Keine** Rückmeldung an Sicherheit/Host, die Tür schließt ganz normal.
6. Laser: nie A und B zugleich; Musterwechsel nur mit Vorwarnung (0,8 s) und Abklingzeit.
7. Scheinwerfer: harte Drehratenbegrenzung, Zielwinkel-Eingaben jenseits der Rate werden nur angesteuert.
8. Kamera-Fokus und Türen haben Abklingzeiten; Eingaben währenddessen werden still ignoriert (UI zeigt die Restzeit).

### 1.8 Rollen-Skalierung (Stationsbündel)

Stationen pro Karte: `S1`, `S2` (je ein Scheinwerfer), `K`, `T`, `L`, `W`. Verteilung auf die **online**
Sicherheitsspieler in Sitzreihenfolge (deterministisch, Tabelle in `src/shared/heist.ts`):

| Sicherheit | Spieler 1 | Spieler 2 | Spieler 3 | Spieler 4 | Spieler 5 |
| --- | --- | --- | --- | --- | --- |
| 1 | alles (Tabs) | | | | |
| 2 | S1 S2 K | T L W | | | |
| 3 | S1 S2 | K L | T W | | |
| 4 | S1 | S2 K | T L | W | |
| 5 | S1 | S2 | K | T L | W |

In M1 existieren nur `S1`, `S2`, `T` (1: alles · 2: S1 S2 / T · 3: S1 / S2 / T).

Balance-Konstanten (fest, `src/shared/heist.ts`):

| Teilnehmer | Sicherheit | Ladungen |
| --- | --- | --- |
| 2 | 1 | 2 |
| 3–4 | 2–3 | 3 |
| 5–6 | 4–5 | 4 |

### 1.9 Zuschauer und Besetzung (> 6 Online-Spieler)

- Pro Runde spielen höchstens 6. Standard: die ersten 6 Online-Spieler nach Sitz; der Host kann im Setup umbesetzen.
- Zuschauer-Handys erhalten **ausschließlich die öffentliche Projektion** (`role: "spectator"`, identisch zur Host-Sicht
  ohne Steuerung) – nie Dieb-Koordinaten, Route, Einstieg oder Köder-Markierungen. Anzeige: Karte mit Pings und
  „Du schaust zu – nächste Runde bist du dabei.“
- Mit Rotation rotieren Zuschauer in der Folgerunde hinein: Wer am längsten zugeschaut hat, ersetzt einen
  Sicherheitsspieler, der schon Dieb war (deterministisch nach Sitz). Jeder Spieler der Serie ist genau einmal Dieb.
- Spieler, die erst während der Partie beitreten, sind ebenfalls Zuschauer und rotieren mit Rotation ab der nächsten Runde ein.
- Ladungen und Stationsverteilung richten sich nach der Teilnehmerzahl der **jeweiligen Runde**.
Hat ein Spieler mehrere Stationen, erscheinen sie als Tabs; die Bündel sind so gewählt, dass bei 4–5 Spielern
jeder nur eine Kernaufgabe hat und das Team sich laut absprechen muss.

---

## 2. Server-autoritative Simulation

### 2.1 Dateien

| Datei | Inhalt |
| --- | --- |
| `src/shared/heist.ts` | Typen (`HeistView`, `HeistCommand`, Pings …), Konstanten aus Kapitel 1, Stationstabelle, `parseMap()`, `clearLine()`, `inCone()`, `fan()` (Sichtfächer fürs Rendern). Nur erasable TS. |
| `src/shared/heistMaps.ts` | Grundrisse als ASCII + Listen für Lichter, Kameras, Laser, Räume. Öffentlich – Karte ist kein Geheimnis. |
| `src/server/heistPath.ts` | A* auf dem Raster, BFS für Erreichbarkeit. Nur Server (Dieb-Route wird nie clientseitig berechnet). |
| `src/server/heist.ts` | Klasse `Heist`: Zustandsautomat, Takt, Regeln. Geheimer Zustand in **privaten** Feldern. |
| `src/server/heistView.ts` | Die drei Projektionen `projectPublic`, `projectSecurity`, `projectThief` – bewusst getrennt, damit Leak-Reviews eine Datei prüfen. |

### 2.2 Raster und Karten

- Kachel = 1 m. Karte 24 × 16 Kacheln. Koordinaten `col,row`; im 3D `x = col + 0.5`, `z = row + 0.5`.
- Legende: `#` Wand · `.` Boden · `D` Sicherheitstür · `A` offener Bogen (nie verriegelbar) · `v` Vitrine (nicht begehbar)
  · `E` Einstiegsschacht · `X` Fluchtschacht · `~` Bodensensor.
- Lichter, Kameras, Laser, Wachen-Start und Raumnamen stehen als Listen neben dem ASCII.
- Ein Test prüft jede Karte: Maße, genau 5 Vitrinen mit ≥ 1 begehbarer Nachbarkachel, ≥ 2 `X`, 2–3 `E`,
  Erreichbarkeit aller Vitrinen und Ausgänge von jedem `E`, jeder Raum mit ≥ 2 Zugängen.

**Klassik-Galerie** (M1, umgesetzt in `src/shared/heistMaps.ts`):

```
   0         1         2
   012345678901234567890123
00 ########################
01 #X......#......#E.....X#
02 #.......#..v...#.......#
03 #..v....D......D....v..#
04 #.......#..~~..#.......#
05 #.......#......#.......#
06 #.......#......#.......#
07 #..#D######AA######D#..#
08 #.......#......#.......#
09 #.......#......#....v..#
10 #.......#......#.......#
11 #.......D..v...D.......#
12 #..~....#......#..~....#
13 #.......#......#.......#
14 #X.....E#......#.......#
15 ########################
```

Räume: Kronsaal (NW, Krone), Diamantenrotunde (N, Diamant), Gemäldegalerie (NO, Gemälde), Eingangshalle (SW),
Antikensaal (S, Vase), Skulpturenhof (SO, goldene Statue). West- und Ostflügel sind über einen offenen Durchgang
(Spalten 1–2 bzw. 21–22 in Zeile 7) verbunden; dort stehen die Scheinwerfer S1 (1.2, 7.5) und S2 (22.8, 7.5) und
leuchten wahlweise in die nördliche oder südliche Hälfte ihres Flügels oder durch offene Türen in die Mitte
(Reichweite 9). Einstiege: Gemäldegalerie (16,1) und Eingangshalle (7,14). M2 ergänzt Laser (A: Kronsaal Zeile 5|6
und Skulpturenhof Spalte 18|19; B: Gemäldegalerie Zeile 5|6 und Eingangshalle Spalte 4|5) und Kameras für die Mittelräume.

**Juwelen-Tresor** (M3): kompakter Mittel-Tresor (2 Vitrinen hinter je 2 Türen), Ring-Korridor außen, 3 Fluchtschächte,
mehr Laser, weniger Kameras. **Skulpturenhof** (optional später): offener Innenhof mit langen Sichtachsen.

### 2.3 Pathfinding

- A* in 8-Nachbarschaft, Kosten 1 bzw. √2, Oktil-Heuristik, Diagonale nur wenn beide Orthogonalnachbarn begehbar.
- Deterministischer Gleichstand: kleinere `f`, dann kleinere `h`, dann kleinerer Kachelindex.
- Begehbar: `.`, `A`, `E`, `X`, `~`, offene `D`. Verriegelte oder schließende `D` sind Wand.
- Tippziel nicht begehbar → nächstgelegene begehbare Kachel im Umkreis 1,5. Tipp auf Vitrine → angrenzende Zugangskachel
  mit kürzestem Pfad, danach startet Knacken automatisch.
- Türänderung → Route des Diebs wird im nächsten Tick neu geplant; kein Weg → Dieb bleibt stehen, Thief-View `blocked: true`.
- Wachen nutzen denselben A*.

### 2.4 Sichtkegel-Geometrie (geteilt Server/TV)

```
inCone(light, p):   dist(light, p) ≤ range
                    && |angleDiff(atan2(p − light), light.angle)| ≤ halfAngle
                    && clearLine(light, p)
clearLine(a, b):    Amanatides-Woo-Rastertraversal von a nach b;
                    blockiert durch '#', 'v' NICHT (Glas), verriegelte/schließende 'D' JA.
                    Strahl exakt durch eine Ecke: blockiert, wenn eine der beiden Eckkacheln Wand ist (konservativ, symmetrisch).
```

- Getestet wird nur der Mittelpunkt des Diebs (kein Radius) – fair und vorhersagbar, Kartenanzeige des Diebs zeigt exakt diese Kegel.
- `fan(light)` liefert für TV und Handys das sichtbare Polygon (48 Strahlen bis zur ersten Wand), damit Lichtkegel an Wänden
  enden. Dieselbe `clearLine`-Funktion → was man sieht, ist was zählt.

### 2.5 Takt und Determinismus

- Ein `setInterval(100 ms).unref()` mit Nachhol-Schleife über `performance.now()` (wie Hunt), interne Zeit als **Tick-Zähler**.
  Alle Dauern sind in Ticks umgerechnet; keine weiteren Timer. In Tests `t.mock.timers` + gemocktes `performance.now`.
- Reihenfolge pro Tick: Eingaben anwenden → Türen/Laser/Kameras/Scheinwerfer drehen → Wachen bewegen → Dieb bewegen
  (Kantenübergänge für Laser/Sensoren) → Knacken → Kegel/Lock/Kontakt → Siegbedingungen → Pings altern → `notify()`.
- Zufall nur über `node:crypto` (`randomInt`): Zufallsdieb, Einstieg ohne Wahl, Köder-Kacheln.

### 2.6 Zero-Leak-Garantie (Anti-Cheat-State-Projection)

**Geheim** (nur Dieb-Handy): exakte Position, Blickrichtung, Route/Wegpunkte, Einstiegsschacht, Sprint-Zustand,
Knack-Fortschritt, welche Pings Köder waren, verbleibende Gadgets.

**Öffentlich** (Host, Sicherheit, Zuschauer): Karte, Türen, Lichtwinkel, Laser, Kameras, Wachen, Timer, Beute pro Vitrine,
Ladungen, Pings, Alarm, Rollen/Stationen, Punkte – sowie `exposed` **nur in Ticks, in denen `inCone` wahr ist**.

Regeln:

1. `projectPublic()` erhält **kein** Objekt mit geheimen Feldern, sondern nur ein explizit zusammengebautes
   `PublicFacts`-Objekt (Whitelist). Kein Spread über den internen Zustand.
2. **Taktgleiche Updates:** `notify()` wird nur am Tick-Ende und nach öffentlichen Kommandos (Sicherheit/Host) aufgerufen,
   **nie** direkt nach einem Dieb-Kommando. Sonst verriete schon die Frequenz der Frames an alle (`update(room)` sendet
   allen), dass der Dieb gerade etwas getan hat. Dieb-Feedback kommt im nächsten Tick (≤ 100 ms).
3. Pings werden auf Kachelmitte gerundet; Köder-Pings haben exakt dasselbe Schema und Taktraster wie Sprint-Pings.
4. Ablehnungen von Sicherheitsaktionen (Tür, Fokus) hängen nur von öffentlichem Zustand ab (Regel 1.7.4/1.7.5).
5. Wachen-Verhalten, Tür-Schließen und Laser ignorieren den verborgenen Dieb (außer Kontakt/Kante → Ping).
6. Audio am TV nutzt nur öffentliche Daten (Herzschlag-Tempo aus Restzeit + Alarm, **nicht** aus Nähe zum Licht).
7. Kein Logging von Dieb-Zustand am Server; Fehlerantworten auf Dieb-Kommandos gibt es nicht (still ignorieren).
8. Erst in `result` enthält der öffentliche Payload `reveal` (gesamte Spur). Vorher nie.
9. Der Fallback „letzte bekannte Position“ am TV ist nur aus bereits gesendeten `exposed`/Pings abgeleitet.

### 2.7 Protokoll (Ergänzungen in `src/shared/protocol.ts` / `heist.ts`)

```ts
// View erweitert um: heist?: HeistView
// start(..., kind) erweitert um "heist"

export type HeistMap = "galerie" | "tresor";
export type Station = "S1" | "S2" | "K" | "T" | "L" | "W";
export type PingKind = "schritt" | "glas" | "laser" | "sensor" | "sicht" | "kontakt";
export type Ping = { id: number; tick: number; kind: PingKind; col: number; row: number; room: string };

export type HeistPublic = {
  id: string;
  role: "host" | "security" | "spectator";
  map: HeistMap;
  phase: "setup" | "brief" | "heist" | "result" | "finished";
  round: number; rounds: number;
  tick: number; seconds: number; paused?: "host" | "dieb" | "team";
  target: number; loot: boolean[];            // pro Vitrine: gestohlen?
  exitOpen: boolean; charges: number;
  doors: { id: number; state: "open" | "closing" | "locked" | "cooldown"; ticks: number }[];
  lights: { id: string; angle: number; target: number; jammed?: boolean; focus?: number }[];
  lasers: { pattern: "A" | "B" | "Takt"; live: "A" | "B" | "warm" ; jammed: number[] };
  guards: { id: number; col: number; row: number; yaw: number; stunned: boolean }[];
  pings: Ping[];                                // letzte 6 s, max. 16
  exposed?: { x: number; z: number; yaw: number };  // nur während inCone
  alarm?: { text: string; ticks: number };
  members: { seat: number; name: string; character: number; thief: boolean; stations: Station[]; points: number }[];
  setup?: { thief?: number; random: boolean; rotation: boolean; seconds: number; target: number; watchers: number[] };
  watchers: number[];                           // Zuschauer-Sitze dieser Runde
  outcome?: "escaped" | "caught" | "timeout" | "aborted";
  reveal?: { col: number; row: number }[];      // nur in "result"
};
export type HeistThief = Omit<HeistPublic, "role"> & {
  role: "thief";
  self: { x: number; z: number; yaw: number; sprint: boolean; crack?: number; blocked?: boolean };
  route: { col: number; row: number }[];
  entries?: { id: number; col: number; row: number }[];  // nur in "brief"
  entry?: number;
  decoys: number; jams: number; ownDecoys: number[];     // Ping-IDs eigener Köder
};
export type HeistView = HeistPublic | HeistThief;

export type HeistCommand =
  // Host (nur seat 0, nur setup/result/pausiert)
  | { type: "thief"; seat: number } | { type: "random" } | { type: "map"; map: HeistMap }
  | { type: "seconds"; seconds: 150 | 180 | 240 } | { type: "rotation"; on: boolean }
  | { type: "target"; target: 2 | 3 | 4 } | { type: "watch"; seat: number; on: boolean }
  | { type: "begin" } | { type: "abort" }
  // Dieb
  | { type: "entry"; entry: number }
  | { type: "route"; to: [number, number][]; append?: boolean }   // max. 4
  | { type: "stop" } | { type: "sprint"; on: boolean }
  | { type: "decoy"; room: string } | { type: "jam"; target: string }
  // Sicherheit (Station muss dem Absender gehören)
  | { type: "aim"; light: "S1" | "S2"; angle: number }            // volatile, ≤ 20 Hz
  | { type: "focus"; camera: string; angle: number }
  | { type: "lock"; door: number }
  | { type: "laser"; pattern: "A" | "B" | "Takt" }
  | { type: "send"; guard: number; to: [number, number] };

// ClientEvents
heist: (id: string, round: number, cmd: HeistCommand) => void;
```

Validierung in `Heist.command(seat, id, round, cmd)`: Spiel-ID, Runde, Phase, Rolle bzw. Stationsbesitz (zum Zeitpunkt des
Eingangs), Typ jedes Felds (`Number.isInteger`, Bereich, bekannte Strings, Arraylänge), Pause → ignorieren.
Identität ausschließlich aus `active.seat`. Ungültiges wird still verworfen.

**Ping-Zustellung:** Statt eines eigenen Socket-Events laufen Pings als Ringpuffer mit monoton steigender `id` in der View.
Das passt zur bestehenden Architektur (Views sind vollständig, Reconnect liefert den Stand), und der TV spielt jeden Effekt
genau einmal ab, indem er die höchste bereits gezeigte `id` merkt. Explizites Event-Schema = `Ping`.

**Payload-Budget:** öffentliche View ≈ 1–1,5 kB, 10 Hz an ≤ 7 Verbindungen. Kein Senden der Karte pro Frame (Karte über `map`-Schlüssel).

### 2.8 Lobby-Integration (`src/server/lobby.ts`)

- `Room.heist?: Heist`; in `view()` für Host und Spieler `heist: room.heist?.view(seat)`.
- `start`: `kind === "heist"` validieren, andere Spiele löschen. Wie bei allen Spielen ≥ 2 Online-Spieler; Teilnehmer = online,
  pro Runde max. 6, die übrigen schauen zu (1.9). Zuschauer und später Beigetretene erhalten `projectPublic` mit `role: "spectator"`.
- Neues `socket.on("heist", …)` mit `active?.connection === socket`-Guard.
- `Heist` bekommt wie `Bomb` einen `online(seat)`-Callback.
- `src/client/main.tsx`: Routing auf `HeistGame` (TV/Pad), Eintrag in der Spielliste des Hosts.

### 2.9 Disconnects und Pausen

| Wer | Verhalten |
| --- | --- |
| **Host (TV)** offline | Pause wie Bombe: Timer, Lichter, Bewegung eingefroren; Fortsetzung bei Rückkehr. |
| **Dieb** offline | Sofort Pause (`paused: "dieb"`), TV: „Der Dieb ist getrennt.“ mit Buttons *Weiter warten* / *Runde abbrechen*. Nach 90 s automatisch `aborted`. |
| **Sicherheit** offline | 8 s Frist (Spiel läuft), danach Neuverteilung nach Tabelle 1.8 auf die Online-Sicherheit; Toast am Handy „Du übernimmst jetzt: Türen“. Rückkehr → Tabelle erneut, Toast. |
| alle Sicherheit offline | Pause `team`, Host kann abbrechen. |

Zustand der Werkzeuge (Winkel, Türen, Wachenziele) gehört dem Spiel, nicht dem Spieler – Umverteilung verliert nichts.
Pausen hängen nur am Verbindungsstatus (öffentlich), verraten also nichts.

---

## 3. Darstellung

### 3.1 3D-Museums-Diorama (TV, Three.js)

Dateien unter `src/client/heist/`: `TV.tsx` (lazy, Lifecycle), `Museum.ts` (Raum, Böden, Wände), `Exhibits.ts`,
`Lights.ts` (Kegel, Laser, Alarm), `Figures.ts` (Dieb-Silhouette, Wachen), `Hud.tsx`, `sound.ts`, `heist.css`.

**Kamera:** `PerspectiveCamera` (FOV ≈ 32°), Elevation **50°**, Azimut 15° aus der Südachse gedreht (3/4-Puppenhaus),
so eingepasst, dass die ganze 24 × 16-Karte bei 16:9 mit HUD-Rand sichtbar ist. Keine Kamerafahrt im Spiel.
Effekte: Screen-Shake 0,25 s (Amplitude 0,06) bei Laser/Sensor; bei Festnahme/Flucht 1,2-s-Fokus-Zoom auf den Ort,
dann zurück. `prefers-reduced-motion`: kein Shake, Zoom als harter Schnitt.

**Raumaufbau:**
- Marmorboden: prozedurale `CanvasTexture` (Grundton + Adern aus Value-Noise) über den vorhandenen `texture()`-Helfer,
  Schachbrett-Intarsien je Raum leicht anders getönt.
- **Geschnittene Wände:** Rückwände (Nordseite) 2,4 m, Innenwände 0,9 m, Wände am vorderen Rand 0,3 m, Schnittkante
  hell abgesetzt – nichts verdeckt Spielfläche. Sockelleisten, Säulen an Bögen.
- Türen: Stahlschiebetüren, fahren aus dem Boden (0,6 s), gelbe Warnstreifen, Statuslicht grün/rot/gelb (Abklingzeit).
- Fluchtschächte: Bodengitter mit drehendem Lüfter; bei `exitOpen` grüner Pulsring + Pfeil.
- Einstiegsschächte sehen identisch aus wie Fluchtschächte ohne Licht (verraten den gewählten Einstieg nicht).
- Geometrie über `kit()` gebatcht (statische Welt ≈ 20–40 Draw-Calls).

**Exponate (prozedural):** Krone (Torus + Kegelzacken + Perlen, gold), Diamant (`OctahedronGeometry`, abgeflacht, mit
Glitzer-Sprites), Gemälde (Rahmen + `CanvasTexture` mit generiertem Abstraktbild), goldene Statue (`LatheGeometry`-Sockel
+ Kugelfigur), antike Vase (`LatheGeometry`, Mäanderband). Vitrine: transparenter Glasquader auf beleuchtetem Sockel.
Gestohlen: Exponat weg, Glas mit Splitter-Textur, Sockellicht rot.

**Licht als Mechanik:**
- Basis: dunkles Mondlicht (`HemisphereLight` #2a3a6a schwach + `DirectionalLight` #8fa8ff), `FogExp2('#0a0f22', 0.022)`.
- Vitrinen: warmes Licht über **gefälschte** Spots (additiver Lichtteich auf dem Boden + emissive Sockel), höchstens
  2 echte `SpotLight` für die Scheinwerfer → konstante Shader-Kosten.
- **Kegel:** pro Licht ein Fächer-Mesh aus `fan()` (Boden-Fußabdruck, additiv, Verlauf nach außen) plus halbtransparenter
  Volumenkegel (offene `ConeGeometry`, `depthWrite: false`, Fresnel-Alpha). Farben: Scheinwerfer warmweiß,
  Kameras kühles Cyan, Wach-Laternen gelb. Lock-Fortschritt: Kegelrand pulsiert rot.
- **Laser:** dünne rote Zylinder + Glüh-Sprites an den Enden; Vorwärm-Flackern 0,8 s; gestört = grau gestrichelt.
- **Alarm:** rote rotierende Warnleuchten an den Rückwänden, Hemisphere-Licht pulsiert rot (2 Hz), Vignette im HUD.

**Unsichtbarer Dieb:**
- Normal: kein Mesh sichtbar.
- Ping: Sonar-Ring (expandierender Torus, 1,8 s) + **Silhouette** seiner Figur (Character-ID aus `members`) mit
  Einbrechermaske und Mütze, dunkel mit Rim-Glow, am Ping-Ort statisch, blendet aus.
- `exposed`: Figur live, interpoliert (wie Hunt, `1 - exp(-dt·22)`), Maske sichtbar, Kegel-Treffer heller.
- Figur: stehende Variante der vorhandenen Figuren. Vorschlag: `candidate(k, character, 0, true)` (ohne Stuhl) wiederverwenden;
  Maske/Mütze als zusätzliche Kinder in `Figures.ts`. Wachen: kleine Figuren im Stil von `plush()` mit Mütze und Laterne,
  Farbe = Platzfarbe des steuernden Spielers.

**HUD (2D-Overlay, aus 3 m lesbar):**
- Oben links Timer `3:00` (≥ 64 px, letzte 30 s rot pulsierend). Oben Mitte `2/3 Exponate` mit 5 Exponat-Icons.
  Oben rechts `Tarnung ●●○`.
- Banner `FLUCHTWEG OFFEN!` (grün, pulsierend) sobald `exitOpen`.
- Unten Alarm-Ticker (`aria-live="assertive"`), z. B. „LASER AUSGELÖST – OSTFLÜGEL!“, „KAMERA 2 GESTÖRT“.
- Rollen-Leiste rechts: Dieb-Avatar mit Maske, darunter Sicherheit mit `Avatar`, Stationssymbolen, Online-Punkt.
- Setup/Brief/Result/Finished als Vollbild-Karten im Stil der übrigen Spiele.

**WebGL-Lifecycle:**
- `const TV = lazy(() => import("./TV.tsx"))`; Fehler beim Kontext oder `webglcontextlost` → **2D-Fallback**:
  derselbe SVG-Grundriss wie am Handy (`Plan.tsx`) in TV-Größe mit HUD.
- Unmount/Verlassen in die Lobby: `cancelAnimationFrame`, Listener entfernen, `scene.traverse` → `geometry.dispose()`,
  alle Materialien (auch Arrays) und deren Texturen `dispose()`, `kit().dispose()`, CanvasTextures, `renderer.dispose()`,
  `renderer.forceContextLoss()`. Ein kleiner Helfer `disposeScene(scene)` in `src/client/heist/` (andere Spiele bleiben unberührt).
- Adaptive Qualität wie Hunt (Pixelratio-Skalierung nach Framezeit).

### 3.2 Prozedurales Heist-Audio (TV)

Web-Audio, freigeschaltet über das vorhandene `unlock()`; dazu wird aus `bomb/sound.ts` der `AudioContext` minimal exportiert
(`context()`), `src/client/heist/sound.ts` baut darauf auf.

| Klang | Synthese | Auslöser (nur öffentliche Daten) |
| --- | --- | --- |
| Herzschlag | zwei Sinus-Thumps 55/48 Hz, Tiefpass, Hüllkurve | Tempo 60→120 bpm aus Restzeit; +20 bpm während Alarm |
| Glas-Klicken | 3 Dreieck-Pings 2,4–3,2 kHz + kurzer Hochpass-Rauschburst | Ping `glas` |
| Laser-Brummen | Sägezahn 110 Hz → Tiefpass 400 Hz, Gain ∝ aktive Laser, leichtes LFO | dauerhaft während `heist` |
| Tür-Hydraulik | Rauschsweep (Bandpass 300→1200 Hz) + 80-Hz-Thud am Ende | Türzustand → `closing` |
| Sirene | zwei Oszillatoren 600↔900 Hz, 5 s | `alarm` |
| Sonar | Sinus 1200 Hz mit Feedback-Delay | jeder Ping |
| Festnahme / Flucht | absteigende Rechteck-Folge / aufsteigende Dreieck-Fanfare | `outcome` |

Handys spielen keine Töne (Lautsprecher am Sofa würden verraten, wer der Dieb ist). Vibration am Dieb-Handy aus.

### 3.3 Controller-Layouts (Handy, 390 × 844, reines HTML/CSS/SVG)

Gemeinsam: `Plan.tsx` zeichnet den Grundriss als SVG, **im Hochformat um 90° gedreht** (16 Kacheln Breite → ≈ 24 px
pro Kachel, Karte ≈ 576 px hoch). `touch-action: none`, `user-select: none`, `-webkit-tap-highlight-color: transparent`,
Kontextmenü unterdrückt, `100dvh`, `env(safe-area-inset-*)`, kein Zoom/Scroll. Alle Taps per `onPointerDown`
(+ `onClick` mit `e.detail === 0`). Bei `!available` sind alle Controls deaktiviert mit Statuszeile.

**Dieb (Blueprint, Anti-Spicken):**
- Hintergrund #04070d, Linien #15304a, Text max. 60 % Helligkeit, eigener Marker gedämpftes Cyan, keine grellen Farben.
  Kegel als dünne Umrisse, Laser als gestrichelte Linien.
- Oben: Timer, `2/3`, Ladungen, „FLUCHTWEG OFFEN“ dezent.
- Karte: Tipp = Route ersetzen, Langdruck (400 ms) = Wegpunkt anhängen, Tipp auf Vitrine = hin + knacken.
  Route als gepunktete Linie; Fangradius der Taps 1,5 Kacheln.
- Unten 2 × 3 große Buttons (≥ 64 px): *Schleichen/Sprinten*, *Stopp*, *Köder (2)*, *Störsender (1)*, *Abblenden*, Knack-Fortschritt.
- **Schnell-Abblenden:** Ein Tipp dunkelt alles auf ≈ 10 % ab und blendet den eigenen Marker aus; solange ein Finger auf
  der Karte liegt, erscheint er gedimmt („Spähen“). Zweiter Tipp hebt auf. Status merkt sich `localStorage`.
- Brief-Phase: Auswahl des Einstiegsschachts als große Kacheln auf der Karte.

**Sicherheit:**
- Gut lesbares Leitstand-Design (dunkelblau, Platzfarbe als Akzent), oben Tabs je Station (nur bei mehreren).
- Gemeinsame Karte mit Pings (Ringe mit Alterung), `exposed`-Marker, Türen, Kegeln, Wachen.
- *Scheinwerfer:* Chips S1/S2; Ziehen auf der Karte setzt den Zielwinkel (volatile ≤ 20 Hz), Ist- und Zielwinkel sichtbar.
- *Kameras:* Kamera antippen, dann Richtung tippen; Fokus-/Abklingring.
- *Türen:* Türen als 56-px-Kreise auf der Karte, Ring mit Restzeit, gesperrt mit Grund („Max. 2 Türen“, „Abkühlen 7 s“,
  „Würde Weg abschneiden“).
- *Laser:* drei große Segmente `A | B | Takt`, Vorwärm-Anzeige.
- *Wachen:* Wache wählen, Zielkachel tippen.
- Statusänderungen (`aria-live="polite"`), Toast bei Stationswechsel.

---

## 4. Integration und Meilensteine

### 4.1 Wiederverwendung

- `kit()`/`texture()` (`hunt/models.ts`), `candidate()` (`studio/Cast.ts`), `plush()`-Stil, `Avatar`/`Face`, Platzfarben aus
  `duel/Booths.tsx`, `unlock()`/`tone()` aus `bomb/sound.ts`, Muster aus `bomb.ts` (Takt, Pause, `online`), Hunt-Lifecycle.
- Keine Refaktorierung anderer Spiele. Nur zwei kleine, additive Änderungen: `context()`-Export in `bomb/sound.ts`
  und neuer `kind` + Event in Protokoll/Lobby/`main.tsx` (wie jedes Spiel laut Altlasten-Liste).
- Tests: `tests/heist-path.test.ts`, `tests/heist.test.ts`, `tests/heist-leak.test.ts`, `tests/heist-socket.test.ts`;
  Browserdurchlauf `scripts/heist-browser.mjs` nach Vorlage `bomb-browser.mjs`.

### 4.2 Meilensteine

**M1 – spielbar 1 gegen 1 bis 1 gegen 3**
- Server: `Heist` mit Phasen `setup → brief → heist → result → finished`, Klassik-Galerie, A*, Laufen/Sprinten/Knacken,
  Scheinwerfer (Drehrate, Lock, Ladungen), Türen mit allen Anti-Camping-Regeln, Pings `schritt/glas/sicht/sensor`,
  Siegbedingungen, Projektionen, Lobby-Integration, Pause bei Host/Dieb offline.
- Client: 3D-Diorama (Raum, Wände, Vitrinen mit Exponaten, Mondlicht, Scheinwerferkegel, Türen, Schächte, Ping-Silhouette,
  Live-Dieb im Kegel), HUD, 2D-Fallback, Dieb-Controller inkl. Abblenden, Sicherheit S1/S2/T.
- Tests: Pfad (Determinismus, keine Eckenschnitte), `clearLine`/`inCone` (Wand, Glas, Tür, Ecke), Regeln mit Mock-Timern
  (Lock → Ladung → Festnahme, Flucht, Timeout, Tür-Invarianten), **Leak-Grundtest** (siehe M4, ein Szenario), Socket-Ablauf.
- Abnahme: 1 Host + 2 Handys spielen eine Runde mit Flucht und eine mit Festnahme; 390 × 844 und 1280 × 720 geprüft.

**M2 – volle Werkzeugkiste und Ton**
- Laser (Gruppen, Takt, Vorwarnung, Alarm 5 s), Kameras (Schwenk, Fokus), Wachen (Pfad, Laterne, Kontakt, Betäubung),
  Köder-Ping und Störsender, Pings `laser/kontakt`, Alarm-Ticker, prozedurales Audio komplett.
- Tests: Laserkanten-Überquerung inkl. Diagonale, Takt-Wechsel nie A+B, Kontakt-Regeln, Köder-Schema identisch zu Sprint.

**M3 – Skalierung, zweite Karte, Rotation, Polish**
- Stationstabelle für 1–5 Sicherheit inkl. Tabs, Juwelen-Tresor, Rotation über Runden mit Serienpunkten, Zuschauer-Einrotation bei > 6,
  Alarm-Effekte (Shake, Warnleuchten, Vignette), Fokus-Zoom bei Festnahme/Flucht, Result-Leuchtspur.
- Tests: Verteilung für 1–5, Kartenvalidierung beider Karten, Rotation (jeder genau einmal Dieb).

**M4 – Robustheit und Anti-Cheat-Beweis**
- Disconnect-Umverteilung (8 s Frist, Rückkehr), Dieb-Pause mit Abbruch/90-s-Automatik, Team-Pause.
- Anti-Camping-Eigenschaftstests: zufällige Kommandofolgen (Seed) über tausende Ticks; nach jedem Tick gelten 1.7.1–1.7.6.
- **Anti-Cheat-Tests:**
  1. *Nichtinterferenz:* Zwei Simulationen mit identischen Sicherheits-/Host-Eingaben und **verschiedenen** Dieb-Routen,
     die beide keine Pings und keine Erfassung auslösen → Host- und Sicherheits-Views sind in **jedem Tick bytegleich**
     (`JSON.stringify`). Das beweist, dass weder Daten noch Update-Takt den Dieb verraten.
  2. *Wertsuche:* Fuzz-Simulation; in jedem Host-/Sicherheits-Payload darf keine exakte Dieb-Koordinate, kein Routenpunkt
     und kein Einstieg vorkommen, außer in Ticks mit `exposed` bzw. gerundet in Pings bzw. in `result.reveal`.
  3. *Schema:* Öffentliche Payloads (Host, Sicherheit **und Zuschauer**) enthalten nie die Schlüssel `self`, `route`, `entry`, `entries`, `ownDecoys`.
  4. *Socket:* Host-, Sicherheits- und Zuschauer-Sockets zeichnen alle `view`-Frames einer Runde auf; Prüfungen 2 und 3 auf den Frames.
  5. *Frequenz:* Dieb-Kommandos erzeugen keinen zusätzlichen Frame an andere Verbindungen.
- README: Spielregeln und tatsächlich ausgeführte Prüfungen.

---

## 5. Design-Entscheidungen (15.12.2026)

1. **Balance:** 3:00 min und 3 von 5 Exponaten sind fester Standard, nur am Server einstellbar. Nur die Ausweich-Ladungen
   skalieren mit der Teilnehmerzahl: 2 (2 Spieler), 3 (3–4), 4 (5–6).
2. **Pings:** auf die **genaue Kachel**. Sonar-Blitz und Silhouette an der Auslöse-Kachel sind aus Sofa-Entfernung am
   besten lesbar und machen den Köder wirksam; der Dieb behält durch Weiterlaufen Spielraum.
3. **Mehr als 6 Spieler:** Überzählige **schauen zu**, erhalten nur die öffentliche Projektion und rotieren mit Rotation
   in der Folgerunde hinein (1.9). Die Zuschauer-Payloads sind Teil der Anti-Cheat-Tests.

---

## 6. Umsetzungsnotizen Meilenstein 2 (15.12.2026)

Wo die Spec offen ließ, gilt für M2:

1. **Stationen:** Alle sechs (`S1 S2 K T L W`) sind aktiv, die Verteilungstabelle aus 1.8 gilt ohne M1-Filter.
2. **Laser-Takt:** Jede Gruppe ist 2,5 s scharf, dazwischen flackert die nächste 0,8 s ungefährlich (`live: "warm"`). Beim Wechsel auf ein festes Muster verlöscht die alte Gruppe sofort. Startmuster ist `Takt`.
3. **Laser-Ping:** Auf der Kachel der Kantenmitte (`laserMid`), nicht am Kreuzungspunkt. Das verrät den Laser, aber nicht die Stelle entlang des Strahls. Alarm: `alarm: { text, ticks }` (5 s), zusätzlich der Ticker. Laser kosten keine Tarnladung.
4. **Kamera-Schwenk:** Dreieckswelle über 16 s (8 s je Richtung), Drehrate hart auf 40°/s begrenzt, auch beim Fokus und bei der Rückkehr. Gestörte Kameras stehen still und verlieren den Fokus.
5. **Wachen:** `guards` enthält Kachel und stetige Position (`x`, `z`), Blickwinkel, `stunned` und, solange sie läuft, das Ziel. Eine Wache in einer schließenden Tür wird wie der Dieb auf die Vorgängerkachel zurückgesetzt.
6. **Köder:** Der Server läuft einen zufälligen A*-Weg im gewählten Raum ab und pingt jede 3. Kachel (Ticks +10, +19, +29 nach dem Befehl, das entspricht 3,2 Kacheln/s). Ping-IDs kommen aus demselben Zähler wie echte Pings. Nur der Dieb erhält `decoys`, `jams` und `ownDecoys`.
7. **Störsender-Ziele:** `K1`, `K2`, `L1`–`L4` (Laser-IDs der Karte). Ein bereits gestörtes Ziel wird ignoriert, ohne den Störsender zu verbrauchen.
8. **Audio:** `bomb/sound.ts` exportiert zusätzlich `context()` und `release()`. Die Tarnladungen steuern die Herzschlag-Stärke, die Nähe zum Licht fließt bewusst nicht ein (2.6.6).

---

## 7. Umsetzungsnotizen Meilenstein 3 (16.12.2026)

Wo die Spec offen ließ, gilt für M3:

1. **Karten:** `mapKeys` = `galerie`, `tresor`. Die Wahl liegt im Setup beim Host (Befehl `map`) und setzt Einstiege, Wachen, Laser, Türen und Beute zurück (`prepare()`). Der Juwelen-Tresor (24 × 16) hat **eine** Kamera (K1) statt zwei als Lesart von „weniger Kameras“, sechs Laser (L1–L6, Gruppen A/B), sechs Türen, drei Ausgänge, fünf Vitrinen, zwei Scheinwerfer und zwei Wachen. Räume: Nord-, Süd-, West-, Ostgang, Gemäldekabinett, Tresorraum, Statuenkammer; jeder Raum hat mindestens zwei Zugänge, damit sich keine Falle ergibt. Der A*-Test erreicht von beiden Einstiegen aus alle Vitrinen und Ausgänge.
2. **Rotation:** Standard ist seit dem 24.12.2026 **aus** (`setup.rotation`, vorher in der Lobby an). Reine Funktionen in `src/server/heistRotation.ts` (`planRound`, `pendingThieves`): Der nächste Dieb ist der online anwesende Spieler, der noch nicht Dieb war und am längsten wartet, bei Gleichstand der kleinere Platz. Rückt ein Zuschauer als Dieb ein, setzt der kleinste Platz der bisherigen Diebe aus. Freie Plätze füllen die am längsten wartenden Zuschauer, übrige Zuschauer ersetzen frühere Diebe, aber nur solche, die nicht selbst schon Dieb waren.
3. **Serie:** Eine `Heist`-Instanz hält Serienpunkte (`pool`), bisherige Diebe, Wartezeit und die Punkte der letzten Runde. Neue Befehle: `next` (Host, nur in `result` mit `ready`) und `end`. Öffentliche Felder: `board`, `ready`, `timeLeft`, `next`, `setup.rotation`, `watchers`. Nach 7 s Auswertung wartet die Serie auf den Host (`ready`), ohne Rotation endet sie mit `finished`. `leavable()` erlaubt dem Host aus der Auswertung heraus zurück zur Lobby.
4. **Zuschauer:** Exakt die Host-Projektion mit `role: "spectator"`. Nachzügler werden im Setup in freie Plätze einsortiert, sonst Zuschauer (`sync()`).
5. **Darstellung:** `TV` wird mit `id:round:map` neu aufgebaut, wodurch die Szene über `disposeScene()` freigegeben wird. Ein `.hud-curtain` blendet beim Wechsel ein. Die Themen liegen in `themes[map]` (Galerie: Marmor und Mondlicht, Tresor: Stahlplatten, Türkis, Goldbänder und Tresorwände). Fokuszoom nur bei `caught` und `escaped` (1,2 s hinein, 1,6 s halten, 1,2 s hinaus), während des Spiels bleibt das ganze Museum im Bild. Alarm: gedämpftes Wackeln (0,25 s), Hemi-Blitz und Nebeltönung, bei `prefers-reduced-motion` ohne Bewegung.

---

## 8. Umsetzungsnotizen Meilenstein 4 (17.12.2026)

1. **Übergabefrist:** Die 8 s sind eine echte Zeitfrist und zählen auch während einer Pause (Dieb, Team, Host). Eine Umverteilung in der Pause wird sofort gesendet. In der Auflösung wird nicht mehr umverteilt.
2. **Störsender und Fokus:** Ein durch Störsender beendeter Kamera-Fokus startet die 10-s-Abklingzeit; sie läuft während der Störung weiter (1.7.8).
3. **Erreichbarkeit (1.7.4):** Der Server ist strenger als die Spec und verlangt, dass jede Zusammenhangskomponente **alle** Ausgänge und vollen Vitrinen erreicht.
4. **Abbruch und Rotation:** Eine abgebrochene Runde zählt als Diebes-Runde der betroffenen Person; sie ist in der Serie nicht noch einmal dran.
5. **Tests:** `tests/heist-camping.test.ts` (Eigenschaften), `tests/heist-leak.test.ts` (Anti-Cheat 1–5), `tests/heist-robust.test.ts` (Abbrüche). Das Schema öffentlicher Payloads ist dort als Whitelist festgehalten: Neue Felder müssen bewusst eingetragen werden.
