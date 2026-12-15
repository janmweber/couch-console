# Couch Console

Ein Laptop zeigt die Lobby, zwei bis acht Handys dienen als Controller. Nach dem Beitritt könnt ihr zwischen Lampionjagd, Quizduell, Schätzspiel, Reaktionsduell, Bombenentschärfung und Boxkampf wählen.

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

## Boxkampf

3D-Boxen im Ring (Meilensteine 1 und 2 aus `docs/boxing-3d-spec.md`). Allein boxt ihr im Vollbild gegen die KI (Leicht, Normal, Schwer), zu zweit 1 gegen 1 im Split-Screen. Ab drei Spielern boxen die ersten zwei, die anderen schauen zu; Turnier und King of the Ring folgen später. Der Server führt Uhr, Treffer und Wertung, der Fernseher zeigt die Tierfiguren als schwebende Boxer mit Handschuhen in Spielerfarbe. Die eigene Figur ist in der eigenen Kachel halbtransparent.

1. Am Laptop **Boxkampf starten** wählen, Runden (1–3) und Rundenlänge (60/90/120 s) einstellen, allein zusätzlich die KI-Stufe. Mit **Ring frei!** geht es los. Der Boxkampf startet schon mit einem Handy.
2. Auf dem Handy **Touch** oder **Bewegung** wählen und **Bereit!** antippen. Das hält den Bildschirm nach Möglichkeit wach. Bei Bewegung zuerst die Kalibrierung unten durchlaufen. Der Kampf beginnt, wenn alle bereit sind, der Gastgeber **Los geht’s** drückt oder 30 Sekunden verstrichen sind.
3. Bei **Touch** im Hochformat dienen die oberen Flächen für linke und rechte Hand. **Tippen** = Gerade, **seitlich wischen** = Haken, **nach oben wischen** = Uppercut. Das obere Band zielt auf den Kopf, das untere auf den Körper. Unten **Deckung** halten oder links/rechts **ausweichen** (beides gleichzeitig mit Schlägen möglich). Tastatur: A/D Gerade, Q/E Haken, W Uppercut, Umschalt = Körper, Leertaste Deckung, Pfeiltasten Ausweichen.
4. Haken und Uppercuts brauchen länger, treffen aber härter: Haken umgehen die Deckung teilweise, Uppercuts durchbrechen sie. Ausweichen lässt Kopftreffer ins Leere gehen, Körpertreffer streifen nur. Jeder Schlag kostet Ausdauer; wer leer ist, schlägt langsamer und schwächer oder ist kurz wehrlos. Wildes Dauerdrücken bremst der Server aus.
5. Wer mehr Schaden macht, gewinnt die Runde. Nach der letzten Runde entscheiden gewonnene Runden, dann Gesamtschaden, dann verbleibendes Leben. Leben 0 ist ein K. o. Zwischen den Runden gibt es +15 Leben und volle Ausdauer.
6. Verliert ein Boxer oder der Fernseher die Verbindung, pausiert der Kampf und läuft nach der Rückkehr mit 3 Sekunden Vorlauf weiter. Im 1 gegen 1 gilt nach 45 Sekunden offline die Aufgabe. Der Gastgeber kann jederzeit pausieren, eine Aufgabe werten oder den Kampf abbrechen.

### Bewegungssteuerung über HTTPS-Tunnel

1. `npm start` ausführen und einen HTTPS-Tunnel mit WebSocket-Unterstützung auf `http://localhost:3000` starten. Mit installiertem Cloudflared geht das in einem zweiten Terminal über `cloudflared tunnel --url http://localhost:3000`. Die öffentliche Adresse nur mit den Mitspielern teilen und den Tunnel nach dem Spielen beenden.
2. Die ausgegebene HTTPS-Adresse **am Laptop** öffnen und dort einen Raum erstellen. Link und QR-Code übernehmen diese Adresse. Weitere WLAN-Adressen bleiben auswählbar. Alternativ vor dem Serverstart `PUBLIC_BASE_URL` auf die HTTPS-Adresse ohne Pfad setzen. Sie hat auch dann Vorrang, wenn der Gastgeber über localhost spielt.
3. Den QR-Code mit dem Handy öffnen. Über HTTPS ist **Bewegung** bei vorhandenen Sensoren vorausgewählt. **Bereit! · Bewegung aktivieren** antippen und gegebenenfalls den Sensorzugriff erlauben. Im HTTP-WLAN startet **Touch** direkt. Bei fehlenden Sensoren, abgelehnter Freigabe oder einer Sekunde ohne verwertbare Messwerte zeigt das Pad den Grund für den Touch-Modus an.
4. Das Handy hochkant und locker vor der Brust halten, Display zu dir. Für die Kalibrierung 1,5 Sekunden ruhig bleiben. Drei Probeschläge ausführen und **Bereit!** antippen. Die Probeschläge bleiben lokal. Kurze Handgelenk-Bewegungen reichen. Handy festhalten und Abstand zu anderen halten.
5. Vorwärts bewegen für eine Gerade, seitlich für einen Haken, nach oben für einen Uppercut. Für den Körper das Handy nach vorn kippen. Seitlich neigen zum Ausweichen und die untere Fläche zum Blocken halten. Bei Haken bestimmt die Schwungrichtung die Hand. Für Gerade und Uppercut wechseln die Hände automatisch. Mit **Rand halten** kannst du die Hand über die linke oder rechte Randzone vorgeben.
6. Über das Zahnrad lassen sich außerhalb des Schlagabtauschs Empfindlichkeit und Handwahl ändern und die Kalibrierung wiederholen. **Touch** bleibt jederzeit wählbar. Das Handy sendet nur diskrete Spielaktionen an den Server.

#### Sensordaten für den Replay-Test aufnehmen

Auf dem Handy `?motionDebug=1` an den Beitrittslink anhängen, etwa `https://<tunnel>/join/ABCDE?motionDebug=1`. Für die Aufnahme am besten ein 1-gegen-1 starten. Der zweite Spieler hält in Touch durchgehend **Ausweichen** und greift nicht an. So gehen die Kopfschläge ins Leere und der Kampf endet nicht vorzeitig durch K. o. **Normal** und **Abwechselnd** wählen. Nach der Kalibrierung und den drei Probeschlägen im laufenden Kampf **Aufnahme starten** antippen. Die Kurven zeigen X, Y und Z. Für jede Datei dieselbe Folge ausführen.

1. Zwei Sekunden ruhig halten.
2. Fünf gerade Schläge, dann fünf Haken, dann fünf Uppercuts. Alle auf Kopfhöhe, etwa ein Schlag pro Sekunde, dazwischen wieder in die Ruhelage. Die Haken abwechselnd nach links und rechts schwingen, beginnend nach links.
3. Einmal nach links neigen, zurück zur Mitte, einmal nach rechts neigen, zurück zur Mitte. Jeweils etwa 25° neigen und jede Position eine halbe Sekunde halten.
4. Einmal die Deckung eine Sekunde halten, loslassen und zwei Sekunden ruhig bleiben. **Aufnahme stoppen** antippen.

Die Datei `boxing-motion-*.json` enthält lokale Zeitstempel in ms, Plattform, Browser, Kalibrierung, Empfindlichkeit, Beschleunigung, Drehgeschwindigkeit (sofern verfügbar), Orientierung und lokal erkannte Aktionen. Es erfolgt kein Upload. Mit `?motion=debug` wird beim Stoppen die Zwischenablage genutzt, sofern verfügbar.

Die JSON-Dateien direkt unter `tests/fixtures/boxing-motion/` ablegen und `node --test tests/boxing-gesture.test.ts` ausführen. Für die Geräteabnahme mindestens drei Aufnahmen mit iOS Safari und Android Chrome sammeln. Der Test klassifiziert die Messwerte erneut. Jede Verwechslung, Auslassung oder zusätzliche Erkennung zählt als Fehler gegenüber den 15 vorgegebenen Schlägen. Pro Datei müssen mindestens 90 % erreicht werden. Ausweichen und Deckung werden separat geprüft.

### Boxkampf lokal im Browser testen

Nach `npm start` am Laptop `http://localhost:3000` öffnen und einen Raum erstellen.

- **Gegen die KI:** Den Beitrittslink in einem zweiten Fenster oder Tab öffnen (am besten mit Gerätesimulation der Entwicklertools, Hochformat), Namen eingeben, beitreten. Am Laptop **Boxkampf starten** → **Ring frei!**, am „Handy“ **Touch** und **Bereit!**.
- **1 gegen 1:** Zwei Spieler brauchen getrennte Browserspeicher, sonst übernimmt der zweite Tab die Sitzung des ersten. Spieler 1 über `http://localhost:3000/join/RAUMCODE`, Spieler 2 über `http://127.0.0.1:3000/join/RAUMCODE` (andere Adresse = eigener Speicher) oder in einem privaten Fenster bzw. anderen Browser.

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

Die automatisch erkannte private Cloud-Adresse lieferte HTTP 403. Der Browserlauf verwendete lokale Adressen. Der oben beschriebene Test mit echten Handys im WLAN steht noch aus.

### Abnahme Boxkampf (Meilenstein 1)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (48 Tests) bestanden.
- Regeltests mit simulierter Uhr (`tests/boxing.test.ts`): Phasen brief → intro → fight → roundEnd → decision → result → finished, Host-Start und 30-s-Frist, Timing-Tabelle inklusive erschöpfter Schläge, Block-Matrix für alle sechs Schlag-Zonen-Paare, Deckung erst nach 80 ms und nicht während eigener Schläge, Ausweichen (Kopf verfehlt, Körper streift, 90-ms-Grenze, Lean schlägt Deckung), Eingangsreihenfolge bei verspätetem Impact-Timer, Kombo und Eingabepuffer, Ausdauer mit Regeneration, Ausgepumpt und Spam-Bremse, Rundenwertung, Gleichstand, K. o., Validierung von ID, Kampfnummer, Phase, Sitz und Payload, Pause mit verschobenen Fristen und 3-s-Fortsetzung, Aufgabe nach 45 s und KI-Kampf ohne Wertung.
- KI-Simulation (`tests/boxing-bot.test.ts`, Seed, je 10 Kämpfe à 60 s): Schwer schlägt Leicht 10:0, Normal schlägt Leicht 10:0, Schwer schlägt Normal 10:0, ein Bot, der in jedem Takt eine Gerade drückt, verliert 0:10 gegen Normal.
- Socket.IO-Test (`tests/boxing-socket.test.ts`): Start mit einem Spieler gegen die KI, nur der Host startet und bricht ab, ungültige Optionen werden ignoriert, 1v1 mit neuer ID als Revanche, späterer Beitritt wartet, falsche ID, Kampfnummer, Payload und fremde Sitze werden ignoriert, die Identität kommt nur aus der Sitzung, View im Kampf unter 1,5 KB, Wiederverbindung ohne doppelten Eintrag mit gelöster Deckung und Fortsetzung.
- Mit Chrome headless (SwiftShader) und getrennten Browserprofilen durchgespielt, TV bei 1280 × 720, Handys bei 390 × 844, Eingaben als echte Touch-Events: Tipp, Wisch zur Seite und nach oben, unteres Band, Deckung und Ausweichen per Mehrfingereingabe, Taste Q. Beide Modi (KI im Vollbild, 1v1 im Split-Screen) ohne Überlauf und ohne Konsolenfehler. Nach drei Wechseln Lobby ↔ Boxen meldete der Renderer vor `dispose()` 0 Geometrien und 0 Texturen, es blieb kein WebGL-Kontext offen.

  ```bash
  npm start
  node scripts/boxing-browser.mjs ai     # ein Handy gegen die KI
  node scripts/boxing-browser.mjs duel   # zwei Handys, Split-Screen
  ```
- Noch offen: die Abnahme mit echten Handys im WLAN (Gefühl und Verzögerung im 1v1) und ob ein Mensch Leicht schlägt und gegen Schwer verlieren kann. Die Kamera sitzt bewusst dichter und höher als in der Spec (2,45 m Höhe, 1,05 m hinter dem eigenen Kopf statt 1,85 m / 2,4 m), weil der eigene Kopf sonst den Gegner verdeckt.

### Prüfungen Boxkampf (Meilenstein 2)

Unter Windows mit Node.js 26 bestanden `npm run typecheck`, `npm run build` und `npm test` (62 Tests). Vite meldete den Größenhinweis für den Three.js-Chunk.

- Die drei synthetischen Profile in `tests/fixtures/boxing-motion/synthetic.ts` erkannten je 15 von 15 Schlägen. Sie simulieren 60, 50 und 30 Hz mit schwankenden Intervallen, invertierten Beschleunigungswerten oder fehlender linearer Beschleunigung. Die Tests prüfen außerdem Kalibrierung, Neigungsgrenzen, Hysterese, Sperrzeiten, Bremspeaks, Rauschen und Gehen.
- Unit-Tests für die Auswahl der HTTPS-Adresse, Vorrang von `PUBLIC_BASE_URL`, HTTP-Fallback, fehlende Sensoren, Freigabe und Zeitüberschreitung.
- `node scripts/boxing-browser.mjs motion` mit Chrome headless auf localhost, TV 1280 × 720, zwei simulierte Handys 390 × 844. Geprüft wurden Freigabe und Ablehnung, Kalibrierung, drei lokale Probeschläge, Bewegung, Deckung, Wechsel zu Touch, automatischer Fallback ohne Messwerte und ausschließlich diskrete Box-Aktionen im Socket. Der JSON-Download ließ sich mit identischen Gesten und Zeitstempeln abspielen. Keine Überläufe oder Konsolenfehler.

Noch offen sind der Test mit echten Handys über einen HTTPS-Tunnel und die Trefferquote auf mindestens drei echten Aufnahmen aus iOS Safari und Android Chrome.
