# Spec: „Cards Against Humanity“ – bitterböses Kartenpartyspiel

Stand: 20.12.2026 · Status: freigegeben, M1 bis M3 umgesetzt · Titel „Cards Against Humanity“ · intern `kind: "cah"`, Raumfeld `room.cah`

Alle spielen mit privaten weißen Antwortkarten auf eine schwarze Fragekarte am TV. 3–8 Personen, reines 2D.
Das Spielprinzip ist bekannt; Gestaltung und sämtliche Kartentexte sind eigenständig, es werden keine Karten
übernommen oder übersetzt. Seit dem 24.12.2026 trägt das Spiel im UI den Namen des Vorbilds (vorher „Kein Anstand“).
Offene Festlegungen aus dem Auftrag sind mit **[Annahme]** markiert.

## 1. Regelwerk, Phasen und Edge Cases

### 1.1 Setup (TV)

| Option | Werte | Standard |
|---|---|---|
| Modus | Karten-Zar / Demokratie | Karten-Zar |
| Zielpunktzahl | 5 / 7 / 10 | 5 |
| Timer (Auswahl und Abstimmung) | aus / 45 s / 60 s | aus |
| Decks (Mehrfachauswahl) | `bissig`, `eskalation`, `sarkasmus-light`, ggf. eigenes Deck | `bissig` + `eskalation` |
| Blanko-Joker pro Partie | 0 / 1 / 2 | 1 |
| Rando-Bot | an / aus | an bei 3 Spielern, sonst aus |
| 2-Lücken-Karten | an / aus | an |
| Hand-Reset | an / aus (1× pro Partie) | aus |
| Insider-Karten | an / aus | aus |

- **Seit dem 24.12.2026** zeigt der TV nur noch Sprache, Zielpunktzahl und Decks. Die übrigen Optionen gelten mit ihrem Standard,
  der Server nimmt sie über `setup` weiterhin an. Rando richtet sich bei jeder Partie neu nach der Spielerzahl, auch bei der Revanche.
- Mitspieler sind alle beim `start` verbundenen Spieler. Spätere Beitritte sehen „Du bist bei der nächsten Partie
  dabei.“ „Los geht’s“ nimmt nur die dann Verbundenen mit und braucht mindestens drei.
- „Los geht’s“ ist außerdem gesperrt, wenn die gewählten Decks zu klein sind: bei `n` Spielern mindestens
  `10·n + 2` weiße und 10 schwarze Karten (nach dem 2-Lücken-Filter). Der TV nennt den Grund.
- Eine Revanche übernimmt Optionen und eingeworfene Insider-Karten, Punkte und Joker beginnen neu. **[Annahme]**

### 1.2 Rundenablauf

1. **Auswahl (`select`)** – Der TV zeigt die schwarze Karte. Jeder hat **8 Handkarten** und gibt eine
   oder zwei ab. Bei `pick: 2` zählt die Reihenfolge. Eine Abgabe ist endgültig; die Vorschau zeigt vorher den
   fertigen Satz. Der Zar spielt nicht mit, im Demokratie-Modus spielen alle.
2. **Reveal (`reveal`)** – Der Server mischt die Einreichungen und vergibt neue Zufalls-IDs. Zar oder, im
   Demokratie-Modus, der Host am TV deckt mit „Nächste Karte aufdecken“ einzeln auf. Bei `pick: 2` erscheinen beide
   Karten eines Paars zusammen.
   Auch die letzte Antwort bleibt groß stehen; erst „Zur Wertung“ bzw. „Zur Abstimmung“ schaltet weiter.
3. **Kür (`judge`)** – Erst wenn alles offen liegt und weitergeschaltet ist, wählt der Zar am Handy den Sieger. Im Demokratie-Modus
   stimmen alle ab, nicht für die eigene Karte; auch wer nichts eingereicht hat, stimmt mit. Solange die
   Abstimmung läuft, ist nur sichtbar, wie viele schon abgestimmt haben.
4. **Enthüllung (`result`)** – Alle Autoren erscheinen, der Sieger erhält 1 Punkt. Danach gehen gespielte Karten auf
   den Ablagestapel, Hände werden auf 8 aufgefüllt und der Zar rotiert zum nächsten verbundenen Platz.
   Weiter geht es nach 10 s oder sofort per Knopf (Host oder Zar).
5. **Ende (`finished`)** – Sobald jemand die Zielpunktzahl erreicht, folgt nach der Enthüllung der Endstand.

```text
setup ──begin──▶ select ──alle abgegeben / Zeit / Host schließt──▶ reveal
                   ▲   └─keine Einreichung─▶ result                  │ letzte Karte gelesen
                   │                          ▲                      ▼
                   └───── Ziel nicht erreicht ┴──Sieger / Skip─── judge
                                              └─ Ziel erreicht ─▶ finished
```

`step` erhöht sich bei jedem Phasenwechsel und jeder aufgedeckten Karte, aber nicht bei fremden Abgaben oder Stimmen. Jede
Aktion nennt den erwarteten `step`. Doppelklicks und verspätete Pakete laufen dadurch ins Leere.

### 1.3 Wertung und Sonderfälle

- **Gleichstand (Demokratie):** Alle Einreichungen mit den meisten Stimmen erhalten je 1 Punkt. Ohne Stimmen gibt es
  keinen Punkt. Erreichen mehrere gleichzeitig das Ziel, gewinnen sie gemeinsam. **[Annahme]**
- **Genau eine Einreichung:** Sie wird aufgedeckt und gewinnt kampflos. **Keine Einreichung:** „Betretenes
  Schweigen“, kein Punkt, nächste Runde.
- **Zeit abgelaufen:** Wer nicht abgegeben hat, setzt aus. Es wird nichts automatisch gespielt. **[Annahme]**
- **Ohne Timer:** Der Host kann ab der ersten menschlichen Abgabe „Nachzügler überspringen“ und ab der ersten Stimme
  „Abstimmung schließen“.
- **Rando-Bot:** Legt 1–2 zufällige weiße Karten vom Nachziehstapel dazu, hat keine Hand, stimmt nicht ab, wird nie
  Zar und punktet regulär. Bis zur Enthüllung ist er nicht von anderen unterscheidbar. Gewinnt er, erscheint ein eigenes
  Spott-Banner („Rando hat nicht mal gelesen, was er spielt.“). Er kann auch die Partie gewinnen.
- **Blanko-Joker:** Ersetzt eine Lücke durch Freitext, bei `pick: 2` höchstens eine. Auch er bleibt bis zur Enthüllung
  unmarkiert. Verbraucht wird er beim Abschicken; nicht gewertete Runden (Zar-Skip) erstatten ihn.
- **Hand-Reset:** Nur in `select` vor der eigenen Abgabe, nicht für den Zar. Die alte Hand geht auf den Ablagestapel,
  dann werden 8 neue Karten gezogen.
- **Insider-Karten:** Jeder darf im Setup 1–3 weiße Karten einwerfen und wieder zurückziehen. Der TV zeigt nur
  die Gesamtzahl, das Handy nur die eigenen Texte. Wird die Option ausgeschaltet, bleiben sie draußen.
- **Leerer Stapel:** Der Ablagestapel wird gemischt und zum neuen Nachziehstapel, getrennt für Schwarz und Weiß.
  Karten auf Händen und auf dem Tisch bleiben außen vor. Die Mindestgröße aus 1.1 garantiert, dass es immer reicht.
- **Freitext** (Blanko und Insider): Server normalisiert (NFC, Steuer-, Zero-Width- und Bidi-Zeichen entfernen,
  Whitespace zusammenfassen, trimmen), verlangt 1–120 Zeichen und lehnt `___` ab. Escaped wird beim Anzeigen durch
  React; kein `dangerouslySetInnerHTML` und kein zusätzliches HTML-Escaping am Server, sonst stünde `&amp;` auf der Karte.

### 1.4 Verbindungsabbrüche

| Fall | Verhalten |
|---|---|
| Spieler offline in `select` / Abstimmung | 15 s Schonfrist (gesperrtes Handy), danach wartet niemand mehr. Kommt er vor Phasenende zurück, darf er noch. Abgegebene Karten bleiben im Spiel und können gewinnen. |
| Alle Spieler offline | Runde und Timer warten, keine Leerrunden. Eine Auswahl schließt ohne Timer nur mit mindestens einer menschlichen Abgabe. |
| Zar offline in `reveal` | TV zeigt dem Host „Für den Zar aufdecken“. Kommt der Zar zurück, übernimmt er wieder. |
| Zar offline in `judge` | TV zeigt „Runde ohne Wertung überspringen“: kein Punkt, Zar rotiert. Der Host kürt nicht selbst, er spielt meist mit. |
| Weniger als 2 Spieler online | Nach `result` kein Auto-Weiter; „Warten auf Mitspieler“. |
| TV offline | Timer und Aktionen pausieren, Handys zeigen „Fernseher getrennt“. |
| Reconnect | Server schickt die vollständige Ansicht: Hand, eigene Abgabe, Phase, Joker. Nur ein noch nicht abgeschickter Entwurf geht verloren. |
| Host beendet das Spiel | Vorhandenes `leave(id)` in jeder Phase; `dispose()` stoppt alle Timer. |

## 2. Decks

### 2.1 JSON-Schema

Eine Datei pro Pack unter `src/server/cah/decks/<id>.json`:

```json
{
  "id": "bissig",
  "title": "Bissig",
  "note": "Rabenschwarzer Alltag",
  "black": [{ "id": "bissig-b001", "pick": 1, "text": "… Diagnose: ___." }],
  "white": [{ "id": "bissig-w001", "text": "betrunkene Sprachnachrichten an die eigene Chefin" }]
}
```

Geprüft wird beim Laden (`decks.ts`) und im Test:

- IDs sind über alle Packs eindeutig und beginnen mit der Pack-ID; Texte sind nach Normalisierung ohne Duplikate.
- Anzahl `___` = `pick` (1 oder 2). Schwarz höchstens 140, Weiß höchstens 60 Zeichen.
- Nach jeder Lücke folgt direkt ein Satzzeichen; weiße Karten enden ohne Satzzeichen.

**Eigenes Deck:** `src/server/cah/decks/custom.local.json` im selben Format (`"id": "custom"`), per `.gitignore`
ausgeschlossen. Es wird bei jedem neuen Spiel frisch gelesen, ein Serverneustart ist nicht nötig. Ist es vorhanden und
gültig, erscheint es als zusätzliches Pack; ist es fehlerhaft, wird es mit verständlicher Log-Meldung ausgelassen.

**`insider-vorlage`** ist kein JSON-Deck, sondern ein Pack im Speicher der Partie. Es wird allein über die Option
„Insider-Karten“ geschaltet und beim Beenden des Spiels verworfen.

### 2.2 Umfang

| Pack | Schwarz (davon `pick: 2`) | Weiß | Standard |
|---|---|---|---|
| `bissig` | 38 (8) | 95 | an |
| `eskalation` | 28 (6) | 70 | an |
| `sarkasmus-light` | 24 (4) | 85 | aus |
| **Summe** | **90 (18)** | **250** | |

`eskalation` allein reicht nach der Formel aus 1.1 für höchstens 6 Spieler, die übrigen Packs einzeln für 8.

### 2.3 Schreibregeln

- **Grammatik:** Lücken stehen im Akkusativ, artikellos-neutral oder nach einem Doppelpunkt, nie im Dativ oder Genitiv
  und nie als Subjekt eines gebeugten Verbs. Weiße Karten sind Nominalphrasen mit gleicher Form in Nominativ und Akkusativ: feminin,
  neutral, Plural oder artikellos. Also nicht „ein Chef, der …“ (es hieße „einen“).
- **Schreibweise:** Weiße Texte stehen so im JSON, wie sie mitten im Satz stehen. Einzeln und am Satzanfang macht
  `capital()` den ersten Buchstaben groß.
- **Länge:** weiße Karten möglichst 2–6 Wörter und höchstens 60 Zeichen, damit auch `pick: 2` am TV groß bleibt. Nebensätze nur,
  wenn sie die Pointe sind.
- **Ton:** trocken, derb, konkret, ohne Erklärung der Pointe und ohne moralischen Zeigefinger. Keine braven Füllkarten: Jede Karte
  muss allein schon unangenehm sein. Das gilt für das ganze Deck, nicht nur für die ersten zwanzig.
- **Themen:** Es gibt keine Tabuthemen. Neben Tod, Sex, Familie und Arbeit gehören auch Religion, Herkunft, Behinderung und
  Sexualität ausdrücklich dazu, samt Klischees und derben Witzen.
- **Zielrichtung:** Die Pointe trifft Verhalten, Institutionen, Doppelmoral, das Klischee selbst oder die Leute am Tisch. Die
  mitgelieferten Packs beschimpfen Menschen nicht wegen Herkunft, Religion, Behinderung oder Sexualität. Außerdem nichts Sexuelles mit
  Minderjährigen und keine realen Privatpersonen.

### 2.4 Tonalitäts-Probe

**Schwarz**

| ID | Pick | Text |
|---|---|---|
| `bissig-b001` | 1 | Nach zehn Sitzungen hat auch meine Therapeutin aufgegeben. Diagnose: ___. |
| `bissig-b002` | 1 | Aus Wertschätzung gibt es dieses Jahr statt einer Gehaltserhöhung ___. |
| `eskalation-b001` | 1 | Auf Opas Beerdigung gab es drei Dinge: Streuselkuchen, Streit ums Erbe und ___. |
| `eskalation-b002` | 1 | Schatz, wir müssen reden. Dein Browserverlauf war harmlos, bis auf ___. |
| `eskalation-b003` | 2 | Erst wollte ich nur ___. Drei Stunden später erklärte ich der Notaufnahme ___. |

**Weiß**

| ID | Text |
|---|---|
| `bissig-w001` | betrunkene Sprachnachrichten an die eigene Chefin |
| `bissig-w002` | Omas Pflegegrad als Geschäftsmodell |
| `eskalation-w001` | das Wunschkind, das inzwischen keiner mehr wollte |
| `eskalation-w002` | eine Organspende, die man gern zurückhätte |
| `eskalation-w003` | Versöhnungssex aus reiner Terminnot |

Im Einsatz:

- „Aus Wertschätzung gibt es dieses Jahr statt einer Gehaltserhöhung **eine Organspende, die man gern zurückhätte**.“
- „Auf Opas Beerdigung gab es drei Dinge: Streuselkuchen, Streit ums Erbe und **Versöhnungssex aus reiner Terminnot**.“
- „Nach zehn Sitzungen hat auch meine Therapeutin aufgegeben. Diagnose: **das Wunschkind, das inzwischen keiner mehr
  wollte**.“

## 3. Dateistruktur und Protokoll

### 3.1 Neue Dateien

```text
src/shared/cah.ts              Typen, Konstanten, cleanText(), fill(), capital()
src/server/cah/cah.ts          Klasse Cah: Phasen, Regeln, Timer, view(seat)
src/server/cah/decks.ts        Laden, Prüfen, Nachzieh- und Ablagestapel
src/server/cah/decks/*.json    bissig, eskalation, sarkasmus-light
src/client/cah/CahGame.tsx     Weiche Host/Spieler
src/client/cah/Screen.tsx      TV: Setup, Runde, Endstand
src/client/cah/Pad.tsx         Handy
src/client/cah/Card.tsx        schwarze/weiße Karte mit Flip
src/client/cah/sound.ts        vier Klänge (flip, winner, rando, plop) und useCahSound()
src/client/cah/cah.css         alles unter .cah gescoped
tests/cah.test.ts
```

### 3.2 Änderungen an bestehenden Dateien

| Datei | Änderung |
|---|---|
| `src/shared/protocol.ts` | `View.cah`, `kind: "cah"` in `start`, Event `cah` |
| `src/server/lobby.ts` | Platzlimit bleibt unverändert. Nötig ist aber die Registrierung wie bei jedem Spiel: Feld in `Room`, beide Views, `character`-Sperre, `start` (mindestens 3 Online-Spieler, altes Spiel mit `dispose()` abräumen, Setup übernehmen), `leave`, Event-Handler |
| `src/shared/gameCatalog.ts` | Eintrag (Kategorie `show`, 3–8 Personen) und `allGameKinds` |
| `src/client/main.tsx` | Routing und `gameId`-Kette für das Einstellungsmenü |
| `src/client/GameMenu.tsx`, `settings.ts` | Kein Codebedarf: Menü erhält die ID aus `main.tsx`, Klänge nutzen `output(ctx)` |
| `src/client/music.ts` | Track `cah` (ruhiger Late-Night-Groove), in `reveal` und `judge` leise (`calm`) |
| `tests/leave.test.ts` | `"cah"` in `fields`, `["cah", 3]` in `kinds` |
| `tests/music.test.ts` | `"cah"` in der Liste der erwarteten Tracks, sonst schlägt der Test fehl |
| `.gitignore`, `README.md` | `*.local.json` im Deck-Ordner; Regeln, eigenes Deck und tatsächlich ausgeführte Prüfungen |

### 3.3 Event und Aktionen

Wie `tavern`: ein Event, eine Union. Der Platz kommt immer aus der Sitzung, der Rest gilt als ungeprüft.

```ts
// ClientEvents
cah: (id: string, step: number, action: CahAction) => void;

export type CahAction =
  // Host
  | { type: "setup"; setup: CahSetup }
  | { type: "begin" }
  | { type: "close" }                         // Nachzügler überspringen / Abstimmung schließen
  | { type: "skip" }                          // nur judge mit Zar offline
  // Zar; Host im Demokratie-Modus oder bei Zar offline
  | { type: "reveal" }
  | { type: "next" }                          // result: Host oder Zar
  // Spieler
  | { type: "insider"; texts: string[] }      // Setup: ersetzt die eigenen Karten, 0–3
  | { type: "submit"; cards: CahPick[] }      // Reihenfolge = Lücke 1, 2
  | { type: "mulligan" }
  | { type: "pick"; submission: string }      // Zar kürt bzw. Stimme abgeben
  | { type: "react"; kind: CahReaction };

export type CahSetup = {
  mode: "czar" | "vote";
  target: 5 | 7 | 10;
  clock: 0 | 45 | 60;
  decks: string[];                            // Pack-IDs ohne insider-vorlage
  blanks: 0 | 1 | 2;
  rando: boolean;
  pairs: boolean;                             // 2-Lücken-Karten
  mulligan: boolean;
  insider: boolean;
};
export type CahPackInfo = { id: string; title: string; note: string; black: number; white: number };
export type CahPick = { card: string } | { blank: string };
export type CahReaction = "bodenlos" | "autsch" | "hahaha";
```

`submit` gilt nur bei genau `pick` Einträgen, verschiedenen Karten aus der eigenen Hand und höchstens einem Blanko mit
Restguthaben. Ungültiges wird still ignoriert.

### 3.4 Ansicht

```ts
export type CahPhase = "setup" | "select" | "reveal" | "judge" | "result" | "finished";
export type CahAuthor = number | "rando";

export type CahView = {
  id: string;
  phase: CahPhase;
  round: number;
  step: number;
  paused: boolean;
  waiting: boolean;                           // zu wenige online
  mode: "czar" | "vote";
  target: 5 | 7 | 10;
  czar?: number;
  black?: { text: string; pick: 1 | 2 };
  clock?: { left: number; total: number };
  seats: { seat: number; name: string; character: number; online: boolean; points: number; done: boolean }[];
  rando?: { points: number };
  submissions?: {
    id?: string;                              // ab Aufdecken
    texts?: string[];                         // ab Aufdecken
    author?: CahAuthor;                       // erst ab result
    votes?: number;                           // erst ab result (Demokratie)
  }[];
  winners?: string[];                         // result: Einreichungs-IDs
  champions?: CahAuthor[];                    // finished
  setup?: CahSetup & { packs: CahPackInfo[]; insiderCount: number; problem?: string };
  reactions?: { n: number; kind: CahReaction }[]; // nur Host, letzte 8
  me?: {                                      // nur Handy, nur eigene Daten
    hand: { id: string; text: string }[];
    blanks: number;
    mulligan: boolean;
    insider?: string[];
    submitted?: string[];
    own?: string;                             // eigene Einreichung, sobald aufgedeckt
    voted?: string;
  };
};
```

**Privatsphäre:** `Cah.view(seat)` ist die einzige Stelle, an der Ansichten entstehen. Die Felder werden einzeln aufgebaut,
nie per Spread aus internen Objekten. Der Host erhält kein `me`. Verdeckte Einreichungen sind leere Objekte; Blanko- und
Bot-Herkunft steht vor `result` in keiner Ansicht, auch nicht beim Zar. Dass jemand abgegeben hat (`done`), ist öffentlich.

**Zeitsteuerung:** Ein 500-ms-Takt wie in `tavern` prüft Anwesenheit, Schonfrist und Fristen. Er ruft `notify()` nur bei
einer Änderung auf. Reaktionen haben am Server 2 s Cooldown pro Platz und gelten nur in `reveal`, `judge` und `result`.

## 4. TV und Handy

### 4.1 TV (1280 × 720, aus 3 m lesbar)

Schwarze Bühne mit schmalem Lichtkegel, weiße Karten als hellste Fläche. Gold nur für Punkte und Sieger, Rot nur für
Zar und Rando. Kein Three.js.

```text
┌────────────────────────────────────────────────────────────┐
│ Runde 4 · Zar: Ben                          Ziel 5 · 0:32 │
│                                                            │
│   ┌───────────────┐      ┌───────────────┐                 │
│   │ SCHWARZE      │      │ weiße Karte   │   ▢ ▢ ▢ ▢       │
│   │ KARTE  ___    │      │ im Reveal     │   noch verdeckt │
│   └───────────────┘      └───────────────┘                 │
│                                  [Nächste Karte aufdecken] │
│ ⚙  [Ada 2] [Ben ♛ 1] [Cem 3 ✓] [Rando 1]                   │
└────────────────────────────────────────────────────────────┘
```

- **Auswahl:** schwarze Karte groß (40–64 px, nach Textlänge), Abgaben als verdeckte Karten, Haken am Avatar.
- **Reveal:** CSS-`rotateY`-Flip der aktuellen Karte, ältere wandern verkleinert in die Reihe. Reaktionen steigen am
  Rand auf, ohne Namen.
- **Kür:** schwarze Karte als Kopfzeile, darunter alle Einreichungen nummeriert im 3×3-Raster (maximal 9), damit man
  „die Vier“ sagen kann. Text ab 22 px; nur zwei lange Texte zusammen dürfen ab sieben Einreichungen auf 20 px sinken.
- **Enthüllung:** Siegerkarte mit Goldrand, Avatare an allen Karten, ggf. Rando-Banner.
- Punkteleiste mit `Avatar` und Platzfarben aus `Booths.tsx`; links unten bleiben 72 px für das Zahnrad frei.
- `prefers-reduced-motion`: Überblenden statt Drehen.

### 4.2 Handy (390 × 844)

- **Setup:** Wartetext; mit aktiver Option bis zu drei Insider-Felder mit Zeichenzähler.
- **Antwort wählen:** oben die schwarze Karte als Live-Satz mit eingesetzten Antworten, darunter die 8 Karten als
  Liste (mindestens 52 px hoch) und der Blanko-Joker mit Restzahl. Bei `pick: 2` tragen gewählte Karten `1` / `2`;
  erneutes Antippen nimmt sie zurück. Fester Knopf „Abschicken“ unten. Hand-Reset mit Rückfrage.
- **Warten:** eigene Abgabe, danach drei Reaktionsknöpfe mit sichtbarem Cooldown.
- **Zar-Regie:** während der Auswahl „Du richtest diese Runde“. Im Reveal der aktuelle Text zum Vorlesen und ein großer
  Aufdecken-Knopf, in der Kür die nummerierte Liste mit zweitem Tippen zum Bestätigen.
- **Abstimmung:** dieselbe Liste, die eigene Karte ist gesperrt und beschriftet. Auch der Server lehnt sie ab.
- Offline oder `paused`: alle Aktionen deaktiviert, Status sichtbar. Statuswechsel per `aria-live`.

### 4.3 Audio (nur TV)

`flip` (kurzes Papierrauschen), `winner` (kleiner Stinger), `rando` (schiefer Spott-Ton), `plop` (dezent bei Reaktionen). Synthetisch per Web Audio,
Ausgang über `output(ctx)` aus `settings.ts`, ausgelöst nur durch neue `step`-Werte und nie beim Wiederverbinden.

## 5. Meilensteine

Während M1–M3 laufen nur `npm run typecheck` und gezielte Tests:
`node --test tests/cah.test.ts tests/leave.test.ts`, bei Änderungen an Katalog oder Musik zusätzlich
`tests/catalog.test.ts` und `tests/music.test.ts`. `npm test` und `npm run build` laufen einmal am Ende von M3.

**M1 – Spielbare Zar-Runde.** Protokoll, Lobby, Katalog, Server-Engine mit `pick: 2`, Disconnect-Regeln, Deck-Lader,
Pack `bissig` komplett, TV und Handy funktional.
*Fertig, wenn* drei Handys eine Partie samt Revanche spielen können und `leave` in jeder Phase greift.

#### Umsetzungsstand M1

- Umgesetzt wie beschrieben, das Setup bietet nur die wirksamen Optionen: Zielpunktzahl, Decks (bisher `bissig`) und 2-Lücken-Karten.
  Die Typen in `src/shared/cah.ts` enthalten deshalb noch keine M2-Felder; `CahAuthor` ist bis dahin eine Platznummer.
- Während `select` ist `submissions` leer; den Fortschritt zeigt nur `done`. So verrät auch die Reihenfolge nichts.
- Knöpfe für den Host sitzen oben rechts statt unter der Bühne, damit das Raster der Kür bei 1280 × 720 mehr Höhe hat.
- Bis M3 läuft die Lobby-Musik weiter, eigene Klänge fehlen noch.

**M2 – Modi und Upgrades.** Demokratie, Rando-Bot, Blanko-Joker, Hand-Reset, Insider-Karten, Timer, eigenes Deck, Reaktionen.
*Fertig, wenn* jede Setup-Option wirkt und eine Revanche sie behält.

#### Umsetzungsstand M2

- Alle Setup-Optionen aus 1.1 wirken und sind im Protokoll (`CahSetup`, `CahAction`, `CahView`) wie in 3.3 und 3.4 abgebildet. `CahView.winner`
  wurde zu `winners: string[]`, `CahAuthor` ist `number | "rando"`. Eine Revanche übernimmt Optionen und Insider-Karten über `Cah.carry()`.
- Demokratie: Der Host deckt auf (`reveal`), jede Stimme ist endgültig, der Server lehnt die eigene Karte ab. Im Demokratie-Modus zeigt `done`
  während der Abstimmung, wer schon abgestimmt hat; Stimmen und Autoren erscheinen erst in `result`. Der Host kann ab der ersten Stimme schließen.
- Timer (`clock`) gilt für `select` und die Abstimmung, nicht für die Kür des Zars. Er wartet, solange kein Spieler online ist, und läuft nicht bei
  getrenntem TV. Ohne Einreichung endet `select` nach Ablauf mit „Betretenes Schweigen“, ohne Stimmen die Abstimmung ohne Punkt.
- Rando legt erst beim Wechsel in `reveal` nach und nur, wenn mindestens ein Mensch eingereicht hat. Joker-Erstattung gibt es nur beim Zar-Skip.
- Hand-Reset legt die alte Hand auf den Ablagestapel und zieht danach neu; die Mindestgröße aus 1.1 reicht dafür aus. Insider-Karten zählen nur für die beim Start verbundenen Spieler.
- Eigenes Deck: `loadCustom()` in `decks.ts`, Eintrag in `.gitignore`. Reaktionen: Cooldown über die Taktuhr des Servers, am Handy zusätzlich sichtbar abgeblendet.
- Das Gerüst für die Reaktionen am TV (aufsteigende Zeichen) und die Spott-Banner sind umgesetzt; Klänge folgen in M3. Nicht im Browser geprüft.
- Der Demokratie-Modus hat jetzt automatische Tests (`tests/cah.test.ts`), zusätzlich zu den vier Punkten des Test-Scopes.

**M3 – Inhalt und Politur.** Packs `eskalation` und `sarkasmus-light`, Sprachdurchgang über alle Karten, Flips, Klänge,
Musik, README. Sichtprüfung bei 1280 × 720 und 390 × 844, dann einmalig Gesamtsuite und Build.

#### Umsetzungsstand M3

- Packs wie in 2.2: `eskalation` 28 (6) / 70 und `sarkasmus-light` 24 (4) / 85, zusammen mit `bissig` 90 (18) schwarz und 250 weiß. Die Tonalitäts-Proben aus 2.4 stehen unverändert in `eskalation`. Die Schreibregeln aus 2.3 gelten; `deckProblems` und der Test prüfen Form, Länge und Duplikate auch über Packs hinweg. Der Sprachdurchgang ist mein eigener; ein Gegenlesen durch Menschen steht aus.
- Deck-Auswahl: Der Server lehnt eine leere Deckliste ab, der TV sperrt das letzte aktive Pack und zeigt je Pack Schwarz- und Weißzahl. Das Setup ist ein vierspaltiges Raster, damit „Los geht’s“ bei 1280 × 720 sichtbar bleibt. Der Joker heißt dort „Blanko-Joker je Kopf“ mit 0/1/2.
- Ton: `src/client/cah/sound.ts` mit eigenem AudioContext über `output(ctx)`; `useCahSound` vergleicht aufeinanderfolgende Host-Ansichten (aufgedeckte Karte, Wechsel nach `result`, neue Reaktion) und schweigt beim ersten Stand. Der Rando-Sieg ersetzt den Stinger durch das Womp-Womp. `dispose()` läuft beim Verlassen. Musik: Track `cah` in `music.ts`, `calm` in `reveal` und `judge`, `rush` in den letzten fünf Sekunden eines Timers.
- Bühne: Flip mit Einschub und Schatten, ältere Karten als nummerierte Rückseiten in der Reihe, Karten der Kür erscheinen gestaffelt, Reaktionen als große Pillen mit größerer Streuung. `prefers-reduced-motion` ersetzt alles durch Überblenden, Reaktionen bleiben 2,6 s stehen.
- Abweichungen von M2 bleiben bestehen: kein Timer für die Kür, Haken bei der Abstimmung am TV, 15 s Schonfrist.
- Nicht erreicht: Klänge wurden nicht gehört, Reduced-Motion nicht im Browser geprüft, kein Lauf mit acht Handys. Ein Klick-Rennen im Setup (zweiter Klick vor der Antwort auf den ersten) überschreibt die erste Änderung, weil `change` auf der zuletzt gesehenen Ansicht aufbaut; von Hand nicht zu erreichen.

### Test-Scope

Keine Simulationen, kein Browser-Skript, keine eigene Leak-Suite. `tests/cah.test.ts` enthält nur:

1. Deck-Prüfung nach 2.1; ab M3 auch die Mindestzahlen (80 schwarz, 220 weiß).
2. Ein Rundendurchlauf im Zar-Modus mit `pick: 2`, Reveal, Kür, Punkt, Nachziehen und Zar-Wechsel. Dabei enthält keine
   Ansicht eine fremde Hand oder vor `result` einen Autor.
3. Rando-Bot reicht ein und kann punkten (ab M2).
4. Zar offline: Host deckt auf und überspringt; ohne Offline-Status bleiben beide Aktionen wirkungslos.

Dazu der Eintrag in `tests/leave.test.ts`. Für M2 kamen Tests zu Freitext, Joker, Rando, Timer, Demokratie, Hand-Reset, Insider und Reaktionen hinzu (siehe Umsetzungsstand M2); ein Browserdurchlauf steht noch aus.
