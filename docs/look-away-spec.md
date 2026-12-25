# Spec: „Look Away“ – schau bloß nicht in dieselbe Richtung

Stand: 25.12.2026 · Status: M1 bis M4 umgesetzt, Probespiel am echten TV steht aus · Titel „Look Away“ (nur in `src/shared/gameCatalog.ts`) · intern `kind: "lookaway"`, Raumfeld `room.lookaway`, Wurzelklasse `.lookaway`, CSS-Präfix `la-`

In jedem Takt wählen alle geheim eine von vier Blickrichtungen. Bei „1 – 2 – 3!“ drehen sich am Fernseher alle Köpfe gleichzeitig. Wer in dieselbe Richtung schaut wie der Ansager oder der Fänger, ist raus. 2–8 Personen, reines 2D.
Technische Vorlagen sind Punktlandung (Takt mit ersetzbarer Uhr, Neustart nach Ausfall) und das Reaktionsduell (Bausteine aus `show/`). Eigene Festlegungen sind mit **[Annahme]** markiert, die Entscheidungen vom 25.12.2026 mit **[Entscheidung n]**, siehe Kapitel 8.

**Nicht enthalten:** weitere Optionen am TV, Leben, Power-ups, Aufgaben für Ausgeschiedene, Statistiken, 3D.

## 1. Regeln und Ablauf

### 1.1 Setup (TV)

| Option | Werte | Standard |
|---|---|---|
| Modus | `Alle vs. Ansager` · `1 vs. Alle` | `Alle vs. Ansager` |
| Runden | `1` · `3` · `5` | `1` |

- „Los geht’s“ braucht zwei verbundene Mitspieler (Menschen oder Bots) und legt die Teilnehmer fest. Wer später kommt, schaut zu: „Du bist bei der nächsten Partie dabei.“
- „Revanche“ im Endstand übernimmt beide Optionen und startet sofort mit neuer ID und null Punkten.

### 1.2 Zustandsautomat

```text
setup ─begin─▶ choose ─▶ reveal ─┬─ mehr als eine Person übrig ─▶ choose (nächster Takt)
                 ▲               ├─ Runde vorbei, weitere folgt ─▶ roundEnd ─▶ choose (Takt 1)
                 └─ TV war weg   └─ letzte Runde vorbei ─────────▶ finished
```

| Phase | Dauer | Inhalt |
|---|---|---|
| `choose` | Auftakt + 3 s Wahlzeit + 150 ms Nachlauf | Auftakt: 2,5 s im ersten Takt einer Runde, sonst 1 s. Er zeigt Takt, Fänger und gesperrte Richtungen, wählen geht noch nicht. |
| `reveal` | 2,4 s | „3!“, Köpfe schnappen herum, ab 0,9 s Treffer, ab 1,5 s klappen Boxen weg |
| `roundEnd` | 4 s | Rundensieger und Punktestand, nur wenn noch eine Runde folgt |
| `finished` | – | Sieger, Rangliste, „Revanche“, „Zur Spielauswahl“ |

- Nach der letzten Runde geht es immer direkt in `finished`, also auch bei `rounds === 1` ohne Zwischenscreen.
- **Der Takt ist fest.** Auch wenn alle gewählt haben, läuft die Zeit bis „3!“ weiter, sonst ginge der Rhythmus verloren. **[Annahme]**
- Der Nachlauf gleicht das WLAN aus: Am Handy endet die Zeit nach 3,0 s, der Server nimmt Eingaben bis 3,15 s an. Die drei Schläge am TV liegen gleichmäßig bei 1,05 s, 2,10 s und 3,15 s.
- `step` steigt bei jedem Phasenwechsel und bei jedem Neustart eines Takts. Jede Aktion nennt den erwarteten `step`, Verspätetes läuft ins Leere.

### 1.3 Wahl

- Der erste Tipp gilt und lässt sich nicht ändern. So bleibt am Handy nichts stehen, was die Wahl verrät. **[Annahme]**
- Wer nicht wählt oder getrennt ist, bekommt bei „3!“ eine zufällige offene Richtung (`auto`). Niemand gewinnt durch Nichtstun, und niemand blockiert die Runde. **[Annahme]**
- Gesperrte Richtungen kann niemand wählen, auch nicht Ansager und Fänger.

### 1.4 Die beiden Modi

**Alle vs. Ansager:** Den Ansager spielt der Server. Er zieht unter den offenen Richtungen mit gleicher Wahrscheinlichkeit. **[Entscheidung 3]**

**1 vs. Alle:** Jeden Takt ist jemand anderes unter den Überlebenden der Fänger. Er wählt wie alle anderen am Handy und ist in diesem Takt selbst sicher. **[Entscheidung 1]**

- Die Reihenfolge wird je Runde ausgelost und dann der Reihe nach durchlaufen, Ausgeschiedene fallen heraus.
- Zu zweit wechseln sich beide ab: Wer als Fänger trifft, gewinnt.
- Der Wechsel je Takt hält beide Modi unter derselben Siegbedingung und funktioniert auch mit einer Runde.

### 1.5 Ausscheiden, Sieg und Gleichstand

`resolve()` in `src/shared/lookaway.ts` ist die einzige Wertung und eine reine Funktion:

```text
erwischt = alle im Takt, außer dem Fänger, deren Richtung = Richtung des Ansagers oder Fängers
alle Übrigen erwischt (nur Ansager-Modus) → niemand scheidet aus, „Alle erwischt – Stechen!“  [Entscheidung 2]
```

- Die Runde endet, sobald genau eine Person übrig ist. Sie gewinnt.
- **Notbremse:** Nach Takt 12 gewinnen alle, die noch stehen, gemeinsam. Das trifft mit Eskalation höchstens 1 % der Runden.
- **Platz** beim Ausscheiden: Zahl der Überlebenden nach dem Takt + 1. Wer gemeinsam fliegt, teilt sich den Platz.
- **Punkte** je Runde: Zahl der Personen, die in einem früheren Takt ausgeschieden sind. Bei acht Personen bekommt der Sieger 7, wer im ersten Takt fliegt 0.
- Bei einer Runde zeigt der Endstand Plätze, bei 3 und 5 Runden Punkte. Gleichstand an der Spitze ist ein geteilter Sieg.

### 1.6 Eskalation (M2)

Ab Takt 5 sind in jedem Takt zwei zufällig gezogene Richtungen gesperrt. Die Trefferchance steigt dadurch von 25 % auf 50 %.
`openCount(takt)` in `src/shared/lookaway.ts` ist die einzige Stelle dafür. Welche Richtungen gesperrt sind, sehen TV und Handys ab Beginn des Auftakts.

Berechnete Dauer einer Runde mit den Zeiten aus 1.2, zufälliger Wahl und Stechen:

| | 2 Personen | 4 Personen | 8 Personen |
|---|---|---|---|
| Alle vs. Ansager, Schnitt | 2,6 Takte, 18 s | 4,3 Takte, 29 s | 5,8 Takte, 39 s |
| 1 vs. Alle, Schnitt | 3,4 Takte, 24 s | 5,2 Takte, 36 s | 6,6 Takte, 44 s |
| 1 vs. Alle, 90 % der Runden enden bis | 41 s | 54 s | 60 s |

## 2. Dateien und Registrierung

```text
src/shared/lookaway.ts                Typen, alle Spielwerte, openCount, leadOf, resolve
src/server/lookaway.ts                Klasse LookAway: 50-ms-Takt, act(), view(), carry(), dispose()
src/server/bots/games/lookaway.ts     Bot-Adapter
src/client/lookaway/LookGame.tsx      Weiche TV/Handy
src/client/lookaway/Screen.tsx        TV: Setup, Kopfzeile, Boxen, Zwischenstand, Endstand
src/client/lookaway/Caller.tsx        Ansager als SVG bzw. Fänger als großer Avatar
src/client/lookaway/Lights.tsx        Canvas hinter den Boxen: Bühne, Scheinwerfer, Teilchen
src/client/lookaway/Pad.tsx           Handy: Steuerkreuz, Status, Zuschauer
src/client/lookaway/timeline.ts       reine Funktionen: Schlag, Kopf- und Boxhaltung aus Phase und Zeit
src/client/lookaway/{cues,sound}.ts   Ton (M2)
src/client/lookaway/lookaway.css
tests/lookaway.test.ts                (M4)
```

Aus `src/client/show/parts.tsx` kommen `Setup`, `Ranks`, `Encore`, `PadHead`, `Wait`, `Lost` und `hue`, die Platzfarben also aus `duel/Booths.tsx`. `useAutoSeats` wird nicht gebraucht, weil alle acht Plätze mitspielen.

| Datei | Änderung | ab |
|---|---|---|
| `src/shared/protocol.ts` | `View.lookaway`, `"lookaway"` in `start` und `OrderEvent`, Event `lookaway(id, step, action)` | M1 |
| `src/shared/gameCatalog.ts` | Eintrag in `show`: 2–8, „1–4 Min.“, Tags `2D`, `Bluff`, `Tempo`; dazu `allGameKinds` | M1 |
| `src/server/lobby.ts` | `Room`, `gameFields`, beide Zweige von `view()`, Fall in `dispatch`, `kind`-Prüfung, Startzweig mit sofortigem `begin` nach einer Vorpartie, Aufräumen in `lobby`, im allgemeinen Teil von `start` und in `leave` | M1 |
| `src/server/desk.ts` | Fall für das Handy mit Host-Rechten: beide Optionen, „Los geht’s“, „Revanche“ | M1 |
| `src/server/bots/types.ts`, `registry.ts` | `GameField`, `gameEvents`, Adapter; nicht in `tvFields` | M1 |
| `src/client/main.tsx` | Routing und `gameId`-Kette | M1 |
| `src/client/Character.tsx` | Klasse `face-turn` an der inneren Gruppe mit Augen und Mund, ohne Wirkung auf andere Spiele | M1 |
| `src/client/music.ts` | Track `lookaway`, Zweig in `resolveMusic`; bis dahin läuft die Lobby-Musik | M2 |
| `tests/leave.test.ts`, `tests/bots.test.ts` | je ein Eintrag, `bots.test.ts` verlangt ihn für jeden Adapter | M1 |
| `tests/music.test.ts` | Track in der Liste und Fälle für `resolveMusic` | M2 |
| `README.md`, `CLAUDE.md` | Regeln, ausgeführte Prüfungen, Architekturabsatz | M4 |

`tests/catalog.test.ts` und `tests/remote.test.ts` leiten alles aus dem Katalog ab und brauchen keine Änderung.

## 3. Server

### 3.1 Klasse

```ts
new LookAway(roster, notify, online, previous?: { mode: LookMode; rounds: LookRounds },
             options?: { rng?: Rng; now?: () => number; timer?: boolean })
```

- `act(seat, step, action)` ist der einzige Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft und wird feldweise gelesen. Unpassendes wird still ignoriert.
- Ein einziger Takt von 50 ms prüft alle Fristen. Zufall kommt aus `Rng` (`src/server/tavern/rng.ts`), in Partien also aus `node:crypto`.
- `notify()` bei Phasenwechsel, jeder neuen Wahl (`locked`), Wechsel von `paused` und Änderungen im Setup.
- `dispose()` stoppt den Takt, auch beim Eintritt in `finished`.

### 3.2 Aktionen und Ansicht

```ts
export type LookDir = "up" | "down" | "left" | "right";
export type LookMode = "caller" | "catcher"; // Alle vs. Ansager, 1 vs. Alle
export type LookRounds = 1 | 3 | 5;

export type LookAction =
  | { type: "setup"; mode?: LookMode; rounds?: LookRounds } | { type: "begin" } // Host, nur setup
  | { type: "look"; dir: LookDir }; // Mitspieler im Takt, nur choose nach dem Auftakt

export type LookView = {
  id: string; step: number;
  phase: "setup" | "choose" | "reveal" | "roundEnd" | "finished";
  paused?: "tv" | "players";
  mode: LookMode; rounds: LookRounds; round: number; takt: number;
  elapsed: number;       // ms seit Beginn der Phase, läuft auf den Clients lokal weiter
  blocked: LookDir[];    // gesperrt in diesem Takt
  catcher?: number;      // Platz des Fängers, nur im Modus catcher in choose und reveal
  seats: { seat: number; name: string; character: number; online: boolean;
           alive: boolean; locked: boolean; points: number; place?: number }[];
  look?: {               // ausschließlich in reveal
    caller: LookDir;     // Ansager oder Fänger
    seats: { seat: number; dir: LookDir; caught: boolean; auto?: true }[]; // ohne den Fänger
    spared?: true;       // alle erwischt, niemand raus
  };
  winners?: number[];    // roundEnd: Rundensieger, finished: Gesamtsieger
};
```

### 3.3 Zero-Leak

**Es gibt nur eine Ansicht, und sie ist für alle gleich.** `view()` unterscheidet nicht nach Platz, TV, Handys, Zuschauer, Host-Rechte und Bots sehen dasselbe. Was dort steht, ist öffentlich.

| Information | bis „3!“ | in `reveal` |
|---|---|---|
| Wer schon gewählt hat (`locked`) | öffentlich | öffentlich |
| Gesperrte Richtungen, Fänger des Takts | öffentlich | öffentlich |
| Richtung eines Mitspielers oder des Fängers | **nirgends**, auch nicht am eigenen Handy | öffentlich |
| Richtung des Ansagers | **existiert noch nicht**, sie wird erst beim Wechsel zu `reveal` gezogen | öffentlich |
| `auto` (nicht gewählt) | nur als fehlendes `locked` | öffentlich |

- Die Wahl liegt nur in `#looks: Map<number, LookDir>`. Allein der Wechsel zu `reveal` liest sie, danach ist sie leer.
- Auch das eigene Handy bekommt seine Richtung nicht zurück. Nach dem Wiederverbinden steht dort nur „Gewählt“.
- Keine Richtung in Logs oder Fehlermeldungen.

### 3.4 Ausfälle (M4)

`paused` wird aus den Verbindungen abgeleitet, nicht vom Client gemeldet. Bots gelten immer als online.

| Fall | Verhalten |
|---|---|
| TV offline in `choose` | `paused: "tv"`. Nach der Rückkehr beginnt **derselbe Takt neu** mit Auftakt und neuem `step`, alle Wahlen verfallen. Gesperrte Richtungen bleiben. |
| TV offline in `reveal` oder `roundEnd` | Die Uhr steht und läuft nach der Rückkehr weiter, das Ergebnis bleibt |
| Alle Mitspieler offline | wie TV offline, `paused: "players"` |
| Mitspieler offline in `choose` | Der Takt läuft normal weiter. Eine schon abgegebene Wahl zählt, sonst `auto` |
| Fänger offline vor dem Takt | Er wird übersprungen, der Nächste in der Reihenfolge ist dran. Nach der Rückkehr kommt er zuerst an die Reihe. Sind alle Überlebenden offline, bleibt es bei ihm mit `auto` |
| Fänger offline während `choose` | Kein Wechsel mitten im Takt: abgegebene Wahl oder `auto` |
| Rückkehr eines Handys | aktuelle Ansicht: Kreuz, „Gewählt“ oder Ergebnis. Wer noch lebt, spielt sofort weiter |
| Host beendet (`leave`) | `dispose()`, kein Takt bleibt übrig |

## 4. Bots

`TurnAdapter<LookView, Memory>` ohne Fernsehbild. Der Bot liest nur die öffentliche Ansicht und merkt sich aus `reveal` die letzten drei Blicke je Platz und die des Ansagers.

- **Zeitpunkt:** `cue` in `choose`, Schlüssel ist `step`. Die Wartezeit ist der Rest des Auftakts plus 0,3–2,2 s, beim Tempo „Schnell“ 0,1–0,5 s. Er wählt damit immer vor „3!“.
- **M1:** zufällig unter den offenen Richtungen, die eigene letzte und die letzte des Ansagers mit halbem Gewicht. Gegen den Ansager bringt das keinen Vorteil, es wirkt nur menschlicher.
- **M2, Ausweicher:** Gewicht je Richtung `1 / (1 + Häufigkeit in den letzten drei Blicken des Fängers)`, die eigene letzte Richtung zusätzlich × 0,6.
- **M2, Fänger:** Gewicht `1 + 0,5 × Zahl der Überlebenden, die zuletzt dorthin geschaut haben`.
- In einem Viertel der Takte wählen beide Rollen rein zufällig, damit sich Bots nicht ausrechnen lassen.

## 5. Fernseher

### 5.1 Aufbau (1280 × 720)

```text
┌──────────────────────────────────────────────────────────────┐
│ LOOK AWAY   Takt 3                          Runde 1/3        │
│                       ╱   ▲   ╲                              │
│                     ╱  (Ansager) ╲          1 · 2 · 3!       │
│                   ╱   ◀    ▶      ╲                          │
│ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐        │
│ │ (Ada)│ │ (Ben)│ │ (Cem)│ │(Dana)│ │  ▁▁  │ │ (Eli)│        │
│ │ Ada ✓│ │ Ben  │ │ Cem ✓│ │Dana ✓│ │ raus │ │ BOT ✓│        │
│ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘ └──────┘        │
│ ⚙                                                            │
└──────────────────────────────────────────────────────────────┘
```

- Oben die Bühne mit dem Ansager im Scheinwerfer, etwa 300 px hoch, umgeben von vier Richtungsfeldern. Gesperrte Richtungen tragen dort ein rotes Kreuz.
- Darunter eine Reihe aus 2–8 Boxen mit `Avatar`, Name, `<BotTag seat />`, Platzfarbe und Haken bei `locked`. Acht Boxen zu 140 px mit 12 px Abstand passen in 1204 px. Die Plätze verschieben sich nie.
- Die unteren 72 px bleiben für das Zahnrad frei. Schrift mindestens 24 px, Zähler und Pfeile deutlich größer.
- Der Ansager ist eine eigene SVG-Figur: eine Eule im Glitzersakko, denn die kann den Kopf wirklich drehen. **[Annahme]** Im Modus `1 vs. Alle` steht dort der Avatar des Fängers in seiner Platzfarbe, seine Box ist solange leer und markiert.
- Farbe nie allein: Richtungen sind Pfeile, erwischt heißt Stempel „Erwischt!“ mit ✕.

### 5.2 Technik

- Figuren, Boxen und Pfeile sind DOM und SVG, bewegt werden nur `transform` und `opacity`. Ein Canvas dahinter zeichnet Scheinwerfer, Bühnenlicht und Teilchen per `requestAnimationFrame` in höchstens doppelter Auflösung.
- `timeline.ts` leitet jede Haltung rein aus Phase, `takt` und Zeit ab, DOM und Canvas lesen beide daraus.
- **Kopfdrehung in 2D:** Augen und Mund (`face-turn`) wandern um 12 Einheiten in die Blickrichtung, der Kopf neigt sich leicht mit, daneben springt ein großer Pfeil in der Platzfarbe auf.
- „3!“ löst die Ankunft der `reveal`-Ansicht aus, nicht die lokale Uhr. So drehen sich alle Köpfe im selben Bild.
- Die lokale Uhr setzt je `step` einmal auf `elapsed` auf. Weitere Ansichten im selben Schritt verschieben sie nur bei mehr als 120 ms Abweichung, damit neue Haken den Takt nicht verruckeln.

### 5.3 Ablauf in `reveal`

| Zeit | Bild |
|---|---|
| 0 ms | „3!“, alle Köpfe und Pfeile schnappen in 180 ms herum |
| 900 ms | Erwischte Boxen leuchten rot, Stempel „Erwischt!“. Bei `spared`: „Alle erwischt – Stechen!“ |
| 1500 ms | Erwischte Boxen klappen nach hinten weg, es bleibt eine flache Klappe mit Name und Platz |
| 2400 ms | nächster Takt, Zwischenstand oder Endstand |

### 5.4 Feinschliff und weniger Bewegung (M3)

- Scheinwerfer schwenken im Auftakt zum Ansager oder neuen Fänger und bei Treffern auf die erwischten Boxen. Das Bühnenlicht pulsiert auf den drei Schlägen und färbt sich ab Takt 5 wärmer.
- Rotes Aufleuchten höchstens dreimal je Sekunde.
- Bei `prefers-reduced-motion` wechseln Köpfe und Pfeile ohne Übergang, Boxen blenden aus statt zu klappen, Rot steht ruhig, Schwenks, Pulsieren und Teilchen entfallen.

## 6. Handy

```text
Hochformat 390 × 844                 Querformat 844 × 390
┌──────────────────┐                 ┌───────────────────────────────┐
│ (Ada)    Takt 3  │                 │ (Ada) Takt 3        ┌───┐     │
│ Wohin schaust du?│                 │                     │ ▲ │     │
│      ┌────┐      │                 │ Wohin           ┌───┼───┼───┐ │
│      │ ▲  │      │                 │ schaust du?     │ ◀ │   │ ▶ │ │
│ ┌────┼────┼────┐ │                 │                 └───┼───┼───┘ │
│ │ ◀  │    │ ▶  │ │                 │ ▬▬▬▬▬▬▬         │ ▼ │     │
│ └────┼────┼────┘ │                 │                     └───┘     │
│      │ ▼  │      │                 └───────────────────────────────┘
│      └────┘      │
│ ▬▬▬▬▬▬▬▬         │
└──────────────────┘
```

- Vier Flächen von mindestens 96 px Kantenlänge. Auslösung über `onPointerDown`, dazu `onClick` mit `e.detail === 0` und die Pfeiltasten. Gesperrte Richtungen sind durchgestrichen und deaktiviert.
- **Anti-Spicken:** Nach dem Tipp werden alle vier Pfeile gleich dunkel, darunter steht „Gewählt“. Die gedrückte Fläche reagiert nur 120 ms lang und bleibt nicht markiert. Kurzes `navigator.vibrate`, für jede Richtung gleich, kein Ton.
- „Gewählt“ zeigt das Handy erst, wenn der Server `locked` meldet. Bis dahin sperrt es weitere Tipps. Ohne `locked` nach 400 ms wird das Kreuz wieder frei.
- Ein Balken zeigt die Restzeit, während des Auftakts ist das Kreuz sichtbar, aber gesperrt.
- Der Fänger liest „Du bist der Fänger! Wohin schauen die anderen?“, alle anderen „Schau nicht dahin, wo Ada hinschaut!“.
- In `reveal` erscheint das Ergebnis erst nach 900 ms, damit das Handy dem Fernseher nicht vorgreift: „Überlebt!“, „Erwischt!“ oder „Stechen!“, dazu die eigene Richtung.
- **Ausgeschiedene und Zuschauer** sehen den Takt, die Überlebenden und ihren Platz bzw. „Du bist bei der nächsten Partie dabei.“
- `touch-action: none`, `user-select: none`, kein Kontextmenü, Höhe `calc(100dvh - var(--remote, 0px))`, `env(safe-area-inset-*)`, kein Scrollen. Offline oder in der Pause ist das Kreuz gesperrt und nennt den Grund.

## 7. Ton, Meilensteine und Prüfung

### 7.1 Ton (nur TV, M2)

`cues.ts` leitet Klänge rein aus zwei aufeinanderfolgenden Ständen ab, ein Stand ist die Ansicht samt aktuellem Abschnitt aus `timeline.ts`. `sound.ts` spielt sie über `useShowSound` und `tone` aus `show/sound.ts`, also über `output(ctx)`.
Nichts wird im Voraus eingeplant, eine Pause schneidet den Zähler deshalb sofort ab.

| Anlass | Klang |
|---|---|
| Schlag 1 und 2 | zwei Trommelschläge, steigend |
| „3!“ | Akzent und Swoosh der Köpfe |
| 900 ms, jemand erwischt | Buzzer, einmal unabhängig von der Zahl |
| 900 ms, niemand erwischt | Pling |
| Stechen, neue Sperren | eigener kurzer Akzent |
| Rundensieg, Endstand | kleine und große Fanfare |

Klänge für eine einzelne Wahl gibt es nicht. **Musik:** eigener Track `lookaway`, funkiger Loop. Bei 114 bpm dauern zwei Viertel so lange wie ein Schlag. Das Tempo passt damit zum Zähler, auf den Takt genau synchron ist die Musik nicht.
`setup`, `roundEnd` und `finished` laufen `calm`, `choose` und `reveal` `normal`, mit gesperrten Richtungen `rush` bei gleichem Tempo. In der Pause schweigt sie.

### 7.2 Meilensteine

**M1 – Grundspiel:** Typen, Engine mit allen Phasen im Modus `Alle vs. Ansager`, Wertung samt Stechen und Notbremse, Zero-Leak-Ansicht, Bot-Adapter, Registrierung, spielbare TV-Grundbühne und Handy-Kreuz. Im Setup steht nur die Rundenzahl. Fehlende Wahl führt schon hier zu `auto`.

**M2 – zweiter Modus:** `1 vs. Alle` mit Wechsel je Takt, Modus-Auswahl an TV und `desk.ts`, Eskalation ab Takt 5, Bot-Strategien, Ton und Musik.

> **Stand M2 (25.12.2026):** umgesetzt, geprüft nur mit `npm run typecheck`, `tests/music.test.ts` lief erst in M4. Ton, Musik und Aussehen sind an keinem Gerät geprüft.

**M3 – Feinschliff:** Kapitel 5.4, Klappen und Schwenks, TV mit acht Boxen, Hoch- und Querformat, Anti-Spicken, Ausgeschiedene und Zuschauer.

> **Stand M3 (25.12.2026):** umgesetzt, geprüft nur mit `npm run typecheck`. Aussehen, Bildrate, acht Boxen am TV sowie Hoch- und Querformat sind an keinem Gerät geprüft.
> Haken und BOT-Schild sitzen in den Ecken der Box statt auf dem Namensschild, damit bei acht Boxen Platz für den Namen bleibt. Den Takt zeigt die Kopfzeile am Handy über das neue `note` von `PadHead`.
> TV und Handy greifen den Treffern bei 900 ms nicht vor: Bis dahin leuchten immer zwei Scheinwerfer, und das Handy zeigt den alten Punktestand.

**M4 – Robustheit:** Kapitel 3.4 vollständig, `tests/lookaway.test.ts`, README und `CLAUDE.md`.

> **Stand M4 (25.12.2026):** umgesetzt. Typprüfung, Build und die vier Testdateien aus 7.3 bestanden. `tests/bots.test.ts` spielt zusätzlich eine Partie `1 vs. Alle`.
> Offen bleibt ein Probespiel am echten TV mit Handys.

### 7.3 Prüfung

- Vor M1 einmal `npm ci` im Worktree, dort gibt es noch kein `node_modules`.
- Nach M1, M2 und M3 ausschließlich `npm run typecheck`.
- Am Ende von M4 einmal `npm run typecheck`, `npm run build` und
  `node --test tests/lookaway.test.ts tests/leave.test.ts tests/bots.test.ts tests/music.test.ts`.
- Kein Browser-Skript, keine Simulationen oder Fuzz-Tests, kein Vitest. Aussehen, Ton und Spielgefühl am echten TV bleiben damit bis zu einem Probespiel ungeprüft.
- Nachtrag 25.12.2026: Auf Wunsch liefen danach die komplette Suite und ein Browserdurchlauf (Ergebnisse in der README). Ein Skript dafür liegt nicht im Projekt.

**`tests/lookaway.test.ts`** (`node:test`, eigene Uhr über `now`, `timer: false`, fester Zufall über `rng`):

1. Ansager-Modus: Treffer, Überleben, Plätze und Punkte, Stechen, Notbremse nach Takt 12, geteilter Gesamtsieg.
2. Fänger-Modus: Wechsel je Takt, der Fänger ist sicher, Ausgeschiedene fallen aus der Reihenfolge, Duell zu zweit.
3. Eskalation: vier offene Richtungen bis Takt 4, danach zwei. Gesperrte Richtungen werden abgelehnt und nie gezogen.
4. Übergänge: `rounds === 1` geht nach `reveal` direkt in `finished`, bei 3 Runden folgt zweimal `roundEnd`. Revanche übernimmt die Optionen.
5. Zero-Leak: In `choose` enthält die Ansicht für Host, Spieler und Zuschauer weder `look` noch eine Richtung außer in `blocked`. Zwei gleiche Partien mit verschiedenen Wahlen liefern bis „3!“ dieselbe Ansicht, abgesehen von der ID.
6. Eingaben: Auftakt, zweiter Tipp, falscher `step`, Ausgeschiedene, Zuschauer, Host-Befehle vom Handy und Unsinn bleiben wirkungslos. Ein Tipp im Nachlauf zählt.
7. Ausfälle: fehlende Wahl wird `auto`, TV-Pause startet den Takt neu, `reveal` friert ein, getrennter Fänger wird übersprungen, `dispose()` lässt keinen Takt zurück.

## 8. Entschiedene Design-Fragen (25.12.2026)

1. **Fänger in `1 vs. Alle`:** wechselt je Takt unter den Überlebenden. So kommen auch bei einer Runde mehrere dran, und beide Modi teilen sich eine Siegbedingung.
2. **Alle Übrigen gleichzeitig erwischt:** Stechen, niemand scheidet aus. Sonst endeten mit Eskalation rechnerisch 16–26 % der Runden im Ansager-Modus ohne einzelnen Sieger.
3. **Ansager:** reiner Zufall. Der Standardmodus ist damit ein Glücksspiel, eine Vorliebe ließe sich aber nach wenigen Takten ausnutzen. Die Psychologie steckt in `1 vs. Alle`.
