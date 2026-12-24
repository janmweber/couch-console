# Luigi's Ghost Mansion – technische Spec (3D, asymmetrisch 1 gegen alle)

Stand: 18.12.2026 · Status: freigegeben für Meilenstein 1 (Design-Entscheidungen in Kapitel 5).

„Luigi's Ghost Mansion“ ist ein eigenständiges Partyspiel im Genre der asymmetrischen Licht-gegen-Geist-Jagd: Ein unsichtbarer
Geist gegen ein Team mit Taschenlampen. Grundrisse, Figuren, Optik, Klänge und Zahlenwerte sind
eigene Entwürfe für `couch-console`. Den heutigen Anzeigenamen trägt das Spiel seit dem 24.12.2026 (vorher „Spukvilla“).

Grundlage sind `AGENTS.md`, `CLAUDE.md` und die vorhandenen Spiele, vor allem der Museums-Einbruch
(`docs/museum-heist-3d-spec.md`, `src/server/heist*.ts`) und die Kneipe (`src/client/tavern/`).

| Konvention | Vorbild im Repo |
| --- | --- |
| Spielklasse mit `id`, `phase`, `view(seat)`, `notify()`, `online(seat)` | `src/server/heist.ts` |
| Geheimer Zustand nur in `#secret`, Projektionen in einer Datei | `src/server/heistView.ts` |
| Sichtlinien `clearLine`, Kegeltest `inCone`, Kegelpolygon `fan`, `angleDiff` | `src/shared/heist.ts` |
| Rollen-Rotation mit Zuschauern (> 6) | `planRound`/`pendingThieves` in `src/server/heistRotation.ts` |
| Fester Takt mit Pause bei Host offline | `Heist.step()` |
| Volatile Stick-Eingabe | Hunt `steer` (`src/client/hunt/HuntGame.tsx`, `lobby.ts`) |
| Zufallsquelle mit Seed für Tests | `src/server/tavern/rng.ts` (`cryptoRng`, `seeded`) |
| 3D-Lifecycle, Fallback, Freigabe | `src/client/three/useScene.ts`, `loop.ts`, `dispose.ts`, `anchors.ts` |
| Prozedurale Geometrie, gebatcht | `kit()` in `src/client/hunt/models.ts` |
| Stehende 3D-Figuren | `candidate(k, character, 0, true)` in `src/client/studio/Cast.ts` (wie `burglar()` im Heist) |
| Web-Audio nach Host-Klick | `unlock()`/`context()`/`release()` in `src/client/bomb/sound.ts`, Mixer-Muster `heist/sound.ts` |
| Leak-Beweis, Schema-Whitelist | `tests/heist-leak.test.ts` |
| Browserdurchlauf mit WebGL-Freigabe | `scripts/heist-browser.mjs` (`window.__couch3d`) |

Interner Spielname: `kind: "ghost-mansion"`. Dateien, Raumfeld, View-Feld und Events heißen kurz **`mansion`**.
Anzeigename: **„Luigi's Ghost Mansion“**.

---

## 1. Regelwerk

### 1.1 Überblick

- 2–6 Teilnehmer. Genau einer ist der **Geist**, alle anderen (1–5) sind **Geisterjäger**.
- Eine Runde („Spuknacht“) dauert **3:30 min** als Einzelrunde bzw. **2:30 min**, sobald Rotation aktiv ist
  (am Server auch 2:00 / 2:30 / 3:30 fest wählbar, siehe 1.2). Standard ist die Einzelrunde.
- **Jäger gewinnen**, wenn die **Geisterkraft** (HP) auf 0 sinkt („Geist gebannt“).
- **Geist gewinnt**, wenn alle aktiven Jäger gleichzeitig ohnmächtig sind („Alle erschreckt“) oder die Zeit abläuft
  („Nacht überstanden“).
- Der Geist ist am TV unsichtbar. Sichtbar wird er nur im Lichtkegel, beim Blitz, beim Erschrecken und als
  Spur beim Sprinten oder Spiegelgleiten.
- Bei mehr als 6 Online-Spielern spielen 6 mit, die übrigen schauen zu (wie Heist 1.9).

### 1.2 Phasen

| Phase | Dauer | Inhalt |
| --- | --- | --- |
| `setup` | offen | Host wählt am TV: Geist (Tipp auf Spieler oder „Zufall“), Grundriss, Zuschauer bei > 6. Button „Spuk beginnen“. Dauer und Rotation haben seit dem 24.12.2026 keinen Knopf mehr, die Befehle nimmt der Server weiterhin an. |
| `brief` | 8 s | TV zeigt Grundriss, Startplätze der Jäger, Rollen-Leiste, kurze Regel-Erinnerung. Der Geist wählt **geheim** eine von 4 Startecken (`G`), ohne Wahl zufällig. |
| `hunt` | Timer | Eigentliches Spiel, Server-Takt **50 ms** (20 Hz). |
| `result` | 7 s | Auflösung: Geist voll sichtbar an seiner letzten Position, Weg der Runde als Leuchtspur (`reveal`, erst **jetzt** öffentlich). Punkte. |
| `finished` | – | Endstand der Serie, Revanche oder Lobby. |

Mit Rotation folgt nach `result` die nächste Runde mit neuem Geist (Host bestätigt mit „Nächste Runde“), bis jeder
Spieler der Serie einmal Geist war. Ohne Rotation endet die Serie nach einer Runde.

**Rundendauer:** Solange der Host die Dauer nicht selbst gewählt hat (`setup.manual === false`), folgt sie der Rotation:
Rotation an → **2:30**, Rotation aus → **3:30**. Wählt der Host eine Dauer (2:00 / 2:30 / 3:30), gilt sie fest
(`manual: true`) und bleibt auch beim Umschalten der Rotation und bei der Revanche erhalten. Rotation ist wie beim
Heist seit dem 24.12.2026 standardmäßig **aus**, eine neue Partie ist also eine Nacht von 3:30. Alles bleibt **eine** Spielinstanz
mit `round`; Revanche = `start(id, "ghost-mansion")` → neue Instanz, Punkte 0.

### 1.3 Raster, Maßstab, Bewegung

- Kachel = 1 m, Karte 24 × 16. Weltkoordinaten `x` (Ost), `z` (Süd), Blickwinkel `yaw` = `atan2(dz, dx)`.
- Bewegung ist **stufenlos** (nicht kachelweise): Kreis gegen Kachel-Rechtecke, achsengetrennt, Teilschritte ≤ 0,2 m
  (kein Durchtunneln). An Wänden gleitet man entlang.
- Figuren kollidieren **nicht miteinander**. Jäger können also keine Tür für den Geist versperren, und der Geist
  verrät sich nie durch einen Zusammenstoß.

| Kachel | Zeichen | Jäger | Geist | Licht |
| --- | --- | --- | --- | --- |
| Boden | `.` `H` `G` `B` | begehbar | begehbar | durchlässig |
| Wand | `#` | fest | fest | blockiert |
| Säule, Büste, Regalkopf | `o` | fest | fest | blockiert |
| Niedriges Möbel (Tisch, Sofa, Flügel) | `t` | fest | **schwebt darüber** | durchlässig |
| Spiegel (dünne Wand) | `:` | fest | fest, nur per *Spiegelgleiten* (M3) | blockiert |

### 1.4 Jäger

| Größe | Wert |
| --- | --- |
| Radius | 0,32 m |
| Laufen | 2,6 m/s, mit eingeschalteter Lampe **2,3 m/s** |
| Drehen | Blickrichtung folgt dem Stick mit höchstens **360°/s** |
| Zielen ohne Laufen | Stick-Auslenkung 0,12–0,45 dreht nur, ab 0,45 läuft die Figur mit voller Geschwindigkeit |
| Lichtkegel | Reichweite **6,0 m**, halber Öffnungswinkel **20°** (40° gesamt), Ursprung Figurmitte |
| Nahlicht | 1,2 m Kreis um jeden aktiven Jäger, **nur Optik**: kein Schaden, macht nicht sichtbar |
| Startschutz | 3 s nach Rundenbeginn nicht erschreckbar |

**Akku** (0–100 %, öffentlich als ganze Prozent):

| Regel | Wert |
| --- | --- |
| Verbrauch bei eingeschalteter Lampe | 5 %/s (voll → leer in 20 s Dauerleuchten) |
| Not-Aufladen bei ausgeschalteter Lampe | 1,5 %/s, nur bis **30 %** |
| Schwach (< 15 %) | Lampe flackert: in 2 von 8 Ticks aus (deterministisch aus `tick`), in Aus-Ticks kein Schaden und keine Sichtbarkeit |
| Leer (0 %) | Lampe geht aus und lässt sich erst ab 5 % wieder einschalten |
| Batterie-Pack | +60 %, höchstens 100 %; Aufsammeln bei Abstand ≤ 0,6 m zur Kachelmitte |

**Batterie-Packs:** Jede Karte hat 6 Spawnpunkte (`B`). Es liegen höchstens `packs(h)` Packs gleichzeitig aus
(Tabelle 1.8). Fehlt eins, erscheint nach `respawn(h)` Sekunden ein neues auf einem freien Spawnpunkt, der mindestens
3 m von jedem Jäger entfernt ist (Zufall per `rng`). Packs sind öffentlich sichtbar und damit ein Köder für den Geist.
Der Geist kann Packs weder nehmen noch verschieben.

### 1.5 Geist

| Größe | Wert |
| --- | --- |
| Radius | 0,3 m |
| Schweben | **2,9 m/s** (skaliert, Tabelle 1.8) |
| Im Licht | 1 Kegel: ×0,8 · ab 2 Kegeln: ×0,6 (Verlangsamung gilt ab dem Folgetick) |
| Sprint (*Ektoplasma-Schub*) | 4,8 m/s für **1,0 s**, Abklingzeit **7 s**; im Sprint wirkt nur die halbe Licht-Verlangsamung |
| Sprint-Spur | alle 0,25 s ein Ektoplasma-Fleck an der Position (auf 0,5 m gerundet), 1,5 s sichtbar |
| Geisterkraft | nach Jägerzahl (Tabelle 1.8), keine Regeneration |
| Spiegelgleiten (M3, nur Karte 2) | Bewegt sich der Geist mit Abklingzeit 0 auf einen Spiegel zu (Stick ≤ 35° zur Spiegelnormalen), gleitet er in **0,6 s** auf die Kachel hinter dem Spiegel. Abklingzeit **10 s**. Ist die Zielkachel blockiert, passiert nichts. Während des Gleitens sind Sprint und Schreck gesperrt, und das Gleiten bricht einen laufenden Sprint ab. Öffentlich: nur „Spiegel flimmert“ (Ereignis `spiegel` mit `col`,`row` des Spiegels) – nie die Geistposition. |
| Licht-Flackern (M3) | Alle Lampen gehen **1,5 s** aus (kein Schaden, keine Sichtbarkeit, kein Wiederbeleben). **2×** pro Runde, Abklingzeit 35 s. Während des Flackerns steht auch der Akku still (kein Verbrauch, keine Not-Aufladung) und der Lampenzustand lautet `flicker`. Öffentlich: Banner „DIE LICHTER FLACKERN!“ und Ereignis `flackern`, kein Positionshinweis. |

### 1.6 Licht, Schaden, Sichtbarkeit

**Treffer:** Pro Tick testet der Server für jede *aktive* Lampe (eingeschaltet, kein Flacker-Aus-Tick, kein
globales Flackern, Jäger online und nicht ohnmächtig) den **Mittelpunkt** des Geists mit
`inCone(beam, gx, gz, solid, 6.0, 20°)`. Wie im Heist zählt genau das, was am TV als Kegel gezeichnet ist.

**Schaden pro Sekunde** bei `k` gleichzeitigen Kegeln (Teamwork-Bonus):

```
dps(k) = 10 · k · (1 + 0,25 · (k − 1))     →  k=1: 10 · k=2: 25 · k=3: 45 · k=4: 70 · k=5: 100
```

Pro Tick wird `dps/20` abgezogen; jeder beteiligte Jäger bekommt den Anteil `dps/(20·k)` als Treffer-Schaden gutgeschrieben
(für Punkte).

**Sichtbarkeit des Geists am TV** (`ghost` im öffentlichen Payload) genau in diesen Ticks:

| Grund (`why`) | Dauer |
| --- | --- |
| `licht` | solange `k ≥ 1` |
| `blitz` | während des Blitzes (0,5 s) |
| `schreck` | Ausholen (0,5 s) und 0,4 s danach |

Sprint-Spur und Spiegel-Flimmern liefern **keine** `ghost`-Position, nur ihr eigenes Ereignis (1.9).

**Gewitter:** Der nächste Blitz fällt nach zufällig **12–18 s** (`rng.int(121) + 240` Ticks), der erste ebenfalls
12–18 s nach Rundenbeginn. Ein Blitz dauert **0,5 s** (10 Ticks) und macht den Geist sichtbar (`why: "blitz"`), richtet aber
keinen Schaden an. Nur das Handy des Geists kennt den Countdown bis zum nächsten Blitz.

### 1.7 Erschrecken, Ohnmacht, Wiederbeleben

**Erschrecken** (Button am Geist-Handy):

1. Voraussetzungen: Abklingzeit 0; der Geist ist in diesem Tick **nicht im Licht**; ein Jäger mit Abstand ≤ **1,3 m**,
   freier Sichtlinie (`clearLine`), Zustand `aktiv`, online, ohne Schutz. Ohne explizites Ziel nimmt der Server den nächsten.
2. **Ausholen 0,5 s:** Der Geist steht still und ist sichtbar (`why: "schreck"`), `scare: { target, ticks }` ist öffentlich,
   das Handy des Ziels vibriert stark. Gegenwehr: Erfasst in dieser Zeit irgendein Kegel den Geist, **bricht der Schreck ab**
   (Abklingzeit startet trotzdem, Schaden normal).
3. Am Ende muss das Ziel noch ≤ **1,8 m** entfernt sein (Weglaufen ist möglich). Treffer → Ziel im **Schock 0,8 s**
   (steht still, Lampe aus), danach **ohnmächtig**. Fehlschlag → nichts passiert.
4. Abklingzeit **3 s** nach jedem Versuch.

**Ohnmacht:** Figur liegt, kann sich nicht bewegen, Lampe aus, Akku bleibt erhalten. Am Handy erscheint **„Hilfe!“**:
öffentliches Signal (pulsierender Ring über der Figur am TV und Ruf-Ton), 2 s sichtbar, Abklingzeit 3 s.

**Wiederbeleben:** Erfasst eine aktive Lampe eines anderen Jägers den Mittelpunkt des Ohnmächtigen (`inCone`), steigt der
Revive-Ring: +2 Punkte pro Tick bei einer Lampe, +3 bei mindestens zwei, ohne Licht −4 pro Tick (nicht unter 0).
Bei 100 (eine Lampe: **2,5 s**) steht der Jäger auf, Akku = max(Akku, 40 %), **2,5 s Schutz** vor Erschrecken.

**Solo-Jäger (2 Spieler, 1 gegen 1):** Mit nur einem Jäger würde der erste Schreck die Runde beenden. Deshalb hat ein
einzelner Jäger **3 Mut-Herzen**:

1. Ein erfolgreicher Schreck kostet 1 Herz. Danach folgen Schock (0,8 s) und eine kurze **Betäubung von 2 s** (liegt, Lampe aus,
   kein Hilfe-Button nötig, Countdown am Handy).
2. Danach steht der Jäger **von selbst** auf, mit Akku = max(Akku, 40 %) und **2,5 s Schutz** vor Erschrecken.
3. Gegen Ketten-Schrecks bekommt der Geist nach einem Solo-Treffer **6 s** Schreck-Abklingzeit statt 3 s. Sie läuft also noch
   1,5 s über das Ende des Schutzes hinaus (0,8 s + 2 s + 2,5 s = 5,3 s).
4. Beim letzten Herz (0) gewinnt der Geist sofort (`erschreckt`).

Ab 2 Jägern (3+ Spieler) gibt es keine Herzen und kein Selbst-Aufstehen; es gilt Ohnmacht + Wiederbeleben wie oben.

### 1.8 Skalierung (h = Zahl der Jäger dieser Runde)

| h | Spieler | Geisterkraft | Geist-Tempo | Packs gleichzeitig | Respawn |
| --- | --- | --- | --- | --- | --- |
| 1 | 2 | 52 | 2,7 m/s | 2 | 8 s |
| 2 | 3 | 54 | 2,8 m/s | 3 | 8 s |
| 3 | 4 | 125 | 3,0 m/s | 3 | 10 s |
| 4 | 5 | 250 | 3,1 m/s | 3 | 10 s |
| 5 | 6 | 420 | 3,2 m/s | 4 | 11 s |

Begründung: Mehr Jäger bedeuten mehr gleichzeitige Kegel (der Schaden steigt überproportional) und mehr Augen. Deshalb
wachsen Geisterkraft und Tempo, und die Packs werden knapper. **Stand M3:** Die Werte sind mit der Bot-Simulation
(`tests/mansion-sim.test.ts`, 60 Seeds × 2 Karten × 2–6 Spieler) justiert. Jäger-Siegquote Villa / Bibliothek:
2 Spieler 47 / 47 %, 3: 47 / 35 %, 4: 58 / 47 %, 5: 65 / 35 %, 6: 72 / 43 % (Mittel beider Karten 41–58 %). Der Test
verlangt je Karte 25–80 % und im Mittel 38–62 %; die Bots sind einfacher als Menschen, die Tabelle bleibt daher Startwert
für die Abnahme mit echten Handys. Bei 4–6 Spielern wirkt die hohe Geisterkraft nur zusammen mit der Teamwork-Formel (1.6):
Erst mehrere Kegel zugleich machen den Geist verwundbar.

### 1.9 Näherungs-Warnung (Herzschlag)

Jeder Jäger (auch ohnmächtig, nicht offline) erhält pro Tick **nur seinen eigenen** Wert

```
proximity = quantize( clamp((5,0 − d) / 4,0, 0, 1) )   mit d = Luftlinie Jäger–Geist (Wände egal)
quantize(p) = round(p · 8) / 8                          → 9 Stufen 0, 0,125 … 1
```

Die Quantisierung begrenzt, wie genau sich der Geist aus mehreren Handys triangulieren lässt; das gemeinsame Absprechen
der Jäger ist gewollt. Handy: Herzschlag-Periode `1,2 s − 0,85 s · proximity` (1,2 s … 0,35 s), ab `proximity > 0`.

### 1.10 Siegbedingungen und Punkte

Prüfung am Tick-Ende in dieser Reihenfolge:

1. `hp ≤ 0` → **`gebannt`** (Jäger gewinnen).
2. Mindestens ein Jäger online **und** alle Online-Jäger ohnmächtig (bzw. Solo: 0 Herzen) → **`erschreckt`** (Geist).
3. Timer 0 → **`ueberstanden`** (Geist).
4. Host bricht ab (z. B. Geist dauerhaft offline) → **`aborted`**, keine Punkte.

Punkte der Serie: Geist +1 je erfolgreichem Schreck, +3 bei `erschreckt`, +2 bei `ueberstanden`. Jäger +1 je
20 HP eigenem Treffer-Schaden (abgerundet am Rundenende), +1 je Wiederbelebung, +2 bei `gebannt` (jeder Jäger der Runde,
auch ohnmächtige). Gewertet wird nur, wer zu Rundenbeginn Teilnehmer war.

### 1.11 Grundrisse (`src/shared/mansionMaps.ts`, öffentlich)

Beide Karten sind **links-rechts-spiegelsymmetrisch** (Spalte `c` ↔ `23 − c`). Jeder Raum hat mindestens zwei Zugänge, der
Raumgraph hat **keine Brücke** (jede Verbindung liegt auf einem Rundkurs). Weil Jäger den Geist nicht blockieren können,
gibt es keine Falle. `H` = Jäger-Start (6, nach Sitzreihenfolge), `G` = Geist-Startecke (4), `B` = Batterie-Spawn (6).

**Villa Mondschein** (`villa`, M1): drei Zimmer oben, Ahnengalerie in der Mitte, drei Zimmer unten, Rundkurse über die
Querflure in Zeile 3 und 11.

```
   0         1         2
   012345678901234567890123
00 ########################
01 #G.....#........#.....G#
02 #.tt...#..tttt..#...tt.#
03 #......................#
04 #..B...#..o..o..#...B..#
05 #......#........#......#
06 ###.#######..#######.###
07 #B.......H.HH.H.......B#
08 #....o....H..H....o....#
09 ###.#######..#######.###
10 #......#........#......#
11 #......................#
12 #..B...#..o..o..#...B..#
13 #.tt...#........#...tt.#
14 #G.....#..tttt..#.....G#
15 ########################
```

Räume: Bibliothek (1,1–6,5), Speisesaal (8,1–15,5, lange Tafel), Salon (17,1–22,5), Ahnengalerie (1,7–22,8, Säulen),
Musikzimmer (1,10–6,14, Flügel), Wintergarten (8,10–15,14), Kaminzimmer (17,10–22,14). Möbel `t` sind Inseln, um die
der Geist abkürzen kann.

**Spiegel-Bibliothek** (`bibliothek`, M3): Rotunde in der Mitte, Regal-Flügel links und rechts, Galerien oben und unten,
sechs Spiegel `:` als Abkürzungen nur für den Geist.

```
   0         1         2
   012345678901234567890123
00 ########################
01 #G....#..........#....G#
02 #..B..:...o..o...:..B..#
03 #......................#
04 ##.########..########.##
05 #......#........#......#
06 #.###..:..o..o..:..###.#
07 #...B..#.H.HH.H.#..B...#
08 #......................#
09 #.###..#..o..o..#..###.#
10 #......#...HH...#......#
11 ##.########..########.##
12 #......................#
13 #..B..:...o..o...:..B..#
14 #G....#..........#....G#
15 ########################
```

Räume: Leseecke West (1,1–5,3), Nordgalerie (7,1–16,3), Leseecke Ost (18,1–22,3), Westflügel (1,5–6,10, Regale),
Rotunde (8,5–15,10, Büsten), Ostflügel (17,5–22,10), Kartenzimmer (1,12–5,14), Südgalerie (7,12–16,14), Archiv (18,12–22,14).

Kartenvalidierung (`tests/mansion-maps.test.ts`): Maße 24 × 16, Rand komplett `#`, Spiegelsymmetrie (Zeichen gleich, `G/H/B`
gleichwertig zu `.`), genau 6 `H`, 4 `G`, 6 `B`, alle `H`/`G`/`B` auf Jäger-begehbarem Boden, Jäger-Erreichbarkeit aller
Bodenkacheln von jedem `H`, jeder Raum ≥ 2 Jäger-Zugänge, **kein Brücken-Übergang** im Raumgraphen (Tarjan),
Abstand jedes `G` zu jedem `H` ≥ 8 m, Türbreite ≥ 1 Kachel (Durchmesser 0,64 m passt), kein Spiegel mit blockierter
Zielkachel.

---

## 2. Server-autoritative Simulation

### 2.1 Dateien

| Datei | Inhalt |
| --- | --- |
| `src/shared/mansion.ts` | Typen (Views, Kommandos, Ereignisse), Konstanten aus Kapitel 1, `scale(h)`, `grid()`, `solidFor(role)`, `opaque()`, `beamOf(hunter)`, `quantize()`. Importiert `clearLine`, `inCone`, `fan`, `angleDiff` aus `./heist.ts` (keine Kopie, keine Umbauten am Heist). Nur erasable TS. |
| `src/shared/mansionMaps.ts` | Beide Grundrisse als ASCII plus Raumliste und Themen-Schlüssel. |
| `src/server/mansionPhysics.ts` | Reine Funktionen: `move(x, z, dx, dz, radius, solid)` (Kreis gegen Kacheln, Teilschritte), `turn(yaw, target, maxStep)`. Unit-testbar. |
| `src/server/mansion.ts` | Klasse `Mansion`: Zustandsautomat, Takt, Regeln. Geist-Zustand ausschließlich in `#secret`. |
| `src/server/mansionView.ts` | Einzige Stelle für Projektionen: `projectPublic`, `projectHunter`, `projectGhost`. |

Rotation: `planRound`/`pendingThieves` aus `src/server/heistRotation.ts` unverändert wiederverwenden (`thief` = Geist).
Zufall über ein injiziertes `Rng` nach Muster `src/server/tavern/rng.ts` (Standard `cryptoRng`, Tests `seeded`).

### 2.2 Konstanten (Auszug `src/shared/mansion.ts`)

```ts
export const tps = 20;                                  // 50-ms-Takt
export const hunterRules = { radius: 0.32, walk: 2.6, walkLit: 2.3, turn: (2 * Math.PI) / tps,
  aimOnly: 0.45, dead: 0.12, startShield: 3 * tps };
export const lamp = { range: 6, half: (20 * Math.PI) / 180, drain: 5 / tps, recharge: 1.5 / tps,
  rechargeCap: 30, low: 15, relight: 5, pack: 60, pickup: 0.6, near: 1.2, rays: 32 };
export const ghostRules = { radius: 0.3, lit1: 0.8, lit2: 0.6, sprint: 4.8, sprintTicks: 20,
  sprintCool: 7 * tps, trailEvery: 5, trailTicks: 30 };
export const scareRules = { reach: 1.3, hold: 1.8, windup: 10, shock: 16, after: 8, cool: 3 * tps };
export const reviveRules = { one: 2, many: 3, decay: 4, full: 100, battery: 40, shield: 50 };
export const helpRules = { show: 2 * tps, cool: 3 * tps };
export const storm = { min: 12 * tps, max: 18 * tps, flash: 10 };
export const mirrorRules = { ticks: 12, cool: 10 * tps, cone: (35 * Math.PI) / 180 };      // M3
export const flickerRules = { ticks: 30, cool: 35 * tps, charges: 2 };                     // M3
export const solo = { hearts: 3, stun: 2 * tps, battery: 40, shield: 50, scareCool: 6 * tps };
export const near = { full: 1, zero: 5, steps: 8 };
export const durations = [120, 150, 210] as const;
export const defaultSeconds = (rotation: boolean) => (rotation ? 150 : 210);   // gilt solange !setup.manual
export const briefTicks = 8 * tps, resultTicks = 7 * tps, eventTicks = 3 * tps, maxEvents = 24;
export const staleTicks = 8;                            // Stick ohne Update > 0,4 s → Stillstand
export const ghostOfflineTicks = 90 * tps;
export function scale(h: number) { /* Tabelle 1.8 */ }
```

### 2.3 Takt und Reihenfolge

Ein `setInterval(50 ms).unref()` mit Nachhol-Schleife über `performance.now()` (wie Heist). Interne Zeit ist der
Tick-Zähler, alle Dauern stehen in Ticks. Pro Tick:

1. **Verbindung/Pause** (2.8). Pausiert → nur bei Zustandswechsel `notify()`, sonst Ende.
2. **Eingaben übernehmen:** letzter Stick je Sitz; älter als `staleTicks` → (0, 0). Lampen-Schalter, Hilfe, Geist-Aktionen
   aus der Warteschlange (je Sitz höchstens eine Aktion pro Tick).
3. **Jäger:** drehen (Rate), laufen (`move`, Jäger-Solid), Schock/Ohnmacht/Offline ausgenommen. Solo-Aufstehen.
4. **Akku:** Verbrauch, Not-Aufladen, Flackern, Leer.
5. **Geist:** Spiegelgleiten fortsetzen oder starten; sonst Geschwindigkeit = Basis × Licht-Faktor (Vortick) bzw. Sprint;
   `move` mit Geist-Solid; Sprint-Spur.
6. **Packs:** Aufsammeln, Respawn-Zähler, neue Packs.
7. **Gewitter:** Countdown, Blitz.
8. **Licht:** aktive Lampen bestimmen; Kegeltest Geist (`k`), Kegeltest ohnmächtige Jäger (Revive).
9. **Schaden** `dps(k)`, Treffer-Gutschrift, Ereignis `treffer` beim Übergang 0 → k ≥ 1.
10. **Erschrecken:** Ausholen fortsetzen/abbrechen/auflösen, Schock → Ohnmacht.
11. **Wiederbeleben:** Ring-Fortschritt, Aufstehen.
12. **Sichtbarkeit** bestimmen (1.6), `proximity` je Jäger (1.9), Spur für `reveal` (alle 10 Ticks ein Punkt).
13. **Siegbedingungen** (1.10), Timer.
14. Ereignisse/Banner altern, **ein** `notify()`.

### 2.4 Kollision (`mansionPhysics.ts`)

```
move(x, z, dx, dz, r, solid):
  n = ceil(max(|dx|, |dz|) / 0.2)
  wiederhole n-mal:
    x += dx/n;  für jede feste Kachel im 3×3-Umfeld: nächster Rechteckpunkt q; |p − q| < r → x auf Rechteckkante ± r
    z += dz/n;  dasselbe nur für z
  return { x, z }
```

- Jäger-Solid: `# o : t`; Geist-Solid: `# o :` (während des Spiegelgleitens keine Kollision, lineare Interpolation).
- Kartenrand ist immer Wand. Startpositionen liegen auf Kachelmitten.
- Tests: kein Durchtunneln bei 5 m/s Sprint, Gleiten an Wand und Ecke, Türen genau 1 Kachel breit passierbar.

### 2.5 Licht-Raycasting (gemeinsam Server/TV/Handy)

```
opaque(grid):            '#', 'o', ':' undurchsichtig; 't' und Boden durchlässig
beamOf(h):               { x: h.x, z: h.z, angle: h.yaw }
lit(h, px, pz):          inCone(beamOf(h), px, pz, opaque, lamp.range, lamp.half)   // aus src/shared/heist.ts
cone(h):                 fan(beamOf(h), opaque, lamp.rays, lamp.range, lamp.half)   // Polygon fürs Rendern
```

- Getestet wird der **Mittelpunkt** (Geist, ohnmächtiger Jäger). Am TV ist der Kegel exakt das `fan()`-Polygon derselben
  Sichtlinienfunktion: Was man sieht, zählt.
- `clearLine` (Amanatides-Woo, konservative Ecken) blockiert Strahlen an Wänden, Säulen und Spiegeln, lässt sie über Möbel.
- Kosten pro Tick: ≤ 5 Kegeltests auf den Geist + ≤ 20 Revive-Tests, je ein `clearLine` ≤ 12 Zellen → vernachlässigbar.
- Tests: Wand, Säule, Spiegel, Möbel, Ecke exakt, Winkelgrenze, Reichweite.

### 2.6 Zero-Leak-Garantie (State-Splitting)

**Geheim** (nur Geist-Handy): exakte Position und Blickrichtung, Startecke, Sprint-/Schreck-/Spiegel-/Flacker-Abklingzeiten,
Licht-Faktor, `canScare`, Countdown zum nächsten Blitz, gesamter Weg bis zur Auflösung.

**Öffentlich** (Host, Zuschauer, Geist): Karte, Jäger (Position, Blick, Lampe, Akku, Zustand, Revive, Schutz, Herzen, Hilfe,
online), Packs, Geisterkraft, Timer, Blitz läuft, globales Flackern, Ereignisse, Banner, Mitglieder, Punkte, Setup, sowie
`ghost` **nur** in Ticks mit Sichtbarkeit nach 1.6. Jäger erhalten davon eine schlanke Teilmenge (2.7) plus **ihren eigenen**
`proximity`-Wert.

Regeln (Tests in M4 beweisen sie):

1. **Whitelist statt Spread:** `facts()` in `mansionView.ts` baut das öffentliche Objekt Feld für Feld. `projectPublic` und
   `projectHunter` bekommen den `#secret`-Zustand nicht. `ghost` wird aus einem eigenen, öffentlichen Feld `seen` gebildet,
   das `Mansion` nur in Sichtbarkeits-Ticks setzt und sonst auf `undefined` zurücksetzt (Schlüssel fehlt dann im JSON).
2. **Taktgleiche Updates:** Während `brief` und `hunt` gibt es genau **ein** `notify()` pro Tick am Tick-Ende. Kein
   Kommando (Geist, Jäger, Stick) löst ein zusätzliches `notify()` aus; Rückmeldung kommt ≤ 50 ms später im Takt. Host-Befehle
   im `setup`/`result` dürfen sofort senden (dort gibt es keinen verborgenen Zustand).
3. **Proximity nur an den Eigentümer:** Kein anderer Payload (Host, Zuschauer, andere Jäger, Geist) enthält einen
   `proximity`-Wert. Der TV-Herzschlag nutzt **keine** Nähe (3.4).
4. **Quantisierung:** `proximity` in 9 Stufen, Sprint-Spur auf 0,5 m gerundet, alle Koordinaten auf 3 Nachkommastellen
   (`round3`), damit gleiche Fakten byte-gleiche Payloads ergeben.
5. **Unabhängige Zufallsentscheidungen:** Pack-Spawns hängen nur von öffentlichen Daten (Jägerpositionen, Belegung) und `rng`
   ab, nie vom Geist. Der Blitz-Zeitplan hängt nur von `rng` ab.
6. **Keine Wechselwirkung ohne Sichtbarkeit:** Jäger kollidieren nicht mit dem Geist; Akku, Tempo, Drehung und Packs der Jäger
   hängen nicht vom Geist ab. Die einzige Ausnahme ist `proximity` (gewollt, Regel 3).
7. **Ablehnungen sind still:** Ungültige Geist-Kommandos (Schreck ohne Ziel, Sprint in Abklingzeit) erzeugen weder Fehler noch
   öffentliche Spuren. Kein Logging von Geist-Zustand.
8. **`reveal`** (Weg der Runde) und die Startecke erscheinen erst in `result`.
9. **Abgeleitete Effekte am TV** (Nachglühen, letzte bekannte Position) entstehen nur aus bereits gesendeten
   `ghost`-/Ereignisdaten.
10. **Jäger-Handys** bekommen weder die Karte mit anderen Jägern noch den Geist, auch nicht in Sichtbarkeits-Ticks. Sie
    zeigen ihren eigenen Zustand; den Geist sieht man am TV.

### 2.7 Protokoll (`src/shared/mansion.ts` + `protocol.ts`)

```ts
// View erweitert um: mansion?: MansionView
// start(..., kind) erweitert um "ghost-mansion"

export type MansionMap = "villa" | "bibliothek";
export type Outcome = "gebannt" | "erschreckt" | "ueberstanden" | "aborted";
export type Hunter = {
  seat: number;
  x: number; z: number; yaw: number;
  lamp: "on" | "off" | "flicker" | "empty";   // "flicker": schwach, dieser Tick aus
  battery: number;                            // 0..100, ganzzahlig
  state: "active" | "shock" | "fainted";
  online: boolean;
  revive: number;                             // 0..1
  shield: boolean;
  help: boolean;
  hearts?: number;                            // nur Solo-Jäger
};
export type GhostSeen = { x: number; z: number; yaw: number; why: "licht" | "blitz" | "schreck"; beams: number };

export type MansionEventKind =
  | "blitz" | "treffer" | "schreck" | "fehlschlag" | "ohnmacht" | "belebt" | "hilfe"
  | "batterie" | "aufgesammelt" | "leer" | "spur" | "spiegel" | "flackern";
export type MansionEvent = {
  id: number;                 // monoton, ein Zähler für alle Arten
  tick: number;
  kind: MansionEventKind;
  seat?: number;              // betroffener Jäger
  x?: number; z?: number;     // nur: treffer/schreck (= ghost in diesem Tick), spur (0,5-m-Raster)
  col?: number; row?: number; // nur: batterie/aufgesammelt (Spawnpunkt), spiegel (Spiegelkachel)
};

export type MansionPublic = {
  id: string;
  role: "host" | "spectator";
  map: MansionMap;
  phase: "setup" | "brief" | "hunt" | "result" | "finished";
  round: number; rounds: number;
  tick: number; seconds: number;
  paused?: "host" | "geist" | "team"; waited?: number;
  hp: number; maxHp: number;
  hunters: Hunter[];
  packs: { id: number; col: number; row: number }[];
  flash: number;              // verbleibende Blitz-Ticks, sonst 0
  flicker: number;            // verbleibende Flacker-Ticks, sonst 0
  ghost?: GhostSeen;          // NUR in Sichtbarkeits-Ticks
  scare?: { target: number; ticks: number };  // nur während des Ausholens
  events: MansionEvent[];     // letzte 3 s, max. 24
  banner?: { text: string; ticks: number };
  members: { seat: number; name: string; character: number; ghost: boolean; points: number }[];
  watchers: number[];
  setup: { ghost?: number; random: boolean; rotation: boolean; seconds: number; manual: boolean };
  board: { seat: number; points: number; round: number }[];
  ready: boolean; timeLeft: number; next?: { round: number; ghost: number; cast: number[]; watchers: number[] };
  outcome?: Outcome;
  reveal?: { x: number; z: number }[];        // nur in "result"/"finished"
};

export type MansionHunterView = {
  id: string; role: "hunter"; map: MansionMap; phase: MansionPublic["phase"];
  round: number; rounds: number; seconds: number; paused?: MansionPublic["paused"];
  hp: number; maxHp: number; flash: number; flicker: number;
  // hitting: eigene Lampe trifft (Geist dann ohnehin sichtbar); targeted: Geist holt gegen mich aus (öffentlich als scare.target)
  self: Hunter & { proximity: number; hitting: boolean; targeted: boolean; color: number };
  members: MansionPublic["members"]; outcome?: Outcome; next?: MansionPublic["next"];
};

export type MansionGhostView = Omit<MansionPublic, "role"> & {
  role: "ghost";
  self?: { x: number; z: number; yaw: number; visible: boolean; slow: number; gliding: boolean };
  corners?: { id: number; col: number; row: number }[];   // nur in "brief"
  corner?: number;
  sprint: { left: number; cool: number };
  scareCool: number; canScare: number[];
  mirrorCool: number; flickers: number; flickerCool: number;
  nextFlash: number;                                       // Ticks bis zum nächsten Blitz
};
export type MansionView = MansionPublic | MansionHunterView | MansionGhostView;

export type MansionCommand =
  // Host (seat 0; setup bzw. result/pausiert)
  | { type: "ghost"; seat: number } | { type: "random" } | { type: "map"; map: MansionMap }
  | { type: "seconds"; seconds: 120 | 150 | 210 }    // setzt manual: true
  | { type: "rotation"; on: boolean }                // ohne manual: seconds = defaultSeconds(on)
  | { type: "watch"; seat: number; on: boolean }
  | { type: "begin" } | { type: "next" } | { type: "end" } | { type: "abort" } | { type: "wait" }
  // Geist
  | { type: "corner"; corner: number }
  | { type: "scare"; target?: number } | { type: "sprint" } | { type: "flicker" }
  // Jäger
  | { type: "lamp"; on: boolean } | { type: "help" };

// ClientEvents
mansion: (id: string, round: number, cmd: MansionCommand) => void;
mansionStick: (id: string, round: number, x: number, y: number) => void;   // volatile, ≤ 20 Hz
```

**Validierung** in `Mansion.command(seat, id, round, cmd)` und `Mansion.stick(seat, id, round, x, y)`: Spiel-ID, Runde, Phase,
Rolle zum Zeitpunkt des Eingangs, Typen (`Number.isFinite`, `Number.isInteger`, Bereiche, bekannte Strings), Stick-Vektor
auf Länge ≤ 1 normiert, Pause → ignorieren. Identität ausschließlich aus `active.seat`. Ungültiges wird still verworfen.
Stick-Achsen: Handy oben = Norden = −z (die TV-Kamera blickt von Süden).

**Ereignis-Zustellung:** Wie die Heist-Pings als Ringpuffer mit monotoner `id` in der View. TV und Handys spielen jeden Effekt
genau einmal (höchste gezeigte `id` merken); Reconnect liefert den Stand ohne Doppelungen.

**Payload-Budget** bei 20 Hz: öffentlich ≈ 0,8–1,2 kB, Geist ≈ 1,3 kB, Jäger ≈ 0,3 kB. Bei 6 Teilnehmern + Host ≈ 110 kB/s im WLAN.
Die Karte wird nie gesendet (nur der Schlüssel `map`).

### 2.8 Lobby-Integration (`src/server/lobby.ts`)

- `Room.mansion?: Mansion`; `view()` für Host und Spieler: `mansion: room.mansion?.view(seat)`; `room.mansion?.sync()` bei Beitritt.
- `start`: `kind === "ghost-mansion"` zulassen, andere Spiele löschen (inkl. `dispose()`), ≥ 2 Online-Spieler; Besetzung =
  erste 6 Online-Spieler, Rest Zuschauer; Revanche übernimmt Karte/Dauer/Rotation und nimmt den nächsten Geist nach Sitz.
  `leavable()` wie beim Heist.
- `socket.on("mansion", …)` und `socket.on("mansionStick", …)` mit `active?.connection === socket`-Guard.
- `Mansion` erhält `online(seat)` und `directory()` wie `Heist`.
- `src/client/main.tsx`: Routing auf `MansionGame` (Key `view.mansion.id`), Spielliste:
  `["ghost-mansion", "Luigi's Ghost Mansion", "3D · 1 gegen alle · 2–6 Personen"]`.

### 2.9 Disconnects und Pausen

| Wer | Verhalten |
| --- | --- |
| **Host (TV)** offline | Pause `host`: Timer, Bewegung, Akku, Gewitter eingefroren; weiter bei Rückkehr. |
| **Geist** offline | Pause `geist` in `brief`/`hunt`. TV: „Der Geist ist verschwunden …“ mit *Weiter warten* / *Runde abbrechen*. Nach 90 s automatisch `aborted`. Die abgebrochene Runde zählt in der Rotation als Geist-Runde dieser Person. |
| **Jäger** offline | Sofort **inaktiv** (`online: false`): Figur grau und eingefroren, Lampe aus, nicht erschreckbar, nicht wiederbelebbar, keine `proximity`. Zählt **nicht** für „alle ohnmächtig“. Rückkehr: Zustand wie vorher (ohnmächtig bleibt ohnmächtig) plus 1 s Schutz. |
| alle Jäger offline | Pause `team`, Host kann abbrechen. |

Die Pausen hängen nur vom öffentlichen Verbindungsstatus ab und verraten nichts über den Geist.
Missbrauch „kurz trennen, um einem Schreck zu entgehen“: Ein laufendes Ausholen auf einen Jäger, der offline geht, wird
erst am Ende geprüft. Ist das Ziel dann noch offline, schlägt es fehl, kostet den Geist aber keine Abklingzeit.

---

## 3. Darstellung

### 3.1 3D-Villa-Diorama (TV, Three.js)

Dateien unter `src/client/mansion/`: `TV.tsx` (lazy via `useScene`, Lifecycle), `Villa.ts` (Böden, Wände, Möbel, Fenster),
`LightMap.ts` (Lichtkarte, 3.2), `Beams.ts` (Volumenkegel), `Figures.ts` (Jäger, Geist), `Fx.ts` (Blitz, Spuren, Funken,
Staub), `textures.ts` (CanvasTextures), `Hud.tsx`, `Plan.tsx` (SVG-Grundriss für Geist-Handy und 2D-Fallback), `Pads.tsx`,
`Stick.tsx`, `heartbeat.ts`, `sound.ts`, `mansion.css`.

**Kamera:** `PerspectiveCamera` FOV ≈ 32°, Elevation **52°**, Azimut 0° (frontal, damit die Spiegelsymmetrie lesbar
bleibt), so eingepasst, dass 24 × 16 m bei 16:9 mit HUD-Rand sichtbar sind. Keine Kamerafahrt im Spiel. Effekte:
Schreck-Wackeln 0,3 s (Amplitude 0,05) und Ruck-Zoom 4 %, bei `gebannt` 1,2 s Fokus auf den Geist.
`prefers-reduced-motion`: kein Wackeln, Zoom als harter Schnitt.

**Aufbau (prozedural, keine externen Assets):**
- Böden per `CanvasTexture`: Fischgrät-Parkett (Bibliothek, Salon, Musikzimmer), Schachbrett-Marmor (Ahnengalerie, Rotunde),
  ornamentale Teppiche als eigene Ebenen je Raum (Farbe je Raum, gedeckt: Weinrot, Moosgrün, Nachtblau).
- **Geschnittene Wände:** Nordwände 2,4 m mit Fenstern (Mondlicht-Lichtpfützen, Blitz-Lichteinfall), Innenwände **1,0 m**
  (halbhoch, oben helle Holzkante), Südrand 0,3 m – nichts verdeckt die Spielfläche. Für die Sichtlinie blockieren **alle**
  Wände voll.
- `o`: Marmorsäulen (Villa) bzw. Büsten auf hohen Sockeln (Bibliothek). `t`: Tafel mit Kerzenleuchtern (aus), Sofas,
  Flügel, Ohrensessel – niedrig, damit der Lichtkegel sichtbar darüber fällt.
- Regale (`#` in den Flügeln der Bibliothek) mit Bücherrücken-Textur; Spiegel `:` als 1,8 m hohe Goldrahmen mit
  Verlaufs-/Rausch-Textur (keine echte Spiegelung), bei `spiegel` 0,6 s Wellen-Shimmer.
- Packs: kleine Laterne mit grünem Glühen (Lichtkarten-Pfütze), Aufsammeln = Funken + Ring.
- Statische Welt über `kit().batch()` ≈ 25–40 Draw-Calls. Themen je Karte in `themes[map]`.

**Figuren:**
- **Jäger:** `candidate(k, character, 0, true)`, Maßstab 0,5 (wie `burglar()`), dazu Taschenlampe in der rechten Hand
  (Zylinder + leuchtende Linse), **Farbring** am Boden in Platzfarbe (`colors` aus `duel/Booths.tsx`), Namensschild als
  DOM-Anker (`project`/`place`). Zustände: Schock (Zittern, Haare/Ohren hoch, 0,8 s), ohnmächtig (liegt, kreisende
  Sternchen-Ringe über dem Kopf), Hilfe (pulsierender Farbring + Ruf-Welle), Revive-Ring (SVG-Ring als DOM-Anker),
  Schutz (weicher Schimmer), offline (grau, halbtransparent, Schild „getrennt“).
- **Geist:** eigene Variante der Spielerfigur des Geists: `candidate()`-Figur mit transparentem Material (blasses Violett,
  Fresnel-Rand), unterhalb der Hüfte per lokaler Clipping-Ebene abgeschnitten und durch einen wehenden Lathe-Schweif ersetzt,
  dazu zwei leuchtende Augen (hellgrün, emissiv) und ein leichtes Schweben (±6 cm, 0,7 Hz).
  - unsichtbar: `visible = false`, keine Restspur.
  - `licht`: sichtbar, flackernde Deckkraft 0,55–0,85, Brutzel-Funken an der Kegelkante, **Geisterkraft-Balken** über dem Kopf
    (DOM-Anker), Helligkeit nach `beams`.
  - `blitz`: dunkle, lang gezogene Silhouette auf dem Boden (vom nächsten Fenster weg) und schwacher Umriss.
  - `schreck`: Figur wächst ×1,4, Augen grell, Arme hoch; danach Schock-Akkord.
  - Nach dem Verschwinden: 0,4 s Nachglühen an der letzten gesendeten Position (nur aus gesendeten Daten, 2.6.9).
- Interpolation aller Figuren mit `1 − exp(−dt·22)`; der Geist springt beim Wiedererscheinen ohne Gleiten an die Position.

### 3.2 Licht als Kernmechanik

**Grundstimmung:** `FogExp2('#0b0820', 0.028)`, `HemisphereLight` #3a2f6b/#07060f bei 0,22, schwaches Mondlicht
`DirectionalLight` #8f9cff 0,25 durch die Nordfenster. Keine Schattenkarten (`shadowMap` aus).

**Lichtkarte (`LightMap.ts`) – exakte, an Wänden abgeschnittene Kegel ohne Schattenkosten:**
1. Ein `WebGLRenderTarget` 512 × 344 (≈ 21 px/m) mit orthografischer Draufsicht-Kamera über die ganze Karte.
2. Pro Frame zeichnet eine eigene Mini-Szene additiv auf Schwarz: je aktivem Jäger das `fan()`-Polygon (32 Strahlen) mit
   radialem Abfall `(1 − d/6)^1.2` und weichem Rand in warmem Weiß (leicht in Platzfarbe getönt), je Jäger eine Nahlicht-Scheibe
   (1,2 m), Pack-Glühen und Mondfenster-Pfützen.
3. Die Materialien der Welt und der Figuren werden per `onBeforeCompile` gepatcht: Weltposition → UV der Lichtkarte, Ergebnis
   als zusätzlicher diffuser Anteil (`diffuse · lightMap · 1,6`). Wandflächen tasten die Karte um 0,1 m entlang ihrer
   Normalen versetzt ab, also auf der Raumseite: Eine Wand leuchtet nur auf der Seite, die der Kegel erreicht.
4. Weil das Polygon aus derselben `clearLine`-Funktion wie am Server stammt, geht **kein Licht durch Wände oder Säulen**, und
   der sichtbare Kegel entspricht exakt der Trefferprüfung.

**Volumenkegel (`Beams.ts`):** Je Lampe ein Fächer-Mesh aus demselben Polygon: Ursprung auf Handhöhe (0,9 m), Randpunkte am
Boden; additives Material mit Alpha-Abfall nach Entfernung und Fresnel-Kanten, `depthWrite: false`. Vertex-Puffer werden pro
Frame aktualisiert (≤ 5 × 33 Punkte). Schwacher Akku: Flackern synchron zu den öffentlichen `lamp`-Zuständen plus kosmetischem
Zittern. M3: Staubpartikel nur innerhalb der Kegel (Punkte, deren Position gegen das Polygon geprüft wird).

**Gewitter:** Bei `flash > 0`: Hemi-Intensität springt auf 2,2 und klingt über 0,5 s ab (eine Hauptspitze, ein schwaches
Nachleuchten), Nebel hellt auf, Fenster weiß, Lichtkarte bekommt einen globalen bläulichen Grundwert. Fotosensibilität:
höchstens 2 Helligkeitsspitzen pro Sekunde. `prefers-reduced-motion`: eine einzelne weiche Aufhellung. Donner am TV
0,6–1,2 s später (rein kosmetische Verzögerung).

**Globales Flackern (M3):** Alle Kegel stottern 1,5 s und verlöschen, Kerzen-/Fensterlicht zuckt.

### 3.3 HUD (2D-Overlay, aus 3 m lesbar, 1280 × 720)

- Oben links **Timer** `3:30` (≥ 64 px), letzte 30 s rot pulsierend.
- Oben Mitte **Geisterkraft**-Balken (violett, Zahl `78/100`), blitzt bei Treffern auf. Die Anzeige verrät nichts, weil
  sich die Geisterkraft nur in Ticks ändert, in denen der Geist ohnehin sichtbar ist.
- Rechts **Rollen-Leiste:** Geist (Avatar mit Laken-Rand), darunter jeder Jäger mit `Avatar`, Akku-Balken, Status-Chip
  *aktiv* / *ohnmächtig* / *getrennt*, Herzen im Solo.
- Mitte **Banner** (≥ 56 px, `aria-live="assertive"`): „GEWITTER!“, „PIA IST OHNMÄCHTIG – MIT LICHT WIEDERBELEBEN!“,
  „TOM IST WIEDER AUF DEN BEINEN!“, „DIE LICHTER FLACKERN!“, „NOCH 30 SEKUNDEN“, „NEUE BATTERIE IM SALON“.
- Unten Ereignis-Ticker (`aria-live="polite"`).
- Ton-Schalter oben rechts, Hinweis „Zum Aktivieren des Tons tippen“ bis zum ersten Klick.
- Setup, Brief, Result, Finished als Vollbild-Karten im Stil der übrigen Spiele (Kartenvorschau per `Plan.tsx`).

**WebGL-Lifecycle:** `useScene(canvas, () => import("./mansion/scene.ts").then(...), "Luigi's Ghost Mansion")`; `startLoop` (30 fps,
adaptive Auflösung, Reduced-Motion-Key); bei Ladefehler oder `webglcontextlost` → **2D-Fallback** `Plan.tsx` in TV-Größe mit
Kegeln, Figuren, sichtbarem Geist und Blitz als weißer Überblendung. Neuaufbau mit Key `id:round:map`. Beim Unmount:
`cancelAnimationFrame`, Listener entfernen, `release(renderer, scene, [kit, scenery, lightTarget, lightScene, beams], track("mansion"))`
– inkl. `WebGLRenderTarget.dispose()`, aller CanvasTextures, Clipping-Materialien und `forceContextLoss()`. Audio-Mixer
`dispose()` und `release()` aus `bomb/sound.ts` beim Verlassen des Spiels.

### 3.4 Prozedurales Spuk-Audio (Web Audio, nur TV)

Freigeschaltet über `unlock()`, Mixer auf `context()` nach Muster `heist/sound.ts` (`createMixer`, `update(view)`, `dispose`).
Alle Auslöser sind **öffentliche** Daten.

| Klang | Synthese | Auslöser |
| --- | --- | --- |
| Atmosphäre | braunes Rauschen, Tiefpass 300 Hz, Wind-LFO 0,1 Hz | dauerhaft in `hunt` |
| Dielenknarren | Bandpass-Rauschen mit Tonhöhen-Sweep 180→90 Hz, 0,4 s | zufällig alle 4–9 s (Client-Zufall, ortlos) |
| Donner | Rauschburst, Tiefpass 900→60 Hz, 2,5 s Grollen | Ereignis `blitz`, 0,6–1,2 s verzögert |
| Lampen-Klick | Rechteck 2 kHz 8 ms + Rauschtick | `lamp` wechselt zu/von `on`, max. 8/s |
| Brutzeln | Hochpass-Rauschen mit schneller AM (Knistern), Gain ∝ `ghost.beams` | solange `ghost.why === "licht"` |
| Kichern | drei Dreieck-Blips 600→900 Hz mit 7-Hz-Vibrato | Ereignis `schreck` |
| Schock-Akkord | Sägezahn-Cluster 233/277/330/466 Hz, harter Einsatz | Ereignis `ohnmacht` |
| Herzschlag | zwei Sinus-Schläge 55/48 Hz, Tiefpass | Tempo 60 bpm + 15 je ohnmächtigem Jäger, +20 in den letzten 30 s, max. 130 – **nie** aus der Nähe |
| Hilfe-Ruf | Rechteck 880/660 Hz, weich | Ereignis `hilfe` |
| Wiederbeleben | aufsteigendes Arpeggio C-E-G-C (Dreieck) | Ereignis `belebt` |
| Batterie | zwei Sinus 1320/1760 Hz | `aufgesammelt` |
| Spiegel / Flackern | Glas-Shimmer / Stromknistern | `spiegel` / `flackern` |
| Ausgang | Glocken-Fanfare (`gebannt`) bzw. tiefes Orgel-Moll (`erschreckt`, `ueberstanden`) | `outcome` |

Handys spielen keine Töne. Nur die Jäger-Handys vibrieren.

### 3.5 Smartphone-Controller (reines 2D, HTML/CSS/SVG)

Gemeinsam: **Querformat** (844 × 390) als Hauptlayout; im Hochformat erscheint oben „Für beide Daumen quer halten“, das
Layout bleibt aber gestapelt bedienbar (Stick unten links, Hauptbutton unten rechts). `touch-action: none`,
`user-select: none`, `-webkit-tap-highlight-color: transparent`, Kontextmenü unterdrückt, `100dvh`, `env(safe-area-inset-*)`,
kein Scrollen/Zoomen. Buttons per `onPointerDown` (+ `onClick` mit `e.detail === 0`). Bei `!available` alles deaktiviert mit
Statuszeile. Stick: `Stick.tsx`, schwebender Ursprung dort, wo der Daumen aufsetzt (Radius 70 px, Knopf 34 px, Totzone 0,12),
Pointer-Capture, sendet `mansionStick` per `socket.volatile` mit ≤ 20 Hz und **wiederholt** den Wert alle 100 ms, solange der
Daumen liegt; beim Loslassen einmal (0, 0) normal emittiert.

**Jäger-Controller (`HunterPad`):**
- Links ≈ 45 %: Stick-Fläche (Bewegung + Leuchtrichtung; kleine Auslenkung = nur drehen).
- Rechts: runder **LICHT**-Schalter (Ø 150 px), Akku als Ring darum + große Prozentzahl, darüber ein Balken; schwach =
  gelb pulsierend, leer = rot „LEER – Batterie suchen!“. Modus *Halten* (Standard) oder *Umschalten* als kleiner Schalter,
  gemerkt in `localStorage`. `lamp` wird normal (nicht volatile) bei Drücken/Loslassen gesendet.
- Oben: Timer, Geisterkraft klein, eigener Status, Platzfarbe als Rahmen.
- **Ohnmächtig:** Fläche wird grau-violett, der Lichtschalter wird zum **HILFE!**-Button (Abklingring), Text „Ohnmächtig –
  ein Mitspieler muss dich 2,5 s anleuchten“, Revive-Fortschritt als großer Ring. Solo: Herzen und Aufsteh-Countdown.
- **Treffer-Feedback:** bei `self.hitting` kurzer Glanz am Lichtschalter.
- **Näherung (Android + iOS):** `heartbeat.ts` taktet aus `proximity` (Periode 1,2–0,35 s). Pro Schlag:
  - **Immer sichtbar:** violetter Rand-Glow (`box-shadow: inset`, Deckkraft und Breite ∝ `proximity`) pulsiert im
    Doppelschlag, Herz-Symbol schlägt mit. Funktioniert auf iOS Safari ohne Vibration.
  - **Zusätzlich**, wo vorhanden und erlaubt: `navigator.vibrate([30, 90, 45])` (Android; braucht vorherige Nutzergeste,
    die der erste Tap ohnehin liefert). Schalter „Vibration“ in den Einstellungen.
  - Holt der Geist gegen diesen Jäger aus (`self.targeted`), gibt es einen langen Vibrationsstoß und rotes Aufblitzen: Lauf weg!
  - `aria-live="polite"` nur beim Überschreiten von Schwellen („Der Geist ist nah!“), nicht pro Schlag.

**Geist-Controller (`GhostPad`, privat):**
- Vollflächiger **Grundriss** (`Plan.tsx`, ≈ 22 px/Kachel bei 844 × 390), darauf: eigene Position und Blickrichtung,
  alle Jäger mit **live berechneten Kegeln** (`fan()` aus öffentlichen Daten), Akkus als Mini-Balken, ohnmächtige Jäger
  (liegende Symbole mit Revive-Ring), Packs, Spiegel mit Abklingzustand, Sprint-Spur.
- Oben Mitte **„Blitz in 7 s“** (ab 3 s pulsierend), Timer, Geisterkraft, Hinweis „Du bist im Licht!“ bei `self.visible`.
- Links: schwebender Stick über die linke Hälfte. Rechts: **ERSCHRECKEN** (Ø 120 px; leuchtet nur, wenn `canScare` nicht
  leer ist, Abklingring), **SPRINT** (Ø 96 px, Abklingring), M3: **FLACKERN** (Restladungen). Brief-Phase: vier große
  Eckfelder zur Wahl der Startecke.
- **Anti-Spicken (Nachtsicht):** Hintergrund #050308, Linien #1a1430, Text höchstens 55 % Helligkeit, Kegel als dünne
  Umrisse, eigener Marker gedämpftes Violett, keine grellen Farben. **Schnell-Abblenden** (Schalter oben links): alles auf
  ≈ 10 %, eigener Marker aus; solange ein Daumen auf Stick oder Karte liegt, erscheint er gedimmt („Spähen“). Zustand in
  `localStorage`. Optional: automatisches Abblenden nach 5 s ohne Berührung.

**Zuschauer (`WatchPad`):** öffentliche Karte wie am TV-Fallback, „Du schaust zu – nächste Runde bist du dabei.“

### 3.6 Wiederverwendung (ohne Umbau anderer Spiele)

`clearLine`/`inCone`/`fan`/`angleDiff` (`shared/heist.ts`), `planRound`/`pendingThieves` (`server/heistRotation.ts`),
`Rng`/`seeded` (`server/tavern/rng.ts`), `useScene`/`startLoop`/`release`/`track`/`project`/`place` (`client/three/`),
`kit()` (`hunt/models.ts`), `candidate()` (`studio/Cast.ts`), `glow()`/`beam()` (`tavern/scene/Textures.ts`) bzw.
`glowTexture()` (`heist/Museum.ts`), `unlock`/`context`/`release` (`bomb/sound.ts`), `Avatar`/`Face`, `colors`. Neu sind nur
der `kind`, die Events und das Spielfeld in Protokoll, Lobby und `main.tsx` (wie bei jedem Spiel).

---

## 4. Umsetzungsplan

### M1 – Engine, Villa, Licht und Gewitter (1 gegen 1 bis 1 gegen 4)

- **Server:** `Mansion` mit `setup → brief → hunt → result → finished`, Villa Mondschein, `mansionPhysics`, Stick-Eingabe,
  Lampe an/aus (noch ohne Akku), Kegel-Raycasting, Schaden mit Teamwork-Formel, Verlangsamung, Sichtbarkeit `licht`/`blitz`,
  Gewitter-Zeitplan, Siege `gebannt`/`ueberstanden`, Projektionen mit Whitelist, Lobby-Integration, Pause bei Host offline
  und Geist offline (ohne Abbruch-Automatik).
- **Client:** 3D-Diorama mit Lichtkarte, Volumenkegeln, Jäger- und Geistfiguren, Blitz, HUD, 2D-Fallback; `HunterPad`
  (Stick + Licht) und `GhostPad` (Karte, Stick, Blitz-Countdown, Abblenden).
- **Tests:** `mansion-maps` (Validierung Villa), `mansion-physics` (Tunneln, Gleiten, Türen), Sichtlinie (Wand, Säule, Möbel,
  Ecke, Winkel, Reichweite), Regeln mit `t.mock.timers` + gemocktem `performance.now` + `seeded` (Schaden 1–4 Kegel, Sieg,
  Timeout, Blitz-Intervall 12–18 s, Rundendauer 3:30 ↔ 2:30 je nach Rotation und manuelle Wahl bleibt fest),
  **Leak-Grundtest** (ein Szenario: Host-Payload ohne `ghost` außer in Sichtbarkeits-Ticks),
  Socket-Ablauf.
- **Abnahme:** 1 Host + 3 Handys spielen je eine Runde mit `gebannt` und `ueberstanden`; 844 × 390, 390 × 844 und 1280 × 720 geprüft.

### M2 – Akku, Erschrecken, Wiederbeleben, Sprint, Herzschlag, Audio

- Akku (Verbrauch, Not-Aufladen, Flackern, Leer), Packs (Spawn, Respawn, Aufsammeln), Erschrecken mit Ausholen und Abbruch,
  Schock/Ohnmacht, Hilfe, Wiederbeleben, Schutz, Solo-Herzen, Sieg `erschreckt`, Sprint mit Spur, `proximity` +
  `heartbeat.ts` (Vibration + Rand-Glow), Banner, komplettes TV-Audio.
- Tests: Akku-Kurven, Pack-Spawn nur aus öffentlichen Daten, Schreck-Bedingungen (Licht, Sichtlinie, Schutz, Abbruch durch
  Kegel, Weglaufen), Revive-Zeit bei 1 und 2 Lampen und mit Unterbrechung, Solo-Regel (Herz, 2 s Betäubung, Schutz, 6 s Geist-Abklingzeit, Sieg bei 0 Herzen), `proximity`-Quantisierung.

### M3 – Spiegel-Bibliothek, Rotation, Skalierung, VFX

- Zweiter Grundriss mit Spiegelgleiten, Licht-Flackern, Kartenwahl, Rotation über Runden mit Serienpunkten und Zuschauern (> 6),
  Tabelle 1.8 voll aktiv.
- **Balance-Simulation** `tests/mansion-sim.test.ts`: einfache Bots (Jäger: Packs holen, zum Hilferuf laufen, zufällig leuchten;
  Geist: Kegeln ausweichen, Einzelgänger erschrecken) über viele Seeds für 2–6 Spieler; Ergebnis als Tabelle, Feintuning der
  Startwerte.
- VFX: Staub im Kegel, Ektoplasma-Spuren, Spiegel-Shimmer, Schock-Kamera, Fokus bei `gebannt`, Themen je Karte.
- Tests: Validierung beider Karten, Spiegel-Regeln (Winkel, Zielkachel, Abklingzeit), Rotation (jeder genau einmal Geist).
- **Stand M3 (umgesetzt):** `tests/mansion-m3.test.ts` (22 Tests: Bibliothek-Geometrie, Sichtlinien durch Spiegel, Startecken, Packs, Spiegelgleiten,
  Flackern, Rotation inklusive Zuschauern, Skalierung), `tests/mansion-sim.test.ts` (Balance), erweiterter Browserlauf
  `scripts/mansion-browser.mjs` (Szenario 3). Rotation: Nach der Auflösung bleibt die Instanz in `result` mit öffentlicher
  Vorschau `next = { round, ghost, cast, watchers }`; der Host wählt `next` (Nächste Runde) oder `end` (Serie beenden), nach dem
  letzten Geist endet die Serie von selbst (`finished`). Offline-Spieler werden übersprungen, Zuschauer rücken zuerst ein.

### M4 – Robustheit und Zero-Leak-Beweis

- Disconnects nach 2.9 (Jäger inaktiv/zurück, Geist-Pause mit *Warten*/*Abbrechen*, 90-s-Automatik, Team-Pause),
  Stick-Staleness, Reconnect mitten im Ausholen.
- **Deterministische Simulation:** Gleicher Seed + gleiche Eingabefolge ⇒ identische Payload-Folge (Hash je Tick).
- **Zero-Leak-Tests** (`tests/mansion-leak.test.ts`, nach Muster `heist-leak.test.ts`):
  1. *Nichtinterferenz Host/Zuschauer:* Zwei Simulationen mit gleichem Seed, gleichen Jäger-/Host-Eingaben und **verschiedenen**
     Geist-Wegen, die nie in einen Kegel geraten und keinen Schreck auslösen. Blitz-Ticks (dort ist `ghost` gewollt verschieden)
     werden aus dem Vergleich genommen → öffentliche Payloads in jedem übrigen Tick **bytegleich** (`JSON.stringify`).
  2. *Nichtinterferenz Jäger:* wie 1; Jäger-Payloads sind ohne `proximity` bytegleich. Zusätzlich ein Paar von Wegen mit
     gleichen Quantisierungsstufen je Jäger → Jäger-Payloads **komplett** bytegleich.
  3. *Wertsuche:* Fuzz-Serie über beide Karten mit Rotation und Zuschauern; in keinem Nicht-Geist-Payload taucht eine exakte
     Geist-Koordinate auf, außer in `ghost` (nur Sichtbarkeits-Ticks), `treffer`/`schreck`-Ereignissen desselben Ticks,
     gerundet in `spur` und in `reveal` ab `result`.
  4. *Schema:* Whitelist der Schlüssel für öffentliche und Jäger-Payloads; nie `self.x` beim Host, nie `proximity` außer beim
     Eigentümer, nie `nextFlash`, `canScare`, `corner`, `corners`, `sprint`, `scareCool`, `mirrorCool`, `flickers`.
  5. *Socket:* Host-, Jäger- und Zuschauer-Sockets zeichnen alle `view`-Frames einer Runde auf; Prüfungen 3 und 4 darauf.
  6. *Frequenz:* Geist- und Jäger-Kommandos (inkl. `mansionStick`) erzeugen keinen zusätzlichen Frame; Frames kommen nur im Takt.
- **Browserdurchlauf** `scripts/mansion-browser.mjs` (Vorlage `heist-browser.mjs`): TV 1280 × 720 + Handys 844 × 390 in
  getrennten Profilen, Eingaben über die Oberfläche, Screenshots, Leak-Prüfung der Frames, nach Rückkehr in die Lobby
  `window.__couch3d.releases` mit 0 Geometrien und 0 Texturen und kein offener WebGL-Kontext.
- README: Spielregeln und tatsächlich ausgeführte Prüfungen.

---

## 5. Design-Entscheidungen (18.12.2026)

1. **Zwei Spieler werden unterstützt.** Der einzelne Jäger hat 3 Mut-Herzen. Nach einem Schreck verliert er ein Herz,
   steht nach 2 s Betäubung selbst auf (Akku ≥ 40 %, 2,5 s Schutz), und der Geist hat 6 s Schreck-Abklingzeit (1.7).
   Ab 3 Spielern gilt Ohnmacht + Wiederbeleben.
2. **Erschrecken mit 0,5 s Ausholen und Gegenwehr:** Licht bricht den Schreck ab, Weglaufen auf > 1,8 m lässt ihn ins Leere
   gehen (1.7). Das Fenster ist groß genug, um WLAN-Latenz auszugleichen.
3. **Rundendauer:** 3:30 für Einzelrunden, automatisch 2:30 mit Rotation; am Server manuell 2:00 / 2:30 / 3:30, ohne Knopf im Setup (1.2).
4. **Host- und Geist-Pause schon in M1** (Abbruch-Automatik und vollständige Disconnect-Behandlung in M4).
5. **Geheime Startecke:** Der Geist wählt in der 8-s-Vorphase eine von 4 Ecken, ohne Wahl zufällig.
6. **Querformat zuerst** für beide Controller. Im Hochformat erscheinen gestapeltes Layout und der Hinweis „quer halten“.
7. **Auslegungen aus M2 (bestätigt):** (a) Die 6 s Solo-Abklingzeit des Geists laufen ab dem Treffer, nicht ab dem Aufstehen.
   (b) Jede an einer Wiederbelebung beteiligte Lampe bringt dem Jäger +1 Punkt, wenn die Wiederbelebung abgeschlossen wird.
   (c) `stun` und `helpCool` stehen nur in der eigenen Jäger-Ansicht des jeweiligen Jägers (nie am Fernseher oder beim Geist).
8. **Rundenwechsel ohne neue Instanz (M3):** Bei Rotation bleibt dieselbe Partie-ID über alle Runden, Punkte laufen weiter;
   Kommandos tragen die Runden-Nummer, damit verspätete Eingaben der Vorrunde verfallen. Eine Revanche nach der Serie
   startet wie bisher eine neue Partie.
