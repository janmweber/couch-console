# Mii-Kleiderschrank erweitern

Ein neues Stück braucht immer drei Einträge unter derselben ID:

1. Katalog: `src/shared/miiCatalog.ts` (Name, Farben, Verhalten)
2. 2D: `src/client/mii/svgParts.tsx` (Handy, Porträts, 2D-Ersatz)
3. 3D: `src/client/mii/meshParts.ts` (TV)

Editor, Server, Protokoll, „Zufall“ und die Spiele bleiben unverändert.

Danach:

```powershell
npm run typecheck
```

Fehlt ein Teil, meldet TypeScript es. Die Registrys sind vollständige Maps wie `Record<AccessoryId<S>, MeshPart>`
oder `Record<FeatureId<"outfitStyle">, Outfit>`. Nach Schritt 1 sieht die Meldung etwa so aus:

```
Property 'rain-hat' is missing in type '{ cap: …; beanie: …; }' but required in type 'Record<…>'
```

## IDs

- Kleinbuchstaben, Ziffern und Bindestriche, höchstens 24 Zeichen.
  Die festen IDs `ballGag`, `blackDildo`, `dogCollar`, `classicBelt`, `lvBelt`, `icedDollarChain` und `ribbedTank` behalten als Ausnahmen ihre Großbuchstaben.
- Die ID `braids` gehört den „Zöpfen“. Die Flechtfrisur „Braids“ heißt deshalb `cornrows`.
- Nie umbenennen oder neu vergeben. Die ID liegt im Speicher der Handys. Eine entfernte ID fällt beim Lesen still auf
  „Ohne“ bzw. auf die Vorgabe zurück.
- Die Reihenfolge im Katalog ist die Reihenfolge im Menü und darf sich ändern.

## Ankerpunkte

Jedes Teil zeichnet um seinen Anker herum, nicht in absoluten Koordinaten.

| Anker | 2D (x, y; y nach unten) | 3D (x, y, z; +y oben, +z vorn) | für |
|---|---|---|---|
| `headTop` | 50, 22 | 0, Scheitel, 0 (am Kopf) | Hüte |
| `eyes` | 50, 52 | 0, 0.047, Gesichtsfläche (am Kopf) | Brillen, Gesichtsschmuck |
| `mouth` | 50, 69 | 0, −0.246, Gesichtsfläche (am Kopf) | Mundstücke |
| `ears` | Paar von der Mitte aus, y 54 | Kopfmitte, Ohren bei x ≈ ±0.65 | Ohrschmuck |
| `neck` | 50, 78 | 0, 1.69, 0 (am Körper) | Halsschmuck |
| `torso` | 50, 98 | 0, 1.36, 0 | Outfit und Brustmotiv |
| `back` | 50, 96 | 0, 1.42, −0.39 | Rückenteile |
| `rightHand`, `leftHand` | 22, 125 und 78, 125 | 0, −0.36, 0 (am jeweiligen Arm) | Hand-Requisiten |
| `hip` | 69, 126 | 0.44, 0.9, 0 (am Körper, rechts gespiegelt) | Ausweichplatz an der Hüfte |
| `waist` | 50, 129 | 0, 0.975, 0 (am Körper) | Gürtel, Höhe und Weite je Outfit |

Der Anker kommt aus dem Slot (`miiSlots`). Ein einzelnes Stück kann mit `anchor` abweichen (Ohrringe: `"ears"`),
mit `offset` (2D) und `meshOffset` (3D) verschoben werden.

Die 2D-Figur ist 100 × 180 groß. Das Porträt zeigt nur die oberen 96 Zeilen, ein Hut darf deshalb höchstens
21 Einheiten über den Anker ragen (y ≥ 0). In 3D hat der Kopf den Halbmesser 0.68 × 0.57 × 0.566.

## Flags im Katalog

| Feld | Wirkung |
|---|---|
| `color`, `secondaryColor` | Standardfarben. Nur wenn gesetzt, zeigt der Editor das Farbfeld. |
| `flattensHair` | Der Hut drückt die Frisur flach (2D `flat`, 3D `plan.flattenHair`). Seitliche Strähnen bleiben. |
| `dyed` | „Zufall“ färbt das Stück passend zum Outfit (Hüte und Halsschmuck). |
| `tags: ["tall"]` | Hoher Hut, wird beim Fliegen in „Ebbe & Flut“ gekürzt. |
| `tags: ["coversEars"]` | Ohrschmuck hängt tiefer und bleibt sichtbar. |
| `tags: ["coversCollar"]` | Ersetzt den Kragen, das Brustmotiv rückt tiefer. |
| `tags: ["sticker"]` | Rutscht unter Brille und Diebesmaske. |
| `tags: ["wrapsHair"]` | Liegt bis zum Haaransatz an (Durag): Haarkappe und Pony entfallen, `tuck` drückt in 3D den Rest darunter an den Kopf. |
| `coversMouth` | Nur `faceExtra`: Der Mund wird in 2D und 3D nicht gezeichnet. |
| `fitted` | Nur `faceExtra`: umschließt den Kopf, der Editor bietet keine Größe an. |

Farben sind immer IDs aus `miiPalettes`, nie freie Werte.

**Spiele blenden nichts aus.** Eine Szene nennt nur, welche Flächen sie selbst braucht (`taken`, dazu `chair` für Stühle
mit Lehne). `appearance.ts` leitet daraus `places` ab, `spotFor` in `meshParts.ts` setzt das Stück dorthin:

| Belegt | Ausweichplatz |
|---|---|
| `head` | Hut klein an der linken Hüfte |
| `rightHand` | linke Hand |
| `rightHand` und `leftHand` | rechte Hüfte |
| `back` | verkleinert an der rechten Hüfte |
| `waist` (Schwimmreifen) | Rückenteil höher, über dem Reifen, Gürtel ebenfalls darüber |
| `chair` | Rückenteil neben der Stuhllehne, Gürtel über Schoß und Tischkante |
| `hipsHidden` (Pult oder Tisch vor der Hüfte) | Gürtel höher |

Ein neues Teil braucht dafür nur zwei Rücksichten: `plan.compact` (sitzend, enge Pose) zeichnet eine kleinere Variante,
und bei `plan.loose` hängt das Stück nicht am Körper, dann entfallen Träger und Gurte.

## Feintuning

Augen, Brauen, Nase, Mund, Brille und Gesichtsschmuck lassen sich in Schritten verschieben und vergrößern. Die Grenzen
stehen in `miiTuning` im Katalog, `readMii` begrenzt am Server. Neue Teile brauchen nichts: Beide Renderer lesen
`plan.layout`, und `attach` setzt Höhe, Größe und Abstand zur Kopfoberfläche. Zeichne deshalb immer um den Anker.

## Hand-Requisiten (`hand`)

- **2D:** nur in der Ganzkörperfigur (TV-Lobby, Editor-Vorschau), nie im Porträt. Gezeichnet wird um den Griff bei (0, 0),
  der Daumen kommt von selbst darüber. Die Figur ist links schmal: höchstens 18 Einheiten nach links.
- **3D:** hängt an `rightHand` und schwingt mit dem Arm. `grip(g, tilt, plan)` setzt das Stück vor die Faust, neigt es
  (etwa 0.6 bis 0.8) und verkleinert es bei `plan.compact`.
  Am Gürtel hängt das Stück kopfüber. Gefäße bleiben mit `grip(g, tilt, plan, true)` aufrecht.
- **Spiele:** In Spukvilla (Jäger), Ebbe & Flut, Liar’s Bar und Reaktionsduell wechselt das Stück in die linke Hand,
  bei Heiße Kartoffel an den Gürtel. Schräge Teile drehen sich über `plan.places.hand` nach außen.

## Gürtel (`belt`)

Ein neuer Gürtel braucht wie jedes Stück Katalog, 2D und 3D unter derselben ID (Muster: `classicBelt`).

- **2D:** nur in der Ganzkörperfigur. Gezeichnet wird um (0, 0) mit einer halben Breite von 20, die Unterkante leicht gewölbt.
- **3D:** gezeichnet wird um y = 0. `plan.waist` liefert `[Höhe, Halbmesser oben, Halbmesser unten]`, `beltHalf` die halbe Höhe,
  in z gilt der Faktor 0.91. So passt jeder Gürtel zu jedem Outfit und Körperbau.
- **Outfits:** Folgt der Stoff an der Taille nicht dem Rumpf (Kleid, Latzhose, Pullover), nennt das Outfit in beiden Renderern
  ein eigenes `waist`: in 2D `[y, halbe Breite]`, in 3D die drei Werte von oben im Rumpf-Anker.
- **Spiele:** Bei `places.belt === "high"` sitzt er knapp über der breitesten Stelle, ein Brustmotiv rückt dann kleiner darüber.

## Gesichtsschmuck im Mund

Ein `faceExtra`-Stück mit `coversMouth: true` ersetzt den Mund, zeichnet also Lippen oder Mundstück selbst.
Mit `anchor: "mouth"` sitzt es ohne Versatz und Neigung auf der Gesichtsfläche wie bei `ballGag`.
Für ein geneigtes Mundstück wie `lollipop` bleibt der Anker `eyes` mit `offset: [0, 17]` und `meshOffset: [0, -0.293, 0]`.

## Beispiel 1: ein Accessoire („Regenhut“)

**Katalog** (`miiAccessories.hat`):

```ts
{ id: "rain-hat", label: "Regenhut", color: "gold", secondaryColor: "navy", flattensHair: true },
```

**2D** (`svgAccessories.hat`), um den Anker `headTop` bei (0, 0):

```tsx
"rain-hat": (color, secondary) => (
  <>
    <path d="M-26 8Q-22-16 0-16T26 8Z" fill={color} />
    <path d="M-44 14Q0-2 44 14 0 24-44 14Z" fill={color} />
    <path d="M-25 6Q0 0 25 6" fill="none" stroke={secondary} strokeWidth="4" />
  </>
),
```

**3D** (`accessories.hat`), relativ zum Scheitel, also meist mit negativem y:

```ts
"rain-hat": {
  draw(k, g, color, trim, plan) {
    k.ball(g, color, 0, -0.16, 0, 0.55, plan.compact ? 0.24 : 0.32, 0.5);  // Kuppel
    k.ball(g, color, 0, -0.17, 0, 0.9, 0.05, 0.75);                        // Krempe
    ring(k, g, trim, -0.1, 0.55, 0.07);                                    // Band
  },
},
```

## Beispiel 2: ein Outfit („Regenjacke“)

**Katalog** (`miiFeatures.outfitStyle`):

```ts
{ id: "raincoat", label: "Regenjacke" },
```

**2D** (`outfits` in `svgParts.tsx`). `motif` ist die bedruckbare Brustfläche (x, y, Größe), `long` die langen Ärmel.
Gezeichnet wird in fester Reihenfolge: `draw` (Rumpf), Hals, `over`, `collar`, Motiv. `collar` entfällt unter Schal und
Halstuch. `neck` wählt einen anderen Ausschnitt aus `necklines`.

```tsx
raincoat: {
  motif: [62, 108, 0.6],
  long: true,
  draw: ({ primary, secondary }) => (
    <>
      <path d="M36 84Q50 80 64 84L74 132Q50 140 26 132Z" fill={primary} />
      <path d="M50 94V134" stroke={secondary} strokeWidth="3" />
    </>
  ),
  collar: ({ secondary }) => <Trim d={crewEdge} color={secondary} width={5} />,
},
```

**3D** (`outfits` in `meshParts.ts`). Der Rumpf in Stofffarbe steht schon, hier kommt nur dazu, was ihn unterscheidet.
`sleeve` ist die Ärmellänge (kurz 0.17 bis 0.2, lang 0.285), `motif` die Brustfläche (x, y, z, Größe).
`onTorso(q, x, lift)` liefert einen Punkt auf dem Stoff: `q` 0 ist die breiteste Stelle, 1.5 der Halsansatz, negativ geht
es zum Bauch. `drape` legt daraus ein bündiges Stück Stoff an, je Zeile `[q, links, rechts]` von oben nach unten.

```ts
raincoat: {
  sleeve: 0.285,
  motif: [0.215, -0.07, 0.345, 0.55],
  draw(k, g, { primary, trim }, plan) {
    ring(k, g, primary, -0.34, 0.46, plan.compact ? 0.14 : 0.3, 0.38);   // Saum, sitzend kurz
    drape(k, g, plan, trim, 0.012, [[1.2, -0.02, 0.02], [-0.6, -0.02, 0.02]]);  // Knopfleiste
    if (!plan.collarCovered) collar(k, g, trim, 0.04);
  },
},
```

### Ohne Ärmel und mit Stoffstruktur

`ribbedTank` zeigt drei Besonderheiten:

- `color` im Katalog ist die Stofffarbe beim Auswählen (hier Weiß), danach gilt das Farbfeld „Stoff“.
- Freie Schultern und Arme in Hautton: in 2D `bare: true` mit `neck: "bare"`, in 3D `sleeve: 0`. Der Rumpf ist dann Haut,
  der Stoff liegt als eigene Fläche darüber.
- `knit` liefert in 3D diese Fläche mit UVs. `k.print` legt die Rippen-Textur darauf.

## Andere Kategorien

| Neu | Katalog | 2D | 3D |
|---|---|---|---|
| Frisur | `miiFeatures.hairStyle` | `hair`: `front`, möglichst `flat`, bei langem Haar `back` und `split` (oder `behind` für mehrere Teile), `top` für Scheitel | `hair`: `draw`, `flattenHair` und `backTaken` beachten, `parted` ohne Kappe, `metal` für Haarschmuck |
| Brustmotiv | `miiFeatures.chestPattern` | `chestPatterns` (um 0, 0 zeichnen) | `patterns` (um 0, 0, Breite etwa ±0.15) |
| Rückenteil | `miiAccessories.back` | `svgAccessories.back` **und** `backFronts` (Träger vorn, sonst `() => null`) | `accessories.back`, hinten bei z ≈ −0.1 |
| Gesicht | `miiFeatures.*` | `eyeStyles`, `nosePaths`, `mouthPaths`, `facialHair` | `eyes`, `noses`, `mouths`, `beards` |

## 3D: die Bausteine

Nur diese benutzen, dann gibt `dispose()` alles von selbst frei:

- `k.ball`, `k.box`, `k.tube`: Kugel, Quader, Kegelstumpf
- `line(...)` Stäbe durch Punkte, `ring(...)` Saum oder Band um den Rumpf, `plate(...)` flacher Umriss
- `drape(...)` Stoff bündig auf dem Rumpf, `collar(...)` Bündchen am Hals, `strand(...)` weiche Haarsträhne,
  `sneaker(...)` Schuh, `plait(...)` geflochtener Strang, `cord(...)` geschlossene Kordel oder Einfassung
- eigene Geometrien immer über `k.shape("mii-…", () => new T.…Geometry())` und `k.put(...)`

Keine eigenen Materialien, Texturen oder `new T.Mesh`. Braucht ein Teil eine Textur, geht das nur über
`k.print(gruppe, schlüssel, zeichnen)`: Textur und Material entstehen einmal je Kit und werden mit ihm freigegeben.
Haut und Stoff sind matt. `shine` am `MeshPart` gibt einem einzelnen Stück Glanz (Satin, Leder, Metall). Haare, Augen, Brillen und
Hand-Requisiten bekommen in `buildMii` und `attach` über `k.polish(gruppe, rauheit)` sanften Glanz. Szenen, die Materialien
tauschen oder Schatten setzen, prüfen deshalb mit `isLit` statt auf `MeshLambertMaterial`.

Bei mehreren Oberflächen wie bei `lvBelt` und `hennessy` jede Teilgruppe einzeln mit `k.print` oder
`k.polish(gruppe, rauheit, metallanteil)` abschließen. Dann am `MeshPart` `layered: true` setzen,
damit `attach` die fertigen Teilgruppen samt UVs und Materialien erhält.

Glänzendes Metall mit Textur (`icedDollarChain`): `k.print(gruppe, schlüssel, zeichnen, { roughness, metalness, glow })`.
Die meisten Szenen haben keine Umgebungsspiegelung, `glow` lässt die Textur deshalb in der Teilefarbe selbst leuchten.
`k.print` nimmt nur ein Mesh je Gruppe, viele gleiche Glieder vorher zu einer Geometrie zusammenfassen.

## Der optionale `.glb`-Hook

Für ein Accessoire, das sich aus Grundformen nicht bauen lässt, darf sein `MeshPart` zusätzlich `glb` haben:

```ts
crown: {
  draw(k, g, color, trim) { /* bleibt: Ersatz bis zum Laden und bei Fehlern */ },
  glb: async (color, trim) => (await import("./models/crown.ts")).load(color, trim),
},
```

`load` liefert eine `BufferGeometry` mit Normalen und Vertexfarben im Koordinatensystem des Ankers. Die Datei liegt
im Projekt, der Import bleibt im TV-Bündel. Fehlen Normalen oder Farben oder schlägt das Laden fehl, bleibt die
prozedurale Form. Den Hook gibt es nur für Accessoires, und ein Asset oder Loader ist bisher nicht vorhanden.

## Kurz ansehen

`npm start`, am Handy beitreten, „Mein Mii“ öffnen, dann in der TV-Lobby und in einem 3D-Spiel prüfen. Lohnend:
mit Brille, mit langem Haar, mit Rucksack und auf einem Stuhl (Quizduell).
