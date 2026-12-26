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
- Nie umbenennen oder neu vergeben. Die ID liegt im Speicher der Handys. Eine entfernte ID fällt beim Lesen still auf
  „Ohne“ bzw. auf die Vorgabe zurück.
- Die Reihenfolge im Katalog ist die Reihenfolge im Menü und darf sich ändern.

## Ankerpunkte

Jedes Teil zeichnet um seinen Anker herum, nicht in absoluten Koordinaten.

| Anker | 2D (x, y; y nach unten) | 3D (x, y, z; +y oben, +z vorn) | für |
|---|---|---|---|
| `headTop` | 50, 22 | 0, Scheitel, 0 (am Kopf) | Hüte |
| `eyes` | 50, 52 | 0, 0.047, Gesichtsfläche (am Kopf) | Brillen, Gesichtsschmuck |
| `ears` | Paar von der Mitte aus, y 54 | Kopfmitte, Ohren bei x ≈ ±0.65 | Ohrschmuck |
| `neck` | 50, 78 | 0, 1.69, 0 (am Körper) | Halsschmuck |
| `torso` | 50, 98 | 0, 1.36, 0 | Outfit und Brustmotiv |
| `back` | 50, 96 | 0, 1.42, −0.39 | Rückenteile |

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
| `tags: ["coversEars"]` | Blendet Ohrschmuck aus. |
| `tags: ["coversCollar"]` | Ersetzt den Kragen, das Brustmotiv rückt tiefer. |
| `tags: ["sticker"]` | Weicht Brille und Diebesmaske. |

Farben sind immer IDs aus `miiPalettes`, nie freie Werte.

**Spiel-Overrides** brauchen im neuen Teil nichts: Die Szenen blenden ganze Slots aus (`hideSlots`, etwa `back` auf
Stühlen), `appearance.ts` wendet das für 2D und 3D an. Nur eines musst du selbst beachten: `plan.compact`
(sitzend, enge Pose) sollte eine kleinere Variante zeichnen, zum Beispiel ein niedrigerer Hut oder ein kurzer Saum.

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
`collar` ist `false`, wenn Schal oder Halstuch den Kragen ersetzen.

```tsx
raincoat: {
  motif: [62, 108, 0.6],
  long: true,
  draw: ({ primary, secondary, collar }) => (
    <>
      <path d="M36 84Q50 80 64 84L74 132Q50 140 26 132Z" fill={primary} />
      <path d="M50 92V134" stroke={secondary} strokeWidth="3" />
      {collar && <path d="M38 84Q50 96 62 84" fill="none" stroke={secondary} strokeWidth="6" />}
    </>
  ),
},
```

**3D** (`outfits` in `meshParts.ts`). Der Rumpf in Stofffarbe steht schon, hier kommt nur dazu, was ihn unterscheidet.
`sleeve` ist die Ärmellänge (kurz 0.17 bis 0.21, lang 0.26), `motif` die Brustfläche (x, y, z, Größe).

```ts
raincoat: {
  sleeve: 0.262,
  motif: [0.2, -0.02, 0.355, 0.55],
  draw(k, g, { primary, trim }, plan) {
    ring(k, g, primary, -0.34, 0.46, plan.compact ? 0.14 : 0.3, 0.38);   // Saum, sitzend kurz
    line(k, g, trim, 0.022, [0, 0.24, front(0, 0.24) + 0.01], [0, 0, 0.4], [0, -0.26, front(0, -0.26) + 0.02]);
    if (!plan.collarCovered) ring(k, g, trim, 0.275, 0.35, 0.09, 0.31);
  },
},
```

## Andere Kategorien

| Neu | Katalog | 2D | 3D |
|---|---|---|---|
| Frisur | `miiFeatures.hairStyle` | `hair`: `front`, möglichst `flat`, bei langem Haar `back` und `split` | `hair`: `draw`, `flattenHair` und `backTaken` beachten |
| Brustmotiv | `miiFeatures.chestPattern` | `chestPatterns` (um 0, 0 zeichnen) | `patterns` (um 0, 0, Breite etwa ±0.15) |
| Rückenteil | `miiAccessories.back` | `svgAccessories.back` **und** `backFronts` (Träger vorn, sonst `() => null`) | `accessories.back`, hinten bei z ≈ −0.1 |
| Gesicht | `miiFeatures.*` | `eyeStyles`, `nosePaths`, `mouthPaths`, `facialHair` | `eyes`, `noses`, `mouths`, `beards` |

## 3D: die Bausteine

Nur diese benutzen, dann gibt `dispose()` alles von selbst frei:

- `k.ball`, `k.box`, `k.tube`: Kugel, Quader, Kegelstumpf
- `line(...)` Stäbe durch Punkte, `ring(...)` Saum oder Band um den Rumpf, `plate(...)` flacher Umriss
- eigene Geometrien immer über `k.shape("mii-…", () => new T.…Geometry())` und `k.put(...)`

Keine eigenen Materialien, Texturen oder `new T.Mesh`.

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
