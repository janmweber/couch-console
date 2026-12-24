# Super Mario Bros. – technischer Entwurf für Couch Console

Stand 14.12.2026 · Spielkennung `platformer` · 1–4 Handys und ein gemeinsamer TV

Das Team durchquert drei seitlich scrollende Strecken einer windbetriebenen Werkstatt. Eine Figur am Fahnenmast bringt alle weiter. Alle vier Kuriere haben dieselbe Physik. Eigene Silhouetten (Fliegerbrille, Schal, Kappe, Zöpfe), Sitzfarbe und Platznummer machen sie auch beim Kreuzen erkennbar. Figuren, Animationen, Musik und Karten werden eigenständig gestaltet. Seit dem 24.12.2026 heißt das Spiel im UI „Super Mario Bros.“ (vorher „Sprungwerk“). Der vorgegebene Ordnername bleibt als technischer Pfad erhalten.

## Einbindung und Setup

Grundlage sind AGENTS.md und CLAUDE.md auf main von janmweber/couch-console. Mario Chase liefert das Muster für Vorphase, Rollenansichten und laufende Synchronisation (src/server/hunt.ts, src/client/hunt/HuntGame.tsx). Reaktionsduell liefert das Muster für getrennte TV- und Pad-Komponenten, Eingabeprüfung und Zeitprüfungen (src/server/duel.ts, src/client/Duel.tsx).

- In src/shared/protocol.ts die Startauswahl, ClientEvents und beide View-Rollen um das optionale Spielfeld `platformer` erweitern. Gemeinsame Typen und Konstanten in src/shared/platformer.ts. Nur löschbare TypeScript-Syntax, Typimporte und explizite .ts-Endungen. Spielinstanz in src/server/platformer.ts, React-Ansichten in src/client/Platformer.tsx, Canvas, Pad und gekapselte Styles unter src/client/platformer/.
- In src/client/main.tsx die Host-Kachel, den Mindestspielerhinweis und die Revanche anpassen. In src/server/lobby.ts dieselbe Grenze vor jedem Löschen bestehender Instanzen prüfen. Ausschließlich dieses Spiel erlaubt 1–4 verbundene Spieler, in M1 genau einen. Bei fünf oder mehr zurückweisen. Alle anderen Spiele behalten ihre Grenzen und das Duell bleibt Standard.
- Bestehendes `enter` mit create, join und resume über /host/:code und /join/:code verwenden. Nur die aktive Host-Verbindung mit Sitz 0 darf `start(previousId, "platformer")` senden. Ohne Partie muss previousId null sein, sonst müssen ID und finished übereinstimmen. Teilnehmer beim Start aus verbundenen Mitgliedern ab Index 1 übernehmen, nach Sitz sortiert den vier Kostümen zuordnen. Sitzlücken erhalten. Lobby-Avatar und Name bleiben bestehen.
- Room um die Instanz erweitern, bei Prüfung der vorigen Partie, Figurensperre, beiden Views und allen Spielwechseln berücksichtigen. Genau ein Spiel aktiv. Neue UUID per randomUUID, Münzen null und fünf gemeinsame Teamleben. Später Beigetretene sehen „Du bist bei der nächsten Partie dabei.“
- In `brief` zeigt der TV Strecke, Belegung und Tasten. Nur der Host darf per `platformer(id, command)` mit `begin` bei vollständig verbundenem Kader beginnen oder mit `back` zur Auswahl zurückkehren. Pads zeigen Zuordnung und Verbindungsstatus. Danach folgen `running`, bei Zielkontakt `clear` für zwei Sekunden und die nächste Strecke oder `finished` mit Teamzeit, Münzen, Restleben und Versuchen. Revanche über start mit aktueller ID und explizitem Spielnamen, Rückkehr über start mit ID und lobby. Timer mit unref versehen und beim Beenden oder Wechsel freigeben.

## Simulation und Übertragung

Der Server simuliert mit festem Schritt von 1/60 s. Monotone Zeit akkumulieren, höchstens fünf Schritte pro Aufruf nachholen, größere Restlast verwerfen und zählen. Pro Schritt zuerst Eingabeflanken verarbeiten, dann Beschleunigung, Bewegung und Tilekontakte, danach Gegner, Spielerkontakte, Gegenstände und Ziel. Gleiche Kontakte nach stabiler Objekt-ID und Sitz auflösen.

Wie bei Hunt bündelt die Instanz laufende Änderungen über notify → update(room) → vollständige rollenbezogene Socket.IO-`view` mit 25 Hz. Phasenwechsel und Resume sofort ausliefern. Keine Delta-Kette. Gemeinsame Daten sind ID, Phase, Strecken-ID, Versuch, Tick, Kader, Status und Teamwerte einschließlich Restleben. Der Host erhält alle beweglichen Objekte, aktive Effekte und sämtliche Abweichungen vom statischen Level einschließlich verbrauchter Blöcke und eingesammelter Münzen. Pads brauchen nur die gemeinsamen Daten und den eigenen Zustand. Kurzlebige Tonereignisse mit fortlaufender Nummer bündeln, beim Resume alte Töne überspringen.

TV per requestAnimationFrame mit Ziel 60 FPS. Zwischen zwei Serverständen mit zunächst 80 ms Wiedergabeverzug interpolieren, bei Lücken letzten Stand halten. Bei Teleport, neuer Partie, Strecke oder Versuch den Puffer leeren. Keine lokale Wertung. Im WLAN Eingabe bis sichtbarer Reaktion messen und den Puffer bei stabiler Verbindung reduzieren.

### Pad im Querformat

Reines 2D bei 844 × 390, im Hochformat Drehhinweis und neutrale Eingabe. Höhe über dvh mit svh-Fallback, Safe Areas berücksichtigen. Scrollen, Zoomgesten, Textauswahl und Kontextmenü innerhalb der Spielfläche sperren. Links ein gleitfähiges D-Pad mit neutraler Mitte, rechts B und A mit mindestens 88 CSS-Pixeln Durchmesser. Sitzfarbe wie in duel/Booths.tsx, Avatar aus Character.tsx. Status auf Deutsch über aria-live.

Pointerdown reagiert sofort. Pro pointerId Ursprung und aktuelle Trefferfläche führen, Pointer Capture nutzen und bei Bewegung anhand der Koordinaten neu zuordnen. D-Pad erlaubt Diagonalen. Zwei Finger dürfen B und A gleichzeitig halten. Alle Beiträge bitweise vereinigen. Pointerup, cancel und verlorene Capture entfernen nur diesen Finger. Bei Fokusverlust, Drehung oder ausgeblendeter Seite alles lösen. Tastendruck und -freigabe sowie barrierefreien Klick mit detail 0 ohne Doppelaktion unterstützen.

| Bitwert | 1 | 2 | 4 | 8 | 16 | 32 |
|---|---|---|---|---|---|---|
| Taste | links | rechts | oben | unten | B | A |

Gegenrichtungen neutralisieren, oben und unten zunächst reservieren. Nur bei geänderter Gesamtmaske `platformerInput(id, attemptId, mask)` normal und geordnet senden. Jede Änderung kann die letzte sein, deshalb hier kein volatile und kein periodisches Wiederholen. Bei !available deaktivieren, lokale Maske löschen und nichts puffern. Nach Resume neutral beginnen. Server prüft aktive Verbindung, Sitz aus Sitzung, Teilnahme, running, eindeutige Versuch-ID und ganzzahlige Maske 0–63. Ungültiges still ignorieren. Flanken zwischen zwei Ticks in Reihenfolge sichern, damit ein kurzer Tap erhalten bleibt. Bei Disconnect neutralisieren, verspätete Trennung einer ersetzten Verbindung ignorieren.

## Bewegung und Interaktionen

Startwerte zum Testen, in logischen Pixeln und Sekunden. Ursprung oben links, y wächst nach unten. Subpixel bis zum Zeichnen behalten. Fußpunkt als Anker, Körper 12 × 15 oder 12 × 29. Achsen getrennt zuerst horizontal auflösen und alle überstrichenen Tilegrenzen prüfen.

| Größe | Erstwert |
|---|---|
| Gehen / B halten | maximal 96 / 160 px/s |
| Beschleunigung Boden / Luft | 560 / 300 px/s² |
| Ausrollen / Gegenlenken am Boden | 420 / 900 px/s² |
| A drücken | vertikal −260 px/s |
| Schwerkraft / maximale Fallgeschwindigkeit | 640 px/s² / 320 px/s |
| A früh lösen | Aufstieg auf höchstens 120 px/s begrenzen |

**Coyote Time 90 ms.** Beim Verlassen einer Kante ohne Sprung Bodenrecht bis einschließlich 90 ms erhalten. **Jump Buffer 100 ms.** Steigende A-Flanke bis einschließlich 100 ms vor Bodenkontakt speichern. Serverzeit der Eingabe relativ zur Simulationsuhr verwenden, Fenster nicht auf ganze Frames aufrunden. Beim Landen noch im selben Schritt prüfen. Sprung verbraucht beide Rechte. Halten erzeugt keinen weiteren Sprung. Bereits gelöstes A ergibt einen kurzen Sprung.

- Kopfstoß von unten aktiviert einen ?-Block genau einmal. Inhalt aus Leveldaten, anschließend solider Leerblock. Ziegel wackeln bei kleinen Figuren und zerbrechen bei großen. Wachstum bei niedriger Decke bis zum ersten freien Stand zurückstellen.
- Pilz vergrößert, Feuerblume verleiht zusätzlich einen hüpfenden Feuerball pro B-Druck (höchstens zwei gleichzeitig pro Sitz). Stern schützt acht Sekunden und besiegt Gegner bei Kontakt. Schaden reduziert Feuer auf groß, groß auf klein, klein auf Ausfall. Nach Größenverlust 1,5 s Schutz.
- Laufkäfer läuft mit 28 px/s und kehrt an Wänden um. Ein Treffer von oben beim Fallen besiegt ihn. Rollassel wendet zusätzlich vor Kanten. Erster Stampfer hinterlässt einen ruhenden Panzer. Seitenkontakt kickt ihn mit 180 px/s vom Spieler weg. Er prallt an Wänden ab, trifft Gegner und gefährdet Spieler nach 200 ms. Stampfen stoppt ihn. Schachtblüte wartet zwei Sekunden, fährt in 0,5 s aus, bleibt 1,5 s und zieht sich in 0,5 s zurück. Bei Spielern innerhalb eines Tiles vom Schachtrand bleibt sie unten. Kein Stampfen auf Blüten.
- Nur abwärts überquerte Oberkanten zählen als Stampfer. Rückstoß nach oben mit 170 px/s, bei gehaltenem A mit 260 px/s. Fahnenmastkontakt einer aktiven Figur sperrt Eingaben und wertet genau einmal.

## Koop und Ausfälle

Fester TV-Ausschnitt von 384 × 216 logischen Pixeln ohne Zoom. Ganzzahlig skalieren und freie Ränder füllen. Die Kamera folgt den aktiven Figuren, bleibt innerhalb der Levelgrenzen und rastet auf ganze Pixel ein. Blasen zählen bei der Kameraführung nicht mit. Ab 288 Pixeln horizontalem Abstand zwischen erster und letzter Figur sinkt das erlaubte Vorwärtstempo der führenden Figur linear auf null bei 320 Pixeln. Weitere Trennung horizontal begrenzen, Aufholen und vertikale Bewegung bleiben frei. Die Regel gilt spiegelbildlich beim Rückweg und entfällt im Solo. Abstand allein löst keine Blase aus.

Mitspieler passieren einander seitlich. Wer fallend eine Kopfoberkante kreuzt, erhält denselben Rückstoß wie beim Stampfen. Untere Figur bleibt unbeeinflusst. Erst nach Trennung erneut auslösen.

Tod, Unterschreiten der Todeslinie oder Disconnect erzeugt eine unverwundbare Blase. Sie folgt der nächsten aktiven Figur. Nach einer Sekunde kann Berührung durch einen Mitspieler sie an einem freien Bodenplatz in dessen Nähe öffnen. Ohne sicheren Platz weiter schweben. Rückkehr klein mit zwei Sekunden Schutz. Offline-Blasen bleiben bis Resume gesperrt. Bei einem vollständigen Ausfall durch Tod oder Absturz verliert das Team genau ein Leben, auch bei gleichzeitigem Sturz mehrerer Figuren. Solange jemand aktiv bleibt, ist die Rettung kostenlos. Bei null Leben endet die Partie sofort mit finished und „Game over“. Sonst startet das Team nach zwei Sekunden am letzten Kontrollpunkt oder Start mit neuer Versuch-ID. Der Kontrollpunkt stellt die Restleben nicht wieder her. Die fünf Leben gelten für alle drei Strecken zusammen. Eine Revanche setzt sie auf fünf zurück. Ein Disconnect kostet kein Leben. Fällt dadurch die letzte aktive Figur aus, wartet das Spiel auf Resume und setzt diese Figur am letzten sicheren Bodenplatz wieder ein. Sind alle offline, bis Resume pausieren. Dies deckt auch Solo ab. Bei Host-Ausfall Simulation pausieren, Eingaben löschen und nach Host-Resume mit vollständiger Ansicht fortsetzen.

## Grafik, Ton und Leveldaten

Die visuelle Vorgabe ist detailreiche 16-Bit-Pixelart für geladene Grafiken und prozedurale Ersatzgrafiken. Abgestufte Schatten, helle Kanten und klar getrennte Hintergrundebenen halten Figuren und begehbare Flächen auf dem 16 × 16-Raster lesbar.

Einziger Asset-Katalog ist `public/assets/mario/manifest.json`, im Browser unter `/assets/mario/manifest.json`. Version, Sprite-ID, relative PNG-Datei, Frame-Rechtecke, Anker und Dauer je Animation sowie Audio-ID, relative Datei, Lautstärke und Loop-Punkte erfassen. Alle Kostüme, Bewegungs- und Kraftzustände, Tiles, Gegner, Effekte, HUD, Musik und Geräusche erhalten feste IDs. Nur eigene oder freigegebene Dateien verwenden.

Beim Laden bereits prozedurale Platzhalter bereitstellen. Manifest und Dateien relativ zum Katalog laden, dekodieren, Maße und Framegrenzen prüfen und erfolgreiche Einträge einzeln ersetzen. Fehlende oder defekte Einträge behalten ihren Ersatz. Bei fehlendem Manifest funktioniert der gesamte eingebaute ID-Satz. Neue Dateien unter eingetragenen Pfaden greifen beim nächsten Laden. Keine Verzeichnissuche. Pixelgrafik aus eigenen 16 × 16-Palettenrastern erzeugen, große Figuren aus zwei Zellen zusammensetzen. Canvas nach jeder Größenänderung mit `imageSmoothingEnabled = false` konfigurieren. Web Audio beim Host-Klick freischalten, eigene Rechteck- und Dreieckfolgen sowie kurze Rauschimpulse als Ersatz erzeugen. Bei gesperrtem Ton stumm weiterspielen. Beim Wechsel Quellen stoppen.

Eine JSON-Datei je Strecke unter src/shared/platformer/levels/. Gemeinsamer versionierter Katalog für Server und TV. Felder sind schemaVersion, id, next, tileSize (16), width, height, grid (gleich lange Zeichenketten), spawns, checkpoints, deathY, entities und theme. Koordinaten in Tiles ab links oben, Spawn am Fußpunkt. Rasterzeichen Punkt für Luft, # für Boden, ? für Inhaltsblock, Z für Ziegel und S für Schacht. Objekte mit eindeutiger ID, Typ, x, y und typspezifischen Eigenschaften definieren Inhalte, Gegner, Münzen und genau einen Zielmast. Bewegliche Objekte bleiben außerhalb des Rasters.

| Strecke | Eigener Entwurf | Schwerpunkt |
|---|---|---|
| 1-1 Windwiese | 112 × 16, ebener Start, niedrige Stufen, zwei kurze Lücken, Mast | Gehen, kurzer und langer Sprung, Sprint |
| 1-2 Pumpenhalle | 128 × 18, Schächte, Ziegeldecke, obere Nebenroute | Blüten, Feuer und Blockinhalte |
| 1-3 Dachgärten | 144 × 22, versetzte Dächer, breiter Rückweg | Panzer, Sprungfolgen und Koop |

Beim Laden Version, Maße, Zeichenvorrat, Objektgrenzen, freie Startplätze, Blockzuordnung, Ziel und Nachfolger prüfen. Unbekannte Typen melden. Jede Pflichtpassage muss solo in kleiner Form ohne Extras erreichbar sein. Kontrollpunkte sichern Blockänderungen, eingesammelte Objekte und Teamwerte gemeinsam, damit Neustarts keine Münzen vervielfachen.

## Vier abnehmbare Meilensteine

1. **M1 – ein Spieler, 1-1.** Lobby-Ausnahme, brief, Serverphysik, View-Übertragung, Canvas, minimale Asset-Ersatzgrafik und Töne, Multi-Touch-Pad, Abgrund, Neustart, Mast und Revanche. 1-1 zunächst nur mit Boden, Stufen und Lücken. Abnahme durch vollständigen Solo-Lauf mit gleichzeitig rechts, B und A. Testfälle für 89/90/91 ms und 99/100/101 ms, Tap zwischen Ticks, Loslassen, Bremsweg, Decke und gesperrten Doppelabsprung. Fünf Solo-Abstürze müssen vier Neustarts und dann Game over ergeben. Revanche mit fünf Leben prüfen.
2. **M2 – Interaktionen in 1-1.** Blöcke, Münzen, Kräfte, Laufkäfer und vollständiger Manifest-Lader. Einmalige Belohnung, Größenwechsel, Sternablauf und beschädigte Einzeldatei bei funktionierenden übrigen Assets prüfen.
3. **M3 – Koop in 1-1.** Zwei bis vier Plätze, Kamera, Bounce und Blasen. Mit vier Controllern konstanten Bildausschnitt, Bremsgrenzen bei 288 und 320 Pixeln, freies Aufholen, genau einen Lebensabzug bei gleichzeitigem Ausfall, kostenlose Rettung, Resume ohne Lebensverlust, alten Disconnect, späten Beitritt und Ablehnung eines fünften Starters prüfen.
4. **M4 – Streckenfolge.** Rollassel, Panzer, Schachtblüte, Kontrollpunkte, 1-2 und 1-3. Alle Strecken solo und im Team abschließen. Erhalt der Restleben über Streckenwechsel, ungültige Karten, doppelte Zielkontakte, alte Inputs beim Wechsel und frische Revanche prüfen.

### Prüfverfahren je Meilenstein

Regeln in tests/platformer.test.ts mit node:test, strikten Assertions und t.mock.timers wie in tests/duel.test.ts. Für Zeitgrenzen performance.now kontrollieren. In tests/platformer-socket.test.ts wie in tests/hunt-socket.test.ts echten HTTP-Server, unabhängige Socket.IO-Clients und t.waitFor auf Rollenansichten nutzen. Hostrechte, falsche IDs, Raumisolation, Solo-Ausnahme nur für dieses Spiel und Timerende abdecken.

Browserlauf nach scripts/bomb-browser.mjs mit TV 1280 × 720 und Handy 390 × 844 sowie gedreht. Frames auf ausschließlich geänderte Masken einschließlich Null prüfen. Pointer-Abbruch, gleichzeitige Finger, Ausfall von Grafik und Ton sowie Bildrate und View-Größe mit vier Spielern erfassen. Anschließend WLAN-Test auf echten Geräten. Pro Umsetzungsschritt npm run typecheck, npm run build und npm test ausführen. In der README nur tatsächlich durchgeführte Prüfungen vermerken.
