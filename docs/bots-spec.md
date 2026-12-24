# Lobby-Bots – technische Spec

Bots füllen freie Plätze, damit sich jedes Spiel mit einem Handy oder nur am Fernseher bis zum Endstand
durchspielen lässt. Sie sollen den Spielfluss sichern, nicht gut spielen. Stand: M1 bis M4 umgesetzt.

**Leitplanken**

- Keine Spiel-Engine wird umgebaut. Alles Neue liegt in `lobby.ts`, `src/server/bots/`, `protocol.ts` und im Client.
- Ein Bot sieht nur `view(seat)` seines Platzes, in vier Spielen zusätzlich das Fernsehbild (1.4), und handelt nur über denselben Dispatch wie ein Handy.
- Bots sind nie Host. Was heute ein Klick am Fernseher ist, bleibt einer (Liste in 1.3).

---

## 1. Inventar und Bot-Verhalten

`gameCatalog.ts` kennt 15 `kind`-Werte, die sich auf 14 Felder in `View` verteilen (`quiz` und `estimate` teilen sich
`quiz`). Adapter hängen am View-Feld.

Zwei Betriebsarten: **Zug** (Aktion nach Denkzeit, ausgelöst durch neue Ansichten) und **Takt** (festes Intervall).

### 1.1 Zug-Spiele

| `kind` → Feld | Event | Verhalten | M |
|---|---|---|---|
| `duel` → `duel` | `press` | Drückt in `go` nach der Denkzeit. In etwa 5 % der Runden Frühstart in `waiting`, damit auch dieser Pfad vorkommt. | 1 |
| `quiz` → `quiz` | `answer` | Zufällige gültige Option, einmal je Runde. Die Lösung steht vor `reveal` nicht in der Ansicht. | 1 |
| `estimate` → `quiz` | `answer` | „In welchem Jahr …“: 1900–2020, sonst eine ganze Zahl, logarithmisch verteilt zwischen 10 und 500 000. | 1 |
| `scale-guess` → `scale` | `scale` | In `guess` ein `lock` mit `s` zwischen 0,1 und 0,9, am häufigsten nahe 0,5. Keine Entwürfe. | 1 |
| `cah` → `cah` | `cah` | `select`: `black.pick` verschiedene Karten aus `me.hand`. Als Zar: `reveal` mit Lesezeit, dann zufällige Kür. Demokratie: Stimme für eine Einreichung außer `me.own`. `result` läuft nach 10 s von selbst weiter; nur bei „Schnell“ drückt der Bot-Zar `next`. | 1 |
| `kniffel` → `kniffel` | `kniffel` | Würfeln, häufigste Augenzahl halten, bis zu dreimal werfen, dann `bestOption` bzw. `bestClassic` auf `options` aus der eigenen Ansicht. Bei Fixwert-Treffern sofort eintragen. | 2 |
| `tavern` → `tavern` | `tavern` | Richtet sich nur nach `me.legal`. Nutzt die reinen Funktionen aus `tavern/autopilot.ts` mit Daten aus `me` und dem Tisch. Zusätzlich in Liar's Deck etwa 20 % freiwilliges „Lügner!“, in Liar's Dice selten `spotOn` und in Liar's Poker gelegentlich `raise`, `fold`, `coward` oder `swap`, sonst käme das nie vor. `trigger` und `aim` immer bedienen. | 2 |
| `casino` → `casino` | `casino` | `bet`: ein bis zwei kleine Einsätze auf gültige Felder, dann `ready`. Unter 10 Chips `credit`, wenn erlaubt, sonst leer `ready`. Blackjack: unter 17 `hit`, sonst `stand`. Crash: `cashout` bei zufälligem Ziel zwischen 1,2× und 3×. Ohne Konto: `join`. | 2 |
| `draw` → `draw` | `draw` | `draw`: 2–4 Striche aus prozeduralen Formen (Kreis, Zickzack, Welle, Kasten), je Aktion einer, dann `done`. `bluff`: Titel aus einer Liste je Sprache; nach `rejected` einen anderen. `vote`: zufällig, nie `me.own`. | 2 |
| `bomb` → `bomb` | `defuse` | Siehe 1.4. Im Finale `hold` drücken und halten. | 2 |

### 1.2 Takt-Spiele

| `kind` → Feld | Events | Takt | Verhalten | M |
|---|---|---|---|---|
| `hunt` → `hunt` | `huntStick`, `hunt` | 150 ms | **Läufer:** kennt sich und alle Fänger; läuft per Breitensuche zu der Zielkachel, die er mit dem größten Vorsprung erreicht. **Fänger:** siehe 1.4. | 3 |
| `ghost-mansion` → `mansion` | `mansionStick`, `mansion` | 150 ms | **Geist:** Ecke wählen, zum Jäger mit dem größten Abstand zu den anderen, Kegeln ausweichen, `scare` bei `canScare`, `flicker` bei zwei Kegeln. **Jäger:** eigene Position ist bekannt; Streife durch die Räume, Lampe je nach Akku und `proximity`, bei Ohnmacht `help`. | 3 |
| `heist` → `heist` | `heist` | 900 ms | **Dieb:** Eingang wählen, `route` zur nächsten vollen Vitrine, bei `exitOpen` zum Ausgang. Der Weg wird am Server gesucht. **Sicherheit:** nur eigene Stationen aus `members`; Licht, Kamera und Wache auf `exposed` oder den jüngsten Ping, Tür gelegentlich, sonst Schwenk. | 3 |
| `ice` → `ice` | `iceStick`, `ice` | 150 ms | Siehe 1.4. Ausgeschiedene schicken ab und zu ein Emote. | 3 |
| `platformer` → `platformer` | `platformerInput` | 100 ms | Rechts halten, vor Lücken und Stufen aus `world.grid` springen, Sprung bis zum Scheitel halten. Ohne Rennen. Endet über das Ziel oder verbrauchte Leben. | 3 |

Der Stick verfällt in Hunt, Mansion und Ice nach 8 Ticks (0,4 s). 150 ms halten ihn sicher frisch.

**Absichtliche Schwächen:** Lenk- und Zielfehler, übersehene Läufer (jeder achte Takt), nur etwa jede dritte Chance auf einen
Rempler, eine halbe Sekunde Reaktionszeit der Jäger. Die Sicherheit bedient je Takt höchstens eine Station, auch wenn ihr
alle sechs gehören. Ein Dieb im Licht rennt und lässt die Vitrine stehen, bevor er gefasst wird.

**Super Mario Bros.** verlangt genau eine Person online. Es läuft also mit 0 Menschen und 1 Bot. Mit Mensch und Bot
bleibt es gesperrt, bis die Bots entfernt sind; dafür gibt es keinen Sonderfall.

### 1.3 Was am Fernseher bleibt

Bots klicken hier nicht, auch nicht bei 0 Menschen (entschieden):

- `begin` in jeder Vorphase, `open`, Tischwahl und Kassensturz im Casino, `begin` in Super Mario Bros.
- Aufdecken in „Cards Against Humanity“ im Demokratie-Modus (dort darf es laut Server nur der Host)
- `next` oder `end` nach einer Rotationsrunde (Einbruch, Luigi's Ghost Mansion, Mario Chase). Alle drei starten seit dem
  24.12.2026 ohne Rotation, also mit einer einzelnen Runde und ohne diesen Schritt.

### 1.4 Vier Spiele, in denen das Handy weniger weiß als die Couch

Diese Spiele legen einen Teil der Information absichtlich nur auf den Fernseher. Ein Bot mit reiner `view(seat)`
sieht deshalb weniger als ein Mensch auf der Couch:

| Spiel | Fehlt in `view(seat)` | Nur eigene Ansicht | Mit Fernsehbild (`view(0)`) |
|---|---|---|---|
| Bombe | Regeln, fremde Plaketten | Rät. Zünder 1 gelingt zu zweit in 22 %, zu fünft in unter 1 % der Partien, das Finale nie (3 000 simulierte Partien je Teamgröße, ohne Zeitlimit). | Löst nach 4–10 s mit `answer()` aus `bombGen.ts`, etwa 4 % Fehlgriffe |
| Eisscholle | Alle Positionen, auch die eigene | Kleine Zufallsbewegungen; an der Kante (`edge`) Gegenrichtung zum letzten Stick. Die Runde endet durch das Schmelzen. | Bleibt innerhalb der künftigen Kante, rammt den nächsten Gegner nach außen, weicht Pfeilern aus |
| Mario Chase, Fänger | Eigene Position und Blickrichtung | „Heiß/kalt“ über `self.meters`: geradeaus, solange die Zahl sinkt, sonst drehen | Läuft zum sichtbaren Läufer, sonst zum letzten Sichtkontakt oder zur gemeldeten Zone; springt bei kurzem Abstand |
| Luigi's Ghost Mansion, Jäger | Packs, Mitjäger, sichtbarer Geist | Streife wie in 1.2, spielbar | Holt Packs, hilft Ohnmächtigen, leuchtet den Geist an |

`view(0)` ist ebenfalls eine fertige Projektion und enthält nur, was für alle im Raum auf dem Fernseher steht. `#secret`
bleibt in beiden Fällen unerreichbar.

**Entschieden: Genau diese vier Adapter erhalten zusätzlich `ctx.screen`**, alle anderen nur die eigene Ansicht. Bei der Bombe gehören dazu auch die Plaketten der Mitspieler (`ctx.spoken`), aus den
Ansichten ihrer Plätze: Am Tisch sagt man sie laut.

**Unabhängig davon nötig:** Regeln verweisen auf fremde Plaketten, und die Plakette eines Bots kann ihm niemand vom Handy
ablesen. `lobby.ts` ergänzt deshalb in der Host-Ansicht `bomb.open` um die Plaketten der Bots. Der Fernseher zeichnete
diese Liste schon für getrennte Spieler; die Plakette eines Bots steht dort jetzt klein in seiner Regelzeile, weil bis zu
sieben große Karten nicht auf den Bildschirm passen. `bomb.ts` bleibt unverändert.

---

## 2. Architektur

### 2.1 Bots als Mitglieder

```ts
type Session = {
  character: number; room: Room; seat: number; name: string;
  connection?: Connection;
  bot?: true;            // kein Token, kein Eintrag in `sessions`
};
const present = (m?: Session) => !!m && (!!m.bot || !!m.connection);
```

- `present()` ersetzt in `lobby.ts` jede Prüfung auf `connection`, die „online“ meint: `online` in `view()`, die
  Teilnehmerauswahl in `start` und die zwölf `(seat) => !!room.members[seat]?.connection`-Callbacks. Damit
  greifen Mindestzahlen, Pausen und Schonfristen ohne Sonderfall.
- `member.connection?.emit(…)` in `update()` bleibt. Für Bots wird dort nichts berechnet oder gesendet.
- **Name:** zufällig und im Raum eindeutig aus einem festen Vorrat wie „Robo-Mia“, höchstens 8 Zeichen, weil
  die Regeltexte der Bombe mit Namen dieser Länge geprüft sind. Der Vorsatz macht Bots auch auf
  3D-Schildern kenntlich, wo kein Badge hinpasst.
- **Figur:** erste freie aus `characters`. Die Platzfarbe folgt wie immer aus `seat`.

### 2.2 Plätze

Invariante bleibt: `seat` = Index in `members`, 0 = Host. Neu ist eine Sortierregel, die eine einzige Funktion herstellt:

```ts
// Nur ohne laufendes Spiel: Host, dann Menschen, dann Bots; danach seat = Index.
function arrange(room: Room) {
  if (current(room)) return;
  const [host, ...rest] = room.members;
  room.members = [host, ...rest.filter((m) => !m.bot), ...rest.filter((m) => m.bot)];
  room.members.forEach((m, i) => (m.seat = i));
}
```

- **Aufruf:** nach `+ Bot`, `− Bot`, Beitritt sowie Rückkehr in die Lobby (`leave`, `start(…, "lobby")`, „Zurück“ aus
  einer Vorphase).
- **Warum das sicher ist:** Ohne Spiel hält kein Objekt am Server Platznummern. Sockets lesen `active.seat` bei jedem
  Event aus derselben Sitzung, Clients aus jeder neuen Ansicht.
- **Folge:** Einen Bot zu entfernen verschiebt nie einen Menschen; Platz und Farbe bleiben. Außerdem landen Menschen bei
  Obergrenzen (`slice(0, max)` in Hunt, Heist, Mansion, Kneipe, Kniffel) vor den Bots.
- **Ausnahme:** Wer während einer Partie beitritt, kommt ans Ende und rückt erst in der Lobby vor die Bots. Bei
  einer direkten Revanche wird nicht umsortiert, weil Einstellungen der Vorpartie Platznummern enthalten.
- **Ein Spiel läuft** bis zur Rückkehr in die Lobby, der Endstand zählt also dazu. Solange sind `+ Bot` und `− Bot` gesperrt.
- **Voller Raum:** Bots zählen zum Limit von acht. Ein Beitritt verdrängt keinen Bot, der Host macht selbst Platz.

`current(room)` liefert `{ field, id, phase }` und ersetzt die `??`-Ketten in `start` und `leave`.

### 2.3 Gemeinsamer Dispatch

Die Spieler-Handler liegen heute direkt in `io.on("connection")`. Ihr Rumpf wandert unverändert in eine Funktion:

```ts
const gameEvents = ["press", "answer", "defuse", …] as const; // alle 17 Spiel-Events, in bots/types.ts
type GameEvent = (typeof gameEvents)[number];
type GameAction = { [K in GameEvent]: [event: K, ...args: Parameters<ClientEvents[K]>] }[GameEvent];

function dispatch(who: Session, action: GameAction): void
```

- **Socket:** eine Schleife über `gameEvents`; `if (active?.connection === socket) dispatch(active, [event, ...args])`
- **Bot:** `dispatch(bot, action)`

`start`, `leave`, `character`, `platformer` und `bot` gehören nicht dazu, ein Bot kann sie also schon laut Typ nicht
senden. Die Engines prüfen ID, Schritt, Phase und Platz wie bisher.

### 2.4 `BotManager` (`src/server/bots/manager.ts`)

Einer je Raum, angelegt mit dem ersten Bot. Er kennt weder `Room` noch Spielinstanzen, nur diese Schnittstelle:

```ts
type BotPort = {
  game(): { field: GameField; id: string; phase: string } | undefined;
  seats(): number[];                              // Plätze der Bots
  view(seat: number): View;                       // nur für Bot-Plätze, sonst Fehler
  screen(): View;                                 // view(0), nur für die Spiele aus 1.4 abgefragt
  spoken(): ReadonlyMap<number, Badge>;           // Plaketten der Bombe, nur dort abgefragt
  act(seat: number, action: GameAction): void;    // = dispatch
  tv(): boolean;                                  // Fernseher verbunden
};
class BotManager {
  pace: BotPace;
  constructor(port: BotPort, options?: { rng?: Rng; adapters?: BotAdapters }); // Optionen nur für Tests
  sync(): void;            // am Ende von update(room)
  dispose(): void;
  readonly timers: number; // laufende Timer, für den Leck-Test
}
```

**Ablauf von `sync()`**

1. Andere Spiel-ID als zuletzt: alle Timer löschen, Gedächtnis neu anlegen. Damit ist jede Revanche sauber.
2. Kein Spiel, `phase === "finished"`, Fernseher getrennt oder keine Bots: Timer löschen, fertig.
3. Zug-Spiel: je Bot `cue(ctx)` auf frischer Ansicht. Neuer Schlüssel startet einen Timer, gleicher Schlüssel
   lässt ihn laufen, kein Schlüssel löscht ihn.
4. Takt-Spiel: nur sicherstellen, dass das eine Intervall des Raums läuft. Keine Ansicht, also keine Mehrarbeit je
   20-Hz-Update. Ein Takt berechnet je Bot seine Ansicht und höchstens einmal das Fernsehbild für alle.

**Regeln**

- `sync()` handelt nie selbst. Engines rufen `notify()` mitten in Zustandswechseln auf; eine Aktion von dort
  würde sie verschachteln. Gehandelt wird nur aus Timern.
- Beim Auslösen holt der Manager die Ansicht neu und fragt `act(ctx)`. Danach läuft `sync()` noch einmal, weil
  manche Aktionen (Striche in Drawful) kein `notify()` auslösen.
- Wurde eine Aktion verworfen, bleibt der Schlüssel fällig und der Bot versucht es nach neuer Denkzeit wieder.
- Adapteraufrufe stehen in `try/catch`. Eine Ausnahme in einem Timer würde sonst den ganzen Server beenden. Der betroffene
  Bot ruht dann bis zum nächsten Spiel, gemeldet wird einmal mit `console.error`.

### 2.5 `BotAdapter`

```ts
type Ctx<G, M> = {
  game: G;            // view(seat)[field], die eigene Projektion
  seat: number;
  memory: M;          // je Bot und Partie
  rng: Rng;           // aus tavern/rng.ts, im Test mit Seed
  pace: BotPace;
  screen?: G;         // nur für die Spiele aus 1.4, erst beim Zugriff berechnet
  spoken?: ReadonlyMap<number, Badge>; // nur Bombe
};
type Cue = { key: string; delay: "tap" | "think" | "read" | "solve" | number }; // Zahl = feste ms (Crash-Ausstieg)

type TurnAdapter<G, M = undefined> = {
  memory(): M;
  cue(ctx: Ctx<G, M>): Cue | undefined;           // rein: Ist etwas zu tun?
  act(ctx: Ctx<G, M>): GameAction | undefined;
};
type LiveAdapter<G, M = undefined> = {
  every: number; memory(): M;                     // `every` in ms unterscheidet die beiden Arten
  act(ctx: Ctx<G, M>): readonly GameAction[];     // z. B. Stick plus Sprung
};
```

`registry.ts` führt `Partial<Record<GameField, …>>`. Fehlt ein Eintrag, gilt `idle`, ein Adapter ohne Aktionen: Ein neues
Spiel startet also, seine Bots tun nur nichts.

**Tempo**

| Klasse | Normal | Schnell | Beispiel |
|---|---|---|---|
| `tap` | 150–400 ms | 60–120 ms | Würfel halten, nächster Strich |
| `think` | 400–1 500 ms | 100–300 ms | Karte, Antwort, Einsatz |
| `read` | 2 500–4 000 ms | 400–700 ms | Bot-Zar deckt auf |
| `solve` | 4 000–10 000 ms | 1 000–2 000 ms | Modul der Bombe |

„Schnell“ verkürzt nur die Denkzeit der Bots. Animationen und Fristen der Spiele bleiben, ebenso der Takt aus 1.2.

### 2.6 Lebenszyklus der Timer

Alle Timer laufen mit `.unref()`. Der Manager hält höchstens einen Timer je Bot (Zug) oder ein Intervall je Raum (Takt).

| Ereignis | Wirkung |
|---|---|
| `phase: "finished"` | `sync()` löscht alle Timer |
| `leave(id)`, zurück zur Lobby | `update(room)` → `sync()` ohne Spiel → gelöscht |
| Revanche | Neue ID → gelöscht, Gedächtnis neu |
| Fernseher getrennt | Bots ruhen; beim Wiederverbinden ruft `enter` ohnehin `update(room)` auf |
| Bot entfernt | Geht nur ohne laufendes Spiel, dann läuft ohnehin kein Timer |
| Server schließt | `server.once("close")` → `dispose()` für alle Räume |

Räume werden heute nie aufgeräumt. Kommt das später dazu, gehört `room.bots?.dispose()` hinein.

### 2.7 Dateien

```
src/server/bots/
  manager.ts    BotPort, BotManager, Tempo
  types.ts      Ctx, Cue, Adapter, GameAction
  registry.ts   Feld → Adapter, sonst idle
  names.ts      Namensvorrat
  nav.ts        Breitensuche auf Rasterkarten mit Cache je Karte und Ziel (M3)
  games/<feld>.ts
```

`tests/hunt-bots.ts` und `tests/mansion-bots.ts` sind Vorlagen, aber kein Import: Sie lesen teils direkt aus der Instanz
oder aus der Host-Ansicht.

---

## 3. Protokoll und Oberfläche

### 3.1 `protocol.ts`

```ts
export type BotPace = "normal" | "fast";
export type BotCommand =
  | { type: "add" }
  | { type: "remove"; name?: string }   // ohne Name: der letzte Bot
  | { type: "pace"; pace: BotPace };

// ClientEvents
bot: (cmd: BotCommand) => void;         // nur Host; add/remove nur ohne laufendes Spiel

// Player:     bot?: true
// View:       bots?: number[]          // Plätze der Bots, für Badges in den Spielen
// Host-View:  botPace?: BotPace        // fehlt, wenn Bots abgeschaltet sind
```

- Entfernt wird nach Name, nicht nach Platz: Plätze rücken nach, ein Doppelklick träfe sonst den nächsten Bot. Der
  Server sucht nur unter `bot`-Mitgliedern, ein gleichnamiger Mensch ist also sicher.
- Ohne Bots fehlen `bot` und `bots` ganz. Die exakten Vergleiche in `tests/lobby.test.ts` bleiben gültig.

### 3.2 Host-Lobby

Unter der Liste „Deine Runde“ steht eine Zeile, Schaltflächen mindestens 48 px hoch:

```
[ − Bot ]  [ + Bot ]      Tempo: [ Normal | Schnell ]
```

- `+ Bot` ist bei 8 / 8 gesperrt, `− Bot` ohne Bots, beide bei `!available`. „Tempo“ erscheint ab dem ersten Bot.
- Jede Bot-Zeile hat rechts ein `×` („Robo-Mia entfernen“) und statt „Online“ das Badge.
- Leere Couch: Zusatz „Oder teste allein mit Bots.“ Super Mario Bros. zeigt mit Mensch und Bots „Erst Bots entfernen“.
- `onlineCount` enthält Bots, „Startbar“ und Zufallsspiel stimmen also ohne Änderung an `gameCatalog.ts`.

### 3.3 `BOT`-Badge

Eine Komponente `<BotTag seat={…} />` (`src/client/BotTag.tsx`) liest die Plätze aus einem React-Context, den `App` aus
`view.bots` füllt. Sie ist klein, in Großbuchstaben, umrandet, ohne Signalfarbe und hat `aria-label="Bot"`. Sie steht neben Namen in
Lobby, Ranglisten und Endständen; jedes Spiel bekommt sie im selben Meilenstein wie seinen Adapter. 3D-Schilder
und Canvas-Texte verlassen sich auf den Namen „Robo-…“.

### 3.4 Sichtbarkeit

Entschieden: immer verfügbar. `BOTS=off` blendet die Zeile aus und lässt den Server `bot` ignorieren.
`index.ts` liest die Variable und reicht sie als optionalen dritten Parameter an `attachLobby`.

---

## 4. Meilensteine

### M1 – Kern und einfache Spiele (umgesetzt, nur Typecheck gelaufen)
- `lobby.ts`: `present`, `current`, `arrange`, `dispatch`, Event `bot`; `BotManager`, `registry` mit `idle`
- Host-Lobby-Zeile, `BotTag`, `BOTS=off`
- Adapter: `duel`, `quiz` (beide Modi), `scale`, `cah`
- **Fertig, wenn** alle vier Spiele mit 0 oder 1 Handy bis `finished` laufen. **Prüfung:** `npm run typecheck`

### M2 – Tisch, Bluff, Koop (umgesetzt, nur Typecheck gelaufen)
- Adapter: `kniffel`, `tavern` (alle Varianten aus `playable`), `casino` (vier Tische), `draw`, `bomb`
- Bot-Plaketten in `bomb.open` der Host-Ansicht, `ctx.screen` und `ctx.spoken`
- **Prüfung:** `npm run typecheck`

### M3 – Echtzeit (umgesetzt, nur Typecheck gelaufen)
- Takt-Modus im Manager, `nav.ts`; Adapter: `hunt`, `mansion`, `heist`, `ice`, `platformer`
- Ein Intervall je Raum, Wegfelder im Cache, keine Ansichten in `sync()`
- **Prüfung:** `npm run typecheck`

### M4 – Randfälle und Tests (umgesetzt, 29 Tests bestanden)
- Durchgehen: Revanche, `leave` in jeder Phase, 0 Menschen, Mensch trennt sich als Zar oder am Zug, Fernseher weg und
  zurück, Beitritt während der Partie, fehlerhafter Adapter
- `tests/bots.test.ts`, README (Bedienung, `BOTS`, ausgeführte Prüfungen), `CLAUDE.md` (Architektur und Checkliste „Neues Minispiel“)
- **Prüfung, einmalig:** `npm run typecheck`, `npm run build`, `node --test tests/bots.test.ts`; `tests/lobby.test.ts` und
  `tests/leave.test.ts`, falls angepasst

### Tests: genau eine Datei, `node:test`

1. Lobby über Sockets: hinzufügen bis 8, entfernen nach Name und vom Ende; Plätze lückenlos, Menschen vor Bots, Platz des
   Menschen unverändert; Handys und laufende Partien werden abgewiesen
2. Start mit 1 Mensch + Bots und mit 0 Menschen + Bots
3. Je ein Durchlauf jedes Spiels bis zum Endstand mit `t.mock.timers`, dazu alle Varianten der Kneipe und beide Kniffel-Modi (geplant waren nur
   `duel`, `cah` und `ice`; alle zusammen dauern unter einer Sekunde). Das Casino endet mit `summary`, eine Phase `finished` hat es nicht
4. Revanche: neue ID, Bots spielen weiter, kein Timer der alten Partie
5. `leave` mitten im Spiel und Entfernen des letzten Bots: `manager.timers === 0`
6. Sicht: `port.view` wird nur mit Bot-Plätzen aufgerufen, jeder Adapter erhält genau die Ansicht seines Platzes; mit
   `screen` nur für die vier Spiele aus 1.4
7. Unbekanntes Feld und werfender Adapter: kein Absturz

Kein Browser-Skript, keine Massensimulation.

### Risiken

- Die Durchläufe zeigen, dass jede Partie endet, nicht wie gut die Bots spielen. Ein kurzer Handtest am Fernseher lohnt sich weiterhin.
- M1 verschiebt die Handler aller Spiele. Die Tests aus M4 decken nur einen Teil davon ab. Die nach
  `AGENTS.md` vorgesehene volle Suite (`npm test`) sollte deshalb vor dem Merge einmal laufen.

---

## 5. Entscheidungen

1. **Fernsehbild für Bots:** ja, nur in Bombe, Eisscholle, Mario Chase und Luigi's Ghost Mansion (1.4), nie geheime Daten.
2. **Sichtbarkeit:** Bots sind immer in der Lobby verfügbar, abschaltbar mit `BOTS=off`.
3. **Host-Schritte (1.3):** bleiben am Fernseher, auch bei 0 Handys.
