# Spec: Boxkampf 3D („Couch-Boxen“)

Status: Abgestimmt (Design-Entscheidungen in §6), Umsetzung ab Meilenstein 1. Gilt zusammen mit `AGENTS.md` und `CLAUDE.md`; bei Widerspruch gewinnen die
dort festgelegten Architekturregeln (Server ist Single Source of Truth, Identität nur aus der Sitzung, Handys ohne
WebGL, deutschsprachige UI).

Spielidee: Arcade-Boxen mit Over-the-Shoulder-Kamera im Stil klassischer Bewegungssteuerungs-Boxspiele, aber mit
eigener Optik (die vorhandenen Couch-Console-Tierfiguren als schwebende Boxer mit freien Handschuhen), eigenem Ring
und eigenen Sounds. Keine fremden Assets, Namen oder Grafiken.

Begriffe: **Kampf** (Bout) = eine Begegnung zweier Ecken über mehrere **Runden**. **Partie** = die ganze
Instanz `Boxing` (1 Kampf bei KI/1v1, mehrere bei Turnier/King of the Ring). **Ecke** 0 = links/blau, 1 = rechts/rot
(nur Ringdeko; Spielerfarbe kommt weiter aus `colors[seat - 1]` in `src/client/duel/Booths.tsx`).

---

## 0. Ausgangslage im Repo (gelesen, relevant)

| Thema | Vorhanden | Folge für Boxen |
|---|---|---|
| Split-Screen | `src/client/hunt/TV.tsx`: ein Canvas, `setScissorTest`, Viewports pro Kamera, adaptive Qualität (`quality`, DPR ≤ 1,4) | Gleiches Muster, 1 oder 2 Kacheln |
| Figuren 3D | `src/client/studio/Cast.ts` `candidate(k, id, turn, booth)`; `booth = true` lässt Stuhl/Beine weg → schwebender Körper + Kopf + Arme | Boxer-Basis; Arme werden ausgeblendet, Handschuhe separat |
| Geometrie-Kit | `src/client/hunt/models.ts` `kit()` mit `ball/box/tube/batch`, gemeinsame Materialien, `dispose()` | Pro Boxer ein eigenes `kit()` (eigene Materialien → Transparenz pro Boxer möglich) |
| Ringrichter | `presenter(k)` in `Cast.ts` | Als Ringrichter wiederverwenden |
| Dispose | `hunt/TV.tsx`, `studio/Scene.ts`, `duel/Stage.ts` traversieren Szene + `k.dispose()` + `renderer.dispose()` | Muster übernehmen und um Texturen/InstancedMesh/Sprites erweitern |
| Audio | `src/client/bomb/sound.ts` (`unlock()` nach Host-Klick, Oszillator-Töne) | Eigenes `boxing/sound.ts`, gleiches Unlock-Prinzip |
| Pause bei Offline | `src/server/bomb.ts` (`online(seat)`-Callback, `pausedAt`, Fristen verschieben) | Gleiches Muster |
| Start | `lobby.ts` verlangt ≥ 2 Online-Spieler | Ausnahme für `kind === "boxing"`: ≥ 1 (KI) |
| Transport | `src/server/index.ts` nur `node:http`; Join-Link aus `PUBLIC_BASE_URL` oder LAN-IPs (`http://`) | **Motion-Sensoren und Wake Lock brauchen Secure Context** → kein eigenes HTTPS, Motion nur bei `https://` (Tunnel/Hosting), siehe §2.6 |

---

## 1. Kampf-State-Machine (Server, autoritativ)

### 1.1 Zeitbasis und Takt

- Alle Zeiten in ms auf einer **Kampfuhr** `t = performance.now() - origin` (pausierbar: Pausen werden wie in
  `bomb.ts` auf alle Fristen aufaddiert).
- Jede Eingabe bekommt beim Eintreffen den Zeitstempel `t_in` (Eingangsreihenfolge am Server entscheidet, wie
  beim Reaktionsduell). Clients schicken **keine** Zeitstempel, die gewertet werden.
- **Treffer werden exakt zum Impact-Zeitpunkt `T` aufgelöst**: pro laufendem Schlag ein `setTimeout` auf `T`
  (`.unref()`). Die Auflösung bewertet den Verteidiger-Zustand über gespeicherte Zeitstempel (`leanAt`,
  `guardAt`), also unabhängig davon, ob der Timer ein paar ms zu spät feuert. Eingaben mit `t_in > T` zählen
  für diesen Schlag nicht.
- Zusätzlich ein **100-ms-Takt** (`setInterval`, `.unref()`) für Rundenuhr, Ausdauer-/Deckungsregeneration,
  Anzählen und KI. Beide Timer werden bei `finished`, Pause und Abbruch per `clearTimeout`/`clearInterval`
  aufgeräumt.
- `notify()` bei jeder Zustandsänderung (Schlagbeginn, Impact, Lean/Guard-Wechsel, Zähler) und zusätzlich mit
  5 Hz während `fight` (Balken). Kein 20-Hz-Stream wie in der Lampionjagd; Payload pro View < 1,5 KB.

### 1.2 Partie- und Kampfphasen

```
Partie:  brief ─► bout ─► (between ─► bout)* ─► finished
Kampf:   intro(4 s) ─► fight ─► roundEnd(8 s) ─► fight … ─► decision(4 s) ─► result(5 s)
                         │  ▲
                         ▼  │
                       knockdown (Uhr steht)            paused (überlagert jede Phase außer finished)
```

| Phase | Inhalt | Ende |
|---|---|---|
| `brief` | Modus/Bracket, Steuerungswahl & Kalibrierung auf den Handys, Spieler senden `ready` | Alle Kämpfer `ready` **oder** Host „Los“ **oder** 30 s |
| `intro` | Ringansage, Kamerafahrt, „Runde 1“ + Glocke | 4 s |
| `fight` | Schlagabtausch, Uhr läuft (Default 90 s) | Uhr 0 → `roundEnd`; KO/TKO → `result` |
| `knockdown` | Ein Boxer am Boden, Ringrichter zählt, Uhr steht | Aufgestanden → `fight`; 10 → KO |
| `roundEnd` | Glocke, Ecken, HP +15, Ausdauer/Deckung voll, Runden-Wertung | 8 s → `fight` der nächsten Runde oder `decision` |
| `decision` | Punktrichter-Animation | 4 s → `result` |
| `result` | Sieger, Statistik (Treffer, Konter, Niederschläge) | 5 s → `between`/`finished` |
| `between` | Turnier: Bracket, nächster Kampf; KotR: Warteschlange | 8 s oder Host „Weiter“ |
| `paused` | Kämpfer oder Host offline bzw. Host-Pause | §1.9 |

### 1.3 Zustand je Boxer

```ts
type Fighter = {
  seat: number;            // -1 = KI
  hp: number;              // 0..100
  stamina: number;         // 0..100
  guardMeter: number;      // 0..100, „Deckungsstabilität“
  guard: boolean; guardAt: number;          // Zeitpunkt des Anhebens
  lean: -1 | 0 | 1; leanAt: number;         // Zeitpunkt des Lean-Beginns
  action?: Punch;          // laufender Schlag
  stunUntil: number;       // getaumelt / Deckung gebrochen / ausgepumpt
  counterUntil: number;    // Konterfenster nach perfektem Ausweichen
  invulnUntil: number;     // nach dem Aufstehen
  kdRound: number; kdTotal: number;
  down?: { since: number; count: number; need: number; progress: number };
  stats: { thrown: number; landed: number; counters: number; damage: number };
  inputs: number[];        // t_in der letzten Schlag-Eingaben (Spam-Erkennung)
};
type Punch = { kind: "jab" | "hook" | "upper"; hand: "left" | "right"; zone: "head" | "body";
               start: number; impact: number; end: number; counter: boolean };
```

Haltungsregeln:
- **Deckung** wirkt ab `guardAt + 80 ms`. Ein Schlag senkt die Deckung automatisch für seine Dauer.
- **Lean** wirkt ab `leanAt + 90 ms` (Ausweichbewegung braucht Zeit). Schlagen aus dem Lean ist erlaubt.
- Während `stunUntil > t`: keine Schläge, keine Deckung; Lean wird ignoriert.
- Während `down`: nur `getup`-Eingaben.

### 1.4 Schlagarten, Timing, Kosten

| Schlag | Ausholen (Start → Impact) | Erholung (Impact → Ende) | Ausdauer | Grundschaden |
|---|---|---|---|---|
| Jab / Gerade | 160 ms | 220 ms | 6 | 5 |
| Haken | 260 ms | 320 ms | 10 | 9 |
| Uppercut | 380 ms | 420 ms | 16 | 14 |

- Ausholzeiten ≥ 160 ms sind bewusst gewählt: im WLAN (RTT 20–80 ms) bleibt dem Verteidiger echte Reaktionszeit
  auf die sichtbare Ausholbewegung.
- **Kombo:** Ein Schlag mit der *anderen* Hand darf ab `impact + 60 ms` des laufenden Schlags beginnen (bricht dessen
  Erholung ab). Dieselbe Hand erst nach `end`.
- **Eingabepuffer:** Ein Schlag, der in den letzten 120 ms vor dem frühesten erlaubten Start eintrifft, wird
  gepuffert (max. 1). Sonst wird er ignoriert.
- **Zone Körper:** Schaden × 0,6, zieht dem Verteidiger zusätzlich 8/12/16 Ausdauer ab.

### 1.5 Trefferauflösung zum Zeitpunkt `T` (in genau dieser Reihenfolge)

1. Verteidiger `down`/`out` oder `invulnUntil > T` → Fehlschlag (kein Effekt).
2. **Ausweichen:** `lean ≠ 0` und `leanAt ≤ T - 90`:
   - Zone Kopf → **Fehlschlag**. Angreifer „überstreckt“: Erholung + 300 ms.
   - **Perfektes Ausweichen**, wenn zusätzlich `leanAt ≥ punch.start` und `leanAt ≥ T - 350` (Lean wurde als
     Reaktion auf das Ausholen begonnen): Verteidiger erhält `counterUntil = T + 400` → Konterfenster (§1.6).
   - Zone Körper → streift: 50 % Schaden, kein Konter. (Körpertreffer sind das Mittel gegen Dauer-Lean.)
3. **Deckung** wirksam (`guard` und `guardAt ≤ T - 80`), ausgenommen Konterschläge:

   | Schlag | Kopf | Körper |
   |---|---|---|
   | Jab | geblockt: 1 Schaden, `guardMeter −10`, Angreifer 100 ms Rückprall | 40 % Schaden, `guardMeter −25` |
   | Haken | umgeht Deckung: 70 % Schaden, `guardMeter −15` | 40 % Schaden, `guardMeter −35` |
   | Uppercut | durchbricht: 120 % Schaden, `guardMeter −50` | 60 % Schaden, `guardMeter −50` |

   `guardMeter ≤ 0` → **Deckungsbruch**: `stunUntil = T + 700`, Deckung 1,5 s gesperrt.
4. **Treffer:** Schaden = Grundschaden × Zone × Modifikatoren (multiplikativ):
   Konter × 1,8 · Angreifer erschöpft × 0,6 · Uppercut gegen Deckung × 1,2 (s. o.).
   Gerundet auf ganze HP, Minimum 1.
5. **Trefferwirkung:** Kopftreffer taumeln den Verteidiger: Jab 120 ms, Haken 250 ms, Uppercut 400 ms,
   Konter 500 ms (`stunUntil`). **Ein Treffer mit Taumeln ≥ 250 ms bricht einen laufenden Schlag des Verteidigers
   ab** (Ausdauer bleibt verbraucht) – das macht Haken/Uppercuts riskant, aber lohnend.
6. HP ≤ 0 → **Niederschlag** (§1.8).

Gleichzeitige Impacts (gleiches `T`): Auflösung nach `punch.start`, bei Gleichstand nach Eingangsreihenfolge.
Liegt ein Boxer nach dem ersten Impact am Boden, verfällt sein eigener Schlag. Damit gibt es kein Doppel-KO.

### 1.6 Ausweichen und Slow-Motion-Konter

- Konterfenster: 400 ms Kampfuhr ab `T` des ausgewichenen Schlags.
- Ein Schlag, der **im Fenster beginnt**, ist ein Konter: Ausholzeit × 0,6, ignoriert Deckung, Schaden × 1,8,
  Taumeln 500 ms, Ereignis `counter` (TV: Slow-Mo, Sound, „KONTER!“).
- Gleichzeitig ist der Angreifer durch die +300 ms Erholung (Überstrecken) wehrlos – ein Jab-Konter (96 ms
  Ausholen) trifft dadurch sicher, ein Uppercut-Konter (228 ms) nur knapp: Risiko/Belohnung.
- **Die Slow-Motion ist rein visuell** (TV-Zeitskala, §3.5). Die Serveruhr läuft normal weiter; der Bonus steckt
  in Fenster, verkürztem Ausholen und Schaden. So bleibt die Wertung deterministisch und testbar.

### 1.7 Ausdauer (Anti-Spam)

- Kosten s. §1.4. Regeneration 22/s, sobald 400 ms kein Schlag begonnen wurde; × 0,5 bei gehaltener Deckung.
- **Erschöpft** (< 25): Ausholen × 1,35, Erholung × 1,3, Schaden × 0,6, `guardMeter`-Verluste × 1,5. TV: Schweiß,
  schwere Schultern; Handy: Balken pulsiert orange.
- **Ausgepumpt** (Schlag, der die Ausdauer unter 0 brächte, oder Ausdauer = 0): Schlag wird nicht ausgeführt,
  `stunUntil = t + 800`, Deckung fällt. Danach Regeneration.
- **Spam-Bremse am Server:** Mehr als 6 Schlag-Eingaben pro gleitender Sekunde → jede weitere wird verworfen und
  kostet 4 Ausdauer („Fuchteln“). Schützt auch gegen manipulierte Clients.
- Deckungsstabilität regeneriert 15/s ohne Deckung, 5/s mit Deckung.

### 1.8 Niederschlag, Anzählen, Aufstehen, KO/TKO

- HP ≤ 0 → `kdRound++`, `kdTotal++`, Phase `knockdown`, Rundenuhr steht. Der Angreifer geht automatisch in die
  neutrale Ecke (Eingaben ignoriert). Laufende Schläge beider Seiten werden abgebrochen.
- `kdRound === 3` → sofort **TKO**.
- Der Ringrichter beginnt 1500 ms nach dem Fall (Fallanimation) und zählt alle 1000 ms: 1 … 10. Bei 10 → **KO**.
- Aufstehen: `need = 10 + 8 · (kdTotal − 1)` Fortschrittspunkte. Jede akzeptierte `getup`-Eingabe = +1
  (Server-Cap: 10/s, Überschuss verworfen), Fortschritt verfällt mit 3/s. Eingaben zählen ab dem Fallzeitpunkt.
- Ist `progress ≥ need`, steht der Boxer **beim nächsten Zählschlag** auf (frühestens bei „3“, damit der Moment
  sichtbar ist). HP danach `[60, 40, 25][min(kdTotal, 3) − 1]`, Ausdauer 60, `invulnUntil = t + 1200`
  (Aufstehanimation), dann `fight`.
- Niederschlag kurz vor Rundenende: Die Glocke rettet nicht; es wird zu Ende gezählt. Steht er auf, folgt
  `roundEnd`.

### 1.9 Runden, Wertung, Unentschieden

- Einstellbar: Runden 1–3 (Default 3), Länge 60/90/120 s (Default 90). Ab 3 Spielern zusätzlich Runden je
  Vorrunden-/KotR-Kampf 1–3 (Default 1); die Hauptrundenzahl gilt dann nur für das Turnierfinale (§1.12).
- Rundenwertung: Wer mehr Schaden verursacht hat, gewinnt die Runde; jeder erlittene Niederschlag zählt
  −10 Schadenspunkte. Gleichstand = geteilte Runde.
- Entscheidung nach der letzten Runde: gewonnene Runden → Gesamtschaden → verbleibende HP.
- Dann noch Gleichstand: 1v1/KI → „Unentschieden“. Turnier/KotR → **Entscheidungsrunde** 30 s, der erste saubere
  Treffer (nicht geblockt) gewinnt.

### 1.10 Disconnect, Pause, Reconnect

Wie in `bomb.ts` über `online(seat)`-Callback, ausgewertet im 100-ms-Takt:
- **Kämpfer offline:** sofort Deckung und Lean lösen (auch im `disconnect`-Handler von `lobby.ts`, analog zu
  `hunt.input(seat, 0, 0, false)`), laufende Schläge abbrechen, Partie `paused` (alle Fristen verschoben).
  TV: „Pause – Name hat die Verbindung verloren“.
- Reconnect: Der Server schickt wie immer die volle View. Fortsetzung nach 3-s-Countdown („Weiter in 3 …“).
- Nach **45 s** offline (oder Host „Aufgabe werten“) → Aufgabe: Gegner gewinnt diesen Kampf, Turnier läuft weiter.
  Bei KI-Kampf wird nicht gewertet; die Partie bleibt pausiert, bis der Host abbricht.
- **Host offline** → ebenfalls Pause (niemand sieht den Ring), keine Aufgabefrist.
- Host kann jederzeit pausieren/fortsetzen. Zuschauer-Disconnects haben keine Wirkung.
- Ist ein Kämpfer bei Kampfbeginn (`between` → `intro`) offline, wartet der Server 20 s, dann kampflos weiter.

### 1.11 KI-Gegner (`src/server/boxingBot.ts`)

- Nutzt **dieselbe** Eingabemethode wie Menschen (`act(-1, move)`), nur mit `seat = -1`. Keine Sonderregeln.
- Entscheidet alle 100 ms (im Takt). Sieht einen gegnerischen Schlag erst nach Reaktionszeit `r`.
- Zufall über injizierbaren PRNG (Default `randomInt` aus `node:crypto`, in Tests Seed) → deterministische Tests.

| Stufe | Reaktion `r` | Ausweichen/Blocken bei erkanntem Schlag | Aggression | Konter nutzen | Aufsteh-Taps/s |
|---|---|---|---|---|---|
| Leicht | 420 ± 80 ms | 25 % / 25 % | niedrig, viele Jabs | 20 % | 5 |
| Normal | 280 ± 60 ms | 45 % / 30 % | mittel | 60 % | 7 |
| Schwer | 170 ± 40 ms | 65 % / 25 % | hoch, bestraft Fehlschläge, achtet auf Ausdauer | 95 % | 9 |

Die Erholungsphase nach eigenen Schlägen bleibt auch für „Schwer“ verwundbar, damit die KI besiegbar ist.

### 1.12 Skalierung 1–8 Spieler

| Spieler | Modus | Ablauf |
|---|---|---|
| 1 | KI-Kampf | Mensch Ecke 0, KI Ecke 1, Vollbild |
| 2 | 1v1 | Direktkampf, Split-Screen |
| 3–8 | **Turnier** (Default) | K.-o.-Baum, zufällige Setzliste (`randomInt`), Freilose bei Nicht-Zweierpotenz. **Default: Vorrunden `1 × 90 s`, Finale `3 × 90 s`** (beides im Setup umstellbar: `prelimRounds`, `rounds`, `seconds`), damit Wartende nicht lange zuschauen |
| 3–8 | **King of the Ring** | Sieger bleibt im Ring, Herausforderer aus der Warteschlange (wer am längsten wartet). Kämpfe mit `prelimRounds` (Default 1 × 90 s). Ende: 3 Siege in Folge oder nach `Spieler + 2` Kämpfen → meiste Siege |

Richtwert Turnier mit 8 Spielern und Defaults: 6 Vorrunden-Kämpfe à ~1,5 min + Finale ~5 min + Pausen ≈ 20 min.

Wartende Spieler sind **Publikum** (§2.5): Jubel/Buh/Ringglocke. **Entschieden: rein Optik und Sound** (Jubel-/
Buh-Audio, Kamerablitze, animiertes Publikum, Reaktionen am Ring). Kein Einfluss auf HP, Ausdauer, Timing oder
Wertung – der Server führt `hype` nur als Anzeigewert, die Kampflogik liest ihn nie (per Test abgesichert).
Spieler, die nach dem Start beitreten, sehen „Du bist bei der nächsten Partie dabei.“

### 1.13 Eingabe-Validierung

Jede Methode prüft: Partie-ID, Kampfnummer (`bout`), Phase, Teilnahme (Seat ist Kämpfer dieses Kampfes bzw.
Zuschauer bei `cheer`), Payload-Form. Alles andere wird **stillschweigend ignoriert**. Identität kommt immer aus
`active.seat`.

---

## 2. Smartphone-Controller (2D, kein WebGL)

### 2.1 Allgemein

- Kein Three.js-Import im Pad-Bundle (dynamisches `import()` nur im TV-Pfad, wie bisher).
- Spielfläche: `touch-action: none`, `user-select: none`, `-webkit-tap-highlight-color: transparent`,
  `contextmenu` unterdrückt, Höhe `100dvh`, `env(safe-area-inset-*)`. Hochformat; bei Querformat Hinweis
  „Bitte Handy hochkant halten“.
- **Screen Wake Lock** (`navigator.wakeLock.request("screen")`) beim „Bereit“-Tap, bei `visibilitychange`
  neu anfordern. Nur im Secure Context verfügbar; sonst dezenter Hinweis „Bildschirmsperre ggf. verlängern“.
- `available === false` → alle Flächen deaktiviert, Statuszeile sichtbar.
- Vibration (`navigator.vibrate`, nur Android) bei erlittenem Treffer (20 ms), Niederschlag (200 ms), Konter
  (2 × 30 ms). In den Einstellungen abschaltbar.
- Rückmeldung nur aus dem Serverzustand (Treffer-/Konter-Banner entstehen aus `events`, nicht lokal).
- `aria-live="polite"` für Status („Runde 2“, „Du bist am Boden – tippen!“).

### 2.2 Übertragene Aktionen (diskret, niemals Rohdaten)

```ts
type BoxMove =
  | { t: "ready" }
  | { t: "punch"; hand: "left" | "right"; kind: "jab" | "hook" | "upper"; zone: "head" | "body" } // PUNCH
  | { t: "guard"; on: boolean }                                                                // GUARD
  | { t: "lean"; dir: -1 | 0 | 1 }                                                             // LEAN
  | { t: "getup" }                                                                             // GET_UP_TAP
  | { t: "cheer"; kind: "cheer" | "boo" | "bell" };
```

- `punch`, `guard`, `lean`, `ready` → normales `emit` (zuverlässig, geordnet). `getup` und `cheer` →
  `socket.volatile.emit` (hochfrequent, Verlust unkritisch).
- Ein Client sendet `guard`/`lean` **nur bei Zustandswechsel**. Typische Rate im Kampf: 2–6 Events/s.

### 2.3 Modus B – Touch/Swipe (immer verfügbar, Default ohne Sensoren)

Layout (390 × 844, Hochformat):

```
┌───────────────┬───────────────┐
│     KOPF      │     KOPF      │  obere 55 %: Schlagfläche
│  linke Hand   │  rechte Hand  │  (Band oben 60 % = Kopf, unten 40 % = Körper)
│ ─ ─ KÖRPER ─ ─│─ ─ KÖRPER ─ ─ │
├─────┬─────────┴─────────┬─────┤
│  ◄  │     DECKUNG       │  ►  │  untere 45 %: Haltezonen
│ Lean│     (halten)      │Lean │
└─────┴───────────────────┴─────┘
```

Gestenerkennung je `pointerId` (Pointer Capture, Multi-Touch: Deckung/Lean halten und gleichzeitig schlagen):
- `pointerdown` in Schlaghälfte: Hand = Hälfte, Zone = Band am Startpunkt.
- Bewegt sich der Finger innerhalb von 160 ms um > 24 px: sofort klassifizieren
  – überwiegend nach oben (dy < −24, |dy| > 1,2·|dx|) → **Uppercut**,
  – überwiegend horizontal → **Haken** (Hand = Startseite),
  – sonst Jab.
- Keine Bewegung > 24 px nach 90 ms **oder** `pointerup` vorher → **Jab**. Maximale Eingabelatenz damit 90 ms.
- Ein Finger erzeugt genau einen Schlag. Lokaler Mindestabstand 80 ms zwischen Schlägen (der Server begrenzt
  zusätzlich).
- Haltezonen: `pointerdown` → `guard on` bzw. `lean ±1`; `pointerup/cancel/leave` → zurück. Lean und Deckung
  gleichzeitig: Lean gewinnt (Deckung wird gesendet, aber Lean zeigt das Pad hervorgehoben).
- Tastatur (Barrierefreiheit/Test): `A`/`D` Jab links/rechts, `Q`/`E` Haken, `W` Uppercut, Shift = Körper,
  Leertaste Deckung, Pfeil links/rechts Lean. Gemäß Regel `onClick` mit `e.detail === 0` für Buttons.

### 2.4 Modus A – Motion + Daumen

**Voraussetzungen und Freigabe**
1. `window.isSecureContext` und `"DeviceMotionEvent" in window`. Fehlt eins davon, startet das Pad **direkt im
   Touch-Modus**; die Motion-Karte bleibt sichtbar, aber deaktiviert mit Grund („Bewegungssteuerung braucht eine
   https://-Adresse“ bzw. „Dieses Gerät liefert keine Bewegungsdaten“). Kein Fehlerdialog, keine Blockade.
2. Freigabe ausschließlich im Klick-Handler des Buttons „Bewegung aktivieren“:
   `DeviceMotionEvent.requestPermission?.()` und `DeviceOrientationEvent.requestPermission?.()` (iOS); Android ohne
   Abfrage.
3. Kommen binnen 1 s nach Freigabe keine `devicemotion`-Events mit Werten (`interval`, nicht-null
   `acceleration*`), automatischer **Fallback auf Touch** mit Hinweis.

**Kalibrierung** („Handy locker vor der Brust halten, Display zu dir“)
- 1,5 s ruhig halten (Varianz von |a| < 0,6 m/s², sonst Neustart). Mittelwerte bilden:
  `g0` (Mittel von `accelerationIncludingGravity`), `beta0`, `gamma0`.
- Achsensystem aus `g0`: `up = normalize(g0)` (in Ruhe zeigt der Messwert nach oben),
  `fwd = normalize(-Z_device − (−Z_device·up)·up)` (Display zur Person → Rückseite zeigt nach vorn),
  `side = up × fwd`. Bei `screen.orientation.angle ≠ 0` Hinweis auf Hochformat.
- Danach 3 Probeschläge mit Live-Anzeige der erkannten Geste (wird **nicht** gesendet), Empfindlichkeit
  einstellbar (Leicht/Normal/Kräftig = Schwellen × 0,75/1/1,3). Sicherheitshinweis: „Kurze Handgelenk-Bewegungen
  reichen – nicht loslassen, Abstand zu anderen halten.“

**Filter**
- Lineare Beschleunigung `a`: `acceleration` falls vorhanden, sonst Hochpass auf `accelerationIncludingGravity`
  (Schwerkraft per Tiefpass `g ← 0,9·g + 0,1·raw`, `a = raw − g`).
- Glättung EMA α = 0,5; Projektion `af = a·fwd`, `as = a·side`, `au = a·up`; Betrag `m = |a|`.
- Ringpuffer der letzten 120 ms (bei 60 Hz ≈ 7 Samples).

**Schlag-Klassifikation (Peak + Cooldown)**

| Schritt | Regel (Normal-Empfindlichkeit) |
|---|---|
| Auslösen | `m` überschreitet 14 m/s² (scharf geschaltet) |
| Peak | Maximum von `m` innerhalb von 60 ms nach Auslösen |
| Typ | `af > 1,3·max(|as|,|au|)` und `af > 0` → Jab · `|as|` dominant oder `rotationRate` um `up` > 300 °/s → Haken · `au` dominant und > 0 → Uppercut · sonst verwerfen |
| Hand | Haken: Schwung nach links = rechte Hand und umgekehrt. Jab/Uppercut: automatisch abwechselnd **oder** Daumen hält linke/rechte Randzone („Halte-Zone“, Einstellung) |
| Zone | `beta − beta0 < −20°` beim Peak (Handy nach vorn gekippt/gesenkt) → Körper, sonst Kopf |
| Entprellen | Refraktär 250 ms nach jedem Schlag (verschluckt den Bremspeak mit umgekehrtem Vorzeichen); erneut scharf erst, wenn `m < 5` für 80 ms |

**Ausweichen:** `gamma − gamma0` > 18° → Lean rechts, < −18° → Lean links; zurück bei |Δ| < 10° (Hysterese),
Wechsel erst nach 60 ms stabilem Wert. 200 ms nach einem erkannten Schlag werden Lean-Wechsel ignoriert (Schläge
kippen das Handy mit).

**Blocken:** große untere Daumenfläche (55 % der Höhe) gedrückt halten = `guard on`.

**Aufstehen:** Schüttel-Peaks mit `m > 12` und 120 ms Refraktärzeit zählen als `getup`; Tippen zählt ebenso.

**Debug/Testdaten:** Pad-Parameter `?motion=debug` zeigt Live-Kurven und kann eine Aufnahme (JSON, nur lokal, kein
Upload) in die Zwischenablage kopieren. Solche Aufnahmen werden als Fixtures für `tests/boxing-gesture.test.ts`
eingecheckt.

Die gesamte Erkennung liegt in **reinen Funktionen** (`src/client/boxing/gesture.ts`: `calibrate(samples)`,
`createClassifier(opts)` → `push(sample): Detected[]`), ohne DOM-Zugriff → in Node testbar.

### 2.5 Pad-Bildschirme

| Zustand | Inhalt |
|---|---|
| `brief` (Kämpfer) | Steuerungswahl (Motion/Touch-Karten), Kalibrierung, Probeschläge, „Bereit“ |
| `intro`/`fight` | Steuerfläche des Modus; oben schmal: eigene HP/Ausdauer, Rundenuhr, Banner („KONTER!“, „Ausgepumpt“, „Deckung gebrochen“) |
| `knockdown` (selbst) | Vollflächiger Tipp-Button „AUFSTEHEN! Tippen oder schütteln“, Fortschrittsbalken `progress/need`, Zähler |
| Zuschauer/Wartend | Wer kämpft (Avatare), drei große Buttons Jubel · Buh · Glocke mit Cooldown-Ring (Jubel/Buh 3 s, Glocke 15 s); eigener nächster Kampf |
| `roundEnd`/`between` | Kurze Statistik, Modus wechseln möglich |
| Einstellungen (Zahnrad, nicht im `fight`) | Modus, Empfindlichkeit, Handwahl, Vibration, Neu kalibrieren |

### 2.6 HTTPS – Voraussetzung für Motion und Wake Lock

Browser liefern `devicemotion` (iOS gar nicht, Chrome eingeschränkt) und Wake Lock nur im Secure Context.
**Entschieden:** Keine eigene Zertifikats-/`mkcert`-Logik im Server; `src/server/index.ts` bleibt bei `node:http`.

- **Secure Context** (`https://`, z. B. HTTPS-Tunnel vor dem lokalen Server oder späteres Hosting): Motion wird
  angeboten und ist Default, sobald die Freigabe klappt und Sensordaten kommen.
- **Normales WLAN** (`http://192.168.…`): automatischer, sauber beschrifteter Touch-Modus (§2.4 Schritt 1).
  Das Spiel ist so voll spielbar; Wake Lock entfällt mit Hinweis.
- **Join-Link/QR-Code über einen Tunnel** – Ist-Stand geprüft:
  - Mit `PUBLIC_BASE_URL=https://…` übernimmt `publicBases()` die Adresse bereits korrekt (Link + QR).
  - **Lücke:** Öffnet der Host die Seite über eine Tunnel-URL **ohne** `PUBLIC_BASE_URL`, zeigen Link und QR
    weiterhin `http://<LAN-IP>:3000` → Handys landen ohne Secure Context im Touch-Modus.
  - **Fix (klein, clientseitig, M2):** Im Host-Bereich von `src/client/main.tsx` wird `location.origin` als
    erste Linkoption vorangestellt, wenn `location.protocol === "https:"` und der Host nicht `localhost` ist
    (Liste `[origin, view.link, ...alternatives]` dedupliziert; Auswahl bleibt wie bisher umschaltbar).
    Bewusst **nicht** serverseitig aus `Host`/`X-Forwarded-*`-Headern abgeleitet: die sind vom Client
    beeinflussbar und bräuchten eine Proxy-Vertrauenskonfiguration. Token bleiben wie bisher aus dem Link.
  - README: Abschnitt „Bewegungssteuerung über HTTPS-Tunnel“ (Tunnel starten, Host-Seite über die
    `https://`-Adresse öffnen *oder* `PUBLIC_BASE_URL` setzen).

---

## 3. 3D-Szene am Host (Three.js)

### 3.1 Lebenszyklus

- `BoxingScreen` lädt `./boxing/Arena.ts` per dynamischem `import()`. `mount(canvas, read)` gibt eine
  Cleanup-Funktion zurück (Muster `hunt/TV.tsx`).
- Fehler beim Erstellen, fehlendes WebGL 2 oder `webglcontextlost` → **2D-Fallback**: HUD + zwei SVG-`Avatar`
  mit CSS-Animationen für Treffer/Ausweichen. Kein erneuter Mount-Versuch in derselben Partie.
- `prefers-reduced-motion`: kein Camera-Shake, keine Blitze, Slow-Mo nur als Text/Vignette, Publikum ruhiger.
- **Dispose beim Verlassen** (Unmount, Wechsel zur Lobby, Fallback):
  1. `cancelAnimationFrame`, Listener entfernen (`resize`, `webglcontextlost`, `visibilitychange`).
  2. `scene.traverse`: für `Mesh`, `Points`, `Sprite`, `InstancedMesh`, `LineSegments` → `geometry.dispose()`;
     Material(ien, auch Arrays) → alle Textur-Slots (`map`, `alphaMap`, `emissiveMap`) `dispose()`, dann
     `material.dispose()`. `InstancedMesh.dispose()`.
  3. Eigene Caches: `k.dispose()` je Boxer-Kit und Szenerie-Kit, CanvasTextures (Logo, „POW“-Schriftzüge,
     Sternsprite) explizit.
  4. `renderer.renderLists.dispose()`, `renderer.dispose()`, danach `renderer.forceContextLoss()` (nur beim
     endgültigen Verlassen, nicht bei Revanche ohne Unmount).
  5. Audio: alle laufenden Knoten stoppen/trennen; der gemeinsame `AudioContext` bleibt.
  - Prüfung im Browserskript: `renderer.info.memory.geometries === 0 && textures === 0` direkt vor
    `renderer.dispose()`, und nach drei Lobby↔Boxen-Wechseln keine wachsende Anzahl WebGL-Kontexte.
- Helper `src/client/three/lifecycle.ts` (neu): `disposeTree(root)`, `adaptiveQuality()` (aus `hunt/TV.tsx`
  übernommen), `onContextLost(canvas, cb)`. Bestehende Spiele werden **nicht** ungefragt darauf umgestellt.

### 3.2 Split-Screen und Kameras

- Ein Canvas, `renderer.setScissorTest(true)`. 2 Kämpfer → zwei Kacheln nebeneinander (je ~640 × 720 bei
  1280 × 720), KI-Kampf → eine Kachel (Vollbild). Trennlinie und HUD als HTML-Overlay.
- Pro Kachel eine `PerspectiveCamera` (FOV 58 bei Aspekt ≥ 1, 66 bei schmaler Kachel), Over-the-Shoulder:
  Position relativ zum eigenen Boxer `(0,35 · leanX, 1,85, −2,4)`, Blick auf den Kopf des Gegners `(0, 1,7, …)`.
  Die Kamera folgt dem Lean mit 60 % (gedämpfte Feder, ω = 10/s), damit Ausweichen als Bewegung spürbar ist.
- **Eigener Boxer halbtransparent:** Vor dem Rendern einer Kachel wird der Körper des Kachelbesitzers auf
  `opacity 0,35`, `transparent`, `depthWrite false` gesetzt, danach zurück. Möglich, weil jeder Boxer ein eigenes
  `kit()` mit eigenen Materialien hat. **Handschuhe bleiben deckend** (wichtigstes Lesesignal).
- Intro/Rundenpause/Ergebnis: gemeinsame Totale (beide Kacheln zeigen dieselbe Kamerafahrt um den Ring);
  im Turnier zwischen den Kämpfen Totale mit Bracket-Overlay.
- Adaptive Qualität wie `hunt/TV.tsx` (DPR ≤ 1,4, Faktor 0,65–1). Ziel: 60 fps auf integrierter GPU,
  < 120 Draw Calls.

### 3.3 Boxer-Rigging aus den vorhandenen Figuren

`src/client/boxing/Boxer.ts`:
- Basis `candidate(k, character, 0, true)`. Minimal-invasive Erweiterung von `Cast.ts`: Rückgabe zusätzlich um
  `{ body, head, arms, gaze }` ergänzen (rein additiv, bestehende Aufrufer unverändert). Arme werden ausgeblendet
  (`visible = false`) – die Figur schwebt mit Rumpf und Kopf.
- Leichte Boxer-Accessoires prozedural: Hose/Gürtel-Ring in Spielerfarbe um den Rumpf, Ecken-Kopfband optional.
- **Handschuhe:** je Hand eine Gruppe aus gestauchter Kugel (0,22 × 0,2 × 0,26), Daumenkugel, weißer Manschette
  (`tube`); eigenes `MeshLambertMaterial` in `colors[seat − 1]` mit leichtem Emissive (KI: Grau-Weiß).
- **Rig-Knoten:** `root` (Position/Lean), `body` (Rotation Y/Z, Ducken), `head` (Feder-Reaktion),
  `gloveL/gloveR` (frei im Raum, Ziel per Kurve), `shadow` (Blob-Schatten-Plane wie in der Lampionjagd).
- **Animationen** (prozedural, aus `action`-Zeitstempeln berechnet, §3.6):

| Aktion | Animation |
|---|---|
| Idle | Wippen 1,8 Hz, Handschuhe vor dem Kinn, langsames Kreisen |
| Ausholen | Handschuh 0,15 m zurück, Rumpf dreht 12° mit, Schulter hebt (Telegraph, gut lesbar) |
| Jab | Handschuh geradlinig zum Ziel (Kopf/Körperhöhe des Gegners), ease-out, 8 % Überschwingen |
| Haken | Quadratische Bézierkurve von außen (±0,6 m seitlich), Rumpf dreht 25° |
| Uppercut | Absenken 0,2 m, dann steil nach oben, Rumpf streckt sich |
| Erholung | Zurück in Guard-Pose, ease-in-out |
| Deckung | Beide Handschuhe vor das Gesicht, Rumpf 8° nach vorn, Kopf eingezogen |
| Lean | `root.x ± 0,45 m`, Rollen ±14°, 90 ms Übergang (entspricht der Wirkzeit am Server) |
| Getroffen | Kopf: gedämpfte Feder (k = 180, d = 14) in Schlagrichtung, Augen zusammengekniffen (`gaze.scale.y`) |
| Geblockt | Handschuhe federn zurück, Funken an den Handschuhen |
| Taumeln (HP < 25) | Sinus-Schwanken 0,9 Hz, versetzte Handschuhe, Kreisende Sternchen bei HP < 15 |
| Erschöpft | Schweißtropfen-Partikel, Schultern tiefer, langsamere Idle |
| Niederschlag | 600 ms nach hinten kippen, Aufschlag-Staub, Augen als „X“-Sprites; Aufstehen = umgekehrt mit Wanken |
| Sieg/Niederlage | Handschuhe hoch und Hüpfen / Kopf hängt |

### 3.4 Ring und Umgebung (prozedural)

- Ring 6 × 6 m auf 1 m hohem Podest; Ringboden mit `CanvasTexture` (hell, Logo „COUCH CONSOLE“, Ringecken-Farben
  Blau/Rot/Weiß). Schürze mit Streifen.
- 4 Pfosten mit gepolsterten Eckkissen, je Seite 3 Seile (`TubeGeometry` entlang leicht durchhängender Kurve);
  Seile wippen kurz bei Niederschlag.
- Licht: `HemisphereLight` + 2 `SpotLight` von oben (keine Shadow Maps, Blob-Schatten), Licht-Kegel als additive
  Kegel-Meshes, heller Ring vor dunklerer Halle.
- Publikum: `InstancedMesh` (≈ 240 Instanzen, Kapsel + Kopf, zufällige Farben) auf Tribünen-Stufen rund um den
  Ring; wippt abhängig vom Hype-Wert, Kamerablitze als kurz aufleuchtende `Points`. Zuschauer-Aktionen lösen
  sichtbare Reaktionen aus (Jubel: Arme hoch + Blitzgewitter; Buh: Wellenbewegung nach unten; Glocke: Glocke
  wackelt + Klang) – ausschließlich Präsentation.
- Ringrichter: `presenter(k)` mit Fliege; steht zwischen den Boxern, zählt mit Armbewegung, hebt den Sieger-Arm.
- Ringglocke als Objekt am Tisch neben dem Ring (wackelt bei Rundenwechsel und Zuschauer-Glocke).

### 3.5 Treffer-Feedback (VFX)

- **Hit-Stop:** lokale TV-Zeitskala für beide Boxer für 70 ms (Jab) / 110 ms (Haken) / 160 ms (Uppercut, Konter)
  auf 0 setzen. Nur visuell.
- **Slow-Mo-Konter:** Beim Ereignis `dodge` mit `perfect` Zeitskala 0,3 für 400 ms Echtzeit, dann Rampen auf 1;
  Vignette + leichte Entsättigung (CSS-Overlay auf der Kachel des Konternden), Text „KONTER!“. Danach holt die
  Animation über die Zeitstempel auf (kein Drift, §3.6).
- **Comic-Aufprall:** Sternchen-Sprites (CanvasTexture, Pool à 48 Partikel) am Trefferpunkt, „POW!“/„BAM!“-Sprite
  bei Haken/Uppercut/Konter, Funken bei Block.
- **Camera-Shake:** Trauma-Modell (`trauma += 0,25/0,4/0,6`, Versatz ∝ trauma², Abbau 1,6/s), nur in der Kachel
  des Getroffenen.
- Kachel-Rand blitzt rot bei erlittenem Kopftreffer; bei HP < 25 pulsierender roter Rand.

### 3.6 Synchronisation TV ↔ Server

- Jede View enthält `now` (Kampfuhr beim Senden). Der TV schätzt `offset = min(performance.now() − now)` über die
  letzten 20 Views (Minimum filtert Jitter) und rendert mit `tv = performance.now() − offset`.
- Schlaganimationen werden aus `action.start/impact/end` und `tv` berechnet; trifft eine View verspätet ein,
  springt die Animation nicht zurück, sondern holt auf. Die Treffer-Reaktion startet erst beim **Ereignis** `hit`
  aus der View (nie vorausgesagt).
- `events`: Ringpuffer der letzten 16 Kampfereignisse mit fortlaufender `seq`
  (`hit`, `block`, `dodge`, `counter`, `guardBreak`, `gassed`, `down`, `count`, `getup`, `ko`, `bell`, `cheer`).
  TV und Handy verarbeiten jede `seq` genau einmal; nach Reconnect werden Ereignisse älter als 1 s ignoriert.

### 3.7 2D-HUD-Overlay (React, `boxing/Hud.tsx`)

- Pro Kachel oben: Avatar (`Avatar`), Name, **HP-Balken** (segmentiert, Farbe Grün→Gelb→Rot, nachlaufender
  heller „Schadensbalken“), darunter **Ausdauer** (schmal, blau, orange bei erschöpft), Niederschlags-Punkte
  (●○○).
- Mitte oben: „Runde 1/3“ und Uhr `1:24` (letzte 10 s rot). Groß in der Mitte der Kachel des Liegenden:
  Zähler **1 … 10** und Aufsteh-Fortschritt.
- Turnier-Übersicht: in `brief`/`between` vollflächig (Bracket bzw. KotR-Warteschlange mit Siegesserie), im Kampf
  kompakte Leiste „Viertelfinale · Nächster Kampf: A vs B“.
- Zuschauer-Ticker: kleine Avatar-Blasen mit 👏/👎/🔔 am unteren Rand.
- Lesbar auf 1280 × 720 aus 3 m: Uhr ≥ 48 px, Namen ≥ 24 px. Statuswechsel per `aria-live`.

### 3.8 Prozedurales Audio (`boxing/sound.ts`, Web Audio)

Freischaltung über `unlock()` beim Start-Klick des Hosts (wie Bombe). Alle Klänge synthetisch:

| Klang | Synthese |
|---|---|
| Treffer (dumpf) | Rauschburst 40 ms → Tiefpass 500 Hz + Sinus 90 → 40 Hz Pitch-Drop, Lautstärke nach Schaden |
| Block | Bandpass-Rauschen 1,5 kHz, 25 ms, „Leder-Klatsch“ |
| Luftschlag | Rauschen mit Bandpass-Sweep 2 kHz → 600 Hz, 120 ms |
| Konter | Treffer + Unterton 55 Hz + Hall (`ConvolverNode` mit generiertem Impulsrauschen), Tonhöhe während Slow-Mo gesenkt |
| Ringglocke | Teiltöne 830 Hz × {1; 2,76; 5,4} mit exponentiellem Abklingen, Runde 3 Schläge, Ende 1 Schlag |
| Publikum | Dauerrauschen, Bandpass 600 Hz, Pegel = Hype; Jubel = Anschwellen, Buh = tiefer Formant (Bandpass 250 Hz) |
| Anzählen | kurzer Gong-Ton je Zahl; optional `speechSynthesis` deutsch „Eins … Zehn“ (abschaltbar) |
| Niederschlag | Aufprall + Raunen des Publikums |

---

## 4. Repo-Integration

### 4.1 Dateien

```
src/shared/boxing.ts          Typen (BoxMove, BoxingView, FighterView, BoxEvent, BoxingOptions),
                              Konstanten (Timing-/Schadens-Tabellen, Defaults), isMove(), isOptions()
src/server/boxing.ts          class Boxing: Partie (Modus, Bracket/Warteschlange), Fight-Zustandsautomat
src/server/boxingBot.ts       KI-Policy (injizierbarer PRNG)
src/client/Boxing.tsx         BoxingScreen (TV) + BoxingPad (Handy), Routing der Unteransichten
src/client/boxing/Arena.ts    mount(): Renderer, Ring, Licht, Publikum, Kameras, Render-Loop, Cleanup
src/client/boxing/Boxer.ts    Rig + Animation eines Boxers
src/client/boxing/Fx.ts       Partikelpool, Hit-Stop/Zeitskala, Shake
src/client/boxing/Hud.tsx     HTML-Overlay
src/client/boxing/sound.ts    Web-Audio-Synthese
src/client/boxing/gesture.ts  reine Sensor-Filter/Klassifikation (Node-testbar)
src/client/boxing/Motion.tsx  Freigabe, Kalibrierung, Sensor-Listener → gesture.ts
src/client/boxing/Touch.tsx   Touch-/Swipe-Fläche
src/client/boxing/boxing.css  alles unter .boxing gescoped (globale button/i/b-Stile bewusst überschreiben)
src/client/three/lifecycle.ts disposeTree, adaptiveQuality, onContextLost (neu, nur von Boxen genutzt)
tests/boxing.test.ts          Regeln mit t.mock.timers + gemocktem performance.now
tests/boxing-bot.test.ts      KI und Simulation
tests/boxing-gesture.test.ts  Gestenerkennung mit synthetischen Kurven + Fixtures
tests/boxing-socket.test.ts   Socket-Ablauf (Muster lobby/hunt-socket)
tests/fixtures/motion/*.json  aufgenommene Sensorspuren
scripts/boxing-browser.mjs    Browserdurchlauf (Muster bomb-browser.mjs)
```

Geänderte Dateien: `src/shared/protocol.ts`, `src/server/lobby.ts`, `src/client/main.tsx`,
`src/client/studio/Cast.ts` (additive Rückgabe), `README.md`. M2: Host-Linkauswahl in `src/client/main.tsx`
(HTTPS-Origin, §2.6). `src/server/index.ts` bleibt unverändert.

### 4.2 Protokoll

```ts
// src/shared/boxing.ts
export type BoxingOptions = {
  rounds: 1 | 2 | 3;                        // Einzelkampf bzw. Turnierfinale, Default 3
  prelimRounds: 1 | 2 | 3;                  // Turnier-Vorrunden und KotR, Default 1
  seconds: 60 | 90 | 120;                   // Default 90
  ai: "easy" | "normal" | "hard";          // nur bei 1 Spieler
  multi: "cup" | "king";                    // nur bei ≥ 3 Spielern
};
export type BoxingView = {
  id: string; bout: number; mode: "ai" | "duel" | "cup" | "king";
  phase: "brief" | "intro" | "fight" | "knockdown" | "roundEnd" | "decision" | "result"
       | "between" | "finished";
  paused?: { reason: "offline" | "host"; seat?: number; since: number; forfeitAt?: number };
  now: number; options: BoxingOptions;
  round: number; endsAt?: number;            // Rundenuhr (Kampfuhr-Zeit)
  corners: [FighterView, FighterView];
  events: BoxEvent[];
  bracket?: { rounds: { a?: number; b?: number; winner?: number }[][] };  // Seats, -1 = KI
  queue?: number[]; streak?: { seat: number; wins: number };
  standings: { seat: number; name: string; character: number; wins: number }[];
  hype: [number, number];                    // 0..1 je Ecke, nur Optik, ohne Spieleffekt
  you?: { role: "fighter" | "spectator" | "waiting"; corner?: 0 | 1; ready?: boolean; cheerAt?: number };
};

// src/shared/protocol.ts
View.boxing?: BoxingView
ClientEvents.box:    (id: string, bout: number, move: BoxMove) => void;
ClientEvents.boxing: (id: string, cmd: "begin" | "pause" | "resume" | "skip" | "forfeit") => void; // nur Host
ClientEvents.start:  kind um "boxing" erweitert, 5. Parameter options?: BoxingOptions
```

- Host- und Spieler-View enthalten dieselben Kampfdaten (es gibt keine Geheimnisse); nur `you` ist
  rollenspezifisch. Ziel `< 1,5 KB` pro View. KI-Interna erscheinen nie in einer View.

### 4.3 Lobby (`src/server/lobby.ts`)

- `Room.boxing?: Boxing`; in `view()` für Host und Spieler `boxing: room.boxing?.view(seat)`.
- `previous`-Ermittlung im `start`-Handler um `room.boxing` ergänzen; `character`-Sperre ebenso; alle anderen
  Spielstarts und `"lobby"` löschen `room.boxing` (und `stop()` räumt Timer auf).
- `kind === "boxing"`: **≥ 1** Online-Spieler (Ausnahme zur 2er-Regel), Optionen mit `isOptions()` validieren,
  ungültig → stillschweigend ignorieren. `online`-Callback wie bei der Bombe.
- `socket.on("box")`: Guard `active?.connection === socket`, `active.seat > 0`, `isMove(move)`, dann
  `room.boxing?.act(active.seat, id, bout, move)`.
- `socket.on("boxing")`: nur Host (`active.seat === 0`), ID prüfen.
- `disconnect`: `room.boxing?.release(seat)` (Deckung/Lean lösen).

### 4.4 Client (`src/client/main.tsx`)

- Routing: `view.boxing` → `BoxingScreen` (Host) bzw. `BoxingPad` (Spieler).
- Spielliste des Hosts: „Boxkampf“ mit Dialog (Runden, Rundenlänge, bei 1 Spieler KI-Stufe, ab 3 Spielern
  Turnier/King of the Ring und „Runden pro Vorrundenkampf“, vorbelegt mit 1 × 90 s Vorrunde / 3 × 90 s Finale).
  Startbutton aktiv ab 1 Online-Spieler.
- Revanche: `start(id, "boxing", undefined, undefined, options)` → neue Instanz, neue ID, Punkte 0.

---

## 5. Meilensteine (jeweils testbar)

Vor jedem Abschluss: `npm run typecheck`, `npm run build`, `npm test`; README-„Prüfungen“ nur um tatsächlich
Ausgeführtes ergänzen; Sichtprüfung 1280 × 720 und 390 × 844.

### M1 – Ring, zwei Boxer, Touch, 1v1/KI spielbar
- Server: Phasen `brief → intro → fight → roundEnd → decision → result → finished`, Schlagarten, Zonen,
  Deckung, Lean-Ausweichen (ohne Konterfenster), Ausdauer inkl. Spam-Bremse, Runden/Uhr/Wertung.
  HP 0 = sofortiges KO (Anzählen erst M3). KI alle drei Stufen. Pause bei Offline + Aufgabe.
- TV: Ring, Licht, einfaches Publikum, 2 Boxer aus `candidate` + Handschuhe, Grund-Animationen, Split-Screen /
  Vollbild, halbtransparenter eigener Boxer, HUD, 2D-Fallback, vollständiges Dispose.
- Handy: Touch-Modus, Tastaturbelegung, Statusanzeige, Wake Lock wo verfügbar.
- Tests: `boxing.test.ts` (Timing-Tabelle, Block-Matrix, Ausweichen, Ausdauer, Spam, Kombo, Rundenwertung,
  Gleichstand, Validierung, Pause verschiebt Fristen), `boxing-socket.test.ts` (Start mit 1 Spieler → KI,
  2 Spieler, falsche ID/Bout/Seat ignoriert, Reconnect ohne Doppelung, Identität nur aus Sitzung),
  `scripts/boxing-browser.mjs` (Kampf per Touch-Klicks, Screenshots, `renderer.info.memory` = 0 nach Verlassen).
- **Abnahme:** Ein Mensch gewinnt gegen „Leicht“ und kann gegen „Schwer“ verlieren; 1v1 per Touch auf zwei Handys
  im WLAN ohne spürbare Verzögerung.

### M2 – Motion-Steuerung und Kalibrierung
- `gesture.ts`, `Motion.tsx`, Freigabe-Flow, Kalibrierung, Probeschläge, Empfindlichkeit, Handwahl, automatischer
  Touch-Fallback, Debug-Aufnahme.
- Kein Server-HTTPS. Host-Link/QR übernimmt eine `https://`-Origin (§2.6) + README-Abschnitt zum HTTPS-Tunnel.
- Tests: `boxing-gesture.test.ts` – synthetische Kurven (Jab/Haken/Uppercut je beidhändig, Bremspeak erzeugt
  keinen Zweitschlag, Rauschen/Gehen erzeugt keine Schläge, Lean-Hysterese, Kalibrierung bei schräg gehaltenem
  Handy) und ≥ 3 echte Aufnahmen (iOS + Android) mit ≥ 90 % korrekt klassifizierten Schlägen.
- **Abnahme:** Echte Handys (iOS Safari, Android Chrome) über einen HTTPS-Tunnel: QR-Code zeigt die
  `https://`-Adresse, Freigabe, Kalibrierung, Kampf mit Motion. Im normalen `http://`-WLAN startet das Pad ohne
  Rückfrage im Touch-Modus mit sichtbarer Begründung.

### M3 – Slow-Mo-Konter, Knockdown-Phase, Audio/VFX-Polish
- Server: Perfektes Ausweichen + Konterfenster, Überstrecken, Treffer-Unterbrechung, Deckungsbruch,
  Niederschlag/Anzählen/Aufstehen, TKO, Entscheidungsrunde.
- TV: Hit-Stop, Slow-Mo, Comic-Sterne/„POW“, Shake, Taumeln, Niederschlags-/Aufsteh-Animation, Ringrichter,
  Seile wippen, prozedurales Audio komplett, `prefers-reduced-motion`.
- Handy: Aufsteh-Bildschirm (Tippen + Schütteln), Banner, Vibration.
- Tests: Konterfenster-Grenzen (±1 ms um 90/350/400 ms), Konter ignoriert Deckung, `need` je `kdTotal`,
  Fortschrittsverfall, Tap-Cap, 3 Niederschläge = TKO, Uhr steht beim Anzählen, gleichzeitige Impacts.
- **Abnahme:** Konter fühlt sich im 1v1 klar belohnend an; Niederschlag mit Aufstehen auf echten Handys getestet.

### M4 – Turnier, King of the Ring, Publikum, Simulation
- Server: Bracket mit Freilosen, KotR-Warteschlange, `between`, Walkover bei Offline, Endwertung; `cheer` mit
  Cooldowns und Hype (nur Anzeige). Vorrunden/KotR mit `prelimRounds`, Finale mit `rounds`.
- TV: Bracket-/Queue-Ansicht, Kampfleiste, Publikumsreaktionen, Zuschauer-Ticker. Handy: Zuschauer-Pad.
- Tests: Bracket für 3–8 Spieler (jeder kämpft höchstens einmal pro Turnierrunde, genau ein Sieger), KotR-Ende,
  Cheer-Cooldown/Validierung, Disconnect mitten im Turnier; **Simulation** (`boxing-bot.test.ts`, gemockte Uhr,
  Seed): 500 Kämpfe Bot gegen Bot je Stufenpaar → Invarianten (HP/Ausdauer in Grenzen, jede Partie endet, keine
  hängenden Timer), Balance (Schwer schlägt Leicht in ≥ 85 %, mittlere Kampfdauer im Rahmen), **Spam-Bot verliert
  gegen Normal-Bot in ≥ 90 %**.
- Zusätzliche Tests: Finale nutzt `rounds`, Vorrunden `prelimRounds`; Cheers ändern keinen Kampfwert
  (identischer Ausgang zweier Seed-Simulationen mit/ohne Cheer-Spam).
- README: Spielregeln-Abschnitt, Steuerung, HTTPS-Tunnel-Hinweis, ausgeführte Prüfungen.
- **Abnahme:** 8 Spieler im WLAN spielen ein Turnier bis zum Ende inklusive eines Reconnects.

---

## 6. Entscheidungen (vor Meilenstein 1 festgelegt)

1. **Kampflänge ab 3 Spielern:** Vorrunden (und KotR-Kämpfe) `1 × 90 s`, Turnierfinale `3 × 90 s` als Default;
   im Setup umstellbar über `prelimRounds`, `rounds`, `seconds` (§1.9, §1.12, §4.2).
2. **Publikum:** Nur Optik und Sound (Jubel/Buh-Audio, Kamerablitze, animiertes Publikum, Reaktionen am Ring).
   Kein Spieleffekt; `hype` ist reiner Anzeigewert und wird von der Kampflogik nie gelesen (§1.12, §3.4).
3. **HTTPS:** Keine eigene Zertifikatslogik im Server. Motion automatisch im Secure Context (`https://` über
   Tunnel/Hosting), sonst automatischer Touch-Fallback. Host-Link/QR übernimmt eine `https://`-Origin, auch ohne
   `PUBLIC_BASE_URL` (clientseitiger Fix in M2, §2.6).
