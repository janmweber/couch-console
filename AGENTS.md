# Couch Console

## Architektur

Zwei bis acht Spieler nutzen Smartphones als Controller für ein Browser-Partyspiel auf einem gemeinsamen Bildschirm. Gestalte eine eigene deutschsprachige Oberfläche mit gut lesbarem Raumcode und großen Touchflächen.

- React, Vite und TypeScript für die Browseransichten. Ein Node.js-Prozess liefert die gebaute App und Socket.IO über denselben Port aus. Räume liegen im Arbeitsspeicher.
- Ein Raum enthält Gastgeber, Spielerliste und optional eine laufende Partie. Spieleridentitäten überdauern Revanchen. Eine neue Partie erhält eine eigene ID und eigene Punktestände.
- Der öffentliche Link /join/<raumcode> öffnet den Controller. Nur die Host-Sitzung darf Spiele starten. Jede Sitzung erhält ein zufälliges Wiederverbindungstoken. Leite die Identität aus der Sitzung ab und halte Tokens aus QR-Code, Logs und öffentlichen Ansichten heraus.
- Der Server verwaltet Timer, Regeln und Punkte. Clients senden Aktionen und erhalten nach Änderungen die vollständige Ansicht für ihre Rolle. Beim Wiederverbinden sendet der Server den aktuellen Stand. Eine verspätete Trennung einer alten Verbindung darf eine neue Verbindung desselben Spielers nicht abmelden.
- Unter src/client liegen Bildschirm und Controller, unter src/server Raumverwaltung und Spielregeln, unter src/shared die Typen des Nachrichtenprotokolls. Jedes Spiel stellt eigene Regeln, Bildschirmansicht und Controlleransicht bereit.

## Testen

- Während der Arbeit an einem einzelnen Spiel laufen ausschließlich `npm run typecheck` und gezielt die Testdateien dieses Spiels, z. B. `node --test tests/<spiel>*.test.ts` – nicht die komplette Projekt-Testsuite.
- Die komplette Suite (`npm test`) und `npm run build` laufen nur einmal ganz am Schluss vor dem Merge.

## Erster Codex-Auftrag – spielbare Lobby

Implementiere die Lobby vom leeren Projekt bis zum funktionierenden Beitritt. Der Host erstellt einen Raum und sieht Raumcode, QR-Code, kopierbaren Link und die live aktualisierte Spielerliste. Spieler treten per QR-Code oder manueller Codeeingabe bei, geben einen Namen ein und sehen ihren Verbindungsstatus. Zeige verständliche Fehler für ungültige Codes und volle Räume. Aktualisieren der Seite erhält die jeweilige Identität und Gastgeberrolle.

Liefere einen dokumentierten Startbefehl nach der Installation. Im WLAN muss der QR-Code eine vom Handy erreichbare Adresse verwenden, auch wenn der Gastgeber localhost geöffnet hat. Unterstütze für eine Cloud-Vorschau eine explizit konfigurierbare öffentliche Basis-URL. Dokumentiere Installation, lokalen WLAN-Test und die tatsächlich ausgeführten Prüfungen in der README.

Prüfe in der Cloud mit einem Host und zwei unabhängigen simulierten Controllern den Beitritt, die Live-Spielerliste, das Wiederverbinden ohne doppelten Eintrag und die Isolation zweier Räume. Führe Typprüfung, Build und Integrationstest aus. Der Test mit echten Handys erfolgt anschließend im WLAN.

## Zweiter Meilenstein – Reaktionsduell

Eine Runde pro Partie. Der Bildschirm zeigt nach einer zufälligen Wartezeit „JETZT“. Ein Frühstart schließt den Spieler für diese Runde aus. Der erste gültige Druck nach dem Signal gewinnt laut Eingangsreihenfolge am Server einen Punkt. Danach bleiben den anderen zwei Sekunden, um für ihre eigene Reaktionszeit zu drücken. Fernseher und Handys zeigen die Zeiten. Nach fünf Sekunden ohne Treffer oder wenn alle zu früh gedrückt haben, endet die Runde ohne Punkt. Danach folgt direkt der Endstand. Prüfe Partie-ID, Runden-ID, Teilnehmer und Spielphase vor jeder Wertung. Neue Spieler warten bis zur nächsten Partie. Nach dem Endstand startet der Gastgeber mit „Nochmal“ die nächste Partie im selben Raum.
