# Couch Console

Ein Laptop zeigt die Lobby, zwei bis acht Handys dienen als Controller. Nach dem Beitritt könnt ihr zwischen Lampionjagd, Quizduell, Schätzspiel, Reaktionsduell, Bombenentschärfung und Museums-Einbruch wählen.

![Quizstudio mit zwei Kandidaten und Eule am Pult](docs/studio2.png)

[Studio mit acht Spielern](docs/studio8.png) · [Figurenauswahl auf dem Handy](docs/pick.png)

Beim Beitritt auf dem Handy eine der acht Tierfiguren antippen oder automatisch nach Platz zuweisen lassen. In der Lobby könnt ihr eure Wahl bis zum Spielstart ändern. Mehrere Spieler dürfen dasselbe Tier wählen. Die Figur bleibt beim Neuladen und beim Spielwechsel erhalten.

Auf dem Fernseher sitzen die gewählten Tiere im 3D-Studio vor der Eule am Pult. Die Bühne nutzt Three.js und WebGL 2. Ohne WebGL zeigt der Browser automatisch das gezeichnete Studio. Die Handys laden die 3D-Szene nicht. Ein Häkchen am Sitz zeigt eine abgegebene Antwort. Nach der Auflösung jubeln die Figuren mit richtiger Antwort. Die Sitzordnung bleibt während der Partie gleich.

## Installieren und starten

Node.js 24 mit npm installieren. Im Projektordner ausführen:

```sh
npm ci
npm start
```

Der Start baut die Oberfläche mit Vite und startet einen Node-Prozess für die App und Socket.IO auf Port 3000. Nach Codeänderungen mit Strg+C beenden und erneut starten. Bei Bedarf den Port über `PORT` ändern. In der Codex-Cloud bei fehlenden Schreibrechten für den npm-Cache `npm ci --cache /workspace/.npm-cache` verwenden.

## Mit zwei Handys im WLAN testen

1. Laptop und beide Handys mit demselben privaten WLAN verbinden. Den Server **auf dem Laptop** starten und bei einer Firewall-Abfrage Zugriff im privaten Netzwerk erlauben.
2. Am Laptop `http://localhost:3000` öffnen und **Raum erstellen** wählen. Fünf Buchstaben, ein QR-Code und der Beitrittslink erscheinen. Die im Terminal unter „Beitritt“ angezeigte Basisadresse sollte die WLAN-IP des Laptops enthalten.
3. Mit Handy A den QR-Code scannen, „Ada“ eingeben und **Beitreten** antippen. Der Laptop sollte Ada sofort als online anzeigen.
4. Auf Handy B die Basisadresse aus dem Terminal öffnen, etwa `http://192.168.1.42:3000`. Raumcode und „Ben“ eingeben und beitreten. Alternativ den kopierten Link öffnen. Beide Namen sollten genau einmal erscheinen.
5. Beide Handyseiten und anschließend die Laptopseite neu laden. Raumcode, Gastgeberrolle, Plätze und Namen müssen erhalten bleiben. WLAN auf einem Handy kurz ausschalten und nach der Offline-Anzeige wieder einschalten. Der bisherige Platz sollte wieder online gehen.

Jede Sitzung verwendet einen zufälligen Schlüssel im lokalen Browserspeicher. Zum Wiederverbinden denselben Browser und dieselbe Adresse verwenden. Die neueste Verbindung derselben Sitzung übernimmt den Platz. Offline-Plätze bleiben reserviert. Räume liegen nur im Arbeitsspeicher und verfallen beim Serverneustart. Über das Logo gelangt man zurück zur Startseite.

### Falls der QR-Code nicht funktioniert

Nach einem WLAN-Wechsel die Lobby auf dem Laptop unter `http://localhost:3000` offen lassen. Die automatische Erkennung prüft alle drei Sekunden die Adressen. Bei mehreren Adressen die aktuelle WLAN-IP des Laptops auswählen und den QR-Code neu scannen. Eine gesetzte `PUBLIC_BASE_URL` bleibt fest. Bei geänderter IP gelten auf dem Handy neue Browser-Speicherbereiche, daher kann ein neuer Raum nötig sein.

Auf den Handys verweist localhost auf das jeweilige Handy. Der Server wählt automatisch eine externe IPv4-Adresse und bevorzugt erkennbare WLAN-Schnittstellen. Bei mehreren Adaptern oder VPN die WLAN-IP des Laptops in den Netzwerkeinstellungen nachsehen und die Basisadresse beim Start vorgeben.

**macOS / Linux**
```sh
PUBLIC_BASE_URL=http://192.168.1.42:3000 npm start
```

**Windows PowerShell**
```powershell
$env:PUBLIC_BASE_URL = "http://192.168.1.42:3000"
npm start
```

Beispiel-IP ersetzen. Bei Verbindungsproblemen die Basisadresse direkt auf dem Handy testen, Gastnetz oder Geräteisolation ausschließen und TCP-Port 3000 im privaten Netzwerk prüfen.

Für eine Cloud-Vorschau `PUBLIC_BASE_URL` auf die von allen Geräten erreichbare HTTPS-Adresse ohne Pfad setzen. Der Vorschau-Dienst muss HTTP und Socket.IO auf denselben Server weiterleiten. Die Variable bestimmt nur den Link und den QR-Code und veröffentlicht den Server nicht.

## Lampionjagd

![Der Fuchs vor dem Karussell, aus Sicht eines Dachses](docs/lampionjagd/tv.png)

[Polarlichthafen](docs/lampionjagd/hafen.png) · [Hafenplan](docs/lampionjagd/hafenplan.png) · [Vier TV-Kameras](docs/lampionjagd/split.png) · [Privater Jahrmarktplan](docs/lampionjagd/plan.png) · [Dachs-Controller](docs/lampionjagd/dachs.png)

Für zwei bis fünf Personen. Verbindet den Laptop mit dem Fernseher und aktiviert im Browser WebGL 2 und Hardwarebeschleunigung. Die Handys brauchen keine 3D-Unterstützung.

1. Alle treten wie oben beschrieben bei. Am Laptop **Lampionjagd starten** wählen und vor dem Start zwischen **Mondscheinmarkt** und **Polarlichthafen** wechseln. Über die Figurenliste bestimmt ihr, wer den Fuchs spielt. Die anderen spielen Dachse. Die Lobbyfiguren bleiben für die nächsten Spiele erhalten.
2. **Jagd beginnen** gibt dem Fuchs acht Sekunden Vorsprung. Nur er sieht die vollständige Karte auf seinem Handy. Ziehe auf der Karte oder im freien Bereich darunter, damit der Daumen den Plan frei lässt. Oben bleibt Norden. Die Pfeile markieren die Blickrichtungen.
3. Die Dachse schauen auf das TV-Feld mit ihrer Farbe und ihrem Symbol. Ein Finger startet den Stick dort, wo er aufsetzt. Nach oben laufen, nach links oder rechts lenken, nach unten zurücksetzen. Diagonal läuft der Dachs eine Kurve. Beim Loslassen bleibt die Blickrichtung stehen.
4. Zum Fangen mit dem zweiten Daumen **Spring!** drücken. Der Dachs springt in Blickrichtung und kann in der Luft nicht nachlenken. Ein Fehlsprung kostet 0,82 Sekunden Erholungszeit. Bloßes Berühren zählt nicht. Auf dem Mondscheinmarkt könnt ihr euch über die Querwege am Karussell aufteilen. Im Polarlichthafen führt die breite Mittelgasse zum Leuchtturm. Weicht zwischen Tannen und Buden aus oder lauft am Schneemann entlang zum äußeren Rundweg.
5. Die letzten zehn Sekunden werden rot und mit Tonsignalen angekündigt. Nach 90 Jagdsekunden gewinnt der Fuchs, bei einem Treffer sofort das Dachs-Team. **Revanche mit Rollenwechsel** schlägt den nächsten Fuchs vor. Die Karte bleibt vorausgewählt. Ihr könnt vor dem Start die Karte und die Rollen wechseln oder zur Spielauswahl zurückkehren.

Der Node-Host simuliert die Welt in Schritten bis 10 ms und sendet 25-mal pro Sekunde rollenabhängige Ansichten. Kollisionen, TV und Handyplan verwenden dieselben Hindernispositionen aus `src/shared/fair.ts`. Die Jäger-Handys empfangen nur den eigenen Bewegungszustand. Jede TV-Ansicht zeigt bei teilweiser Deckung nur den sichtbaren Teil der Figur. Der Tiefentest der Kamera und eine zusätzliche Sichtprüfung vom Dachs aus verhindern Einblicke hinter Wände. Bei wenig Platz hinter dem Dachs hebt sich die Kamera über seine Schulter. Auch während des Vorsprungs bleibt der Fuchs im Kamerabild sichtbar, solange kein Hindernis die Sicht versperrt. Das gilt auch direkt neben dem Dachs und zwischen Dachs und Kamera. Die Uhr läuft bei einer kurzen Trennung weiter. Bei ausbleibenden Eingaben stoppt die Figur automatisch.

## Quizduell

Am Laptop **Quizduell starten** wählen, sobald zwei bis acht Handys online sind. Eine oder mehrere Kategorien auswählen und **Quiz starten** drücken. **Alles gemischt** schöpft aus 120 Fragen, je 20 aus Geografie, Tierwelt, Wissenschaft, Kultur, Sport und Küche. Der Server verteilt fünf Fragen möglichst gleichmäßig über die ausgewählten Themen und mischt die vier Antworten pro Frage. Eine direkte Revanche behält die Auswahl und vermeidet Fragen der letzten Partie.

- Auf dem Handy innerhalb von 15 Sekunden eine Antwort antippen. Die erste Auswahl zählt und bleibt beim Neuladen erhalten. Die anderen sehen währenddessen nur, wer schon geantwortet hat.
- Sobald alle geantwortet haben oder die Zeit abläuft, erscheint die richtige Lösung für 3,5 Sekunden. Jede richtige Antwort bringt einen Punkt. Falsche oder fehlende Antworten bringen null Punkte.
- Wer später beitritt, spielt ab der nächsten Partie mit. Bei gleicher Höchstpunktzahl gibt es einen Gleichstand.
- Am Ende kann der Gastgeber **Revanche starten** oder über **Zur Spielauswahl** im selben Raum das Spiel wechseln. Alle Spiele beginnen mit frischen Punkten.

## Schätzspiel

Am Laptop **Schätzspiel starten** wählen. Fünf verschiedene Fragen aus einem Pool von 20 erscheinen auf Laptop und Handys.

1. Pro Frage innerhalb von 15 Sekunden eine ganze Zahl von 0 bis 999999999 ohne Trennzeichen eingeben und **Tipp abgeben** antippen. Der erste gültige Tipp bleibt auch beim Neuladen gespeichert.
2. Sobald alle geantwortet haben oder die Zeit abläuft, zeigt der Laptop für fünf Sekunden die Lösung und alle abgegebenen Tipps. Zuvor sieht jeder nur den eigenen Tipp.
3. Der kleinste absolute Abstand zur Lösung bringt einen Punkt. Bei gleichem Mindestabstand erhalten alle gleich guten Tipps je einen Punkt. Ohne Tipp gibt es keinen Punkt.
4. Nach dem Endstand kann der Gastgeber eine Revanche starten oder zur Spielauswahl zurückkehren.

## Reaktionsduell

![Vier Stofftiere an den Buzzerpulten](docs/reaktionsduell.png)

Auf dem Fernseher stehen die gewählten Figuren an farbigen Pulten. Die Farbe am oberen Rand der Handykarte entspricht dem eigenen Pult. Ohne WebGL erscheinen die gezeichneten Figuren. Die Spielregeln bleiben gleich.

1. Sobald mindestens zwei Handys online sind, am Laptop **Reaktionsduell starten** wählen. Alle zu diesem Zeitpunkt verbundenen Spieler nehmen teil.
2. Finger über die große Taste halten und auf den Laptop schauen. Nach 2 bis 5 Sekunden erscheint **JETZT**. Die Uhr läuft ab dem grünen Signal. Der erste gültige Druck am Server bringt einen Punkt. Die Anzeige hält bei der vom Server gemessenen Zeit an. Die Zeit enthält auch die Übertragungsdauer im Netzwerk.
3. Ein Frühstart sperrt den Platz für diese Runde. Wenn alle zu früh drücken oder fünf Sekunden nach dem Signal niemand trifft, gibt es keinen Punkt. Nach dem kurzen Rundenergebnis geht es automatisch weiter.
4. Wer während der Partie neu beitritt, wartet bis zur Revanche. Dafür den bisherigen Link oder die Startseite mit dem Raumcode verwenden. Beim Neuladen bleibt der eigene Punktestand erhalten. Die Uhr läuft weiter.
5. Nach fünf Runden zeigt der Laptop den Endstand. Bei gleicher Höchstpunktzahl gibt es einen Gleichstand. **Revanche** startet mit den aktuell verbundenen Spielern im selben Raum und setzt die Punkte zurück.

## Bombenentschärfung

Kooperativ für zwei bis acht Personen. Der Fernseher zeigt die Bombe, den Countdown, die Fehlerlampen und pro Person eine Regelzeile. Jedes Handy zeigt ein eigenes Modul und eine Plakette mit Farbe, Symbol und Zahl. Die eigene Regel steht nur am Fernseher und braucht fast immer die Plakette einer anderen Person. Ihr müsst also miteinander reden.

1. Am Laptop **Bombenentschärfung starten** wählen. **Mit Namen** (Standard) nennt in jeder Regel, wessen Plakette ihr braucht, etwa „Schneide das Kabel in der Farbe von Ben“. **Mit Merkmalen** sagt ab Zünder 2 zum Beispiel „vom Herz“ oder „von der 5“. Dann ruft ihr durchs Wohnzimmer, wer diese Plakette hat.
2. Die Bombe hat drei Zünder mit 45, 35 und 30 Sekunden. Vor jedem Zünder habt ihr drei Sekunden zum Anschauen. Es gibt drei Module:
   - **Kabel:** das richtige Kabel antippen und **Schneiden**.
   - **Schalter:** stellen und **Einrasten**.
   - **Code-Schloss:** Ziffern mit ▲ und ▼ einstellen und **Öffnen**.

   Nur das Bestätigen zählt. Vorher dürft ihr beliebig umstellen.
3. Jede falsche Bestätigung leuchtet rot, kostet fünf Sekunden und zündet eine von drei Fehlerlampen. Die dritte Lampe oder eine abgelaufene Zeit lässt die Bombe als Konfettiwolke platzen. Der Fernseher zeigt dann für jedes offene Modul die richtige Lösung.
4. Nach Zünder 3 kommt das Finale: Alle halten den großen Knopf zwei Sekunden lang gleichzeitig gedrückt. Danach gibt es je nach Fehlerzahl bis zu drei Sterne. **Neue Bombe** erzeugt mit denselben Regeln eine frische Bombe.
5. Wer länger als fünf Sekunden offline ist, wird für den aktuellen Zünder überbrückt. Seine Plakette erscheint dann am Fernseher, damit alle Regeln lösbar bleiben. Verliert der Fernseher die Verbindung, pausiert die Bombe, bis er zurück ist. Später Beitretende spielen ab der nächsten Bombe mit.

Der Server erzeugt jeden Zünder aus einem Zufalls-Seed. Er probiert für jedes Modul alle möglichen Bestätigungen durch, also bis zu 729 Codes, und verwirft jede Bombe, bei der nicht genau eine Bestätigung stimmt. Verworfen wird auch eine Bombe, bei der eine Plakette ungenutzt bleibt oder eine Regel keine fremde Plakette braucht.

## Museums-Einbruch

Asymmetrisch, eine Person gegen alle, zwei bis sechs Personen. Sind mehr online, schauen die übrigen auf ihrem Handy zu (nur öffentliche Informationen). Technische Spec: [docs/museum-heist-3d-spec.md](docs/museum-heist-3d-spec.md). Stand: Meilenstein 4 (Robustheit und Anti-Cheat-Beweis); alle Meilensteine der Spec sind umgesetzt.

1. Am Laptop **Museums-Einbruch starten** wählen. Der Gastgeber wählt das Museum (**Klassik-Galerie** oder **Juwelen-Tresor**), bestimmt den Dieb (oder **Zufall**), die Dauer (Standard 3:00), das Beuteziel (Standard 3 von 5 Exponaten) und ob die Rollen nach jeder Runde rotieren (Standard: ja). Bei mehr als sechs Spielern legt er außerdem fest, wer zuschaut.
2. Nach dem Start wählt der Dieb in 12 Sekunden geheim einen von zwei Einstiegsschächten. Der Fernseher zeigt die Klassik-Galerie als 3D-Diorama bei Nacht.
3. **Dieb:** Auf dem dunklen Grundriss tippen, um hinzuschleichen (2 Kacheln/s). Halten hängt einen Wegpunkt an. Ein Tipp auf eine Vitrine läuft hin und knackt sie in 3 Sekunden. Sprinten ist schneller, hinterlässt aber alle drei Kacheln einen Fußabdruck am Fernseher und löst Bodensensoren aus. **Abblenden** dunkelt das Handy ab, damit niemand vom Nachbarplatz mitliest. Ist das Beuteziel erreicht, öffnen sich die Fluchtschächte.
4. **Sicherheit:** Die Stationen werden automatisch verteilt, und auf dem Handy zeigt eine Teamleiste, wer welche Stationen steuert. Bei zwei bis drei Spielern übernimmt eine Person mehrere Stationen und wechselt über Tabs, ab fünf Personen gibt es zwei Wachen. Die Suchscheinwerfer werden durch Ziehen auf der Karte geschwenkt, drehen aber nur 45° pro Sekunde. Mit den Sicherheitstüren schließt ihr einzelne Durchgänge für 9 Sekunden. Höchstens zwei Türen dürfen gleichzeitig zu sein, danach kühlt jede Tür 12 Sekunden ab. Eine Tür, die einen Ausgang oder eine Vitrine abschneiden würde, bleibt offen.
5. Am Fernseher ist der Dieb unsichtbar. Er blitzt nur kurz als Silhouette mit Sonar-Ring auf, wenn Glas bricht, er sprintet oder ein Sensor anschlägt. Live sichtbar ist er nur, solange ein Lichtkegel ihn trifft. Hält ein Scheinwerfer ihn 2 Sekunden lang, verliert er eine Tarnladung (2 bei zwei Personen, 3 bei drei bis vier, 4 bei fünf bis sechs). Ohne Ladung führt der nächste solche Treffer zur Festnahme.
   - **Laser-Schranken** (Station *Laser*): Zwei Gruppen A und B sichern Kronsaal und Skulpturenhof (A) beziehungsweise Gemäldegalerie und Eingangshalle (B). Sie sind nie gleichzeitig scharf. Das Muster `A`, `B` oder `Takt` (A und B wechseln alle 2,5 Sekunden) wählt das Team. Eine neue Gruppe flackert erst 0,8 Sekunden ungefährlich, danach kühlt die Umschaltung 4 Sekunden ab. Streift der Dieb einen scharfen Laser, gibt es einen Ping auf der Kantenmitte, 5 Sekunden Alarm mit Sirene, rotem Blinklicht und Ticker, und die Scheinwerfer drehen 1,5-mal so schnell.
   - **Kameras** (Station *Kameras*): Zwei Kameras in den Mittelräumen schwenken automatisch ±45° (Reichweite 6, halber Winkel 22°, höchstens 40°/s). Ein Tipp auf die Karte richtet eine Kamera für 6 Sekunden aus (bis ±60° um ihre Grundrichtung), danach kühlt sie 10 Sekunden ab. Wände und geschlossene Türen blockieren die Sicht. Eine Kamera macht den Dieb sichtbar, baut aber keinen Lock auf.
   - **Wachen** (Station *Wachen*): Eine Wache bei zwei bis vier Personen, zwei ab fünf. Ein Tipp auf die Karte schickt sie über A* zur Kachel (2,2 Kacheln/s, gesperrte Türen sind Wand), danach patrouilliert sie auf den Nachbarkacheln. Ihre Laterne (Reichweite 3, 25°) macht den Dieb sichtbar. Steht sie höchstens eine Kachel entfernt und hat freie Sicht, gilt: Ist der Dieb erfasst oder hat keine Ladung mehr, ist es eine **Festnahme**. Sonst kostet es eine Ladung, es gibt einen Ping, und die Wache ist 3 Sekunden betäubt. Wachen reagieren nie von selbst auf den verborgenen Dieb.
   - **Köder** (Dieb, 2× pro Runde): Auf einen Raum tippen, und es entstehen drei Schritt-Pings im Sprint-Takt. Für Fernseher und Sicherheit sind sie von echten Sprint-Schritten nicht zu unterscheiden.
   - **Störsender** (Dieb, 1× pro Runde): Eine Kamera oder ein Laser fällt 6 Sekunden aus. Der Ticker meldet nur „KAMERA 2 GESTÖRT“, ohne Positionshinweis.
   - **Ton** (nur am Fernseher, aus öffentlichen Daten): Herzschlag (schneller bei knapper Zeit und im Alarm, kräftiger bei wenig Ladungen), Laser-Brummen, Tür-Hydraulik, Glas-Klicken, Sonar, EMP-Zischen, Sirene und Fanfare. Der Ton startet nach einem Klick des Gastgebers, der Knopf unten rechts schaltet ihn stumm, und beim Verlassen in die Spielauswahl wird der Audio-Kontext geschlossen.
6. Der Dieb gewinnt mit genug Beute durch einen offenen Schacht. Die Sicherheit gewinnt durch Festnahme oder Zeitablauf. Bei Festnahme und Flucht fährt die Kamera kurz auf die Stelle zu, bei Alarm blitzt und wackelt der Bildschirm. Danach zeigt der Fernseher Grund, Beute, Restzeit, Tarnung und die Serienpunkte (Dieb: 1 Punkt je erbeutetem Exponat plus 3 für die Flucht, Sicherheit: 2 Punkte bei Festnahme, 1 bei Zeitablauf).
   - **Rotation:** Mit eingeschalteter Rotation wird jeder online anwesende Spieler genau einmal Dieb. Der nächste Dieb ist, wer am längsten nicht dran war, bei Gleichstand der kleinere Platz. Rückt ein Zuschauer als Dieb nach, macht der Platz des früheren Diebs mit der kleinsten Nummer eine Runde Pause. Freie Plätze füllen die am längsten wartenden Zuschauer. **Nächste Runde – Dieb: X** startet die nächste Runde in derselben Partie, **Serie beenden** zeigt den Endstand und **Zurück zur Lobby** kehrt zur Spielauswahl zurück. Ohne Rotation bleibt es bei einer Runde, danach startet **Revanche** mit dem nächsten Dieb.
   - **Zuschauer** (ab sieben Spielern): Sie sehen exakt die öffentliche Fernsehansicht ohne Dieb-Koordinaten, Route, Einstieg, Köder und Störsender, aber mit den Rollen und der Rangliste. Wer als Nächstes Dieb wird, erfährt es nach der Rundenauswertung.
   - **Juwelen-Tresor:** Kompakter Grundriss (24 × 16) mit einem Tresorraum in der Mitte, einer Kamera, sechs Lasern, sechs Türen, drei Fluchtschächten und zwei Suchscheinwerfern. Die Spielregeln sind dieselben wie in der Klassik-Galerie.
7. Trennt sich der Dieb, der Fernseher oder das gesamte Sicherheits-Team, pausiert das Spiel: Uhr, Türen, Kameras, Laser und Wachen stehen still. Bei getrenntem Dieb oder Team kann der Gastgeber die Runde abbrechen, und nach 90 Sekunden ohne den Dieb geschieht das von selbst. Ist eine Person der Sicherheit länger als 8 Sekunden weg, übernehmen die anderen ihre Stationen; diese Frist läuft auch während einer Pause. Wer zurückkommt, bekommt Stationen und Rolle wieder.

Geheim bleibt die Position des Diebs auf allen Ebenen. Fernseher, Sicherheit und Zuschauer erhalten eine eigene Projektion ohne Dieb-Koordinaten, Route oder Einstieg. Diese Projektion enthält eine Position nur in dem Takt, in dem ein Kegel den Dieb trifft. Alle Ansichten gehen im festen 100-ms-Takt raus, Eingaben des Diebs lösen keinen zusätzlichen Frame aus.

## Prüfungen

```sh
npm run typecheck
npm run build
npm test
```

In der Cloud mit Node.js 24 bestanden:

- TypeScript-Prüfung und Vite-Produktionsbuild.
- Socket.IO-Integrationstest mit Host, zwei unabhängigen Controllern, Live-Liste, Offline-Status, Wiederverbindung, Übernahme einer aktiven Sitzung, zweitem isolierten Raum, ungültigem Code und Token sowie maximal acht Plätzen.
- Separater Chromium-Test mit drei Browserprofilen und zwei mobilen Ansichten. Der Test dekodierte den gerenderten QR-Code, öffnete den Link mit konfigurierter lokaler Basisadresse, prüfte die manuelle Codeeingabe und lud alle drei Seiten neu. Beide Namen erschienen danach genau einmal und waren online.

- Regeltests mit simulierter Zeit für alle fünf Runden, ungültige Partie- und Rundennummern, Frühstarts, konkurrierende Eingaben und Zeitüberschreitung. Der Integrationstest prüft außerdem Gastgeberrechte, späteren Beitritt und das Wiederverbinden nach einem Frühstart.
- Separater Chromium-Durchlauf mit zwei simulierten Handys über fünf Runden inklusive Frühstart, Neuladen während der Partie, Endstand und Revanche mit zurückgesetzten Punkten.

- Quiztests für Antwortschutz, Zeitlimit, Punktevergabe, fünf verschiedene Fragen und neue Partie. Im separaten Chromium-Test spielten zwei simulierte Handys fünf Fragen, einschließlich Neuladen nach der Abgabe und Wechsel zum Reaktionsduell im selben Raum.

- Schätzspieltests für Gleichstand, leere Runden, ungültige und doppelte Eingaben, verdeckte Tipps und Wertung. Zwei simulierte Handys spielten in Chromium alle fünf Runden mit Neuladen nach der Abgabe, Endstand und Start einer Revanche.

- In Chromium geprüft wurden die Figurenauswahl, ein Wechsel in der Lobby, das Neuladen und die Studioansicht mit zwei und acht Spielern bei 1280 × 720 Pixeln.

### Abnahme der Lampionjagd

- In Chromium am blauen Stand teilweise und vollständige Deckung geprüft. Im Polarlichthafen mit zwei simulierten Handys über die Kartenauswahl bis zum Fang und zur Revanche mit Rollenwechsel gespielt.

- Regel- und Socket.IO-Tests decken Vorsprung, Ablauf, Fang, Erholung, Ausweichen, Kollisionen, freie Wege, Sichtschutz am Stand und an der Ecke, Rollenwahl, späten Beitritt und Wiederverbinden ab.
- In Chromium über Raum erstellen und Handy-Beitritt mit simulierten Controllern durchgespielt. Nach 8 + 90 Sekunden gewann der Fuchs. Eine Revanche mit getauschten Rollen endete durch Fang. Die letzte Warnphase löste die rote Anzeige und Web-Audio-Töne aus. Der Fuchs hinter dem blauen Stand blieb auf dem Plan sichtbar und auf dem TV verborgen.
- Gerenderte Ansichten für einen bis vier Dachse bei 1280 × 720 und den privaten Plan bei 390 × 844 geprüft. Die 3D-Ansicht lädt nur am TV. Sie nutzt einen WebGL-Kontext, räumlich gebündelte Modelle, vorberechnete Beleuchtung, vereinfachte Fernmodelle und adaptive Auflösung.
- In einer 6,5-sekündigen Stichprobe mit vier bewegten Kameras erreichte Chromium in der Cloud mit SwiftShader rund 16 Bilder pro Sekunde bei reduzierter interner Auflösung. Das ist noch nicht flüssig. Die Leistung auf einem Laptop mit Grafikbeschleunigung und die Steuerung im echten WLAN sind offen.

### Abnahme der Bombenentschärfung

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (29 Tests) bestanden.
- Generatortests über 40 Seeds × 2–8 Spieler × 3 Zünder × beide Regelarten. Geprüft werden eindeutige Lösung, eindeutige Verweise, Bedarf an fremden Plaketten, Determinismus und Textlänge. Ein zusätzlicher Lauf mit 300 Seeds (12.600 Bomben) fand keine ungültige Bombe.
- Regeltests mit simulierter Zeit decken Intro, drei Zünder, Finale mit Loslassen, Fehlerstrafe, Sperre gegen Doppeltipps, Explosion durch Fehler und Zeitablauf, ungültige und veraltete Eingaben, Überbrücken nach fünf Sekunden und Pause ohne Fernseher ab.
- Der Socket.IO-Test prüft Gastrechte und dass Spieler weder Regeln noch fremde Plaketten oder Lösungen erhalten. Außerdem prüft er späten Beitritt, Wiederverbindung mit erhaltenem Modul und eine richtige Eingabe über den Socket.
- Mit Chrome headless und mehreren Browserprofilen durchgespielt, das TV bei 1280 × 720 und die Handys bei 390 × 844. Die Eingaben liefen über die Oberfläche:
  - drei Handys mit Namensregeln über drei Zünder, einen Fehler, Finale, Entschärfung und Revanche,
  - acht Handys mit Merkmal-Regeln und einem 16-stelligen Namen bis zur Explosion durch drei Fehler.
  
  Es gab keine Konsolenfehler und keinen Überlauf.

  Der Lauf ist als Skript nachvollziehbar. Er braucht einen laufenden Server und Chrome:

  ```bash
  npm start
  node scripts/bomb-browser.mjs full    # 3 Handys, Namensregeln, Entschärfung und Revanche
  node scripts/bomb-browser.mjs eight   # 8 Handys, Merkmal-Regeln, Explosion
  ```

  `BASE_URL` setzt eine andere Serveradresse, `CHROME` den Pfad zur Chrome-Binary. Ein optionales zweites Argument wählt den Ordner für die Screenshots. Bei Konsolenfehlern, Überlauf oder Abbruch endet das Skript mit Exit-Code 1.
- Noch offen sind der Test mit echten Handys im WLAN, die Lautstärke der Töne und die Vibration (nur Android).

### Abnahme des Museums-Einbruchs (Meilenstein 4)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (99 Tests) bestanden.
- **Anti-Camping** (`tests/heist-camping.test.ts`): 80 Partien auf beiden Karten mit zufälligen, durch Seeds reproduzierbaren Eingaben, mehr als 8000 laufende Takte. Nach jedem Takt gelten die Invarianten aus Spec 1.7 (höchstens zwei Türen, Türdauern, Erreichbarkeit, niemand in Wand oder gesperrter Tür, Laser-Vorwarnung, Drehraten, Abklingzeiten). Zur Gegenprobe wurden vorübergehend drei Regeln im Server abgeschaltet; der Test schlug jedes Mal an.
- **Anti-Cheat** (`tests/heist-leak.test.ts`):
  - Nichtinterferenz über 120 zufällige Weltenpaare mit verschiedenen geheimen Wegen: mehr als 10000 Takte bytegleiche Sichten und gleiche Frame-Zahl.
  - Zwei vollständige Rotationsserien mit Zuschauern: nur erlaubte Felder, keine geheimen Schlüssel, keine Kachelpositionen außerhalb von Pings, Wachen und Auflösung, keine exakte Dieb-Koordinate ohne Erfassung.
  - Socket.IO-Runde mit Wiederverbinden des Diebs: dieselben Prüfungen auf allen Frames, und Befehle des Diebs erzeugen bei keiner Verbindung einen Frame.
  - Zur Gegenprobe wurden drei Lecks eingebaut (zusätzlicher Frame, Spur vor der Auflösung, Türablehnung abhängig vom Dieb); alle wurden erkannt.
- **Verbindungsabbrüche** (`tests/heist-robust.test.ts`): Übergabe nach 8 Sekunden und Rückgabe, kurze Aussetzer, Dieb-Pause mit 90-Sekunden-Abbruch, Team-Pause, getrennter Fernseher in allen Phasen, Rotation mit abwesender Person.
- Dabei gefundene und behobene Fehler:
  - Ein Störsender beendete den Kamera-Fokus ohne Abklingzeit.
  - Die 8-Sekunden-Frist stand während einer Pause still.
  - Die Pausenkarte am Fernseher war wegen der globalen Alert-Farben kaum lesbar; der Laser-Alarm auf dem Handy nutzte dieselbe Regel.
- `scripts/heist-browser.mjs` schließt jetzt zusätzlich die Tabs von Kamera-Station und Dieb und öffnet sie wieder (Übergabe, Rückkehr, Pause). Alle Prüfungen bestanden, ohne Konsolenfehler; 11574 öffentliche Frames ohne geheimes Feld.
- Noch offen sind der Test mit echten Handys im WLAN (auch Sperrbildschirm und App-Wechsel), die Bildrate auf einem Laptop mit Grafikbeschleunigung und die Beurteilung von Ton und Kamerafahrten.

### Abnahme des Museums-Einbruchs (Meilenstein 3)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (85 Tests) bestanden.
- Neue Regeltests (`tests/heist-m3.test.ts`, 24 Tests): Stationsverteilung und Wachen (1 oder 2) für 2 bis 6 Spieler auf beiden Karten, 7 und 8 Spieler mit Zuschauern (Sicht gleich der Host-Sicht, keine geheimen Schlüssel, Befehle wirkungslos), Zuschauerbank im Setup, Nachzügler. Zum Juwelen-Tresor: Geometrie und Räume, A*-Erreichbarkeit aller Vitrinen und Ausgänge von beiden Einstiegen, Sichtlinien, Kamerafächer und Scheinwerferkegel, Laserkanten und -gruppen, Anti-Camping der Türen, Umgehen gesperrter Türen durch die Wachen und ein vollständiger Durchlauf (zwei Vitrinen, Flucht). Zur Rotation: `planRound` und `pendingThieves`, vier Spieler je einmal Dieb mit Serienpunkten, Rotation aus, acht Spieler mit Zuschauern, Nachzügler und offline gegangener Dieb, Serienende durch den Host und Rundenzusammenfassung.
- `tests/heist-socket.test.ts` prüft zusätzlich Kartenwahl und Rotation über Socket.IO sowie die Zuschauer-Frames ohne geheime Felder.
- `scripts/heist-browser.mjs` (Chrome headless, TV 1280 × 720, sieben Handys 390 × 844): Klassik-Galerie mit allen M2-Schritten bis zur Festnahme, Rotation mit dem Zuschauer als nächstem Dieb, Abbruch durch Schließen des Dieb-Tabs, neue Serie, Kartenwechsel zum Juwelen-Tresor mit Laser-, Glas- und Tür-Prüfung, Rückkehr in die Lobby. Alle Prüfungen bestanden, es gab keine Konsolenfehler, bei Runden- und Kartenwechsel lebte immer genau ein WebGL-Kontext mit einem Canvas, nach der Lobby keiner mehr, und 9135 öffentliche Frames (davon 1305 an Zuschauer) enthielten kein geheimes Feld.
- Noch offen sind die Bildrate auf einem Laptop mit Grafikbeschleunigung, die Beurteilung der Kamerafahrten per Auge und der Test mit echten Handys im WLAN.

### Abnahme des Museums-Einbruchs (Meilenstein 2)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (60 Tests) bestanden.
- Neue Regeltests (`tests/heist-m2.test.ts`, 18 Tests):
  - **Laser:** Kantenüberquerung in beide Richtungen und diagonal, Spanne, Kantenmitte, Takt (25 Ticks scharf, 8 Ticks Vorwarnung, nie A und B zugleich), Musterwechsel mit Abklingzeit und Besitzprüfung, Alarm samt Ticker, 1,5-fache Scheinwerfer-Drehrate, Wirkungslosigkeit der falschen oder gestörten Gruppe.
  - **Kameras:** Schwenk ±45°, harte Drehratenbegrenzung, Fokus-Klemmung auf ±60°, 6 s Halt und 10 s Abklingzeit, Live-Sicht ohne Lock, Wand- und Türverdeckung.
  - **Wachen:** Anzahl nach Teamgröße, Tempo, Patrouille auf den vier Nachbarkacheln, Umgehen gesperrter Türen auch bei Schließen während des Marsches, Kontakt ohne Erfassung (Ladung, Ping, Betäubung, danach Festnahme), Kontakt bei Erfassung, Laterne.
  - **Gadgets:** Köder (drei Pings im Sprint-Takt, gleiche Schlüssel und Typen wie echte Sprint-Schritte, fortlaufende IDs, nur der Dieb sieht `ownDecoys`) und Störsender (6 s, einmal, Kamera und Laser).
- Anti-Cheat mit den neuen Werkzeugen: Der Nichtinterferenz-Test (fünf Personen, zwei Wachen) lässt Laser, Kamera-Fokus und Wachen auf beiden Seiten gleich laufen, aber verschiedene verborgene Routen. Alle Ansichten sind in jedem Takt bytegleich, und die Frame-Zahl stimmt überein. Eine Fuzz-Simulation mit Köder, Störsender und zufälligen Sicherheits-Befehlen findet in keiner öffentlichen Ansicht geheime Felder (`self`, `route`, `entry`, `entries`, `ownDecoys`, `decoys`, `jams`), Dieb-Koordinaten oder nicht gerundete Pings. Die Kachelmitten der Wachen sind davon ausgenommen, weil sie unabhängig vom Dieb laufen.
- `scripts/heist-browser.mjs` bedient jetzt zusätzlich über die Oberfläche das Lasermuster, die Wache, den Kamera-Fokus, den Köder und den Störsender (Chrome headless, TV 1280 × 720, Handys 390 × 844). Alle Prüfungen bestanden, 1680 öffentliche Frames enthielten kein geheimes Feld, und es gab keine Konsolenfehler.
- Noch offen sind die Beurteilung der Töne beim Hören (Lautstärke, Mischung), die Bildrate des 3D-Dioramas auf einem Laptop mit Grafikbeschleunigung und der Test mit echten Handys im WLAN.

### Abnahme des Museums-Einbruchs (Meilenstein 1)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (42 Tests) bestanden.
- Regeltests (`tests/heist.test.ts`) prüfen Kartenvalidierung, deterministisches A* ohne Eckenschnitt und Sichtlinien durch Wand, Glas, Tür und Ecke. Außerdem prüfen sie Ladungen und Stationsverteilung für 2–6 Personen, Setup-Rechte, Schleichtempo, Knacken, Flucht und Punkte. Abgedeckt sind auch Spot-Lock bis zur Festnahme, alle Tür-Regeln samt stillem Zurücksetzen aus der Tür sowie Pause, Abbruch und Umverteilung nach 8 Sekunden.
- Anti-Cheat: Der Nichtinterferenz-Test lässt zwei Partien mit gleichen Eingaben der Sicherheit, aber verschiedenen verborgenen Routen laufen. Die Ansichten von Host, Sicherheit und Zuschauern sind in jedem Takt bytegleich, und die Anzahl der Frames stimmt überein. Eine Fuzz-Simulation mit sechs Personen findet in keiner öffentlichen Ansicht geheime Felder oder Koordinaten. Ausgenommen sind die Takte, in denen ein Kegel den Dieb trifft.
- Der Socket.IO-Test (`tests/heist-socket.test.ts`) prüft sieben Online-Spieler: sechs spielen, eine Person schaut zu. Geprüft werden außerdem Setup-Rechte, Rollen, die Wahl des Einstiegs, das Wiederverbinden des Diebs und späte Beitritte. Kein öffentlicher Frame enthält geheime Felder.
- Mit Chrome headless (SwiftShader) durchgespielt, das TV bei 1280 × 720 und drei Handys bei 390 × 844. Eingaben liefen über Pointer-Events auf dem Grundriss: Einstieg, Knacken mit Glas-Ping, Tür schließen, Verfolgen mit dem Scheinwerfer bis zur Festnahme und Revanche mit neuem Dieb. 1275 öffentliche Frames enthielten kein geheimes Feld. Es gab keine Konsolenfehler und keinen Überlauf.

  ```bash
  npm start
  node scripts/heist-browser.mjs
  ```
- Noch offen waren der Test mit echten Handys im WLAN und die Bildrate auf einem Laptop mit Grafikbeschleunigung (siehe Meilenstein 3).

Die automatisch erkannte private Cloud-Adresse lieferte HTTP 403. Der Browserlauf verwendete lokale Adressen. Der oben beschriebene Test mit echten Handys im WLAN steht noch aus.
