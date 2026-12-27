# Spec: „Ebbe & Flut“ – 3D-Party-Brettspiel auf Sonnen-Insel, Vulkan-Gipfel und Schatz-Hafen

Stand: 27.12.2026 · Status: M1 bis M4 auf allen drei Brettern umgesetzt, acht Minispiele hängen am Rundenende-Hook (2.1), ihre Platzierung bestimmt die Zugfolge (1.9). Neu: Bereit-Phase, Lade-Abgleich mit dem Fernseher, keine Fristen auf dem Brett, eigenes Aussehen je Brett (4.7). M2 bis M4 sind an TV und Handy noch nicht gespielt, die Neuerungen mit `npm test` geprüft, aber nicht im Browser. · intern `kind: "party"`, Raumfeld `room.party`, Wurzelklasse `.party`, CSS-Präfix `mp-`

2–4 Personen ziehen mit ihren Tierfiguren über ein Brett, sammeln Münzen und tauschen sie gegen Leuchtperlen. Nach jeder Brett-Runde spielen alle gleichzeitig ein kurzes Minispiel am Handy.
Drei Bretter stehen zur Wahl: Auf der **Sonnen-Insel** wechselt alle drei Runden das Meer zwischen Ebbe und Flut und verändert die Wege (1.1 bis 1.7). Der **Vulkan-Gipfel** ist ein Aufstieg mit fester Perle am Ziel, schwankendem Preis und einem Berg, der alle drei Runden bebt (1.10). Im **Schatz-Hafen** gibt es keine Leuchtperle, dort bringen vier Türme Perlen, in die alle Münzen einzahlen (1.11).
3D am TV, reines 2D am Handy.

Technische Vorlagen: Heiße Kartoffel (100-ms-Takt, `step`, geheimer Zustand in `#`-Feldern, Figuren mit Beinen), Punktlandung (Uhrenabgleich, `push(seat)`) und Kniffel (`useAutoSeats`). Eigene Festlegungen sind mit **[Annahme]** markiert, Schätzwerte mit **[Schätzung]**.

### Eigenständigkeit

Das Spiel ist ein Original und keine Nachbildung eines bestehenden Brettspiels. Titel, Figuren (die acht Tiere des Projekts), Brett, Optik, Gegenstände, Klänge und Musik sind eigene Entwürfe. Gegenüber dem Auftrag ändern sich deshalb nur Namen und Aussehen, nicht die Mechanik:

| Auftrag | In dieser Spec |
|---|---|
| Anzeigename | **„Ebbe & Flut“**, Untertitel „Party auf der Sonnen-Insel“ |
| Stern, Stern-Podest, Bonus-Sterne | **Leuchtperle**, **Perlmuschel** (Riesenmuschel, die sich öffnet), **Bonus-Perlen** |
| Goldenes Rohr | **Strudel** (goldener Wirbel trägt die Figur vor die Perlmuschel, den Gipfel oder einen Turm) |
| Leuchtender Würfelblock über dem Kopf | **Zahlenfass**: zehnseitiges Holzfass, das die Figur mit Anlauf anstößt |
| Doppelwürfel, Wunsch-Würfel | **Doppelfass**, **Wunschfass** |

Interne Namen (`kind`, Dateien, Präfix) bleiben wie im Auftrag. Die Ansagen in den Minispielen macht eine eigene Figur, **Käpt’n Möwe**.

**Nicht enthalten:** Bretter über die drei hinaus, Team-Modus, Schalter für Zugzeit, Bonus-Perlen, Items oder Gezeiten, Reaktionen für Zuschauer, gespeicherte Partien.

## 1. Brett und Regeln

### 1.1 Aufbau der Sonnen-Insel

```text
                          s1 ──▶ s2 ──▶ s3 ──▶ s4        🗼 Leuchtturm
                         ╱     Sandbank (nur Ebbe)  ╲
          w7 ─▶ w8 ─────┘                             └▶ e6 ◀─ e5
     w6 ╱          ╲ w9                    e9 ╱ e8 ◀ e7 ◀┘     ╲ e4
  w5 🛒              w10 ══▶ b1 ══▶ e10                          │
   │   WEST-INSEL     │     Zollbrücke   │      OST-INSEL        │
  w4                 w11 ◀══ b2 ◀══ e11                         e3
     w3 ╲          ╱ w12                 e12 ╲                 ╱ e2
          w2 ◀ w1 ◀ w0 ◀ w13              e13 ─▶ e0 ─▶ e1
                     Start, Steg im Süden
```

- **34 Felder:** zwei Ringe zu je 14 Feldern, 2 Brückenfelder, 4 Sandbankfelder. Der Graph ist gerichtet, Pfeile am Boden zeigen die Laufrichtung.
- Der West-Ring läuft im Uhrzeigersinn (`w0 → w1 → … → w13 → w0`), der Ost-Ring dagegen (`e0 → e1 → … → e13 → e0`). An der Brücke laufen beide nach Süden. So entsteht die Acht, und keine zwei Spuren kreuzen sich.
- Alle starten auf `w0` neben dem Holzsteg.

**Zusätzliche Kanten**

| Weg | Kanten | Wann | Kosten |
|---|---|---|---|
| Brücke nach Osten | `w10 → b1 → e10` | immer | Zoll beim Betreten von `b1` |
| Brücke nach Westen | `e11 → b2 → w11` | immer | Zoll beim Betreten von `b2` |
| Sandbank zum Leuchtturm | `w8 → s1 → s2 → s3 → s4 → e6` | nur Ebbe | kostenlos |

Es gibt also drei Abzweigungen: `w8` (nur bei Ebbe), `w10` und `e11`. Wer auf dem Ring bleiben will, darf das immer.

Die Sandbank führt nur nach Osten **[Annahme]**. Dort ist sie die Abkürzung: Von `w8` zum Leuchtturm-Platz `e7` sind es bei Ebbe 6 Felder, bei Flut 15. Eine Spur zurück nach Westen brächte zu keinem Perlen-Platz einen kürzeren Weg, sie sparte nur den Zoll.

### 1.2 Felder

| Typ | Anzahl | Felder | Wirkung beim Landen |
|---|---|---|---|
| Blau (Welle) | 17 | `w0 w1 w4 w6 w8 w10 w11 e0 e2 e5 e7 e10 e11 b2 s1 s3 s4` | +3 Münzen |
| Rot (Krebs) | 6 | `w2 w7 w13 e1 e6 e13` | −3 Münzen, nie unter 0 |
| Ereignis `?` | 4 | `w3 e4 e9 b1` | siehe 1.5 |
| Shop | 2 | `w5 e8` | öffnet schon beim **Vorbeilaufen** |
| Klau-Stand `K` | 2 | `w12 e3` | siehe 1.6 |
| Duell `VS` | 2 | `w9 e12` | siehe 1.6 |
| Muschelbank | 1 | `s2` | +5 Münzen, auch beim Vorbeilaufen |

- Jeder Typ hat Farbe **und** Symbol, damit niemand Farben unterscheiden können muss.
- Shop und Perlmuschel halten den Zug kurz an und kosten keinen Schritt. Nur beim Landen wären Shops zu selten: 2 von 34 Feldern. **[Annahme]**
- Der Start auf `w0` löst nichts aus.

**Positionen** (x nach Osten, z nach Süden, in Metern). Ringfeld `i` mit `t = i · 360° / 14`: West `(−7,6 − 5,2 · sin t, 4,2 · cos t)`, Ost `(7,6 + 5,2 · sin t, 4,2 · cos t)`.
Dazu `b1 (0 / −0,9)`, `b2 (0 / 0,9)`, `s1 (−2,6 / −5,6)`, `s2 (0,9 / −6,5)`, `s3 (4,4 / −6,7)`, `s4 (7,7 / −6,5)`. Der kleinste Abstand zweier Felder ist 1,8 m, der weiteste Hüpfer 3,6 m. Ein Feld hat 0,8 m Radius.

### 1.3 Ebbe und Flut

- Runde 1–3 ist Ebbe, danach wechselt der Stand nach je drei vollen Runden. Der Wechsel kommt nach dem Minispiel, vor der nächsten Runde.
- Ein `?`-Feld kann ihn sofort auslösen. Danach zählt die Frist neu: Der neue Stand gilt für den Rest der laufenden Runde und drei volle Runden.
- **Flut:** Die Kante `w8 → s1` fehlt. Wer auf der Sandbank steht, wird ans nächste Ufer gespült: von `s1` und `s2` nach `w9`, von `s3` und `s4` nach `e6`. Das Zielfeld löst nichts aus.
- Der TV zeigt immer, wie viele Runden der Stand noch hält.

### 1.4 Zoll

- Startwert 5 Münzen, fällig beim Betreten von `b1` oder `b2`. Der Preis steht am TV auf dem Zollhaus und am Handy auf dem Richtungsknopf.
- Wer zu wenig hat, zahlt, was da ist. Niemand bleibt vor der Brücke hängen.
- `b1` ist das Zollhaus: Wer dort landet, legt den Zoll für alle auf 0, 5 oder 10 fest. Der Wert gilt bis zur nächsten Änderung.

### 1.5 Ereignisse

Jedes `?` zieht zur Hälfte ein Ereignis des Bretts, zur Hälfte ein allgemeines. Zwei Felder sind fest: `b1` ändert immer den Zoll, `h1` immer den Gipfel-Preis.

| Ereignis | Wirkung |
|---|---|
| Münzregen | alle +3, wer ihn auslöst +6 |
| Platztausch | tauscht die Position mit einem zufälligen Gegner, beide Felder lösen nichts aus |
| Fundstück | ein zufälliger Gegenstand, nur mit freiem Platz in der Tasche |
| Insel: Gezeitenwechsel (2 von 3) | Ebbe und Flut tauschen sofort |
| Insel: Zoll ändern (1 von 3) | Wahl zwischen 0, 5 und 10 |
| Vulkan: Grollen (2 von 3) | wie 1.10, trifft sofort alle auf den Risiko-Pfaden |
| Vulkan: neuer Preis (1 von 3) | springt auf einen der beiden anderen Werte |
| Hafen: Zuschuss | 5 Münzen Einsatz vom Hafen in einen Turm nach Wahl |
| Hafen: Bonus oder Steuer | je Turm mit mindestens Stufe 1 bekommt oder zahlt der Besitzer 3 Münzen; gehört noch keiner jemandem, gibt es den Zuschuss |

### 1.6 Klauen und Duell

- **Klau-Stand:** Ziel und Beute in einer Auswahl. Münzen sind kostenlos: zufällig 6–10, höchstens was das Opfer hat. Eine Perle kostet auf Insel und Vulkan 40 Münzen Gebühr und braucht ein Opfer mit mindestens einer Perle.
- **Sabotage (Hafen):** Statt einer Perle kostet es 25 Münzen, einem Turm 15 Münzen Einsatz seines Besitzers zu nehmen. Danach gelten dieselben Regeln wie beim Einzahlen: Der Turm kann eine Stufe verlieren, an die nächste Person gehen (bei Gleichstand nicht) oder frei werden. Gerechnet wird nur in `raidIn`.
- Auslassen geht immer. Ist bei niemandem etwas zu holen, zählt das Feld +3.
- Wehrt ein Schutzschild ab, ist das Schild verbraucht und die Gebühr kommt zurück.
- **Duell:** Der Auslöser wählt Gegner und Einsatz in einem Tipp, 5 oder 10 Münzen, höchstens was beide haben. Hat jemand weniger als 5, geht es um genau diesen Rest. Danach stoßen beide ihr Zahlenfass (1–10) an, ohne Zeitdruck. Der höhere Wurf gewinnt den Topf, bei Gleichstand behält jeder seinen Einsatz.
- Hat jemand 0 Münzen, beträgt der Einsatz 3 und kommt aus der Bank, verlieren kostet dann nichts. So fällt das Feld nie aus. **[Annahme]**

### 1.7 Leuchtperlen

- **Sechs feste Plätze:** `w1`, `w6`, `w11`, `e2`, `e7` (Leuchtturm), `e13`. Auf genau einem steht die offene Perlmuschel neben dem Feld.
- Wer das Feld erreicht oder überquert, darf für **20 Münzen** eine Perle kaufen, höchstens eine je Halt. Wer weniger hat, läuft ohne Halt weiter.
- Nach dem Kauf wandert die Muschel zufällig auf einen der fünf anderen Plätze. Der erste Platz ist nie `w1`, weil er direkt hinter dem Start liegt.

### 1.8 Gegenstände

Höchstens drei je Person, einer je Zug, immer vor dem Wurf. Ihr Bestand ist öffentlich.

| Gegenstand | Preis | Wirkung |
|---|---|---|
| Doppelfass | 5 | zwei Fässer 1–10, die Summe zählt |
| Wunschfass | 8 | exakte Zahl 1–6 wählen |
| Strudel | 18, Vulkan 25, Hafen 15 | setzt die Figur direkt vor das Ziel, danach normaler Wurf: Insel vor die Perlmuschel, Vulkan auf `v16` vor den Gipfel, Hafen vor einen Turm nach Wahl |
| Schnecken-Fluch | 5 | das Ziel würfelt im nächsten Zug nur 1–3 |
| Tausch-Handschuh | 8 | Position mit einem Gegner tauschen, danach normaler Wurf |
| Schutzschild | 6 | wird aktiviert und wehrt den nächsten Klau oder Fluch ab |

- Alle beginnen mit **15 Münzen und einem Doppelfass** **[Annahme]**. Mit 10 Münzen bleibt zu viert in der kurzen Partie etwa jeder Zweite ohne Perle, mit 15 noch gut jeder Dritte.
- Der Shop bietet immer alle sechs an, ein Kauf je Halt. Mit vollen Taschen zeigt er nur „Tasche voll“ und hält nicht an, ebenso ohne Halt bei weniger als 5 Münzen.
- Das Feld vor der Muschel ist der Vorgänger auf dem Ring, bei `w1` also `w0`.
- Der Fluch wirkt auch auf Doppelfass (zweimal 1–3) und Wunschfass (nur 1–3). Zwei Flüche stapeln nicht, zwei aktive Schilde auch nicht.
- Strudel, Tausch und Wegspülen zählen nicht als gelaufene Felder und lösen kein Feld aus.

### 1.9 Runden, Endspurt, Siegerehrung

- **Setup:** genau zwei Optionen, Brett (Sonnen-Insel als Standard, Vulkan-Gipfel, Schatz-Hafen) und Rundenzahl: 5 (Kurz), 10 (Standard), 15 (Lang).
- Die Zugfolge der ersten Runde wird beim Start ausgelost. Ab dann würfelt zuerst, wer im Minispiel davor vorn lag; bei gleichem Platz bleibt es bei der bisherigen Folge, ein abgebrochenes Minispiel ändert also nichts. Die neue Folge steht schon bei der Abrechnung an den Spielerkarten.
- **Endspurt:** In den letzten drei Runden zählen Blau und Rot doppelt (±6). Die Muschelbank bleibt bei +5.
- **Drei Bonus-Perlen** nach der letzten Runde: meiste gelaufene Felder, meiste genutzte Gegenstände, meiste Siege (Duelle und erste Plätze am Rundenende). Sie zählen als `directPearls`, am Hafen bleibt also `pearls = directPearls + towerPearls`. Bei Gleichstand bekommen alle Führenden eine, bei Höchstwert 0 niemand.
- **Rangfolge:** Perlen, dann Münzen, dann Siege. Danach teilen sich Gleiche den Platz.

**Dauer [Schätzung]:** etwa 9 s je Zug und 27 s je Minispiel. Zu viert sind das rund 65 s je Runde, also etwa 6, 11 oder 17 Minuten.
**Perlen [Schätzung]:** Eine grobe Nebenrechnung ohne Gegenstände, Klau und Bonus ergab zu viert im Schnitt knapp 3, 6,5 und 10 Käufe je Partie. Das ist ein Startwert, kein Beleg für das Spielgefühl.

### 1.10 Vulkan-Gipfel

```text
                       🏛 top (Tempel, Perle)
                        ▲
        s5 ─▶ v14 ─▶ v15 ─▶ v16
       ╱       ▲
     s4        h2 ⚠
   s3 🛒       │ obere Hängebrücke
     s2        h1 ⚠
       ╲ s1    │
            ◀─ v13 ◀─ v12 ◀─ v11 ◀─ v10 ◀─ v9 ◀─ v8          (Rückseite, nach Westen)
                            Sammelpunkt        ▲  ▲ a5 ◀─ a4
                            untere Hängebrücke │        ▲
                                            g2 ⚠        a3
                                            g1 ⚠        a2 🛒
                                               │      ╱
   v0 ─▶ v1 ─▶ v2 ─▶ v3 ─▶ v4 ─▶ v5 ─▶ v6 ─▶ v7 ─▶ a1
   Start-Camp                 Sammelpunkt
```

- **32 Felder** auf einer Schraube von 0,1 m bis 4,75 m Höhe: 17 auf dem Hauptweg (`v0`–`v16`), 10 auf zwei Serpentinen, 4 auf zwei Risiko-Pfaden, dazu der Gipfel `top`. Der Graph kennt nur bergauf.

| Typ | Anzahl | Felder |
|---|---|---|
| Blau | 18 | `v0 v1 v3 v5 v7 v8 v11 v13 v14 v16 a1 a3 a4 a5 s1 s2 s4 s5` |
| Rot | 4 | `v6 v10 g1 h2` |
| Ereignis `?` | 3 | `v4 g2 h1` |
| Shop | 2 | `a2 s3` |
| Klau-Stand `K` | 2 | `v2 v12` |
| Duell `VS` | 2 | `v9 v15` |
| Gipfel | 1 | `top` |

**Gabelungen**

| An | Sicher | Risiko |
|---|---|---|
| `v7` | `a1`–`a5`: 6 Felder bis `v8`, nur Blau und ein Shop | `g1 g2`: 3 Felder bis `v8`, Rot und `?` auf der Hängebrücke |
| `v13` | `s1`–`s5`: 6 Felder bis `v14`, nur Blau und ein Shop | `h1 h2`: 3 Felder bis `v14`, `?` auf der Hängebrücke und Rot |

**Perle und Preis**

- Die Leuchtperle steht immer im Tempel auf `top`. Sie wandert nicht, dafür schwankt ihr Preis: Er beginnt bei **20** und springt nach jedem Kauf zufällig auf einen der beiden anderen Werte aus **10, 20 und 30**.
- Der Gipfel hält jeden Zug an, auch mit übrigen Schritten. Wer genug Münzen hat, darf eine Perle kaufen.
- Danach fliegt die Figur zurück auf `v0`, ob mit oder ohne Kauf. Übrige Schritte verfallen, `v0` löst nichts aus. Sonst säße fest, wer oben zu wenig Geld hat. **[Annahme]**

**Grollen**

- Nach je drei vollen Runden bebt der Berg, vor der nächsten Runde. Wer dann auf einem Risiko-Feld steht, rutscht den Weg zurück zum Sammelpunkt darunter: von `g1` und `g2` auf `v5` (3 oder 4 Felder), von `h1` und `h2` auf `v11` (ebenso). Das Zielfeld löst nichts aus.
- Die Sammelpunkte liegen vor der Gabelung auf dem Hauptweg. Von dort sind beide Wege wieder offen, niemand bleibt hängen.
- Ein `?` kann das Grollen sofort auslösen. Es trifft auch, wer es ausgelöst hat. Danach zählt die Frist neu: Rest der laufenden Runde und drei volle Runden.

**Ereignisse:** `h1` ändert immer den Preis, `v4` und `g2` ziehen gemischt (1.5).

Der **Strudel** setzt auf `v16`, der nächste Wurf erreicht also sicher den Gipfel. Weil er den ganzen Aufstieg erspart, kostet er hier 25.

### 1.11 Schatz-Hafen

```text
       [A]                                [B]
q19 ◀─ q18 ◀─ q17 ◀─ q16 ◀── q15 ◀─ q14 ◀─ q13 ◀─ q12
 │                    ▲       │                    ▲
q20                  u3      d1                   q11
q21                   │       │                   q10
q22 🛒    Becken     u2      d2     Becken        q9
q23                   │       │                   q8 🛒
q24                   │       │                   q7
q25                  u1      d3           [D]     q6
 ▼     [C]            │       ▼                    ▲
q26 ─▶ q27 ─▶ q0  ─▶ q1  ──▶ q2  ─▶ q3  ─▶ q4  ─▶ q5
             Start
```

- **34 Felder:** ein Rundkurs aus 28 Feldern auf dem Kai (`q0`–`q27`, vorn nach Osten, hinten nach Westen) und zwei schlanke Holzstege über das Becken mit je 3 Feldern. C steht links außen neben dem Weg zwischen `q25` und `q26`, D innen am Becken.
- **Zwei Abzweigungen:** An `q1` führt `u1 u2 u3` nach Norden auf `q16`, an `q15` führt `d1 d2 d3` nach Süden auf `q2`. Die Stege kosten nichts. Geradeaus kommt von `q1` nach 3 Feldern Turm D, über den Steg nach 6 Feldern Turm A. An `q15` sind es 3 Felder bis A und 6 bis D.
- Ein ganzer Umlauf führt an allen vier Türmen vorbei. Über die Stege pendelt man nach 17 Feldern im Kreis: Osthälfte mit D und B, Westhälfte mit A und C.

| Typ | Anzahl | Felder |
|---|---|---|
| Blau | 15 | `q0 q1 q2 q5 q9 q14 q15 q16 q19 q23 q26 u1 u3 d1 d3` |
| Rot | 5 | `q3 q7 q12 q17 q21` |
| Turm | 4 | `q18` (A) `q13` (B) `q27` (C) `q4` (D) |
| Ereignis `?` | 4 | `q10 q25 u2 d2` |
| Shop | 2 | `q8 q22` |
| Klau-Stand `K` | 2 | `q11 q24` |
| Duell `VS` | 2 | `q6 q20` |

**Türme**

- Wer ein Turm-Feld erreicht oder überquert, hält kurz an und darf einzahlen: **5, 10, 15 oder 20 Münzen**, höchstens so viel, wie da ist. Überspringen kostet nichts. Der Halt verbraucht keinen Schritt. Mit weniger als 5 Münzen läuft man ohne Halt vorbei.
- Einsätze bleiben für die ganze Partie im Turm und sind öffentlich. Der Turm gehört, wer **am meisten** eingezahlt hat. Bei **Gleichstand** behält ihn, wer ihn schon hatte.
- Es zählt nur der Einsatz der Person, der der Turm gehört:

| Ihr Einsatz | unter 10 | ab 10 | ab 30 | ab 50 |
|---|---|---|---|---|
| Stufe | 0, noch frei | 1 | 2 | 3 |
| Perlen | 0 | 1 | 2 | 3 |

- Bei einer Übernahme wechseln Turm, Fahne und Perlen sofort. Türme bringen Perlen nur, solange sie einem gehören.
- **Zwei Arten Perlen:** `directPearls` gehören der Person fest (gekauft, ab M2 auch Bonus). `towerPearls` rechnet der Server aus dem Besitz aus, sie werden nie gutgeschrieben. Für die Rangfolge zählt `pearls = directPearls + towerPearls`. Klauen lassen sich Perlen am Hafen nicht, dafür gibt es die Sabotage (1.6). **[Annahme]**
- Wer auf einem Turm-Feld landet, bekommt danach +3 wie auf Blau. **[Annahme]** Im Endspurt verdoppelt sich das nicht.
- Besitz und Stufe rechnen nur `investIn` und `raidIn` in `partyBoards/harbor.ts`. Server, Bots und die Vorschau am Handy nutzen dieselben Funktionen.

## 2. Minispiele

### 2.1 Rundenende-Hook

**Stand M2:** Die Minispiele aus 2.2 bis 2.7 entstehen als eigenständige Spiele in getrennten Worktrees. Die Brett-Engine kennt nur die Schnittstelle in `src/server/party/bonus.ts`:

```ts
type BonusContext = {
  seats: readonly number[];          // 2–4 aktive Plätze
  round: number;
  rng: Rng;
  online(seat: number): boolean;
  notify(): void;                    // nach jeder sichtbaren Änderung
};
type RoundBonus = {
  readonly done: boolean;
  tick(t: number): void;             // Spielzeit in ms seit Beginn, steht in der Pause
  act(seat: number, input: unknown): void; // aus `{ type: "bonus", input }`, ungeprüft
  view(seat: number): RoundBonusView; // 0 = TV; einzige Projektion
  scores(): { seat: number; score: number }[]; // höher ist besser, 0 = nichts geschafft
  dispose(): void;                   // stoppt eigene Timer
};
type RoundBonusAdapter = (ctx: BonusContext) => RoundBonus;
```

- **Bereit-Phase (`ready`):** Nach dem letzten Zug jeder Runde, auch der letzten, steht das Minispiel zuerst an. Der TV zeigt Titel, zwei Regelzeilen, Preisgeld, den Bereit-Stand aller und **Jetzt starten** (auch am Handy mit Host-Rechten), jedes Mitspieler-Handy Kurzregel und **Bereit!**. Bots gelten sofort als bereit. Es geht los, sobald alle verbundenen Menschen bereit sind oder der Host startet. Ist kein Mensch verbunden, startet es nach 2 s (`botStartMs`), getrennte Menschen bekommen vorher die Schonfrist aus 3.8. Kein Countdown.
- Dann beginnt die Phase `bonus` und das Minispiel läuft sofort. Sobald `done` gilt (spätestens nach 240 s), rechnet `rankBonus` aus `scores()` Plätze und Prämien, die Phase `payout` zeigt sie 2,3 s und übernimmt die Plätze als neue Zugfolge (1.9). Danach folgen Brettwechsel, nächste Runde oder Siegerehrung.
- **Eingebettete Spiele:** Shy Guy Says, Look Away, Balloon Burst, Blinde Stoppuhr, Bowser's Big Blast, Perfect Slice, Bumper Balls und Heiße Kartoffel (als K.o.) laufen mit ihren eigenen Server-Klassen, ohne Setup und mit einer Runde. Ihre internen Fristen bleiben. Ist 15 s lang kein Handy verbunden, geht es ohne Wertung zurück aufs Brett.
- **Wertung Bumper Balls:** wie im Spiel nach Punkten (Rausschubsen 1, Übrigbleiben 3, gemeinsam Letzte je 1), bei Gleichstand zählt, wer länger oben war. Wer im selben Takt als Letzter fällt, teilt sich den Platz.
- **Wertung Heiße Kartoffel:** Reihenfolge des Ausscheidens, wer übrig bleibt, gewinnt.
- **Schlussbild:** Bumper Balls und Heiße Kartoffel enden mit dem letzten Platscher oder Knall. Die Partie wartet dort noch 6 s (`lingerMs`), damit er und der Endstand zu sehen sind.
- **Ton:** Von der Regelseite bis zur Abrechnung läuft das Thema des Minispiels, während des Spiels genau wie dort, also auch mit dessen Stille (etwa Blinde Stoppuhr ab Countdown).
- Der Hook kennt weder Münzen noch Brett.
- **Auswahl:** gemischter Beutel mit allen acht, erst dann ein neuer. Nie zweimal hintereinander dasselbe.
- **Ablauf je Minispiel (geplant):** `mgIntro` 4 s (Name, ein Satz, bewegtes Bild) → `mgPlay` → `mgReveal` 4–6 s (Auflösung, Plätze, Münzen).

**Prämien:** 1. +10, 2. +5, 3. +2, 4. nichts.

- Gleichstand: Alle bekommen die **volle** Prämie ihres Platzes, die folgenden Plätze entfallen (1., 1., 3.).
- Wer 0 Punkte hat, bekommt nie eine Prämie. Haben alle 0, gibt es keinen Sieg.
- Jeder erste Platz zählt als Minispiel-Sieg für die Bonus-Perle.

**Zeitmessung (geplant):** `partySync` gleicht die Uhren wie bei Punktlandung ab. Eingaben mit `at` begrenzt der Server auf höchstens `lagMs = 150` vor dem Eingang, ohne `at` zählt der Eingang. Zeitkritische Flächen reagieren auf `onPointerDown`.

### 2.2 Fahnen-Wirrwarr

- **Regel:** Käpt’n Möwe hebt die linke (orange) oder rechte (violette) Fahne. Drücke dieselbe Seite. Schüttelt er dabei den Kopf, ist es eine Finte: nichts drücken.
- **Ablauf:** 14 Takte, das Zeitfenster schrumpft von 1.600 auf 650 ms, dazwischen 300 ms Pause. Ab Takt 4 sind etwa 30 % Finten, nie zwei hintereinander. Falsch, zu spät oder bei einer Finte gedrückt heißt raus. Ende, wenn höchstens einer übrig ist oder nach Takt 14. Rund 15–20 s.
- **Handy:** zwei Tasten über die halbe Fläche, je mit Farbe und Pfeil. **TV:** Möwe groß in der Mitte, unten die Figuren; wer raus ist, plumpst ins Wasser.
- **Punkte:** überstandene Takte.
- **Zero-Leak:** Die Folge liegt in `#plan`. In die Ansichten kommt nur der laufende Takt.

### 2.3 Gegen den Pfeil

- **Regel:** Wähle in 3 s verdeckt eine von vier Richtungen. Schaut der Ansager in deine Richtung, bist du raus.
- **Ablauf:** höchstens 6 Durchgänge zu 3 s Wahl und 1,5 s Auflösung. Der Ansager deckt in Durchgang 1–2 eine, in 3–4 zwei, in 5–6 drei Richtungen ab. Ende, wenn höchstens einer übrig ist. Wer nicht wählt, ist raus. Rund 10–27 s.
- **Handy:** Steuerkreuz mit vier großen Flächen, Auswahl bis zum Ablauf änderbar. **TV:** Möwe mit verbundenen Augen, je Figur nur „gewählt“; bei der Auflösung drehen sich alle gleichzeitig.
- **Punkte:** überstandene Durchgänge.
- **Zero-Leak:** Die eigene Wahl sieht nur der eigene Platz (`push`). Die Richtungen des Ansagers werden erst **nach** dem Ablauf der Wahl gezogen, vorher gibt es nichts zu verraten.

### 2.4 Ballon-Abzug

- **Regel:** Halte den Finger gedrückt, solange der Ballon wächst. Lass kurz vor dem Platzen los.
- **Ablauf:** zwei Ballons. Erst 1,5 s „Finger drauf!“, dann wächst der Ballon. Er platzt nach einer geheimen Zeit zwischen 4 und 11 s. Wer dann noch hält oder nie gedrückt hat, bekommt 0. Haben alle losgelassen, zeigt der TV sofort, wie weit es noch gegangen wäre. Höchstens 30 s.
- **Handy:** eine große runde Fläche. `pointercancel` und Verbindungsabbruch gelten als Loslassen. **TV:** ein großer Ballon; wer loslässt, dessen Figur springt mit einer Marke ab.
- **Punkte:** je Ballon Haltezeit in Prozent der Platzzeit, beide addiert.
- **Zero-Leak:** Die Platzzeit steht in `#limit` und erscheint erst nach dem Platzen oder dem letzten Loslassen. Größe, Wackeln und Ton hängen nur von der verstrichenen Zeit ab, nie vom Rest.

### 2.5 Blinde Stoppuhr

- **Regel:** Drücke genau bei der Zielzeit.
- **Ablauf:** Ziel zwischen 6 und 12 s in Schritten von 0,25 s. Der TV zeigt die Uhr 2 s lang, dann verschwindet sie hinter einer Welle. Ein Versuch, Schluss 4 s nach dem Ziel.
- **Störfeuer:** Möwen, Wellen und Hupen kommen in unregelmäßigen Abständen. Nichts darf sich so wiederholen, dass man Sekunden daran abzählen kann, deshalb schweigt auch die Musik.
- **Handy:** ein roter Knopf, danach „Gedrückt!“ ohne Zeit. **TV:** am Ende eine Zeitleiste mit allen Marken.
- **Punkte:** `max(1, 4.000 − Abweichung in ms)`, ohne Druck 0.
- **Zero-Leak:** Drücken geht nur über `push(seat)`. Der TV erfährt bis zur Auflösung weder Zeit noch dass jemand gedrückt hat.

### 2.6 Bomben-Roulette

- **Regel:** Reihum einen Zünder drücken. Einer davon ist scharf.
- **Ablauf:** Je Durchgang ein Zünder mehr als Personen im Spiel, also 5, 4 und 3. Wer den scharfen drückt, ist raus, danach beginnt der nächste Platz mit frischen Zündern. Je Zug 3 s, dann drückt der Autopilot zufällig. Letzter gewinnt. Rund 20 s, höchstens etwa 45 s.
- **Handy:** Wer dran ist, sieht die Zünder als große Kacheln mit Farbe und Zeichen, die übrigen „Ada ist dran“. **TV:** Fass mit denselben Zündern, die Lunte sprüht bei jedem Druck.
- **Punkte:** Reihenfolge des Ausscheidens (1 bis Personenzahl).
- **Zero-Leak:** Der scharfe Zünder steht in `#live` und wird erst nach der Explosion gezeigt. Es gibt keinen Hinweis durch Ton oder Verzögerung.

### 2.7 Der perfekte Schnitt

- **Regel:** Teile die Figur mit einem Strich in zwei gleich große Hälften.
- **Ablauf:** 12 s, alle bekommen dieselbe unregelmäßige Form (20–40 Ecken, aus dem `Rng` erzeugt, überschneidungsfrei). Es zählt die Gerade durch Anfang und Ende des Strichs, verlängert über die ganze Form. Trifft sie die Form nicht, darf man neu ansetzen, sonst gilt der erste Strich. Danach zeigt der TV alle Schnitte nacheinander, je 1,2 s.
- **Handy:** Form bildschirmfüllend, die Gerade folgt dem Finger. Gesendet werden nur Anfang und Ende als ganze Zahlen 0–1000. **TV:** Form als Sandkuchen, darunter „fertig“ je Person.
- **Punkte:** Anteil der kleineren Hälfte in Promille (500 ist perfekt), ohne Schnitt 0.
- **Zero-Leak:** Eigene Linie und Prozentwert gehen erst in `mgReveal` hinaus, auch an den eigenen Platz. Vorher sieht man nur die selbst gezeichnete Linie.

## 3. Server, Protokoll, Bots und Ausfälle

### 3.1 Dateien

| Datei | Inhalt |
|---|---|
| `src/shared/party.ts` | Typen, gemeinsame Spielwerte, Zugriff auf alle Bretter (`fieldOf`, `nextOf(state, id)`, `distance(state, from, to)`) |
| `src/shared/partyBoards/` | je Brett ein Graph mit Positionen und seinen eigenen Werten: `island.ts`, `volcano.ts`, `harbor.ts` (dazu die Rechnung für die Türme) |
| `src/server/party/party.ts` | Zustandsautomat mit 50-ms-Takt, einziger Besitzer von Münzen und Positionen; `view(seat)` ist die einzige Stelle für Ansichten. Kennt kein einzelnes Brett |
| `src/server/party/boards/` | `rules.ts` mit der Schnittstelle `BoardRules` (Perlen-Platz, Preis, Türme, Zoll, Ereignis, Rundenende, Wechsel), dazu `island.ts`, `volcano.ts` und `harbor.ts`. Leuchtperle, Türme und Wechsel sind je Brett optional |
| `src/server/party/auto.ts` | `suggest(view, rng)`: Entscheidung auf dem Brett, genutzt von Autopilot **und** Bot |
| `src/server/party/bonus.ts` | Schnittstelle `RoundBonusAdapter` fürs Rundenende, `rankBonus` und die acht eingebetteten Minispiele |
| `src/server/bots/games/party.ts` | Bot-Adapter |
| `src/client/party/` | `PartyGame.tsx`, `Screen.tsx`, `Pad.tsx`, `Choices.tsx` (Auswahlen am Handy), `Panels.tsx` (Tafeln am TV), `items.tsx` (Gegenstände), `BoardMap.tsx` (2D-Karte) mit `grounds.tsx` (Untergrund je Brett), `parts.tsx`, `motion.ts`, `cues.ts`, `sound.ts`, `party.css` |
| `src/client/party/scene/` | gemeinsam: `scene.ts` (Figuren, Fass, Perle, Kamera), `Charms.ts` (Schutzblase, Fluch-Schnecke, Strudel), `Fx.ts` (zeichnet Ringe und Teilchen aus `../fx.ts`), `stage.ts` (Schnittstelle `BoardStage`), Felder, Licht, Wasser, Gelände, Natur, Stände, Stege (`jetty.ts`). Je Brett eine Kulisse mit `createStage` in `island/`, `volcano/` und `harbor/` |

**Neues Brett:** Eintrag in `boardIds` und `boards`, Graph in `partyBoards/`, Regeln in `boards/`, Kulisse in `scene/<brett>/` samt Zeile in `Stage.tsx`, Untergrund in `grounds.tsx`. Ablauf, Bots und Minispiele bleiben, wie sie sind.

`Cast.ts` und `hunt/models.ts` bleiben unverändert. Nur `scene/` importiert `three`. `Rng`, `seeded` und `shuffle` kommen aus `src/server/tavern/rng.ts`. `clock.ts` baut auf `createClock` und `stampOf` aus `client/pinpoint/clock.ts` auf, mit eigenem Event.

### 3.2 Registrierung

- `protocol.ts`: `party?: PartyView` in `View`, `"party"` in `start`, Events `party` und `partySync`.
- `gameCatalog.ts`: Titel „Ebbe & Flut“, Kategorie `show`, 2–4 Personen, `supportsSpectators: true`, „ca. 6–17 Min.“ (bis zu den Minispielen „ca. 5–15 Min.“), Tags `3D`, `Brettspiel`, `Minispiele`. Dazu `allGameKinds`.
- `lobby.ts`: `Room`, `gameFields`, beide Zweige in `view()`, `start` (auch das Aufräumen bei allen anderen Spielen), `leave`, `dispatch`, `partySync`.
- `bots/types.ts`: `GameField`, `gameEvents` und `tvFields` (nur wegen Bumper Balls als Minispiel, die Scholle steht allein im Fernsehbild). `bots/registry.ts`: Adapter.
- `main.tsx`: Route und ID-Liste. `music.ts`: Tracks und `resolveMusic` (M2).

### 3.3 Zustandsautomat

```text
setup ─begin─▶ round ─▶ turn ─Wurf─▶ roll ─▶ move ─┬─ Abzweigung / Muschel / Turm / Shop ─▶ ask ─▶ move
                 ▲        ▲                        └─ Schritte verbraucht ─▶ field ─┬─▶ ask / duel ─▶ field / clash
                 │        └──────────── nächster Platz ◀──────────────────────────────┘
                 │
                 └─ shift (falls fällig) ◀─ payout ◀─ bonus ◀─ alle waren dran
                                              │ letzte Runde
                                              └─▶ awards ─▶ finished
```

| Phase | Dauer | Bei Ablauf |
|---|---|---|
| `loading` | bis der TV `sceneReady` meldet, höchstens 8 s (`loadMs`) | Runde 1 |
| `round` | 1,8 s, erste Endspurt-Runde 3,2 s | weiter |
| `turn` | keine Frist | – |
| `item` (Schild, Fluch, Strudel, Tausch) | 1,7 s, Strudel 2,3 s, Tausch 2,1 s | zurück zu `turn`, ohne weiteren Gegenstand |
| `roll` | 1,3 s, Doppelfass 1,9 s | weiter |
| `move` | 300 ms je Feld | weiter |
| `ask` (Weg, Perle, Shop, Klau, Duell, Turm, Zoll, Zuschuss) | keine Frist | – |
| `shop` (gekauft) | 1,2 s | weiter |
| `duel` | keine Frist | – |
| `clash` (Auflösung) | 2,9 s | nächster Platz |
| `field` | 1,2 s, Klau und Ereignis 2,3 s | weiter |
| `pearl` | 2,6 s | weiter |
| `tower` (Hafen: eingezahlt) | 1,9 s | weiter |
| `fly` (Vulkan: vom Gipfel zum Start) | 2,4 s | nächster Platz |
| `shift` (Gezeiten oder Grollen) | 2,6 s | weiter |
| `ready` | keine Frist | – |
| `bonus` | bis `done`, höchstens 240 s | `payout` |
| `payout` | 2,3 s | weiter |
| `awards` | 3 × 2,7 s, je Perle ein Schritt | `finished` |

- **Kein Zeitdruck auf dem Brett:** Verbundene Menschen haben für jede Entscheidung beliebig lange, TV und Handy zeigen keinen Balken. Ausnahmen: getrennte Plätze (3.8), Bots (handeln in ihrem Tempo, ein hängender wird nach 10 s vertreten, `stuckMs`) und die Zeiten innerhalb der Minispiele.
- **Lade-Abgleich:** `begin` (auch bei „Nochmal“) führt nach `loading`. Der TV zeigt „… wird geladen“, die Handys „Brett wird geladen“. Steht das erste 3D-Bild oder der 2D-Ersatz, sendet der TV `sceneReady`.
- Der Server berechnet den Weg bis zum nächsten Halt auf einmal und schickt ihn als `walk`. Die Clients spielen ihn ab, es gibt keine Ansicht je Feld.
- Ein Feld ohne Nachfolger ist ein Gipfel: Dort endet der Weg immer, danach folgt `fly`. `shift` läuft mitten in der Runde (über `?`) mit dem nächsten Platz weiter, sonst mit der nächsten Runde.
- `step` steigt bei jedem Phasen- und Zugwechsel. Eingaben in `duel` und im Rundenbonus ändern ihn nicht, sonst würden gleichzeitige Eingaben verworfen.
- Reihenfolge im Takt: Pause prüfen → Offline-Zeiten zählen → Spielzeit weiterzählen → Minispiel → Autopilot → Phasenende.
- `phase` enthält `"finished"`. `dispose()` stoppt den Takt, `leave` des Hosts wirkt in jeder Phase sofort.

### 3.4 Protokoll

```ts
party: (id: string, step: number, action: PartyAction) => void;
partySync: (id: string, reply: (now: number) => void) => void; // Spielzeit in ms

type PartyAction =
  | { type: "setup"; board?: "island" | "volcano" | "harbor"; rounds?: 5 | 10 | 15; seats?: number[] } // nur Host
  | { type: "begin" }                                            // nur Host
  | { type: "sceneReady" }                                       // nur TV: Brett steht
  | { type: "start" }                                            // nur Host: Minispiel sofort starten
  | { type: "ready" }                                            // bereit fürs Minispiel
  | { type: "roll" }
  | { type: "item"; item: PartyItem; target?: number; value?: number; tower?: TowerId }
  | { type: "path"; to: PartyNode }
  | { type: "pearl"; buy: boolean }
  | { type: "invest"; amount: 0 | 5 | 10 | 15 | 20 }               // 0: weiter
  | { type: "shop"; item?: PartyItem }                           // ohne item: weiter
  | { type: "steal"; target: number; loot: "coins" | "pearl" }
  | { type: "raid"; tower: TowerId }
  | { type: "skip" }                                           // Klau-Stand auslassen
  | { type: "versus"; target: number; stake: number }
  | { type: "draw" }                                           // Duell: Fass anstoßen
  | { type: "toll"; value: 0 | 5 | 10 }
  | { type: "grant"; tower: TowerId }                          // Hafen-Zuschuss
  | { type: "bonus"; input: unknown };                         // an den Rundenende-Hook

type PartyInput = // geplant, Eingaben der Minispiele
  | { type: "flag"; beat: number; side: "left" | "right" }
  | { type: "look"; round: number; dir: "up" | "down" | "left" | "right" }
  | { type: "down" | "up"; balloon: 0 | 1 }
  | { type: "stop" }
  | { type: "fuse"; round: number; pick: number }
  | { type: "cut"; x1: number; y1: number; x2: number; y2: number };
```

`PartyView` enthält für alle: `id`, `step`, `phase`, `role` (`tv`, `pad`, `watch`), `rounds`, `round`, `rush` (Endspurt), `board` (`{ id: "island", tide, tideLeft, toll }` `{ id: "volcano", rumbleLeft }` oder `{ id: "harbor", towers }` mit `stakes`, `owner` und `level` je Turm), `pearl` (Feld, fehlt am Hafen), `price`, `seats[]` (Platz, Name, Figur, Feld, Münzen, Perlen gesamt, `directPearls`, `towerPearls`, Gegenstände, Schild, Fluch, online, Autopilot), `order`, `active`, `ask` (Art, ohne Auswahl), `roll`, `walk`, `effect` (letztes Ergebnis für Banner und Ton), `duel`, `ready` (wer bereit ist), `bonus`, `awards`, `elapsed`, `paused`.

- Nur `me` ist persönlich: erlaubte Auswahl, eigene verdeckte Wahl, eigener Stand im Minispiel. Nur der Host bekommt im `setup` die `candidates`.
- Ein Weg in der Auswahl nennt `distance` zur Perle, am Hafen zum nächsten Turm samt `tower`, dazu `toll` oder `risk` (Zahl der Risiko-Felder), falls es sie gibt.
- `seat` kommt immer aus der Sitzung. `act` prüft `step`, Phase, Teilnahme, Besitz, Preis, Ziel und Wertebereich und ignoriert alles andere stillschweigend.
- `notify()` läuft nur bei sichtbaren Änderungen, nie im Takt.

### 3.5 Setup, Zuschauer, Revanche

- Der Start braucht zwei Verbundene, Bots zählen mit. Bis vier Personen setzt `useAutoSeats` alle Verbundenen, das Setup zeigt dann nur Brett, Rundenzahl und „Los geht’s“.
- Ab fünf Personen wählt der Host vier Plätze. Die übrigen und alle späteren Beitritte sind Zuschauer mit rein öffentlicher Ansicht.
- „Nochmal“ übernimmt Brett, Rundenzahl und Plätze und startet sofort, wenn alle Mitspieler noch da sind und niemand sonst wartet. Andernfalls erscheint das Setup mit denselben Werten.

### 3.6 Zero-Leak

| Geheim | Liegt in | Öffentlich ab |
|---|---|---|
| Würfe im Duell und im Schatz-Wurf | nirgends, erst zur Auflösung gezogen | Auflösung |
| Wahl in „Gegen den Pfeil“ | `#picks` | Auflösung |
| Folge der Fahnen | `#plan` | jeweiliger Takt |
| Platzzeit des Ballons | `#limit` | Platzen oder letztes Loslassen |
| gedrückte Zeiten der Stoppuhr | `#marks` | `mgReveal` |
| scharfer Zünder | `#live` | Explosion |
| Schnitte | `#cuts` | `mgReveal` |

- Nichts davon steht in Ansichten, Logs oder Fehlermeldungen. Der eigene Platz sieht höchstens die eigene Eingabe.
- **Kein Umweg:** Bei der Stoppuhr geht auch die Tatsache einer Eingabe nur über `push(seat)`. Ergebnisse von Würfen und Ereignissen zieht der Server erst, wenn sie gezeigt werden.

### 3.7 Bot-Adapter

`TurnAdapter<PartyView, Memory>`, sieht nur `view(seat)`. Öffentliche Angaben wie Fahne, Zielzeit oder Beginn stehen in jeder Ansicht; das Handy blendet sie aus und verweist auf den TV. Der Bot braucht deshalb kein Fernsehbild.

**Brett** (`suggest`, 0,4–1,5 s Denkzeit):

- **Weg:** kürzere `distance` zur Muschel. Die Brücke zählt drei Felder extra, wenn danach zu wenig für die Perle übrig wäre.
- **Risiko-Pfad (Vulkan):** ja, solange der Berg nach dieser Runde ruhig bleibt. Steht das Grollen bevor, nur mit genug Münzen für die Perle und genug Schritten, um noch in diesem Zug drüben anzukommen. Sonst zählt der Pfad sechs Felder extra, die Serpentine gewinnt.
- **Türme (Hafen):** Jeder mögliche Betrag wird mit `investIn` durchgerechnet. Eine gewonnene Perle zählt 24 Münzen, eine dem Gegner entrissene die Hälfte, ein Vorsprung im eigenen Turm bis 15 Münzen etwas. Es gewinnt der kleinste Betrag mit dem besten Ergebnis, also knapp überbieten oder genau die nächste Stufe. Lohnt sich nichts, geht es weiter. Kostet die Übernahme mehr als 20, zahlt der Bot nur an, wenn er den Rest schon hat und noch mindestens drei Runden folgen.
- **Weg am Hafen:** zum lohnendsten Turm nach derselben Rechnung, je Feld Abstand 7 % weniger wert.
- **Perle:** immer kaufen. Ab 40 Münzen am Klau-Stand eine Perle vom Führenden, am Hafen eine Sabotage, wenn sie nach der Turm-Rechnung mehr bringt als die Gebühr, sonst Münzen vom Reichsten ohne Schild.
- **Gegenstände:** höchstens einer je Zug, in dieser Folge. Strudel, wenn das Geld fürs Ziel reicht und es mindestens 7 Felder weg ist. Wunschfass, wenn das Ziel in Reichweite liegt oder ein Klau-Stand genau passt. Tausch, wenn ein Gegner mindestens 6 Felder näher steht. Doppelfass bei Abstand über 8. Schild, sobald keines aktiv ist und es etwas zu schützen gibt. Fluch auf den Führenden ohne Schild. Ziel ist die Leuchtperle, am Hafen der lohnendste Turm.
- **Ereignisse und Duell:** Zoll 10, wenn der Bot schon auf der Seite der Perle steht, sonst 0. Zuschuss in den Turm, in dem 5 Münzen am meisten bewirken. Duell gegen den Führenden, mit hohem Einsatz ab 20 Münzen oder bei Rückstand.
- **Shop:** der erste sinnvolle Gegenstand aus Strudel, Schild, Doppelfass, Fluch, Tausch und Wunschfass, solange danach der Preis der Perle übrig bleibt, bei mehr als 12 Feldern Abstand die Hälfte, am Hafen 10 Münzen. Nichts doppelt, in der letzten Runde nichts mehr.

**Minispiele:**

| Spiel | Verhalten |
|---|---|
| Fahnen | 350–650 ms Reaktion, 5 % Fehler, bei Finten 10 % |
| Pfeil | zufällige Richtung nach 0,6–2,2 s |
| Ballon | hält zufällig 3–8 s |
| Stoppuhr | Ziel mit Streuung 250 ms |
| Roulette | zufälliger freier Zünder nach 0,7–1,8 s |
| Schnitt | Gerade nahe am Schwerpunkt, Winkel zufällig, Versatz bis 6 % der Breite |

Alle Zahlen sind Startwerte. Bei `pace: "fast"` halbieren sich nur Denkzeiten, nie gemessene Zeiten.

### 3.8 Ausfälle

- **Host offline:** `paused: "tv"`, die Spielzeit steht, Eingaben werden ignoriert. Danach geht es an derselben Stelle weiter. Der TV spielt nach der Rückkehr keine verpassten Klänge nach (4.5). Fällt die Pause in `mgIntro` oder `mgPlay`, beginnt dasselbe Minispiel neu mit frischen Werten, sonst wären Uhr und Takt unfair (kommt mit M2b, der Schatz-Wurf läuft einfach weiter).
- **Gefragter Spieler offline:** stille Schonfrist von 12 s (`graceMs`), die erst läuft, während der Platz gefragt ist. Dann übernimmt der Autopilot (`auto: true`, auf der Karte am TV steht „Autopilot“) mit `suggest`, also auch mit Gegenständen. Bleibt der Platz offline, handelt er bei jeder weiteren Frage schon nach 1 s (`autoMs`). Im Duell stößt er für jede getrennte Seite an. Die Schonfrist zählt am Stück und in Spielzeit, in der TV-Pause steht sie. Wer rechtzeitig zurückkommt, macht selbst weiter.
- **Nie blockiert:** Gilt ein Vorschlag von `suggest` nicht, würfelt der Server, nimmt den ersten Weg oder überspringt die Frage.
- **Offline im Minispiel:** Beim Roulette drückt der Autopilot. In den übrigen Spielen zählt eine fehlende Eingabe nach der jeweiligen Regel, alle haben eine feste Obergrenze.
- **Rückkehr:** Die nächste Ansicht enthält den vollen Stand samt offener Auswahl, der Autopilot endet sofort. `walk`, `roll` und Minispiel steigen über `elapsed` an der richtigen Stelle ein.
- Sind alle Handys getrennt, spielt der Autopilot die Partie zu Ende.

## 4. Fernseher, Ton und Handy

### 4.1 Szene

- `scene/scene.ts`, geladen über `useScene` zusammen mit der Kulisse des gewählten Bretts, Schleife aus `three/loop.ts`, Schilder über `anchors.ts`. Alles prozedural, keine externen Dateien.
- **Licht:** `ACESFilmicToneMapping`, eine Sonne als `DirectionalLight` mit weicher Schattenkarte (`PCFSoftShadowMap`, 2048 px), Aufhell- und Gegenlicht, Himmelslicht, ein kleiner gerechneter Himmel für Spiegelungen. Die Insel hat Nachmittagslicht, der Vulkan warme Dämmerung mit schräger, oranger Sonne, der Hafen warmes Licht am späten Nachmittag, dessen Schatten schräg über Pflaster und Wasser fallen.
- **Gelände:** ein Höhenfeld je Brett. `heightAt` sagt als einzige Stelle, wie hoch der Boden liegt, die Farben entstehen im Shader (`relief.ts`). Alles Stehende bekommt zusätzlich einen weichen Kontaktschatten.
- **Wasser:** Shader mit Tiefenfarben, Schaum am Ufer und um Steine, Glitzern. Die Tiefe liest er aus der Karte des Geländes. Am Vulkan ruhig und dunkel: weiche Lichtbahnen statt Glitzern, Schaum nur am Strand (`calm`). Am Hafen zusätzlich feine, wandernde Wellen mit Sonnenglitzern und eine Haut, die Schatten auffängt (`Swell`).
- **Felder:** Platten wie Münzen, runder Rand und vertieftes Symbol, 0,9 m Radius. Dazwischen Pfeile und Randsteine. Am Hafen sind sie über `Plates` etwas kleiner (0,8 m), der Rand schmaler und die Farben gedeckter, die Zeichen drehen sich zur Kamera.
- **Figuren:** `candidate(k, character, 0, true)` aus `Cast.ts`, Beine wie in `potato/scene/Figures.ts`, Größe 0,5, Ring in Platzfarbe. Stehen mehrere auf einem Feld, rücken sie auf vier feste Ecken.
- **Zahlenfass:** zehnseitiges Holzfass mit Messingreifen und den Zahlen 1–10. Es liegt neben der Figur, sie stößt es an, es dreht aus und die Zahl liegt oben. Dazu steht sie groß im HUD. Danach zählt eine Marke über dem Kopf die restlichen Schritte.
- **Leuchtperle:** auf Insel und Vulkan gleich, am Hafen gibt es keine. Zwei runde Steinstufen mit Goldrand, dahinter eine goldene Jakobsmuschel, davor schwebt und dreht sich die Perle mit goldenem Schein und Funken. **Kein Lichtstrahl.** Beim Kauf erlischt sie. Auf der Insel versinkt das Podest und taucht am neuen Platz auf, im Tempel leuchtet sie an derselben Stelle neu auf.

**Sonnen-Insel** (`scene/island/`)

- Zwei Inseln mit Sandstrand, gestuftem Rasen und Felskante, Lagunen, ein kleiner Wasserfall und Palmen. Im Nordosten der Leuchtturm hinter `e5`/`e6`, in der Mitte die Zollbrücke mit Zollhaus, Preistafel und Schranken, im Süden der Holzsteg an `w0`. Je zwei Marktbuden und Klau-Stände.
- Nichts Hohes steht südlich der Felder, dort würde es Figuren verdecken.
- **Pegel:** −0,55 m bei Ebbe, −0,08 m bei Flut, Oberkante der Sandbank −0,25 m, Übergang knapp 2 s. Bei Flut liegen die Sandbankfelder sichtbar, aber blass unter Wasser.

**Vulkan-Gipfel** (`scene/volcano/`)

- **Berg** (`terrain.ts`, `rock.ts`, `crags.ts`): dunkler, warmer Basalt, am Fuß graubraun, zum Krater anthrazit, mit Schichten, Rissen und hellen Bruchkanten. Jeder Weg ist ein flacher Absatz auf der Höhe seiner Platten, dazwischen stehen Basaltsäulen in ungleichen Stufen, um den Krater, auf der Rückseite und an den Flanken kantige Felszacken. `ceiling` begrenzt ihre Höhe so, dass sie von der Kamera aus keinen Weg verdecken. Unten ein schmaler heller Strand vor dunklem Meer.
- **Wegkanten:** unregelmäßige, lückenhafte Absätze aus dunklem Basalt. Unter jedem Pfeil liegt ein dunkler Tritt, die Pfeile sind hell.
- **Lava** (`lava.ts`): Kratersee, zwei Becken unter den Hängebrücken, eine Rinne am Fuß der Vorderseite. An den Wänden winden sich verzweigte, zerfaserte Rinnsale hinab, im Fels glühen Spalten, die vom Krater ausgehen. Fünf Punktlichter ohne Schatten und ein Widerschein auf dem Fels. Sie liegen unter der Höhe der nahen Felder und färben deshalb nur die Wände. Über dem Krater weiche Rauchwölkchen und wenige Funken, bei `prefers-reduced-motion` ruhend und ohne Funken. In der Runde vor dem Grollen pulsiert alles schneller.
- **Grollen:** Glut und Lichter schwellen an, neun Brocken poltern in die Lava, die Kamera wackelt bis 11 cm.
- **Bauten** (`buildings.ts`): zwei durchhängende Hängebrücken aus Planken, Pfosten und Seilen; `g2` und `h1` liegen auf den Planken. Dreistufiger Tempel aus dunklem Stein mit Goldkanten und zwei Feuerschalen: vorn das Gipfel-Feld, dahinter in der Mitte ein achteckiger Altar mit der Perle. Start-Camp mit gestreiftem Stoffzelt, Kisten, Feuerstelle und Palmen. Marktbuden und Klau-Stände auf eigenen Absätzen. Der Preis steht nur im Banner.
- **Lesbarkeit:** Der Risiko-Pfad ist rostrot mit glimmenden Fugen und glutroten Plattenrändern, an seinen Anfängen stehen dreieckige Warnschilder. Die Sammelpunkte tragen grüne Ränder und Wimpel.
- **Rückflug:** Die Figur segelt unter einem gestreiften Schirm im Bogen zum Camp.

**Schatz-Hafen** (`scene/harbor/`)

- **Maße** (`layout.ts`): Kai, Becken, Stege, Meeresgrund und Blickrichtung stehen nur hier. Das Pflaster liegt auf 0, das Wasser auf −1,1 m.
- **Kai** (`quay.ts`, `stone.ts`): ein kantiger Umriss mit schweren Natursteinmauern, hellen Randsteinen und Eckblöcken, am Wasser dunkel und nass. Farbe und Relief der Steine, das graubraune Pflaster, der Putz und die Dachziegel sind gezeichnete `CanvasTexture`s. Eine durchsichtige Lage darüber trägt Laufweg, Verwitterung und Kontaktschatten. Vorn führt eine breite Steintreppe ins Wasser, eine kleine ins Becken. An der Kante stehen Kettenpfosten, Poller, Fässer und Kisten, alles höchstens kniehoch.
- **Stege** (`buildings.ts`, `jetty.ts`): zwei schlanke Holzstege über das Becken, flache Bögen aus einzelnen Bohlen auf Pfählen, an den Seiten nur durchhängende Seile. Außen drei rustikale Anleger, einer am Start im Süden und zwei im Osten. Fünf Holzboote, zwei davon mit Segel, schaukeln an ihren Leinen.
- **Türme** (`towers.ts`): je Stufe ein eigener Bau mit quadratischem Grundriss, alle vier Türme teilen sich die Geometrien. Stufe 0 ist schon ein fertiger, einstöckiger Steinturm mit Zinnen und leerem Mast, 1 bekommt ein verputztes Geschoss mit Läden und spitzem Ziegeldach, 2 ein drittes mit Holz-Galerie, Fachwerk und warmem Fensterlicht, 3 Zinnenkranz, Erker und eine goldene Dachkrone mit leuchtender Perle. Fahne, Behang und Reif am Sockel tragen die Platzfarbe. A und B stehen hinter dem Weg, C links daneben, D innen am Becken. Vor dem Kai würden sie Figuren verdecken.
- **Einzahlen:** Münzen fliegen zum Turm. Wächst eine Stufe, schießt er mit einem Satz und Glitzer nach oben, bei einer Übernahme wechselt die Fahne.
- **Schilder:** an jedem Turm `A · 25 · 1★` in der Farbe der Person, der er gehört, bei C und D über der Fahne, bei A und B daneben vor den Fassaden. Kein Schild liegt im Grundbild vor einem Feld. Die Szene setzt sie über `signs` in `BoardStage`. Gerät eines in der Nahaufnahme unter das obere Banner, bleibt es weg.
- **Kulisse** (`houses.ts`, `facade.ts`): zwei gestaffelte Häuserzeilen am West- und am Nordrand, zwei bis drei Geschosse in Terrakotta, Creme, Ocker und Koralle, mit Ziegeldächern, Fensterläden, Balkonen und Markisen. Dazu wenige Palmen und Zypressen. Die Buden und Klau-Stände stehen direkt am Beckenrand. Südlich und östlich der Felder steht nichts, was höher als ein Poller ist.
- **Meer:** tiefes Petrol und Blau, nur an Mauern und Stufen ein schmaler heller Schimmer mit feinem Schaum, ebenso um die Boote.

### 4.2 Kamera

| Anlass | Sonnen-Insel | Vulkan-Gipfel | Schatz-Hafen |
|---|---|---|---|
| Grundbild | ganze Insel, 47° Neigung, 35° Bildwinkel | ganzer Berg, 51° Neigung, 30° Bildwinkel, oben Platz für zwei Namensschilder übereinander | ganzer Hafen schräg von Südosten: 39° Neigung, um 34° gedreht (`azimuth`), 30° Bildwinkel, die Türme bleiben unter dem Banner |
| Abzweigung | Grundbild | Ausschnitt mit beiden Wegen bis zum Wiedersehen | Grundbild |
| Zug | sanft zur aktiven Figur, etwa halber Abstand, folgt den Hüpfern | ebenso, steigt mit der Figur | wie Insel |
| Perlenkauf, Turm | nah an die Perle, dann mit zum neuen Platz | nah an den Tempel | Turm und Figur zusammen, schon während der Auswahl |
| Wechsel | Schwenk auf Sandbank und Leuchtturm | erst der Krater, dann die Figuren, die abrutschen | – |
| Rückflug | – | weiter Ausschnitt, der Figur und Camp zeigt | – |

Alle Fahrten gedämpft, höchstens 1 s. Der Ausschnitt lässt die vier Karten in den Ecken frei, der Tempel bleibt unter dem oberen Banner.

### 4.3 HUD

```text
┌──────────────────────────────────────────────────────────────┐
│ [Ada    ●2 ◎14]   SONNEN-INSEL · RUNDE 4/10 · FLUT   [Ben  ] │
│ [▢ ▢ ▢        ]        noch 3 Runden · Zoll 5        [▢ ▢ ▢] │
│                                                              │
│                            (Insel)                           │
│                                                              │
│ [Cem BOT ●0 ◎9]                                      [Dana ] │
│ [▢ ▢ ▢        ]        ADA IST DRAN!                 [▢ ▢ ▢] │
│  ⚙ frei                                                      │
└──────────────────────────────────────────────────────────────┘
```

- Karten mit `Avatar`, Name, `<BotTag seat />`, Perlen, Münzen und drei Plätzen für Gegenstände, Rahmen in der Farbe aus `duel/Booths.tsx`. Die aktive Karte ist größer.
- **Unten links bleiben 72 × 72 px für `GameMenu` frei.** Beide unteren Karten sitzen deshalb 80 px über dem Rand, so bleibt das Bild symmetrisch.
- Auf dem Vulkan steht oben `VULKAN-GIPFEL · RUNDE 4/10`, darunter `PREIS: 10 / 20 / 30 MÜNZEN` mit hervorgehobenem aktuellem Wert und die Runden bis zum nächsten Grollen.
- Am Hafen steht oben `SCHATZ-HAFEN · RUNDE 4/10`, darunter die vier Türme als kleine Marken mit Buchstabe, Einsatz und Stufe in der Farbe der Person, der sie gehören.
- Banner unten in der Mitte: wer dran ist, was passiert ist („Ben klaut Ada 6 Münzen“). Schrift mindestens 28 px bei 1280 × 720.
- Im Minispiel tritt die Insel zurück, das Minispiel liegt als 2D-Ebene darüber. Die Szene bleibt geladen, zeichnet dann aber nicht. **[Annahme]**
- **Siegerehrung:** drei Bonus-Perlen nacheinander, dann der Endstand als Rangliste über dem Brett, mit Konfetti und jubelnden Siegern. Ein gebautes Podest gibt es nicht. Erst dort stehen „Nochmal“ und „Zur Spielauswahl“.

### 4.4 Lebenszyklus und Ersatz

- `release()` gibt Geometrien, Materialien, Texturen und Kontext frei, `track("party")` meldet an `window.__couch3d`. Nach dem Verlassen müssen dort 0 Geometrien und 0 Texturen stehen. Was nicht als Geometrie, Material oder `map` im Szenenbaum hängt (Schattenkarte, Spiegelhimmel, Tiefenkarte des Meeres, Puffer der Instanzen), gibt `BoardStage.dispose()` frei. Jede Partie baut ihre eigene Szene auf, ein Brettwechsel räumt die alte also immer ab.
- **Ohne WebGL oder bei `webglcontextlost`:** `BoardMap.tsx` zeigt dasselbe Brett als 2D-Karte mit `Avatar`-Köpfen. Auf dem Vulkan rückt die Höhe jedes Feld nach oben, der Risiko-Pfad ist gestrichelt und trägt Warndreiecke, der Preis steht am Tempel. Am Hafen zeigt die Karte Kai, Becken, Stege und Häuser sowie die vier Türme mit Farbe, Einsatz und Stufe. 3D und 2D lesen dieselben reinen Funktionen aus `motion.ts`.
- **`prefers-reduced-motion`:** keine Kamerafahrten, ruhiges Wasser, ruhende Lava ohne Steinschlag, stille Boote und Fahnen am Hafen, Türme wechseln ohne Sprung, Figuren gleiten statt zu hüpfen, höchstens ein Viertel der Teilchen. Ballon und Fahnen laufen weiter, sonst wären sie nicht spielbar.
- **Effekte:** `fx.ts` rechnet Ringe und Teilchen rein aus Ansicht und Zeit in der Phase, `joltAt` den kurzen Stoß der Kamera. `scene/Fx.ts` zeichnet sie aus einem festen Vorrat von 200 Teilchen (80 Konfetti, 50 Sterne, 40 Tropfen, 30 Münzen), dazu höchstens sechs Ringe und eine Kuppel. Die Brett-eigenen Teilchen (Lava, Perle, Münzen am Turm) kommen hinzu.
- Die 2D-Karte zeigt dieselben Ringe ohne Teilchen, bei `prefers-reduced-motion` stehen sie dort und in 3D still. Dann entfallen alle Teilchen aus `fx.ts`.

### 4.5 Ton (nur TV)

`cues.ts` leitet alles rein aus zwei aufeinanderfolgenden Host-Ansichten ab, `sound.ts` spielt über `output(ctx)`. Stumm beim ersten Stand und 1 s nach dem Wiederverbinden, `dispose()` beim Verlassen.

| Anlass | Klang |
|---|---|
| Fass | hölzernes Rollen, dumpfer Stopp |
| Hüpfer | kurzer Ton, je Schritt etwas höher |
| Münzen plus / minus | helles Klingeln / fallendes Klimpern |
| Perlenkauf | eigene Fanfare aus vier aufsteigenden Glockentönen |
| Gezeiten | an- oder abschwellendes Rauschen |
| Klau, Schild, Fluch | Huschen, Gong, Blubbern |
| Türme | Klimpern beim Einzahlen, Hämmern beim Ausbau, Fanfare bei der Übernahme, Poltern bei Sabotage |
| Vulkan | tiefes Grollen mit Brocken |
| Shop, Kauf | Türglocke, Kasse |
| Strudel, Tausch, Ereignis | Wirbel ab und auf, zwei gekreuzte Töne, Glockenspiel |
| Duell, Rundenbonus, Siegerehrung | Trommelwirbel, Fässer, Bläser |
| Minispiele (geplant) | Takt, Ausscheiden, Platzen, Schnitt, Sieg |

Münzklänge richten sich nach den Kontoständen, nicht nach dem Anlass.

**Musik:** `party` ist ein selbst komponierter, heiterer Insel-Track in F-Dur mit 32 Schritten (112 bpm), im Endspurt `rush` (128 bpm). Mit den Minispielen kommt `party-mini` dazu, ein flotter Loop in g-Moll (138 bpm). In `mgPlay` von Ballon und Stoppuhr sowie in der Pause ist die Musik inaktiv.

### 4.6 Handy

| Lage | Anzeige |
|---|---|
| Am Zug | „WÜRFELN“ über die halbe Fläche, darunter bis zu drei Gegenstände |
| Gegenstand mit Ziel oder Zahl | Auswahl als große Kacheln, „Zurück“ |
| Abzweigung | zwei Flächen in Bildrichtung, mit Zoll oder Risiko und Abstand zur Perle |
| Perle, Shop, Klau, Zoll | Kacheln mit Preis; zu teure sind gesperrt und sagen warum |
| Turm (Hafen) | eigener Einsatz, wer führt und was zur Übernahme fehlt; vier Beträge, jeder sagt, was er bewirkt, dazu „Überspringen“ |
| Wartend | eigener Bestand und kleine Karte des Bretts aus `BoardMap.tsx` |
| Minispiel | nur die Eingabefläche, dazu ein Satz Regel im Intro |
| Zuschauer | „Du schaust zu“, Meldung, Karte, Brettzustand in einer Zeile und Tabelle aller Mitspieler; keine Knöpfe |
| Pause / offline | Hinweis, Eingaben gesperrt |

- Kein WebGL. `touch-action: none`, `user-select: none`, `svh`/`dvh`, `safe-area-inset`, kein Scrollen und Zoomen. Touchflächen mindestens 64 px hoch.
- Hochformat (390 × 844): Aktion unten in Daumennähe. Querformat (844 × 390): Bestand links, Aktion rechts.
- Statuswechsel über `aria-live`. Münzen, Perlen und Ergebnisse kommen immer vom Server.

### 4.7 Aussehen je Brett

| | Sonnen-Insel | Vulkan-Gipfel | Schatz-Hafen |
|---|---|---|---|
| Blau / Rot | Welle / Krabbe | Goldfunke / Flamme | Dublone mit Anker / Zoll-Kreuz |
| `?` | Fragezeichen | im Funkenkranz | im Steuerrad |
| Shop / Klau | Tasche / `K` | Tonkrug / Maske | Marktstand / Enterhaken |
| Plattenfassung | Sandstein | dunkler Basalt mit Goldreif | Naturstein mit Messingreif |
| Karte und HUD | Türkis | Basalt und Bernstein | Marine, Messing, Terrakotta |

Zeichen und Farben stehen in `fieldLooks` (`parts.tsx`), 3D, 2D-Karte und Stand-Schilder lesen daraus. Die HUD-Farben setzt `.party[data-board]` in `party.css`. Die Münze ist auf allen Brettern eine Goldmünze, die Perle trägt nur auf der Insel eine Muschel, sonst eine Goldfassung, auch auf dem Podest im Vulkantempel.

## 5. Meilensteine und Prüfung

**M1 – spielbares Brett**
- Drei Bretter mit gemeinsamem Ablauf. Sonnen-Insel: Graph, Gezeiten samt Wegspülen, Brücke mit Zoll. Vulkan-Gipfel: Graph, Gipfel mit Rückflug, schwankender Preis, Grollen samt Abrutschen. Schatz-Hafen: Graph, vier Türme mit Einzahlen, Übernahme und getrennten Perlen.
- Zustandsautomat ohne Minispiele, Fass, Blau/Rot/Muschelbank, Perlenkauf und Wanderung. `K`, `VS` und Shop zählen vorerst wie Blau, ebenso `?` auf der Insel und am Hafen. Auf dem Vulkan wirken die `?` schon (1.10).
- Bot-Adapter fürs Brett mit Registry, vollständige Registrierung (3.2 ohne Musik).
- Alle drei Kulissen in 3D nach 4.1, mit Figuren, Fass und vier Karten, Handy im Hochformat. TV-Pause und `dispose()`.
- Prüfung: ausschließlich `npm run typecheck` (vorher einmal `npm ci` im neuen Worktree).

**M2 – Brett-Mechaniken und Ton (geschrieben)**
- Sechs Gegenstände, Shop, Klau-Stand mit Sabotage, Ereignisse, Fass-Duell, Endspurt, Bonus-Perlen auf allen drei Brettern, samt Bots.
- Rundenende-Hook mit dem Schatz-Wurf als Platzhalter (2.1).
- `cues.ts`, `sound.ts`, Musik-Track `party`. `tests/music.test.ts` ist angepasst, aber noch nicht ausgeführt.
- Prüfung: ausschließlich `npm run typecheck`. Spielgefühl, Balance, Optik der neuen Tafeln und Klang sind ungeprüft, ebenso `dispose()` mit den neuen 3D-Teilen.

**M2b – Minispiele anhängen**
- Die sechs Spiele aus den getrennten Worktrees nach dem Merge über Adapter an den Hook hängen, mit Zero-Leak, Bot-Verhalten und `partySync`.

**M3 – Feinschliff (geschrieben)**
- Wasserstand, Texturen, Bodenschatten und Kamerafahrten kamen schon mit M1. Neu sind die Effekte aus `fx.ts`: Strudel, Schild-Abwehr, Klau, Sabotage, Fluch, Tausch, Münzen, Gezeiten, Abrutschen, Duell, Endspurt-Welle, Konfetti bei Perlen-Kauf, Bonus-Perlen und Endstand. Bei Klau und Fluch zeigt die Kamera beide Beteiligten.
- Tafeln: Duell mit einfahrenden Seiten und „VS“, Lichtstreifen beim Wechsel in den Endspurt, danach ein oranges Banner.
- 2D-Ersatz: Ringe, Schild und Fluch an den Köpfen, Name und Restschritte der aktiven Figur. Insel und Vulkan liegen zwischen Banner und unteren Karten.
- Handy: Querformat mit Bestand links und Aktion rechts, dichtere Kacheln unter 760 px Höhe, Klau-Stand mit Kacheln nebeneinander, Zuschauer-Ansicht, Endstand mit allen Plätzen.
- `dispose()`: Im Code durchgesehen. Alle Geometrien, Materialien und Texturen aus M2 und M3 hängen im Szenenbaum oder werden von `BoardStage.dispose()` und `Fx.dispose()` frei. Gemessen ist der Wert in `window.__couch3d` noch nicht.
- Entschieden: Der Endstand bleibt eine Rangliste mit Konfetti und jubelnden Siegern, ein Podest kommt nicht (4.3).
- Prüfung: ausschließlich `npm run typecheck`. Aussehen, Bildrate, Layouts auf echten Handys und der 2D-Ersatz sind ungeprüft.

**M4 – Ausfälle und Tests (umgesetzt)**
- Schonfrist, Autopilot, Rückkehr in jeder Phase (3.8). Der Neustart des Minispiels nach einer TV-Pause gehört zu M2b, ebenso die Tests der Minispiele (5.2, Punkt 3 und der größte Teil von Punkt 4).
- Dabei behoben: Der Zeitbalken am Handy sprang nach einer Pause oder einer neuen Ansicht zu weit vor.
- `tests/party.test.ts`, README (Regeln und tatsächlich ausgeführte Prüfungen), Absatz in `CLAUDE.md`. `leave`, `catalog`, `music` und `bots` enthielten `party` schon und blieben unverändert.
- Ergebnis am 25.12.2026: Typprüfung und Build bestanden, alle 78 Tests bestanden (18 davon in `tests/party.test.ts`). Aussehen, Ton, Bildrate und echte Handys sind weiterhin ungeprüft.
- Prüfung einmalig am Ende:

```powershell
npm run typecheck
npm run build
node --test tests/party.test.ts tests/leave.test.ts tests/catalog.test.ts tests/music.test.ts tests/bots.test.ts
```

### 5.1 Verbindliche Testregeln

- **Kein** Headless-Browser-Skript (`scripts/party-browser.mjs` o. ä.).
- **Keine** Simulation über Hunderte Partien, keine Fuzz-Tests.
- **Genau eine** neue Testdatei `tests/party.test.ts` mit `node:test` und `t.mock.timers`, kein Vitest.
- `leave`, `catalog`, `music` und `bots` nur anfassen, soweit die Registrierung es verlangt. In `bots.test.ts` ist das eine Zeile in `cases` mit einer 5-Runden-Partie.
- Nach M1, M2 und M3 läuft nur `npm run typecheck`. Die volle Suite (`npm test`) gehört laut `AGENTS.md` einmal vor den Merge, nicht zu M4.
- Aussehen, Ton und Spielgefühl belegt kein Test. Das zeigt erst eine Partie an TV und Handy.

### 5.2 Inhalt von `tests/party.test.ts`

1. **Graph und Gezeiten:** 34 Felder, Verteilung aus 1.2, jedes Feld auf den Inseln von jedem anderen erreichbar. `w8 → e7` sind 6 Felder bei Ebbe und 15 bei Flut. Wegspülen, Zoll mit genug und zu wenig Münzen. Vulkan-Gipfel: 32 Felder nach 1.10, Halt am Gipfel mit Restschritten, Rückflug mit und ohne Kauf, neuer Preis nach dem Kauf, Abrutschen von allen vier Risiko-Feldern. Schatz-Hafen: 34 Felder nach 1.11, Halt am Turm mit und ohne Geld, nur erlaubte Beträge, Stufen bei 10, 30 und 50, Gleichstand, Übernahme samt Perlen, `pearls = directPearls + towerPearls`.
2. **Perlen und Gegenstände:** Kauf beim Überqueren und Landen, Wanderung nie auf denselben Platz, Wirkung aller sechs Gegenstände, Schild gegen Klau und Fluch, Grenze von drei Plätzen.
3. **Minispiele:** je Spiel eine Auswertung mit Gleichstand oder Nullrunde, Prämien, Flächenteilung einer bekannten Form.
4. **Zero-Leak:** direkte Prüfung der Ansichten von TV, eigenem Platz, Gegnern und Zuschauern vor und nach der Auflösung, für jede Zeile aus 3.6.
5. **Abschluss:** Endspurt verdoppelt, Bonus-Perlen mit Gleichstand und Höchstwert 0, Rangfolge.
6. **Bots und Ausfälle:** Der Adapter bekommt nur `view(seat)`. Fristablauf, Schonfrist, Autopilot, Rückkehr mit offener Auswahl, TV-Pause auf dem Brett und im Minispiel. Nach `dispose()` läuft kein Takt mehr.

## 6. Entschiedene Fragen (25.12.2026)

1. **Titel** ist „Ebbe & Flut“.
2. **Die Sandbank** führt nur nach Osten (1.1).
3. **Der Shop** öffnet schon beim Vorbeilaufen, ohne Frist (1.2).
