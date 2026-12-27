# CLAUDE.md – Couch Console

@AGENTS.md

AGENTS.md enthält die verbindlichen Architekturregeln (Codex-Zeit). Diese Datei ergänzt, wie der Code
tatsächlich aufgebaut ist und wie neue Minispiele hinzukommen. UI-Texte, Kommentare in Spielen, README und
Commit-Messages auf Deutsch.

## Befehle
- `npm ci` – Installation (Node.js ≥ 24; Server läuft per nativer Type-Stripping direkt als `.ts`)
- `npm start` – Vite-Build + Server auf Port 3000 (`PORT`, `PUBLIC_BASE_URL` optional). Kein Watch-Modus:
  nach Änderungen neu starten.
- Während der Arbeit an einem Spiel: nur `npm run typecheck` und gezielt dessen Tests, z. B. `node --test tests/<spiel>*.test.ts`,
  nicht die ganze Suite. `npm test` (node:test, `tests/*.test.ts`) und `npm run build` laufen einmal ganz am Schluss vor dem Merge.
- README-Abschnitt „Prüfungen“ nur um tatsächlich ausgeführte Prüfungen ergänzen.
- `node scripts/bomb-browser.mjs full|eight` – Browserdurchlauf der Bombe in Chrome headless gegen einen laufenden
  Server (`BASE_URL`, `CHROME`). Vorlage für UI-Prüfungen weiterer Spiele: Views aus Socket.IO-Frames lesen, über
  die Oberfläche klicken, Screenshots ansehen.

## Architektur in Kürze
- `src/server/index.ts`: Express liefert `dist/` und `/join/:code`, `/host/:code`; Socket.IO auf demselben Port.
- `src/server/lobby.ts`: gesamte Raum-/Sitzungsverwaltung und Dispatch aller Socket-Events.
  `Room.members[0]` ist der Host (seat 0), Spieler sind `members.slice(1)`, `seat` = Index. Plätze werden nur durch Kicken in der Lobby frei, dann rücken die übrigen auf.
  `sessions: Map<token, Session>`; Räume und Sitzungen leben im Speicher bis zum Neustart.
- Anzeigetitel stehen in `src/shared/gameCatalog.ts` und in den Spielansichten. Sie weichen von den internen Namen ab, die unverändert bleiben (`kind`, Dateien, Events,
  Musik-Keys, CSS-Präfixe, Spec-Dateinamen): `hunt` = Mario Chase, `ghost-mansion`/`mansion` = Luigi's Ghost Mansion, `bomb` = Keep Talking and Nobody Explodes,
  `tavern` = Lügen (Liar's Deck, Dice, Poker; früher Liar's Bar), `party` = Mario Party (früher Ebbe & Flut, so noch in Kommentaren und Specs), `cah` = Cards Against Humanity, `draw` = Drawful, `scribble` = skribbl.io, `ice` = Bumper Balls, `eyes` = „Augen auf!“, `potato` = „Heiße Kartoffel“, `blast` = Bowser's Big Blast, `flags` = Shy Guy Says.
- Die Spielübersicht ordnet `gameCatalog.ts`: `gameCategories` und die Reihenfolge im Katalog sind die Anzeigereihenfolge, `1 gegen alle` steht zuletzt.
  Unter „Minispiele“ stehen oben die mit `sub: "mario-party"`. Die Karten tragen nur den Spielnamen.
- Standard ist eine kurze Partie: Bumper Balls, Augenmaß und Reaktionsduell (`duelRounds`, nicht `rounds`) mit einer Runde direkt in den Endstand, Mario Chase, Luigi's Ghost Mansion
  und Museums-Einbruch mit `rotation: false`. Die Setups am TV zeigen nur ein bis zwei Kernoptionen. Übrige Optionen (Rotation, Dauer, Zugzeit, echtes Deck, Demokratie, Modifikatoren …)
  gibt es weiter am Server mit festen Standardwerten und in den Tests, aber ohne Knopf; nicht als toten Code entfernen.
- Besetzung oder Sitze wählt der Host nur, wenn mehr Leute da sind als Plätze. In Lügen und Kniffel setzt sonst `src/client/useAutoSeats.ts` alle Verbundenen an den Tisch.
- Single Source of Truth ist die Spielinstanz am Server (`room.duel | room.quiz | room.hunt | room.bomb | room.heist`). Höchstens eine aktiv.
  Kein Spiel im Raum = Lobby/Spielauswahl.
- Nach jeder Änderung ruft das Spiel `notify()` → `update(room)` → jede Verbindung erhält `view` mit der
  vollständigen, rollenspezifischen `View` (`role: "host" | "player"`). Clients halten keinen eigenen Spielzustand.
- `src/shared/protocol.ts`: `View`, `ClientEvents`, `ServerEvents`, Spielzustandstypen. `src/shared/bomb.ts`: Typen,
  Konstanten und `ruleText()` von Keep Talking and Nobody Explodes.
- Keep Talking and Nobody Explodes: `src/server/bombGen.ts` (Seed-PRNG, `generate`, `accepts` als einzige Wertung, `check`
  zählt alle Bestätigungen durch), `src/server/bomb.ts` (Zustandsautomat mit 100-ms-Takt, `online(seat)`-Callback
  für Überbrücken und Host-Pause; vor dem Start Vorphase `setup` mit Host-Event `bomb(id, action)`, `hard` = Regeln mit Merkmalen, „Neue Bombe“ übernimmt `hard` und ruft in `lobby.ts` sofort `begin()`).
  Vorbereitung an TV und Handy in `src/client/Bomb.tsx` aus den Bausteinen in `show/`. Neue Regelvorlagen immer über `check` absichern, siehe `tests/bomb-gen.test.ts`.
- Cards Against Humanity (`kind: "cah"`, Spec `docs/cah-party-spec.md`): `src/shared/cah.ts` (Typen, `fill`/`capital` für Lückensätze),
  `src/server/cah/cah.ts` (Zustandsautomat mit 500-ms-Takt; `view(seat)` ist die einzige Stelle für Ansichten), `decks.ts` (prüft die
  Decks in `decks/*.json` beim Serverstart). Jede Aktion nennt den aktuellen `step`. Reines 2D, alles unter `.cah`. Drei Decks (`bissig`, `eskalation`, `sarkasmus-light`), Test prüft Umfang und Duplikate über alle Packs.
  Ton nur am TV: `src/client/cah/sound.ts` (`useCahSound` leitet Klänge aus Übergängen der Host-Ansicht ab, `output(ctx)`, `dispose()` beim Verlassen); Musik-Track `cah` in `music.ts`.
- Quizduell, Schätzspiel und Reaktionsduell: `src/server/quiz.ts` (`mode` unterscheidet Quiz und Schätzspiel) und `src/server/duel.ts`, Client in `src/client/quiz/` und `src/client/duel/`
  (`<Spiel>Game.tsx` routet zu `Screen.tsx` und `Pad.tsx`). Beide beginnen mit der Vorphase `setup` (Host-Events `quiz(id, action)` und `duel(id, action)`, `begin` nimmt alle dann Verbundenen auf);
  „Revanche“ und „Nochmal“ überspringen sie, `lobby.ts` ruft dann sofort `begin()`. Gemeinsame Bausteine stehen in `src/client/show/` (`Setup`, `Ranks`, `Encore`, `PadHead`, `Wait`, `Lost`; Wurzelklasse `.show`,
  Farben als Variablen je Spiel in `quiz.css` und `duel.css`). Ton nur am TV: `show/sound.ts` (`useShowSound`, gemeinsamer Audio-Context) spielt, was die reinen Funktionen `quiz/cues.ts` und `duel/cues.ts`
  aus zwei aufeinanderfolgenden Host-Ansichten ableiten (`tests/show-cues.test.ts`); die Töne stehen in `sound.ts` je Spiel. Im Duell endet die Runde nicht mit dem ersten Treffer: Der Sieg steht dann fest, `duelGrace` lässt den anderen Zeit für ihr eigenes `ms`. Vor „JETZT“ bleibt alles tief, damit niemand es für das Signal hält. Die 3D-Szenen (`studio/`, `duel/Stage.ts`) laden dynamisch und fallen auf SVG zurück.
- Museums-Einbruch (Spec `docs/museum-heist-3d-spec.md`): `src/shared/heist.ts` (Typen, Sichtlinien, Stationen),
  `src/server/heist.ts` (100-ms-Takt, geheimer Dieb-Zustand nur in `#secret`), `src/server/heistView.ts` (einzige
  Stelle für Projektionen). Der Dieb löst nie `notify()` aus; `tests/heist.test.ts` prüft Nichtinterferenz.
- Mario Chase (Spec `docs/lampionjagd-chase-spec.md`): `src/shared/huntMaps.ts` (Arenen als ASCII-Raster),
  `src/shared/hunt.ts` (Typen, Konstanten, Zonen, `sees` als einzige Sichtregel), `src/server/hunt.ts` (fester
  50-ms-Takt, Läufer nur in `#secret`), `src/server/huntView.ts` (einzige Stelle für Projektionen). Der Läufer löst nie
  `notify()` aus. Am TV schneidet `Cover.ts` ihn zusätzlich pixelgenau an Wänden ab, immer aus Sicht der Fängerfigur,
  nie der Kamera. Fängersteuerung in `src/server/huntSteer.ts` (Stickkurve, Lenkhilfe `guide`, Zielhilfe `aim`): Die Hilfen dürfen nur Grundriss und `seen` lesen,
  nie `#secret`. Bots lenken über `toward`, das die Kurve herausrechnet; nach Änderungen daran `tests/hunt-sim.test.ts` messen. `tests/hunt-maps.test.ts` prüft jede Arena, `tests/hunt-leak.test.ts` die Projektionen.
  Ton und Effekte (nur TV): `src/client/hunt/cues.ts` leitet alle Klänge rein aus der Host-Ansicht ab, `sound.ts` spielt sie.
  Teilchen am Läufer nur über `trail()` in `Fx.ts`, also als Mesh unter seiner Figur, sonst greift `Cover.ts` nicht.
  Aussehen: `looks.ts` hält Licht und Farben je Arena, `Walls.ts`, `portals.ts` und `Backdrop.ts` bauen daraus die Welt aus dem
  Raster. Nichts darf unter 2,6 m mehr als 8 cm (`proud`) in den Weg ragen. Wegen ACES tragen Böden, Rollenfarben und Effekte
  `toneMapped: false`, sonst verblassen sie.
  Drei Arenen (`garten`, `moor`, `hafen`): Kachelwirkungen stehen in `shared/hunt.ts` (`ground`, `paceAt`, `slides`, `solidFor(g, open, riding)` für Figuren,
  `opaque` für Sicht, Kamera, Boden und Verdeckung; Rutschen sind einsehbar), Aussehen je Arena in `looks.ts`, Boden-Overlays, Nebel und Rutsch-Torbögen in
  `tiles.ts`. Eine neue Arena braucht: Raster in `huntMaps.ts` (Test `hunt-maps.test.ts`), Look in `looks.ts`, Wahrzeichen in `Landmarks.ts`,
  `arenaTempo` und eine Messreihe mit `tests/hunt-sim.test.ts`. Rotation und Serien: `Hunt.rounds/preview()` über `planRound` aus `heistRotation.ts`;
  Befehle `rotation`, `next`, `end`. Browserprüfung: `node scripts/hunt-browser.mjs [Ordner] [1|2]` (beide Teile gleichzeitig möglich, mit Grafikkarte `ANGLE=d3d11`; Prüfhaken `window.__probeEnabled` in `scene.ts`).
  Ausfälle (Spec 2.9): `Hunt.halt()` leitet die Pause jeden Takt aus dem Verbindungsstatus ab (Host > Läufer > Team), `command`/`stick` prüfen dagegen; getrennte Fänger laufen durch `drop()`. Beweise: `tests/hunt-m4.test.ts`, `tests/hunt-leak.test.ts` mit `tests/hunt-proof.ts` (`audit` prüft jede Ansicht, auch im Browserlauf).
- Kniffel (Modi Klau-Kniffel und Klassik, `kind: "kniffel"`, Spec `docs/kniffel-tavern-spec.md`): `src/shared/kniffel.ts` (Typen und reine Regeln: `options` ist die einzige Wertung im Klau-Modus, `classicOptions`/`classicTotals` in Klassik), `src/server/kniffel.ts` (100-ms-Takt mit eigener Spielzeit, Autopilot nach Zeitablauf oder 10 s Offline, Reaktionen mit Pause je Platz). Klassik hat eigene Blöcke in `sheets`, `sheet` bleibt dann leer. Ton nur am TV: `src/client/kniffel/sound.ts` (`useKniffelSound` leitet Klänge aus Übergängen der Host-Ansicht ab, bleibt nach dem Wiederverbinden kurz stumm). CSS-Klassen für Effekte nie `kniffel` nennen, das ist die Wurzelklasse.
- Casino (`kind: "casino"`, Spec `docs/casino-spec.md`): `src/server/casino/casino.ts` (Zustandsautomat, ein 100-ms-Takt für alle Fristen), `ledger.ts` (einzige Stelle, die Konten ändert; Einsätze werden
  gebunden, nicht abgebucht), `view.ts` und `view()` je Tisch (einzige Projektionen), `games/<tisch>.ts` (Regeln, ohne Zugriff auf Konten). Neuer Tisch: Typ in `shared/casino/` und je ein Eintrag in den drei
  `Record<TableKind, …>`-Registries (`games/`, `client/casino/tables/`, `client/casino/scene/`). `paused` wird aus den Verbindungen abgeleitet, Offline-Fristen laufen über `ctx.away(seat)`.
  Client: Zeit immer über `clock.now()` aus `client/casino/clock.ts`, nie `performance.now()`, sonst läuft die Anzeige in der Pause weiter. Nur `scene/` importiert `three`.
  Rakete und Derby sind Außenkulissen (`Look.sky`) mit eigenem Licht und Himmel; `scene/craft.ts` hält Oberflächen, `loft`/`strut`/`join` und die weichen Schwaden (`billows`), Bauteile stehen in `launch.ts`, `horses.ts` und `racecourse.ts`.
- Drawful (`kind: "draw"`, Spec `docs/draw-bluff-spec.md`): `src/shared/draw.ts` (Typen, Punkte, Paletten; `readStroke` ist die einzige Strichprüfung, `tooClose` der Titelvergleich, `display` vereinheitlicht Titel),
  `src/server/draw/draw.ts` (250-ms-Takt; `view(seat)` ist die einzige Stelle für Ansichten, `closeIfDone` die einzige für Phasenende mit Schonfrist), `prompts.ts` (prüft `prompts/*.json` beim Serverstart, liest `custom.local.json` je Partie).
  `strokes` löst nie `notify()` aus. `paused` und `waiting` werden aus den Verbindungen abgeleitet; Uhren am Client nur über `useClock` in `client/draw/util.ts`. In der Pause bleibt die Handy-Eingabe gemountet, sonst gingen Text und laufender Strich verloren. Ton nur am TV: `src/client/draw/sound.ts`.
- skribbl.io (`kind: "scribble"`, Spec `docs/scribble-spec.md`): `src/shared/scribble.ts` (`readInk` prüft Strichstücke, `applyInk` hängt sie an Server und Handy gleich an, `judge` ist die einzige Wertung, `hintsAt` der Zeitplan der Hinweise),
  `src/server/scribble/scribble.ts` (250-ms-Takt; `view(seat)` ist die einzige Stelle für Ansichten), `words.ts` (prüft `words/*.json` beim Serverstart, liest `custom.local.json` je Partie). Striche, Fehltipps und „knapp daneben“ gehen über
  `push(seat)` als volle Ansicht an einzelne Plätze, nie über `notify()`. Am Handy gilt nach jeder Unterbrechung `me.strokes` vom Server. `fit`, `simplify`, `titleKey` und die Strichgrenzen kommen aus `draw`: Änderungen dort wirken auch hier. Ton nur am TV: `src/client/scribble/sound.ts`.
- Bumper Balls (`kind: "ice"`, Spec `docs/ice-arena-3d-spec.md`): `src/shared/ice.ts` (Typen, alle Spielwerte, `floeAt` als einziger Zeitplan der Scholle), `src/server/ice/physics.ts` (reine Kreis-Physik),
  `src/server/ice/ice.ts` (50-ms-Takt; `advance()` rechnet genau einen Tick, `view(seat)` ist die einzige Stelle für Ansichten). `paused` und `waiting` werden aus den Verbindungen abgeleitet; in Pause und Vorlauf (`thaw`) steht `tick`, also auch jede Frist.
  Bei einer Runde entfällt `roundEnd`, `falls` steht dann auch im Endstand, und `start` nach so einer Partie beginnt in `lobby.ts` sofort die nächste („Nochmal“).
  Client: 3D-Bühne und `Plan.tsx` (2D ohne WebGL) lesen beide aus `motion.ts`, das 75 ms in der Vergangenheit zeichnet. Von der eigenen Pause erfährt der TV nichts, er erkennt sie nur an der Lücke. Ton nur am TV: `src/client/ice/sound.ts`. Nur `scene/` importiert `three`.
  Kulisse (`scene/Shore.ts`) bleibt außerhalb der Startscholle, sie rückt bei wenigen Spielern heran. Rot auf dem Eis nur für die Bruchwarnung.
- Augen auf! (`kind: "eyes"`, Spec `docs/eyes-open-spec.md`): `src/shared/eyes.ts` (Typen, alle Spielwerte, `pointsFor`), `src/shared/eyesSets.ts` (Kulissen mit Kamera, Stellplätzen und Namen für Server und Client),
  `src/server/eyes/scene.ts` (`makeRound`, rein aus dem `Rng`), `ask.ts` (Fragen; `holds` prüft als einzige Stelle, was stimmt), `eyes.ts` (100-ms-Takt, Plan und Lösung nur in `#secret`), `view.ts` (einzige Projektionen). Den Plan bekommt nur der TV, Szene B erst hinter dem Vorhang.
  Eine Pause in `intro` oder `watch` beginnt dieselbe Runde mit neuer Szene, in `answer` und `reveal` geht es an derselben Stelle weiter. Inhalte der Bühne hängen deshalb am Schritt ihres `intro`, nicht an der Rundennummer (`Stage.tsx`).
  Client: `timeline.ts` und `reveal.ts` sind reine Funktionen der Szenenzeit, 3D (`scene/scene.ts`) und 2D-Ersatz (`scene/flat.ts`) lesen beide daraus. Ton nur am TV: `src/client/eyes/sound.ts`, in `watch` bewusst ohne Klänge zu Ereignissen.
- Heiße Kartoffel (`kind: "potato"`, Spec `docs/hot-potato-spec.md`): `src/shared/potato.ts` (Typen, alle Spielwerte, `swipeDir` und `barAt` für Handy und Server), `src/server/potato/fuse.ts` (Zündzeit aus vier unabhängig gezogenen Abschnitten,
  `heatAt` ist die einzige Stelle, an der daraus etwas nach außen geht), `tasks.ts` (`makeTask`, `check` als einzige Wertung), `potato.ts` (100-ms-Takt, `view(seat)` ist die einzige Stelle für Ansichten). Läuft die Zündzeit im Flug ab, darf sich bis zur Landung keine Ansicht ändern.
  `paused` und Autopilot (`auto`) werden aus den Verbindungen abgeleitet. Bild, Ton und Musik hängen nur an `heat`, nie an der Zeit in einer Stufe, sonst ließe sich die Explosion ablesen.
  Client: `motion.ts` und `bits.ts` sind rein, 3D (`scene/`) und 2D-Ersatz (`Plan.tsx`) lesen beide daraus. Umriss und Mienen der Kartoffel stehen nur in `face.ts`, auch das Handy (`PotatoArt.tsx`) zeichnet daraus. Ton nur am TV: `src/client/potato/sound.ts`. Nur `scene/` importiert `three`. Publikum und Beiwerk des Gartens stehen in `scene/Garden.ts`, auch sie reagieren nur auf `heat`.
- Bowser's Big Blast (`kind: "blast"`, Spec `docs/bowsers-big-blast-spec.md`): `src/shared/blast.ts` (Typen, alle Spielwerte, die acht Zünder mit Farbe und Symbol; `plungersFor` muss ein Vielfaches der aktiven Spieler liefern, sonst ist die Reihenfolge unfair),
  `src/server/blast/blast.ts` (100-ms-Takt, `view(seat)` ist die einzige Stelle für Ansichten). Der scharfe Zünder steht nur in `#armedIndex`; ob es knallt, entscheidet erst `resolve()` am Ende von `suspense`. Bis dahin darf weder Ansicht noch Dauer vom Ergebnis abhängen.
  `paused` wird aus den Verbindungen abgeleitet, die Schonfrist zählt je Platz die Zeit am Stück getrennt. Die Zuspitzung bei den letzten zwei Zündern hängt in Bild, Ton und Musik nur an `isTight`.
  Client: Canvas 2D ohne `three`, `motion.ts` rechnet alles aus Phase und Spielzeit, Teilchen nur aus ihrem Alter (`chance`). Unbewegtes gehört in `paint/backdrop.ts`, Köpfe und Schilder liegen als DOM darüber. Ton nur am TV: `sound.ts`.
- Punktlandung (`kind: "pinpoint"`, Spec `docs/pinpoint-spec.md`): `src/shared/pinpoint.ts` (Typen, alle Spielwerte, sämtliche Bahnen als geschlossene Formeln; `tapValue`/`holdValue` messen, `judge` ist die einzige Wertung),
  `src/server/pinpoint/plan.ts` (Folge und Rundenwerte, rein aus dem `Rng`), `pinpoint.ts` (50-ms-Takt nur für Fristen, gewertet wird die Eingangszeit; `view(seat)` ist die einzige Stelle für Ansichten). `idealMs` nie in eine Ansicht geben.
  Zeit: `pinpointSync` gleicht die Uhren ab, Tippen schickt `at` in Serverzeit, Halten die Dauer; beides begrenzt der Server auf `lagMs`. Drücken und Abbrechen gehen über `push(seat)`, nie über `notify()`, sonst wüsste der TV, dass jemand hält.
  Eine Pause in `intro` oder `play` beginnt dieselbe Disziplin mit neuen Werten, in `reveal` steht nur die Uhr. In Halte-Disziplinen darf sich während `play` nichts bewegen oder klingen, woran man Sekunden abzählen kann (Spec 3.4).
  Client: Canvas 2D ohne `three`, je Disziplin ein Zeichner in `stage/`; `timing.ts` teilen sich Bild und Ton, `fx.ts` rechnet Teilchen nur aus ihrem Alter. Neue Disziplin: Eintrag in `pinDisciplines`, `inputOf`, `halfOf`, `pinTexts`, Formeln, `planCourse`, Zeichner in `Stage.tsx`, Klänge in `cues.ts`. Ton nur am TV: `sound.ts`.
  Kulissen malt `backdrop()` in `craft.ts` einmal und kopiert sie danach; alles Unbewegte gehört dort hinein, sein Schlüssel muss jeden Wert nennen, von dem das Bild abhängt. Neue Disziplin zusätzlich: Zeichen in `Icon.tsx`, Farben unter `[data-kind]` in `pinpoint.css`.
- Blinde Stoppuhr (`kind: "stopwatch"`, Spec `docs/blind-stopwatch-spec.md`): `src/shared/stopwatch.ts` (Typen, alle Spielwerte, `judge` als einzige Wertung, sie rundet vor dem Werten), `src/server/stopwatch/plan.ts` (`planRound`: Zielzeit und Störplan, rein aus dem `Rng`),
  `stopwatch.ts` (50-ms-Takt nur für Fristen, gewertet wird die Eingangszeit; Stoppzeiten nur in `#secret`, `view(seat)` ist die einzige Stelle für Ansichten). In `run` steht keine aktuelle Zeit in der TV-Ansicht, sonst verriete jeder Stopp seinen Zeitpunkt.
  Eine Pause in `countdown` oder `run` beginnt dieselbe Runde mit neuer Zielzeit und neuem Störplan, in `reveal` und `roundEnd` steht nur die Uhr. Die Uhr am Client kommt aus `pinpoint/clock.ts` mit dem Event `stopwatchSync`.
  Während `run` darf sich nichts gleichmäßig bewegen oder klingen, woran man Sekunden abzählen kann: Musik schweigt, Scheinwerfer stehen, Fake-Ziffern und Metronom meiden den echten Gang (Spec 4.2).
  Client: Canvas 2D ohne `three`. `cues.ts` und `beam.ts` sind rein und tragen den Zeitplan der Auflösung für Bild und Ton, `paint.ts` zeichnet, Marker und Karten sind DOM (`Stage.tsx`, `Cards.tsx`). Ton nur am TV: `sound.ts` plant alle Klänge einer Runde schon im Countdown, `roundKey` entscheidet, wann sie abgebrochen werden.
- Perfect Slice (`kind: "slice"`, Spec `docs/perfect-slice-spec.md`): `src/shared/sliceShapes.ts` (Umrisse als Vielecke, zugleich die gewertete Fläche), `src/shared/slice.ts` (Typen, alle Spielwerte; `poseOf` ist die einzige Lage der Figur, `readLine` die einzige Strichprüfung, `revealPlan` der Zeitplan für Bild und Ton),
  `src/server/slice/geometry.ts` (`split` misst den Anteil exakt, absichtlich nur am Server), `slice.ts` (100-ms-Takt, Figur und Schnitte nur in `#secret`; `view(seat)` ist die einzige Stelle für Ansichten). Im Countdown fehlt die Figur in jeder Ansicht, Ergebnisse bekommen Handys erst ab `settled`.
  Client: Canvas 2D ohne `three`. `motion.ts` ist rein, `scene.ts` malt Figur und Hälften einmal in Ebenen und kopiert sie danach, für TV und Handy gleich. Hintergrund in `bench.ts`. Ton nur am TV: `cues.ts` (rein) und `sound.ts`.
  Neue Figur: Umriss in `sliceShapes.ts` (Regeln in Spec 2.4: einfach geschlossen, keine Löcher, keine Spiegelachse), Zeichnung in `art.ts`; `tests/slice.test.ts` prüft Form, Größe und Lage und nennt die Zahl der Figuren.
- Monopoly (`kind: "monopoly"`, Spec `docs/monopoly-spec.md`, Anleitung für eigene Inhalte `docs/monopoly-customization.md`): `src/shared/monopoly.ts` (Typen, Fristen, reine Regeln für Server, Bot und Anzeige), `src/server/monopoly/editions.ts` (lädt, vererbt und prüft `editions/*.json`),
  `assets.ts` (Dateiliste aus `dist/assets/monopoly`, der Client lädt nur, was darin steht), `bank.ts` (einzige Stelle, die Konten und Besitz ändert), `monopoly.ts` (100-ms-Takt; `can(seat)` ist zugleich Serverprüfung, Handyknöpfe und Bot-Auswahl), `view.ts` (einzige Projektion). Kartenstapel nur in `#secret`, gewürfelt wird erst bei `roll`.
  `paused` wird aus den Verbindungen abgeleitet (TV weg oder kein Mensch mehr verbunden), für Getrennte entscheidet nach `awayMs` der Autopilot `cover`. Kein Regelcode kennt eine Edition-ID; Begriffe der Edition (`labels`) stehen in Sätzen nur im Nominativ.
  Client: Nur `scene/` und `themes/` importieren `three`. Ein Theme ist eine Datei `themes/<name>.theme.ts`; `Plan.tsx` ist der 2D-Ersatz. Ton nur am TV: `cues.ts` (rein) und `sound.ts`.
- UNO (`kind: "uno"`, Spec `docs/uno-spec.md`, Anleitung für eigene Inhalte `docs/uno-customization.md`): `src/shared/uno.ts` (Typen, Fristen, reine Regeln `playable`, `stacks`, `jumps`, `effectsFor`), `src/server/uno/editions.ts` (lädt, vererbt und prüft `editions/*.json`), `assets.ts` (Dateiliste aus `dist/assets/uno`),
  `uno.ts` (100-ms-Takt; `can(seat)` ist zugleich Serverprüfung, Handyknöpfe und Bot-Auswahl), `view.ts` (einzige Projektion), `auto.ts` (`suggest` allein aus `view(seat)`: Bots, abgelaufene Wahl und Autopilot). Hände und Nachziehstapel nur in `#secret`.
  `play`, `uno` und `catch` prüfen nicht `step`, sondern Kartennummer bzw. Handstand, sonst gingen schnelle Tipps verloren. `paused` wird aus den Verbindungen abgeleitet (TV weg oder kein Mensch am Tisch verbunden), für Getrennte entscheidet nach `awayMs` der Autopilot `cover`; er wirft nie dazwischen und erwischt niemanden.
  Client: Nur `scene/` und `themes/` importieren `three`, ausgenommen `*.cards.ts`; `Flat.tsx` ist der 2D-Ersatz. Ton nur am TV: `cues.ts` (rein) und `sound.ts`. `tests/uno.test.ts` teilt vorgegebene Lagen über einen gerechneten Zufall aus.
- Shy Guy Says (`kind: "flags"`, Spec `docs/shy-guy-says-spec.md`): `src/shared/flags.ts` (Typen, `tempos` mit Tempo und Finten je Stufe, `judge` als einzige Wertung), `src/server/flags/beat.ts` (`drawBeat` würfelt einen Takt erst im Moment des Signals),
  `src/server/flags/flags.ts` (ein `setTimeout` bis zur nächsten Frist, höchstens 100 ms; gewertet wird die Eingangszeit; `view(seat)` ist die einzige Stelle für Ansichten). Kommende Takte gibt es nirgends, jede Bewegung der Flaggen geht einzeln hinaus. Bis zum Einziehen muss eine Finte in Ansicht, Bild und Ton einem echten Kommando gleichen, `kind` steht nie in einer Ansicht.
  Ein Druck geht über `push(seat)` nur an das eigene Handy und den TV, nie über `notify()`. `step` steigt je Phase, nicht je Takt. `paused` wird aus den Verbindungen abgeleitet; in `countdown` und `play` verfällt der Takt, danach folgt ein Countdown im selben Stand.
  Client: Canvas 2D ohne `three`, Zeichenhilfen und Teilchen kommen aus `pinpoint/stage/` (`craft.ts`, `fx.ts`): Änderungen dort wirken auch hier. `motion.ts` ist rein, Bild und Ton nehmen `tickGap` daraus. Die Köpfe sind DOM, ihre Lage setzt die Bildschleife in `Stage.tsx`. Das Handy zeigt nie Flaggenstellung oder Tempo. Ton nur am TV: `cues.ts` und `sound.ts`.
- Look Away (`kind: "lookaway"`, Spec `docs/look-away-spec.md`): `src/shared/lookaway.ts` (Typen, alle Spielwerte, `resolve` ist die einzige Wertung, `openCount` die einzige Stelle für die Eskalation), `src/server/lookaway.ts` (50-ms-Takt;
  `view()` ist für alle Plätze gleich, was dort steht, ist öffentlich). Wahlen liegen bis „3!“ nur in `#looks`, der Ansager zieht erst beim Wechsel zu `reveal`. `paused` wird aus den Verbindungen abgeleitet; eine Pause in `choose` beginnt denselben Takt neu, Fänger und Sperren bleiben.
  Client: `timeline.ts` hält Abschnitte (`useBeat`) und Licht (`beamsOf`, `glowOf`) als reine Funktionen der Zeit, `Lights.tsx` zeichnet daraus den Canvas hinter den Boxen. Die Ansicht kennt das Ergebnis schon ab „3!“, gezeigt wird es erst nach `hitAt`: Vorher darf nichts darauf hindeuten, auch nicht Punkte oder die Zahl der Lichter.
  Am Handy darf nach dem Tipp nichts verraten, welche Taste es war (Fokus, `:hover`). Ton nur am TV: `cues.ts` und `sound.ts` über `useShowSound`, für eine einzelne Wahl gibt es keinen Klang.
- Balloon Burst (`kind: "balloon"`, Spec `docs/balloon-burst-spec.md`): `src/shared/balloon.ts` (Typen, alle Spielwerte, `score` als einzige Wertung, `pctAt`/`runAt`/`endsAt` für die Auflösung), `src/server/balloon.ts` (100-ms-Takt nur für Fristen, gewertet wird die Eingangszeit;
  `view(seat)` ist die einzige Stelle für Ansichten). `burstMs`, Haltedauern und kommende Typen liegen in `#secret`. An der Grenze selbst darf nichts geschehen, Fristen hängen nur am öffentlichen `maxMs`; `tests/balloon.test.ts` vergleicht dafür zwei Partien mit verschiedener Grenze. Drücken und Abbrechen gehen über `push(seat)`, nie über `notify()`.
  Eine Pause in `countdown` oder `pump` beginnt dieselbe Runde mit neuer Grenze, in `reveal` und `roundEnd` steht nur die Uhr. Während `pump` müssen am TV alle Stationen gleich aussehen und gleich klingen, am Handy hängt das Druckgefühl nur an der eigenen Haltedauer.
  Client: Canvas 2D ohne `three`; `draw.ts` zeichnet alles aus der Zeit in der Phase und nutzt Helfer aus `pinpoint/stage/` (Änderungen dort wirken auch hier). Neuer Ballon-Typ: `balloonKinds`, `balloons` und `looks` in `draw.ts`. Ton nur am TV: `sound.ts`, eingebunden in `Screen.tsx`.
- Mario Party (`kind: "party"`, Spec `docs/party-board-spec.md`): `src/shared/party.ts` (Typen, alle Spielwerte, `nextOf`, `distance`, `ranking`), `src/shared/partyBoards/` (je Brett Graph und eigene Werte; Türme rechnen nur `investIn` und `raidIn`),
  `src/server/party/party.ts` (50-ms-Takt, einzige Stelle, die Münzen, Perlen und Positionen ändert; `view(seat)` ist die einzige Stelle für Ansichten), `boards/` (Brettregeln hinter `BoardRules`, `party.ts` kennt kein einzelnes Brett), `bonus.ts` (Minispiel am Rundenende: die echten Server-Klassen von `flags`, `lookaway`, `balloon`, `stopwatch`, `blast`, `slice`, `ice` und `potato` mit einer Runde, als Beutel gemischt; die Platzierung dort ist die Zugfolge der nächsten Runde; Handys senden ihre Aktion als `bonus` über `party`, Bots und Client
  `party/Mini.tsx` nutzen Adapter und Komponenten der Spiele, `Embedded` blendet deren Endstand-Knöpfe aus. Eine Änderung an Ansicht oder Aktionen dieser Spiele wirkt auch hier).
  Das Ziel heißt intern überall `pearl`, für Spieler je Brett anders: `treasures` in `party/parts.tsx` (Wörter samt Artikel) und `TreasureArt` (Zeichen). Feldformen je Brett stehen in `scene/fields.ts` und `BoardMap.tsx`.
  `auto.ts` (`suggest`) entscheidet für Bots und den Autopiloten (Entscheidungen auf dem Brett haben keine Frist), allein aus `view(seat)`. Eine neue Frage braucht dort einen Fall, sonst wird sie übersprungen. `paused` und `auto` werden aus den Verbindungen abgeleitet; Perlen aus Türmen werden nie gespeichert (`pearls = directPearls + towerPearls`).
  Client: `motion.ts`, `fx.ts` und `cues.ts` sind rein, 3D (`scene/`) und 2D-Ersatz (`BoardMap.tsx`) lesen beide daraus. Nur `scene/` importiert `three`. Ton nur am TV: `sound.ts`. `tests/party.test.ts` stellt Lagen direkt her und gibt die Zufallswerte vor.
- Lobby-Bots (Spec `docs/bots-spec.md`): `src/server/bots/` mit `manager.ts` (ein `BotManager` je Raum, `sync()` am Ende von `update(room)`; plant nur, gehandelt wird allein aus Timern), `registry.ts` (Feld → Adapter)
  und `games/<feld>.ts`. Bots sind normale `members` mit `bot: true` ohne Verbindung und Token; „online“ heißt in `lobby.ts` deshalb immer `present(member)`, nie `!!connection`. Ohne laufendes Spiel sitzen sie hinter den Menschen (`arrange`).
  Adapter sehen nur fertige Ansichten (`view(seat)`, in den Spielen aus `tvFields` auch `view(0)`), nie eine Spielinstanz, und handeln über `dispatch` wie ein Handy. Zug-Spiele: `cue`/`act`; Echtzeitspiele: `every`/`act` mit einem Intervall je Raum,
  Wegsuche in `nav.ts`. Wirft ein Adapter, ruht der Bot bis zur nächsten Partie. Am Client steht `<BotTag seat />` neben Namen. `BOTS=off` schaltet alles ab.
- Host-Rechte am Handy: höchstens eine Person je Raum (`room.deputy`, hängt an der Sitzung). Ihr Handy schickt Host-Befehle als `remote(order)`; `command(by, order)` in `lobby.ts` ist die einzige Stelle, die sie ausführt, für TV und Handy gleich.
  Neue Host-Events gehören in `hostEvents` (`protocol.ts`) und dorthin. `src/server/desk.ts` (`deskOf`) stellt je Spiel die Knöpfe zusammen (Setup, nächster Schritt, Beenden) und gibt nur Beschriftungen und Befehle heraus, nie Spieldaten, denn die TV-Ansicht kann Geheimes enthalten.
  Client: `HostPanel.tsx` (Spielerliste und Spielauswahl für TV und Handy), `Remote.tsx` (Lobby-Teil, Leiste, Bedienfeld), `tvSound.ts` (Ton am TV vom Handy aus). Die Leiste ist 52 px hoch: Controller rechnen ihre Höhe mit `calc(100dvh - var(--remote, 0px))`.
  Startet das Handy ein Spiel, klickt am TV niemand; Ton deshalb beim Einhängen freischalten, wenn `gestured()` (`settings.ts`) zutrifft.
  Kicken (`kick`) nur ohne laufendes Spiel, weil Spiele sich Plätze merken: Token weg, Verbindung bleibt, Event `kicked`.
- Einstellungsmenü (TV, jedes Spiel): `src/client/GameMenu.tsx` + `gameMenu.css`, in `main.tsx` für den Host eingebunden,
  sobald ein Spiel läuft. Lautstärke und Stummschaltung (`couch:volume`, `couch:muted`) zentral in `src/client/settings.ts`; die Spiele haben keine eigenen Ton-Knöpfe mehr: Web-Audio-Code
  verbindet mit `output(ctx)` statt `ctx.destination`, sonst wirkt der Regler nicht. „Spiel beenden“ = Event `leave(id)`
  (nur Host, ID muss zum laufenden Spiel passen) → `dispose()` aller Spiele und Rückkehr zur Auswahl. Neue Spiele brauchen
  `dispose()`, das alle Timer stoppt, und einen Eintrag in `lobby.ts` (`leave`) und der ID-Liste in `main.tsx`.
  Das Zahnrad liegt unten links (48 px), in der Kneipe oben rechts (`body:has(.tavern)` in `gameMenu.css`): eigene HUD-Elemente dort freihalten.
- `src/client/hunt/models.ts` (Baukasten `kit()`) nutzen alle 3D-Szenen des Projekts, nicht nur Mario Chase.
- `src/client/main.tsx`: ein globaler Socket, `App` routet anhand von `view.role` und dem aktiven Spielfeld
  auf Bildschirm- oder Controllerkomponente; enthält auch Host-Lobby und Spielauswahl.

## Sitzung, Reconnect, Disconnect
- `enter` mit `create | join | resume` → Antwort `{ token, view }` oder `{ error }` (deutsche Fehlermeldung).
- Token liegt in `localStorage` unter `couch:/host/CODE` bzw. `couch:/join/CODE`; niemals in URL, QR-Code oder Logs.
- Neue Verbindung derselben Sitzung trennt die alte (`previous.disconnect(true)`); Handler prüfen immer
  `active?.connection === socket`, damit späte Disconnects die neue Verbindung nicht abmelden.
- Disconnect setzt nur `connection = undefined` (Offline). Spiele laufen weiter; Timer liegen am Server.

## Lebenszyklus eines Minispiels
1. Lobby: kein Spiel im Raum, Spieler wählen Figur (`character`, nur ohne laufendes Spiel).
2. Host sendet `start(previousId, kind, …)`. Server prüft: Host-Sitzung, `previousId` = ID des aktuellen Spiels,
   dessen `phase === "finished"` (oder kein Spiel), ≥ 2 Online-Spieler. Teilnehmer = zu diesem Zeitpunkt online.
3. Optionale Vorphase (z. B. Hunt `brief`: Karte/Rollen), dann Runden mit Server-Timern.
4. `phase: "finished"` → Endstand. Revanche = `start(id, gleicher kind)` → neue Instanz, neue ID, Punkte 0.
   `start(id, "lobby")` löscht das Spiel → zurück zur Spielauswahl.
5. Spätere Beitritte sehen „Du bist bei der nächsten Partie dabei.“

## Neues Minispiel hinzufügen (Checkliste)
Referenz für ein einfaches Rundenspiel: Reaktionsduell (`src/server/duel.ts`, `src/client/duel/`,
`src/client/show/`, `tests/duel.test.ts`).
1. **Server** `src/server/<spiel>.ts`: Klasse mit `constructor(players: {seat,name}[], notify)`, `id = randomUUID()`,
   `phase` inkl. `"finished"`, `view(seat)` für rollenspezifische Daten (geheime Infos pro Seat filtern).
   Jede Eingabemethode prüft Spiel-ID, Runde, Phase und Teilnahme (`seat` in Teilnehmern) und ignoriert alles
   andere stillschweigend. Timer mit `.unref()` und `clearTimeout`/`clearInterval` sauber halten.
   Zufall über `node:crypto` (`randomInt`, `randomUUID`).
2. **Protokoll** `src/shared/protocol.ts`: `<Spiel>State`-Typ, optionales Feld in `View`, neues Event in
   `ClientEvents`, `kind` in `start` erweitern. Nur erasable TypeScript (kein `enum`, keine Parameter-Properties),
   Importe mit `.ts`-Endung, `import type` für Typen.
3. **Lobby** `src/server/lobby.ts`: Feld in `Room` und `gameFields`, in `view()` für Host und Spieler, `kind` in `start` validieren,
   andere Spiele beim Start löschen. Spiel-Events in `gameEvents` (`bots/types.ts`, dort auch `GameField`) eintragen und als Fall in `dispatch` behandeln;
   der Guard `active?.connection === socket` steht dort schon in der Schleife. Identität immer aus der Sitzung (`who.seat`), nie aus dem
   Payload. Payloads wie untrusted Input validieren.
4. **Client** Ordner `src/client/<spiel>/` mit eigener CSS-Datei, für Vorphase, Endstand und Handy-Kopfzeile möglichst die Bausteine aus `src/client/show/`:
   `<Spiel>Screen` (TV, erhält `players` und Start/Revanche-Callback) und `<Spiel>Pad` (Handy, erhält `player`,
   `available` und Aktions-Callbacks). In `main.tsx` routen und in der Spielliste von `Host` eintragen.
5. **Tests** `tests/<spiel>.test.ts`: Regeln mit `t.mock.timers` und ggf. gemocktem `performance.now`;
   Socket-Ablauf nach Muster `tests/lobby.test.ts` / `tests/hunt-socket.test.ts`.
6. **Handy mit Host-Rechten**: Fall in `src/server/desk.ts` (jede Option und jeder Knopf, den der TV dem Host zeigt); `tests/remote.test.ts` geht den ganzen Katalog durch.
7. **Bots**: Adapter `src/server/bots/games/<feld>.ts`, Eintrag in `registry.ts`, eine Zeile in `cases` von `tests/bots.test.ts` (Durchlauf bis zum Endstand)
   und `<BotTag>` an den Namen. Ohne Adapter startet das Spiel trotzdem, die Bots tun dann nichts.
8. **README**: Spielregeln-Abschnitt und tatsächlich ausgeführte Prüfungen ergänzen.

## Mobile-/UI-Regeln
- Deutschsprachig, große Touchflächen, lesbar auf ~390 × 844 (Handy) und 1280 × 720 (TV). Beide prüfen.
- Controls bei `!available` (offline oder Verbindungsaufbau) deaktivieren und Status sichtbar machen.
- Zeitkritische Taps: `onPointerDown` (sofort) plus `onClick` mit `e.detail === 0` (Tastatur); kein reines `onClick`.
- Hochfrequente Eingaben (Stick, Buzzer) über `socket.volatile.emit`, einzelne wichtige Aktionen normal emitten.
- Spielflächen: `touch-action: none|manipulation`, `user-select: none`, `-webkit-tap-highlight-color: transparent`,
  Kontextmenü unterdrücken, `svh`/`dvh` statt `vh`, `env(safe-area-inset-*)` beachten.
- Feedback nur aus Serverzustand anzeigen (kein optimistisches Punktezählen). `aria-live` für Statusänderungen.
- Globale Styles in `src/client/style.css` treffen nackte Elemente (`button`, `section`, `em`, `b`, `i`) –
  eigene Komponenten unter einer Spielklasse scopen und bewusst überschreiben. `<i>` nicht als Deko-Element
  verwenden (wird gedreht und gelb). Klassennamen wie `.finale` nicht für Phase und Modul doppelt vergeben.
- Quelldateien haben im Arbeitsverzeichnis CRLF (`core.autocrlf=true`); beim Skript-Editieren erhalten.
- Farbe je Spielerplatz konsistent zwischen TV und Handy (siehe `colors` in `src/client/duel/Booths.tsx`).
  Ausnahme Mario Chase: Dort zählt die Rolle, weil die Platzfarben den Zonenfarben gleichen. Farbe und Symbol der
  Fänger kommen aus `chaserLooks` in `src/shared/hunt.ts`, ebenfalls gleich auf TV und Handy.
- Figuren über `Avatar`/`Face` aus `src/client/Character.tsx`.
- 3D (Three.js) nur auf dem TV: per dynamischem `import()` laden, bei Fehler oder `webglcontextlost` auf
  SVG/2D-Fallback wechseln, `dispose()` beim Unmount, `prefers-reduced-motion` respektieren. Handys laden kein 3D.

## Bekannte Altlasten (beim Anfassen beachten, nicht ungefragt refaktorieren)
- Kein Spiel-Registry/Interface: jedes Spiel erfordert Änderungen in `lobby.ts`, `protocol.ts` und `main.tsx`.
- `start` hat den Default-`kind` `"duel"`; nur `tests/lobby.test.ts` nutzt ihn noch.
- Quiz und Schätzspiel teilen sich `Quiz` (`mode`), Hunt hat mit `hunt` und
  `huntStick` zwei eigene Events.
- Räume/Sitzungen werden nie aufgeräumt; Plätze verlassener Spieler bleiben belegt, bis der Host sie kickt.
- Geht der Host-Token im Browser verloren, ist der Raum verwaist (nur der ursprüngliche Host-Browser kann fortsetzen).
- `update(room)` sendet stets alle Views an alle; Mario Chase und Luigi's Ghost Mansion tun das mit
  20 Hz. Für Echtzeitspiele Payload klein halten.
