# Eigene Miis für Couch Console

**Technische Spezifikation · Option A · Handy-Baukasten · Entwurf v1**

Ein Spieler gestaltet einen eigenen, stilisierten Menschen am Handy. Die TV-Lobby zeigt jede bestätigte Änderung. Beim Spielstart wandert dieselbe Figur ins Porträt, ins 3D-Spiel und in dessen 2D-Ersatz. Das Spiel darf für eine Rolle Platz am Kopf oder Rücken beanspruchen. Nach der Rückkehr in die Lobby trägt die Figur wieder ihr vollständiges Outfit.

**Kernentscheidung.** Die acht Tiere bleiben der Standard. `character` bleibt die Tiernummer 0–7. `Player` und `Session` erhalten zusätzlich `mii?: MiiConfig`. Der Mii gehört zur Sitzung, der Platz ordnet ihn in der aktuellen Ansicht zu. Spielregeln, Wertung und Sitzverteilung bleiben unabhängig vom Katalog.

**Design für M1.** Eigene weiche Spielzeugoptik mit großem Kopf, ausdrucksstarken Augen und kompaktem Körper. Der Handy-Editor öffnet sich im Vollbild mit großer Live-Vorschau, „Zufall“ und fünf Kategorie-Tabs. TV-Lobby und Editor zeigen die Ganzkörperfigur. Kleine Figuren im Header und in Spiel-Badges erscheinen als Kopf-Schulter-Porträt.

## 1. Befund und Geltungsbereich

Stand des Worktrees nach dem Fast-Forward um 46 Commits auf das lokale `main` bei `289d19f`. `src/shared/gameCatalog.ts` enthält 26 Spiele. `src/server/lobby.ts` verwaltet dafür 25 Spielfelder, weil Quiz und Schätzspiel dasselbe Feld nutzen. Abschnitt 6 trennt die integrierten Spiele von Hinweisen für weitere Branches.

- Die repo-weite Suche mit `rg -i 'character|avatar|candidate\('` erfasst Quelltext, Styles, Tests und Dokumentation. Unter `src/client` gibt es 138 JSX-Verwendungen von `<Avatar>` und 14 direkte Aufrufe von `candidate()` ohne dessen Definition. `Studio.tsx` und `party/BoardMap.tsx` nutzen zusätzlich `Face` direkt. Das lokale `Face` in `blast/Pad.tsx` umschließt bereits `Avatar`.
- `src/shared/protocol.ts` definiert `characters`, `isCharacter`, `Action`, `Player`, `View` und die Events. `src/server/lobby.ts` hält die Figur in `Session`. Ein neuer Spieler erhält sein gültiges Wunschtier oder die automatische Nummer nach bisheriger Belegung. Doppelte Tiere sind erlaubt. Host ist Platz 0. `arrange` kann Plätze nach Beitritt, Kick, Bot-Entfernung oder Lobby-Rückkehr neu verteilen.
- `start` übergibt je nach Spiel Sitzungen, Kopien mit `seat/name/character` oder nur `seat/name`. Spiele kopieren erneut in Listen, Ansichten und Reaktionen. Ein weiteres Feld nur an `Player` würde unterwegs verloren gehen. Unter anderem prüfen `tests/hunt-proof.ts`, `potato.test.ts`, `scale.test.ts` und `pinpoint.test.ts` genaue Feldmengen.
- `manageBots` in der Lobby wählt die erste unbenutzte Tiernummer und über `bots/names.ts` einen freien Robo-Namen. Auch das Reservetier eines Miis zählt dabei wie bisher. Bots bleiben Tiere ohne Token oder Socket. `present`, `BotTag`, `bots/manager.ts`, `types.ts`, `registry.ts`, Navigation und Spieladapter brauchen keine Kosmetiklogik.
- React 19 und Vite bedienen TV und Handy. Three.js 0.180 bleibt dynamisch auf dem TV. Der gemeinsam mit Node geladene TypeScript-Code bleibt strikt, mit löschbaren Typen, `import type` und expliziten Dateiendungen. Keine neue Laufzeitabhängigkeit.

## 2. Beitreten, gestalten und wiederkommen

1. **Beitritt.** In `src/client/main.tsx` nutzen QR-Link und manuelle Eingabe denselben Figurenwähler. „Tiere“ öffnet den bisherigen `Picker` mit „Automatisch“ und allen acht Tieren. „Mein Mii“ lädt die lokale Auswahl oder eine sofort spielbare Standardfigur. Erst „Beitreten“ sendet die Auswahl. Editor-Tasten lösen kein Formular-Submit aus.
2. **Handy-Lobby.** Derselbe Wähler steht bei der eigenen Spielerkarte, auch mit Host-Rechten unter `RemoteLobby`. Umschalten auf ein Tier erhält den lokalen Mii. Der Vollbild-Editor zeigt eine große Ganzkörpervorschau in SVG. Die fünf Tabs heißen **Kopf**, **Gesicht**, **Haare**, **Klamotten** und **Accessoires**. „Kopf“ enthält auch Hautton und Körperbau. Daumenfreundliche Kacheln aus `miiCatalog.ts` zeigen Namen, Auswahl, erlaubte Farbfelder und „Ohne“ für leere Slots. „Zufall“ erzeugt ab M1 einen gültigen Entwurf aus dem Katalog. M3 erweitert die Auswahl. Andere Speicherplätze bleiben unverändert.
3. **Live.** Vorschau sofort lokal zeichnen. In der Lobby Änderungen zusammenfassen und spätestens alle 200 ms den letzten vollständigen Stand senden, auch die letzte Änderung nach Ende der Eingabe. „Fertig“ schließt nach Übernahme. „Zurücksetzen“ stellt die Standardfigur her. „Senden …“, „Übernommen“, Fehler und Offline-Status beziehen sich auf die Serverantwort. Beim Spielstart den Editor schließen, ausstehende Sendungen verwerfen und den letzten bestätigten Stand spielen.
4. **TV.** `HostPanel.tsx/Roster` wird von Host und `Remote.tsx` geteilt. Miis aktualisieren sich am Platz ohne Neuladen. Der TV zeigt sie kompakt als Ganzkörperfigur in der vorhandenen Zeile. Raumcode, QR, Namen, Online-Status, Bot-Kennzeichen und Bedienelemente bleiben bei acht Personen sichtbar und erreichbar.
5. **Bedienung.** Nur SVG und DOM auf dem Smartphone, ohne WebGL oder Three.js-Import. Hochformat mit Vorschau über dem Raster, Querformat mit Vorschau daneben. `touch-action: manipulation` auf Bedienelementen, vertikales Scrollen im Raster, `svh`/`dvh`, Safe Areas und Remote-Leiste berücksichtigen. Deutsche Labels, mindestens 48 × 48 CSS-Pixel pro Touchziel, benannte Farben, Fokus, Häkchen, `aria-pressed` und `aria-live`. Bei `!available` keine Raumaktionen. `prefers-reduced-motion` unterbindet Vorschauanimationen. Styles unter `.mii` kapseln. Zielgrößen sind 390 × 844, 844 × 390 und 1280 × 720 am TV.

### Lokale Speicherung

Unter `couch:miis:v1` liegt pro Browser-Origin ein Umschlag mit `v: 1`, zuletzt gewähltem Modus, optionalem Wunschtier, aktivem Index und maximal drei lokalen `MiiConfig`-Plätzen einschließlich des aktiven. Ein Platz genügt für den Einstieg. „Meine Miis“ erlaubt Wechseln, Kopieren in freie Plätze und Löschen mit Bestätigung. Beim Löschen des letzten Miis auf Tiere wechseln. Kein stilles Überschreiben anderer Plätze.

Lokal beim Bearbeiten zeitnah speichern. Bei einem neuen Beitritt die letzte Wahl vorbelegen. Bei `resume` gewinnt immer die Serveransicht. Einen abweichenden lokalen Entwurf nur aktiv über „Lokalen Mii übernehmen“ erneut senden. Kick, Tokenablauf und Serverneustart löschen keine Entwürfe. Wechsel von IP, Port, Protokoll oder Browser kann einen anderen Speicher öffnen.

Vor dem Parsen maximal 8 KiB UTF-8 für die Sammlung zulassen, beim Lesen Typen, Index und jeden Platz separat prüfen. Bekannte Altversionen explizit migrieren. Unbekannte Versionen unangetastet lassen, defekte Plätze überspringen. Bei gesperrtem Speicher oder Schreibfehler im Arbeitsspeicher weiterarbeiten und „Nur für diesen Besuch gespeichert“ anzeigen. Auch die bestehenden Speicherzugriffe in `main.tsx` gegen Ausnahmen absichern. Token bleiben getrennt unter `couch:/join/CODE` bzw. `couch:/host/CODE`. Nur der aktive Look verlässt das Handy.

## 3. Gemeinsames Modell und Katalog

`src/shared/mii.ts` definiert `MiiConfig`, Server-Validator und Normalisierung. **`src/shared/miiCatalog.ts` ist die einzige Quelle** für Kategorien, Paletten, Item-IDs, deutsche Labels, Slots, Standardwerte, Farbfähigkeit, Anker und Flags. Aus seinen unveränderlichen Einträgen werden die ID-Typen abgeleitet. Beide Module bleiben frei von React und Three.js. Das Modell speichert nur bekannte Felder, boolesche Schalter und kurze stabile ASCII-IDs mit maximal 24 Zeichen. Farben sind Paletten-IDs. Keine URLs, freien Farbwerte, Texte, Assets oder Geometriedaten im Modell.

M1 beginnt mit einem kleinen, direkt spielbaren Starter-Set aus allen Merkmalsgruppen, einem Basisoutfit und mindestens einem Beispiel je Slot. M2 stellt dafür vollständige 3D-Pendants bereit. Die Tabellen nennen den Zielumfang bis M3.

| Bereich | Felder und Umfang bis M3 | Standard |
|---|---|---|
| Version und Körper | `v: 1`, `skin` mit mindestens acht hellen bis tiefdunklen Tönen, `headShape` rund, oval, kantig, herzförmig, `bodyBuild` normal, schlank, stämmig | mittlerer Ton, rund, normal |
| Haare | `hairStyle` Glatze, kurz, Seitenscheitel, Locken, Bob, Pferdeschwanz, Zöpfe, Undercut, Iro, lang, Braids, Wellen, lange Locken, Wellenbob, Pony, Dutt, Space Buns, Pixie. `hairColor` natürliche und bunte Töne, wahlweise mit blonden Strähnen (`streaks`) | kurz, dunkelbraun |
| Gesicht | `eyes.style` Punkt, rund, Mandel, lachend und `eyes.color`. `brows` gerade, weich, markant. `nose` Punkt, rund, kantig. `mouth` Lächeln, Grinsen, neutral, erstaunt. `blush` und `freckles` unabhängig boolesch. `facialHair` keiner, Schnurrbart, Vollbart, Ziegenbart, Stoppeln in Haarfarbe | rund, braun, weich, rund, Lächeln, beide aus, kein Bart |
| `outfit` | `outfitStyle` T-Shirt, Hoodie, Hemd mit Krawatte, Jacke, Kleid/Tunika, Sporttrikot, Latzhose, Pullover. `outfitPrimary`, `outfitSecondary`, `pantsColor`, `shoeColor`. Optionales `chestPattern` einfarbig, Streifen, Stern, Blitz, Herz, Nummer als festes Motiv | T-Shirt, Türkis, Creme, Marine, Weiß, einfarbig |
| `accessories` | Sieben unabhängige Slots (fünf bis M3, dazu `hand` und `belt`). Jeweils `"none"` oder ein Objekt mit `id` und optional `color` und `secondaryColor` aus erlaubten Paletten | alle `"none"` |

| Slot | Startkatalog | Üblicher Anker |
|---|---|---|
| `hat` | Cap, Beanie, Zylinder, Krone, Stirnband, Kopfhörer, Cowboyhut | `headTop` oder `ears` |
| `eyewear` | runde, eckige oder herzförmige Brille, Sonnenbrille, Monokel | `eyes` |
| `neck` | Schal, Fliege, Kette, Halstuch | `neck` |
| `back` | Rucksack, Mini-Umhang, Engelsflügel, Gitarre, Spielzeugschwert | `back` |
| `faceExtra` | Pflaster, Stern-Sticker, Ohrringe | `eyes` mit Wangenversatz oder `ears` |
| `belt` (seit M6) | Ledergürtel | `waist` |

### Typgeprüfte Registrys und Erweiterung

Jeder Eintrag benennt Kategorie oder Slot, unveränderliche `id`, deutschen Namen, Sortierung, Anker, Zeichenebene, zulässige Farbpaletten und Standardfarben. `colorable`, `secondaryColorable`, `flattensHair`, `tags` und optionale kompakte Varianten steuern Auswahl und Platzbedarf. Tags wie `tall`, `wide`, `coversEars`, `bulkyBack` und `longHem` haben zentral definierte Bedeutung. Ankerbezogene Versätze kommen ausschließlich aus dem Katalog. Die Reihenfolge im Menü hat keinen Einfluss auf gespeicherte IDs.

1. Zum Beispiel „Regenhut“ als `hat` mit eigener stabiler ID, `headTop`, Randfarbe, `wide` und `flattensHair` eintragen. Für eine Regenjacke entsprechend `outfitStyle`, Ärmel, Saumprofil und bedruckbare Brustfläche festlegen.
2. Unter derselben ID den SVG-Layer in `src/client/mii/svgParts.tsx` und ab M2 den 3D-Builder in `src/client/mii/meshParts.ts` registrieren. Die Jacke nutzt zusätzlich die vorhandenen Ärmel- und Musteranschlüsse. Farbvarianten dürfen gemeinsame Builder nutzen.
3. Beide Registrys nutzen je Kategorie vollständige TypeScript-Maps wie `Record<HatId, SvgPart>` und `Record<HatId, MeshPart>`. Das gilt auch für Frisuren, Outfits, Muster und die vier übrigen Accessoire-Slots. `"none"` wird vor dem Zugriff als leer behandelt. Keine offenen String-Maps, Teilmengen oder Typumwandlungen, die fehlende Einträge verbergen. Der Typecheck muss jede fehlende Zuordnung melden. UI, Protokoll und Spiele bleiben beim Hinzufügen eines Items unverändert.

Ein optionaler `.glb`-Hook in der TV-Registry darf später komplexe Teile aus einem projektinternen Asset-Verzeichnis laden. Nur der registrierte Builder bestimmt die Quelle. Bei fehlendem Asset, Ladefehler oder bis zum Abschluss bleibt die prozedurale Variante verfügbar. Kein Pflicht-Asset und kein Loader im Handy-Bundle.

Entfernte IDs bleiben reserviert. Umbenennungen erhalten eine Alias-Tabelle. Neue Items in bestehenden Kategorien benötigen keine neue Version. Eine zusätzliche Slot-Art oder eine geänderte Feldbedeutung erfordert eine bewusste Schemamigration. M3 liefert dazu die kurze Schritt-für-Schritt-Anleitung `docs/mii-wardrobe-guide.md` mit einem Accessoire- und einem Outfit-Beispiel.

## 4. Serververtrag und Live-Synchronisation

### Validierung und Größenlimit

Editor, Gerätespeicher und Socket.IO nutzen dieselbe benannte `MiiConfig` mit `v: 1`. Für das Avatarfeld gilt eine feste Obergrenze von **2 KiB als UTF-8-JSON** einschließlich Schlüsseln. Die Grenze gilt beim Beitritt und bei jeder Änderung. Das globale Socket.IO-Limit bleibt für andere Spiele unverändert.

- Eingaben als unbekannt behandeln. Nur einfache Objekte mit den vorgesehenen eigenen Schlüsseln, fester Schachtelung, kurzen IDs und echten Booleans zulassen. Arrays, Binärdaten, zusätzliche Felder, falsche Typen und unbekannte Versionen ablehnen. Erst die Struktur begrenzt prüfen, danach die Bytezahl des Eingangs vor der Normalisierung. Niemals beliebige Objektbäume rekursiv kopieren.
- Jede ID im richtigen Katalog und Slot nachschlagen. Unbekannte oder veraltete Items werden `"none"`, unbekannte Pflichtmerkmale und Farben fallen auf den jeweiligen Default. Nicht färbbare Kanäle verwerfen. Ein unbekannter Hut löscht weder Brille noch Frisur.
- Nur das neu aufgebaute, normalisierte Ergebnis in `Session.mii` ablegen. Ein strukturell defekter lokaler Platz oder ein unlesbarer empfangener Look ergibt die Tierreserve. Ein syntaktisch falscher Änderungswunsch lässt die bestehende Auswahl unangetastet.

### Nachrichten und Rechte

| Vorgang | Vereinbarung |
|---|---|
| `enter` mit `join` | `character?` bleibt numerisch. Optionales `mii?: MiiConfig` aktiviert den Mii atomar mit dem Beitritt. Bei fehlendem Mii gilt das Tier. Bei fehlerhafter Struktur deutscher Fehler vor Anlage der Sitzung, erneuter Beitritt als Tier möglich. Ein später Beitritt ändert die Teilnahmebedingungen des Spiels nicht. |
| `enter` mit `resume` | Nur Token wie bisher. Die bestehende Sitzung liefert den aktuellen Look, auch beim Wiederverbinden mitten in einer Partie. `create` verleiht dem Host keine Spielfigur. |
| `character(id)` | Bestehendes numerisches Event wählt ein gültiges Tier und entfernt `Session.mii`, auch wenn die Nummer bereits die Reserve war. Alte Aufrufer bleiben gültig. |
| `mii(config: MiiConfig)` | Neues Spieler-Event ersetzt den eigenen Mii vollständig und erhält die Tierreserve. Beide Änderungs-Events unterstützen eine optionale Bestätigung mit Erfolg oder deutschem Fehler. Die Ansicht zeigt die tatsächlich gespeicherte Auswahl. |

Derselbe Handler prüft für beide Änderungen die aktuell gebundene Verbindung, Spielerplatz größer null, menschliche Sitzung und `!current(room)`. Setup, Pause und Endstand zählen weiter zur Partie. Keine fremde Sitznummer, kein Weg über `remote`, `hostEvents`, `gameEvents` oder Bot-Befehle. Das Handy mit Host-Rechten ändert nur die eigene Figur. Veraltete Verbindungen bleiben auch beim Disconnect wirkungslos.

Pro Sitzung im Mittel maximal fünf Änderungen pro Sekunde mit kurzem Puffer für zwei schnelle Taps. Bereits vor der inhaltlichen Prüfung begrenzen. Identische normalisierte Auswahlen ohne Broadcast bestätigen. Sonst genau einmal `update(room)` auslösen. Der Client hält höchstens eine offene Bestätigung und einen neueren Entwurf. Nur im selben verbundenen Lobbyaufenthalt erneut senden, bei Drosselung verzögert. Kein automatisches Nachsenden nach Kick, Reconnect oder Partiestart. Bei konkurrierendem Start zählt die Eingangsreihenfolge am Server.

### Platz und Sichtbarkeit

`Player` in `src/shared/protocol.ts` und `Session` in `src/server/lobby.ts` erhalten `mii?: MiiConfig`. In `view(session)` das Feld nur bei aktivem Mii an den öffentlichen Spieler anhängen. So erreichen Änderungen über `players`, `player` und `remote.players` automatisch TV, eigenes Handy und Stellvertretung. Bei Tieren und Bots fehlt das Feld vollständig. Weder Entwürfe noch Speicherplätze werden übertragen.

- Normale Handys erhalten in der Lobby nur ihren eigenen Spieler. Für fremde öffentliche Spielerporträts im Spiel darf die äußere Spieleransicht zusätzlich `miis?: Partial<Record<number, MiiConfig>>` enthalten. Nur bereits sichtbare fremde Plätze 1–8 mit aktivem Mii aufnehmen, die noch über keine Spielerliste geliefert wurden. Das Feld bei leerer Zuordnung weglassen. TV und Stellvertretung verwenden ihre vorhandene Liste.
- Ein zentraler typisierter Selektor liest dafür explizit öffentliche Personenlisten wie `seats`, `members`, `heist.board`, `casino.accounts`, `ice.guests`, `party.candidates`, `kniffel.candidates` und `tavern.setup.candidates`. Nur Einträge mit Platz und Tiernummer berücksichtigen. Keine rekursive Suche nach Zahlen, keine Ableitung aus Position, Sichtkontakt, Antworten, Handkarten oder geheimen Rollen. Bei unbekannter Liste bleibt die Reserve verfügbar.
- Pro Ansicht neu nach aktueller Sitzung und Platz zuordnen. Sitzplätze sind ausschließlich innerhalb dieser Ansicht gültig. In der Partie sind Umordnungen gesperrt. Anonyme Ansichten bleiben anonym. Keine zusätzlichen Broadcasts bei geheimen Aktionen. QR, URLs, Logs und Spielansichten enthalten weder Sitzungstoken noch lokale Sammlungen.
- Das gilt für Eintrittsantwort, `update`, `push` und Wiederverbindung gleichermaßen. Für 20-Hz-Ansichten nur die aktive, normalisierte Auswahl übertragen. Keine Kopien in Spielzuständen, keine Übertragung des Katalogs und keine Abhängigkeit von vorherigen Nachrichten.

## 5. Gemeinsame Figur in SVG und Three.js

### Übergabe an die Renderer

In `main.tsx` führt eine zentrale, reine Auflösung die sichtbaren Spieler und ggf. ergänzende Miis für die aktuelle Ansicht zusammen. Schlüssel ist der Platz im Raum. Namen und Tiernummern können mehrfach vorkommen. Eine fehlende oder unlesbare Konfiguration ergibt das jeweilige Tier, eine ungültige Tiernummer zuletzt den Fuchs.

**Bestehende Aufrufer.** Spielerporträts übergeben neben der Tiernummer den bereits sichtbaren Spielerplatz an `Avatar` oder `Face`. Die gemeinsame Auflösung liest den Mii nach Platz. Aufrufe für Rätseltiere und dekorative Figuren verwenden weiterhin nur ihre Tiernummer. Die Tiernummer bleibt auch in der Spielansicht gültig. M2 verwendet denselben Platzschlüssel in den 3D-Pfaden.

- **SVG.** `src/client/Character.tsx` liest die Zuordnung für `Avatar` und `Face` aus einem Kontext neben `BotSeats`. Die Editorvorschau erhält den Entwurf direkt. Vor Zugriff auf `characters`, `coats` oder `shirts` zwischen Tier und Mii unterscheiden. Klasse `.avatar`, ViewBox 100 × 96, `side`, Blickgruppe `.face-turn` für Look Away und deutscher zugänglicher Name bleiben erhalten.
- **3D.** Die dynamisch geladene Szene erhält denselben Resolver über ihr szenenlokales `Kit`. `src/client/studio/Cast.ts` löst die ID vor jedem Arrayzugriff auf. `candidate(k, id, turn, booth = false, options?)` behält seine bestehenden Argumente. Optionen umfassen belegte Flächen (`taken`), einen Haken am Stuhl (`chair`), Rollenprofil und bei Bedarf eine engere Silhouette. Reine Tieraufrufe und `presenter` bleiben unverändert.
- **Grenzen.** Porträtaufrufe reichen den Platz durch. Spielregeln behalten ihre bisherigen Daten. Szenenübergabe, direkte Farbzugriffe, eigene Gliedmaßen und Rollenrequisiten benötigen in M2 gezielte Anpassungen. Der Resolver ist an Raum und Ansicht gebunden. Caches nach Partie, Platz, normalisierter Auswahl und Profil abgrenzen. Bei Wechsel oder Resume aktualisieren, bei identischen Ticks wiederverwenden. Keine globale veränderliche Spielerliste.
- **Darstellung.** Eigene warme Spielzeugoptik mit großem Kopf, kompaktem Körper, klarer Silhouette, dunkler Kontur, Augenlicht und wenigen großen Farbflächen. Haut und Augen bleiben unter Bühnenlicht unterscheidbar. Bei 36–48 px haben Frisur, Augen, Mund und Brille Vorrang vor Sommersprossen und Nähten. Kleine Porträts passen hohe Hüte ein. Die Ganzkörpervorschau zeigt Hose, Schuhe und Rückenteile. Spieler- und Rollenfarben bleiben an Ring, Schild und Pult unabhängig vom Outfit.

### Anker und Bewegung

Festgelegte neutrale Anker für die Ganzkörper-SVG mit 100 × 180 Einheiten, Y nach unten. Das Porträt projiziert denselben Kopf in die vorhandene ViewBox. Three.js verwendet lokale Cast-Einheiten, +Y oben und +Z vorn. Die ersten drei Anker sind kopflokal, die übrigen körperlokal.

| Anker | SVG (x, y) | 3D (x, y, z) | Verwendung |
|---|---|---|---|
| `headTop` | 50, 22 | 0, 0.57, 0 | Kopfbedeckung |
| `eyes` | 50, 52 | 0, 0.047, 0.56 | Brille und Gesichtsdetails |
| `ears` | 15/85, 54 | ±0.65, 0, 0 | Ohrringe, Kopfhörer |
| `neck` | 50, 78 | 0, 1.69, 0 | Kragen und Halsschmuck |
| `torso` | 50, 98 | 0, 1.36, 0 | Outfit und Brustmotiv |
| `back` | 50, 96 | 0, 1.42, −0.39 | Träger und Rückenteil |
| `waist` | 50, 129 | 0, 0.975, 0 | Gürtel am Übergang vom Oberteil zur Hose |

Kopfformen und Körperbreiten liefern zentral die Korrekturen zur Oberfläche. `bodyBuild` variiert nur die Rumpfbreite und -tiefe um maximal 8 %. Kopfmitte bei Y 2.112, Schultergelenke bei X ±0.387, Y 1.53, Z 0.023, Griffpunkte, Fußebene, Sitzhöhe, Maßstab und Hitbox bleiben gleich. Beim Aufbau den Kopf bereits in Ruheposition setzen. Besonders `heist/Museum.ts` und der Geist rufen keine reguläre Studiopose auf.

`root`, `parts.body`, `parts.head`, `parts.arms[0..1]`, `parts.gaze`, `pose` und `buzz` bleiben kompatibel. Nur die Augen blinzeln. Brillen sitzen am Kopf. Ärmel bewegen sich mit den Armen. `booth=false` baut Studiostuhl und Sitzbeine. `booth=true` liefert wie bisher den Oberkörper. Die Szene behält ihre vorhandenen Beinachsen und Posen, ein gemeinsamer Helfer liefert Hosen- und Schuhfarben sowie passende Geometrie für Lauf-, Stand- oder Sitzbeine. Keine doppelten Beine, keine Beine am Geist. Saum und Kapuze haben kurze Varianten für Sitzpositionen und Arme über Kopf.

### Ebenen und Konflikte

Beide Renderer erhalten denselben unveränderlichen Darstellungsplan. Von hinten nach vorn liegen Rückenteil, hintere Haare, Beine, Rumpf mit Muster, Arme, Hals, Kopf, Gesicht, Bart, vordere Haare, Gesichtsdetails, Brille und Hut. Bewegliche Teile und Rückansicht verwenden passende Teilflächen. In 3D kleine Oberflächenabstände gegen Flimmern vorsehen.

1. Spielprofil reserviert zuerst benötigte Flächen. Accessoires werden nie ausgeblendet, sie weichen aus: Hut an den Gürtel, Gegenstand in die linke Hand oder an die Hüfte, Rückenteil an die Hüfte, über den Schwimmreifen oder neben die Stuhllehne. Eine Rollen-Kappe kann Haare auch bei eigenem Hut am Gürtel abflachen.
2. Sichtbare Hüte mit `flattensHair` nutzen die flache Haarvariante. Seitliche Strähnen bleiben sichtbar. Langhaar und Zöpfe liegen bei Rückenbelegung seitlich. Ohrringe hängen unter Kopfhörern tiefer, Sticker rutschen unter Brille und Maske. Ein Schal ersetzt den äußeren Kragen und lässt das Brustmotiv tiefer beginnen.
3. Bei Platzmangel kompakte Variante oder Ausweichplatz, nie ausblenden. Die gewählten IDs und Farben bleiben in Sitzung und Speicher erhalten. Normale HUD-Porträts zeigen die eigene Figur, spielrelevante 2D-Ersatzfiguren dieselben Einschränkungen wie 3D.

### 3D-Lebenszyklus

`hunt/models.ts/kit()` bündelt starre Flächen pro beweglicher Gruppe. `batch` leert die Gruppe, daher vor dem Anhängen von Blick, Gelenken und Rollenrequisiten ausführen. Materialwechsel für Gift, Ruß, Offline und Geister bleiben pro Figur isoliert.

**Nach vollständigem Szenenabbau gelten 0 Geometrien / 0 Texturen.** Den vorhandenen Pfad in `src/client/three/dispose.ts` mit `disposeTree`, `release` und `track` nutzen. `dispose()` muss auch bei wiederholtem Aufruf, abgebrochenem Aufbau, Rollenwechsel, Unmount und Kontextverlust sicher sein. Eine Figur gibt nur ihre eigenen Ressourcen frei. Die Szene entsorgt geteilte Ressourcen genau einmal. Auch Kit, ersetzte Materialien, abgetrennte Köpfe, Texturen und verspätet geladene Modelle müssen freigegeben werden. Gemeinsame Ressourcen bis zum letzten Nutzer halten. Der bestehende Bericht in `window.__couch3d.releases` erfasst `renderer.info.memory` nach dem Aufräumen vor der Renderer-Freigabe. Bei Importfehler oder `webglcontextlost` die Ersatzansicht mit demselben Look nutzen.

## 6. Spielmatrix

Die Pfade beziehen sich auf `src/client/`. Die Matrix beschreibt das erwartete Verhalten der bestehenden Aufrufer. Rollenprofile gehören zum Szenenaufruf. Der Katalog enthält keine Spielnamen.

**Seit M5 bleibt jedes Accessoire in jedem 3D-Spiel sichtbar.** Diese Tabelle geht vor, wo die Matrix darunter noch „ausblenden“ nennt:

| Spiel | Belegt | Accessoires des Spielers |
|---|---|---|
| Mario Chase | `head`, `back` | Hut links, Rückenteil rechts an der Hüfte |
| Luigi’s Ghost Mansion | Jäger `rightHand` | Gegenstand links, Rückenteil am Rücken, im Liegen etwas höher. Der Geist trägt alles |
| Museums-Einbruch | `head` | Hut am Gürtel, Brille über der Maske, Rückenteil am Rücken |
| Quizduell, Schätzspiel | Stuhl | Rückenteil neben der Lehne, Gegenstand vor der Armlehne |
| Reaktionsduell | `rightHand` | Gegenstand links |
| Liar’s Bar, Kniffel | `rightHand`, Stuhl | Gegenstand links, Rückenteil neben der Lehne |
| Casino | Stuhl nur mit Lehne | Rückenteil neben der Lehne |
| Bumper Balls | `waist` | Rückenteil über dem Schwimmreifen |
| Heiße Kartoffel | beide Hände | Gegenstand an der Hüfte, Rückenteil am Rücken |
| Monopoly | nichts | alles am üblichen Platz |
| Ebbe & Flut | `rightHand` | Gegenstand links, beim Fliegen hält nur die rechte Hand den Schirm |

### Im lokalen `main` enthalten

| Spiel und Pfad | Integration und reservierte Flächen |
|---|---|
| Lampionjagd / Mario Chase · `hunt/Figures.ts`, `scene.ts`, `Hud.tsx`, `Hunt.tsx` | Läufer mit Lampion-Krone, Umhang, Tragebügel und Rückenlampion. Fänger mit Schirmkappe, Emblem, Umhang und Rückenplakette. Beide blenden `hat` und `back` aus, legen Haare flach und halten den Nacken frei. Frosch-Sonderfall nur beim echten Tier 5. Alle Teile unter dem verdeckten Figurenbaum von `Cover.ts` halten. Sichtzylinder, Rollenfarben, Symbole, Sprung und Rutsche prüfen. |
| Spukvilla / Luigi’s Ghost Mansion · `mansion/Figures.ts`, `scene.ts`, `Hud.tsx`, `Mansion.tsx` | Jäger halten die Lampe am rechten Arm (lokal −X). Linse, Hilfe-Ring, Schild und Ohnmachtssterne freihalten. Für die Rückenlage `back` ausblenden und hohe Hüte kürzen. Beim Geist `back` und `eyewear` ausblenden, die normalen Augen durch die Leuchtaugen ersetzen. Alle sichtbaren Teile durch Materialtausch, Hüft-Clipping und dieselbe Sichtbarkeit führen. Schweif erhalten. |
| Museums-Einbruch · `heist/Museum.ts`, `TV.tsx`, `Heist.tsx` | Der Dieb trägt Maske und Bommelmütze. `hat`, `eyewear` und `back` ausblenden, Stirn flach und Maskenbereich frei halten. Für Miis die Masken- und Mützenlage an der Kopfoberfläche ausrichten. Erst dann `ghostOf` für den Ping klonen. Wachen bleiben eigenständig. Besetzung, Bank und Serienstand über Platz auflösen. |
| Quizduell und Schätzspiel · `studio/QuizStudio.tsx`, `studio/Scene.ts`, `Studio.tsx`, `quiz/Screen.tsx` | Stuhllehne belegt `back`. Sitzbeine, Blinzeln und Jubel erhalten. Das seitliche SVG in `Seat` nutzt für Menschen auch den Outfit-Layer anstelle der beiden direkten `shirts[id]`-Zugriffe. Moderator unverändert. |
| Reaktionsduell · `duel/Booths.tsx`, `Stage.ts` | Oberkörper am Pult. `cap` ist der Buzzerdeckel. Hut zulassen, Druckweg der Arme und Signallampe freihalten. Die Figur gibt vor dem Signal keinen zusätzlichen Hinweis. |
| Liar’s Bar und Kniffel · `tavern/scene/Patrons.ts`, `Scene.ts`, `kniffel/Scene.ts` über `saloon/room.ts` | Eigene Stühle belegen `back`. Hals bei Trinkpose kompakt halten. Griff-, Ziel- und Mundpositionen für Flasche, Waffe und Würfelbecher bewahren. Setup, HUD, Pads und Kniffel-Zuschauerrufe auch bei spätem Beitritt nach Platz auflösen. |
| Casino · `casino/scene/Guests.ts` | `seated` in Hall und Blackjack mit Lehne ohne `back`. Bei `guest` in Roulette und Crash Platz am Tisch beachten. Konten, Setup, Pad und Zusammenfassung mit Porträt. Pferdefarben in `horses.ts` sind eigenständig. |
| Bumper Balls · `ice/scene/Figures.ts` | Schwimmreifen auf Y 1.06 definiert sichtbaren Stoßkreis. Kurzer Saum, kein `back` im Reifen. Sturz, Grau-Material, Platzring, Zuschauer und `Plan.tsx` prüfen. |
| Heiße Kartoffel · `potato/scene/Figures.ts` | Hände und Flugbahn frei halten, `back` wegen Umfallen und Hinsetzen ausblenden. Bei Ruß alle Teile tönen und beim Sturz die Augen schließen. `Plan.tsx`, Pad und TV nutzen dieselbe Person. |
| Augen auf! · `eyes/scene/Actors.ts`, `eyes/parts.tsx` | Nur Spieler auf Screen und Pad personalisieren. `actor.who`, `wears`, `EyesOption.character` und die flache Rätselszene bleiben feste Tiere mit ihren Hüten und Requisiten. `server/eyes/ask.ts` und `eyesSets.ts` hängen von Tiernamen und Reihenfolge ab. |
| Übrige 2D-Pfade | `show/parts.tsx` für Setup, Rangliste und Pad-Kopf. `bomb/Screen` löst Plätze über die Host-Liste auf. `cah/Screen`, `draw/Screen` und `Ranks`, `scribble/Screen` und `parts`, `scale/Screen` und `Pad` sowie `pinpoint/Stage`, `Table` und `Podium` nutzen das Platzporträt. Bei Drawful und Karten erst bei erlaubter Auflösung Autoren zeigen. Punktlandung behält DOM-Porträts über dem Canvas. |
| Monopoly | `monopoly/scene/tokens.ts` baut sowohl `castDoll` mit eigenen Beinen als auch `headOf` für einzelne Köpfe. Beide benötigen den Look aus `scene.ts`. Kopf ohne Körperversatz entnehmen. Gewählte GLB-Figuren und Bildaufsteller haben als Spielstein Vorrang. Porträts in Dialogen, HUD, Plan, Pad, Figurenwahl, Handel und Zuschaueransicht bleiben personalisiert. |
| Mario-Party-Spiel „Ebbe & Flut“ | `party/scene/Figures.ts` ergänzt Laufbeine, Platzring, Fassstoß und Schirmgriff. Hohe Hüte beim Fliegen kürzen. `party/BoardMap.tsx` ruft `Face` direkt auf. Choices, Panels, Screen und Pad nutzen `Avatar`. |
| Shy Guy Says, Balloon Burst und Blinde Stoppuhr | `flags/Stage.tsx`, `balloon/Stage.tsx` und `stopwatch/Stage.tsx` legen DOM-Porträts über das Canvas. Über die zentrale Auflösung auch Karten, Screens und Pads versorgen. Während der Stoppuhr keine rhythmische Avataranimation hinzufügen. |
| Perfect Slice | `slice/Screen.tsx` personalisiert die Personen in der Ergebnisanzeige. Die zu teilenden Formen bleiben Spielinhalt. |
| Bowser’s Big Blast | `blast/Stage.tsx`, Screen und Pad verwenden Porträts. Für Krone und Ruß oberhalb des Gesichts Platz lassen. |
| Look Away | `lookaway/Caller.tsx` und Screen nutzen die verschiebbare `.face-turn`-Gruppe. Blickrichtung auch bei Brille eindeutig halten. Die Ansager-Eule bleibt separat. |

### Hinweise für separate Branches außerhalb des aktuellen Umfangs

| Stand | Bei einer späteren Integration berücksichtigen |
|---|---|
| `feat/party-minigames` | Bei eingebetteten Spielen über `party/bonus.ts` die Brettplätze beibehalten. |
| `feat/uno` · UNO | `uno/scene/scene.ts` → `figures.ts/castFigure` ergänzt eigene angewinkelte Sitzbeine. `back` am Tisch ausblenden, Wurfarm und Blick erhalten. HUD, Pad und Results mit Platzporträt. |
| `feat/train-heist-3d` und `feat/boxing-3d` | Separate Entwürfe. Der Bandit in `heist/Bandit.ts` benötigt `hat`, `neck` und `back` für Cowboyhut, Bandana und Beute. `boxing/Boxer.ts` ersetzt Arme durch Handschuhe und ergänzt Hose und Gürtel. Enger Rumpf, kurzer Saum und kein Rückenprop. Abweichenden älteren Cast-Zugriff beim Zusammenführen prüfen. |

## 7. Vier verbindliche Meilensteine

| Meilenstein | Lieferumfang | Prüfung nach Abschluss |
|---|---|---|
| **M1** | `src/shared/mii.ts` mit Modell und Server-Validator, Starter-Set in `src/shared/miiCatalog.ts`, Protokoll und Lobby, SVG-Registry in `src/client/mii/svgParts.tsx`, `Character.tsx`, grundlegender 2D-Handy-Editor mit einem lokalen Platz in `localStorage` und Live-Sync in der TV-Lobby. | Ausschließlich `npm run typecheck` |
| **M2** | 3D-Mii-Builder und modulare Slot- und Anker-Registry in `src/client/mii/meshParts.ts`. Zentrale Anbindung an `Cast.ts` und abgeleitete Lauf- und Sitzfiguren laut Spielmatrix. `flattensHair`, Spiel-Overrides, identische Standhöhe und Pivots sowie garantiertes `dispose()` mit 0 Geometrien / 0 Texturen. | Ausschließlich `npm run typecheck` |
| **M3** | Kleiderschrank auf den Umfang aus Abschnitt 3 erweitern, einschließlich Frisuren, Outfits, Brustmustern und aller fünf Accessoire-Slots. Editor mit bis zu drei lokalen Plätzen, Hoch- und Querformat sowie `prefers-reduced-motion` fertigstellen. `docs/mii-wardrobe-guide.md` erstellen. | Ausschließlich `npm run typecheck` |
| **M4** | Disconnect und Reconnect einschließlich veralteter Verbindungen absichern. Alte und beschädigte Speicherdaten, Migration, unbekannte Item-IDs und Rückfall auf die Tierfigur behandeln. Genau eine kompakte Unit-Test-Datei mit `node:test` ergänzen. | Einmalig am Ende in der unten genannten Reihenfolge |

### Stand M2

Der Starter-Katalog hat vollständige 3D-Registrys in `src/client/mii/meshParts.ts`. Die TV-Szenen lösen den Look über den Platz im Szenen-Kit auf. Lauf- und Sitzposen nutzen die Cast-Gelenke. Rollenprofile blenden kollidierende Teile nur für die Darstellung aus. Gesicht und Motive bestehen aus Geometrie mit Vertexfarben. Der optionale GLB-Hook benötigt kein Asset.

Der Szenenabbau meldet den Speicherstand über `window.__couch3d.releases`. Sichtprüfung und Laufzeitnachweis für 0 Geometrien und 0 Texturen stehen gemäß Prüfplan noch aus.

### Stand M3

Der Kleiderschrank hat den Umfang aus Abschnitt 3, jeweils in SVG und Three.js: 4 Kopfformen, 10 Frisuren, 8 Outfits, 6 Brustmotive mit „Einfarbig“, 4 Augenformen, 3 Nasen, 4 Münder, 5 Bart-Optionen mit „Ohne“ sowie 7 Kopfbedeckungen, 5 Brillen, 4 Halsschmuckstücke, 5 Rückenteile und 3 Gesichtsschmuckstücke. Dazu kommen 12 Haar-, 6 Augen- und 13 Stofffarben.

Der Editor verwaltet bis zu drei lokale Plätze neben der Vorschau (Wechseln, Kopieren in freie Plätze, Löschen mit Rückfrage). Ein abweichender Look aus der Lobby belegt beim Öffnen einen freien Platz. Sind alle belegt, wird er nicht gespeichert. „Zufall“ nutzt abgestimmte Farbschemata, überwiegend natürliche Haarfarben und höchstens zwei Accessoires. Die Anleitung liegt in `docs/mii-wardrobe-guide.md`.

Geprüft wurde nur `npm run typecheck`. Aussehen in 2D und 3D, Editor-Layout auf den Zielgrößen und die GPU-Freigabe sind noch nicht gesichtet.

### Stand M4

Server, Lobby und Protokoll erfüllten den Vertrag aus Abschnitt 4 bereits und blieben unverändert: strenge Prüfung mit `readMii`, gebundene Verbindung, Sperre während einer Partie, Tierwahl löscht den Mii, Bots ohne Mii.

Geändert ist das Laden aus dem Gerätespeicher in `src/client/mii/wardrobe.ts`. Fehlende Angaben in einem Platz bekommen die Vorgabe, ein Accessoire ohne ID wird `"none"`. Falsche Typen, Versionen oder fremde Felder verwerfen nur diesen Platz. Als fremde Version, die unangetastet bleibt, zählt nur eine andere Versionsnummer. Ein Umschlag ohne Nummer gilt als defekt und wird ersetzt.

Eine Migration ist derzeit nicht nötig: Der Stand aus M1 nutzt denselben Umschlag, und seit M1 wurde keine Katalog-ID entfernt oder umbenannt. Deshalb gibt es noch keine Alias-Tabelle.

Geprüft wurden `npm run typecheck`, `npm run build` und `node --test tests/customAvatar.test.ts` (6 von 6 bestanden). Die unter M2 und M3 genannten Sichtprüfungen und der Nachweis der GPU-Freigabe stehen weiterhin aus.

### Stand M5

- **Feintuning.** `MiiConfig` hat das optionale Feld `tuning` mit ganzen Schritten für `eyes` (`y`, `spacing`, `scale`) sowie `brows`, `nose`, `mouth`, `eyewear` und `faceExtra` (`y`, `scale`). Grenzen stehen in `miiTuning` (`src/shared/miiCatalog.ts`). `readMii` rundet und begrenzt, Nullen entfallen, fremde Felder und falsche Typen weisen die Figur ab. Ohne Feld gilt überall 0, `v` bleibt 1. `appearance()` rechnet daraus `layout` für SVG und Three.js. Brauen und Brille folgen den Augen, Mundstücke dem Mund. Der Editor zeigt − / + in „Gesicht“ und „Accessoires“, je Bereich mit „Zurücksetzen“.
- **2D.** Kein Schatten mehr im Gesicht, Augen mit eigenem `clipPath` je Figur, Hals und Kragen in fester Ebenenfolge, dichter „3-Tage-Bart“ (ID weiterhin `stubble`).
- **3D.** Modellierter Hals, Ausschnitte und Kragen liegen auf dem Rumpf, Frisuren als geschlossene Kappe mit Strähnen, Sneaker mit Sohle und Zehenkappe, runde Hände mit Griff, abgestufter Glanz. Gelenke, Standhöhe und Hitbox sind unverändert.
- **Accessoires** weichen aus, statt zu verschwinden (Abschnitt 6). Gespeicherte Auswahl und Katalog bleiben vollständig.

Geprüft wurden `npm run typecheck`, `npm run build` und `node --test tests/customAvatar.test.ts` (11 von 11 bestanden). Danach im Browser angesehen, auf Wunsch und ohne Skript im Projekt: alle Frisuren und Outfits in 2D und 3D, die Tabs „Gesicht“ und „Accessoires“ bei 390 × 844 und die Figuren einzeln in den Posen der 3D-Spiele. Quizduell und Reaktionsduell liefen als vollständige Szene und meldeten nach dem Abbau 0 Geometrien und 0 Texturen. Ganze Partien, die übrigen vollständigen Szenen und echte Handys sind nicht geprüft.

### Stand M6

- **Slot `belt`.** `accessories.belt` ist `"none"` oder ein Stück mit optionaler Farbe. `readMii` prüft es wie jeden Slot. Fehlt das Feld in älteren Ständen, gilt `"none"`, `v` bleibt 1. Erster Eintrag ist `classicBelt` („Ledergürtel“).
- **Lage.** Der Gürtel sitzt am Übergang vom Oberteil zur Hose, Höhe und Weite folgen Outfit und Körperbau. In 2D erscheint er nur in der Ganzkörperfigur. Verdecken Schwimmreifen, Schoß, Tisch oder Pult die Hüfte (Bumper Balls, Quizduell, Schätzspiel, Liar’s Bar, Kniffel, Casino, Reaktionsduell), rückt er in 3D nach oben.
- **Neue Stücke.** Outfit `ribbedTank` („Feinripp-Tanktop“), Hut `durag`, Halsschmuck `dogCollar` („Hundechoker“) und Frisur `cornrows` („Braids“). Die ID `braids` bleibt bei den bestehenden „Zöpfen“.
- **Textur.** Die Rippen des Tanktops sind die einzige Textur der Miis. `k.print` hält sie einmal je Kit, `k.dispose()` gibt sie mit frei.

Geprüft wurde nur `npm run typecheck`. Aussehen in 2D und 3D, Lage in den Spielen und die GPU-Freigabe sind für diese Stücke noch nicht gesichtet, Tests und Build liefen noch nicht.

### Verbindliche Prüfregeln

Die einzige neue Testdatei ist `tests/customAvatar.test.ts`. Kurze, deterministische Fälle decken gültige Konfigurationen, Größen- und Typgrenzen, ungültige Slots und Farben, alte Speicherstände, defektes JSON, Tier-Fallback und unveränderte Auswahl nach Rollen-Overrides ab. Bestehende zentrale Tests wie `tests/leave.test.ts` und `tests/bots.test.ts` nur ändern, wenn Typänderungen das zwingend erfordern.

Kein Headless-Browser-Skript (`scripts/*-browser.mjs`), keine Simulationen, keine Fuzz-Tests, kein Vitest, keine vollständige Testsuite und keine weiteren Prüfläufe. Die Darstellungs- und Ressourcenanforderungen in den Abschnitten 2, 5 und 6 sind Abnahmekriterien. Der Typecheck allein weist weder die visuelle Qualität noch die GPU-Freigabe zur Laufzeit nach.

Am Ende von M4 gilt einmalig diese Reihenfolge.

1. `npm run typecheck`
2. `npm run build`
3. `node --test tests/customAvatar.test.ts` und nur falls nötig die tatsächlich angepassten zentralen Testdateien im selben gezielten Aufruf ergänzen.

### Stand M7

- Sieben weitere Frisuren: Wellen, lange Locken, Wellenbob, Pony, Dutt, Space Buns und Pixie, in SVG und 3D.
- `streaks: true` legt blonde Strähnen über jede Haarfarbe; ohne Strähnen fehlt das Feld, alte Stände bleiben unverändert gültig.
  In SVG übernimmt das ein Muster, in 3D die Vertexfarben der Haargruppe. Auf blondem und platinblondem Haar weicht der Strähnenton ab (`streakTone`).
