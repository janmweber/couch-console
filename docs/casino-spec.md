# Spec: „Casino“ – offener Casino-Abend auf Kredit

Stand: 23.12.2026 · Status: M1 bis M4 umgesetzt (Stand in Abschnitt 6) · intern `kind: "casino"`, Raumfeld und Ansicht `casino`, Event `casino`, CSS-Wurzel `.casino`

Alle starten mit demselben Kredit, ziehen gemeinsam von Tisch zu Tisch und dürfen bei Pleite nachlegen. Es gibt keine feste
Rundenzahl: Der Host beendet den Abend mit dem Kassensturz, und dort zählt nur der Netto-Saldo. 1–8 Personen, Spielgeld.
Der Fernseher zeigt Halle und Tische in echtem 3D mit scharfem 2D-HUD, die Handys sind flache 2D-Controller.
Eigene Festlegungen, die der Auftrag offenließ, sind mit **[Annahme]** markiert, Abweichungen stehen in Abschnitt 7.

## 1. Kredit- und Kontomodell

### 1.1 Setup

| Option | Werte | Standard |
|---|---|---|
| Startkredit | 500 / 1.000 / 2.500 | 1.000 |
| Nachkredit je Ziehung | 250 / 500 / 1.000 | 500 |
| Zinsaufschlag auf Nachkredite | 0 % / 10 % | 0 % |
| Nächste Runde automatisch | an / aus | an |

- Ein Konto bekommt, wer beim Öffnen des Casinos verbunden ist (mindestens eine Person).
- **Nachzügler** schauen zunächst zu und steigen am Handy mit „Mit 1.000 Chips einsteigen“ ein. Sie erhalten den vollen Startkredit und setzen ab der nächsten offenen Setzphase mit.
  Der Einstieg ist in Lounge und Tischphasen jederzeit möglich, je Platz einmal. Fair bleibt es, weil nur der Netto-Saldo zählt.
- **Seit dem 24.12.2026** zeigt der TV nur noch den Startkredit. Die übrigen drei Optionen gelten mit ihrem Standard, der Server nimmt sie über `setup` weiterhin an.
- „Neuer Casino-Abend“ übernimmt die vier Einstellungen, nicht die Konten.

### 1.2 Konto

| Feld | Bedeutung |
|---|---|
| `chips` | Guthaben. Ändert sich nur durch Auszahlung am Rundenende und durch Nachkredit |
| `inPlay` | in der laufenden Runde gebundener Einsatz, Teil von `chips` |
| `startingCredit` | Startkredit |
| `extraCreditTaken` | Summe aller Nachkredite **einschließlich Zins**, also der geschuldete Betrag |
| `creditCount` | Anzahl der Nachkredite |
| `totalCredit` | `startingCredit + extraCreditTaken` |
| `net` | `chips − totalCredit` |
| `roundsPlayed` | Runden mit Einsatz über 0 |
| `biggestWin` | größter Reingewinn einer einzelnen Runde (`payout − stake`) |
| `totalWagered` | Summe aller Einsätze, Verdoppeln eingeschlossen |

**Einsätze werden gebunden, nicht abgebucht.** Verfügbar ist immer `free = chips − inPlay`. Dadurch springt `net` während einer Runde nicht, und ein
Abbruch setzt nur `inPlay = 0`, ohne Rückbuchung.

```text
Setzphase endet   inPlay = Summe des Einsatzzettels
Verdoppeln        inPlay += Einsatz                      nur wenn free ≥ Einsatz
Rundenende        chips += payout − inPlay; inPlay = 0   payout enthält den Einsatz (Gleichstand: payout = inPlay)
Abbruch           inPlay = 0
Nachkredit        chips += b; extraCreditTaken += b · (100 + Zins) / 100; creditCount++
```

- **Nur ganze Chips.** Quoten stehen als Hundertstel im Code: `payout = Math.floor(stake * quote100 / 100)`. Das Haus behält Bruchteile.
- **Mindesteinsatz und Schrittweite 10** an allen Tischen. Ein Rest von 1–9 Chips bleibt stehen und zählt im Kassensturz.
- **Hauslimit** je Runde: das Zehnfache des Startkredits, Verdoppeln darf darüber hinausgehen. Es hält Beträge am TV lesbar.
- **Kontrollsumme:** Der Gewinn des Hauses ist `−Σ net`. Der Kassensturz zeigt ihn als Fußzeile „Das Haus: +1.250“ **[Annahme]**.

### 1.3 Nachkredit

- Erlaubt, wenn `chips < 10` und `inPlay = 0`, in der Lounge und in jeder Tischphase. Die Zahl der Nachkredite ist unbegrenzt.
- Bei 10 % Zins und 500 Chips wachsen `chips` um 500 und `extraCreditTaken` um 550. Der Saldo sinkt also sofort um 50.
- Ein Doppeltipp ist harmlos: Nach dem ersten Nachkredit gilt `chips ≥ 10`, der zweite wird verworfen.
- Der TV zeigt 4 s lang einen Stempel „NACHKREDIT · Ada +500“. In der Kontoleiste bleibt die Zahl der Nachkredite dauerhaft stehen.
- Wer pleite ist und keinen Nachkredit nimmt, setzt aus und behält sein Konto.

### 1.4 Kassensturz (`summary`)

- Tabelle: Rang, Avatar und Name, Endbestand, Gesamtkredit mit Aufschlüsselung („2.000 = 1.000 + 2 × 500“, mit Zins „+ Zins 100“), Netto-Saldo.
- Sortiert nach `net` absteigend. Gleicher Saldo heißt gleicher Rang (1, 1, 3), innerhalb davon nach Platznummer.
- Auszeichnungen (M2), bei Gleichstand für alle Betroffenen, ohne Runde keine:

| Titel | Bedingung |
|---|---|
| **High Roller** | höchstes `net`, erst ab zwei Konten |
| **Schuldenkönig** | höchstes `extraCreditTaken`, wenn über 0 |
| **Glückspilz** | höchstes `biggestWin`, wenn über 0 |

- „Neuer Casino-Abend“ sendet `start(id, "casino")`: neue Instanz, neue ID, frische Konten für alle, die beim Öffnen verbunden sind.
  „Zur Spielauswahl“ sendet `start(id, "lobby")`.

### 1.5 Grenzfälle

| Fall | Verhalten |
|---|---|
| Abend endet ohne Runde | Tabelle mit Saldo 0 (bzw. minus Zins), keine Auszeichnungen |
| Niemand setzt | Runde entfällt („Niemand hat gesetzt“) und zählt nirgends. Der automatische Start hält an, bis der Host weitermacht |
| Host wechselt in der Setzphase | sofort, Einsatzzettel verfallen, es war nichts gebunden |
| Host wechselt mitten in der Runde | wird vorgemerkt und nach der Auszahlung ausgeführt, bis dahin widerrufbar |
| Host bricht die Runde ab | nur solange der Ausgang offen ist (`voidable`, Abschnitt 3), alle Einsätze zurück, automatischer Start hält an |
| Host beendet das Spiel im Einstellungsmenü | `leave`: sofort zur Spielauswahl, ohne Kassensturz |
| Solo | alles spielbar, ohne High Roller |

## 2. Architektur und Tisch-Schnittstelle

### 2.1 Zustandsautomat

```text
setup ─open─▶ lounge ─table─▶ table[ bet ─▶ play ─▶ payout ─next─▶ bet … ]
                ▲                                     │
                ├──────────── exit: lounge ───────────┤
                └─ exit: summary ─▶ summary ◀─────────┘ exit: summary
summary ─ start(id,"casino") ─▶ neue Instanz       jederzeit: leave(id) ─▶ Spielauswahl
```

| Abschnitt | Endet durch |
|---|---|
| `bet` | alle Verbundenen „Bereit“ oder Zeitablauf (Roulette 40 s, Derby 30 s, Blackjack und Crash 20 s) |
| `play` | Tischmodul meldet `done` |
| `payout` | Host: nächste Runde, Tisch wechseln, Abend beenden. Sonst startet nach 10 s die nächste Runde von selbst, falls im Setup nicht abgeschaltet |

- **Automatischer Start:** Der Host kann in den 10 s jederzeit wechseln, beenden oder sofort starten. War ein Wechsel schon vorgemerkt, folgt er nach 5 s, auch bei abgeschalteter
  Automatik. Nach einer Runde ohne Einsatz und nach einem Abbruch wartet das Spiel auf den Host, damit es nicht vor leerer Couch weiterläuft.
- **Ablauf der Setzzeit:** Jetons auf dem Tisch gelten bei verbundenen Spielern auch ohne „Bereit“.
- **Schritt:** `step` steigt bei jedem Wechsel von Phase oder Abschnitt, Aktionen mit altem `step` werden verworfen. Innerhalb von `play` bleibt er gleich,
  sonst würde eine Auszahlung im Crash die gleichzeitige Auszahlung einer anderen Person entwerten. Blackjack zählt deshalb zusätzlich `turn`.
- **Takt:** ein `setInterval` mit 100 ms (`.unref()`), Fristen laufen in Spielzeit und stehen in der Pause. `dispose()` stoppt ihn.

### 2.2 Dateien

```text
src/shared/casino/types.ts       Ansicht, Aktionen, Konstanten, totalCredit, net, chipRow, payoutOf
src/shared/casino/roulette.ts    Felder, Farben, Kesselfolge, Quoten      (ebenso blackjack.ts, crash.ts, derby.ts)
src/server/casino/casino.ts      Casino: Zustandsautomat, Setzphase, Fristen, Host-Aktionen
src/server/casino/ledger.ts      Ledger: einzige Stelle, die Konten ändert; Kassensturz und Auszeichnungen
src/server/casino/view.ts        einzige Stelle für Projektionen des Kerns
src/server/casino/games/types.ts Tisch-Schnittstelle
src/server/casino/games/index.ts Registry: Record<TableKind, TableModule>
src/server/casino/games/roulette.ts, blackjack.ts, crash.ts, derby.ts
src/client/casino/CasinoGame.tsx Einstieg für TV und Handy (wie ScaleGame.tsx)
src/client/casino/Tv.tsx         Canvas, useScene, HUD-Rahmen und Fallback
src/client/casino/Setup.tsx, Lounge.tsx, Accounts.tsx, Summary.tsx   HUD-Teile
src/client/casino/Pad.tsx, util.ts, sound.ts, casino.css
src/client/casino/clock.ts       lokale Uhr, die in der Pause steht; Szene, HUD und Handy lesen nur sie
src/client/casino/tables/index.ts Registry: Record<TableKind, { Hud, Pad, Flat }>, ohne three
src/client/casino/tables/Roulette.tsx, Blackjack.tsx, Crash.tsx, Derby.tsx
src/client/casino/scene/Hall.ts  mount(): Renderer, Halle, Licht, Kamera, Tischwechsel, Aufräumen
src/client/casino/scene/stage.ts Szenen-Schnittstelle; index.ts Registry: Record<TableKind, SceneFactory>
src/client/casino/scene/Chips.ts, Guests.ts, Effects.ts, textures.ts gemeinsame 3D-Bausteine
src/client/casino/scene/labels.ts                                    HUD-Schilder an 3D-Punkten, weichen einander und `data-solid` aus
src/client/casino/scene/Roulette.ts, Blackjack.ts, Crash.ts, Derby.ts
tests/casino.test.ts             einzige neue Testdatei (M4)
```

### 2.3 Einsatzzettel

Alle Tische teilen sich eine Setzphase. Ein Zettel ist eine Liste aus Feld und Betrag, der Tisch gibt nur die erlaubten Felder vor.
Setzen, Rückgängig, Leeren, Wiederholen, Bereit, Limit und Bindung gibt es dadurch genau einmal im Kern.

- Handys senden **einzelne Jetons** (`place`), nie den ganzen Zettel. Schnelle Tipps gehen so nicht verloren, und das Handy zeigt immer den Serverstand.
- „Wiederholen“ ersetzt den Zettel durch den letzten gewerteten an diesem Tisch und ist gesperrt, wenn `free` dafür nicht reicht.
- „Bereit“ sperrt den Zettel und lässt sich zurücknehmen. „Bereit“ mit leerem Zettel heißt „Aussetzen“.

### 2.4 Tisch-Schnittstelle (Server)

```ts
// src/server/casino/games/types.ts
import type { Slip, TableKind, TableMove, TableStage, TableView } from "../../../shared/casino/types.ts";
import type { Rng } from "../../tavern/rng.ts";

export type TableCtx = {
  readonly rng: Rng;
  free(seat: number): number;                    // chips − inPlay
  raise(seat: number, amount: number): boolean;  // bindet mehr Einsatz (Verdoppeln)
  away(seat: number): number;                    // ms Spielzeit ohne Verbindung, 0 = verbunden
};

export type TableModule = {
  readonly kind: TableKind;
  readonly betMs: number;
  readonly spots: ReadonlySet<string>;
  readonly exclusive: boolean;                   // nur ein Feld je Zettel (Derby)
  open(ctx: TableCtx, previous?: TableRound): TableRound; // je Runde, zu Beginn der Setzphase
};

export interface TableRound {
  start(slips: ReadonlyMap<number, Slip>): void; // nur Zettel mit Einsatz, Beträge sind bereits gebunden
  tick(ms: number): "same" | "changed" | "done";
  act(seat: number, move: TableMove): boolean;   // true = Ansicht hat sich geändert
  readonly voidable: boolean;                    // Ausgang noch offen, Abbruch erlaubt
  payouts(): ReadonlyMap<number, number>;        // erst nach done; Betrag inklusive Einsatz, fehlend = 0
  view(seat: number, stage: TableStage): TableView; // einzige Projektion des Tisches, seat 0 = TV
}
```

Der Kern ruft `payouts()` genau einmal je Runde auf und gibt das Ergebnis an `Ledger.settle()`. Module sehen keine Konten.

**Neuen Tisch ergänzen:** (1) `TableKind`, Move- und View-Typ in `src/shared/casino/`, (2) Modul unter `games/`, (3) `Hud`, `Pad` und `Flat` unter
`tables/`, (4) Szene unter `scene/`. Vergessene Einträge meldet `npm run typecheck`, weil alle drei Registries `Record<TableKind, …>` sind. Konten, Lounge und Kassensturz bleiben unberührt.

### 2.5 Gemeinsame Typen

```ts
// src/shared/casino/types.ts
export type TableKind = "roulette" | "blackjack" | "crash" | "derby"; // M1 nur "roulette"
export type CasinoPhase = "setup" | "lounge" | "table" | "summary";
export type TableStage = "bet" | "play" | "payout";
export type Exit = "lounge" | "summary";
export type Slip = readonly { spot: string; amount: number }[];

export type CasinoSetup = { credit: 500 | 1000 | 2500; extra: 250 | 500 | 1000; interest: 0 | 10; auto: boolean };

export type CasinoAccount = {
  seat: number; name: string; character: number; online: boolean;
  chips: number; inPlay: number;
  startingCredit: number; extraCreditTaken: number; creditCount: number; totalCredit: number; net: number;
  roundsPlayed: number; biggestWin: number; totalWagered: number;
};

export type CasinoTable = {
  round: number;
  stage: TableStage;
  clock?: { left: number; total: number };       // bet; payout nur mit automatischem Folgeschritt
  ready: number[];                               // Plätze, nie Beträge
  limit: number;
  exit?: Exit;                                   // vorgemerkter Wechsel
  voidable: boolean;
  stakes?: { seat: number; slip: Slip }[];       // ab play
  outcome?: "played" | "empty" | "void";         // nur payout
  results?: { seat: number; stake: number; payout: number }[]; // nur payout
  game: TableView;                               // RouletteView | BlackjackView | CrashView | DerbyView, je mit kind
};

export type CasinoMe = {
  seat: number;
  spectator: boolean;
  slip?: Slip;                                   // nur der eigene, nur in bet
  repeat?: number;                               // Summe des letzten Zettels an diesem Tisch
  canCredit: boolean;
};

export type CasinoView = {
  id: string; step: number; phase: CasinoPhase;
  paused?: "tv" | "players";
  setup: CasinoSetup;
  accounts: CasinoAccount[];                     // im Setup leer
  credit?: { n: number; seat: number; amount: number }; // letzter Nachkredit, n zählt hoch
  table?: CasinoTable;
  summary?: { ranks: { seat: number; rank: number }[]; house: number; awards: CasinoAward[] };
  me?: CasinoMe;                                 // nur Handy
};
export type CasinoAward = { kind: "roller" | "debt" | "lucky"; seats: number[]; value: number };

export type CasinoAction =
  // Host
  | { type: "setup"; setup: CasinoSetup }
  | { type: "open" }
  | { type: "table"; table: TableKind }
  | { type: "next" }
  | { type: "exit"; to: Exit | null }            // null nimmt die Vormerkung zurück
  | { type: "void" }
  // Spieler
  | { type: "place"; spot: string; amount: number | "max" }
  | { type: "undo" | "clear" | "repeat" }
  | { type: "ready"; ready: boolean }
  | { type: "credit" }
  | { type: "join" }                              // Nachzügler ohne Konto
  | { type: "play"; move: TableMove };
export type TableMove = { type: "hit" | "stand" | "double"; turn: number } | { type: "cashout" };
```

Jede `TableView` enthält für `play` einen Taktgeber `beat: { name, elapsed, total }` mit dem Namen des Teilabschnitts (`spin`, `drop` …). Daraus rechnen 3D-Szene, HUD und Ton.

Jede Aktion gilt als ungeprüfte Eingabe. Der Platz kommt aus der Sitzung, Beträge müssen ganzzahlige Vielfache von 10 sein, Unpassendes wird still ignoriert.

### 2.6 Einbindung ins Repo

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `casino?: CasinoView` in `View`, `"casino"` in `start`, Event `casino(id, step, action)` |
| `src/shared/gameCatalog.ts` | Eintrag nach `kniffel`: Kategorie `coop-bluff` (dort stehen die Tischspiele), 1–8, „1–8 Personen“, Dauer „Offen“, Tags „3D“, „Tischspiel“, „Solo“, Akzent `#d9b25f`; dazu `allGameKinds` |
| `src/server/lobby.ts` | `Room.casino`; beide Zweige in `view()`; Sperre in `character`; beide `previous`-Ketten; `kind`-Prüfung; Mindestzahl 1; `dispose()` und `delete` in allen Abräumzweigen (`lobby`, `platformer`, allgemeiner Start, `leave`); Handler `casino` |
| `src/client/main.tsx` | Route, `gameId`-Kette, Hinweistext der Lobby („Augenmaß und Casino gehen ab einer“) |
| `src/client/music.ts` | Zweig und eigener Track `casino` (M2), bis dahin läuft die Lobby-Musik |
| `tests/leave.test.ts` | `"casino"` in `fields`, `["casino", 1]` in `kinds` (M1) |
| `tests/catalog.test.ts` | Solo-Liste wird `casino`, `scale-guess`, `platformer`; `pickRandomPlayable(1, () => 0.5)` liefert dann `scale-guess` (M1) |
| `tests/music.test.ts` | `casino` in der Trackliste und Zustände der Phasen (M2) |

`start` verlangt bisher `phase === "finished"`. Der Kassensturz heißt laut Auftrag `summary`, deshalb bekommt `Casino` wie Hunt und Heist ein
`leavable()` (`phase === "summary"`). Konstruktor wie bei `ScaleGuess`: `roster`, `notify`, `online`, `carry()` der Vorgängerin, `rng`.

### 2.7 Zero-Leak

| Geheimnis | liegt | wird sichtbar |
|---|---|---|
| fremde Einsatzzettel | Kern, `#slips` | ab `play` in `stakes` |
| Roulette-Zahl | **wird erst beim Fallen der Kugel gezogen** | TV mit Beginn von `drop`, Handys ab `payout` |
| verdeckte Karte, Reststapel | `BlackjackRound.#deck` | Karte im Croupierzug, Stapel nie; vorher steht `null` in der Ansicht |
| Crash-Punkt | `CrashRound.#crash100` | mit dem Absturz oder wenn alle ausgezahlt haben |
| Rennverlauf und Sieger | `DerbyRound.#race` | abschnittsweise, höchstens 1 s im Voraus |

- Kein Konto ändert sich vor `payout`. Sonst verriete `chips` das Ergebnis vor der Animation.
- In `bet` zeigen alle Ansichten nur, **wer** bereit ist. Den eigenen Zettel erhält nur das eigene Handy, der TV nie.
- Die 3D-Szene bekommt nur die Host-Ansicht. Sie kann nichts vorwegnehmen, was der Server noch nicht geschickt hat.
- Projektionen bauen jedes Feld einzeln auf, kein Spread aus geheimen Objekten.

## 3. Die vier Tische

Alle Quoten verstehen sich **inklusive Einsatz** („2×“ = Einsatz zurück plus ebenso viel Gewinn). Die Auszahlungsquote (RTP) ist der langfristige Rückfluss.

| Tisch | Felder | Ablauf von `play` | Abbruch möglich | RTP |
|---|---|---|---|---|
| Roulette | 46 | `spin` 5 s → `drop` 3 s | bis `drop` | 97,3 % |
| Blackjack | `hand` | `deal` 2,5 s → `turns` → `dealer` | bis `dealer` | rund 99,6 % |
| Crash-Rakete | `rocket` | `countdown` 3 s → `flight` → `crashed` 2,5 s | im `countdown` | 96 % |
| Derby | `r1`–`r6`, exklusiv | `gate` 2 s → `race` 12 s → `photo` 2,5 s | im `gate` | 95,6–96,1 % |

### 3.1 Roulette (europäisch)

| Feld | Kennung | Quote |
|---|---|---|
| Zahl 0–36 | `n0` … `n36` | 36× |
| Dutzend | `d1`, `d2`, `d3` | 3× |
| Rot / Schwarz, Gerade / Ungerade | `red`, `black`, `even`, `odd` | 2× |
| 1–18 / 19–36 **[Annahme]** | `low`, `high` | 2× |

- Die 0 verliert auf allen Außenfeldern. Kolonnen und Kombinationseinsätze (Split, Corner) entfallen.
- Rot: 1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36.
- Kesselfolge: 0-32-15-19-4-21-2-25-17-34-6-27-13-36-11-30-8-23-10-5-24-16-33-1-20-14-31-9-22-18-29-7-28-12-35-3-26.
- **Drehung ohne Vorwissen:** In `spin` kreist die Kugel gleichförmig. Mit `drop` kommt die Zahl, und der TV rechnet von Winkel und Tempo der Kugel eine
  Hermite-Kurve bis zum Fach des weiterdrehenden Rotors. Tempo und Lage gehen ohne Sprung über, die Rundenzahl gleicht aus.
- Der TV zeigt die letzten zehn Zahlen dieses Tischbesuchs, übergeben über `previous`.

### 3.2 Blackjack „21“

- Je Runde ein frisch gemischtes 52er-Deck. Ass zählt 1 oder 11, Bilder 10. Gezogen wird reihum nach Platznummer.
- Der Croupier zieht bis 17 und bleibt auf jeder 17 stehen, auch mit Ass. Bei offenem Ass oder offener 10 prüft er sofort auf Blackjack. Hat er einen, endet die Runde direkt.
- **Ziehen**, **Halten**, **Verdoppeln** (nur mit zwei Karten und `free ≥ Einsatz`, genau eine weitere Karte). Bei 21 wird automatisch gehalten.
- 12 s je Entscheidung, dann automatisch Halten. Jeder Zug nennt `turn`, ein Doppeltipp zieht also keine zweite Karte.
- Haben alle überkauft oder Blackjack, deckt der Croupier nur auf und zieht nicht.

| Ergebnis | Quote |
|---|---|
| Blackjack (Ass und Zehnerwert mit zwei Karten) | 2,5× |
| gewonnen, auch verdoppelt | 2× auf den gesamten Einsatz |
| Gleichstand, auch Blackjack gegen Blackjack | 1× |
| überkauft oder niedriger | 0 |

**Kein Teilen.** Es bräuchte mehrere Hände je Person in Zustand, Ansicht und Handy. Ohne Teilen reicht außerdem ein Deck immer: Gezogen wird nur bis höchstens 20
(Ass als 1), acht Hände verbrauchen also maximal 8 · 30 Punkte, der Croupier 26. Das sind 266 von 340 Punkten im Deck.

### 3.3 Crash-Rakete

```text
m(t)   = min(5000, floor(100 · 2^(t / 6000)))        Hundertstel, t in ms Spielzeit
crash  = min(5000, max(100, floor(96 000 000 / (1 000 000 − u))))   u = rng.int(1 000 000)
```

| Multiplikator | 1,5× | 2× | 3× | 5× | 10× | 50× |
|---|---|---|---|---|---|---|
| Flugzeit | 3,5 s | 6,0 s | 9,5 s | 13,9 s | 19,9 s | 33,9 s |
| wird erreicht | 64 % | 48 % | 32 % | 19 % | 9,6 % | 1,9 % |

- Jeder Takt erhöht `t` um 100 ms. Ist `m > crash`, stürzt die Rakete ab. Rund 5 % der Flüge enden direkt am Start.
- „AUSZAHLEN!“ zahlt `floor(Einsatz · m / 100)` mit dem `m` des letzten Server-Takts. Es zählt der Eingang am Server. Der gebuchte Wert kann daher
  leicht vom Wert auf dem Handy abweichen, angezeigt bleibt danach der gebuchte.
- Bei 50× ist der Mond erreicht: Alle verbliebenen Einsätze werden automatisch ausgezahlt.
- Sind alle ausgestiegen, löst der TV sofort auf („wäre bis 7,31× geflogen“) und wartet nicht den Flug ab.
- TV und Handys rechnen `m(t)` selbst weiter. Der Server gleicht `t` jede Sekunde und bei jeder Auszahlung ab, die Anzeige läuft nie rückwärts.

### 3.4 Derby-Rennen

Der Server wählt zu Beginn der Setzphase ein Quotenblatt und verteilt die Quoten zufällig auf die sechs Läufer. Die Quoten sind sofort öffentlich.

| Blatt | Quoten | RTP |
|---|---|---|
| Klarer Favorit | 2,5 / 7 / 7,5 / 8 / 8 / 8,5 | 95,8 % |
| Favorit mit Verfolger | 3 / 5 / 7 / 8 / 8 / 8,5 | 95,8 % |
| Zweikampf | 3,5 / 4 / 7 / 8 / 8 / 8,5 | 95,6 % |
| Offenes Feld | 4 / 4,5 / 5 / 7,5 / 8,5 / 8,5 | 96,1 % |

- **Sieger:** Die Gewinnchance ist proportional zu `1 / Quote`. Damit hat jede Wette eines Blatts denselben RTP, kein Läufer ist die heimlich beste Wahl.
- **Wette:** genau ein Läufer je Person. Ein Jeton auf einen anderen Läufer ersetzt den bisherigen Zettel.
- **Läufer** (Farbe, Nummer, Name): 1 Rot „Roter Baron“, 2 Blau „Blaues Wunder“, 3 Grün „Grüne Welle“, 4 Gelb „Gelbe Gefahr“, 5 Violett „Lila Laune“, 6 Weiß „Weiße Weste“.
  Die Nummer steht immer dabei, weil Farben allein den Platzfarben ähneln.
- **Rennkurve**, 12 Abschnitte zu 1 s, `u` von 0 bis 1:

```text
x(u) = e · u + A · sin(πu) · sin(2πf·u + φ)      A 0,02–0,05 · f 0,5–1 · φ zufällig
e    = 1 beim Sieger, 0,980–0,992 beim Zweiten, 0,85–0,97 bei den übrigen
```

  Die Kurve läuft nie rückwärts. Im Probelauf (20 000 Rennen) gab es im Schnitt zwei Führungswechsel, und der Sieger führte zur Halbzeit in 47 % der Fälle.
- Der Server schickt je Sekunde nur den nächsten Stützpunkt an den TV, der dazwischen gleitet. Handys erhalten nur den Sieger ab `payout`.

## 4. Oberfläche

Am Fernseher läuft alles in echtem 3D mit einem scharfen 2D-HUD darüber. Handys bleiben flache 2D-Controller und laden kein Three.js.

### 4.1 Arbeitsteilung und Gestaltung

- **3D zeigt, was passiert. Das HUD zeigt, was zählt.** Kontostände, Kredite, Quoten, Multiplikator, Uhr, Kartensummen, Gewinnzahl und Kassensturz stehen immer im HUD.
  Jede Phase muss auch mit dem HUD allein verständlich sein, das ist zugleich die Grundlage des Fallbacks.
- **Look:** hell, warm und edel, als Gegenstück zur dunklen Spelunke: Filz `#12734f`, Mahagoni `#5a2417`, Messing `#d9b25f`, Elfenbein `#f7efdc`, Rot `#c0272d`, Schwarz `#15110f`.
- **HUD-Flächen** sind fast deckend dunkelgrün (`#07261c`, 92 %) mit feiner Messingkante, damit Text nie auf bewegtem Bild steht.
- Überschriften in Georgia, Zahlen in `system-ui` mit `tabular-nums`. Beträge nach `de-DE`, ab einer Million „1,25 Mio.“.
- Bei 1280 × 720: Kernaussage mindestens 40 px, Beträge 28 px, Nebentext 20 px, nichts darunter.
- Platzfarben aus `duel/Booths.tsx`, Figuren im HUD über `Avatar`, in der Szene über `Cast.ts`.
- Alles unter `.casino`, Klassen mit `cs-`, Zustände in `data-`Attributen, Knopf-Reset per `:where(button)` wie in `scale.css`. Kein `<i>`, `<b>`, `<em>`, `<section>`.

### 4.2 3D-Bühne: Aufbau und Lebenszyklus

**Eine Szene für den ganzen Abend.** `Tv.tsx` hält ein einziges `<canvas>` vom Setup bis zum Kassensturz. Halle, Renderer und Kamera bleiben bestehen, gewechselt wird nur
der Tisch darin. So entsteht pro Abend genau ein WebGL-Kontext, und der Tischwechsel ist eine Kamerafahrt ohne Ladebild.

| Baustein | Herkunft | Verwendung |
|---|---|---|
| `useScene` | `src/client/three/useScene.ts` | lädt `scene/Hall.ts` per `import()`, wechselt bei Fehler oder `webglcontextlost` auf den Fallback |
| `startLoop` | `src/client/three/loop.ts` | Renderschleife mit `maxFps: 60`, Pause bei verborgenem Tab, `key` für „Bewegung reduzieren“ |
| `disposeTree`, `release`, `track` | `src/client/three/dispose.ts` | Aufräumen und Speicherprotokoll |
| `project`, `place` | `src/client/three/anchors.ts` | HUD-Schilder an 3D-Punkten (Kartensummen, Läufernummern) |
| `Rig` | `src/client/tavern/scene/Camera.ts` | weiche Kamerafahrten, harter Schnitt bei „Bewegung reduzieren“ |
| `kit`, `texture` | `src/client/hunt/models.ts` | Geometrie aus Grundkörpern, Texturen auf Canvas |
| `candidate`, `presenter` | `src/client/studio/Cast.ts` | Figuren der Spieler, die Eule als Croupier |
| `cardKit` | `src/client/tavern/scene/Props.ts` | 3D-Karten, deren Unterseite erst nach Bekanntgabe einen Wert zeigt |

```ts
// src/client/casino/scene/stage.ts
export type SceneInput = { view: CasinoView; at: number }; // at = performance.now() beim Eintreffen der Ansicht
export type SceneCtx = {
  own<R extends { dispose(): void }>(resource: R): R;      // wird mit dem Tisch freigegeben
  anchor(key: string, at: T.Vector3): void;                // Position eines HUD-Schilds
};
export type TableScene = {
  readonly root: T.Group;
  // hall: Halle sichtbar · side: Bühne rückt neben eine HUD-Tafel · follow: stetige Mitfahrt · cut: harter Schnitt
  update(input: SceneInput, frame: Frame): { shot: Shot; shake?: number; hall: boolean; side?: number; follow?: boolean; cut?: string };
};
export type SceneFactory = (ctx: SceneCtx, first: CasinoView) => TableScene;
```

- **Kein eigener Spielzustand:** Szenen lesen nur die Host-Ansicht. Jede Bewegung ist eine Funktion aus `beat.elapsed` und der Zeit seit `at`. Nach einem Neuladen mitten in der
  Runde steht das Bild daher an der richtigen Stelle. Kleine Zufälle (Lage eines Jetons) kommen aus einem festen Hash über Runde und Platz.
- **Ein Chunk:** Halle und alle vier Tische liegen im selben dynamischen Import. Mitten am Abend wird nichts nachgeladen, ein Ladefehler zeigt sich also sofort zu Beginn.
- **Nur `src/client/casino/scene/` importiert `three`.** `Pad.tsx`, `tables/` und `util.ts` bleiben frei davon, sonst lüden es die Handys mit.

**Aufräumen beim Tischwechsel**, während das Bild 250 ms abgedunkelt ist:

1. `scene.remove(root)`, dann `disposeTree(root)`.
2. Alles aus `own()` freigeben. Dorthin gehört, was `disposeTree` nicht erreicht: jede `InstancedMesh` (Instanzpuffer), `kit()`, `cardKit()` und nicht zugewiesene Texturen.
   Materialien nutzen nur die Texturplätze, die `disposeTree` kennt (`map`, `emissiveMap`, `alphaMap`, `aoMap`, `lightMap`, `bumpMap`).
3. `track("casino")` protokolliert den Rest in `window.__couch3d`. Nach jedem Wechsel zurück in die Lounge müssen dieselben Werte stehen. Das ist die Leck-Kontrolle
   von Hand, ohne Browser-Skript.

Tische teilen keine Geometrien oder Materialien mit der Halle. Beim Verlassen (`leave`, Spielauswahl, neuer Abend) gibt `release()` Halle, Umgebungskarte und Renderer frei und beendet den Kontext.

**Licht und Material**

- `ACESFilmicToneMapping`, Belichtung 1,1. Warmes Deckenlicht aus einem `HemisphereLight`, einem `DirectionalLight` als Hauptlicht und einem schwächeren von hinten für die Kanten.
- Messing, Lack und Kugel sind `MeshStandardMaterial` mit Spiegelung aus `RoomEnvironment` über `PMREMGenerator`: rechnerisch erzeugt, keine Bilddatei. Alles andere bleibt `MeshLambertMaterial`.
- **Signalfarben** (Platzfarben, Rot und Schwarz am Kessel, Karten, Läufer) tragen `toneMapped: false`, weil ACES sie sonst ausbleicht.
- Keine Schattenkarten, wie in allen Szenen des Projekts. Weiche Fleckschatten unter Jetons, Karten und Figuren geben Halt.
- **Budget je Tisch:** höchstens 150 Zeichenaufrufe, 200.000 Dreiecke, Pixelverhältnis 1,5. Jetons, Fachstege, Zaunpfosten und Funken sind `InstancedMesh`.

**Halle:** Teppich mit Rautenmuster, Mahagonitäfelung, Messingsäulen, zwei Kronleuchter, im Hintergrund unscharf wirkende Tische. In Setup, Lounge und Kassensturz zieht die Kamera langsam
hin und her (± 4° in 40 s), in der Mitte steht ein Filztisch mit Jetonstapeln. Beim Kassensturz ist das Bild hinter der Tabelle um 45 % abgedunkelt.

### 4.3 Die vier Tische in 3D

Alle Einstellungen blicken schräg von vorn oben (3/4-Ansicht), Bildwinkel 28°. `setViewOffset` rückt die Bühne in die freie Fläche zwischen den HUD-Leisten. Winkel und Abstände sind
Startwerte, die in M3 am Bild nachgestellt werden.

**Jetonstapel (alle Tische):** eine `InstancedMesh`, Rand in Platzfarbe mit Elfenbeinstreifen. Die Höhe ist gestaffelt und nicht zählbar (1–8 Jetons nach Betrag), den Betrag nennt das HUD.
Bis zu acht Personen teilen sich ein Feld in einem Raster aus 1, 4 oder 8 Plätzen, die Stapel werden dafür kleiner.

**Roulette (M1)** · Neigung 42°

- **Kessel** links, Radius 2: feste Mahagonischale mit Messingrand und Rauten, darin der Rotor mit Zahlenkranz (`CanvasTexture`), 37 Fächern mit Messingstegen und Drehkreuz.
- **Tableau** rechts, 6,2 × 2,7: Filz mit aufgedruckten Feldern (`CanvasTexture` 2048 × 1024).

| Phase | Szene | Kamera |
|---|---|---|
| `bet` | Rotor dreht langsam, Kugel liegt im letzten Fach, Tableau leer | ganzer Tisch |
| `spin` | Jetons fallen gestaffelt auf das Tableau, Kugel kreist mit kurzem Schweif gegen den Rotor am Rand | ganzer Tisch, dann langsam zum Kessel |
| `drop` | Kugel wird langsamer, verlässt den Rand, springt zwei- bis dreimal und rastet im gezogenen Fach ein | nah am Kessel |
| `payout` | Fach und Gewinnfelder leuchten, verlorene Stapel gleiten zum Croupier, Gewinne wachsen | Schwenk zum Tableau |

Beim Einrasten hängt die Kugel am Rotor und dreht mit ihm aus. Winkel, Radius und Höhe sind drei getrennte Kurven: Der Winkel folgt der Hermite-Kurve aus 3.1, der Radius fällt vom
Rand ins Fach, die Höhe bekommt die Sprünge. So kann sie nicht durch Stege oder Rand laufen.

**Blackjack (M2)** · Neigung 48°

- Halbrunder Tisch mit der **geraden Seite zur Kamera**. Die Spieler sitzen auf der Rundung und schauen ins Bild. Sonst sähe man nur ihre Rücken, und sie verdeckten die Karten.
- Figuren aus `candidate()` auf gepolsterten Messingstühlen, Lehne in Platzfarbe. Haltungen: ruhig, am Zug, Jubel, Enttäuschung.
- Links steht die Eule (`presenter()`) am Kartenschuh. Karten fliegen im Bogen zum Platz, landen verdeckt und drehen sich auf. Sie liegen immer lesbar zur Kamera, die des Croupiers vorn und größer.
- Die verdeckte Karte zeigt beidseitig den Rücken, bis der Server ihren Wert schickt. Die Szene kennt ihn vorher nicht.
- Schilder über den Händen zeigen die Summe („17“, „weich 18“, „Blackjack“, „überkauft“), die Uhr hängt an der aktiven Hand. Beim Zug rückt die Kamera leicht zu dieser Hand.

**Crash-Rakete (M2)** · eigene Kulisse, `hall: false`

- **Start:** achteckige Betonrampe mit Warnstreifen, Feuerschacht, vier Flutlichtmasten und Gittermast, dessen Arme mit der Zündung wegschwenken. Bauchige Retro-Rakete (`LatheGeometry`) in Creme, Rot
  und Messing. Vor dem Start stehen alle, die gesetzt haben, als kleine Figuren am Geländer der Rakete.
- **Flugbahn** aus dem Multiplikator, mit `s = log2(m)`: `x = 3 · s`, `y = 2,2 · s^1,3`. Eine leuchtende Spur zeichnet die Kurve nach, feine waagerechte Messinglinien mit Schildern hinter der Rakete markieren 1,5×, 2×, 3×, 5×, 10×, 20× und 50×.
- Der Hintergrund wandert von warmem Abendlicht über Sternenhimmel zum Mond bei 50×.
- **Auszahlung:** Die Figur springt an genau ihrer Stelle der Kurve ab und schwebt am Fallschirm in Platzfarbe hinaus, daneben ein Schild mit Wert und Gewinn.
- **Crash:** Blitz, Funken und Rauch als weiche Billboards (`billows` in `scene/craft.ts`, je ein Zeichenaufruf), kurzes Wackeln. Die übrigen Figuren purzeln rußig, aber heil heraus.
- Der Multiplikator steht mit 160 px fest im HUD und nicht an der Rakete, damit er ruhig lesbar bleibt.

**Derby (M2)** · eigene Kulisse, `hall: false`

- Gerade Sandbahn, 60 Einheiten lang, sechs Spuren, Startboxen mit Gittertüren, weiße Reling, überdachte Tribüne in Creme mit grün-goldener Markise und Publikum. Der Zielbogen steht knapp hinter der
  Linie und weit außen, damit er im Zielfoto keine Nase verdeckt.
- Sechs geformte Low-Poly-Pferde (`scene/horses.ts`) mit eigener Fellfarbe, zweigliedrigen Beinen und Viertakt-Galopp. Farbe und Nummer liegen auf der Satteldecke. Die Beinbewegung folgt der
  zurückgelegten Strecke, dadurch rutscht nichts.
- **Kamera:** schräg von der Seite, fährt mit der Mitte aus Führendem und Feld mit. Das `Rig` folgt mit Verzögerung, das Ziel wird deshalb um die Laufgeschwindigkeit vorgehalten.
- Zwischen den Stützpunkten des Servers wird monoton interpoliert, die Szene kennt höchstens die nächste Sekunde.
- **Zielfoto:** Mit dem Zieleinlauf friert das Bild unter einem Blitz ein, Kamera auf Höhe der Ziellinie. Der Zweite liegt weniger als eine Pferdelänge zurück.
- Das HUD zeigt die laufende Reihenfolge als sechs Nummern und je Pferd, wer darauf gesetzt hat.

### 4.4 HUD am Fernseher

```text
┌ LOUNGE ─────────────────────────────────────────┐  ┌ ROULETTE ───────────────────────────────────────┐
│ Casino                         [Abend beenden]  │  │ Roulette · Runde 4  0:23  [Tisch…] [Beenden]    │
│ ░░░░░░░░░░░░░ 3D-Halle ░░░░░░░░░░░░░░░░░░░░░░░░ │  │ ░░░░░░░░░░░░░░░░░░░░░░░░░░ letzte: 7 14 0 32 19 │
│ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ │  │ ░░░╭─────────╮░░░░░┌──┬─────────────────────┐░░ │
│ │ Roulette│ │Blackjack│ │ Rakete  │ │ Derby   │ │  │ ░░░│ Kessel  │░░░░░│ 0│ 3D-Tableau mit      │░░ │
│ │Kurzregel│ │Kurzregel│ │Kurzregel│ │Kurzregel│ │  │ ░░░│  (3D)   │░░░░░│  │ Jetonstapeln        │░░ │
│ │ [Hier!] │ │ [Hier!] │ │ [Hier!] │ │ [Hier!] │ │  │ ░░░╰─────────╯░░░░░└──┴─────────────────────┘░░ │
│ └─────────┘ └─────────┘ └─────────┘ └─────────┘ │  │ ░░░░░░░░░░ Rien ne va plus ░░░░░░░░░░░░░░░░░░░░ │
│ ⚙  Ada 1.000 │ Ben 640 │ Cem 2.310 │ …          │  │ ⚙  Ada ● 1.000 │ Ben 640 │ Cem ● 2.310 │ …     │
└─────────────────────────────────────────────────┘  └─────────────────────────────────────────────────┘

┌ KASSENSTURZ ─────────────────────────────────────────────────────────────────────────────────┐
│ Kassensturz                       [High Roller: Cem] [Schuldenkönig: Ben] [Glückspilz: Ada]  │
│ 1  (Fuchs) Cem    Endbestand 2.310   Kredit 1.000                        Netto  +1.310       │
│ 2  (Panda) Ada    Endbestand 1.020   Kredit 1.000                        Netto     +20       │
│ 3  (Hase)  Ben    Endbestand   640   Kredit 2.000 = 1.000 + 2 × 500      Netto  −1.360       │
│ ⚙  Das Haus: +30            [Neuer Casino-Abend]   [Zur Spielauswahl]                         │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

- **Kopfleiste** (64 px): Tisch, Runde, Uhr, rechts die Host-Knöpfe.
- **Kontoleiste** (104 px) in Lounge und an Tischen. Sie beginnt bei x = 84, damit das Zahnrad des `GameMenu` frei bleibt. Je Konto rund 140 px: Avatar, Name, Chips, Netto farbig mit
  Vorzeichen, Nachkredit-Stempel, „bereit“-Punkt, offline grau. In `play` steht dort der Einsatz, in `payout` das Ergebnis („+350“ / „−50“).
- **Rundenende:** groß das Ergebnis (Zahl, Absturzwert, Sieger mit Quote), darunter „Nächste Runde in 8“ mit den Knöpfen „Jetzt starten“, „Tisch wechseln“ und „Abend beenden“.
- „Abend beenden“ fragt einmal nach, weil es kein Zurück gibt. Während `play` heißen die Knöpfe „Danach: Tisch wechseln“ und „Danach: Abend beenden“ und rasten sichtbar ein.
  „Runde abbrechen“ erscheint nur bei `voidable`.
- Bei acht Konten sind die Zeilen im Kassensturz 48 px hoch (384 px), dazu Kopf, Auszeichnungen und Knöpfe. Das passt ohne Scrollen in 720 px.

### 4.5 Ohne WebGL und mit reduzierter Bewegung

- **Fallback:** Dasselbe HUD liegt auf einem Filzverlauf. In M1 und M2 trägt es das Spiel allein. M3 ergänzt je Tisch eine flache Bühne (`Flat`): Tableau als SVG mit Jetons und
  Gewinnzahl, Karten als `CardFace`, Crash-Kurve als Linie, Derby als sechs Balken. Regeln, Zeiten und Klänge bleiben gleich.
  `Flat` ersetzt dabei `Info` und `Labels` des Tisches, Kopfleiste, Band und Kontoleiste bleiben.
- Nach einem Kontextverlust bleibt der Abend im Fallback, bis der TV neu lädt. Konten sind nicht betroffen.
- **Bewegung reduzieren:** `startLoop` zeichnet nur bei neuer Ansicht. Kessel und Kugel stehen, die Kugel erscheint erst zu `payout` im Fach. Karten und Jetons liegen sofort, Rakete und Pferde
  springen je Server-Stand, Kameras schneiden hart, kein Blitz und kein Wackeln. Die Zeiten bleiben gleich, die Klänge auch.

### 4.6 Handy (reines 2D)

Kopfzeile immer: Avatar, Name, Chips, Netto. Fest auf `100dvh`, ohne Scrollen, `touch-action: none` (Knöpfe `manipulation`), `user-select: none`,
Safe-Area-Abstände. Gerechnet ist hochkant mit 390 × 664 px sichtbarer Höhe (iPhone mit Browserleisten).

| Zustand | Inhalt |
|---|---|
| Lounge | „Der Host sucht den nächsten Tisch aus“, eigenes Konto |
| `bet` | Setzfeld, Jetonleiste, Zurück / Leeren / Wiederholen, „Bereit“ |
| `bet`, unter 10 Chips | großer Knopf „Nachkredit +500“ (mit Zins „Rückzahlung 550“) und „Aussetzen“ |
| `play` ohne eigene Aktion | „Schau auf den Fernseher“, eigener Zettel |
| `payout` | eigenes Ergebnis groß, Einsatz, Auszahlung, neuer Stand |
| `summary` | Quittung im Kassenbon-Stil: Rang, Start, Nachkredite, Endbestand, Netto, Runden, größter Gewinn, Gesamteinsatz |
| Zuschauer | Tisch, Abschnitt und Live-Konten, dazu groß „Mit 1.000 Chips einsteigen“ |

```text
┌ ROULETTE ─────────┐  ┌ BLACKJACK ────────┐  ┌ CRASH ────────────┐  ┌ DERBY ────────────┐
│ Ada 860  −140 0:23│  │ Ada 1.000      +0 │  │ Ada 1.000      +0 │  │ Ada 1.000   0:12  │
│ [Außen] [Zahlen]  │  │ Croupier  K  ▒    │  │                   │  │ 1 Roter Baron 2,5×│
│ ┌──┬──┬──┬──┬──┐  │  │                   │  │       2,37×       │  │ 2 Blaues W.   8×  │
│ │ 1│ 2│ 3│ 4│…6│  │  │   9  5   = 14     │  │ ┌───────────────┐ │  │ …                 │
│ │ …6 × 6 und 0  │  │  │                   │  │ │  AUSZAHLEN!   │ │  │ 6 Weiße Weste 7×  │
│ └──┴──┴──┴──┴──┘  │  │ [Ziehen] [Halten] │  │ │     237       │ │  │                   │
│ (10)(50)(100)(Max)│  │ [Verdoppeln]      │  │ └───────────────┘ │  │ (10)(50)(100)(Max)│
│ [↶][Leer][↻][Ber.]│  │            0:09   │  │                   │  │ [↶][Leer][↻][Ber.]│
└───────────────────┘  └───────────────────┘  └───────────────────┘  └───────────────────┘
```

- **Roulette-Feld in zwei Reitern:** Das klassische Tableau hätte hochkant nur etwa 36 px hohe Felder. „Außen“ zeigt neun große Felder, „Zahlen“ ein
  Raster 6 × 6 plus 0 mit je rund 58 × 50 px. Ein Punkt am Reiter zeigt Jetons auf der anderen Seite.
- **Jetonleiste:** die bis zu fünf größten Werte (10, 50, 100, 500, 1.000, 5.000), die ins Guthaben passen, dazu „Max“ (Guthaben oder Hauslimit, auf 10 abgerundet).
- **Auszahlen** reagiert auf `onPointerDown`, dazu `onClick` mit `detail === 0` für die Tastatur. Der Knopf füllt mindestens 40 % der Höhe und zeigt den aktuellen Betrag.
- **Querformat (M3):** links das Setzfeld, rechts Jetons und Knöpfe. Zahlen dann als 10 × 4 Felder.
- Offline oder in der Pause sind alle Knöpfe gesperrt, der Status ist sichtbar. Statuswechsel per `aria-live`.

### 4.7 Ton (nur TV, M2)

`src/client/casino/sound.ts` nach dem Muster von `scale/sound.ts`: eigener `AudioContext` über `output(ctx)`, `unlock()` bei Klicks am TV, `dispose()` beim Verlassen.
Klänge folgen aus Übergängen der Host-Ansicht und nicht aus der 3D-Szene, laufen also auch im Fallback. Beim ersten Stand und nach dem Wiederverbinden bleibt es still.

| Klang | Auslöser |
|---|---|
| Chip-Klackern | jemand wird bereit, Jetons erscheinen auf dem Filz |
| Kessel-Rollen, Kugel-Klicken | `spin` bis Ende von `drop`, wird langsamer |
| Karten-Flip | jede neue oder aufgedeckte Karte |
| steigender Ton, Absturz | `flight`, Tonhöhe folgt `m(t)`; stoppt sofort bei Absturz, Pause und Verlassen |
| Startglocke, Hufgetrappel | Beginn und Verlauf von `race` |
| Auszahl-Pling | Crash-Auszahlung und jeder Gewinn in `payout` |
| Stempel | Nachkredit |
| Fanfare | Wechsel nach `summary` |

Musik, Track `casino` (Swing, 32 Schritte wie die übrigen): `bet` und Lounge `normal`, `play` `rush`, Setup, `payout` und `summary` `calm`. In der Pause und während `flight` ist sie aus,
damit der steigende Ton allein trägt.

## 5. Ausfälle (M4)

| Fall | Verhalten |
|---|---|
| Handy offline in `bet` | blockiert höchstens 3 s, danach zählt es nicht mehr für „alle bereit“ |
| offline am Ende von `bet`, nicht bereit | Zettel verfällt, Runde ausgesetzt, kein Chipverlust |
| offline, aber schon bereit | der bestätigte Einsatz gilt |
| offline im Blackjack | am Zug nach insgesamt 3 s offline automatisch Halten |
| offline im Crash-Flug | nach 2 s automatische Auszahlung zum aktuellen Multiplikator **[Annahme]** |
| Rückkehr | dieselbe Sitzung, volles Konto, eigener Zettel und laufende Hand stehen in der ersten Ansicht |
| TV offline | `paused: "tv"` in Lounge und Tischphasen, Spielzeit steht, Aktionen gesperrt. Nach dem Neuladen baut sich die Szene am aktuellen Stand der Runde auf |
| WebGL fällt aus | 2D-Fallback, der Abend läuft ohne Unterbrechung weiter (4.5) |
| alle Kontoinhaber offline | `paused: "players"`, außer in Setup, Lounge und Kassensturz. Der Host darf weiter wechseln, abbrechen und beenden, ein Nachzügler einsteigen |
| `leave` oder neuer Start | `dispose()` stoppt den Takt, danach keine Ansicht mehr aus der alten Instanz |

- **Offline-Dauer** zählt in Spielzeit seit der Trennung und steht in der Pause. Wer schon vorher so lange fehlt, hält beziehungsweise steigt beim ersten Takt aus, im Crash also
  praktisch mit dem eigenen Einsatz. Sind alle offline, greift die Pause und keine Frist. Das gilt auch solo.
- **`paused` ist kein eigener Zustand,** sondern folgt aus den Verbindungen. Die Lobby verschickt bei jeder Trennung und Rückkehr ohnehin neue Ansichten.
- **Anzeige:** `clock.ts` hält Uhren, Multiplikator und 3D-Bühne in der Pause und bei eigener Trennung an und setzt sie ohne Sprung fort. Dauerklänge verstummen. Nach einer Pause durch die
  Handys setzen sie an ihrer Stelle wieder ein, nach der Rückkehr des TV bleibt der laufende Abschnitt still. Nachgeholt wird kein Klang.

Zeitablauf in `bet` und die 12 s im Blackjack gibt es schon ab M1 beziehungsweise M2, sonst könnte eine Runde hängen. M4 ergänzt die kürzeren Fristen für getrennte Handys, die Pausen und die Rückkehr.

## 6. Meilensteine

**M1 – Kern, 3D-Halle und Roulette.** `Ledger`, `Casino` mit allen Phasen, Lounge, Tischwechsel, Einstieg für Nachzügler, automatischer Rundenstart, Vormerkung und Abbruch, Kassensturz mit
Tabelle und Quittung (ohne Auszeichnungen), Tisch-Schnittstelle mit Registries. Am TV: `Hall.ts` als gemeinsame 3D-Bühne mit Licht, Kamera und Aufräumen, Roulette mit 3D-Kessel, Kugel, Tableau und
Jetonstapeln, HUD, das ohne WebGL allein weiterläuft. Am Handy das Setzfeld in zwei Reitern. Dazu Lobby, Protokoll, Katalog, `leave` und die Anpassung von
`tests/catalog.test.ts` und `tests/leave.test.ts`.
*Fertig, wenn* eine Person und eine Gruppe mehrere Runden Roulette spielen, in die Lounge zurückkehren und den Abend abrechnen können. Pleite heißt bis M2 aussetzen.
*Prüfung: nur `npm run typecheck`.*

**M2 – Alle Tische in 3D.** Blackjack mit Figuren, Schuh und Karten, Crash-Rakete mit Kurve, Absprüngen und Explosion, Derby mit Bahn, Pferden und mitfahrender Kamera. Dazu Nachkredit samt
Setup-Optionen und TV-Stempel, Auszeichnungen, `sound.ts`, Musiktrack und Anpassung von `tests/music.test.ts`.
*Fertig, wenn* alle vier Tische im Wechsel auf denselben Konten laufen. *Prüfung: nur `npm run typecheck`.*

**M3 – Politur.** Licht, Kamerafahrten und Animationen, Zielfoto, Figuren in Lounge und hinter dem Roulettetisch, flache Bühnen für den 2D-Fallback, „Bewegung reduzieren“, Kassenbon, Texte, Hoch- und
Querformat, Zuschaueransicht.
*Fertig, wenn* alle Ansichten aus Abschnitt 4 umgesetzt sind. *Prüfung: nur `npm run typecheck`.*

*Umsetzungsstand M3 (23.12.2026):* umgesetzt, geprüft nur mit `npm run typecheck`. Bild, Bildrate und Bedienung am TV und auf echten Handys sind noch nicht angesehen.

- **3D:** Kameras an allen Tischen auf die freie Fläche zwischen Kopfleiste und Band gerechnet, sanfter Fahrtbeginn, Heranfahrt bei neuer Kulisse. Gäste in Lounge, Kassensturz und
  hinter dem Roulettetisch (dort mit der Eule als Croupier). Dazu Lichthöfe, Fleckschatten, Setzkreise, Gewinnmarke auf dem Tableau, Abendwolken, Druckwelle, Sandwolken, Ehrenrunde und Konfetti.
- **Zielfoto:** Das Feld erstarrt mitten im Galopp, die Kamera schneidet unter dem Blitz auf die Ziellinie, ein Bildrahmen liegt darüber.
- **HUD:** Schilder weichen einander und den HUD-Flächen aus. Ab sechs Händen zeigt das Blackjack-Schild nur noch die Summe.
- **Handy:** hochkant ab 320 × 460, quer ab 568 × 270 berechnet. Bei niedrigem Hochformat steht die 0 links neben sechs Reihen zu sechs Zahlen, quer neben vier Reihen zu neun.

**M4 – Ausfälle und Test.** Abschnitt 5, README (Spielregeln und ausgeführte Prüfungen), Absatz in `CLAUDE.md` und genau eine Testdatei `tests/casino.test.ts` (`node:test`, `t.mock.timers`, vorgegebener `Rng`):

1. **Konten:** Binden, Auszahlen, Abbruch, Nachkredit mit 0 % und 10 %, abgelehnter zweiter Nachkredit, Hauslimit, Einstieg eines Nachzüglers, `Σ net + Haus = 0`.
2. **Abend:** Tischwechsel erhält alle Konten, vorgemerkter Wechsel, automatischer Start samt Stopp nach leerer Runde, Kassensturz mit Rang bei Gleichstand und Auszeichnungen.
3. **Auszahlungen:** Roulette je Feldart samt 0, Blackjack (Blackjack, Gleichstand, verdoppelt, überkauft, Croupier mit Blackjack), Crash-Grenzen (1,00×, `m = crash`, 50×), Derby je Blatt.
4. **Zero-Leak:** Zwei Partien, die sich nur in Platz 1s Zettel unterscheiden, liefern dem TV und Platz 2 in `bet` dieselbe Ansicht (bis auf die ID). Dazu: `null` statt
   verdeckter Karte, kein Crash-Punkt im Flug, Rennverlauf höchstens einen Stützpunkt voraus, keine Roulette-Zahl vor `drop` und auf Handys nicht vor `payout`.
5. **Übergänge:** Zeitablauf mit und ohne Verbindung, automatisch Halten, automatische Crash-Auszahlung, Pause mit Restzeit, Rückkehr mit Konto, `dispose()`.

*Umsetzungsstand M4 (23.12.2026):* umgesetzt. Abschnitt 5 am Server (`casino.ts`, `blackjack.ts`, `crash.ts`), Pausenhinweis und anhaltbare Uhr an TV und Handy, `tests/casino.test.ts`
einschließlich eines Socket-Ablaufs mit Trennung und Rückkehr von Handy und TV.

Kein Browser-Skript, keine Simulations- oder Fuzz-Tests. Am Ende von M4 einmalig:

- `npm run typecheck`
- `npm run build`
- `node --test tests/casino.test.ts tests/catalog.test.ts tests/leave.test.ts tests/music.test.ts`

3D-Bild, Bildrate, Ton und Bedienung sind damit **nicht** automatisch geprüft. Nach jedem Meilenstein braucht es deshalb einen kurzen Blick auf TV und Handy, dabei einmal
Lounge → Tisch → Lounge mit Kontrolle von `window.__couch3d` (4.2).

## 7. Abweichungen vom Auftrag und Risiken

- **Derby-Favorit ab 2,5× statt 2,0×.** Ein Favorit mit 2,0× zwänge alle fünf anderen auf 8,5×, und der RTP läge trotzdem nur bei 91,9 %.
- **Roulette-Zahl am TV 3 s vor dem Stillstand.** Ohne die Zahl kann die Kugel nicht gezielt landen. Zu diesem Zeitpunkt ist kein Einsatz und kein Abbruch mehr möglich, die Handys erhalten sie erst zur Auszahlung.
- **Abbruch nicht jederzeit,** sondern nur bei offenem Ausgang. Sonst ließe sich eine verlorene Runde zurücknehmen.
- **Mehr als acht Personen** lässt die Lobby nicht zu. Zuschauer sind nur Nachzügler, die noch nicht eingestiegen sind.
- **Zusätzlich:** Felder 1–18 / 19–36, „Zurück“ beim Setzen, Hauslimit, Fußzeile „Das Haus“.

| Risiko | Gegenmittel |
|---|---|
| Kleine Jetons und Zahlen auf dem 3D-Tableau sind aus 3 m schwer lesbar | Einsatz und Ergebnis je Konto im HUD, zu `payout` Schwenk auf das Tableau |
| Ruckeln auf schwacher Laptop-Grafik | Budget aus 4.2, Auflösung sinkt über `startLoop`, keine Schattenkarten |
| Speicherlecks über viele Tischwechsel | ein Renderer, `own()` für alles außerhalb von `disposeTree`, Kontrolle über `window.__couch3d` |
| M2 ist mit drei 3D-Tischen der größte Meilenstein | Bühne, Jetons, Kamera und HUD stehen schon aus M1; Reihenfolge Blackjack, Crash, Derby, jeder Tisch für sich lauffähig |

## 8. Entschieden am 23.12.2026

1. **Nachzügler dürfen einsteigen,** mit vollem Startkredit (1.1).
2. **Die nächste Runde startet nach 10 Sekunden von selbst.** Am Server abschaltbar, seit dem 24.12.2026 ohne Knopf im Setup. Der Host kann in dieser Zeit jederzeit den Tisch wechseln oder den Abend beenden (2.1).
3. **Hauslimit je Runde:** das Zehnfache des Startkredits (1.2).
4. **Alle vier Tische laufen am TV in echtem 3D,** Handys bleiben 2D (Abschnitt 4).
