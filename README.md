# Couch Console

Ein Laptop zeigt die Lobby, ein bis acht Handys dienen als Controller. Augenmaß und Casino sind auch solo spielbar, die übrigen Spiele brauchen mindestens zwei Personen. Nach dem Beitritt könnt ihr zwischen Mario Chase, Quizduell, Schätzspiel, Augenmaß, Casino, Reaktionsduell, Keep Talking and Nobody Explodes, Lügen, Kniffel, Monopoly, Museums-Einbruch, Luigi's Ghost Mansion, Shy Guy Says, Look Away, Bumper Balls, Augen auf!, Heiße Kartoffel, Bowser's Big Blast, Punktlandung, Mario Party, Blinde Stoppuhr, Perfect Slice, Balloon Burst, skribbl.io sowie Cards Against Humanity und Drawful (beide ab drei Personen) wählen.

![Quizduell am Fernseher: vier Stofftiere, die Eule am Pult und eine Frage mit vier Antworten](docs/studio2.png)

[Studio mit acht Spielern](docs/studio8.png) · [Figurenauswahl auf dem Handy](docs/pick.png)

Beim Beitritt auf dem Handy eine der acht Tierfiguren antippen oder automatisch nach Platz zuweisen lassen. In der Lobby könnt ihr eure Wahl bis zum Spielstart ändern. Mehrere Spieler dürfen dasselbe Tier wählen. Die Figur bleibt beim Neuladen und beim Spielwechsel erhalten.

Statt eines Tiers lässt sich unter **Mein Mii** eine eigene Figur gestalten: Kopf, Gesicht, Haare, Kleidung und Accessoires, dazu „Zufall“ und bis zu drei Plätze im Browser des Handys. Die TV-Lobby zeigt jede Änderung, in den Spielen erscheint dieselbe Figur. Nach dem Wiederverbinden gilt der Stand am Server, ein Wechsel zurück auf ein Tier löst den Mii ab. Bots bleiben Tiere. Neue Kleidungsstücke beschreibt [die Kleiderschrank-Anleitung](docs/mii-wardrobe-guide.md).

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

Jede Sitzung verwendet einen zufälligen Schlüssel im lokalen Browserspeicher. Zum Wiederverbinden denselben Browser und dieselbe Adresse verwenden. Die neueste Verbindung derselben Sitzung übernimmt den Platz. Offline-Plätze bleiben reserviert, bis der Host sie in der Lobby entfernt. Räume liegen nur im Arbeitsspeicher und verfallen beim Serverneustart. Über das Logo gelangt man zurück zur Startseite.

### Host-Rechte ans Handy geben und Leute entfernen

In der Lobby stehen hinter jedem Namen zwei Knöpfe:

- **Krone:** gibt diesem Handy die Host-Rechte. Es kann dann alles, was der Host am Laptop kann: Spiele auswählen, einstellen und starten, nächste Runde, Revanche, Spiel beenden, Bots verwalten, Leute entfernen und den Ton am Fernseher regeln. Im Spiel sitzt dafür oben eine Leiste mit **Steuerung**. Der Laptop behält seine Rechte. Es gibt immer nur ein Handy mit Krone, sie lässt sich jederzeit weitergeben oder abgeben und übersteht das Neuladen.
- **×:** entfernt die Person nach einer Rückfrage aus der Runde, ihr Platz wird frei. Mit dem Raumcode kann sie wieder beitreten. Während eines Spiels geht das nicht, dafür zuerst das Spiel beenden.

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

## Mario Chase

Einer gegen alle, für zwei bis fünf Personen. Sind mehr im Raum, schauen die übrigen zu. Verbindet den Laptop mit dem Fernseher und aktiviert im Browser WebGL 2 und Hardwarebeschleunigung. Ohne WebGL erscheint statt der 3D-Ansicht ein einfacher Radar. Die Handys brauchen keine 3D-Unterstützung und werden am besten quer gehalten.

1. Am Laptop **Mario Chase** wählen. Auf der Startkarte wählt ihr nur die Arena (**Lampion-Garten**, **Moor- & Brückenpark** oder **Winter-Hafen**) und wer davonläuft (oder **Zufall**). Sind mehr als fünf Personen da, legt ihr außerdem fest, wer mitspielt. Gespielt wird eine Runde von 2:30 Minuten mit Zonen-Hinweisen im Endspurt.
2. **Jagd beginnen** gibt dem Läufer acht Sekunden Vorsprung. Die Fänger warten so lange im Pavillon hinter geschlossenen Gattern. Der Läufer trägt Lampion, Krone und goldenen Umhang. Nur er sieht eine Karte, und zwar auf seinem Handy: mit der eigenen Position, allen Fängern und ihren Blickfeldern. Oben ist Norden. **Abblenden** verdunkelt die Karte gegen neugierige Nachbarn.
3. Die Fänger tragen Kappe und Umhang in ihrer Farbe mit eigenem Symbol. Jeder schaut am Fernseher auf seine Kachel. Links auf dem Handy sitzt der Stick: hochschieben zum Laufen (halber Weg reicht für volles Tempo), zur Seite neigen zum Abbiegen, kurz zurückziehen zum Umdrehen. Ist der Weg voraus versperrt, lenkt die Figur von selbst um die Ecke; an Gabelungen entscheidet die Neigung des Daumens.
4. Eine Karte haben die Fänger nicht. Ihnen helfen die Farben an Boden, Wandstreifen und Wegweisern (Rot, Gelb, Grün, Blau und Mitte), die vier Wahrzeichen und die Meterzahl. Diese sagt, wie weit der Läufer weg ist, aber nie, wo er steckt. Ruft euch zu, was ihr seht!
5. Wer den Läufer berührt, fängt ihn. Der **Hechtsprung** reicht weiter und zielt auf den Läufer, wenn er nah und ungefähr vor euch zu sehen ist. Danach fliegt er nur geradeaus. Ein Fehlsprung oder ein Aufprall an der Wand kostet 0,9 Sekunden. Springt ein Fänger in einen anderen, prallen beide ab.
6. **HIER!** auf dem Fänger-Handy meldet die eigene Zone zwei Sekunden lang groß am Fernseher, danach ist der Ruf vier Sekunden gesperrt. Ein Leuchten am Handyrand schlägt schneller, je näher der Läufer ist. Wo der Browser es kann, vibriert das Handy dazu (abschaltbar).
7. Zur Halbzeit erscheint in der Mitte für höchstens 25 Sekunden der **Lampion-Stern**. Nur der Läufer kann ihn holen: Er ist dann sechs Sekunden lang schneller und unverwundbar, und wer ihn berührt, prallt benommen ab. Der Fernseher warnt alle mit „DER LÄUFER HAT DEN STERN!“.
8. Die letzten 30 Sekunden sind der **Endspurt** mit schnellerer Musik. Bei 30, 20 und 10 Sekunden zeigt der Fernseher kurz die Zone des Läufers. Im Spiel eins gegen eins läutet zusätzlich vorher alle 15 Sekunden die Zonen-Glocke. Das Handy des Läufers warnt jeweils drei Sekunden vorher.
9. Ein Fang läuft noch einmal in Zeitlupe, danach zeigt der Fernseher den ganzen Weg des Läufers. Läuft die Zeit ab, ist er entkommen. Punkte: 3 für jeden Fänger bei einem Fang und 2 extra für den, der ihn erwischt hat. Der Läufer bekommt 1 Punkt je volle 20 Sekunden, 1 für den Stern und 3 extra fürs Entkommen. **Revanche mit neuem Läufer** schlägt die nächste Person vor.

**Arenen und Spezialfelder.** Im **Moor- & Brückenpark** (Dämmerung mit Bodennebel) bremst **Schlamm und Wasser** beide Rollen auf 65 % des Tempos, **Turbo-Streifen** beschleunigen sie auf 135 %. Der Hechtsprung bleibt davon unberührt. Im **Winter-Hafen** (Schnee und Polarlicht) führen vier **Einbahn-Rutschen** hinter einem Torbogen durch eine enge Gasse: Wer hineingeht, rutscht drei Felder mit 6,5 m/s bis zum Ende, kann dabei nicht lenken und nicht springen und nicht mehr zurück. Fänger rutschen durcheinander hindurch, ohne abzuprallen. Betreten lässt sich nur der Anfang der Rutsche; die Gasse dahinter ist von der Seite oder vom Ende her gesperrt.

**Zuschauer.** Es spielen höchstens fünf, die übrigen schauen zu. Vor der nächsten Partie könnt ihr auf der Startkarte tauschen. Die Serie mit **Rotation** (jede Person läuft einmal davon, Zuschauer rücken nach) beherrscht der Server weiterhin, die Startkarte bietet sie aber nicht mehr an. Näheres in Abschnitt 1.10 der Spec.

Je mehr Fänger mitspielen, desto kleiner ist der Sprungradius der Fänger; Läufer und Fänger sind etwa gleich schnell (zwischen 4,3 und 4,7 m/s), im Moor laufen die Fänger etwas langsamer. Die Werte stammen aus einer Simulation mit Bots (`tests/hunt-sim.test.ts`, Ergebnisse in der Spezifikation). **Wenn jemand wegfällt.** Trennt sich ein Fänger, bleibt seine Figur grau stehen, fängt nicht und blockiert nichts; die Jagd geht weiter, und nach der Rückkehr ist er eine Sekunde lang geschützt. Fehlt der Fernseher, friert die Runde ein und läuft nach der Rückkehr genau dort weiter. Fehlt der Läufer, pausiert sie mit einer Warteanzeige: **Weiter warten** startet die Frist von 90 Sekunden neu, **Runde abbrechen** beendet sie sofort. Nach 90 Sekunden ohne Läufer bricht die Runde von selbst ab, ohne Punkte. Sind alle Fänger getrennt, pausiert das Team, bis einer zurück ist, oder der Gastgeber bricht ab. Wer mitten in der Runde beitritt, schaut zu.

Der Server rechnet mit 20 festen Schritten pro Sekunde und sendet jeder Rolle eine eigene Ansicht. Die Handys der Fänger und Zuschauer erhalten die Position des Läufers nie. Der Fernseher erhält sie nur, solange ihn mindestens eine Fängerfigur wirklich sehen kann, und zeigt ihn auch dann nur in deren Kachel. An Wandkanten wird die Figur genau dort abgeschnitten, wo der Fänger sie nicht mehr sehen könnte.

Musik und Klänge kommen nur aus dem Fernseher und werden im Browser erzeugt. Der Schalter **Ton an/aus** im Einstellungsmenü schaltet sie stumm. Verlangt das Betriebssystem reduzierte Bewegung, entfallen Zeitlupe, Funken und Wackeln.

Umgesetzt sind die Meilensteine 1 bis 4 der Spezifikation `docs/lampionjagd-chase-spec.md`.

## Quizduell

Am Laptop **Quizduell** wählen, sobald zwei bis acht Handys online sind. In der Vorbereitung am Fernseher ein oder mehrere Themen auswählen und **Los geht’s** drücken; bis dahin kann noch jemand beitreten. **Alles gemischt** schöpft aus 240 Fragen, je 40 aus Geografie, Tierwelt, Wissenschaft, Kultur, Sport und Küche. Der Server verteilt fünf Fragen möglichst gleichmäßig über die ausgewählten Themen und mischt die vier Antworten pro Frage. Eine direkte Revanche behält die Auswahl und vermeidet Fragen der letzten Partie.

- Auf dem Handy innerhalb von 15 Sekunden eine Antwort antippen. Bis zum Ende der Zeit lässt sich die Auswahl durch Antippen einer anderen Antwort ändern, die letzte zählt. Sie bleibt beim Neuladen erhalten. Die anderen sehen währenddessen nur, wer schon geantwortet hat.
- Haben alle geantwortet, bleiben noch höchstens drei Sekunden zum Ändern. Danach oder bei Zeitablauf erscheint die richtige Lösung für 3,5 Sekunden. Jede richtige Antwort bringt einen Punkt. Falsche oder fehlende Antworten bringen null Punkte.
- Wer später beitritt, spielt ab der nächsten Partie mit. Bei gleicher Höchstpunktzahl gibt es einen Gleichstand.
- Am Ende kann der Gastgeber direkt eine **Revanche** starten oder über **Zur Spielauswahl** im selben Raum das Spiel wechseln. Alle Spiele beginnen mit frischen Punkten.

## Schätzspiel

Am Laptop **Schätzspiel** wählen und mit **Los geht’s** beginnen. Fünf verschiedene Fragen aus einem Pool von 20 erscheinen auf Laptop und Handys.

1. Pro Frage innerhalb von 15 Sekunden eine ganze Zahl von 0 bis 999999999 ohne Trennzeichen eingeben und **Tippen** drücken. Der erste gültige Tipp bleibt auch beim Neuladen gespeichert.
2. Sobald alle geantwortet haben oder die Zeit abläuft, zeigt der Laptop für fünf Sekunden die Lösung und alle abgegebenen Tipps. Zuvor sieht jeder nur den eigenen Tipp.
3. Der kleinste absolute Abstand zur Lösung bringt einen Punkt. Bei gleichem Mindestabstand erhalten alle gleich guten Tipps je einen Punkt. Ohne Tipp gibt es keinen Punkt.
4. Nach dem Endstand kann der Gastgeber eine Revanche starten oder zur Spielauswahl zurückkehren.

## Reaktionsduell

![Drei Stofftiere an den Buzzerpulten, darüber JETZT](docs/reaktionsduell.png)

Auf dem Fernseher stehen die gewählten Figuren an farbigen Pulten. Die Farbe links in der Kopfzeile des Handys entspricht dem eigenen Pult. Ohne WebGL erscheinen die gezeichneten Figuren. Die Spielregeln bleiben gleich.

1. Sobald mindestens zwei Handys online sind, am Laptop **Reaktionsduell** wählen und mit **Los geht’s** beginnen. Alle zu diesem Zeitpunkt verbundenen Spieler nehmen teil.
2. Finger über die große Taste halten und auf den Laptop schauen. Nach 2 bis 5 Sekunden erscheint **JETZT**. Die Uhr läuft ab dem grünen Signal. Der erste gültige Druck am Server bringt einen Punkt. Die Anzeige hält bei der vom Server gemessenen Siegerzeit an. Alle anderen haben danach noch zwei Sekunden, um für ihre eigene Zeit zu drücken. Jede Zeit steht sofort am Pult auf dem Fernseher und auf dem Handy der Person. Die Zeit enthält auch die Übertragungsdauer im Netzwerk.
3. Ein Frühstart sperrt den Platz für diese Runde. Wenn alle zu früh drücken oder fünf Sekunden nach dem Signal niemand trifft, gibt es keinen Punkt.
4. Wer während der Partie neu beitritt, wartet bis zur nächsten. Dafür den bisherigen Link oder die Startseite mit dem Raumcode verwenden. Beim Neuladen bleibt der eigene Punktestand erhalten. Die Uhr läuft weiter.
5. Eine Partie ist genau eine Runde. Danach zeigt der Laptop direkt den Endstand mit der Siegerzeit und den Zeiten an den Pulten, ohne Treffer „Alle zu früh!“ oder „Zeit vorbei!“. **Nochmal** startet sofort die nächste Partie mit allen, die dann verbunden sind.

## Keep Talking and Nobody Explodes

Kooperativ für zwei bis acht Personen, jede bekommt ein Modul. Der Fernseher zeigt die Bombe, den Countdown, die Fehlerlampen und pro Person eine Regelzeile. Die Bombe steht als 3D-Koffer auf einer Werkbank im Bunker: Countdown, Fehler-LEDs, Warnlicht und je Person ein Schacht in ihrer Farbe mit den Kabel- und Schalterfarben. Nummern und Symbole zeigt nur das Handy. Ohne WebGL zeigt der Fernseher dieselben Infos mit der flachen 2D-Bombe. Jedes Handy zeigt ein eigenes Modul und eine Plakette mit Farbe, Symbol und Zahl. Die eigene Regel steht nur am Fernseher und braucht fast immer die Plakette einer anderen Person. Ihr müsst also miteinander reden.

1. Am Laptop **Keep Talking and Nobody Explodes** wählen, in der Vorbereitung am Fernseher die Regeln festlegen und **Los geht’s** drücken; bis dahin kann noch jemand beitreten. **Mit Namen** (Standard) nennt in jeder Regel, wessen Plakette ihr braucht, etwa „Schneide das Kabel in der Farbe von Ben“. **Mit Merkmalen** sagt ab Zünder 2 zum Beispiel „vom Herz“ oder „von der 5“. Dann ruft ihr durchs Wohnzimmer, wer diese Plakette hat.
2. Die Bombe hat drei Zünder mit 45, 35 und 30 Sekunden, mit Merkmalen 45, 35 und 25 Sekunden. Restzeit verfällt. Vor jedem Zünder habt ihr drei Sekunden zum Anschauen. Es gibt vier Module:
   - **Kabel:** das richtige Kabel antippen und **Schneiden**.
   - **Schalter:** stellen und **Einrasten**.
   - **Code-Schloss** (ab Zünder 2): Ziffern mit ▲ und ▼ einstellen und **Öffnen**.
   - **Tastenfeld** (ab Zünder 2): vier Symboltasten in der richtigen Reihenfolge antippen und **Eingeben**. Die Regel sagt etwa „Drücke die Symbole von Ben und Cem, kleinere Zahl zuerst.“ Nochmals Antippen nimmt eine Taste heraus, **Löschen** leert die Folge.

   Nur das Bestätigen zählt. Vorher dürft ihr beliebig umstellen.

3. Jede falsche Bestätigung leuchtet rot, kostet fünf Sekunden und zündet eine von drei Fehlerlampen. Die dritte Lampe oder eine abgelaufene Zeit lässt die Bombe als Konfettiwolke platzen. Der Fernseher zeigt dann für jedes offene Modul die richtige Lösung.
4. Nach Zünder 3 kommt das Finale: Alle halten den großen Knopf zwei Sekunden lang gleichzeitig gedrückt. Danach gibt es je nach Fehlerzahl bis zu drei Sterne. **Neue Bombe** startet sofort mit denselben Regeln und einer frischen Bombe.
5. Geht ein Handy offline, erscheint seine Plakette sofort am Fernseher, damit alle Regeln lösbar bleiben. Nach fünf Sekunden offline wird sein Modul für den aktuellen Zünder überbrückt. Verliert der Fernseher die Verbindung oder sind alle Handys getrennt, pausiert die Bombe, bis jemand zurück ist. Später Beitretende spielen ab der nächsten Bombe mit.

Der Server erzeugt jeden Zünder aus einem Zufalls-Seed. Er probiert für jedes Modul alle möglichen Bestätigungen durch, also bis zu 729 Codes, und verwirft jede Bombe, bei der nicht genau eine Bestätigung stimmt. Verworfen wird auch eine Bombe, bei der eine Plakette ungenutzt bleibt, eine Regel keine fremde Plakette braucht oder ein Regeltext mit achtstelligen Namen länger als 80 Zeichen wäre. Die Spec mit Begründung und den nächsten Meilensteinen (3D-Bunker am Fernseher) steht in `docs/mini-bomb-defusal-spec.md`.

## Lügen

Ein Bluffspiel für zwei bis vier Personen am Tisch, in Liar's Dice, in Liar's Poker und mit dem echten 52er-Deck bis sechs. Weitere Verbundene schauen am Handy zu. Der Fernseher zeigt eine schummrige Kneipe in 3D mit rundem Tisch und Lampe, darüber Namensschilder, die Tischkarte und große Ansagen. Ohne WebGL zeigt er eine flache Ansicht mit denselben Informationen. Die Handys laden kein 3D. Spielbar sind **Liar's Deck** (Klassisch, Teufelskarte, Chaos) **Liar's Dice** (Klassisch, Traditionell) und **Liar's Poker** (Hold'em). Der geplante Bluff-Automat ist nicht umgesetzt und wird in der Auswahl nicht angezeigt. Die Grundlage ist [docs/liars-bar-spec.md](docs/liars-bar-spec.md).

1. Am Laptop **Lügen** wählen. In der Vorphase wählt der Gastgeber nur Spiel und Variante. Pro Zug gibt es 30 Sekunden. Am Tisch sitzen mindestens zwei und höchstens vier, in Liar's Dice, Liar's Poker und bei „Lügen ohne Revolver“ höchstens sechs. Passen alle an den Tisch, sitzen automatisch alle Verbundenen. Sind es mehr, setzt der Gastgeber sie per Antippen an den Tisch oder an den Tresen. Alle am Tisch müssen verbunden sein. **Runde geben** teilt aus.
2. Das Deck hat 20 Karten: je sechs Asse, Könige und Damen sowie zwei Joker. Jede Runde bestimmt eine Tischkarte, und alle bekommen fünf Karten. Wer dran ist, legt eine bis drei Karten verdeckt und behauptet damit, sie passen zur Tischkarte. Joker passen immer.
3. Statt zu legen, darf man **LÜGNER!** rufen. Dann werden die zuletzt gelegten Karten aufgedeckt. Waren sie ehrlich, muss der Rufer abdrücken, sonst die Person, die gelegt hat. Wer keine Karten mehr hat, wird übersprungen. Hat außer einer Person niemand mehr Karten, muss diese die letzte Ablage anzweifeln.
4. Jeder Gast hat einen eigenen Revolver mit sechs Kammern und einer Kugel. Mit jedem Abdrücken steigt das Risiko von 1 zu 6 bis 1 zu 1. Zum Abdrücken hält man den Knopf am Handy 0,8 Sekunden gedrückt. Nach zehn Sekunden drückt die Uhr selbst ab. Wer getroffen wird, scheidet aus. Danach wird neu ausgeteilt, und die Abzüge bleiben stehen. Die letzte Person am Tisch gewinnt.
5. Die eigenen Karten liegen am Handy zunächst verdeckt. **Karten zeigen** deckt sie auf, **Karten verdecken** wieder zu. Die Einstellung bleibt über Züge und Runden bestehen; beim Wechsel in eine andere App oder beim Sperren des Handys werden die Karten verdeckt. Antippen wählt eine Karte aus, auch verdeckt. Läuft die Zugzeit ab, legt der Autopilot eine Karte, im Zwang ruft er „Lügner“. Ist der Fernseher offline, pausiert das Spiel. Wer 30 Sekunden offline ist, kann vom Gastgeber aufgegeben werden. **Revanche** führt mit denselben Einstellungen zurück in die Vorphase. Die neue Partie beginnt mit frischen Revolvern.
6. **Teufelskarte:** Zum Deck kommt ein Teufel (21 Karten). Er darf nur allein gelegt werden. Bleibt er unangezweifelt, passiert nichts. Wird er aufgedeckt, färbt sich die Lampe rot, und alle anderen am Tisch müssen gleichzeitig abdrücken, auch der Rufer. Wer ihn gelegt hat, schießt nicht. Die nächste Runde beginnt bei der Person nach ihm.
7. **Chaos:** zwölf Karten (je fünf Könige und Damen, ein Meister, eine Chaoskarte), drei auf die Hand, genau eine pro Zug, Tischkarte König oder Dame. Geschossen wird auf Gegner, jeweils mit dem eigenen Revolver. Bei einer Lüge schießt der Rufer, bei einer ehrlichen Karte die Person, die gelegt hat. Beim Meister schießt immer die Person, die ihn gelegt hat. Bei der Chaoskarte schießen alle gleichzeitig. Am Handy wählt man geheim ein Ziel und hält dann den Abzug. Erst wenn sich der Schütze am Fernseher umdreht, wird das Ziel sichtbar. Ohne Wahl wählt die Uhr nach zehn Sekunden ein zufälliges Ziel. Wer einen Gegner getroffen hat, lädt neu. Treffen sich alle gegenseitig, gewinnt das Haus.
8. **Liar's Dice:** Statt Revolvern gibt es Gift. Alle haben einen Becher mit fünf Würfeln und zwei Flaschen. Wer die zweite trinkt, scheidet aus. Jede Runde wird neu gewürfelt. Am Handy hält man den Becher gedrückt, um die eigenen Würfel zu sehen. Wer dran ist, bietet, wie viele Würfel mit einer Augenzahl unter allen Bechern liegen, zum Beispiel „drei Fünfen“. Jedes Gebot muss höher sein: mehr Würfel, oder gleich viele mit höherer Augenzahl. Anzahl und Augenzahl stellt man mit + und − und sechs Würfelknöpfen ein. Statt zu bieten, ruft man **LÜGNER!**. Dann heben alle die Becher, und der Fernseher zählt die passenden Würfel einzeln. Liegen mindestens so viele wie geboten, trinkt der Rufer, sonst der Bieter. Wer zuletzt getrunken hat, eröffnet die nächste Runde. Ist das höchste Gebot erreicht, bleibt nur „Lügner“.
9. **Liar's Dice Traditionell:** Einsen zählen als Joker für jede andere Augenzahl. Bei einem Gebot auf Einsen zählen nur Einsen. Zusätzlich gibt es **PUNKTGENAU!**: Liegen genau so viele wie geboten, trinken alle anderen, und der Rufer eröffnet. Sonst trinkt der Rufer. Mehrere können dabei gleichzeitig ausscheiden.
10. **Echtes Deck (52)**, eine Option von Liar's Deck Klassisch, die der Server weiterhin beherrscht, die Vorphase aber nicht mehr anbietet: ein normales Blatt mit vier Farben und den Werten 2 bis Ass, wahlweise mit zwei Jokern. Jede Runde werden alle Karten gemischt und komplett verteilt, ab dem Startspieler bekommt jeder höchstens eine Karte mehr als die anderen. Der Server lost einen festen Tischwert, zum Beispiel „Könige“, und davon gibt es nur vier echte Karten. Sonst gelten dieselben Regeln. Am Handy liegen große Hände als Raster ohne Scrollen, sortiert nach Wert und Farbe. Beim Ansehen haben passende Karten einen goldenen Rahmen. Bis zu sechs sitzen am Tisch.
11. **Liar's Poker:** Texas Hold'em mit Kugeln statt Chips. Alle bekommen zwei Handkarten, die man am Handy wie in Liar's Deck per Knopf auf- und zudeckt. Bei offenen Karten steht darunter der Name der eigenen besten Kombination. In der Tischmitte werden nach und nach fünf Gemeinschaftskarten aufgedeckt (Flop, Turn, River). Jede Hand kostet eine Kugel Einsatz. Wer dran ist, schiebt, geht mit, erhöht um eine Kugel oder geht ALL-IN auf sechs. Wer aussteigt, hält den Knopf gedrückt und drückt sofort ab, mit so vielen Kugeln in der Trommel wie sein eigener Einsatz. Am Showdown werden alle Hände aufgedeckt. Die beste Hand ist sicher, bei Gleichstand alle Besten. Alle anderen drücken gleichzeitig ab, mit dem Höchsteinsatz in der Trommel. Die Trommel wird für jeden Schuss frisch geladen, das Risiko ist also Kugeln zu 6. Steigen alle anderen aus, gewinnt die letzte Person die Hand ohne Aufdecken. Einmal pro Partie gibt es den **Feiglingsausstieg** ohne Schuss, aber nur, bevor man in der Hand gehandelt hat. Einmal pro Hand darf man vor dem River eine Handkarte gegen die oberste Deckkarte **tauschen**, danach geht der Zug weiter. Läuft die Zugzeit ab, schiebt der Autopilot oder geht mit.
12. **Lügen ohne Revolver** (Variante in Liar's Deck, zwei bis sechs Personen): das klassische Lügen. Alle Karten eines Skatblatts (32) werden verteilt. Wer eröffnet, legt eine bis drei Karten verdeckt und sagt am Handy einen Wert an. Reihum legen alle verdeckt denselben Wert nach, ehrlich oder gelogen, oder rufen **LÜGNER!**. Nur wer als Nächstes dran ist, darf zweifeln. War es gelogen, nimmt der Lügner den ganzen Stapel, sonst der Zweifler. Wer recht hatte, eröffnet neu. Vier Karten gleichen Werts auf einer Hand kommen automatisch offen aus dem Spiel und können nicht mehr angesagt werden. Wer zuerst keine Karten mehr hat, gewinnt; die letzten Karten werden immer aufgedeckt. Bei Zeitablauf legt der Autopilot ehrlich nach oder, wenn nichts passt, eine zufällige Karte. Er zweifelt nur an unmöglichen Ansagen.

Der Server mischt mit `node:crypto` und gibt jede Runde neue, zufällige Karten-IDs aus. Die Lage der Kugel verlässt den Server nie. Spieler erhalten nur ihre eigene Hand. Der Fernseher erhält keine Hand. Gewählte Ziele kennt bis zum Schuss nur der Schütze selbst. Würfel sieht jeder nur unter dem eigenen Becher, bis alle Becher gehoben werden. In Liar's Poker kennen alle nur die eigenen Handkarten und die aufgedeckten Gemeinschaftskarten. Die übrigen Hände erscheinen erst am Showdown, Deck und Kammern nie.

## Kniffel

Würfelspiel für zwei bis sechs Personen am Tisch der Spelunke (wie bei „Lügen“), Spec: `docs/kniffel-tavern-spec.md`. Der Fernseher zeigt den 3D-Tisch mit Würfelteller und den Wertungsblock, die Handys sind Controller und Zuschauerplätze.
Im Setup wählt der Gastgeber nur den Modus (Klau-Kniffel oder Klassik) und die Länge (Kurz oder Standard). Pro Zug gibt es 30 Sekunden. Bis sechs Personen sitzen automatisch alle Verbundenen am Tisch, darüber wählt der Gastgeber aus. Die Dauer steht an der Länge (Kalkulation mit etwa 20 s je Zug, keine Messung).

- **Zug:** Bis zu drei Würfe. Nach Wurf 1 und 2 sperrt oder entsperrt man beliebige Würfel, nur die freien werden neu geworfen. Eintragen geht ab Wurf 1.
- **Klau-Kniffel (Standard):** Ein Block für alle. Freie Felder nimmt jeder Wurf mit Punkten ein. Ein besetztes Feld klaut, wer strikt mehr Punkte wirft (eigene Felder lassen sich so verbessern). Full House, Straßen und Kniffel sind versiegelt, nur ein Kniffel knackt sie. Eine Niete ändert nie ein Feld. Das Spiel endet nach einer festen Zugzahl je Spieler.
- **Klassik:** Jeder hat einen eigenen Block mit 13 Feldern. Jeder Zug füllt genau ein Feld, ein Feld ohne Punkte wird gestrichen (0). **+35** ab 63 Punkten in Einser bis Sechser (Kurz: 7 Züge, Bonus schon ab 42), **+50** für jeden weiteren Kniffel, wenn das eigene Kniffel-Feld schon auf 50 steht. Am Fernseher steht der Block als Matrix mit einer Spalte je Spieler, am Handy zeigt die Liste die eigenen Felder, und Streichen färbt die Bestätigungsleiste rot. Sieg nach Gesamtpunkten, Gleichstand wird geteilt.
- **Fehlklick-Schutz am Handy:** Eintragen braucht immer zwei Tipps (Feld, dann Leiste). Jeder neue Wurf löscht die Auswahl, nach dem Ausrollen ist die Liste 400 ms gesperrt.
- **Zeitablauf und Ausfall:** Läuft die Zugzeit ab, würfelt der Autopilot einmal und trägt das Beste ein. Verliert der aktive Spieler die Verbindung, übernimmt der Autopilot nach 10 Sekunden. Kommt er vorher zurück, spielt er normal weiter, ein früherer Zeitablauf bleibt bestehen. Spätere Aktionen mit altem Spielstand werden ignoriert. Fällt der Fernseher aus, pausiert die Partie.
- **Couch-Reaktionen:** Wartende Spielende und Zuschauer haben drei Knöpfe („Wie mies!“, „Nur Glück!“, „Respekt!“) mit 2 s Pause je Platz, vom Server erzwungen. Sie steigen am Fernseher als Sprechblase mit Figur auf.
- **Ton und Effekte (nur Fernseher):** Prozedurale Klänge für Becher, Sperren, Eintragen, Klauen, Siegelbruch, Niete, Kniffel-Fanfare und Schlussglocke, über den Lautstärkeregler des Einstellungsmenüs. Beim Klauen jubelt der Dieb, das Opfer klagt an, die Kamera schwenkt kurz. Bei einem Kniffel jubelt der ganze Tisch, die Lampe schwingt, und die Kamera wackelt leicht. Mit `prefers-reduced-motion` entfallen Fahrten, Wackeln und Animationen.

## Monopoly

Das vollständige Brettspiel für zwei bis sechs Personen: 3D-Brett am Fernseher, alle Entscheidungen am Handy. Wer darüber hinaus dabei ist, schaut zu.

1. Am Laptop **Monopoly** wählen, Edition und Modus einstellen, dann **Los geht’s**. **Turbo** (Standard) verschenkt zu Beginn je zwei Straßen und wertet nach 20 Runden aus. **Klassik** läuft, bis nur noch eine Person übrig ist. **Partie auswerten** beendet beide Modi jederzeit, dann gewinnt das größte Vermögen.
2. Würfeln, ziehen, freie Felder kaufen. Wer ablehnt oder zu wenig Geld hat, löst eine Auktion aus, bei der alle mitbieten. Ein Pasch bringt einen weiteren Wurf, der dritte in Folge das Gefängnis. Heraus kommt man mit Pasch, Kaution oder Karte.
3. Eine komplette Farbgruppe bringt doppelte Grundmiete und darf gleichmäßig bebaut werden, bis zu vier Häusern und einem Hotel. Hypotheken bringen den halben Preis und keine Miete mehr, Ablösen kostet 10 % Aufschlag.
4. Gehandelt wird im eigenen Zug, höchstens dreimal: Grundstücke, Geld und Gefängnis-Frei-Karten. Die andere Person hat 30 Sekunden zum Antworten.
5. Reicht das Geld nicht, hilft Verkaufen, Beleihen oder Tauschen, sonst folgt der Bankrott.

Trennt sich der Fernseher oder ist kein Mensch mehr verbunden, steht die Partie mit allen Fristen still. Für einzelne getrennte Handys entscheidet nach zehn Sekunden ein Autopilot, der nie freiwillig Geld ausgibt. Wer zurückkommt, spielt sofort selbst weiter.

Eigene Editionen, Bilder, Figuren, Töne und ganze 3D-Welten: [Monopoly anpassen](docs/monopoly-customization.md).

## UNO

Eine schnelle Runde für zwei bis acht Personen: 3D-Tisch am Fernseher, die eigenen Karten am Handy. Wer später beitritt, schaut zu.

1. Am Laptop **UNO** wählen, Edition und Modus einstellen, dann **Los geht’s**. Jede Person bekommt sieben Karten.
2. Gelegt wird eine Karte mit gleicher Farbe, gleicher Zahl oder gleichem Zeichen, `wild`-Karten passen immer. Am Handy Finger auf die Karte, loslassen legt sie. Sonst **Ziehen**; passt die gezogene Karte, darf man sie sofort legen.
3. Wer nur noch eine Karte hat, ruft **UNO!**. Wird es vergessen, tippen die anderen auf **ERWISCHT!**, dann gibt es zwei Strafkarten.
4. **Chaos** (Standard): `+2` und `+4` stapeln, dieselbe Karte darf jederzeit dazwischengeworfen werden, die `7` tauscht die Hand mit einer Person, die `0` lässt alle Hände weiterwandern. **Klassik** lässt das weg.
5. Wer zuerst keine Karte mehr hat, gewinnt. Die Rangliste folgt den Punkten der Restkarten.

Trennt sich der Fernseher oder ist kein Mensch mehr verbunden, steht die Partie mit allen Fristen still. Für einzelne getrennte Handys spielt nach zehn Sekunden ein Autopilot: Er legt oder zieht, wählt Farbe und Person und ruft UNO, wirft aber nie dazwischen und erwischt niemanden. Wer zurückkommt, spielt sofort selbst weiter.

Eigene Editionen, Karten, Figuren, Bilder, Töne und 3D-Themes: [UNO anpassen](docs/uno-customization.md).

## Cards Against Humanity

Ein bitterböses Kartenspiel ab 18 für drei bis acht Personen, komplett in 2D.

1. Am Laptop **Cards Against Humanity** wählen und das Setup festlegen (siehe unten), dann **Los geht’s**.
2. Der Fernseher zeigt eine schwarze Karte mit einer oder zwei Lücken. Alle außer dem Zar wählen aus acht privaten Handkarten; das Handy zeigt den fertigen Satz vor dem Abschicken. Eine Abgabe ist endgültig.
3. Der Zar deckt die gemischten Antworten am Handy einzeln auf und liest vor. Auch die letzte bleibt groß stehen, erst **Zur Wertung** öffnet die Übersicht, dann kürt er den Sieger. Erst danach erscheinen die Namen.
4. Der Sieger bekommt einen Punkt, alle ziehen nach, und der nächste Platz wird Zar. Wer zuerst die Zielpunktzahl erreicht, gewinnt.

Das Setup bietet nur **Sprache** (Deutsch oder Englisch), **Punkte zum Sieg** (5, 7 oder 10, Standard 5) und **Decks** (Mehrfachauswahl; ein eigenes Deck erscheint als zusätzliches Pack). Alles andere ist fest eingestellt:

- Es gibt kein Zeitlimit.
- **Blanko-Joker** (einer pro Person und Partie): Ein Freitext (1–120 Zeichen, getrimmt, ohne Steuer- und Zero-Width-Zeichen, ohne `___`) ersetzt eine Lücke, bei zwei Lücken höchstens eine. Er erscheint im Reveal wie jede andere Karte; wird die Runde ohne Wertung übersprungen, bekommt man ihn zurück.
- **Rando-Bot** (spielt mit, sobald genau drei Personen dabei sind, auch bei der Revanche): Er legt zufällige Karten mit ein, erscheint anonym im Reveal, wird nie Zar, punktet mit eigenem Spott-Banner und kann die Partie gewinnen. Ohne menschliche Einreichung spielt er nicht.
- Karten mit **zwei Lücken** sind dabei.
- Demokratie-Modus, Zeit pro Zug, Hand-Reset und Insider-Karten beherrscht der Server weiterhin, das Setup bietet sie aber nicht mehr an (Abschnitt 1.1 der [Spec](docs/cah-party-spec.md)). Eine Revanche behält die Einstellungen.
- Während Antworten aufgedeckt werden, schicken die Handys **Reaktionen** (Bodenlos, Autsch, Hahaha) an den Fernseher, ohne Namen und mit zwei Sekunden Pause je Person.

Wer länger als 15 Sekunden offline ist, hält die Auswahl nicht mehr auf. Der Gastgeber kann Nachzügler überspringen. Ist der Zar offline, deckt der Gastgeber am Fernseher auf oder überspringt die Wertung. Ist der Fernseher getrennt, pausiert die Partie. Die Karten liegen unter `src/server/cah/decks/`.

**Eigenes Deck:** `src/server/cah/decks/custom.local.json` im Format der mitgelieferten Decks (`"id": "custom"`, Karten-IDs mit Präfix `custom-`). Die Datei steht in der `.gitignore`, wird bei jeder neuen Partie frisch gelesen und braucht keinen Serverneustart. Ist sie fehlerhaft, schreibt der Server eine Warnung ins Log und lässt sie aus.

**Decks:** Mitgeliefert sind drei Packs mit zusammen 90 schwarzen und 250 weißen Karten: _Bissig_ (rabenschwarzer Alltag), _Eskalation_ (Spätstunden-Humor, noch derber) und _Sarkasmus light_ (trocken und bissig, ohne harte Tabus). Im Setup lassen sie sich einzeln an- und abwählen, ein vorhandenes eigenes Deck erscheint als viertes Pack. Mindestens ein Deck bleibt aktiv; reichen die Karten nicht für die Mitspielenden, nennt der Fernseher den Grund und sperrt „Los geht’s“.

**Ton und Musik (nur Fernseher):** Kartenflip beim Aufdecken, ein kurzer Stinger für den Rundensieg, ein Womp-Womp, wenn Rando gewinnt, und ein Plopp bei Reaktionen. Die Klänge laufen über den Regler im Einstellungsmenü und werden beim Verlassen des Spiels geschlossen. Dazu läuft ein eigener, dezenter Late-Night-Loop, der beim Aufdecken und Küren leiser wird. Beim Wiederverbinden erklingt nichts nachträglich.

## Drawful

Zeichnen, lügen, entlarven: ein Partyspiel für drei bis acht Personen, komplett in 2D, auf Deutsch oder Englisch. Spec: [docs/draw-bluff-spec.md](docs/draw-bluff-spec.md).

1. Am Laptop **Drawful** wählen, Sprache und Packs festlegen, dann **Los geht’s**.
2. **Zeichnen (60 s):** Alle zeichnen gleichzeitig einen geheimen, absurden Titel am Handy, mit vier Farben, zwei Pinseln und ohne Radiergummi. Einmal pro Bild lässt sich der letzte Strich zurücknehmen.
3. **Lügen (45 s):** Der Fernseher zeigt ein Bild nach dem anderen. Alle außer dem Künstler erfinden dazu einen falschen Titel. Wer dem Original zu nahe kommt, auch mit Tippfehler, oder eine schon vergebene Lüge schreibt, muss sich etwas Neues ausdenken. Haus-Lügen füllen auf mindestens vier Titel auf.
4. **Abstimmen (30 s):** Alle außer dem Künstler suchen den echten Titel. Die eigene Lüge ist gesperrt.
5. **Enthüllen:** Der Fernseher deckt erst die erfolgreichen Lügen auf, dann das Original und die Punkte. Am Ende folgen Podest und die Galerie aller Bilder.

| Ereignis | Punkte |
|---|---|
| Echten Titel gefunden | +1000 |
| Jemand fällt auf deine Lüge herein | +500 je Stimme |
| Jemand findet den echten Titel deines Bildes | +500 je Stimme |

- **Optionen:** nur Sprache und Packs. Jede Person zeichnet ein Bild in 60 Sekunden. Eine Revanche behält die Optionen und meidet schon gespielte Titel.
- **Packs:** Deutsch _Skurril_ (60 Titel) und _Bissig_ (40, ab 18), Englisch `en-quirky` (60) und `en-biting` (40, ab 18). Sie liegen unter `src/server/draw/prompts/`.
- **Eigenes Pack:** `src/server/draw/prompts/custom.local.json` im Format der mitgelieferten Packs (`"id": "custom"`, IDs mit Präfix `custom-`). `lang` (`de` oder `en`) und `decoys` (höchstens zwei Haus-Lügen je Titel) sind optional; ohne `lang` steht das Pack in beiden Sprachen bereit. Die Datei steht in der `.gitignore` und wird bei jeder neuen Partie frisch gelesen. Ist sie fehlerhaft, schreibt der Server eine Warnung ins Log und lässt sie aus.
- **Ausfälle:** Auf ein getrenntes Handy wartet eine Phase höchstens 15 Sekunden. Der Gastgeber kann mit **Ohne Nachzügler weiter** (zweimal klicken) früher weiterschalten. Ein angefangenes Bild zählt auch ohne „Fertig“, ein leeres wird übersprungen. Wer zurückkommt, findet Striche, Lüge und Stimme wieder vor. Ist der Fernseher getrennt, pausiert die Partie mit Restzeit. Ohne ein einziges Handy steht die Uhr, mit nur einem beginnt kein neues Bild von selbst.
- **Geheimhaltung:** Fremde Titel und Striche verlassen den Server erst, wenn das Bild hängt. Künstler, Original und Autoren stehen in keiner Ansicht, bevor der Fernseher sie auflöst. Nur der Künstler selbst kennt seinen Titel.

## skribbl.io

Eine Person zeichnet, alle anderen tippen um die Wette: für zwei bis acht Personen, komplett in 2D, auf Deutsch oder Englisch. Spec: [docs/scribble-spec.md](docs/scribble-spec.md).

1. Am Laptop **skribbl.io** wählen, Sprache, Packs und Runden (1 oder 2, Standard 1) festlegen, dann **Los geht’s**. Jeder zeichnet einmal pro Runde.
2. **Wort wählen (10 s):** Wer dran ist, bekommt am Handy geheim drei Wörter. Nach Ablauf wählt der Server.
3. **Zeichnen und raten (80 s):** Der Fernseher zeichnet live mit. Am Handy gibt es zwölf Farben, drei Pinsel, Radierer, Zurücknehmen und Löschen. Alle anderen tippen ihre Lösung. Bei 40 und 20 Sekunden Rest deckt der Server Buchstaben auf, zusammen höchstens 40 Prozent. Sobald alle verbundenen Rater getroffen haben, endet der Zug.
4. **Auflösung (4 s):** Wort und Punkte, dann ist die nächste Person dran. Am Ende folgt die Rangliste.

| Ereignis | Punkte |
|---|---|
| Wort erraten | 100 bis 500, je nach Restzeit |
| Eigenes Bild erraten | bis 500, je nach Anteil der Treffer |

- **Tipps:** Groß- und Kleinschreibung, Umlaute (`ä`, `ae` oder `a`), `ß`, Leerzeichen und Artikel spielen keine Rolle. Falsche Tipps stehen kurz am Fernseher. „Knapp daneben“ erscheint nur am eigenen Handy, und bei einem Treffer zeigt der Fernseher nur den Namen.
- **Packs:** Deutsch _Klassik_ (110 Wörter) und _Schwer_ (70), Englisch `en-classic` (110) und `en-hard` (70). Sie liegen unter `src/server/scribble/words/`.
- **Eigenes Pack:** `src/server/scribble/words/custom.local.json`, zum Beispiel `{ "id": "custom", "title": "Familie", "words": ["Omas Garten", "Campingbus"] }`. Wörter haben 3 bis 24 Zeichen, nur Buchstaben, Leerzeichen und Bindestriche. Ohne `lang` (`de` oder `en`) steht das Pack in beiden Sprachen bereit. Die Datei steht in der `.gitignore` und wird bei jeder neuen Partie frisch gelesen. Ist sie fehlerhaft, schreibt der Server eine Warnung ins Log und lässt sie aus.
- **Ausfälle:** Der Gastgeber kann jeden Zug mit **Zug überspringen** beenden. Fehlt die zeichnende Person zehn Sekunden am Stück, folgt die Auflösung. Ist der Fernseher getrennt oder nur noch eine Person verbunden, steht die Uhr. Wer zurückkommt, sieht das ganze Bild wieder.
- **Bots** wählen Wörter, kritzeln und raten aus den mitgelieferten Packs. Die Lösung kennen sie nicht.

## Shy Guy Says

Flaggen heben, Finten widerstehen: ein Reaktionsspiel für zwei bis acht Personen. Spec: [docs/shy-guy-says-spec.md](docs/shy-guy-says-spec.md).

1. Am Laptop **Shy Guy Says** wählen, bei Bedarf die Zahl der Runden ändern (1, 3 oder 5, Standard 1), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. Der Ansager auf dem Fernseher hebt im Takt eine Flagge: Rot ist links, Blau ist rechts. Drückt am Handy dieselbe Seite. Es zählt nur der erste Druck je Takt.
3. Das Tempo steigt in sieben Stufen, ab Stufe 3 kommen Finten dazu. Wer falsch drückt, hereinfällt oder zu langsam ist, fliegt.
4. Wer übrig bleibt, gewinnt die Runde. Eine Runde dauert höchstens rund eine Minute, dazu kommt gegebenenfalls das Stechen.

| Der Ansager … | Richtig ist |
| --- | --- |
| hebt eine Flagge | diese Seite drücken |
| hebt eine Flagge und zieht sie gleich wieder ein | nicht drücken |
| zieht die erste Flagge ein und hebt die andere | die zweite Seite drücken |
| hebt beide Flaggen | nicht drücken |

- **Stechen:** Fallen alle Verbliebenen im selben Takt oder steht nach der letzten Stufe noch mehr als eine Person, fliegt in jedem Takt die langsamste Reaktion. Nach drei ergebnislosen Takten hintereinander teilt ihr euch die Runde.
- **Punkte:** einer für jeden Mitspieler, der vor euch ausgeschieden ist. Bei mehreren Runden zählt die Summe.
- **Geheimhaltung:** Der Server würfelt jeden Takt erst im Moment des Signals. Bis die Flagge zurückgeht, ist eine Finte in Bild, Ton und Daten nicht von einem echten Kommando zu unterscheiden. Das Handy zeigt die Flaggen nicht an.
- **Ausfälle:** Fehlt der Fernseher oder sind alle Handys weg, verfällt der laufende Takt, und nach einem Countdown geht es im selben Stand weiter. Ein einzelnes getrenntes Handy hält das Spiel nicht auf: Es übersteht Finten und fliegt beim nächsten echten Kommando.
- **Revanche** startet im Endstand sofort die nächste Partie mit derselben Rundenzahl.

## Bumper Balls

Rammen, schlittern, nicht baden gehen: Zwei bis acht Personen stehen gleichzeitig auf einer Eisscholle, die Ring für Ring abbricht. Spec: [docs/ice-arena-3d-spec.md](docs/ice-arena-3d-spec.md).

1. Am Laptop **Bumper Balls** wählen, bei Bedarf die Rundenzahl ändern (1, 3 oder 5, Standard 1), dann **Los geht’s**.
2. **Steuern:** links am Handy der Stick, rechts **RAMMEN**. Der Rammstoß lädt 2,5 Sekunden nach. Wer trifft, bleibt fast stehen, wer verfehlt, rutscht weit.
3. **Scholle:** Alle acht Sekunden bricht der äußere Ring, Risse kündigen das 2,5 Sekunden vorher an. Zuletzt schmilzt auch die Restscholle. An der Kante bleibt ein kurzer Moment, um sich zu retten.
4. **Im Wasser** schickt ihr Reaktionen auf den Fernseher und seid zur nächsten Runde wieder dabei.
5. **Eine Runde** führt direkt in den Endstand mit Sieger und wer wen versenkt hat. **Nochmal** startet sofort die nächste, ohne Umweg über die Einstellungen. Die Rundenzahl ändert ihr dann über **Zur Spielauswahl**.

| Ereignis | Punkte |
|---|---|
| Als Einziger noch auf dem Eis | +3 |
| Die Letzten fallen gleichzeitig | je +1 |
| Jemand fällt höchstens drei Sekunden nach deiner Berührung | +1 |

- **Überraschungen:** Runde 1 ist blankes Eis. Bei drei oder fünf Runden gilt ab Runde 2 je einer dieser Modifikatoren: Eisberg-Bumper, Spiegelglatt, Polarwind oder Schwergewicht-Kristall. Keiner kommt doppelt, bevor alle dran waren.
- **Endstand:** Es gewinnen die meisten Punkte. Bei Gleichstand teilt ihr euch den Sieg, das kann ab fünf Personen auch in einer einzelnen Runde vorkommen. Dazu gibt es die Titel „Eisbrecher“, „Kanten-Akrobat“ und „Eigen-Platscher“. Bei drei oder fünf Runden führt **Revanche** mit denselben Einstellungen zurück ins Setup.
- **Ausfälle:** Ein getrenntes Handy hält nichts auf, die Figur rutscht aus und kann gerammt werden. Wer zurückkommt, steuert sofort weiter oder ist ab der nächsten Runde wieder dabei. Ist der Fernseher getrennt, steht die Runde still und geht nach seiner Rückkehr mit einem kurzen 3-2-1 weiter. Sind am Rundenende weniger als zwei Handys verbunden, wartet das Spiel; der Gastgeber kann stattdessen **Partie werten** wählen.
- Ohne WebGL zeigt der Fernseher die Scholle als 2D-Aufsicht.

## Augen auf!

Hinschauen, merken, richtig tippen für zwei bis acht Personen. Spec: [docs/eyes-open-spec.md](docs/eyes-open-spec.md).

1. Am Laptop **Augen auf!** wählen, bei Bedarf die Rundenzahl ändern (3, 5 oder 7, Standard 5), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. Der Fernseher zeigt wenige Sekunden eine belebte 3D-Szene: Party-Wohnzimmer, Marktplatz oder Stadtpark. Dann fällt der Vorhang, und erst jetzt kommt die Frage.
3. Am Handy tippt jeder verdeckt eine von vier Antworten, dafür sind 12 Sekunden Zeit. Die erste Antwort ist endgültig.
4. Zur Auflösung öffnet sich der Vorhang wieder und die Szene zeigt die Lösung. Die Handys erfahren ihr Ergebnis kurz danach.

- **Aufgaben:** zählen, ein Detail, ein Ereignis („Wer hat den Kuchen stibitzt?“) und ab Stufe 2 der Vergleich zweier Szenen: Was ist verschwunden, was hat sich verändert?
- **Steigerung:** Von Stufe zu Stufe steht mehr im Bild, und es bleibt weniger Zeit zum Hinschauen.
- **Wertung:** 600 Punkte für die richtige Antwort und bis zu 400 für Tempo, sonst 0. Die letzte Runde zählt doppelt. Bei Gleichstand teilt ihr euch den Sieg.
- **Nochmal** startet im Endstand sofort die nächste Partie mit derselben Rundenzahl.
- **Ausfälle:** Auf ein getrenntes Handy wartet die Frage höchstens 3 Sekunden. Wer rechtzeitig zurückkommt, kann noch tippen, eine abgegebene Antwort bleibt gültig. Fehlt der Fernseher oder sind alle Mitspielerhandys weg, pausiert die Partie mit Restzeit. Lief gerade die Szene, beginnt die Runde danach mit einer neuen.
- **Geheimhaltung:** Handys bekommen die Szene nie, der Fernseher bekommt die Frage erst mit dem Vorhang und die Lösung erst zur Auflösung.
- Ohne WebGL zeichnet der Fernseher dieselben Szenen in 2D.

## Heiße Kartoffel

Aufgabe lösen, weiterwerfen, nicht erwischt werden, für zwei bis acht Personen. Spec: [docs/hot-potato-spec.md](docs/hot-potato-spec.md).

1. Am Laptop **Heiße Kartoffel** wählen, bei Bedarf den Modus ändern (**1 Runde** oder **K.O.**, Standard 1 Runde), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. Wer die Kartoffel hat, löst am Handy eine kurze Aufgabe: Farbe antippen, drei Rechnungen, wischen, Symbole der Reihe nach tippen, Balken stoppen oder einen Gegenstand finden. Nach einem Fehler sind Eingaben kurz gesperrt.
3. Danach tippst du an, wer sie bekommt. Gibt es nur ein Ziel, fliegt sie von selbst.
4. Irgendwann explodiert sie, im Schnitt nach 30 Sekunden, im K.O. nach 23. Vier Hitzestufen warnen, den genauen Moment kennt nur der Server.

- **1 Runde:** Eine Explosion entscheidet. Wen es erwischt, der verliert, alle anderen sind gerettet.
- **K.O.:** Wen es erwischt, der ist raus. Mit neuer Kartoffel geht es weiter, bis eine Person übrig ist.
- **Wer geworfen hat, ist sicher.** Läuft die Zeit im Flug ab, trifft es bei der Landung den Empfänger.
- **Nochmal** startet im Endstand sofort die nächste Partie im selben Modus.
- **Ausfälle:** Ist das Handy mit der Kartoffel getrennt, läuft die Zeit weiter. Nach 3 Sekunden übernimmt der Autopilot und wirft 4 Sekunden später. Wer zurückkommt, macht sofort selbst weiter. Fehlt der Fernseher oder sind alle Mitspielerhandys weg, pausiert die Partie samt Zündzeit.
- Ohne WebGL zeigt der Fernseher den Kreis in 2D.

## Bowser's Big Blast

Ein Zünder ist scharf: ein Nervenspiel für zwei bis acht Personen. Spec: [docs/bowsers-big-blast-spec.md](docs/bowsers-big-blast-spec.md).

1. Am Laptop **Bowser's Big Blast** wählen, bei Bedarf die Rundenzahl ändern (1 oder 3, Standard 1), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. An der Bombe hängen vier bis acht farbige Zünder, genau einer ist scharf. Wer dran ist, drückt am Handy einen freien.
3. Der Funke läuft das Kabel entlang: *Pffft!*, und die nächste Person ist dran, oder *KA-BLAMM!*, und du bist raus.
4. Nach jeder Explosion kommen neue Zünder. Wer als Letzter übrig bleibt, gewinnt die Runde.

- **Fair:** Es gibt immer genau so viele Zünder, dass alle gleich oft drankämen. Zu zweit sind es vier, zu dritt sechs, sonst einer je Person.
- **Spätestens der letzte Zünder explodiert.** Drücken müsst ihr ihn trotzdem selbst.
- **Zugzeit:** Nach 10 Sekunden drückt der Zufall, im ersten Zug mit neuen Zündern nach 11,5.
- **Drei Runden:** Je Runde gibt es einen Punkt für jede Person, die du überlebt hast. Es gewinnt die höchste Summe, bei Gleichstand teilt ihr euch den Sieg.
- **Revanche** startet im Endstand sofort die nächste Partie mit derselben Rundenzahl.
- **Ausfälle:** Ist das Handy der Person am Zug 3 Sekunden getrennt, drückt der Zufall. Wer vorher zurückkommt, wählt selbst. Fehlt der Fernseher oder sind alle Mitspielerhandys weg, pausiert die Partie.

## Punktlandung

Ein Finger, ein Versuch: ein Geschicklichkeits-Wettkampf für zwei bis acht Personen. Spec: [docs/pinpoint-spec.md](docs/pinpoint-spec.md).

1. Am Laptop **Punktlandung** wählen, bei Bedarf die Zahl der Disziplinen ändern (3 oder 5, Standard 5), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. Vor jeder Disziplin zeigt der Fernseher einen Probelauf: wie lang der Bremsweg ist, wie kräftig der Strahl oder wie weit eine Kugel rollt. Die Werte sind jedes Mal neu.
3. Danach spielen alle gleichzeitig. Je nach Disziplin tippt ihr genau einmal oder haltet gedrückt und lasst los.
4. Im Foto-Finish misst der Fernseher nach, die Punkte fliegen in den Gesamtstand, und am Ende steht das Treppchen.

| Disziplin | Bedienung | Ziel | Null Punkte bei |
| --- | --- | --- | --- |
| **Klippen-Bremse** | tippen | so knapp wie möglich vor der Kante halten, auf nasser Straße rutscht es länger | Absturz |
| **Spätzünder** | tippen | den Fallschirm so spät wie möglich öffnen und noch sanft landen | Bruchlandung |
| **Randvoll** | halten | das Glas bis zum Strich füllen, es läuft kurz nach | Überlaufen |
| **Ziel-Bowling** | halten | die Kugel genau auf der Marke ausrollen lassen | weit daneben |
| **Katapult-Treffer** | halten | ins Schwarze treffen, der Wind schiebt mit | weit daneben |

- **Wertung:** 1000 Punkte für eine perfekte Landung, mit jedem Abstand weniger. Wer weiter weg ist als das Vierfache der Entfernung für 500 Punkte, bekommt nichts. Bei Gleichstand teilt ihr euch den Sieg.
- **Fairness im WLAN:** Beim Tippen zählt der Moment der Berührung, beim Halten die Dauer am Handy. Der Server gleicht höchstens 150 ms Verzögerung aus.
- **Geheimhaltung:** Beim Halten zeigt der Fernseher bis zum Foto-Finish nur, wer fertig ist. Handys erfahren weder Probelauf noch Ziel, und solange gehalten wird, gibt es weder Countdown noch Musik zum Mitzählen.
- **Ausfälle:** Fehlt der Fernseher oder sind alle Handys weg, pausiert die Partie. Lief gerade ein Probelauf oder ein Versuch, beginnt die Disziplin danach mit neuen Werten von vorn. Auf ein einzelnes getrenntes Handy wartet eine Halte-Disziplin höchstens 3 Sekunden.
- **Revanche** startet im Endstand sofort die nächste Partie mit derselben Zahl an Disziplinen.

## Blinde Stoppuhr

Im Kopf weiterzählen, wenn die Uhr verschwindet, für zwei bis acht Personen. Spec: [docs/blind-stopwatch-spec.md](docs/blind-stopwatch-spec.md).

1. Am Laptop **Blinde Stoppuhr** wählen, bei Bedarf die Rundenzahl ändern (1, 3 oder 5, Standard 1), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. Der Fernseher nennt eine Zielzeit zwischen 5,5 und 11 Sekunden und zählt 3 – 2 – 1. Dann läuft die Uhr, nach genau 2 Sekunden klappt eine Blende darüber.
3. Zählt im Kopf weiter und tippt am Handy einmal auf **STOPP!**. Der Fernseher stört dabei mit falschen Uhren, einem Metronom im falschen Takt und Sprüchen wie „JETZT!“.
4. Auf dem Zeitstrahl fallen die Ergebnisse vom schlechtesten zum besten herein, danach fliegen die Punkte auf die Karten.

- **Wertung:** 1000 Punkte für die genaue Zeit, 500 bei einer halben Sekunde daneben, ab 2 Sekunden nichts. Zu früh und zu spät zählen gleich, bei Gleichstand teilt ihr euch den Sieg. „Punktlandung!“ (unter 0,10 s daneben) ist ein Abzeichen ohne Extrapunkte.
- **Ein Tipp, kein Zurück:** Solange die Uhr sichtbar ist, bleibt der Knopf gesperrt. Wer bis 4,5 Sekunden nach der Zielzeit nicht tippt, bekommt „Nicht gestoppt“ und 0 Punkte.
- **Fairness im WLAN:** Es zählt der Moment der Berührung. Der Server gleicht höchstens 150 ms Verzögerung aus.
- **Geheimhaltung:** Bis zur Auflösung ist nur zu sehen, wer schon gestoppt hat, nicht bei welcher Zeit. In Countdown und Lauf schweigt die Musik, sonst ließe sich nach ihr zählen.
- **Ausfälle:** Fehlt der Fernseher oder sind alle Handys weg, pausiert die Partie. Lief gerade Countdown oder Uhr, beginnt die Runde danach mit neuer Zielzeit von vorn. Auf ein einzelnes getrenntes Handy wartet niemand; wer vor dem Ende zurück ist, darf noch stoppen.
- **Revanche** startet im Endstand sofort die nächste Partie mit derselben Rundenzahl.

## Perfect Slice

Ein Strich, zwei gleiche Hälften: ein Augenmaß-Spiel für zwei bis acht Personen. Spec: [docs/perfect-slice-spec.md](docs/perfect-slice-spec.md).

1. Am Laptop **Perfect Slice** wählen, bei Bedarf die Zahl der Runden ändern (1, 3 oder 5, Standard 1), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. Nach dem Countdown erscheint auf Fernseher und Handys dieselbe schief liegende Figur, eine von 24.
3. Ihr habt 10 Sekunden und genau einen Versuch: einen Strich über das Handy ziehen und loslassen. Er wird zur Geraden über das ganze Feld verlängert, die Richtung zählt also mehr als die Länge.
4. Am Fernseher fällt für jeden die Klinge, vom schlechtesten zum besten Schnitt. Jede Hälfte zeigt ihren Anteil auf 0,1 % genau.

- **Wertung:** 1000 Punkte für genau 50 : 50, bei 49 : 51 noch 886, bei 45 : 55 noch 531, bei 40 : 60 noch 262. Daneben oder gar nicht geschnitten gibt 0. Weniger als 0,5 Prozentpunkte neben der Mitte ist ein „Perfekter Schnitt!“. Bei Gleichstand teilt ihr euch den Sieg.
- **Versehentlich getippt:** Ein zu kurzer Strich zählt nicht. Zieht ihr zum Anfang zurück, könnt ihr neu ansetzen. Läuft die Zeit ab, während der Finger noch aufliegt, zählt der Strich, wie er liegt.
- **Geheimhaltung:** Bis zur Auflösung zeigt der Fernseher nur, wer fertig ist.
- **Ausfälle:** Fehlt der Fernseher oder sind alle Handys weg, pausiert die Partie, die Handys verdecken so lange die Figur. Auf ein einzelnes getrenntes Handy warten die anderen höchstens 3 Sekunden. Wer schon geschnitten hatte, behält seinen Schnitt.
- **Revanche** startet im Endstand sofort die nächste Partie mit derselben Rundenzahl und mit Figuren, die noch nicht dran waren.

## Look Away

Schau bloß nicht in dieselbe Richtung, für zwei bis acht Personen. Spec: [docs/look-away-spec.md](docs/look-away-spec.md).

1. Am Laptop **Look Away** wählen, bei Bedarf Modus und Rundenzahl ändern (1, 3 oder 5, Standard: **Alle vs. Ansager** mit einer Runde), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. In jedem Takt tippt ihr am Handy geheim auf oben, unten, links oder rechts. Dafür habt ihr drei Sekunden, die erste Wahl gilt.
3. Bei „3!“ drehen sich am Fernseher alle Köpfe gleichzeitig. Wer dahin schaut wie der Ansager oder der Fänger, ist raus.
4. Wer als Letzter übrig ist, gewinnt die Runde.

- **Alle vs. Ansager:** Die Eule zieht ihre Richtung zufällig. Erwischt sie alle auf einmal, gibt es ein Stechen und niemand scheidet aus.
- **1 vs. Alle:** Jeden Takt ist jemand anderes der Fänger. Er wählt wie alle anderen am Handy und ist in diesem Takt selbst sicher.
- **Eskalation:** Ab Takt 5 sind in jedem Takt zwei Richtungen gesperrt. Wer nach Takt 12 noch steht, gewinnt gemeinsam.
- **Punkte** gibt es bei 3 und 5 Runden: je einen für jede Person, die in einem früheren Takt ausgeschieden ist.
- **Geheimhaltung:** Bis „3!“ sehen alle nur, wer schon gewählt hat. Auch das eigene Handy zeigt nach dem Tipp nicht mehr, wohin.
- **Ausfälle:** Wer nicht wählt oder getrennt ist, schaut in eine zufällige Richtung. Ein getrennter Fänger wird übersprungen. Fehlt der Fernseher oder sind alle Handys weg, pausiert die Partie, und ein laufender Takt beginnt danach von vorn.
- **Revanche** startet im Endstand sofort die nächste Partie mit denselben Einstellungen.

## Balloon Burst

Pumpen, bis kurz vor dem Knall, für zwei bis acht Personen. Spec: [docs/balloon-burst-spec.md](docs/balloon-burst-spec.md).

1. Am Laptop **Balloon Burst** wählen, bei Bedarf die Rundenzahl ändern (1, 3 oder 5, Standard 1), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. Der Fernseher nennt den Ballon-Typ und die Spanne, in der er platzt. Die genaue Grenze ist geheim, für alle gleich und jede Runde neu.
3. Alle halten gleichzeitig den Knopf am Handy gedrückt und lassen los, wenn sie sich nicht mehr trauen. Jeder hat einen Versuch.
4. Danach bläst der Fernseher alle Ballons gemeinsam auf. Wer losgelassen hat, bleibt bei seinem Prozentwert stehen, die übrigen platzen.

| Ballon | platzt zwischen |
| --- | --- |
| **Klassik** | 4 und 9 Sekunden |
| **Mega-Kugel** | 6 und 14 Sekunden |
| **Dünnhaut** | 2 und 6 Sekunden |

- **Wertung:** Es zählt, wie nah du an der Grenze warst, und zwar hoch drei: 50 % bringen 125 Punkte, 90 % schon 729. Wer platzt oder nicht pumpt, bekommt nichts. Hat niemand Punkte geholt, gewinnt der Ballon.
- **Geheimhaltung:** Beim Pumpen zeigt der Fernseher nur „Pumpt…“ oder „Gestoppt!“. Auch wer schon über der Grenze ist, merkt davon bis zur Auflösung nichts.
- **Fairness im WLAN:** Es zählt die Haltedauer am Handy. Der Server gleicht höchstens 150 ms Verzögerung aus.
- **Ausfälle:** Fehlt der Fernseher oder sind alle Handys weg, pausiert die Partie. Wurde gerade gepumpt, beginnt die Runde danach mit neuer Grenze von vorn. Auf ein einzelnes getrenntes Handy wartet die Runde höchstens 3 Sekunden, sein angefangener Versuch verfällt.
- **Revanche** startet im Endstand sofort die nächste Partie mit derselben Rundenzahl.

## Mario Party

Ein 3D-Brettspiel für zwei bis vier Personen, weitere schauen zu. Spec: [docs/party-board-spec.md](docs/party-board-spec.md).

1. Am Laptop **Mario Party** wählen, dann Brett und Länge (5, 10 oder 15 Runden, Standard 10). Bei mehr als vier Personen wählt der Gastgeber, wer mitspielt.
2. Wer dran ist, stößt am Handy das Zahlenfass an (1–10) und läuft los. An Abzweigungen, Shops, Perlen und Türmen fragt das Handy nach, ohne Zeitdruck. Alle beginnen mit 15 Münzen und einem Doppelfass.
3. Nach jeder Runde folgt eines von acht Minispielen. Vorher zeigt der Fernseher Regel und Preisgeld; es startet, sobald alle „Bereit!“ getippt haben oder der Gastgeber **Jetzt starten** drückt. Die acht sind: Shy Guy Says, Look Away, Balloon Burst, Blinde Stoppuhr, Bowser's Big Blast, Perfect Slice, Bumper Balls und Heiße Kartoffel (K.o.). Die ersten drei Plätze bekommen 10, 5 und 2 Münzen. In der ersten Runde ist die Würfelreihenfolge ausgelost, danach würfelt zuerst, wer im letzten Minispiel vorn lag. Kein Spiel kommt zweimal hintereinander, und erst wenn alle acht dran waren, wiederholt sich eines.
4. In den letzten drei Runden zählen Blau und Rot doppelt (±6 statt ±3). Danach gibt es je eine Bonus-Perle für die meisten Felder, Gegenstände und Siege. Jedes Brett nennt seine Perlen anders (Leuchtperlen, Feuerkristalle, Schatztruhen) und hat eigene Feldformen. Es gewinnt, wer die meisten davon hat, bei Gleichstand entscheiden Münzen, dann Siege.

| Brett | Schatz | Besonderheit |
| --- | --- | --- |
| **Sonnen-Insel** | Leuchtperle für 20 Münzen, zieht nach jedem Kauf um | Alle drei Runden wechseln Ebbe und Flut. Die Sandbank ist nur bei Ebbe offen, die Flut spült alle an Land. Die Brücke kostet Zoll. |
| **Vulkan-Gipfel** | Feuerkristall am Gipfel für 10, 20 oder 30 Münzen, danach geht es zurück zum Start | Kurze Risiko-Pfade oder sichere Serpentinen. Alle drei Runden bebt der Berg und wirft jeden vom Risiko-Pfad. |
| **Schatz-Hafen** | Vier Türme bringen ab 10, 30 und 50 eingezahlten Münzen 1, 2 und 3 Schatztruhen | Der Turm gehört, wer am meisten eingezahlt hat. Wer überboten wird, verliert auch die Truhen. |

- **Gegenstände** (höchstens drei, einer je Zug vor dem Wurf): Doppelfass, Wunschfass (1–6), Strudel zum Ziel, Schnecken-Fluch (nächster Wurf höchstens 3), Tausch-Handschuh und Schutzschild gegen Klau und Fluch.
- **Felder:** Am Klau-Stand gibt es Münzen gratis, eine Perle für 40 Münzen oder am Hafen eine Sabotage für 25. Beim Duell gewinnt der höhere Wurf den Einsatz. `?` löst ein Ereignis aus.
- **Ausfälle:** Fehlt der Fernseher, steht die Partie. Ist ein Handy getrennt, wenn es gefragt ist, spielt nach 12 Sekunden der Autopilot für diesen Platz, bis es zurück ist.
- **Nochmal** startet mit denselben Leuten sofort die nächste Partie auf demselben Brett.

## Museums-Einbruch

Asymmetrisch, eine Person gegen alle, zwei bis sechs Personen. Sind mehr online, schauen die übrigen auf ihrem Handy zu (nur öffentliche Informationen). Technische Spec: [docs/museum-heist-3d-spec.md](docs/museum-heist-3d-spec.md). Stand: Meilenstein 4 (Robustheit und Anti-Cheat-Beweis); alle Meilensteine der Spec sind umgesetzt.

1. Am Laptop **Museums-Einbruch** wählen. Der Gastgeber wählt nur das Museum (**Klassik-Galerie** oder **Juwelen-Tresor**) und den Dieb (oder **Zufall**). Gespielt wird eine Runde von 3:00 Minuten, das Beuteziel sind 3 von 5 Exponaten. Bei mehr als sechs Spielern legt er außerdem fest, wer zuschaut.
2. Nach dem Start wählt der Dieb in 12 Sekunden geheim einen von zwei Einstiegsschächten. Der Fernseher zeigt die Klassik-Galerie als 3D-Diorama bei Nacht.
3. **Dieb:** Auf dem dunklen Grundriss tippen, um hinzuschleichen (2 Kacheln/s). Halten hängt einen Wegpunkt an. Ein Tipp auf eine Vitrine läuft hin und knackt sie in 3 Sekunden. Sprinten ist schneller, hinterlässt aber alle drei Kacheln einen Fußabdruck am Fernseher und löst Bodensensoren aus. **Abblenden** dunkelt das Handy ab, damit niemand vom Nachbarplatz mitliest. Ist das Beuteziel erreicht, öffnen sich die Fluchtschächte.
4. **Sicherheit:** Die Stationen werden automatisch verteilt, und auf dem Handy zeigt eine Teamleiste, wer welche Stationen steuert. Bei zwei bis drei Spielern übernimmt eine Person mehrere Stationen und wechselt über Tabs, ab fünf Personen gibt es zwei Wachen. Die Suchscheinwerfer werden durch Ziehen auf der Karte geschwenkt, drehen aber nur 45° pro Sekunde. Mit den Sicherheitstüren schließt ihr einzelne Durchgänge für 9 Sekunden. Höchstens zwei Türen dürfen gleichzeitig zu sein, danach kühlt jede Tür 12 Sekunden ab. Eine Tür, die einen Ausgang oder eine Vitrine abschneiden würde, bleibt offen.
5. Am Fernseher ist der Dieb unsichtbar. Er blitzt nur kurz als Silhouette mit Sonar-Ring auf, wenn Glas bricht, er sprintet oder ein Sensor anschlägt. Live sichtbar ist er nur, solange ein Lichtkegel ihn trifft. Hält ein Scheinwerfer ihn 2 Sekunden lang, verliert er eine Tarnladung (2 bei zwei Personen, 3 bei drei bis vier, 4 bei fünf bis sechs). Ohne Ladung führt der nächste solche Treffer zur Festnahme.
   - **Laser-Schranken** (Station _Laser_): Zwei Gruppen A und B sichern Kronsaal und Skulpturenhof (A) beziehungsweise Gemäldegalerie und Eingangshalle (B). Sie sind nie gleichzeitig scharf. Das Muster `A`, `B` oder `Takt` (A und B wechseln alle 2,5 Sekunden) wählt das Team. Eine neue Gruppe flackert erst 0,8 Sekunden ungefährlich, danach kühlt die Umschaltung 4 Sekunden ab. Streift der Dieb einen scharfen Laser, gibt es einen Ping auf der Kantenmitte, 5 Sekunden Alarm mit Sirene, rotem Blinklicht und Ticker, und die Scheinwerfer drehen 1,5-mal so schnell.
   - **Kameras** (Station _Kameras_): Zwei Kameras in den Mittelräumen schwenken automatisch ±45° (Reichweite 6, halber Winkel 22°, höchstens 40°/s). Ein Tipp auf die Karte richtet eine Kamera für 6 Sekunden aus (bis ±60° um ihre Grundrichtung), danach kühlt sie 10 Sekunden ab. Wände und geschlossene Türen blockieren die Sicht. Eine Kamera macht den Dieb sichtbar, baut aber keinen Lock auf.
   - **Wachen** (Station _Wachen_): Eine Wache bei zwei bis vier Personen, zwei ab fünf. Ein Tipp auf die Karte schickt sie über A\* zur Kachel (2,2 Kacheln/s, gesperrte Türen sind Wand), danach patrouilliert sie auf den Nachbarkacheln. Ihre Laterne (Reichweite 3, 25°) macht den Dieb sichtbar. Steht sie höchstens eine Kachel entfernt und hat freie Sicht, gilt: Ist der Dieb erfasst oder hat keine Ladung mehr, ist es eine **Festnahme**. Sonst kostet es eine Ladung, es gibt einen Ping, und die Wache ist 3 Sekunden betäubt. Wachen reagieren nie von selbst auf den verborgenen Dieb.
   - **Köder** (Dieb, 2× pro Runde): Auf einen Raum tippen, und es entstehen drei Schritt-Pings im Sprint-Takt. Für Fernseher und Sicherheit sind sie von echten Sprint-Schritten nicht zu unterscheiden.
   - **Störsender** (Dieb, 1× pro Runde): Eine Kamera oder ein Laser fällt 6 Sekunden aus. Der Ticker meldet nur „KAMERA 2 GESTÖRT“, ohne Positionshinweis.
   - **Ton** (nur am Fernseher, aus öffentlichen Daten): Herzschlag (schneller bei knapper Zeit und im Alarm, kräftiger bei wenig Ladungen), Laser-Brummen, Tür-Hydraulik, Glas-Klicken, Sonar, EMP-Zischen, Sirene und Fanfare. Der Ton startet nach einem Klick des Gastgebers, der Knopf unten rechts schaltet ihn stumm, und beim Verlassen in die Spielauswahl wird der Audio-Kontext geschlossen.
6. Der Dieb gewinnt mit genug Beute durch einen offenen Schacht. Die Sicherheit gewinnt durch Festnahme oder Zeitablauf. Bei Festnahme und Flucht fährt die Kamera kurz auf die Stelle zu, bei Alarm blitzt und wackelt der Bildschirm. Danach zeigt der Fernseher Grund, Beute, Restzeit, Tarnung und die Punkte (Dieb: 1 Punkt je erbeutetem Exponat plus 3 für die Flucht, Sicherheit: 2 Punkte bei Festnahme, 1 bei Zeitablauf).
   - Danach startet **Revanche** mit dem nächsten Dieb. Die Serie mit **Rotation** (jede Person wird einmal Dieb) beherrscht der Server weiterhin, das Setup bietet sie aber nicht mehr an. Näheres in Abschnitt 1.9 der Spec.
   - **Zuschauer** (ab sieben Spielern): Sie sehen exakt die öffentliche Fernsehansicht ohne Dieb-Koordinaten, Route, Einstieg, Köder und Störsender, aber mit den Rollen und der Rangliste.
   - **Juwelen-Tresor:** Kompakter Grundriss (24 × 16) mit einem Tresorraum in der Mitte, einer Kamera, sechs Lasern, sechs Türen, drei Fluchtschächten und zwei Suchscheinwerfern. Die Spielregeln sind dieselben wie in der Klassik-Galerie.
7. Trennt sich der Dieb, der Fernseher oder das gesamte Sicherheits-Team, pausiert das Spiel: Uhr, Türen, Kameras, Laser und Wachen stehen still. Bei getrenntem Dieb oder Team kann der Gastgeber die Runde abbrechen, und nach 90 Sekunden ohne den Dieb geschieht das von selbst. Ist eine Person der Sicherheit länger als 8 Sekunden weg, übernehmen die anderen ihre Stationen; diese Frist läuft auch während einer Pause. Wer zurückkommt, bekommt Stationen und Rolle wieder.

Geheim bleibt die Position des Diebs auf allen Ebenen. Fernseher, Sicherheit und Zuschauer erhalten eine eigene Projektion ohne Dieb-Koordinaten, Route oder Einstieg. Diese Projektion enthält eine Position nur in dem Takt, in dem ein Kegel den Dieb trifft. Alle Ansichten gehen im festen 100-ms-Takt raus, Eingaben des Diebs lösen keinen zusätzlichen Frame aus.

## Luigi's Ghost Mansion

Asymmetrisch, eine Person gegen alle, zwei bis sechs Personen. Eine Person spukt als Geist unsichtbar durch die Villa Mondschein, alle anderen jagen sie mit Taschenlampen. Technische Spec: [docs/ghost-mansion-3d-spec.md](docs/ghost-mansion-3d-spec.md). Stand: Meilenstein 3 (zweiter Grundriss „Spiegel-Bibliothek“ mit Kartenwahl und Spiegelgleiten, Licht-Flackern, Runden-Rotation mit Zuschauern, Skalierung für 2–6 Spieler, Staub, Ektoplasma-Spuren und Schock-Effekt am Fernseher) auf Meilenstein 2 (Akku und Batterien, Erschrecken, Ohnmacht und Wiederbeleben, Geist-Sprint, Näherungs-Herzschlag und Spuk-Ton) und Meilenstein 1 (Engine, Villa, Licht und Gewitter).

1. Am Laptop **Luigi's Ghost Mansion** wählen. Der Gastgeber bestimmt nur die **Karte** (Villa Mondschein oder Spiegel-Bibliothek) und den Geist (oder **Zufall**). Gespielt wird eine Nacht von 3:30 Minuten. Bei mehr als sechs Spielern legt er außerdem fest, wer mitspielt, die übrigen schauen zu.
2. **Vorphase (8 Sekunden):** Der Geist wählt auf seinem Handy geheim eine der vier Startecken, ohne Wahl entscheidet der Zufall. Die Jäger starten in der Ahnengalerie.
3. **Jäger** halten das Handy quer: links ein schwebender Stick (wenig auslenken = nur drehen und zielen, weiter auslenken = laufen), rechts der große **LICHT**-Knopf (Halten oder Umschalten, wählbar). Mit Licht laufen sie etwas langsamer.
4. **Geist:** Das Handy zeigt die Villa in Nachtsicht mit der eigenen Position, allen Jägern und ihren Kegeln, dem Countdown zum nächsten Blitz und der eigenen Geisterkraft. Der Geist schwebt über Möbel, aber nicht durch Wände oder Säulen. **Abblenden** dunkelt das Handy ab; solange ein Daumen aufliegt, erscheint die Karte gedimmt („Spähen“).
5. Am Fernseher ist der Geist unsichtbar. Sichtbar wird er nur im Lichtkegel (Reichweite 6 m, 40° Öffnung, Wände und Säulen werfen Schatten) und beim **Gewitter** alle 12–18 Sekunden für einen halben Blitz. Im Licht verliert er Geisterkraft und wird langsamer (ein Kegel ×0,8, ab zwei Kegeln ×0,6). Mehrere Kegel schaden überproportional: 10, 25, 45 und 70 Punkte pro Sekunde bei 1, 2, 3 und 4 Kegeln.
6. Die Jäger gewinnen, wenn die Geisterkraft auf 0 fällt (**Geist gebannt**), der Geist, wenn die Zeit abläuft (**Nacht überstanden**). In der Auflösung erscheinen der Geist und sein Weg der Runde als Leuchtspur. Punkte: Jäger je 2 bei einem Bann plus 1 je 20 Schaden, die sie selbst verursacht haben; der Geist 2 für eine überstandene Nacht. **Revanche mit neuem Geist** startet eine neue Partie, der Geist wandert zum nächsten Platz.
7. Trennt sich der Fernseher oder der Geist, pausiert das Spiel. Der Gastgeber kann die Runde abbrechen; einen automatischen Abbruch gibt es nicht. Getrennte Jäger bleiben grau mit „getrennt“ stehen, ihre Lampe ist aus.
8. **Akku und Batterien:** Jede Lampe verbraucht beim Leuchten 5 % pro Sekunde. Unter 15 % flackert sie (an jedem achten Takt zwei Takte aus, ohne Schaden und ohne Sichtbarkeit des Geists in diesen Takten); bei 0 % ist sie **leer** und geht erst ab 5 % wieder an. Eine ausgeschaltete Lampe lädt unter 30 % langsam von selbst auf (Not-Aufladung, 1,5 % pro Sekunde, nie über 30 %). Grüne **Batterie-Laternen** liegen in den Räumen (zwei bis vier je nach Spielerzahl); wer darüberläuft, lädt 60 % nach. Eine fehlende Batterie taucht nach 8 bis 11 Sekunden in einem anderen Raum auf, mindestens 3 m von jedem Jäger entfernt. Die Position der Packs ist öffentlich.
9. **Erschrecken:** Der Geist holt bis auf 1,3 m an einen Jäger heran 0,5 Sekunden lang aus (Knopf **ERSCHRECKEN**), dabei ist er am Fernseher zu sehen. Trifft in dieser Zeit ein Lichtkegel den Geist, oder läuft der Jäger über 1,8 m weg, geht der Schreck ins Leere. Sonst erschrickt der Jäger (0,8 Sekunden Schock) und fällt **in Ohnmacht**. Nach dem Schreck braucht der Geist 3 Sekunden Pause. Frisch Aufgestandene und die ersten 3 Sekunden der Nacht sind geschützt.
10. **Ohnmacht und Wiederbeleben:** Ein ohnmächtiger Jäger liegt am Fernseher mit Revive-Ring. Ein Mitspieler muss ihn mit dem Lichtkegel anleuchten: 2,5 Sekunden mit einer Lampe, 1,7 Sekunden mit zwei oder mehr. Ohne Licht fällt der Fortschritt wieder. Mit **HILFE!** am Handy ruft der Ohnmächtige (2 Sekunden sichtbarer Ruf, danach 3 Sekunden Pause). Wer aufsteht, hat mindestens 40 % Akku und 2,5 Sekunden Schutz. Wer eine Wiederbelebung mit seinem Licht abschließt, bekommt 1 Punkt. Sind alle Online-Jäger ohnmächtig, gewinnt der Geist (**Alle erschreckt!**).
11. **Eins gegen einen (Mut-Herzen):** Mit nur einem Jäger hat dieser 3 Mut-Herzen. Ein Schreck kostet ein Herz, der Jäger ist 2 Sekunden betäubt, steht dann von selbst auf (40 % Akku, 2,5 Sekunden Schutz) und der Geist braucht 6 Sekunden Pause. Bei 0 Herzen gewinnt der Geist sofort.
12. **Geist-Sprint:** Der Geist-Knopf **SPRINT** gibt 1 Sekunde lang Tempo 4,8 m/s (in Blickrichtung, auch ohne Stick), danach 7 Sekunden Abklingzeit. Am Fernseher bleibt eine Ektoplasma-Spur (1,5 Sekunden), die nur auf ein 0,5-m-Raster gerundete Spurpunkte enthält, nicht die genaue Position des Geists.
13. **Herzschlag:** Der Server berechnet für jeden Jäger einen eigenen Näherungswert (0 bis 1, acht Stufen: ab 5 m Luftlinie spürbar, bei 1 m am stärksten) und schickt ihn nur diesem Jäger. Das Handy zeigt ihn immer als pulsierenden violetten Randpuls mit Herz (auch auf dem iPhone) und vibriert zusätzlich, wo `navigator.vibrate` verfügbar ist (Android; Schalter **Vibration** am Handy). Beim Schreck gegen den Jäger blitzt der Bildschirm rot auf („LAUF WEG!“) und vibriert lang.
14. **Rotation:** Die Partie endet nach einer Nacht. Die Serie, in der jede Person einmal Geist wird, beherrscht der Server weiterhin, das Setup bietet sie aber nicht mehr an. Näheres in Abschnitt 1.2 der Spec.
15. **Spiegel-Bibliothek:** Zweiter Grundriss mit Rotunde, Regal-Flügeln, Galerien, Büsten und sechs Spiegeln, mit eigener Optik (Dielen, Bücherregale, Kompassrose). Spiegel blockieren Licht und Jäger. Läuft der Geist (Abklingzeit 0) mit höchstens 35° Abweichung auf einen Spiegel zu, **gleitet** er in 0,6 Sekunden auf die Kachel dahinter (Abklingzeit 10 Sekunden; währenddessen kein Sprint und kein Schreck). Der Fernseher zeigt nur „Ein Spiegel flimmert (Raum)“, nie die Position des Geists.
16. **Licht-Flackern:** Der Geist-Knopf **FLACKERN** schaltet 1,5 Sekunden lang alle Lampen aus (kein Schaden, keine Sichtbarkeit, kein Wiederbeleben, der Akku steht still), zweimal pro Runde mit 35 Sekunden Abklingzeit. Am Fernseher steht „DIE LICHTER FLACKERN!“, die Jäger-Handys zeigen „Licht gestört!“.
17. **Skalierung:** Geisterkraft, Geist-Tempo und Packs hängen von der Jägerzahl ab (Tabelle 1.8 der Spec, mit einer Bot-Simulation justiert: 52 bis 420 Geisterkraft, 2,7 bis 3,2 m/s, 2 bis 4 Packs gleichzeitig).
18. **Atmosphäre am Fernseher:** Staubkörner im Lichtkegel, Ektoplasma-Spuren mit wachsendem Fleck und aufsteigenden Schleiern, Kamerawackeln und rote Vignette beim Schreck und bei der Ohnmacht, sanfter Fokus auf den gebannten Geist. Mit „Bewegung reduzieren“ im System entfallen Wackeln und Kamerafahrt (harter Schnitt statt Kamerafahrt).
19. **Ton am Fernseher** (Web Audio, ohne Dateien): Wind, Dielenknarren, Donner nach dem Blitz, Lampenklicken, Brutzeln im Licht, Kichern beim Schreck, Schock-Akkord, Hilferuf, Revive-Klang, Batterie und ein Herzschlag, der mit Ohnmächtigen und Restzeit schneller wird. Die Stummschaltung steht im Einstellungsmenü; bis zur ersten Berührung zeigt der Fernseher „Zum Aktivieren des Tons tippen“. Der Ton pausiert, wenn der Tab im Hintergrund liegt.

Die Position des Geists bleibt geheim. Fernseher, Jäger und Zuschauer erhalten eigene Projektionen; die öffentliche enthält den Geist nur in Takten, in denen ein Kegel ihn trifft oder ein Blitz leuchtet. Alle Ansichten gehen im festen 50-ms-Takt raus, Eingaben lösen keinen zusätzlichen Frame aus. Der Näherungswert steht ausschließlich in der eigenen Jäger-Ansicht (nie am Fernseher, beim Geist oder bei Zuschauern); Sprint-Spuren und der Schreck sind öffentliche Ereignisse, die nur Daten enthalten, die der Fernseher ohnehin zeigt.

## Augenmaß

Größen schätzen per Regler für eine bis acht Personen, komplett in 2D. Spec: [docs/scale-guess-spec.md](docs/scale-guess-spec.md).

1. Am Laptop **Augenmaß** wählen, bei Bedarf die Rundenzahl ändern (1, 5 oder 8, Standard 1), dann **Los geht’s**. Mit spielen alle, die dann verbunden sind. Wer später beitritt, schaut zu.
2. Der Fernseher zeigt ein Vergleichsobjekt und ein Zielobjekt, zunächst gleich groß. Am Handy zieht jeder verdeckt das Ziel so groß, wie es neben dem Vergleichsobjekt wirklich wäre. `−` und `+` stellen fein nach.
3. Nach höchstens 20 Sekunden ist Schluss. **Einloggen** ist endgültig, danach verschwindet die Bühne vom Handy. Ohne Einloggen zählt der letzte Stand, wer den Regler nie bewegt hat, gibt keinen Tipp ab.
4. Der Fernseher deckt die Tipps auf und lässt dann die echte Größe mit Maßlinien einrasten. Die Handys zeigen ihr Ergebnis erst danach.

- **Wertung:** bis 1000 Punkte, je nachdem, um welchen Faktor der Tipp daneben liegt (10 % zu groß: 969, doppelt oder halb so groß: 186). Ab zwei Tipps bekommt der knappste 100 dazu. „Punktlandung!“ (unter 3 % daneben) ist ein Abzeichen ohne Extrapunkte.
- **Rundentypen:** Eine einzelne Runde ist immer Klassik. Bei 5 und 8 Runden kommen die Kette (das letzte Ziel wird Vergleichsobjekt) und zum Schluss der Zoom-Schock mit extremen Verhältnissen und doppelten Punkten dazu.
- **Endstand:** Rangliste und die Auszeichnungen „Laser-Auge“, „Größenwahnsinnig“ und „Minimalist“, solo mit mittlerer Abweichung. Die Revanche meidet die zuletzt gezeigten Objekte.
- **Ausfälle:** Auf ein getrenntes Handy wartet die Runde 3 Sekunden, sein letzter Stand zählt trotzdem. Wer neu verbindet, landet in der aktuellen Phase. Fehlt der Fernseher oder sind alle Mitspielerhandys weg, pausiert die Partie mit Restzeit.
- **Geheimhaltung:** Die Maße liegen nur am Server. Vor der Auflösung enthält keine Ansicht eine Größe, das Verhältnis oder fremde Tipps.
- **Ton (nur Fernseher):** Ticken in den letzten fünf Sekunden, Plopp beim Einloggen, Maßband-Surren, Einrasten und Fanfare.

## Casino

Offener Casino-Abend mit Spielgeld für eine bis acht Personen, Halle und Tische am Fernseher in 3D. Spec: [docs/casino-spec.md](docs/casino-spec.md).

1. Am Laptop **Casino** wählen und den Startkredit festlegen (500 / 1.000 / 2.500, Standard 1.000). Alle Verbundenen starten mit demselben Kredit.
2. Der Host wählt in der Lounge einen Tisch. Gesetzt wird verdeckt am Handy in Schritten von 10 Chips, **Bereit** sperrt den Zettel. Die Konten gelten an allen Tischen weiter.
3. Nach der Auszahlung startet die nächste Runde nach 10 Sekunden von selbst. Der Host kann jederzeit den Tisch wechseln oder den Abend beenden, während einer Runde wird das vorgemerkt.
4. Beim **Kassensturz** zählt nur der Saldo: Chips minus alle Kredite. Dazu gibt es die Titel „High Roller“, „Schuldenkönig“ und „Glückspilz“.

- **Roulette:** eine Zahl zahlt 36-fach, ein Dutzend 3-fach, alle anderen Außenfelder 2-fach. Bei der 0 verlieren alle Außenfelder.
- **Blackjack:** Gewinn 2-fach, Blackjack 2,5-fach, Gleichstand Einsatz zurück. Verdoppeln geht mit zwei Karten, Teilen gibt es nicht. Der Croupier hält auf jeder 17.
- **Crash-Rakete:** Der Multiplikator steigt, bis die Rakete abstürzt. Wer vorher aussteigt, bekommt den aktuellen Wert, bei 50× ist der Mond erreicht.
- **Derby:** geheime Wette auf eines von sechs Pferden, Quoten von 2,5- bis 8,5-fach.
- **Kredit:** Unter 10 Chips gibt es beliebig oft 500 Chips Nachkredit ohne Zins. Je Runde gilt das Zehnfache des Startkredits als Limit. Nachzügler steigen mit vollem Startkredit ein.
- **Ausfälle:** Auf ein getrenntes Handy wartet die Setzphase 3 Sekunden, danach setzt es ohne Verlust aus. Bestätigte Einsätze gelten weiter: Im Blackjack hält die Hand nach 3 Sekunden, in der Rakete wird nach 2 Sekunden ausgezahlt. Ohne Fernseher oder ohne ein einziges Handy am Tisch pausiert das Spiel mit Restzeit.
- **Geheimhaltung:** Fremde Einsätze, die verdeckte Karte, der Absturzpunkt und der Rennausgang verlassen den Server erst, wenn sie bekannt werden dürfen.

## Allein spielen mit Bots

In der Lobby fügt der Gastgeber mit **+ Bot** Mitspieler hinzu, die der Server steuert. So läuft jedes Spiel auch mit einem Handy oder ganz ohne Handys. **− Bot** entfernt den letzten Bot, das × in seiner Zeile genau diesen.

- Bots heißen „Robo-…“, tragen ein **BOT**-Zeichen und belegen einen der acht Plätze. Menschen sitzen immer vor den Bots; ein voller Raum verdrängt keinen Bot, dann muss der Gastgeber einen entfernen.
- Hinzufügen und entfernen geht nur ohne laufendes Spiel. **Tempo Schnell** verkürzt die Denkzeit der Bots, nicht die Fristen und Animationen der Spiele.
- Bots spielen einfach und machen Fehler. Sie sehen nur, was auch ein Mensch auf ihrem Platz sieht, dazu bei Bombe, Eisscholle, Mario Chase, Luigi's Ghost Mansion und Punktlandung das Bild am Fernseher.
- Knöpfe am Fernseher („Los geht’s“, nächste Runde, Tischwahl im Casino) drückt weiterhin der Gastgeber.
- `BOTS=off` vor dem Start schaltet die Funktion ab.

## Einstellungsmenü (in jedem Spiel)

Am Fernseher steht in jedem laufenden Spiel unten links ein Zahnrad (nur beim Gastgeber, nicht auf den Handys). Es öffnet ein Menü mit:

- **Ton an/aus** und **Lautstärke** (0–100 %, Schritte von 5): wirken sofort auf alle Töne am Fernseher und bleiben im Browser gespeichert (`couch:muted`, `couch:volume`). Die früheren Ton-Knöpfe in Mario Chase, Luigi's Ghost Mansion, Museums-Einbruch und Kneipe sind entfallen; die Stummschaltung gilt für alle Spiele gemeinsam. Auch Quizduell, Schätzspiel und Reaktionsduell haben Musik und Klänge, beides nur am Fernseher.
- **Spiel beenden**: nach einer Rückfrage beendet der Server das Spiel für alle und die Runde kehrt zur Spielauswahl zurück. Das geht in jeder Phase, auch mitten in der Runde. Der Server prüft, dass die Anfrage vom Gastgeber kommt und zur ID des laufenden Spiels passt; Timer des Spiels werden angehalten.

Das Zahnrad sitzt unten links, in der Kneipe oben rechts. Das Spiel läuft hinter dem geöffneten Menü weiter.

## Deployment auf Azure Container Apps

Das `Dockerfile` baut die Oberfläche (Stage `builder`) und startet in einem schlanken Image (`runner`, Nutzer `node`, Port 3000) den Server direkt aus `src/server` per Type-Stripping. `GET /health` liefert `{ "ok": true }`. Der Server vertraut den `x-forwarded-*`-Headern des Ingress. Lokale Assets unter `public/assets/custom-pack` kommen nicht ins Image.

Der Workflow `.github/workflows/deploy-azure.yml` baut bei jedem Push auf `main` (oder manuell) das Image `ghcr.io/<besitzer>/<repo>:<commit-sha>`, meldet sich per OIDC bei Azure an und setzt es per `az containerapp update` auf die App `couch-console` in `rg-couch-console`. Benötigte Repository-Secrets: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`.

- Beitrittslink und QR-Code: `PUBLIC_BASE_URL` (z. B. die eigene Domain mit `https://`) hat Vorrang, sonst nutzt der Server `https://$CONTAINER_APP_HOSTNAME`, den Azure selbst setzt.
- Räume liegen im Arbeitsspeicher: die App auf genau **eine Replik** begrenzen (`--min-replicas 1 --max-replicas 1`). Ein Neustart beendet alle Räume.
- Ist das GHCR-Paket privat, muss die Container App die Registry-Zugangsdaten kennen (`az containerapp registry set`).

## Prüfungen

### Spielübersicht: neue Kategorien und Namen (27.12.2026)

- `npm run typecheck`, `npm run build` und `node --test` für `tests/catalog.test.ts`, `remote`, `party`, `tavern*`, `music` und `leave`: alle bestanden. Danach lief `npm test`: 796 Tests, 794 bestanden, keiner fehlgeschlagen.
- In der Browservorschau die Übersicht am Laptop und bei 375 px Breite angesehen.

### Ebbe & Flut: Minispiele, Bereit-Phase und Brett-Aussehen, Zusammenführen mit `main` (27.12.2026)

- Nach dem Zusammenführen: `npm run typecheck`, `npm test` (795 Tests: 793 bestanden, 2 übersprungen) und `npm run build` erfolgreich.
- Kein Browserlauf und keine Probe an echten Geräten: Aussehen der drei Bretter, Lade- und Bereit-Ansicht sind nicht geprüft.

```sh
npm run typecheck
npm run build
npm test
```

Die folgenden Abschnitte halten fest, was zum jeweiligen Zeitpunkt geprüft wurde. Die Spielnamen sind an die heutigen Titel angepasst. Rundenzahlen, Standards und Setup-Optionen (Rotation, Dauer, Demokratie, echtes Deck und andere) beschreiben den damaligen Stand.

### Eigene Miis: Gürtel, Hennessy und Iced-Out Chain (27.12.2026)

Lokal unter Windows ausgeführt: `npm run typecheck` ohne Fehler, `npm test` 767 von 769 bestanden (2 übersprungen), `npm run build` erfolgreich. Für die Iced-Out Chain zusätzlich die 3D-Figur ohne Browser gebaut (alle Outfits, stehend und sitzend, Platin und Gold): nach `dispose()` blieb keine Geometrie, kein Material und keine Textur übrig. Nicht geprüft: Aussehen der Iced-Out Chain in 2D und 3D, echte Handys.

### Eigene Miis: Feintuning, Optik und Accessoires (26.12.2026)

Lokal unter Windows ausgeführt: `npm run typecheck` ohne Fehler, `npm run build` erfolgreich, `node --test tests/customAvatar.test.ts` 11 von 11 bestanden. Im Browser angesehen: Figuren in 2D und 3D, Editor bei 390 × 844, Accessoires an einzelnen Figuren in den Posen der 3D-Spiele. Quizduell und Reaktionsduell gaben als vollständige Szene alles frei (0 Geometrien, 0 Texturen). Nicht geprüft: ganze Partien, die übrigen vollständigen Szenen, echte Handys.

### Eigene Miis (Meilenstein 4, 26.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`: ohne Fehler.
- `npm run build`: erfolgreich, mit dem Vite-Hinweis auf Chunks über 500 kB.
- `node --test tests/customAvatar.test.ts`: 6 von 6 bestanden. Abgedeckt sind Validator, Katalog, Rollenprofile ohne Änderung der Auswahl, defekter Gerätespeicher sowie Lobby mit Änderung, Wiederverbinden, verdrängter Verbindung und Rückkehr zum Tier.

Nicht geprüft: Aussehen der Miis in 2D und 3D, Editor-Layout auf Handy und TV, Test mit echten Handys, Freigabe der GPU-Ressourcen zur Laufzeit. Die übrigen Testdateien liefen nicht.

### UNO (Meilenstein 4, 26.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/uno.test.ts`, `tests/leave.test.ts`, `tests/catalog.test.ts`, `tests/music.test.ts`, `tests/bots.test.ts` und `tests/remote.test.ts`: 127 Tests bestanden. Die komplette Suite `npm test` lief nicht.
- `tests/uno.test.ts` (18 Tests) prüft Editionen samt fehlerhafter Dateien und der Vorlage aus der Anleitung, Dateiliste, Klassik- und Chaos-Regeln, jeden Effekt-Baustein, UNO-Ruf und Erwischen, Bot-Entscheidungen, Pause, Autopilot und Geheimhaltung. Ein Ablauf mit echten Socket.IO-Verbindungen trennt Handy und Fernseher, verbindet sie wieder und beendet das Spiel mittendrin.
- Nicht geprüft: 3D-Tisch, 2D-Tisch, Bildrate, Freigabe der Grafikressourcen, Ton und Bedienung im Browser, eigene Modelle, Figuren und Themes sowie echte Handys.

Nach dem Zusammenführen mit `main` (27.12.2026) zeigt UNO auch die eigenen Miis, an Porträts und Figuren am Tisch. `npm run typecheck` ohne Fehler, `npm test` komplett 789 von 791 bestanden (2 übersprungen), `npm run build` erfolgreich. Die Miis in UNO sind nicht im Browser angesehen.

### Monopoly (Meilenstein 4, 25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/monopoly.test.ts`, `tests/leave.test.ts`, `tests/catalog.test.ts`, `tests/music.test.ts`, `tests/bots.test.ts` und `tests/remote.test.ts`: 105 Tests bestanden. Die komplette Suite `npm test` lief nicht.
- `tests/monopoly.test.ts` (19 Tests) prüft Editionen samt fehlerhafter Dateien und dem Beispiel aus der Anleitung, Dateiliste, Mieten, Bauen, Hypothek, Auktion, Handel, Gefängnis, Schulden, Bankrott, Turbo, Pause, Autopilot, Geheimhaltung und Bots. Ein Ablauf mit echten Socket.IO-Verbindungen trennt Handy und Fernseher, verbindet sie wieder und beendet das Spiel mittendrin.
- Nicht geprüft: 3D-Bild, 2D-Brett, Bildrate, Ton und Bedienung im Browser, eigene Modelle und Themes sowie echte Handys.

### Blinde Stoppuhr (Meilenstein 4, 25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/stopwatch.test.ts` (13 Tests), `tests/bots.test.ts` (34 Tests), `tests/leave.test.ts` (20 Tests) und `tests/music.test.ts` (3 Tests): alle bestanden.
- `npm test` komplett: 625 Tests, 623 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- `tests/stopwatch.test.ts` prüft Wertung, Eingaben und Zeitgrenzen, den Ablauf mit einer und fünf Runden, die Geheimhaltung bei verschiedenen Stoppzeiten, die Regeln des Störplans in 400 gelosten Runden, die Ableitung der Klänge, die Plätze von acht Markern auf dem Zeitstrahl, Ausfälle von Fernseher und Handys sowie `dispose()`. Ein Ablauf mit echten Socket.IO-Verbindungen deckt Uhrabgleich, Wiederverbinden, den getrennten Fernseher und `leave` ab.
- Im Browser gegen einen laufenden Server gespielt, TV mit 1280 × 720, Handy mit 390 × 844 und 844 × 390: drei Runden mit einem Handy und sieben Bots, dazu Partien mit zwei Handys ohne Bots. Angesehen wurden alle Phasen, „Nicht gestoppt“, Neuladen, ein getrenntes Handy, beide Handys getrennt in Lauf und Auflösung und der getrennte Fernseher. Der Tonpegel am TV wurde gemessen: Musik schweigt in Countdown und Lauf, in der Pause ist alles still.
- Nicht geprüft: Klang nach Gehör, Störwirkung und echte Handys im WLAN.

### Mario Chase: einfachere Steuerung der Fänger (25.12.2026)

- `npm run typecheck`, `npm run build` und `node --test` für `tests/hunt*.test.ts`, `bots` und `remote` bestanden (173 Tests, 171 bestanden, 2 übersprungen). Neu geprüft sind Lenkkurve, Umdrehen, Lenkhilfe und Zielhilfe. Vor dem Merge lief die komplette Suite: 612 Tests, 610 bestanden, 0 fehlgeschlagen, 2 übersprungen.
- Die Leak-Tests vergleichen Läufe mit verschiedenen Läuferwegen jetzt nur bis zum ersten Sprung, bei dem die Zielhilfe greifen konnte. Sie nutzt nur den Ort, den der Fernseher zuletzt zeigte.
- Balance-Simulation mit 720 Runden: im Mittel der Arenen fangen die Fänger 53 bis 59 %, je Arena 37 bis 70 %. Die Runden rechnen nun mehrere Fäden, der Test dauert unter einer Minute statt über sieben.
- Vergleich alt gegen neu mit einem simulierten groben Daumen (nur 45°-Richtungen mit Wackeln, 0,3 bis 0,6 s Verzögerung, 12 Runden je Arena): 32 bis 43 % mehr erreichte Ziele, 17 bis 35 % statt 44 bis 46 % der Zeit langsam oder an der Wand.
- In Chrome headless mit einem Fernseher (1280 × 720) und drei Handys (844 × 390 und 390 × 844), Stick per Touch: sieben Sekunden nur hochschieben ohne Hängenbleiben, kurz zurückziehen dreht um 180°, gezogen halten dreht nur einmal. Keine Konsolenfehler, nichts läuft über.
- `scripts/hunt-browser.mjs` an die heutige Oberfläche angepasst (Spieltitel, Rotation ohne Knopf, gemeinsame Musik in der Lobby) und in zwei Teile zerlegt, die gleichzeitig laufen können. Der ganze Lauf bestand mit `ANGLE=d3d11` (57 Prüfungen, 26.509 Frames ohne Leck), nach der letzten Änderung am Lenken der Fänger noch einmal Teil 1 mit `d3d11` und mit Software-WebGL.
- Nicht geprüft: echte Handys und das Spielgefühl mit Menschen.

### Look Away (Meilenstein 4, 25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/lookaway.test.ts` (16 Tests), `tests/leave.test.ts` (20), `tests/bots.test.ts` (35) und `tests/music.test.ts` (3): alle bestanden.
- `tests/lookaway.test.ts` prüft Wertung, Stechen und Notbremse, den Wechsel der Fänger, die gesperrten Richtungen, Übergänge und Revanche, die Geheimhaltung bis „3!“, ungültige Eingaben, Ausfälle von Fernseher, Handys und Fänger sowie `dispose()`. In `tests/bots.test.ts` spielen Bots je eine Partie in beiden Modi bis zum Endstand.
- `npm test`: 629 Tests, 627 bestanden, 0 fehlgeschlagen, 2 übersprungen.
- Durchlauf in Chrome headless mit TV (1280 × 720), fünf Handys (390 × 844, 320 × 568, 844 × 390, 667 × 375) und drei Bots, beide Modi: Tippen, gesperrte Richtungen, Endstand, Zwischenstand, Neuladen eines Handys, Ausfall von TV und Fänger, Beenden mitten im Takt. Keine Richtung stand vor „3!“ in einer Ansicht, keine Konsolenfehler. Bildrate am TV mit acht Boxen rund 60 Bilder je Sekunde. Ton kam nur vom TV und übersteuerte nicht (Spitze 0,43). Dabei behoben: Die Boxen waren zu schmal, lange Namen ragten über die Nachbarn.
- Nicht geprüft: wie der Ton klingt, echte Handys und ein echter Fernseher.

### Balloon Burst (Meilenstein 4, 25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/balloon.test.ts` (14 Tests), `tests/bots.test.ts` (34 Tests) sowie `tests/leave.test.ts` und `tests/music.test.ts` (zusammen 23 Tests), `tests/catalog.test.ts` (3 Tests) und `tests/remote.test.ts` (23 Tests): alle bestanden.
- `tests/balloon.test.ts` prüft Wertung, Haltedauer, die drei Ballon-Typen, den Ablauf mit einer und drei Runden, Geheimhaltung, Ausfälle von Fernseher und Handys sowie `dispose()`. Ein kurzer Ablauf mit echten Socket.IO-Verbindungen deckt falsche Partie-ID, Wiederverbinden und `leave` ab.
- Im Browser gespielt (TV 1280 × 720, Handy 390 × 844, dazu Bots): drei Runden mit allen Ballon-Typen, Loslassen, Überziehen, Finger schon im Countdown, zu kurzes Tippen, Revanche, Neuladen am Handy und Ausfall des Fernsehers beim Pumpen sowie eine Runde mit acht Personen. Das Fenster war dabei verdeckt, Animationsframes und langes Halten waren simuliert. Nach „Spiel beenden“ startete kein Klang mehr.
- Nicht geprüft: wie Ton und Vibration wirken, flüssige Bewegung und Spielgefühl auf echtem Fernseher und echten Handys. Die komplette Testsuite steht noch aus.

### Host-Rechte am Handy und Kicken (25.12.2026)

Lokal unter Windows ausgeführt:

- `npm test`: 609 Tests, 607 bestanden, 0 fehlgeschlagen, 2 übersprungen. Typprüfung und `npm run build` bestanden.
- `tests/remote.test.ts` (22 Tests, echte Socket.IO-Clients): Kicken und Wiederbeitritt, Vergabe, Weitergabe und Entzug der Rechte, Ton am Fernseher sowie für jedes Spiel im Katalog alle Einstellungen, Start und Beenden vom Handy aus.
- In Chrome headless mit Fernseher (1280 × 720) und zwei Handys (390 × 844): Krone vergeben, kicken, neu beitreten, sechs Spiele vom Handy starten und beenden. Der Ton am Fernseher startete ohne Klick am Laptop. Dabei fiel auf, dass der alte Controller nach dem Beenden über der Lobby stehen blieb; das ist behoben.
- Leiste und Bedienfeld in allen 18 Spielen bei 390 × 844 angesehen, eine Auswahl auch bei 844 × 390 und 360 × 640.
- Nicht geprüft: echte Handys und der hörbare Klang.

### Perfect Slice (Meilenstein 4, 25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/slice.test.ts` (6 Tests), `tests/bots.test.ts` (34 Tests), `tests/leave.test.ts` und `tests/music.test.ts` (zusammen 23 Tests), `tests/remote.test.ts` (23 Tests) und `tests/catalog.test.ts` (3 Tests): alle bestanden.
- Vor dem Merge die komplette Suite mit `npm test`: 618 Tests, 616 bestanden, 0 fehlgeschlagen, 2 übersprungen (Wegbreite der Mario-Chase-Arenen `moor` und `hafen`).
- `tests/slice.test.ts` prüft Form, Größe und Lage aller 24 Figuren, exakte Anteile auch bei zerfallenden Figuren, Wertung und ungültige Eingaben, den Ablauf mit einer und drei Runden samt Revanche, die Geheimhaltung sowie Zeitablauf, getrennte Handys und einen getrennten Fernseher.
- Im Browser von Hand durchgespielt, Fernseher in 1280 × 720 und 1920 × 1080, Handy in 390 × 844 und 844 × 390: Partien mit einer und drei Runden zu zweit, zu viert und zu acht (mit Bots), Schnitt, Vorschau, zu kurzer Strich, Strich vom Rand, Abbruch, Zeitablauf mitten im Strich, Schnitt daneben, Revanche, Zuschauer, Host-Rechte am Handy, getrennter Fernseher und neu geladenes Handy. Klinge und Hälften wurden als Einzelbilder angesehen.
- Nicht geprüft: Flüssigkeit der Animation, Klang (Töne werden ausgelöst, gehört hat sie niemand) und echte Handys im WLAN.

### Shy Guy Says (Meilenstein 4, 25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/flags.test.ts` (26 Tests), `tests/bots.test.ts` (34 Tests), `tests/leave.test.ts` (20 Tests) und `tests/music.test.ts` (3 Tests): alle bestanden.
- `tests/flags.test.ts` prüft Wertung und Fenstergrenzen, die Quoten aller Finten je Stufe, Stechen und geteilten Sieg, Punkte über mehrere Runden, die Geheimhaltung, ungültige Eingaben, Ausfälle von Fernseher und Handys, `dispose()`, die Reaktionen der Bots sowie die Zuordnung der Klänge. Ein Ablauf mit echten Socket.IO-Verbindungen deckt Start, Wiederverbinden, Zuschauer, Revanche, den getrennten Fernseher und `leave` ab.
- Chrome headless mit Bots und bis zu zwei bedienten Handys: ganze Partien mit zwei, vier und acht Personen (TV 1280 × 720 und 1920 × 1080, Handy 390 × 844), dazu Stechen mit geteiltem Sieg, Rundenende, Zuschauer, Neuladen des Fernsehers, Revanche und reduzierte Bewegung. Bilder angesehen, keine Konsolenfehler, kein Überlauf. Der Fernseher gibt Ton aus, die Handys nicht.
- Nicht geprüft: Klang nach Gehör, echte Handys, Spielgefühl und die vollständige Testsuite.

### Ebbe & Flut: Zusammenführen mit `main` (25.12.2026)

- `npm run typecheck` und `node --test` für `tests/party.test.ts`, `leave`, `catalog`, `music`, `bots` und `remote`: 120 Tests, alle bestanden. Das Handy mit Host-Rechten stellt jetzt auch Brett, Rundenzahl und Mitspieler von Ebbe & Flut ein.
- Nicht ausgeführt: `npm test` komplett, `npm run build` und ein Durchlauf im Browser.

### Ebbe & Flut (Meilenstein 4, 25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/party.test.ts` (18 Tests), `tests/leave.test.ts` (20), `tests/bots.test.ts` (34) sowie `tests/catalog.test.ts` und `tests/music.test.ts` (zusammen 6): alle 78 bestanden.
- `tests/party.test.ts` prüft die Wege und Besonderheiten aller drei Bretter, Gegenstände, Shop, Klau-Stand, Ereignisse, Duell, Endspurt, Bonus-Perlen, Zuschauer, Bots, Fristen, Autopilot, TV-Pause und `dispose()`. Ein Ablauf mit echten Socket.IO-Verbindungen deckt Wiederverbinden, den getrennten Fernseher und `leave` ab.
- Nicht geprüft: Aussehen, Ton, Bildrate, 2D-Ersatz, echte Handys und die übrigen Testdateien des Projekts.

### Heiße Kartoffel (24.12.2026)

Lokal unter Windows ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test tests/potato.test.ts`: 13 Tests bestanden. Sie prüfen Zündzeit, Geheimhaltung, alle sechs Aufgaben, Weitergabe, Explosion in jeder Lage, K.O., Pausen und Autopilot. Ein Ablauf mit echten Socket.IO-Verbindungen deckt Start, Wiederverbinden, den getrennten Fernseher und `leave` ab.
- `node --test` für `tests/leave.test.ts`, `tests/bots.test.ts`, `tests/music.test.ts` und `tests/catalog.test.ts`: 56 Tests bestanden, darunter je eine Partie nur mit Bots in beiden Modi.
- Im eingebauten Browser mit Bots durchgespielt: beide Modi am TV mit zwei bis acht Personen, alle sechs Aufgaben am Handy (390 × 844, vier davon auch 844 × 390), „Nochmal“, getrennter Fernseher, getrenntes Handy mit Autopilot, 2D-Ersatz nach Verlust von WebGL und reduzierte Bewegung am TV.
- Vor dem Zusammenführen mit `main` liefen in zwei Teilen alle Testdateien: 568 Tests, 566 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- Nicht geprüft: Ton, Bildrate und echte Handys.

Neue Optik (25.12.2026):

- `npm run typecheck` und `npm run build` bestanden, dazu in zwei Teilen alle Testdateien: 587 Tests, 585 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- Im eingebauten Browser mit Bots angesehen: Vorbereitung, alle vier Hitzestufen, Explosion und Endkarte am TV (1280 × 720 und 1024 × 576), 2D-Ersatz und reduzierte Bewegung, am Handy alle sechs Aufgaben, Zielwahl, „FANG!“, „BUMM!“ und „Gerettet!“ (390 × 844, zwei Aufgaben und „FANG!“ auch 844 × 390).
- Rechenzeit je Bild mit acht Figuren bei 1600 × 900 auf einer eingebauten AMD-Grafik: im Mittel 13 bis 20 ms, vorher 10 bis 16 ms. Die Werte schwanken stark, die sichtbare Bildrate wurde nicht gemessen.
- Danach kam das Drumherum im Garten dazu (`Garden.ts`): im Browser in den Stufen Warm und Heiß sowie bei der Explosion angesehen, 8 ms je Bild bei 1424 × 801. Die komplette Suite lief damit noch einmal: 587 Tests, 585 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- Nicht geprüft: Ton und echte Handys.

### Bowser's Big Blast (25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test tests/blast.test.ts`: 6 Tests bestanden. Sie prüfen, wer welche Zünder drücken darf, die sichere Explosion beim letzten Zünder und den neuen Zyklus mit zwei bis acht Personen, eine und drei Runden, die Geheimhaltung des scharfen Zünders sowie Zugzeit, Schonfrist und Pausen.
- `node --test` für `tests/leave.test.ts`, `tests/bots.test.ts` und `tests/music.test.ts`: 57 Tests bestanden, darunter eine Partie nur mit Bots über drei Runden.
- Im eingebauten Browser mit Bots gespielt: am TV (1280 × 720) Partien zu fünft und zu acht mit einer und drei Runden, alle Phasen, Endkarte und Revanche, am Handy die eigene Wahl (390 × 844 und 844 × 390), Warten, Ausscheiden, Rundenstand und Endstand. Dazu getrennter Fernseher, getrenntes Handy am Zug, Wiederverbinden und die ruhige Fassung der Bühne mit simulierter Einstellung. Keine Fehler in der Konsole.
- Dabei behoben: abgeschnittene Namen, Umbrüche mitten im Namen, blasses Podest, Rauch ohne Form und eine Karte über den Figuren.
- Ein Bild der Bühne zu berechnen dauerte mit acht Personen im Median 3 ms (93 Bilder, vor dem neuen Rauch). Die sichtbare Bildrate wurde nicht gemessen.
- Nicht geprüft: Ton, die Ansicht für Zuschauer, echte Fernseher und Handys sowie die komplette Suite.

### Punktlandung, neues Aussehen (25.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `node --test tests/pinpoint.test.ts` (16 Tests) bestanden. Nach dem Zusammenführen mit `main` (Host-Rechte am Handy) erneut Typprüfung und Build, dazu in zwei Teilen alle Testdateien: 609 Tests, 607 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- Jede Disziplin in Probelauf, Versuch und Foto-Finish als Standbild angesehen (1280 × 720), Stichproben mit 1920 × 1200 und 1720 × 720, dazu das Handy mit 390 × 844 und 812 × 375.
- Im eingebauten Browser eine ganze Partie mit acht Bots durchgespielt, ohne Fehler in der Konsole. Danach drei Disziplinen mit einem Handy, Tippen und Halten mit simulierten Zeigerereignissen.
- Ein Bild der Bühne zu berechnen dauerte mit acht Personen im Median 1 bis 2,2 ms.
- Nicht geprüft: echte Fernseher und Handys sowie die Leiste für Host-Rechte zusammen mit der neuen Optik.

### Punktlandung (Meilenstein 4, 24.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/pinpoint.test.ts` (16 Tests), `tests/bots.test.ts` (31 Tests) sowie `tests/catalog.test.ts`, `tests/leave.test.ts` und `tests/music.test.ts` (zusammen 24 Tests): alle bestanden.
- `tests/pinpoint.test.ts` prüft Physik, Wertung und Grenzen aller fünf Disziplinen, die Folge ohne Wiederholung, die Begrenzung von Tippzeit und Haltedauer, die Geheimhaltung in jeder Phase, eine ganze Partie, Ausfälle von Fernseher und Handys sowie `dispose()`. Ein Ablauf mit echten Socket.IO-Verbindungen deckt Uhrabgleich, Wiederverbinden, den getrennten Fernseher und `leave` ab.
- Im eingebauten Browser der Claude-App von Hand durchgespielt (TV 1280 × 720, Handy 375 × 812 und 812 × 375): alle fünf Disziplinen mit acht Personen (Bots), dazu Partien mit zwei und drei. Angesehen wurden Probelauf, Foto-Finish, Gesamtstand, Treppchen und Zuschaueransicht, außerdem getrennte Handys und ein getrennter Fernseher. Tippen lief mit echtem Klick, Halten nur mit simulierten Zeigerereignissen.
- Dabei behoben: abgeschnittene Namen bei acht Personen, aneinanderstoßende Werte beim Katapult, Weiten hinter der Kopfleiste beim Spätzünder und verdeckte Ergebnisse beim Bowling.
- Nach dem Zusammenführen mit `main` (Heiße Kartoffel) erneut Typprüfung und Build, dazu in zwei Teilen alle Testdateien: 587 Tests, 585 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- Nicht geprüft: Ton, andere Auflösungen am Fernseher und echte Handys im WLAN.

### Augen auf! (Meilenstein 4, 24.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/eyes.test.ts`, `tests/catalog.test.ts`, `tests/leave.test.ts`, `tests/music.test.ts` und `tests/bots.test.ts`: 64 Tests bestanden. Nach dem Zusammenführen mit `main` liefen Typprüfung, Build und in zwei Teilen alle Testdateien: 552 Tests, 550 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- `tests/eyes.test.ts` (11 Tests) prüft Szenen und Fragen aller fünf Aufgabentypen, Aufgabenfolge, Wertung, Geheimhaltung je Phase, den Ablauf bis zur Revanche, Pausen, Schonfrist und `dispose()`. Ein Ablauf mit echten Socket.IO-Verbindungen deckt Wiederverbinden, eine verspätete Trennung, den getrennten Fernseher und `leave` in jeder Phase ab.
- Nicht geprüft: Bild und Ton in einer laufenden Partie, der 2D-Ersatz und echte Handys.

### Reaktionsduell: Zeiten aller Personen, Bühne über die ganze Breite (24.12.2026)

Lokal unter Windows mit Node.js ausgeführt:

- `npm run typecheck`, der Vite-Build (in einen eigenen Ausgabeordner) und die komplette Suite: 553 Tests, 550 bestanden, 2 übersprungen, einer fehlgeschlagen („Alle Kategorien liefern zwei vollständige Partien ohne Wiederholung“ im Quiz). Ursache ist eine Rundung: Die Nachfrist von 3000 ms liegt je nach Uhrzeit minimal über 3000, dann löst die simulierte Uhr des Tests noch nicht aus. Alle 30 Wiederholungen der Quiztests bestanden.
- Neu geprüft sind die eigenen Zeiten je Platz, das Ende zwei Sekunden nach dem ersten Treffer, getrennte Handys und dass der Treffer nur einmal klingt.
- In Chrome headless mit zwei simulierten Handys und Bots, drei und acht Pulte, dazu vier Pulte ohne WebGL: Zeiten an Pult und Handy, Frühstart, lange Namen. Endstand in 1024 × 768, 1280 × 720, 1366 × 600, 1536 × 730, 1920 × 940 und 2560 × 1080 ohne abgeschnittene Bühne. Keine Konsolenfehler. Echte Handys sind nicht geprüft.

### Quizduell, Schätzspiel und Reaktionsduell im einheitlichen Aussehen, Super Mario Bros. entfernt (24.12.2026)

Lokal unter Windows mit Node.js ausgeführt:

- `npm run typecheck`, der Vite-Build (in einen eigenen Ausgabeordner) und die komplette Suite: 533 Tests, 531 bestanden, 2 übersprungen, keiner fehlgeschlagen. Neu geprüft sind die Vorphasen beider Spiele: Rechte des Gastgebers, Themenwahl, Mindestzahl und wer beim Start mitspielt.
- In Chrome headless gegen den laufenden Server, Fernseher 1280 × 720 und zwei bis drei simulierte Handys (390 × 844, Quizduell und Schätzspiel auch 844 × 390): alle drei Spiele von der Vorbereitung bis zum Endstand, jeweils auch mit acht Plätzen (davon sechs Bots), im Reaktionsduell zusätzlich Frühstart, „Nochmal“ und Rückkehr zur Spielauswahl. Quizduell und Reaktionsduell liefen auch ohne WebGL durch. Außer den erwarteten WebGL-Meldungen gab es keine Fehler in der Konsole.
- Klänge, danach ergänzt: `npm run typecheck`, der Vite-Build und `node --test` für `tests/show-cues.test.ts` (neu, 5 Tests), `quiz`, `estimate`, `duel` und `music` bestanden. In Chrome headless wurden die erzeugten Töne am Fernseher mitgeschrieben und der Pegel gemessen: Alle Klänge kamen zum passenden Übergang, auch direkt nach „Nochmal“ und „Revanche“, ohne Übersteuern und ohne Fehler in der Konsole.
- Nicht geprüft: echte Handys, Musik und Klänge nach Gehör, die Stille der Klänge nach einem Verbindungsabbruch des Fernsehers und das Beitreten während der Vorbereitung im Browser (nur im Socket-Test).

### Keep Talking and Nobody Explodes mit eigener Vorbereitung (24.12.2026)

Lokal unter Windows ausgeführt:

- `npm run typecheck`, der Vite-Build (in einen eigenen Ausgabeordner) und die komplette Suite in drei Teilen: 539 Tests, 537 bestanden, 2 übersprungen, keiner fehlgeschlagen. Neu geprüft sind die Vorphase (Rechte des Gastgebers, Regelwahl, Mindestzahl, spätere Beitritte) und „Neue Bombe“ mit denselben Regeln.
- `node scripts/bomb-browser.mjs full` (zweimal) und `eight` in Chrome headless: Vorbereitung an Fernseher und Handy, Entschärfung, Explosion, „Neue Bombe“, fünfmal zurück zur Spielauswahl ohne Reste im Grafikspeicher und der 2D-Fallback, ohne Fehler in der Konsole. Das Skript ist an den neuen Titel und die Vorbereitung angepasst.
- Nicht geprüft: echte Handys.

### Neue Titel, schlanke Setups, eine Runde als Standard (24.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- Alle Testdateien der betroffenen Spiele samt Bots, Katalog, Lobby und Musik, ohne `*-sim`: 527 Tests in 50 Dateien, 525 bestanden, 2 übersprungen, keiner fehlgeschlagen. Nach letzten kleinen Korrekturen an der Oberfläche liefen 28 dieser Dateien erneut: 360 Tests, 358 bestanden, 2 übersprungen. Die komplette Suite `npm test` lief nicht.
- In der Browservorschau bei 1280 × 720 mit vier Bots: die Setups von Mario Chase, Museums-Einbruch, Luigi's Ghost Mansion, Liar's Bar, Kniffel, Casino, Cards Against Humanity, Drawful, Augenmaß und Bumper Balls sowie die Endstände von Bumper Balls, Reaktionsduell und Augenmaß nach einer Runde. „Nochmal“ bei Bumper Balls begann direkt mit dem Countdown.
- Nicht geprüft: Handy-Ansichten, die Dialoge von Quizduell und Bombe, die Sitzwahl bei mehr Personen als Plätzen und echte Handys. Die Skripte `scripts/*-browser.mjs` liefen nicht und sind noch nicht an die neuen Titel und Setups angepasst.

### Erste Abnahmen

In der Cloud mit Node.js 24 bestanden:

- TypeScript-Prüfung und Vite-Produktionsbuild.
- Socket.IO-Integrationstest mit Host, zwei unabhängigen Controllern, Live-Liste, Offline-Status, Wiederverbindung, Übernahme einer aktiven Sitzung, zweitem isolierten Raum, ungültigem Code und Token sowie maximal acht Plätzen.
- Separater Chromium-Test mit drei Browserprofilen und zwei mobilen Ansichten. Der Test dekodierte den gerenderten QR-Code, öffnete den Link mit konfigurierter lokaler Basisadresse, prüfte die manuelle Codeeingabe und lud alle drei Seiten neu. Beide Namen erschienen danach genau einmal und waren online.

- Regeltests mit simulierter Zeit für alle fünf Runden, ungültige Partie- und Rundennummern, Frühstarts, konkurrierende Eingaben und Zeitüberschreitung. Der Integrationstest prüft außerdem Gastgeberrechte, späteren Beitritt und das Wiederverbinden nach einem Frühstart.
- Separater Chromium-Durchlauf mit zwei simulierten Handys über fünf Runden inklusive Frühstart, Neuladen während der Partie, Endstand und Revanche mit zurückgesetzten Punkten.

- Quiztests für Antwortschutz, Zeitlimit, Punktevergabe, fünf verschiedene Fragen und neue Partie. Im separaten Chromium-Test spielten zwei simulierte Handys fünf Fragen, einschließlich Neuladen nach der Abgabe und Wechsel zum Reaktionsduell im selben Raum.

- Schätzspieltests für Gleichstand, leere Runden, ungültige und doppelte Eingaben, verdeckte Tipps und Wertung. Zwei simulierte Handys spielten in Chromium alle fünf Runden mit Neuladen nach der Abgabe, Endstand und Start einer Revanche.

- In Chromium geprüft wurden die Figurenauswahl, ein Wechsel in der Lobby, das Neuladen und die Studioansicht mit zwei und acht Spielern bei 1280 × 720 Pixeln.

### Abnahme von Klau-Kniffel (Meilenstein 2: Klassik und Politur)

Lokal unter Windows ausgeführt, bewusst ohne die vollständige `npm test`-Suite:

- `npm run typecheck`, `npm run build` und `node --test tests/kniffel.test.ts tests/leave.test.ts` bestanden (23 Tests, 0 fehlgeschlagen). Neu in `tests/kniffel.test.ts`: Klassik-Wertung (+35 ab 63, Kurz ab 42, Kniffel-Bonus, Streichen, belegte Felder, Autopilot-Wahl), eine Klassik-Partie bis zum geteilten Sieg, die Offline-Frist von 10 s (auch ohne Zugtimer, Rückkehr setzt sie zurück, früherer Zeitablauf bleibt, keine doppelte Aktion nach dem Wiederverbinden) und die Reaktionen (nur Wartende, 2 s Pause, Verlauf nur am Fernseher). `tests/catalog.test.ts` und `tests/music.test.ts` blieben unberührt und wurden nicht ausgeführt.
- Sichtprüfung im Browser (TV 1280 × 720, ein Handy 390 × 844, zwei weitere Plätze als Wegwerfskript außerhalb des Repos): Setup mit Klassik, Matrix mit Vorschau in der aktiven Spalte, gestrichenes Feld mit roter Bestätigungsleiste, Banner „Gestrichen“, Reaktion „Respekt!“ als Sprechblase, kurzer Blick auf eine Klau-Kniffel-Partie. Dabei fiel auf: Die Klasse `kniffel` für den Kniffel-Effekt kollidierte mit der Wurzelklasse des Spiels und füllte den ganzen Bildschirm; sie heißt jetzt `five`.
- Nachprüfung am 22.12.2026: Behoben wurden Reaktionen später beigetretener Zuschauer ohne Name und Figur, vorgemerkte Klänge bei gesperrtem Ton und die Autopilot-Anzeige nach einem Verbindungsabbruch („Zeit abgelaufen“). Danach bestanden `npm run typecheck`, `npm run build` und `node --test tests/kniffel.test.ts tests/leave.test.ts` (23 Tests) erneut. In einer Browser-Partie mit vorgegebenen Würfeln (Wegwerfskript außerhalb des Repos, ein Handy und ein Bot) erschienen Kniffel mit Siegelbruch, „Geklaut!“ und die Reaktionsblase; die Klänge für Würfeln, Eintragen, Klauen und Reaktion wurden ausgelöst.
- Nicht geprüft: Die Klänge sind nicht gehört worden, und der gesperrte Ton nach dem Neuladen wurde nicht im Browser nachgestellt. Die Animationen ließen sich im ausgeblendeten Browserfenster nicht in Bewegung beurteilen, `prefers-reduced-motion` wurde nicht im Browser geprüft, und es gab keinen Lauf mit sechs Handys.

### Abnahme von Cards Against Humanity (Meilenstein 3: Inhalt und Politur)

Lokal unter Windows ausgeführt, Endabnahme einmalig vor dem Merge:

- `npm run typecheck`, `npm run build` und die vollständige `npm test`-Suite bestanden (414 Tests, 412 bestanden, 2 übersprungen, 0 fehlgeschlagen). Neu in `tests/cah.test.ts`: Umfang je Pack (28/6/70 und 24/4/85) und insgesamt, keine doppelten Texte oder IDs über Packs hinweg, Deck-Auswahl (leere oder unbekannte Wahl wird ignoriert, alle drei Packs zusammen, jedes Pack trägt allein vier Spieler, Revanche behält die Wahl). `tests/music.test.ts` kennt den Track `cah` samt Zuständen.
- Sichtprüfung im Browser (TV 1280 × 720 und ein Handy 390 × 844, zwei weitere Mitspielende als kurzes Wegwerfskript außerhalb des Repos; kein Skript im Repo): Setup mit Deck-Auswahl (das letzte aktive Deck ist gesperrt), eine Zar-Runde mit Blanko-Joker bis zum Rundensieg und eine Demokratie-Runde mit zwei Lücken, Rando-Sieg samt Banner und Reaktionen am Fernseher. Dabei fiel auf: Im Setup lag „Los geht’s“ bei 720 Pixeln Höhe außerhalb des Bildschirms; das Setup ist jetzt ein Raster und passt. Ein Satzzeichen nach einer Lücke brach auf dem Handy auf eine eigene Zeile um und bleibt jetzt bei der Lücke.
- Nicht geprüft: die Klänge sind nicht gehört worden (nur: keine Konsolenfehler), `prefers-reduced-motion` wurde nur im CSS, nicht im Browser geprüft, und es gab keinen Lauf mit acht Handys.

### Abnahme von Cards Against Humanity (Meilenstein 2: Modi und Upgrades)

Lokal unter Windows ausgeführt:

- `npm run typecheck` sowie gezielt `tests/cah.test.ts` und `tests/leave.test.ts` bestanden. Neu geprüft sind Freitext-Bereinigung, Blanko-Joker (auch mit zwei Lücken), Rando-Bot samt Sieg, Timer, Demokratie-Ablauf mit Selbstwahl-Sperre und Gleichstand, Hand-Reset, Insider-Karten samt Revanche und Reaktionen.
- Nicht ausgeführt: Gesamtsuite, `npm run build` und eine Sichtprüfung im Browser. Beides folgt am Ende von Meilenstein 3.

### Abnahme von Cards Against Humanity (Meilenstein 1: Zar-Runde)

Lokal unter Windows ausgeführt:

- `npm run typecheck` sowie gezielt `tests/cah.test.ts`, `tests/leave.test.ts`, `tests/music.test.ts` und `tests/catalog.test.ts` bestanden. Die Gesamtsuite und `npm run build` liefen noch nicht; sie folgen vor dem Merge.
- In der Browservorschau über einen Vite-Entwicklungsserver: eine ganze Partie mit acht Plätzen (eine Person am Handy-Tab mit 390 × 844, sieben automatische Mitspieler, TV mit 1280 × 720) samt Neuladen, Zar-Ausfall mit Aufdecken durch den Gastgeber, Rückkehr des Zars, Endstand und Revanche mit Punkten auf 0.
- Alle Kartenpaare des Decks „Bissig“ passen in der Kür mit sieben Einreichungen ohne Abschneiden auf den Fernseher.
- Nicht geprüft: echte Handys im WLAN.

### Abnahme des Einstellungsmenüs

Lokal unter Windows mit Node.js ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` bestanden (389 Tests: 387 bestanden, 2 übersprungen, 0 fehlgeschlagen).
- `tests/leave.test.ts`: echte Socket.IO-Clients starten nacheinander alle neun Spiele; Spieler, falsche IDs und Nicht-Strings beenden nichts, der Host beendet jedes Spiel, danach startet er sofort ein neues mit neuer ID.
- `tests/settings.test.ts`: Lautstärke wird begrenzt, gerundet und wirkt live auf einen (simulierten) AudioContext, ein geschlossener Context wird nicht mehr angesprochen.
- Von Hand in der Browservorschau (TV 1280 × 720, zwei simulierte Handys): Menü, Regler (Wert und Speicherung), Rückfrage und Beenden bei Reaktionsduell und Mario Chase; Zahnrad geöffnet bzw. auf Überdeckung geprüft bei Luigi's Ghost Mansion, Museums-Einbruch, Liar's Bar, Keep Talking and Nobody Explodes und Schätzspiel. Dabei kollidierte das Zahnrad unten links mit dem Ton-Knopf Mario Chase und mit Zurück-Knopf und Karten der Kneipe; die Ton-Knöpfe sind nun im Menü, und in der Kneipe sitzt das Zahnrad oben rechts. Der Schalter „Ton an/aus“ wurde in der Kneipe umgeschaltet und das gespeicherte `couch:muted` geprüft.
- Nicht geprüft: die hörbare Wirkung der Lautstärke auf echte Lautsprecher und die Tischkarte der Kneipe in der linken unteren Ecke (die Szene wählte im Durchlauf eine andere Ecke).

### Abnahme von Mario Chase (Meilenstein 4)

Lokal unter Windows mit Node.js ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` bestanden (377 Tests, 375 bestanden, 0 fehlgeschlagen, 2 übersprungen wie in Meilenstein 3).
- `tests/hunt-m4.test.ts` (20 Tests) prüft die Ausfälle mit simulierter Zeit: Fernseher weg (Lauf mit und ohne Ausfall ergibt dieselben Zustände, auch während `result`), Läufer 89 s weg (Rückkehr) und 90 s weg (Abbruch in `brief` und `chase`, in der Serie gewertet als gelaufen, ohne Punkte), _Weiter warten_, Läufer-Ausfall mit Stern und Fänger-Sprung, ein Fänger weg (eingefroren, fängt nicht, blockiert nichts, Rückkehr mit Schutz), alle Fänger weg bei 2, 3 und 5 Fängern, Rückkehr während der Fang-Auflösung, Beitritt in jeder Phase, veraltete Sticks sowie falsche Partie- und Rundennummern.
- `tests/hunt-leak.test.ts` (12 Tests) und `tests/hunt-proof.ts`: gleicher Seed und gleiche Eingaben ergeben dieselbe Hash-Folge (alle Rollen, alle drei Arenen, 1, 2 und 4 Fänger, anderer Seed ergibt eine andere). Der Zero-Leak-Lauf über alle Arenen mit Rotation, Stern, „HIER!“, Spezialfeldern, späten Zuschauern und Ausfällen prüft in jedem Takt für jede Rolle Schlüssel-Whitelist und Wertsuche der Läuferkoordinaten. Die Nichtinterferenz (verschiedene Läuferwege, gleiche Fänger- und Host-Eingaben) ergibt bytegleiche Payloads. Eingaben erzeugen keinen zusätzlichen Frame. Eine absichtlich eingebaute Leckstelle (Hinweis-Koordinaten in der Zuschauer-Ansicht) ließ die Tests wie erwartet fehlschlagen und wurde wieder entfernt.
- `tests/hunt-socket.test.ts`: echte Socket.IO-Clients, dabei fallen Fernseher, Läufer und Fänger nacheinander aus, ein Zuschauer tritt spät bei, die Runde bricht ab. Jeder aufgezeichnete Frame besteht dieselben Prüfungen, die Takte laufen ohne Lücken und ohne Dubletten außer unmittelbar nach einem Verbindungswechsel.
- `node scripts/hunt-browser.mjs` in Chrome headless (Software-WebGL, TV 1280 × 720, Handys 844 × 390 und 390 × 844, Bedienung über die Oberfläche inklusive Stick per Touch): alle drei Arenen mit Rotation, Hafen mit zwei und vier Fängern, „HIER!“, Hechtsprung, Fängerausfall und Rückkehr, später Beitritt hochkant, Läuferausfall mit Warteanzeige und _Weiter warten_, Stern (Fänger gehen per Stick aus der Mitte, der Läufer holt ihn), Fang mit Zeitlupe, Team-Pause samt Abbruch, Fernseher weg und zurück (Szene wird neu aufgebaut), Rückkehr zur Spielauswahl. Letzter Lauf: 57 von 57 Prüfungen bestanden, keine Konsolenfehler.
- Pixelvergleich der Verdeckung wie in Meilenstein 3, jetzt in allen drei Arenen und mit zwei Fängern: Die Kachel mit vollständig verdecktem Läufer samt Lampion, Stern und Funken war pixelgleich zur Kachel ohne Läufer, die Kontrollbilder mit freiem Läufer unterschieden sich.
- Speicherfreigabe: nach der Rückkehr zur Spielauswahl 0 Geometrien und 0 Texturen, kein WebGL-Kontext offen, kein AudioContext mehr aktiv.
- Raum ohne WebGL (Zugriff darauf im Browser gesperrt): Radar statt 3D-Szene, Rückkehr zur Spielauswahl möglich. Im Radar war in den 60 Proben nie ein Läufer in Sicht; die Prüfung bestätigt also, dass ohne Sicht nichts gezeichnet wird, nicht den sichtbaren Fall.
- Zero-Leak im Browserlauf: 40 073 aufgezeichnete Frames aller Rollen (Fänger 18 756, Zuschauer 10 785, Läufer 5 253, Fernseher 5 279) bestanden Whitelist und Wertsuche. Der Läufer stand dabei in 464 Fernseher-Frames sichtbar im Bild.
- Der Browserlauf brauchte mehrere Anläufe. Gefunden wurden Fehler im Prüfskript selbst (feste Wartezeit bei der Fänger-Trennung, Läufer lief in die in der Mitte wartenden Fänger, Rückkehr ohne Abwarten der ersten Ansicht, Abfrage des WebGL-Zugriffs), nicht in der Anwendung. Die Laufzeit liegt bei etwa neun Minuten.
- Nicht geprüft: Bildrate und Renderzeit auf echter Grafik (nur Software-WebGL), echte Handys mit echtem Funkabbruch (Ausfälle wurden durch Schließen der Seite oder des Sockets nachgestellt), ein Browserlauf des Läufer-Ausfalls in Moor und Garten, der Stern und der Fang in Moor und Garten per Oberfläche (dort deckt es nur der Serverlauf ab).

### Abnahme von Mario Chase (Meilenstein 3)

Lokal unter Windows mit Node.js ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` bestanden (350 Tests, 348 bestanden, 0 fehlgeschlagen, 2 übersprungen: die Regel „Wege mindestens zwei Kacheln breit“ gilt nur für den Garten, Moor und Hafen haben bewusst enge Gassen). Neu: Kartenregeln für alle drei Arenen und die Spezialfelder (`hunt-maps`), Kachelwirkungen, Einbahn-Rutschen und Rotation mit 6 bis 8 Personen (`hunt-m3`), Rotation und Revanche über Socket.IO (`hunt-socket`) und die Bot-Balance-Simulation `tests/hunt-sim.test.ts` (60 Seeds × 3 Arenen × 1 bis 4 Fänger). Ihre Fangquoten stehen in der Spezifikation (Kapitel 1.5). Im Hafen liegen sie bei drei und vier Fängern mit 28 bis 30 % am unteren Rand des Ziels von 30 bis 70 %.
- `node scripts/hunt-browser.mjs` in Chrome headless (Software-WebGL, TV 1280 × 720, sechs Handys 844 × 390, Bedienung über die Oberfläche): alle drei Arenen mit vier Fängern, den Hafen zusätzlich mit zwei Fängern, Kartenwechsel im Setup, zwei Runden mit Rotation (Läufer wechselt, Vorschau, „Nächste Runde“, „Serie beenden“, „Neue Serie“). Alle Prüfungen bestanden, keine Konsolenfehler.
- Pixelvergleich der Verdeckung (Prüfhaken in `scene.ts`): In allen vier Läufen war die Kachel mit einem vollständig hinter Mauerwerk stehenden Läufer samt Lampion, Stern und Funken pixelgleich zur Kachel ohne Läufer. Die Kontrollbilder mit frei stehendem Läufer unterschieden sich. Die Prüfung nutzt je eine Lage je Lauf, nicht die Fuzz-Menge früherer Meilensteine.
- Speicherfreigabe: fünf aufgebaute 3D-Szenen, fünf abgebaut, nach der Rückkehr zur Spielauswahl 0 Geometrien und 0 Texturen, kein WebGL-Kontext mehr offen.
- Bildkosten pro Frame mit vier Kacheln: 68 Draw-Calls (Garten), 69 (Hafen) und 71 (Moor) bei 154 000 bis 169 000 Dreiecken. Die Renderzeit selbst ließ sich nur mit Software-WebGL messen (rund 2 ms je Durchgang, in allen Arenen gleich) und sagt über eine echte Grafikkarte nichts aus.
- Ansichten angesehen: Setup mit Kartenwahl und Rotation, alle drei Arenen am TV in 1, 2 und 4 Kacheln, Handy-Karten von Läufer und Fänger, Ergebniskarte der Serie, Rutschen von vorn und von innen (Standbilder).
- Zero-Leak: In 12 445 aufgezeichneten Frames an Fänger und Zuschauer kam nie eine Läuferposition, Aufzeichnung oder vorzeitige Route vor.
- Nicht geprüft: Bildrate auf echter Grafik (nur Software-WebGL), ein echter Fang samt Zeitlupe in Moor und Hafen (die Runden wurden per Abbruch beendet), die Rutsche in einer laufenden Runde mit Figur auf der Rutsche (nur Standbilder), reduzierte Bewegung und verlorener WebGL-Kontext (Code unverändert, in M3 nicht erneut durchlaufen), eine ganze Serie mit echten Personen.

### Abnahme von Mario Chase (Grafik des Lampion-Gartens)

Lokal unter Windows mit Node.js ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (306 Tests) bestanden. Neu geprüft wird, dass Torbögen nirgends in den Weg ragen und dass die Fang-Zeitlupe überall einen Blick ohne Hecke und Torbogen davor findet.
- In Chrome headless je eine Jagd mit einem, zwei und vier Fängern bis zum Fang gespielt, mit Stern, „HIER!“, Endspurt, Zeitlupe und Konfetti. Die Handys waren dabei simulierte Verbindungen. Dazu je ein Durchlauf mit reduzierter Bewegung (keine Zeitlupe) und mit verlorenem WebGL-Kontext (Radar). Die Bildrate lag bei 59 bis 60 Bildern pro Sekunde. Nach der Rückkehr zur Spielauswahl lagen 0 Geometrien und 0 Texturen im Grafikspeicher.
- Danach wurde die Geometrie noch vereinfacht. Dieser Endstand ist mit der echten Szene im Prüfaufbau geprüft, aber nicht mehr in einer ganzen Runde.
- Pixelvergleich mit Stern-Leuchten, Funken und Endspurt bei umgangenem Serverfilter: In 80 Bildern mit 260 verdeckten Kacheln und nach der Vereinfachung in weiteren 16 Bildern mit 52 Kacheln änderte sich kein Pixel. Alle Kontrollbilder mit sichtbarem Läufer unterschieden sich deutlich.
- Renderzeit mit vier Kacheln bei 1280 × 720 auf einer integrierten AMD-Grafik: 7,3 bis 7,7 ms, gemessen vor der Vereinfachung. Der Endstand brauchte im Akkubetrieb unter Nebenlast 11 bis 13 ms, die alte Grafik unter denselben Bedingungen 7 bis 8 ms. Eine Messung des Endstands im Netzbetrieb steht aus.

### Abnahme von Mario Chase (Meilenstein 2)

Lokal unter Windows mit Node.js ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (304 Tests) bestanden.
- Die Regeltests decken zusätzlich den Zeitplan des Sterns, Tempo, Unverwundbarkeit und Abprall, die Abklingzeit von „HIER!“, die Zonen-Hinweise bei 30, 20 und 10 Sekunden, die Zonen-Glocke und die Aufzeichnung für die Zeitlupe ab.
- `tests/hunt-leak.test.ts` prüft auch die neuen Felder: Hinweise nennen nur die Zone, die Aufzeichnung des Fangs geht erst nach dem Ende und nur an den Fernseher, und jeder Klang lässt sich allein aus der Fernseheransicht ableiten.
- In Chrome headless je eine Jagd mit einem bis vier Fängern gespielt, gesteuert über die Oberfläche, mit Stern, Abprall, Rufen, Zonen-Hinweisen, Endspurt und Fang mit Zeitlupe. Dazu je ein Durchlauf mit reduzierter Bewegung (keine Zeitlupe) und ohne WebGL (Radar).
- Nach der Rückkehr zur Spielauswahl lagen 0 Geometrien und 0 Texturen im Grafikspeicher. Der Audiokontext war geschlossen, und es entstanden keine neuen Klänge. Mit WebGL gab es keine Konsolenfehler.
- Pixelvergleich mit Funken, Stern-Leuchten und Endspurt: In 40 verdeckten Lagen, in denen die Kamera den Läufer sehen könnte, änderte sich kein Pixel. Vier Kontrollbilder mit sichtbarem Läufer unterschieden sich deutlich.
- Handy-Ansichten bei 390 × 844, 360 × 640, 844 × 390 und 667 × 375: Alle Bedienelemente liegen im Bild.
- Die Bildrate lag in Chrome headless bei 59 bis 60 Bildern pro Sekunde, auch mit vier Kacheln.
- Offen: Klangeindruck und Lautstärke am Fernseher sowie Vibration und Randleuchten auf echten Android- und iOS-Geräten.

### Abnahme von Mario Chase (Meilenstein 1)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (292 Tests) bestanden.
- `tests/hunt-maps.test.ts` prüft den Lampion-Garten: Raster und Markierungen, Symmetrie, Zusammenhang, Rundwege ohne Sackgassen, Wegbreite, Sichtweiten, Zonengrößen und Laufwege mit echter Kollision.
- Die Regeltests decken alle Phasen, Stickkurve und Kehrtwende, Hechtsprung mit Eingabepuffer, Wandaufprall, Zusammenstöße, Fang im letzten Takt, keinen Fang durch Mauerecken, Skalierung, Meterzahl, Pause und Abbruch ab.
- `tests/hunt-leak.test.ts` simuliert vollständige Runden mit einem bis vier Fängern. Der Fernseher erhält den Läufer genau dann, wenn eine verbundene Fängerfigur ihn sehen kann. Jede Rolle erhält nur die Felder ihrer Whitelist. Bei unterschiedlichen Läuferwegen bleiben die Ansichten der Fänger (bis auf die Meterzahl) und Zuschauer bytegleich.
- In Chrome headless mit zwei bis fünf Handys je eine Runde bis zum Fang und eine bis zum Entkommen gespielt, gesteuert über die Oberfläche. Ansichten bei 1280 × 720, 844 × 390 und 390 × 844 angesehen. Dazu acht Personen mit drei Zuschauern, getrennter Fänger, getrennter Läufer mit Pause und Abbruch sowie der Radar nach verlorenem WebGL-Kontext.
- Pixelvergleich der 3D-Ansicht mit und ohne Läufer: In 29 zufälligen verdeckten Lagen erschien kein Pixel von ihm, obwohl die Filterung des Servers dafür umgangen war. Alle acht Figuren bleiben als Läufer im vorgesehenen Radius von 0,8 m. Die Fuchs-Figur ist als Fänger klar vom Läufer zu unterscheiden.
- Nach jeder Runde und nach der Rückkehr zur Spielauswahl lagen 0 Geometrien und 0 Texturen im Grafikspeicher. Alle übrigen 3D-Spiele laden ihre Szene weiterhin.
- Renderzeit je Bild mit vier Kacheln auf einer integrierten AMD-Grafik: 7,7 ms bei 1280 × 720 und 11,8 ms bei 1920 × 1080. Die angezeigte Bildrate war in Chrome headless auf rund 30 begrenzt. Ein Test mit echten Handys im WLAN steht aus.

### Abnahme von Keep Talking and Nobody Explodes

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

#### Meilenstein 1 der Version 2.0 (Tastenfeld, Garantie bei Disconnects)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (59 Tests, davon 21 für die Bombe) bestanden.
- Generator: 250 Seeds × 2–8 Spieler × 3 Zünder × beide Regelarten (10.500 Bomben) im Test, dazu ein einmaliger Lauf mit 2.000 Seeds (84.000 Bomben). Jede Bombe war schon beim ersten Versuch gültig, der Rückfall auf einfache Regeln griff nie. Der Rückfall selbst besteht die Prüfung über 300 Seeds beim ersten Versuch. Ein Gegentest zeigt, dass die Prüfung kaputte Bomben erkennt (fehlendes Zielsymbol, doppelte Zahl, doppelte Taste, zu langer Text). Das Tastenfeld hat 64 mögliche Folgen, genau eine stimmt.
- Regeltests: Tastenfeld mit ungültigen Folgen, Fehler und Lösung; TV-Zustand der Module mit Farben, aber ohne Nummern und Symbole; Zeiten 45/35/25 mit Merkmalen; Plakette sofort offen bei Offline, Pause bei ganzem Team offline ohne Zeitverlust.
- Simulation (`tests/bomb-sim.test.ts`): 1.000 Bomben mit 2–8 Bots, zufälligen Verbindungsabbrüchen von Handys und Fernseher und 12 % Fehlbedienung. Die Bots rechnen nur mit Information, die ihre Rolle sieht. Nach jedem Schritt gilt: Jede Plakette ist auf einem verbundenen Handy oder am Fernseher sichtbar, jeder Bot kann damit seine Lösung bestimmen, richtige Eingaben erzeugen nie einen Fehler, Phasenwechsel sind gültig, jede Bombe endet, und keine Ansicht enthält fremde Geheimnisse. Ergebnis des Laufs: 651 entschärft, 349 explodiert, 173 Überbrückungen.
- Socket.IO-Test mit acht Handys: acht Module, eindeutige Plaketten, keine Geheimnisse am TV, Host kann nicht entschärfen, Plakette eines getrennten Handys erscheint sofort.
- `node scripts/bomb-browser.mjs full` und `eight` gegen `npm start` in Chrome headless: keine Konsolenfehler, kein Überlauf, Tastenfeld bei 390 × 844 per Oberfläche gelöst und als Screenshot angesehen.

#### Meilenstein 2 der Version 2.0 (3D-Bunker am Fernseher)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (62 Tests) bestanden. Neu ist `tests/bomb-layout.test.ts`: Schachtraster für 2–8 Plätze ohne Überlappung, Kameraneigung zwischen 35° und 50°, alle Kofferecken und Namensanker bei 1280 × 720, 1366 × 768 und 1920 × 1080 in der freien Fläche neben der Regelliste, Schilder ohne Überdeckung.
- `node scripts/bomb-browser.mjs full` und `eight` gegen `npm start` in Chrome headless, Screenshots angesehen:
  - Der Fernseher lädt den Three.js-Chunk, keines der Handys.
  - Alle Namensschilder sind sichtbar und überdecken sich nicht, mit 3 und mit 8 Schächten.
  - Fünfmal Spielauswahl ↔ Bombe: 7 Szenen aufgebaut, 6 abgebaut, nach jedem Abbau 0 Geometrien und 0 Texturen im Renderer.
  - TV mit abgeschaltetem WebGL neu geladen: die laufende Bombe erscheint als 2D-Fallback und ein Modul lässt sich lösen.
  - Keine Konsolenfehler außer der erwarteten WebGL-Meldung im Fallback-Teil, kein Überlauf.
- Nicht gemessen: Bildrate auf einem echten Fernseher oder schwachem Laptop. Chrome headless rendert per Software.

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
- Neue Regeltests (`tests/heist-m3.test.ts`, 24 Tests): Stationsverteilung und Wachen (1 oder 2) für 2 bis 6 Spieler auf beiden Karten, 7 und 8 Spieler mit Zuschauern (Sicht gleich der Host-Sicht, keine geheimen Schlüssel, Befehle wirkungslos), Zuschauerbank im Setup, Nachzügler. Zum Juwelen-Tresor: Geometrie und Räume, A\*-Erreichbarkeit aller Vitrinen und Ausgänge von beiden Einstiegen, Sichtlinien, Kamerafächer und Scheinwerferkegel, Laserkanten und -gruppen, Anti-Camping der Türen, Umgehen gesperrter Türen durch die Wachen und ein vollständiger Durchlauf (zwei Vitrinen, Flucht). Zur Rotation: `planRound` und `pendingThieves`, vier Spieler je einmal Dieb mit Serienpunkten, Rotation aus, acht Spieler mit Zuschauern, Nachzügler und offline gegangener Dieb, Serienende durch den Host und Rundenzusammenfassung.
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
- Regeltests (`tests/heist.test.ts`) prüfen Kartenvalidierung, deterministisches A\* ohne Eckenschnitt und Sichtlinien durch Wand, Glas, Tür und Ecke. Außerdem prüfen sie Ladungen und Stationsverteilung für 2–6 Personen, Setup-Rechte, Schleichtempo, Knacken, Flucht und Punkte. Abgedeckt sind auch Spot-Lock bis zur Festnahme, alle Tür-Regeln samt stillem Zurücksetzen aus der Tür sowie Pause, Abbruch und Umverteilung nach 8 Sekunden.
- Anti-Cheat: Der Nichtinterferenz-Test lässt zwei Partien mit gleichen Eingaben der Sicherheit, aber verschiedenen verborgenen Routen laufen. Die Ansichten von Host, Sicherheit und Zuschauern sind in jedem Takt bytegleich, und die Anzahl der Frames stimmt überein. Eine Fuzz-Simulation mit sechs Personen findet in keiner öffentlichen Ansicht geheime Felder oder Koordinaten. Ausgenommen sind die Takte, in denen ein Kegel den Dieb trifft.
- Der Socket.IO-Test (`tests/heist-socket.test.ts`) prüft sieben Online-Spieler: sechs spielen, eine Person schaut zu. Geprüft werden außerdem Setup-Rechte, Rollen, die Wahl des Einstiegs, das Wiederverbinden des Diebs und späte Beitritte. Kein öffentlicher Frame enthält geheime Felder.
- Mit Chrome headless (SwiftShader) durchgespielt, das TV bei 1280 × 720 und drei Handys bei 390 × 844. Eingaben liefen über Pointer-Events auf dem Grundriss: Einstieg, Knacken mit Glas-Ping, Tür schließen, Verfolgen mit dem Scheinwerfer bis zur Festnahme und Revanche mit neuem Dieb. 1275 öffentliche Frames enthielten kein geheimes Feld. Es gab keine Konsolenfehler und keinen Überlauf.

  ```bash
  npm start
  node scripts/heist-browser.mjs
  ```

- Noch offen waren der Test mit echten Handys im WLAN und die Bildrate auf einem Laptop mit Grafikbeschleunigung (siehe Meilenstein 3).

### Abnahme von Liar's Bar (Meilenstein 1: Liar's Deck Klassisch)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (48 Tests) bestanden.
- Regeltests mit simulierter Zeit: Austeilen, ungültige und veraltete Züge, ehrliche Ablage mit Joker, Lüge, Überspringen leerer Hände, Zwang zum Anzweifeln samt Autopilot, Ablauf der Abzugszeit, Autopilot bei Zeitablauf, Spiel ohne Uhr, Spielende, Vorphase nur für den Gastgeber, Revanche mit gleicher Einstellung, Pause bei Fernseher offline mit Restzeit sowie Aufgeben nach 30 Sekunden.
- Revolvertests: Die Kugel fällt genau beim passenden Abdrücken, und die Lage ist gleichverteilt.
- Simulation von 800 Partien mit Seed und zufälligen gültigen und ungültigen Aktionen. Nach jedem Schritt wird geprüft: keine fremden Karten-IDs, keine Kugellage und keine Hand am Fernseher in den Ansichten, Kartenerhalt, gültiger Zugspieler, Ende jeder Partie mit Sieger.
- Socket.IO-Test mit Gastgeber und fünf Handys: Rechte, Zuschauer, Projektion je Rolle, Wiederverbindung mit gleicher Hand ohne doppelten Platz, veralteter Zug und Zurück zur Spielauswahl.
- Mit Chrome headless (SwiftShader) und getrennten Browserprofilen durchgespielt, das TV bei 1280 × 720 und vier Handys bei 390 × 844, eines davon zuschauend. Alle Züge liefen über die Oberfläche: Daumen auf den Fächer, Karte antippen, legen, Lügner rufen und den Abzug halten. Die Partie ging bis zum Sieg. Danach folgte eine Revanche mit abgeschaltetem WebGL, also der flachen Ansicht. Es gab keine Konsolenfehler und keinen Überlauf, und die Handys luden kein Three.js. Die Screenshots aller Phasen wurden angesehen. Zusätzlich lief eine Partie mit zwei Socket-Bots im Browserfenster der Desktop-App mit echter Grafik.

  ```bash
  npm start
  node scripts/tavern-browser.mjs [Ausgabeordner]
  ```

  `BASE_URL` und `CHROME` wirken wie beim Skript der Bombe.

- Noch offen sind echte Handys im WLAN, die Lautstärke von Ambiente und Effekten, die Vibration (nur Android) und die Bildrate auf einem Fernseher-Laptop. Speicher beim häufigen Wechsel zwischen Lobby und Spiel ist nur über `dispose()` im Code abgesichert, nicht gemessen.

### Abnahme von Liar's Bar (Meilenstein 2: Teufelskarte und Chaos)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` bestanden: 86 Tests, darin auch die Tests der parallel entstehenden Bombe.
- Variantentests mit simulierter Zeit (`tests/tavern-deck-variants.test.ts`):
  - Deckgrößen und Handgröße.
  - Teufel: nur allein legbar, unangezweifelt ohne Wirkung. Aufgedeckt drücken alle anderen ab, auch der Rufer, in Sitzreihenfolge ab der Person, die ihn gelegt hat. Sie selbst schießt nicht. Die nächste Runde beginnt bei der Person nach ihr.
  - Chaos: höchstens eine Karte pro Zug. Gültig sind nur lebende Gegner als Ziel. Das Ziel bleibt bis zum Beat „aim“ geheim. Geschossen wird mit dem eigenen Revolver, nach einem Treffer wird neu geladen.
  - Chaos, wer schießt: bei einer ehrlichen Karte die Person, die gelegt hat; beim Meister diese Person; bei der Chaoskarte alle gleichzeitig. Bei gegenseitigem Treffer gewinnt das Haus. Ohne Wahl trifft die Uhr ein zufälliges Ziel.
  - Der Autopilot legt den Teufel nie freiwillig.
- Simulation von 900 Partien, gleichmäßig auf Klassisch, Teufelskarte und Chaos verteilt, mit zufälligen gültigen und ungültigen Aktionen, auch Zielen auf sich selbst:
  - Teufel, Meister und Chaoskarte wirken jeweils mehr als 20-mal.
  - „Das Haus gewinnt“ kommt vor.
  - Gewählte Ziele erscheinen in keiner Ansicht vor ihrer Auflösung.
- Chrome headless wie in Meilenstein 1, je eine Partie pro Variante über die Oberfläche: `node scripts/tavern-browser.mjs [Ausgabeordner] [basic|devil|chaos]`. Das Skript legt Sonderkarten bevorzugt und ruft danach „Lügner“, damit ihre Wirkung sicher vorkommt.
  - Gesehen wurden der Teufel mit roter Lampe und Gruppenabzug aller anderen sowie Meister und Chaoskarte.
  - Das Zielen lief am Handy: Ziel antippen, dann halten. Am Fernseher folgten Gruppenansicht und die Zweieransicht von Schütze und Ziel.
  - Jede Partie endete mit Revanche in der flachen Ansicht, ohne Konsolenfehler, ohne Überlauf und ohne Three.js auf den Handys. Die Screenshots wurden angesehen.
- Nicht erweitert ist der Socket.IO-Test. Der Weg der Aktion „aim“ über `Tavern.act` steckt in der Simulation. Weiterhin offen sind echte Handys im WLAN, Lautstärke, Vibration und die Bildrate auf einem Fernseher-Laptop.

### Abnahme von Liar's Bar (Meilenstein 3: Liar's Dice)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` bestanden: 96 Tests.
- Würfeltests mit simulierter Zeit (`tests/tavern-dice.test.ts`):
  - Gebotsordnung samt Grenzfällen, ungültige Gebote (0, über der Würfelzahl, Augen außerhalb 1–6, Kommazahlen, Zeichenketten), kleinstes Folgegebot und Höchstgebot.
  - Zählung mit und ohne Einsen-Joker, auch beim Gebot auf Einsen.
  - Lügner bei genug und bei zu wenig Würfeln; die zweite Flasche scheidet aus.
  - Punktgenau mit Treffer (alle anderen trinken, mehrere scheiden aus) und daneben (Rufer trinkt und eröffnet); Punktgenau im Klassisch-Modus wird ignoriert.
  - Wer die nächste Runde eröffnet.
  - Autopilot bei Zeitablauf.
  - Projektion: Der Fernseher sieht keine Würfel, jedes Handy nur die eigenen, bis die Becher gehoben sind.
  - Vorphase mit sechs Plätzen in Liar's Dice und höchstens vier in Liar's Deck; die Revanche bleibt bei Liar's Dice.
- Simulation von 400 Partien (`tests/tavern-dice-sim.test.ts`) mit zwei bis sechs Plätzen in beiden Varianten. Zufällige gültige und ungültige Aktionen, darunter fremde Plätze, alte Züge, kaputte Gebote, Karten- und Zielaktionen sowie Punktgenau im Klassisch-Modus.
  - Nach jedem Schritt wird geprüft, dass Würfel erst nach dem Heben in Ansichten stehen, dass die Zählung stimmt und dass Flaschen nur abnehmen.
  - Ebenso, dass die Würfelsumme passt und jede Partie endet.
- Chrome headless (SwiftShader), getrennte Browserprofile: Fernseher bei 1280 × 720, sieben Handys bei 390 × 844. Sechs Gäste saßen am Tisch, eine Person schaute zu.
  - Je eine Partie Klassisch und Traditionell lief über die Oberfläche bis zum Sieg: Becher gedrückt halten, Augenzahl und Anzahl wählen, bieten, Lügner und Punktgenau rufen.
  - Am Fernseher zu sehen: Schütteln, Heben, Zählen, Urteil, Trinken, Überleben und Vergiften.
  - Revanche in der flachen Ansicht mit sechs Schildern in zwei Reihen. Keine Konsolenfehler, kein Überlauf, kein Three.js auf den Handys. Die Screenshots wurden angesehen.
  - `node scripts/tavern-browser.mjs [Ausgabeordner] [basic|devil|chaos|dice|dice-trad]`
- Liar's Deck Klassisch wurde danach erneut im Browser durchgespielt.
- Die Screenshots hinken dem Spiel bei acht offenen Seiten etwa eine Sekunde hinterher. Schilder sind daher manchmal mitten in ihrer Gleitbewegung zu sehen (0,25 s nach einem Kameraschnitt).
- Nicht erweitert ist der Socket.IO-Test. Die Aktionen `bid` und `spotOn` gehen über dasselbe Ereignis `tavern` wie bisher, ihre Prüfung steckt in `Tavern.act` und der Simulation. Weiterhin offen sind echte Handys im WLAN, Lautstärke, Vibration und die Bildrate eines Fernseher-Laptops mit sechs Figuren.

Die automatisch erkannte private Cloud-Adresse lieferte HTTP 403. Der Browserlauf verwendete lokale Adressen. Der oben beschriebene Test mit echten Handys im WLAN steht noch aus.

### Abnahme von Liar's Bar (Option „Echtes Deck (52)“)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` bestanden: 109 Tests. Die bisherigen Kneipen-Tests sind unverändert grün.
- `tests/tavern-deck-full.test.ts` (12 Tests, simulierte Zeit):
  - Standard bleibt Klassisch (20 Karten, fünf auf die Hand, höchstens vier).
  - Umschalten auf das echte Deck mit sechs Plätzen und zurück auf vier, Joker-Schalter, Teufelskarte, Chaos und Liar's Dice ohne echtes Deck, kaputte Werte, Revanche mit derselben Wahl.
  - 52 und 54 Karten für zwei bis sechs Spieler über zwei Runden: keine Dubletten, alles verteilt, Differenz höchstens eins ab dem Startspieler, genau vier echte Treffer, neue IDs je Runde. Alle 13 Tischwerte kommen vor.
  - E1–E9 und E11–E13 mit echten Karten, dazu Wahrheit mit Joker und Farben erst beim Umdrehen. E10 hängt nur am Revolver.
  - Kein Leck an Host, Zuschauer oder Mitspieler: keine fremden Karten-IDs, Farben oder Kammern.
- Simulation von 1.000 Partien mit zwei bis sechs Spielern, mit und ohne Joker (`tests/tavern-deck-full-sim.test.ts`). Zufällige gültige und ungültige Eingaben und Zeitabläufe. Nach jedem Schritt wird geprüft, dass keine Karte verschwindet, die Verteilung stimmt, Farben erst beim Umdrehen erscheinen, keine fremde Hand sichtbar ist und jede Partie mit genau einem Sieger endet.
- Chrome headless (SwiftShader), Fernseher bei 1280 × 720, sieben Handys bei 390 × 844: `node scripts/tavern-browser.mjs [Ausgabeordner] full`.
  - Vorphase: echtes Deck mit sechs Plätzen, zurück auf Klassisch (Eli und Fynn gehen an den Tresen), wieder echtes Deck und „+2 Joker“.
  - Zwei Partien liefen mit sechs Gästen und einer Zuschauerin über die Oberfläche bis zum Sieg (18 und 21 Runden). Gespielt wurde mit Kachelraster, Hold-to-Peek mit goldenen Treffern, Legen, LÜGNER! und Abdrücken.
  - Revanche mit echtem Deck, Jokern und sechs Plätzen in der flachen Ansicht. Keine Browserfehler, kein Three.js auf den Handys. Die Screenshots wurden angesehen.
  - Dabei gefunden und behoben: Die Vorphase lief bei 1280 × 720 über. Die Zeitwahl steht jetzt in der unteren Leiste. Ein Namensschild verdeckte den Tischaufsteller, der jetzt als Hindernis zählt.
- Nicht im Browser angesehen sind die größten Hände (zwei Spieler, 26 oder 27 Karten). Das Raster ist dafür auf vier Reihen zu sieben Kacheln von etwa 47 × 66 Pixel ausgelegt.

### Abnahme von Liar's Bar (Meilenstein 4a: Liar's Poker)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` bestanden: 121 Tests. Die bisherigen Kneipen-Tests sind unverändert grün.
- `tests/tavern-poker.test.ts` (11 Tests, simulierte Zeit):
  - Handbewertung für alle Kategorien: Ass-unten-Straße, Kicker, Zwei Paare, Gleichstand, beste fünf aus sieben, deutsche Namen.
  - Ante, Straßen und Startspieler je Hand. Ungültige Züge: nicht am Zug, Mitgehen ohne offenen Einsatz, Schieben bei offenem Einsatz, zweiter Tap während der Ansage, Erhöhen über sechs.
  - Halten alle sechs Kugeln, kommen Flop, Turn und River ohne weitere Setzrunde.
  - Aussteigen mit Schuss aus dem eigenen Einsatz. Showdown mit sechs Kugeln, Gleichstand an der Spitze.
  - Feiglingsausstieg nur einmal pro Partie und nur vor der ersten eigenen Aktion. Tausch einmal pro Hand, nur mit eigener Karte, ohne die neue Karte zu verraten.
  - Autopilot bei Zeitablauf, Aufgeben, Projektion über `Tavern`, Vorphase mit sechs Plätzen.
- Simulation von 300 Partien mit zwei bis sechs Plätzen (`tests/tavern-poker-sim.test.ts`). Zufällige gültige und ungültige Aktionen und Zeitabläufe.
  - Nach jedem Schritt wird geprüft: Einsätze zwischen 0 und 6, Höchsteinsatz und Zahl der Gemeinschaftskarten passen zur Setzrunde, Aussteiger und Ausgeschiedene haben keine Karten.
  - Ebenso: keine fremden Karten-IDs in Spieleransichten, keine Hand und keine Kammern am Fernseher, fremde Hände erst am Showdown.
  - Jede Partie endet mit genau einem Sieger. Aussteigen, Feiglingsausstieg, Tausch, ALL-IN, Showdown, Gleichstand und Zeitablauf kommen jeweils vielfach vor.
- Chrome headless (SwiftShader), getrennte Browserprofile: Fernseher bei 1280 × 720, sieben Handys bei 390 × 844. Sechs Gäste saßen am Tisch, eine Person schaute zu: `node scripts/tavern-browser.mjs [Ausgabeordner] poker`.
  - Alle Züge liefen über die Oberfläche: Karten ansehen, tauschen, Feiglingsausstieg, Aussteigen per Halten, Erhöhen, ALL-IN, Mitgehen und Abdrücken.
  - Am Fernseher zu sehen: Setzen, Flop bis River, Aufdecken, Urteil, Laden, Drehen, Klick und Treffer.
  - Revanche in der flachen Ansicht mit frischen Einsätzen. Keine Browserfehler, kein Überlauf, kein Three.js auf den Handys. Die Screenshots wurden angesehen.
  - Dabei gefunden und behoben:
    - Gemeinschafts- und Showdown-Karten lagen in 3D auf dem Kopf.
    - Die Einsatzkarte überdeckte die Statuszeile.
    - Showdown-Schilder waren beim Abdrücken zu groß.
    - „Vor dem Flop“ und der Aussteigen-Knopf liefen am Handy über.
- Liar's Deck Klassisch wurde danach erneut im Browser durchgespielt, weil die Statuszeile jetzt für alle Modi ein Hindernis für Schilder ist.
- Nicht erweitert ist der Socket.IO-Test. Die Poker-Aktionen gehen über dasselbe Ereignis `tavern`, ihre Prüfung steckt in `Tavern.act`, im Fassadentest und in der Simulation. Weiterhin offen sind echte Handys im WLAN, Lautstärke, Vibration und die Bildrate eines Fernseher-Laptops.

### Abnahme von Luigi's Ghost Mansion (Meilenstein 1)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (212 Tests, davon 21 für Luigi's Ghost Mansion) bestanden.
- `tests/mansion-maps.test.ts` validiert die Villa: Maße, Rand, Spiegelsymmetrie, Marker, Abstand Geist–Jäger, Erreichbarkeit, Übergänge nur über Flure, mindestens zwei Zugänge je Raum und keine Brücke im Raumgraphen.
- `tests/mansion-physics.test.ts` prüft Tunneln, Gleiten an Wänden, Ecken und Säulen, Türen sowie die Sichtlinie durch Wand, Säule, Möbel und Ecke, Kegelwinkel (19°/21°) und Reichweite (5,9 m/6,1 m).
- `tests/mansion.test.ts` prüft mit `t.mock.timers`, gemocktem `performance.now` und festem Seed den Ablauf, Startplätze und Ecken, Rundendauer je nach Rotation und manueller Wahl, Schaden mit 1–4 Kegeln, Zielen ohne Laufen, Verlangsamung, Bann, Zeitablauf, das Blitz-Intervall von 12–18 Sekunden, die Pausen bei getrenntem Host oder Geist und das Nachholen verpasster Takte.
- Zero-Leak (`tests/mansion-leak.test.ts`): Eine Fuzz-Simulation vergleicht jeden Takt mit einem Orakel. Die öffentliche Ansicht enthält `ghost` genau dann, wenn eine Lampe den Geist trifft oder ein Blitz leuchtet. Geheime Felder und Geist-Koordinaten tauchen in keiner Host- oder Jäger-Ansicht auf. Der Nichtinterferenz-Test lässt zwei Partien mit gleichen Jäger-Eingaben und verschiedenen Geist-Wegen laufen: Die Jäger-Ansichten sind in jedem Takt bytegleich, die Host-Ansichten bis auf Blitz-Takte und Auflösung.
- Der Socket.IO-Test (`tests/mansion-socket.test.ts`) prüft Setup-Rechte, Rollen, die geheime Eckenwahl, Wiederverbinden des Geists, späte Beitritte, Bewegung und Licht über Socket-Events sowie einen Frame pro Takt.
- Mit Chrome headless (SwiftShader) gegen den laufenden Server durchgespielt, das TV bei 1280 × 720, der Geist und ein Jäger bei 844 × 390 und ein Jäger bei 390 × 844. Eingaben liefen über Touch-Events auf Stick und Knöpfe: Setup mit Rotation und fester Dauer, Eckenwahl, Zielen ohne Laufen, Licht, Abblenden, ein Bann mit zwei Kegeln, eine Revanche mit neuem Geist, die mit **Nacht überstanden** endete, und Rückkehr zur Spielauswahl. Geprüft wurden außerdem die Sichtbarkeit des Geists im Licht und beim Blitz, keine offenen WebGL-Kontexte und keine Rest-Geometrien nach dem Verlassen, rund 10 000 Nicht-Geist-Frames ohne geheime Felder oder Koordinaten, ein TV-Frame pro Takt und keine Konsolenfehler.
- Offen: Abnahme mit einem Host und drei echten Handys im WLAN sowie die Bildrate auf einem Laptop mit Grafikbeschleunigung.

### Abnahme von Luigi's Ghost Mansion (Meilenstein 2)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (243 Tests, davon 52 für Luigi's Ghost Mansion) bestanden.
- `tests/mansion-m2.test.ts` (28 Tests) prüft mit `t.mock.timers` und festem Seed die neuen Regeln: Akku-Kurven (exakt 5 % pro Sekunde, Flackern unter 15 %, leer und Wiedereinschalten ab 5 %, Not-Aufladung bis 30 %), Batterie-Packs (Startbestand je Spielerzahl, Einsammeln, Deckel bei 100 %, Nachwachsen nach genau 8 Sekunden, unabhängig vom Geist), das Erschrecken (Ausholen, Abklingzeit, Schutz, Reichweite, Sichtlinie durch Türzargen, Gegenwehr durch Licht, Weglaufen, getrenntes Ziel), Ohnmacht und den Sieg „Alle erschreckt“, Hilfe-Ruf, Wiederbeleben mit einer und zwei Lampen samt Zerfall, Abbruch durch Wand, Säule und Flackern, den 1-gegen-1-Fall mit Mut-Herzen, Betäubung, Schutz und 6-Sekunden-Pause, den Sprint und die Näherung (Quantisierung, nur an den Eigentümer, Luftlinie) sowie die Punkte.
- Zero-Leak (`tests/mansion-leak.test.ts`, neu geschrieben): Schema-Whitelists für alle Projektionen, ein Orakel für die Sichtbarkeit des Geists (jetzt auch beim Schreck), Koordinatenregeln für die Ereignisse und der Beweis, dass `proximity` genau einmal und nur in der eigenen Jäger-Ansicht steht (Fuzz-Simulation mit Sprint und Schreck). Zwei Nichtinterferenz-Tests lassen Partien mit gleichen Jäger-Eingaben und verschiedenen Geist-Wegen laufen: Die Jäger-Ansichten sind bytegleich bis auf den eigenen Näherungswert, bei still stehenden Jägern und Geist komplett.
- `tests/mansion-socket.test.ts` ergänzt: Sprint, Schreck und Hilfe über Socket.IO, `proximity` nie in Host-, Zuschauer- oder Geist-Frames, in Jäger-Frames genau einmal und quantisiert.
- Mit Chrome headless (SwiftShader) gegen den laufenden Server durchgespielt (`node scripts/mansion-browser.mjs`): TV bei 1280 × 720, drei Handys bei 844 × 390. Eingaben liefen über Pointer-Events auf Stick, Lampe, ERSCHRECKEN, SPRINT und HILFE. Geprüft wurden das Fallen des Akkus um 11 % in 2,2 Sekunden, das Flackern unter 15 %, der Zustand „leer“ mit Hinweis, die Batterie-Packs am Fernseher, der Sprint, der Randpuls und `navigator.vibrate` beim Jäger (der Aufruf wurde über eine Attrappe gezählt, ein Android-Gerät war nicht beteiligt), die rote Warnung „LAUF WEG!“, die Ohnmacht mit Hilfe-Ruf und Revive-Ring am Fernseher, das Wiederbeleben durch einen zweiten Jäger, der Ton-Schalter (Hinweis verschwindet nach der ersten Geste, Stummschaltung bleibt gespeichert), rund 14 000 Frames ohne Näherungswert beim Fernseher und Geist, keine offenen WebGL-Kontexte nach der Rückkehr zur Spielauswahl und keine Konsolenfehler. Da Software-WebGL die Seiten stark ausbremst, wurde der Fernseher während der Jagd klein gerendert und nur für Screenshots auf 1280 × 720 gestellt.
- Das Grundlicht der Villa (Hemisphärenlicht 0,22 → 0,30, Mondlicht 0,25 → 0,32) wurde leicht angehoben, weil Wände, Säulen und Figuren im Screenshot aus 3 m schwer zu erkennen waren.
- Nicht geprüft: der tatsächliche Klang (kein Audio-Ausgang in der Testumgebung, nur die Lebenszyklus-Logik und ein fehlerfreier Lauf), die Vibration auf echten Geräten sowie iOS-Safari, die Bildrate mit Grafikbeschleunigung und der Test mit einem Host und drei echten Handys im WLAN.

### Abnahme von Luigi's Ghost Mansion (Meilenstein 3)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck`, `npm run build` und `npm test` (270 Tests, davon 79 für Luigi's Ghost Mansion) bestanden.
- `tests/mansion-m3.test.ts` (22 Tests) prüft mit festem Seed: Geometrie der Spiegel-Bibliothek (sechs Spiegel, Räume, keine Möbelkacheln), Licht und Sichtlinien an Spiegeln, Regalen und Büsten, die Spiegelgleit-Regel (Winkel 34° ja, 36° nein, Abstand, Zielkachel, nur auf der Bibliothek), vier Startecken, Jäger-Plätze, Batterie-Spawns, Erreichbarkeit der Rotunde aus jeder Ecke, das Gleiten auf dem Server (12 Takte, 10 Sekunden Abklingzeit, kein Sprint und kein Schreck im Gleiten, öffentliches Ereignis nur mit Spiegelort), das Licht-Flackern (30 Takte, zwei Ladungen, 35 Sekunden Abklingzeit, kein Schaden, Akku und Revive stehen still), die Rundendauer (2:30 mit Rotation, 3:30 ohne, manuelle Wahl bleibt), die Rotation (jeder genau einmal Geist, dieselbe Partie-ID, Punkte bleiben, Vorschau, nur der Gastgeber löst `next` und `end` aus, Offline-Spieler, verspätete Kommandos), die Zuschauer-Rotation bei acht Spielern, spät Beitretende und die Skalierung für 2–6 Spieler auf beiden Karten.
- Balance (`tests/mansion-sim.test.ts`): Bots spielen 60 Seeds × 2 Karten × 2–6 Spieler. Jäger-Siegquote Villa / Bibliothek: 2 Spieler 47 / 47 %, 3: 47 / 35 %, 4: 58 / 47 %, 5: 65 / 35 %, 6: 72 / 43 %. Der Test verlangt je Karte 25–80 % und im Mittel 38–62 %. Die Bots spielen einfacher als Menschen; die Zahlen belegen Plausibilität, keine echte Ausgewogenheit.
- Die älteren Tests nutzen die Skalierungstabelle jetzt über `scale()` statt fester Zahlen; `tests/mansion-leak.test.ts` und der Bann-Test laufen für die Zero-Leak-Orakel mit `rotation: false`, damit die Runde in `finished` endet.
- Mit Chrome headless (SwiftShader) gegen den laufenden Server durchgespielt (`node scripts/mansion-browser.mjs`, Szenario 1 aus Meilenstein 2 und neues Szenario 3): Setup mit Kartenwahl „Spiegel-Bibliothek“, Rotation und 2:30; Spiegelgleiten per Stick auf den Spiegel zu (Geist steht danach hinter dem Spiegel, Abklingzeit am Geist-Handy, öffentliches Ereignis `spiegel` ohne Position); FLACKERN (Fernseher zeigt Flackern, das Jäger-Handy „Licht gestört!“, Ende nach 1,5 Sekunden); Runde abbrechen, Vorschau „nächster Geist“, **Nächste Runde** mit neuem Geist; danach höchstens ein lebendiger WebGL-Kontext und ein Canvas, **Serie beenden** und Rückkehr zur Spielauswahl mit null Kontexten und null Canvas. Rund 3 300 Fernseher-Frames der Bibliothek-Serie ohne geheime Felder (`proximity`, `canScare`, `nextFlash`, `mirrorCool`, `flickerCool`, `scareCool`, `corners`) und keine Konsolenfehler. Die Wartezeiten sind großzügig, weil Software-WebGL die Seiten stark ausbremst (Fernseher während der Jagd klein gerendert). Mit `ONLY_M3=1` läuft nur das neue Szenario.
- Das Wandfarbenthema der Bibliothek (Dielen, Wände) wurde nach den ersten Screenshots aufgehellt, damit sie aus 3 m lesbar ist.
- Nicht geprüft: der tatsächliche Klang, Vibration und Touch auf echten Geräten sowie iOS-Safari, die Bildrate mit Grafikbeschleunigung (Staub, Spuren und Wackeln wurden nur unter Software-Rendering gesehen) und der Test mit einem Host und drei echten Handys im WLAN. Die Balance mit menschlichen Spielern ist offen.

### Augenmaß (Meilenstein 4)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test tests/scale.test.ts tests/catalog.test.ts tests/leave.test.ts tests/music.test.ts`: 29 Tests bestanden. Die komplette Suite `npm test` lief nicht.
- `tests/scale.test.ts` (10 Tests) prüft Skala, Fenster und Wertung, den Katalog (76 Objekte, Client und Server deckungsgleich, keine Server-Importe im Browser-Code), den Planer für 5, 8 und 12 Runden, die Schlüssel-Whitelist aller Ansichten vor der Auflösung sowie Ablauf, Solo, Auszeichnungen, Trennen und Neuverbinden, Pause und `dispose()`.
- Nicht geprüft: Aussehen und Layout auf Fernseher und Handys, Animationen, Ton, ein Spielablauf im Browser und echte Handys.

### Casino (Meilenstein 4)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test tests/casino.test.ts tests/catalog.test.ts tests/leave.test.ts tests/music.test.ts`: 42 Tests bestanden. Vor dem Merge lief einmal die komplette Suite `npm test`: 461 Tests, 459 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- `tests/casino.test.ts` (22 Tests) prüft Konten, Nachkredit mit 0 % und 10 %, Hauslimit, Abbruch, Nachzügler, Tischwechsel und Kassensturz, die Auszahlungen aller vier Tische, die Geheimhaltung in den Ansichten von Fernseher und Handys, Trennung, Zeitablauf, Pause mit Restzeit, Rückkehr und `dispose()`. Ein Ablauf mit echten Socket.IO-Verbindungen trennt Handy und Fernseher, verbindet sie wieder und beendet das Spiel.
- Nicht geprüft: 3D-Bild, Bildrate, Ton, Pausenhinweis und Bedienung im Browser sowie echte Handys.

### Drawful (Meilenstein 4)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test tests/draw.test.ts tests/leave.test.ts tests/catalog.test.ts tests/music.test.ts`: 36 Tests bestanden. Vor dem Merge lief einmal die komplette Suite `npm test`: 489 Tests, 487 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- `tests/draw.test.ts` (15 Tests) prüft die vier Packs und fehlerhafte eigene Packs, Strichprüfung und Grenzen, Original-Sperre, doppelte Lügen, Haus-Lügen, Wertung, Optionen und Revanche, Schonfrist, leere Bilder, Fernseher-Pause, `dispose()` und die Geheimhaltung in allen Ansichten. Ein Ablauf mit echten Socket.IO-Verbindungen trennt Handys und Fernseher, verbindet sie wieder und beendet das Spiel.
- Nicht geprüft: Aussehen und Bedienung im Browser, Ton und echte Handys.

### skribbl.io (Meilenstein 2)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test tests/scribble.test.ts tests/leave.test.ts tests/catalog.test.ts tests/music.test.ts tests/bots.test.ts`: 59 Tests bestanden. Die komplette Suite lief für dieses Spiel nicht.
- `tests/scribble.test.ts` (6 Tests) prüft die vier Packs und fehlerhafte eigene Packs, Striche und ihre Grenzen, Wortmaske und Hinweise, Wertung und Punkte, Fristen, Schonfrist, Fernseher-Pause, Überspringen, Revanche und die Geheimhaltung in allen Ansichten. `tests/bots.test.ts` spielt eine Partie nur mit Bots bis zum Endstand.
- Nicht geprüft: Aussehen und Bedienung im Browser, Ton, Wiederverbinden über echte Socket.IO-Verbindungen und echte Handys.

### Bumper Balls (Meilenstein 4)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test` für `tests/ice.test.ts`, `tests/leave.test.ts`, `tests/catalog.test.ts` und `tests/music.test.ts`: 41 Tests bestanden. Vor dem Merge lief einmal die komplette Suite `npm test`: 509 Tests, 507 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- `tests/ice.test.ts` (19 Tests) prüft Stick, Drift, Rammstoß mit Sperre, Kollisionen, Zeitplan der Scholle, Kantenfrist, KO-Zuordnung, Wertung, Modifikatoren, Reaktionen, getrennte Handys, Fernseher-Pause mit Vorlauf, `dispose()` und die Bildglättung nach einem Ausfall. Ein Ablauf mit echten Socket.IO-Verbindungen trennt Handy und Fernseher, verbindet sie wieder und beendet das Spiel mitten in der Runde.
- Nicht geprüft: 3D-Bild, 2D-Aufsicht, Bildrate, Ton und Bedienung im Browser sowie echte Handys.

### Bumper Balls: neue Optik (25.12.2026)

- `npm run typecheck` und `npm run build` bestanden, dazu in zwei Teilen alle Testdateien: 587 Tests, 585 bestanden, 2 übersprungen, keiner fehlgeschlagen.
- Im eingebauten Browser mit Bots angesehen: Vorbereitung, Kamerafahrt, Kampf, Bruchwarnung und Bruch, Rundenende, Ansage des Polarwinds, Endstand mit und ohne Auszeichnungen am TV (1280 × 720), 2D-Ersatz und reduzierte Bewegung, am Handy alle Ansichten bei 390 × 844, dazu 844 × 390 und 320 × 568.
- Rechenzeit je Bild mit acht Figuren auf einer eingebauten AMD-Grafik: im Mittel 8,6 ms bei 1600 × 900. Der alte Stand brauchte rund 6 ms, dort hatte die Leistungsstufe aber schon auf 1024 × 576 gesenkt; die Werte sind deshalb nicht direkt vergleichbar.
- Nicht geprüft: Ton, echte Handys, die übrigen Überraschungsrunden mit der neuen Optik.

### Quizduell: änderbare Antwort, Kneipe: Karten per Knopf

Lokal unter Windows ausgeführt:

- `npm run typecheck` und `npm run build` bestanden.
- `node --test tests/quiz.test.ts tests/estimate.test.ts tests/lobby.test.ts tests/leave.test.ts tests/catalog.test.ts`: 27 Tests bestanden. Neu geprüft sind das Ändern der Antwort, die Nachfrist von drei Sekunden (einmalig, nie länger als die 15 Sekunden) und der Abbruch in der Nachfrist. Die komplette Suite `npm test` lief nicht.
- In Chrome headless mit einem Fernseher und zwei Handys (390 × 844): Antwort zweimal geändert, auch in der Nachfrist; Karten in Liar's Deck, mit 26 Karten aus dem echten Deck und in Liar's Poker per Knopf auf- und zugedeckt. Liar's Poker und 27 Karten zusätzlich bei 740 und 664 px Höhe ohne Überlauf.
- `node scripts/tavern-browser.mjs … basic` spielte eine ganze Partie Liar's Deck mit vier Handys durch (Fernseher im Fallback ohne 3D). Die Varianten `full` und `poker` des Skripts liefen nicht.
- Nicht geprüft: echte Handys.

### Lügen ohne Revolver

Lokal unter Windows ausgeführt, in einer getrennten Kopie des Projekts, weil im Arbeitsordner gleichzeitig ein anderes Spiel entstand:

- Typprüfung und Vite-Build bestanden.
- `node --test tests/tavern-lies.test.ts`: 11 Tests bestanden. Geprüft sind Ansage, Anzweifeln in beide Richtungen, letzte Karten, Quartette, Aufgeben, Autopilot, Vorphase mit Revanche, Geheimhaltung der Hände und 300 simulierte Partien mit 2–6 Personen, die alle enden (Skatblatt im Median 20–29 Züge, 52 Karten 35–66).
- Die übrigen Kneipentests bestanden ebenfalls. Die komplette Suite `npm test` lief nicht.
- In Chrome headless mit Fernseher (3D) und drei Handys eine ganze Partie mit Skatblatt gespielt, dazu die Eröffnung mit 52 Karten. Kein Überlauf bei 844, 740 und 664 px Höhe, auch nicht mit 39 Karten auf der Hand.
- Nicht geprüft: echte Handys, Ton und Tische mit mehr als drei Personen im Browser.

### Augenmaß: 100 Objekte (24.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden, `node --test tests/scale.test.ts` mit 10 Tests bestanden. Die komplette Suite `npm test` lief nicht.
- Die 24 neuen Zeichnungen in Chrome headless als Kontaktbogen angesehen und nachgebessert.
- Nicht geprüft: die neuen Objekte in einer laufenden Partie auf Fernseher und Handys.

### Bots (24.12.2026)

Lokal unter Windows mit Node.js 26 ausgeführt:

- `npm run typecheck` und `npm run build` bestanden, `node --test tests/bots.test.ts` mit 29 Tests bestanden. Danach lief die komplette Suite `npm test`: 538 Tests, 536 bestanden, 0 fehlgeschlagen, 2 übersprungen.
- Mit simulierter Zeit spielten Bots jedes Spiel je einmal bis zum Endstand, dazu alle Varianten der Kneipe, beide Kniffel-Modi und alle vier Casino-Tische. Außerdem geprüft: Bots in der Lobby über Socket.IO, Beitritt und Ende mitten in der Partie, Revanche, getrennter Fernseher, Sicht der Bots und ein fehlerhafter Bot.
- Nicht geprüft: die Oberfläche (Bot-Zeile, BOT-Zeichen) im Browser, Partien von Menschen gegen Bots und die Spielstärke.

### Mario Party: Bumper Balls, Heiße Kartoffel und Zugfolge (27.12.2026)

Lokal unter Windows ausgeführt:

- `npm run typecheck` und `npm run build` bestanden. Die komplette Suite `npm test`: 797 Tests, 795 bestanden, 0 fehlgeschlagen, 2 übersprungen.
- Im Browser mit Fernseher (1280×720), einem Handy (390×844) und zwei Bots eine kurze Partie bis in Runde 3 gespielt, Bumper Balls und Heiße Kartoffel mit fest vorgegebener Reihenfolge. In Runde 2 und 3 entsprach die Würfelreihenfolge der Platzierung im Minispiel davor, keine Fehler in der Konsole.
- Während der Heißen Kartoffel lief die Musik in deren Tempo (122 bpm, an den geplanten Tönen gemessen).
- Nicht geprüft: echte Handys, der Klang selbst, die übrigen Bretter.
