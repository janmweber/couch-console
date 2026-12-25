# Spec: „Bumper Balls“ – rammen, schlittern, nicht baden gehen

Stand: 25.12.2026 · Status: freigegeben, M1 bis M4 umgesetzt (Regeln und Ausfälle getestet, Proberunde mit Bild, Ton und Handys steht aus) · intern `kind: "ice"`, Raumfeld `room.ice`

Alle stehen gleichzeitig auf einer runden Eisscholle, die Ring für Ring abbricht. Gesteuert wird mit Stick und Ramm-Dash am Handy,
gespielt wird auf dem gemeinsamen 3D-Bild am TV. Wer zuletzt auf dem Eis steht, gewinnt die Runde. 2–8 Personen, 1, 3 oder 5 Runden.
Festlegungen, die der Auftrag offen ließ, sind mit **[Annahme]** markiert und mit der Freigabe bestätigt; **[entschieden]** steht an den drei beantworteten Fragen.

## 1. Regelwerk, Physik und State-Machine

### 1.1 Setup (TV)

| Option | Werte | Standard |
|---|---|---|
| Runden | 1 / 3 / 5 | 1 |
| Runden-Modifikatoren (am Server einzeln schaltbar, am TV seit dem 24.12.2026 ohne Schalter) | Eisberg-Bumper, Spiegelglatt, Polarwind, Schwergewicht-Kristall | alle an |

- Im Setup zählen alle verbundenen Handys, auch wer erst jetzt beitritt. „Los geht’s“ braucht mindestens zwei und legt die Teilnehmer fest.
- Spätere Beitritte schauen zu: „Du bist bei der nächsten Partie dabei.“
- Eine Revanche übernimmt Rundenzahl und Modifikatoren. Nach einer Partie mit nur einer Runde heißt der Knopf „Nochmal“: `lobby.ts` startet die neue Partie
  sofort mit `begin`, ohne Setup. Andere Einstellungen gibt es dann über „Zur Spielauswahl“.

### 1.2 Ablauf

```text
setup ─begin─▶ roundIntro ─▶ play ─höchstens 1 auf dem Eis─▶ roundEnd ─┬─ letzte Runde ─▶ finished
                   ▲                                                   │
                   └───────────────── nächste Runde ───────────────────┘
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `roundIntro` | 2,5 s, mit Modifikator 4 s **[Annahme]** | Startaufstellung, ggf. Modifikator-Karte, `3-2-1`. Sticks dürfen schon gehalten werden, bewegen aber nichts. |
| `play` | höchstens 48 s (2–4 Spieler) bzw. 56 s (5–8) | Kampf. „LOS!“ steht die ersten 0,6 s im Bild. |
| `roundEnd` | 3,5 s | Punktezuwachs, wer wen versenkt hat, dann automatisch weiter. Entfällt bei nur einer Runde. |
| `finished` | offen | Endstand, Spaß-Titel, „Revanche“, „Zur Spielauswahl“. Bei nur einer Runde auch, wer wen versenkt hat, und „Nochmal“ statt „Revanche“. |

Eine Runde dauert damit höchstens rund eine Minute, fünf dauern höchstens rund 5½. Der Zeitplan der Scholle erzwingt ein Ende, auch wenn sich niemand bewegt.

**Start:** Alle stehen gleichmäßig verteilt auf einem Kreis bei 60 % des Schollenradius und blicken zur Mitte. Die Plätze werden je Runde neu gelost.

### 1.3 Physik-Modell

Kreise auf der XZ-Ebene, Einheit Meter. +x ist rechts, +z zeigt zur Kamera; Stick nach oben heißt am TV nach hinten (−z). Fester Takt von 50 ms
(20 Hz) mit **4 Teilschritten zu 12,5 ms**. Bei zwei Figuren mit Höchsttempo sind das 0,33 m Annäherung je Teilschritt bei 1,1 m Abstand der Mittelpunkte: Niemand tunnelt.

Je Teilschritt `h`:

```text
v = (v + a · stick · h) · e^(−k·h)      p = p + v · h
```

| Konstante | Normal | Spiegelglatt |
|---|---|---|
| Beschleunigung `a` | 9 m/s² | 5 m/s² |
| Reibung `k` | 1,8 /s | 1,0 /s |
| Höchsttempo aus eigener Kraft | ≈ 4,9 m/s | ≈ 4,9 m/s |
| Ausrollen aus Volltempo | 2,7 m | 4,9 m |
| Bremsweg mit vollem Gegenlenken | 0,8 m | 1,5 m |

Weitere Werte: Körperradius 0,55 m, Masse 1, absolute Obergrenze 13 m/s. Totzone 0,12. Der Blick folgt dem Stick, ohne Stick bleibt er stehen.

**Ramm-Dash**

- Richtung ist der Stick, ohne Stick der Blick. Das Tempo ist 5 Ticks (0,25 s) lang fest 9 m/s, Lenken ist so lange aus.
- Verfehlt der Dash, geht es mit 6,3 m/s weiter: insgesamt rund 5,7 m ohne und 3,5 m mit sofortigem Gegenlenken. Auf der kleinen Scholle ist das ein echtes Risiko.
- Die Abklingzeit beträgt 50 Ticks (2,5 s) ab Dash-Beginn. Ein Druck kurz davor gilt noch 3 Ticks lang als Wunsch, danach verfällt er. **[Annahme]**
- Der Dash ist auch im Taumeln an der Kante erlaubt und damit eine Rettung.

**Kollision** zweier Kreise, `n` zeigt von A nach B, `vn = (vA − vB) · n`:

```text
j  = (1 + e) · vn / (1/mA + 1/mB)       nur bei vn > 0; e = 0,9, unter 0,8 m/s Annäherung e = 0
vB += n · j/mB · (A im Dash ? 1,35 : 1)
vA −= n · j/mA · (B im Dash ? 1,35 : 1)
```

Überlappung wird nach Masse aufgeteilt getrennt, Paare laufen immer in Platz-Reihenfolge. Ein Treffer beendet den Dash sofort.

| Treffer auf eine stehende Figur | Tempo des Opfers | Weg ohne Reaktion | mit Gegenlenken nach 0,25 s |
|---|---|---|---|
| Rempler mit Volltempo | 4,7 m/s | 2,6 m | 1,3 m |
| Dash | 11,5 m/s | 6,3 m | 3,8 m |
| Dash gegen Schwergewicht (Masse 2) | 7,7 m/s | 4,2 m | 2,3 m |

Der Angreifer bleibt bei gleicher Masse fast stehen. Treffen ist also sicher, Verfehlen gefährlich.

Die Physik ist deterministisch: Gleicher Anfangszustand und gleiche Eingaben ergeben dieselbe Runde. Zufall kommt nur über `Rng` aus
`src/server/tavern/rng.ts` und betrifft Startplätze und Modifikatoren.

### 1.4 Schrumpfende Scholle

Ringgrenzen `radii = [7,2 · 6,0 · 4,8 · 3,6 · 2,4 · 1,4]` m. Fünf bis acht Spieler beginnen bei 7,2 m, zwei bis vier bei 6,0 m.

- Alle 8 s bricht der äußere Ring. Die letzten 2,5 s davor ist er in der **Warnphase**: `crackingRadius` nennt die künftige Kante, `safeRadius` gilt bis zum Bruch unverändert.
- Ab 1,4 m bleibt die Restscholle 6 s stehen, davon wieder 2,5 s mit Warnung. Danach **schmilzt sie in 10 s stufenlos auf 0**. Ohne dieses Schmelzen könnten zwei
  Vorsichtige unbegrenzt auf der Restscholle stehen bleiben. **[Annahme]**

### 1.5 Kantensturz

- Maßgeblich ist der Mittelpunkt. Liegt er am Tick-Ende außerhalb von `safeRadius`, gilt die Figur als taumelnd (`edge`).
- Nach **4 Ticks in Folge** außerhalb (150–200 ms) fällt sie. Kommt sie vorher zurück, läuft sie normal weiter. War sie mindestens 2 Ticks draußen, zählt das als
  Kantenrettung für den Titel „Kanten-Akrobat“, höchstens einmal je Sekunde.
- Die Frist gilt auch für alle, unter denen gerade der Ring bricht.
- Wer gefallen ist, nimmt an der Physik nicht mehr teil. Flugbogen und Platscher rechnet allein der TV aus Ort und Tempo des Sturzes.

### 1.6 Wertung

| Ereignis | Punkte |
|---|---|
| Als Einziger noch auf dem Eis | **+3** |
| Die Letzten fallen im selben Tick | je **+1** |
| KO: Opfer fällt höchstens 3,0 s (60 Ticks) nach der letzten Berührung | **+1** für den, der es zuletzt berührt hat |

- Jede Kollision setzt bei **beiden** Beteiligten den jeweils anderen als letzte Berührung. Bumper, Wind und Kante ändern daran nichts.
- Ein KO zählt auch, wenn der Verursacher selbst schon im Wasser ist. Reißen sich zwei gegenseitig hinunter, bekommen beide einen. **[Annahme]**
- Wer noch taumelt, während der vorletzte fällt, hat gewonnen; der Server setzt die Figur an die Kante zurück.
- Gleichstand am Ende der Partie: geteilter Sieg, keine Stechrunde. **[entschieden]**

**Spaß-Titel** (nur bei mindestens 1, bei Gleichstand höchstens zwei Namen, sonst entfällt der Titel): „Eisbrecher“ für die meisten KOs, „Kanten-Akrobat“ für die meisten
Kantenrettungen, „Eigen-Platscher“ für die meisten Stürze ohne fremde Hilfe.

### 1.7 Runden-Modifikatoren (M2)

Runde 1 ist immer blankes Eis. Ab Runde 2 gilt genau ein aktiver Modifikator, gezogen ohne Wiederholung, bis alle dran waren. **[entschieden]**
Beginnt ein neuer Durchgang, folgt nie zweimal derselbe aufeinander, außer es ist nur einer eingeschaltet. Sind alle aus, bleibt es bei blankem Eis.

| Modifikator | Regel |
|---|---|
| **Eisberg-Bumper** | Bis 4 Spieler ein Pfeiler bei r = 3,0 m, sonst zwei gegenüberliegende bei r = 4,2 m, Radius 0,6 m, zwischen den Startplätzen (bei 5 und 7 Spielern deshalb nur fast gegenüber). Abprall mit 110 % des Aufpralltempos, mindestens 6 m/s. Beim dritten Bruch (24 s) versinken sie mit ihrem Ring. |
| **Spiegelglatt** | Werte aus 1.3. |
| **Polarwind** | Ab 5 s alle 7 s eine Böe: 1 s Ankündigung mit Richtung, dann 2,5 s lang 2,5 m/s² Schub auf alle. Dagegen anlaufen geht immer. |
| **Schwergewicht-Kristall** | Ab 4 s liegt ein Kristall auf sicherem Eis, mindestens 2 m von jeder Figur, soweit Platz ist. Aufsammeln bei 0,9 m Abstand: 6 s lang Masse 2. Der nächste kommt 8 s nach dem Aufsammeln; versinkt er mit seinem Ring, wird er sofort neu gelegt. |

### 1.8 Verbindungsabbrüche und Sonderfälle

| Fall | Verhalten |
|---|---|
| Spieler offline in `play` | Runde läuft weiter. Stick wird 0, ein Dash-Wunsch verfällt, die Figur rutscht aus und kann gerammt werden. Sie erscheint grau mit „getrennt“. |
| Zurück, Figur noch auf dem Eis | Steuert sofort weiter. **[entschieden]** |
| Zurück, Figur im Wasser oder nicht aufgestellt | „Nächste Runde bist du wieder dabei.“ Punkte bleiben erhalten. |
| Offline beim Rundenbeginn | Wird nicht aufgestellt, damit niemand geschenkte KOs bekommt. |
| Am Ende von `roundEnd` weniger als zwei online | `waiting`: Es beginnt keine neue Runde. Sie startet von selbst, sobald zwei da sind; der Host kann mit „Partie werten“ beenden. |
| TV offline | `paused` in `roundIntro`, `play` und `roundEnd`: Takt und Uhren stehen, Eingaben werden verworfen. Nach der Rückkehr in `play` geht es nach 1,5 s Vorlauf (`thaw`, 3-2-1) weiter: Auch darin stehen Takt und Fristen, der Stick darf schon liegen, Dash und Reaktionen sind noch gesperrt. |
| Stick ohne Update über 0,4 s (8 Ticks) | gilt als losgelassen, wie in Luigi's Ghost Mansion und Mario Chase |
| Host beendet | `leave(id)` in jeder Phase, `dispose()` stoppt den Takt sofort |

## 2. Protokoll, Eingaben und Dateistruktur

### 2.1 Events

```ts
ice: (id: string, round: number, cmd: IceCommand) => void;
// Stick: volatile, höchstens 20 Hz. x nach rechts, y nach unten.
iceStick: (id: string, round: number, x: number, y: number) => void;

export type IceMod = "bumper" | "glatt" | "wind" | "kristall";
export type IceSetup = { rounds: 1 | 3 | 5; mods: IceMod[] };
export type IceEmote = "jubel" | "spott" | "brrr" | "autsch";
export type IceCommand =
  | { type: "setup"; setup: IceSetup }  // Host, nur setup
  | { type: "begin" }                   // Host, nur setup
  | { type: "finish" }                  // Host, nur bei waiting
  | { type: "dash" }                    // Spieler auf dem Eis, nur play
  | { type: "emote"; emote: IceEmote }; // alle im Wasser und Zuschauer, play und roundEnd
```

- `round` ist im Setup 0. Falsche ID, Runde, Phase oder Rolle und ungültige Werte werden still ignoriert. Der Platz kommt immer aus der Sitzung.
- **Stick:** nur endliche Zahlen; der Server klemmt die Länge auf ≤ 1 und merkt sich den Tick des Eingangs.
- **Dash:** normal gesendet, nicht `volatile`. Die Abklingzeit prüft nur der Server.
- **Emote:** höchstens eins je Sekunde und Platz.
- Es gibt keine geheimen Daten, also auch keine Leak-Tests. Handys bekommen trotzdem eine schlanke Ansicht ohne Positionen, um Bandbreite zu sparen.

### 2.2 Ansicht

```ts
export type IcePhase = "setup" | "roundIntro" | "play" | "roundEnd" | "finished";

type IceBase = {
  id: string; phase: IcePhase; round: number; rounds: 1 | 3 | 5;
  paused: boolean; waiting: boolean;
  count?: number;                        // 3, 2, 1 in roundIntro und im Vorlauf nach einer Pause
  mod?: IceMod;                          // roundIntro bis roundEnd
  seats: { seat: number; name: string; character: number; online: boolean; points: number; alive: boolean }[];
  gains?: { seat: number; points: number; survived: boolean }[];  // roundEnd
  falls?: { seat: number; by?: number }[];                        // roundEnd, bei nur einer Runde auch finished: wer wen versenkt hat
  champions?: number[];                                           // finished
  awards?: { title: "eisbrecher" | "akrobat" | "platscher"; seats: number[]; value: number }[];
  setup?: IceSetup & { problem?: string };
};

export type IceBody = {
  seat: number; x: number; z: number; yaw: number;
  state: "in" | "edge" | "out";
  dash: boolean; cool: number;           // Restticks der Abklingzeit
  heavy?: number;                        // Restticks Schwergewicht
};

export type IceTvView = IceBase & {
  role: "tv"; tick: number;
  floe?: { start: number; safe: number; next?: number; crack?: number };  // next = crackingRadius, crack 0..1
  bodies: IceBody[];
  bumpers?: { x: number; z: number }[]; crystal?: { x: number; z: number };
  wind?: { x: number; z: number; blowing: boolean };
  guests: { seat: number; name: string; character: number }[];  // verbundene Zuschauer, für ihre Emotes
  events: IceEvent[];
};

export type IcePadView = IceBase & {
  role: "pad";
  me?: { state: "in" | "edge" | "out" | "absent"; cool: number; heavy?: number; hits: number }; // fehlt bei Zuschauern
  emote?: { ready: boolean };            // nur wer gerade reagieren darf
};
```

`IceEvent` hat fortlaufende `id` und `tick`; die Arten sind `dash`, `hit` (zwei Plätze, Ort, Kraft), `bump`, `save`, `crack`, `break`, `splash` (Platz, Ort,
Tempo, ggf. `by`), `gust` (mit der Ankündigung), `kristall` und `emote`. Ereignisse bleiben 1 s in der Ansicht, höchstens 24. Der TV zeigt jede `id` genau einmal; nach dem Neuladen gilt der
vorhandene Stand als schon gezeigt.

### 2.3 Takt und Datenmenge

Muster ist `src/server/mansion.ts`: `setInterval` mit 50 ms, `.unref()`, Nachholen von höchstens 5 Ticks, `step()` öffentlich für Tests. Reihenfolge je Tick:

1. Verbindungen und Pause
2. Eingaben übernehmen
3. Wind und Kristall
4. vier Teilschritte: Bewegung, Kollisionen, Bumper
5. Ring-Zeitplan
6. Kante, Sturz, KO
7. Rundenende
8. alte Ereignisse entfernen, `notify()`

- Es gibt höchstens ein `notify()` je Timer-Aufruf, auch beim Nachholen. In `play` geht jeder Tick hinaus, sonst nur bei sichtbaren Änderungen.
- Positionen und Winkel werden auf drei Nachkommastellen gerundet. Acht Figuren sind rund 0,7 kB JSON, die TV-Ansicht insgesamt rund 2 kB, also etwa 40 kB/s (geschätzt).

### 2.4 Neue Dateien

```text
src/shared/ice.ts                Typen, Konstanten, Ring-Zeitplan, Texte der Modifikatoren
src/server/ice/ice.ts            Klasse Ice: Phasen, Takt, Wertung, view(seat), carry(), dispose()
src/server/ice/physics.ts        reine Funktionen: Bewegung, Kollision, Bumper, Dash
src/client/ice/IceGame.tsx       Weiche TV/Handy, sendet Befehle
src/client/ice/Screen.tsx        TV: Setup, HUD, Rundenende, Endstand
src/client/ice/Stage.tsx         useScene-Hülle mit Canvas und 2D-Fallback, per lazy() geladen
src/client/ice/Pad.tsx           Handy: alle Ansichten
src/client/ice/Plan.tsx          2D-Fallback auf einer Canvas, Avatare als DOM darüber (M3)
src/client/ice/motion.ts         Schnappschuss-Puffer und Interpolation, ohne three
src/client/ice/sound.ts          Klänge und useIceSound (M2)
src/client/ice/ice.css           alles unter .ice
src/client/ice/scene/scene.ts    mount(): Renderer, Kamera, Licht, Schleife, dispose
src/client/ice/scene/Floe.ts     Ringe, Risse, Abbruch
src/client/ice/scene/Sea.ts      Meer, Wellenringe, Eisberge, Himmel
src/client/ice/scene/Shore.ts    Kulisse: Pinguine, Iglu, Robbe, Bojen, Treibeis, Schneefall
src/client/ice/IceArt.tsx        Zeichnungen für Vorbereitung, Endstand und Handy
src/client/ice/scene/Figures.ts  Cast-Figur mit Beinen, Positionsring, Posen
src/client/ice/scene/Fx.ts       Spritzer, Splitter, Schnee, Kamerawackeln
src/client/ice/scene/Mods.ts     Bumper, Kristall, Wind (M2)
tests/ice.test.ts
```

### 2.5 Registrierung

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.ice`, `"ice"` in `start`, Events `ice` und `iceStick` |
| `src/shared/gameCatalog.ts` | Eintrag in Kategorie `show` (Show & Tempo), 2–8 Personen, „2–7 Min.“, Tags `3D`, `Tempo`, `Rammen`, dazu `allGameKinds` |
| `src/server/lobby.ts` | Feld in `Room`; beide Zweige von `view()`; `character`-Sperre; `start`: `previous`-Kette, Aufräumen in den Zweigen `lobby` und `platformer` sowie im allgemeinen Teil, `kind`-Prüfung, eigener Zweig mit `previousIce?.carry()`; `leave`: Kette, `dispose()`, `delete`; Handler `ice` und `iceStick` mit `active?.connection === socket` |
| `src/client/main.tsx` | Routing und `gameId`-Kette |
| `src/client/music.ts` | Track `ice` und Zweig in `resolveMusic` (M2) |
| `tests/leave.test.ts` | `"ice"` in `fields`, `["ice", 2]` in `kinds` (M1) |
| `tests/music.test.ts` | `"ice"` in der Trackliste, wenige Zustände (M2) |
| `tests/catalog.test.ts` | voraussichtlich keine Änderung, die Erwartungen leiten sich aus dem Katalog ab |
| `README.md`, `CLAUDE.md` | Regeln, Architekturabsatz und nur tatsächlich ausgeführte Prüfungen (M4) |

`Ice` bekommt wie `Casino` eine Funktion, die alle Spieler im Raum liefert; so erscheinen Nachzügler im Setup ohne eigenen `sync()`-Aufruf.
„Zurück“ im Setup nutzt das Event `leave`. `GameMenu.tsx`, `settings.ts`, `Cast.ts`, `hunt/models.ts`, `three/` und `mansion/Stick.tsx` bleiben unverändert.

## 3. TV, Ton und Handy

### 3.1 Kamera

- Perspektive mit 32° Öffnung, frontal, **50° Neigung**. Die ganze Scholle passt immer ins Bild, mit Platz für das HUD rechts und das Zahnrad unten links.
- **Zoom:** Der Bildausschnitt folgt weich (rund 0,6 s) dem größeren Wert aus `safeRadius` und der äußersten Figur auf dem Eis, nie enger als 4 m. Gerechnet ist eine Figur bei
  1080p am Anfang rund 90 px hoch (7,2-m-Scholle), am Ende rund 150 px.
- **Himmel:** Bei dieser Neigung liegt der Horizont außerhalb des Bildes; der obere Bildrand blickt noch 34° nach unten. Himmel und Polarlicht sind im Kampf deshalb nur als Farbe
  und Spiegelung im Wasser zu sehen. Voll ins Bild kommen sie bei einer kurzen Kamerafahrt vor Runde 1 und im Finale (M3). Die Eisberge stehen so nah hinter der Scholle, dass sie in den oberen Bildecken sichtbar sind.

### 3.2 Szene

| Element | Umsetzung |
|---|---|
| Renderer | `ACESFilmicToneMapping`, sRGB, `startLoop` mit `maxFps: 60` und Pixelverhältnis höchstens 1,5 |
| Licht | Hemisphäre (Himmel/Wasser), warmes Hauptlicht schräg vorn, kühles Randlicht von hinten; Shadow-Map 1024 für Figuren und Pfeiler, dazu ein schwacher Schattenfleck als Decal. Mit jedem Bruch wird es dämmriger (`dusk` in `scene.ts`) |
| Scholle | Je Ring ein `InstancedMesh` aus 10–16 gleichen Segmenten, 0,7 m dick, mit Schneekante. Die Seitenfugen sind gezackt und passen nach Drehung ineinander. Der Außenrand weicht höchstens 5 cm vom Serverradius ab, damit das Bild nie über die Kante lügt. |
| Eisstruktur | zwei `CanvasTexture` (Eis, Risse), einmal erzeugt und für alle Ringe und Runden benutzt |
| Warnphase | Risse leuchten mit `crack` auf, der Ring zittert (höchstens 4 cm), eine gestrichelte Linie zeigt die künftige Kante |
| Bruch (M3) | Segmente kippen, sinken leicht ein und treiben rund 6 s davon; in M1 blendet der Ring in 0,4 s nach unten aus |
| Meer | Fläche mit Wellen im Vertex-Shader, Fresnel zur Himmelsfarbe, bis zu 8 Wellenringe für Platscher |
| Kulisse | 6–8 Low-Poly-Eisberge, zu einem Mesh zusammengefasst; Himmelskuppel mit Verlauf und zwei Polarlicht-Bändern. `Shore.ts` ergänzt sechs Schollen mit Pinguinen, die bei Treffern und Platschern hüpfen, Iglu, Robbe, Bojen, Treibeis und Schneefall. Alles liegt außerhalb der Startscholle |
| Spielfeld | Schneeflocke und Bahnen nur in zartem Blau: Rot gehört allein der Warnung |
| Ausrufe | Comic-Sterne „BONK!“ (ab 7 m/s, höchstens alle 0,55 s) und „PLATSCH!“, Konfetti beim Jubel im Endstand |

Boden, Positionsringe und Effekte tragen `toneMapped: false`, sonst verblassen die Platzfarben unter ACES. Gleiches gilt seit Mario Chase.

### 3.3 Figuren

- `candidate(kit, character, 0, true)` aus `studio/Cast.ts` liefert die Figur ohne Stuhl. Beine kommen wie in `mansion/Figures.ts` aus dem Baukasten, Maßstab 0,7 (rund 1,9 m hoch, der Kopf fast so breit wie der Stoßkreis).
- **Positionsring** auf dem Eis in der Platzfarbe `colors` aus `duel/Booths.tsx` mit dunkler Kontur, damit Gelb und Türkis auf hellem Eis lesbar bleiben. Der Ring füllt sich als
  Kreissegment, während der Dash abklingt, und ist voll, wenn er bereit ist. Dazu ein Namensschild über `three/anchors.ts`, denn zwei Personen können dieselbe Figur haben.
- **Schwimmreifen** in Platzfarbe und Weiß, außen genau so breit wie der Stoßkreis am Server. Er federt nach jedem Stoß nach.
- **Posen:** Neigung in Fahrtrichtung aus dem interpolierten Tempo, Dash mit starker Vorlage, Taumeln mit rudernden Armen (`edge`), Sturz mit Flugbogen und Platscher,
  Jubel für den Letzten. Schwergewicht: Figur 15 % größer, Kristallschimmer.

### 3.4 Interpolation auf 60 FPS

`motion.ts` sammelt die Ansichten nach `tick` und zeichnet **1,5 Ticks (75 ms) in der Vergangenheit**, linear zwischen zwei Schnappschüssen, Winkel über den kürzeren Weg.

- Der Versatz zwischen Server-Takt und lokaler Uhr kommt aus der jeweils schnellsten Ankunft der letzten 20 Ansichten. Ein einzelnes spätes Paket ruckelt dann nicht.
- Fehlt der nächste Stand, geht es höchstens einen Tick mit dem letzten Tempo weiter, danach bleibt das Bild stehen.
- Neue Runde und Neuladen leeren den Puffer; Figuren springen dann, statt über das Eis zu gleiten.
- Ein getrennter Fernseher erfährt von seiner eigenen Pause nichts. Die Anzeigezeit läuft deshalb nie mehr als einen Tick über den letzten Stand hinaus, und nach einer Lücke ab 0,5 s oder einem
  Vorlauf wird der Uhrenversatz neu gemessen.
- Ereignisse werden abgespielt, wenn die Anzeigezeit ihren `tick` erreicht. So sitzen Klang, Splitter und Bild zusammen.
- **Hitstop (M3):** Ab 7 m/s Aufprall steht nur die Anzeigezeit 60 ms still und holt danach auf. Der Server weiß davon nichts, der Rückstand wächst nie über 120 ms.

### 3.5 Lebenszyklus und Fallback

- Die Szene wird einmal je Partie gemountet und lebt über alle Runden. `Stage.tsx` lädt sie über `useScene`; der Setup-Bildschirm lädt den Chunk vor.
- Beim Verlassen: Schleife stoppen, DOM-Schilder entfernen, dann `release()` aus `three/dispose.ts`. `disposeTree` kennt nur Textur-Slots normaler Materialien. **Extra übergeben**
  werden deshalb der Baukasten, jedes `InstancedMesh`, gemeinsam genutzte Texturen und alles in Shader-Uniforms.
- Ein Rundenwechsel tauscht nur die Instanzdaten der Ringe. Er gibt nichts frei, was die nächste Runde noch braucht.
- **Ohne WebGL oder nach `webglcontextlost`** läuft das Spiel weiter. M1 zeigt HUD und Hinweistext, M3 ersetzt ihn durch `Plan.tsx`: Aufsicht auf einer 2D-Canvas (laut Auftrag zu M3, zuerst war SVG geplant) mit Scholle, Warnring, Figuren als Avatare, Dash-Ring und Modifikatoren.
- **`prefers-reduced-motion`:** kein Wackeln, kein Hitstop, kein Zittern, Kameraschnitte statt Fahrten, keine treibenden Bruchstücke, weniger Teilchen. Die Figuren bewegen sich weiter flüssig, denn das ist das Spiel. Deshalb bekommt `startLoop` hier kein `key`.

### 3.6 HUD (1280 × 720, aus 3 m lesbar)

```text
┌──────────────────────────────────────────────────────────────┐
│ Runde 2 / 5                                     ● Ada     7  │
│ POLARWIND →              3 · 2 · 1              ● Ben     4  │
│                      ╭──────────────╮           ○ Cem     3  │
│                    ╭─╯              ╰─╮           „Brrr!“    │
│                    │      Scholle     │         ● Dora    1  │
│                    ╰─╮              ╭─╯                      │
│ [⚙]                  ╰──────────────╯                        │
└──────────────────────────────────────────────────────────────┘
```

- Rechts die Punkteleiste mit Avatar, Farbe, Name und Punkten; wer im Wasser ist, erscheint gedimmt mit Wellensymbol. Emotes erscheinen 1,8 s lang als Sprechblase in der eigenen Zeile und verdecken so nie das Spielfeld. Verbundene Zuschauer haben dafür eine schmale Zeile ohne Punkte.
- Oben links Runde und Modifikator, in der Mitte nur Kurzes: Countdown, „LOS!“, „+1 KO“ am Ort des Sturzes in der Farbe des Verursachers.
- `roundEnd` zeigt die Wertung als Karte über der weiterlaufenden Szene, `finished` Podest und Titel. Unten links bleiben 72 × 72 px für das `GameMenu` frei.

### 3.7 Ton (M2, nur TV)

`sound.ts` folgt `client/draw/sound.ts`: Web Audio über `output(ctx)`, Auslöser sind nur Ereignisse und Übergänge der Host-Ansicht, still direkt nach dem Wiederverbinden (nur der Countdown des Vorlaufs ist zu hören),
`dispose()` schließt den Context beim Verlassen.

| Auslöser | Klang |
|---|---|
| Countdown, „LOS!“ | drei Pieps, ein höherer |
| `dash` | kurzes Zischen, abfallendes Rauschen |
| `hit`, `bump` | trockener Klack; Lautstärke und Tiefe folgen der Kraft, höchstens 4 je 100 ms |
| `crack` | Knirschen über die Warnphase |
| `break` | tiefer Krach mit Splittern |
| `splash` | Platscher mit Blubbern |
| `gust`, `kristall` | Windheulen, helles Glitzern |
| Rundensieg, Finale | kurze und lange Fanfare |

**Musik:** Track `ice` in `music.ts`, 124 BPM, `rushBpm` 144, klare Dur-Melodie mit glockigem Lead. `calm` in `setup`, `roundEnd` und `finished`, `normal` in `roundIntro` und `play`,
`rush`, sobald nur noch die Restscholle steht. Bei `paused` ist sie aus.

### 3.8 Handy (reines 2D)

```text
Hochformat 390 × 844                    Querformat 844 × 390
┌───────────────────────┐               ┌──────────────────────────────────────┐
│ (Avatar) Ada    7 Pkt │               │ (Avatar) Ada · Auf dem Eis     7 Pkt │
│ Auf dem Eis · Runde 2 │               ├──────────────────┬───────────────────┤
├───────────┬───────────┤               │                  │                   │
│           │           │               │   Stick-Fläche   │     RAMMEN        │
│  Stick-   │  RAMMEN   │               │                  │   (Cooldown-Ring) │
│  Fläche   │  (Ring)   │               │                  │                   │
└───────────┴───────────┘               └──────────────────┴───────────────────┘
```

- **Stick:** `mansion/Stick.tsx` wird wiederverwendet, wie es Mario Chase schon tut. Er bringt Ursprung am Daumen, Totzone 0,12, höchstens 20 Hz, Wiederholung alle 100 ms und ein sicheres (0, 0)
  beim Loslassen mit. Maße und Farben werden unter `.ice` überschrieben.
- **RAMMEN:** mindestens 140 px, füllt die rechte Hälfte. `onPointerDown` plus `onClick` mit `detail === 0`. Der Ring zeigt `me.cool` vom Server, nicht eine eigene Schätzung.
- **Status:** „Auf dem Eis“, „Kante!“, „Im Wasser“, „Nächste Runde wieder dabei“, „Fernseher getrennt“. Hintergrund in Platzfarbe, im Wasser blau gedimmt.
- **Im Wasser und als Zuschauer (M2):** Statt Stick und Dash vier große Emote-Knöpfe: „Jaaa!“, „Haha!“, „Brrr!“, „Autsch!“.
- **Vibration** über `navigator.vibrate?.` bei Dash, Treffer (`me.hits` steigt) und Sturz. iPhones unterstützen das nicht; alles ist auch sichtbar. Handys bleiben stumm.
- `touch-action: none`, `user-select: none`, kein Kontextmenü, `svh`/`dvh`, `env(safe-area-inset-*)`. Bei `!available` sind Stick und Knopf gesperrt, mit sichtbarem Hinweis.
- **Zuschauer** sehen Rundenstand, Punkteleiste und wer noch auf dem Eis ist.

## 4. Meilensteine und Tests

### 4.1 Plan

| | Inhalt | Prüfung |
|---|---|---|
| **M1** | `shared/ice.ts`, `Ice` mit allen Phasen, Physik, Dash, Schrumpfen, Kante, Wertung; Registrierung samt `leave.test.ts`; Setup mit Rundenzahl; 3D-Szene mit Scholle, Rissen, Meer, Figuren, Interpolation, HUD und `dispose()`; Handy mit Stick und Dash. TV-Pause und Offline-Rutschen in Grundform, damit nichts hängen bleibt. | `npm run typecheck` |
| **M2** | vier Modifikatoren mit 3D-Darstellung und Setup-Schaltern, Emotes, Spaß-Titel, `sound.ts`, Track `ice` samt `music.test.ts` | `npm run typecheck` |
| **M3** | Bruchstücke, Splitter, Wasserspritzer, Hitstop, Kamerawackeln, Kamerafahrt mit Himmel, `Plan.tsx`, `prefers-reduced-motion`, Hoch- und Querformat, Zuschauer; Qualitätsstufen bei zu wenig Bildern nach dem Muster in `hunt/scene.ts` | `npm run typecheck` |
| **M4** | Ausfälle vollständig nach 1.8 (`thaw`, `waiting`, „Partie werten“, graue Figuren), `tests/ice.test.ts`, README, CLAUDE.md | einmal `npm run typecheck`, `npm run build`, `node --test tests/ice.test.ts tests/leave.test.ts tests/music.test.ts tests/catalog.test.ts` |

Es gibt kein Browser-Skript, keine Massensimulation und keine Fuzz-Tests. Damit prüft kein Meilenstein das Bild am TV, die Bildrate oder das Handygefühl automatisch: **Das braucht nach M1 und M3
je eine kurze Proberunde mit echten Handys.** Die Spielwerte aus 1.3 und 1.4 sind gerechnet, nicht erspielt, und stehen deshalb alle als Konstanten in `shared/ice.ts`.

Die volle Suite `npm test` läuft laut `AGENTS.md` einmal vor dem Merge. Sie gehört nicht zu M4.

**Umsetzungsstand (24.12.2026)**

- **M1:** umgesetzt und committet.
- **M2:** umgesetzt, geprüft nur mit `npm run typecheck`. `tests/music.test.ts` ist um den Track `ice` ergänzt, aber noch nicht ausgeführt. Weder Bild noch Ton noch Spielwerte der
  Modifikatoren sind bisher in einer Partie erprobt.
- Klänge hängen an der Host-Ansicht statt an der 3D-Szene, um 75 ms (Platscher zusätzlich um die Flugzeit) versetzt. So passen sie zum Bild und laufen auch ohne WebGL.
- **M3:** umgesetzt, geprüft nur mit `npm run typecheck`. Shader, Kamerafahrten, 2D-Aufsicht und Handy-Layouts hat noch niemand im Bild gesehen; das ist die in 4.1 vorgesehene Proberunde.
  - **Bruchstücke** sind die Instanzen des gebrochenen Rings selbst, Splitter, Tropfen und Wasserkronen kommen aus festen Pools in `Fx.ts`. Während der Partie entsteht so keine neue
    Geometrie. Ein Rundenwechsel leert die Pools und setzt die Ringe zurück, freigegeben wird alles beim Verlassen (siehe 3.5).
  - **Kamerafahrt:** Vor Runde 1 richtet sie sich nach dem Countdown und endet 0,25 s vor „LOS!“, die Serverzeiten sind unverändert. Im Finale dauert sie 5,6 s, der Endstand
    erscheint nach 2,8 s. Nach dem Neuladen entfällt sie.
  - **Handy:** Im Wasser, als Zuschauer und zwischen den Runden zeigt es Runde, Modifikator, Punkteliste und die Reaktionen mit Sperrzeit.
- **M4:** umgesetzt. Bestanden: `npm run typecheck`, `npm run build` und `node --test` für `tests/ice.test.ts` (19 Tests), `tests/leave.test.ts`, `tests/catalog.test.ts` und `tests/music.test.ts`. Vor dem Merge lief einmal `npm test`: 509 Tests, keiner fehlgeschlagen.
  - **Neu:** Vorlauf nach der Fernseher-Pause, `waiting` mit „Partie werten“, entsättigte Figuren für Getrennte. Eingaben werden jeden Takt an einer Stelle gelöscht, solange Handy oder Fernseher fehlt.
  - **Behoben:** Nach einem Ausfall lief die Anzeigezeit am TV dem Server davon, das Bild ruckelte und Effekte fielen aus. Am Handy vibrierten Treffer aus der Offline-Zeit nach.
  - Die drei zentralen Tests waren schon auf dem Stand von `kind: "ice"` und blieben unverändert.
  - Kein Feintuning beauftragt, die Spielwerte sind unverändert. Bild, Ton, Bildrate und Handygefühl sind weiterhin nicht automatisch geprüft.

### 4.2 Testumfang `tests/ice.test.ts`

`node:test`, eine Datei, `Ice` mit `{ rng: seeded(…), timer: false }`, Takt über `step()`. Figuren werden für die Fälle direkt gesetzt.

1. **Bewegung:** Höchsttempo und Ausrollweg liegen im Rahmen von 1.3; zu lange Stick-Vektoren werden geklemmt, `NaN` und fremde IDs ignoriert.
2. **Kollision:** Bei gleicher Masse übernimmt das Opfer 95 % des Tempos, der Impuls bleibt ohne Dash erhalten; ein Dash trifft um 35 % härter; zwei Dashes tunneln nicht durcheinander.
3. **Dash:** 5 Ticks aktiv, die Abklingzeit ist auch durch Dauerdrücken nicht zu umgehen.
4. **Scholle:** Warnung nach 5,5 s, Bruch nach 8 s, Startgröße nach Spielerzahl; ohne jede Eingabe endet die Runde spätestens nach 48 bzw. 56 s.
5. **Kante:** 3 Ticks draußen und zurück überlebt, 4 Ticks fällt.
6. **KO:** zählt nach 60 Ticks, nicht nach 61; die letzte Berührung gewinnt; ein Sturz ohne Berührung gibt niemandem Punkte.
7. **Rundenende:** +3 für den Letzten, je +1 bei gleichzeitigem Sturz; nach der letzten Runde `finished` mit geteiltem Sieg bei Gleichstand; eine einzelne Runde geht ohne `roundEnd` in den Endstand.
8. **Modifikatoren:** Runde 1 ohne, danach keine Wiederholung, bis alle dran waren; Schwergewicht wird schwächer gestoßen.
9. **Ausfälle:** Offline-Figur rutscht aus, Rückkehr auf dem Eis und im Wasser, `waiting` unter zwei Spielern, TV-Pause friert Positionen und Uhren ein.
10. **`dispose()`:** Danach ruft nichts mehr `notify()` auf.
11. **Anzeige:** `motion.ts` ist nach einem Ausfall des Fernsehers sofort wieder im Takt und zeigt kein Ereignis doppelt.
12. **Socket-Ablauf:** Handy und Fernseher trennen sich und kehren zurück, danach beendet der Host mitten in der Runde.
