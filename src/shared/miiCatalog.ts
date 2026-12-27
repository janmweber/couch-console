// Einzige Quelle für Kategorien, Paletten, Item-IDs, Labels, Slots, Anker und Flags.
// Neue Stücke: siehe docs/mii-wardrobe-guide.md. IDs nie umbenennen, sie liegen auf den Handys.
type Item = { id: string; label: string };
type Color = Item & { hex: string };

export const miiTabs = [
  { id: "head", label: "Kopf" },
  { id: "face", label: "Gesicht" },
  { id: "hair", label: "Haare" },
  { id: "clothes", label: "Klamotten" },
  { id: "accessories", label: "Accessoires" },
] as const;

export const miiPalettes = {
  skin: [
    { id: "porcelain", label: "Porzellan", hex: "#ffe6d6" },
    { id: "peach", label: "Pfirsich", hex: "#f8c7a6" },
    { id: "sand", label: "Sand", hex: "#e9ab80" },
    { id: "honey", label: "Honig", hex: "#d7925e" },
    { id: "amber", label: "Bernstein", hex: "#bc784d" },
    { id: "copper", label: "Kupfer", hex: "#9b583d" },
    { id: "chestnut", label: "Kastanie", hex: "#793f31" },
    { id: "espresso", label: "Espresso", hex: "#543025" },
  ],
  hair: [
    { id: "dark-brown", label: "Dunkelbraun", hex: "#462d29" },
    { id: "black", label: "Schwarz", hex: "#242331" },
    { id: "chestnut", label: "Kastanienbraun", hex: "#76452d" },
    { id: "blond", label: "Blond", hex: "#ebbb63" },
    { id: "platinum", label: "Hellblond", hex: "#f6e3a8" },
    { id: "auburn", label: "Rotbraun", hex: "#a84c2d" },
    { id: "ginger", label: "Feuerrot", hex: "#e0662b" },
    { id: "silver", label: "Silber", hex: "#cbc3d3" },
    { id: "lilac", label: "Flieder", hex: "#a875db" },
    { id: "pink", label: "Pink", hex: "#f0639f" },
    { id: "ocean", label: "Meerblau", hex: "#3d83d4" },
    { id: "mint", label: "Minzgrün", hex: "#43bd8f" },
  ],
  eyes: [
    { id: "brown", label: "Braun", hex: "#774635" },
    { id: "blue", label: "Blau", hex: "#3179a0" },
    { id: "green", label: "Grün", hex: "#447456" },
    { id: "gray", label: "Grau", hex: "#676986" },
    { id: "hazel", label: "Haselnuss", hex: "#a27322" },
    { id: "violet", label: "Violett", hex: "#7652a8" },
  ],
  fabric: [
    { id: "teal", label: "Türkis", hex: "#48cbbb" },
    { id: "cream", label: "Creme", hex: "#fff1cd" },
    { id: "navy", label: "Marine", hex: "#414868" },
    { id: "white", label: "Weiß", hex: "#fdfbff" },
    { id: "coral", label: "Koralle", hex: "#f47779" },
    { id: "gold", label: "Goldgelb", hex: "#ffc355" },
    { id: "violet", label: "Violett", hex: "#ae94ff" },
    { id: "leaf", label: "Blattgrün", hex: "#81ba71" },
    { id: "black", label: "Nachtschwarz", hex: "#2d2a38" },
    { id: "sky", label: "Himmelblau", hex: "#63b4f4" },
    { id: "pink", label: "Bonbonrosa", hex: "#ff93c4" },
    { id: "brown", label: "Schokobraun", hex: "#94603f" },
    { id: "silver", label: "Silbergrau", hex: "#c3c5d6" },
    { id: "platinum", label: "Platin", hex: "#e6ebf2" },
  ],
} as const satisfies Record<string, readonly Color[]>;

type Palette = keyof typeof miiPalettes;
export type ColorId<P extends Palette> = (typeof miiPalettes)[P][number]["id"];

// `color`: Stofffarbe, mit der ein Outfit beim Auswählen beginnt. Danach frei färbbar.
type Feature = Item & { color?: ColorId<"fabric"> };
export const miiFeatures = {
  headShape: [
    { id: "round", label: "Rund" },
    { id: "oval", label: "Oval" },
    { id: "square", label: "Kantig" },
    { id: "heart", label: "Herzförmig" },
  ],
  bodyBuild: [
    { id: "regular", label: "Normal" },
    { id: "slim", label: "Schlank" },
    { id: "sturdy", label: "Stämmig" },
  ],
  hairStyle: [
    { id: "bald", label: "Glatze" },
    { id: "short", label: "Kurz" },
    { id: "part", label: "Seitenscheitel" },
    { id: "curls", label: "Locken" },
    { id: "bob", label: "Bob" },
    { id: "long", label: "Lang" },
    { id: "ponytail", label: "Pferdeschwanz" },
    { id: "braids", label: "Zöpfe" },
    { id: "undercut", label: "Undercut" },
    { id: "mohawk", label: "Iro" },
    // „braids“ gehört schon den Zöpfen, IDs werden nie neu vergeben.
    { id: "cornrows", label: "Braids" },
    { id: "waves", label: "Wellen" },
    { id: "long-curls", label: "Lange Locken" },
    { id: "wavy-bob", label: "Wellenbob" },
    { id: "bangs", label: "Pony" },
    { id: "bun", label: "Dutt" },
    { id: "space-buns", label: "Space Buns" },
    { id: "pixie", label: "Pixie" },
  ],
  eyeStyle: [
    { id: "dot", label: "Punkt" },
    { id: "round", label: "Rund" },
    { id: "almond", label: "Mandelförmig" },
    { id: "happy", label: "Lachend" },
  ],
  brows: [
    { id: "soft", label: "Weich" },
    { id: "straight", label: "Gerade" },
    { id: "bold", label: "Markant" },
  ],
  nose: [
    { id: "dot", label: "Punkt" },
    { id: "round", label: "Rund" },
    { id: "angular", label: "Kantig" },
  ],
  mouth: [
    { id: "smile", label: "Lächeln" },
    { id: "grin", label: "Grinsen" },
    { id: "neutral", label: "Neutral" },
    { id: "surprised", label: "Erstaunt" },
  ],
  facialHair: [
    { id: "none", label: "Ohne" },
    { id: "stubble", label: "3-Tage-Bart" },
    { id: "mustache", label: "Schnurrbart" },
    { id: "goatee", label: "Ziegenbart" },
    { id: "beard", label: "Vollbart" },
  ],
  outfitStyle: [
    { id: "tee", label: "T-Shirt" },
    { id: "hoodie", label: "Hoodie" },
    { id: "shirt", label: "Hemd & Krawatte" },
    { id: "jacket", label: "Jacke" },
    { id: "dress", label: "Kleid / Tunika" },
    { id: "jersey", label: "Sporttrikot" },
    { id: "overalls", label: "Latzhose" },
    { id: "sweater", label: "Pullover" },
    { id: "ribbedTank", label: "Wife Beater", color: "white" },
  ],
  chestPattern: [
    { id: "plain", label: "Einfarbig" },
    { id: "stripes", label: "Streifen" },
    { id: "star", label: "Stern" },
    { id: "bolt", label: "Blitz" },
    { id: "heart", label: "Herz" },
    { id: "number", label: "Nummer" },
  ],
} as const satisfies Record<string, readonly Feature[]>;

export type FeatureId<K extends keyof typeof miiFeatures> = (typeof miiFeatures)[K][number]["id"];

export const miiAnchors = {
  headTop: [50, 22],
  eyes: [50, 52],
  mouth: [50, 69],
  ears: [15, 54],
  neck: [50, 78],
  torso: [50, 98],
  back: [50, 96],
  rightHand: [22, 125],
  leftHand: [78, 125],
  hip: [69, 126],
  waist: [50, 129],
} as const;

// Cast-Einheiten, +Y oben und +Z vorn. ears bezeichnet das Ankerpaar bei ±X.
export const meshAnchors = {
  headTop: [0, 0.57, 0],
  eyes: [0, 0.047, 0.56],
  mouth: [0, -0.246, 0], // Z folgt der Gesichtsfläche.
  ears: [0.65, 0, 0],
  neck: [0, 1.69, 0],
  torso: [0, 1.36, 0],
  back: [0, 1.42, -0.39],
  // Relativ zum Drehpunkt des rechten Arms, damit das Stück mitschwingt.
  rightHand: [0, -0.36, 0],
  leftHand: [0, -0.36, 0],
  // Gürtel, gemessen an der linken Hüfte. Rechts gilt x gespiegelt.
  hip: [0.44, 0.9, 0],
  // Übergang vom Oberteil zur Hose. Das Outfit verschiebt ihn, siehe `waist` in beiden Renderern.
  waist: [0, 0.975, 0],
} as const satisfies Record<keyof typeof miiAnchors, readonly [number, number, number]>;

export const miiSlots = {
  hat: { label: "Kopfbedeckung", anchor: "headTop", layer: "front" },
  eyewear: { label: "Brille", anchor: "eyes", layer: "front" },
  neck: { label: "Halsschmuck", anchor: "neck", layer: "body" },
  back: { label: "Rücken", anchor: "back", layer: "back" },
  faceExtra: { label: "Gesichtsschmuck", anchor: "eyes", layer: "front" },
  hand: { label: "In der Hand", anchor: "rightHand", layer: "front" },
  belt: { label: "Gürtel", anchor: "waist", layer: "body" },
} as const satisfies Record<string, { label: string; anchor: keyof typeof miiAnchors; layer: "back" | "body" | "front" }>;

export type MiiSlot = keyof typeof miiSlots;
export const miiSlotIds = Object.keys(miiSlots) as MiiSlot[];

// Bedeutung der Tags:
// tall         hoher Hut, wird beim Fliegen gekürzt
// coversEars   Ohrschmuck hängt tiefer
// coversCollar ersetzt den Kragen des Outfits, das Brustmotiv rückt tiefer
// sticker      rutscht unter Brille und Maske
// wrapsHair    liegt bis zum Haaransatz an: kein Pony, nur was darunter hervorfällt
export type AccessoryTag = "tall" | "coversEars" | "coversCollar" | "sticker" | "wrapsHair";

type AccessoryItem = Item & {
  color?: ColorId<"fabric">;
  secondaryColor?: ColorId<"fabric">;
  flattensHair?: boolean;
  coversMouth?: boolean; // ersetzt den Mund, nur für Gesichtsschmuck
  fitted?: boolean; // umschließt den Kopf, deshalb ohne eigene Größe
  dyed?: boolean; // „Zufall“ darf die Farbe an das Outfit anpassen
  anchor?: keyof typeof miiAnchors; // Abweichung vom Anker des Slots
  offset?: readonly [number, number];
  meshOffset?: readonly [number, number, number];
  tags?: readonly AccessoryTag[];
};

export const miiAccessories = {
  hat: [
    { id: "cap", label: "Cap", color: "violet", secondaryColor: "cream", flattensHair: true, dyed: true },
    { id: "beanie", label: "Beanie", color: "coral", flattensHair: true, dyed: true },
    { id: "top-hat", label: "Zylinder", color: "black", secondaryColor: "coral", flattensHair: true, tags: ["tall"] },
    { id: "crown", label: "Krone", color: "gold", secondaryColor: "coral", flattensHair: true, tags: ["tall"] },
    { id: "headband", label: "Stirnband", color: "coral", secondaryColor: "white", dyed: true },
    { id: "headphones", label: "Kopfhörer", color: "sky", secondaryColor: "navy", tags: ["coversEars"] },
    { id: "cowboy", label: "Cowboyhut", color: "brown", secondaryColor: "gold", flattensHair: true, tags: ["tall"] },
    { id: "durag", label: "Durag", color: "black", flattensHair: true, dyed: true, tags: ["wrapsHair"] },
  ],
  eyewear: [
    { id: "round-glasses", label: "Runde Brille", color: "navy" },
    { id: "square-glasses", label: "Eckige Brille", color: "coral" },
    { id: "heart-glasses", label: "Herzbrille", color: "pink" },
    { id: "sunglasses", label: "Sonnenbrille", color: "black" },
    { id: "monocle", label: "Monokel", color: "gold" },
  ],
  neck: [
    { id: "bow-tie", label: "Fliege", color: "gold", dyed: true },
    { id: "scarf", label: "Schal", color: "coral", secondaryColor: "cream", dyed: true, tags: ["coversCollar"] },
    { id: "chain", label: "Kette", color: "gold" },
    { id: "bandana", label: "Halstuch", color: "coral", secondaryColor: "white", dyed: true, tags: ["coversCollar"] },
    { id: "dogCollar", label: "Hundechoker", color: "black", tags: ["coversCollar"] },
    { id: "icedDollarChain", label: "Iced-Out Chain", color: "platinum" },
  ],
  back: [
    { id: "backpack", label: "Rucksack", color: "violet", secondaryColor: "gold" },
    { id: "cape", label: "Mini-Umhang", color: "coral", secondaryColor: "gold" },
    { id: "wings", label: "Engelsflügel", color: "white", secondaryColor: "sky" },
    { id: "guitar", label: "Gitarre", color: "gold", secondaryColor: "brown" },
    { id: "sword", label: "Spielzeugschwert", color: "silver", secondaryColor: "gold" },
  ],
  faceExtra: [
    { id: "star-sticker", label: "Stern-Sticker", color: "gold", offset: [22, 12], meshOffset: [0.398, -0.208, 0.034], tags: ["sticker"] },
    { id: "plaster", label: "Pflaster", color: "cream", offset: [-21, 18], meshOffset: [-0.37, -0.275, 0.02] },
    { id: "earrings", label: "Ohrringe", color: "gold", anchor: "ears" },
    { id: "lollipop", label: "Lutscher", color: "pink", secondaryColor: "white", offset: [0, 17], meshOffset: [0, -0.293, 0], coversMouth: true },
    { id: "ballGag", label: "Ball-Gag", color: "black", anchor: "mouth", coversMouth: true, fitted: true },
  ],
  hand: [
    { id: "mic", label: "Mikrofon", color: "black", secondaryColor: "silver" },
    { id: "wand", label: "Zauberstab", color: "violet", secondaryColor: "gold" },
    { id: "mug", label: "Becher", color: "coral", secondaryColor: "cream", dyed: true },
    { id: "blackDildo", label: "Schwarzer Dildo" },
    { id: "hennessy", label: "Hennessy" },
  ],
  belt: [
    { id: "classicBelt", label: "Ledergürtel", color: "brown" },
    { id: "lvBelt", label: "LV Gürtel" },
  ],
} as const satisfies Record<MiiSlot, readonly AccessoryItem[]>;

export type AccessoryId<S extends MiiSlot> = (typeof miiAccessories)[S][number]["id"];
export type HatId = AccessoryId<"hat">;
export type EyewearId = AccessoryId<"eyewear">;
export type NeckId = AccessoryId<"neck">;
export type BackId = AccessoryId<"back">;
export type FaceExtraId = AccessoryId<"faceExtra">;
export type HandId = AccessoryId<"hand">;
export type BeltId = AccessoryId<"belt">;

export function accessoryItem<S extends MiiSlot>(slot: S, id: string) {
  const items: readonly ((typeof miiAccessories)[S][number] & AccessoryItem)[] = miiAccessories[slot];
  return items.find((item) => item.id === id);
}

export function accessoryTagged(slot: MiiSlot, id: string, tag: AccessoryTag) {
  const items: readonly AccessoryItem[] = miiAccessories[slot];
  return !!items.find((item) => item.id === id)?.tags?.includes(tag);
}

// Feintuning in ganzen Schritten, 0 ist die Vorgabe. y zählt nach oben. Die Grenzen halten alles auf dem Kopf.
// Was ein Schritt ausmacht, steht für 2D und 3D gemeinsam in src/client/mii/appearance.ts.
export const miiTuning = {
  eyes: { label: "Augen", steps: { y: [-4, 4], spacing: [-4, 4], scale: [-5, 5] } },
  brows: { label: "Augenbrauen", steps: { y: [-3, 4], scale: [-5, 5] } },
  nose: { label: "Nase", steps: { y: [-4, 4], scale: [-5, 5] } },
  mouth: { label: "Mund", steps: { y: [-2, 4], scale: [-5, 4] } },
  eyewear: { label: "Brille", steps: { y: [-4, 4], scale: [-4, 2] } },
  faceExtra: { label: "Gesichtsschmuck", steps: { y: [-2, 4], scale: [-4, 3] } },
} as const satisfies Record<string, { label: string; steps: Partial<Record<TuningField, readonly [min: number, max: number]>> }>;
export type TuningField = "y" | "spacing" | "scale";
export type TuningPart = keyof typeof miiTuning;
export const tuningParts = Object.keys(miiTuning) as TuningPart[];

// Abgestimmte Kombinationen für „Zufall“: Akzent hebt sich immer von Stoff und Hose ab.
export const miiSchemes = [
  { primary: "teal", secondary: "cream", pants: "navy", shoes: "white" },
  { primary: "coral", secondary: "cream", pants: "navy", shoes: "white" },
  { primary: "navy", secondary: "gold", pants: "brown", shoes: "cream" },
  { primary: "gold", secondary: "navy", pants: "black", shoes: "white" },
  { primary: "violet", secondary: "cream", pants: "black", shoes: "white" },
  { primary: "leaf", secondary: "cream", pants: "brown", shoes: "brown" },
  { primary: "sky", secondary: "white", pants: "navy", shoes: "coral" },
  { primary: "pink", secondary: "white", pants: "violet", shoes: "white" },
  { primary: "black", secondary: "coral", pants: "silver", shoes: "black" },
  { primary: "white", secondary: "navy", pants: "sky", shoes: "navy" },
] as const satisfies readonly Record<"primary" | "secondary" | "pants" | "shoes", ColorId<"fabric">>[];

export const miiNaturalHair: readonly ColorId<"hair">[] = [
  "dark-brown", "black", "chestnut", "blond", "platinum", "auburn", "ginger", "silver",
];

export const miiDefaults = {
  skin: "honey",
  headShape: "round",
  bodyBuild: "regular",
  hairStyle: "short",
  hairColor: "dark-brown",
  eyes: { style: "round", color: "brown" },
  brows: "soft",
  nose: "round",
  mouth: "smile",
  blush: false,
  freckles: false,
  facialHair: "none",
  outfit: {
    outfitStyle: "tee", outfitPrimary: "teal", outfitSecondary: "cream",
    pantsColor: "navy", shoeColor: "white", chestPattern: "plain",
  },
  accessories: { hat: "none", eyewear: "none", neck: "none", back: "none", faceExtra: "none", hand: "none", belt: "none" },
} as const;
