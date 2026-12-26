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
    { id: "blond", label: "Blond", hex: "#ebbb63" },
    { id: "auburn", label: "Rotbraun", hex: "#a84c2d" },
    { id: "silver", label: "Silber", hex: "#cbc3d3" },
    { id: "lilac", label: "Flieder", hex: "#a875db" },
  ],
  eyes: [
    { id: "brown", label: "Braun", hex: "#774635" },
    { id: "blue", label: "Blau", hex: "#3179a0" },
    { id: "green", label: "Grün", hex: "#447456" },
    { id: "gray", label: "Grau", hex: "#676986" },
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
  ],
} as const satisfies Record<string, readonly Color[]>;

type Palette = keyof typeof miiPalettes;
export type ColorId<P extends Palette> = (typeof miiPalettes)[P][number]["id"];

export const miiFeatures = {
  headShape: [
    { id: "round", label: "Rund" },
    { id: "oval", label: "Oval" },
    { id: "square", label: "Kantig" },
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
  ],
  eyeStyle: [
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
    { id: "round", label: "Rund" },
    { id: "dot", label: "Klein" },
  ],
  mouth: [
    { id: "smile", label: "Lächeln" },
    { id: "grin", label: "Grinsen" },
    { id: "neutral", label: "Neutral" },
  ],
  facialHair: [
    { id: "none", label: "Ohne" },
    { id: "mustache", label: "Schnurrbart" },
  ],
  outfitStyle: [
    { id: "tee", label: "T-Shirt" },
    { id: "hoodie", label: "Hoodie" },
  ],
  chestPattern: [
    { id: "plain", label: "Einfarbig" },
    { id: "star", label: "Stern" },
    { id: "stripes", label: "Streifen" },
  ],
} as const satisfies Record<string, readonly Item[]>;

export type FeatureId<K extends keyof typeof miiFeatures> = (typeof miiFeatures)[K][number]["id"];

export const miiAnchors = {
  headTop: [50, 22],
  eyes: [50, 52],
  ears: [15, 54],
  neck: [50, 78],
  torso: [50, 98],
  back: [50, 96],
} as const;

// Cast-Einheiten, +Y oben und +Z vorn. ears bezeichnet das Ankerpaar bei ±X.
export const meshAnchors = {
  headTop: [0, 0.57, 0],
  eyes: [0, 0.047, 0.56],
  ears: [0.65, 0, 0],
  neck: [0, 1.69, 0],
  torso: [0, 1.36, 0],
  back: [0, 1.42, -0.39],
} as const satisfies Record<keyof typeof miiAnchors, readonly [number, number, number]>;

export const miiSlots = {
  hat: { label: "Kopfbedeckung", anchor: "headTop", layer: "front" },
  eyewear: { label: "Brille", anchor: "eyes", layer: "front" },
  neck: { label: "Halsschmuck", anchor: "neck", layer: "body" },
  back: { label: "Rücken", anchor: "back", layer: "back" },
  faceExtra: { label: "Gesichtsschmuck", anchor: "eyes", layer: "front" },
} as const satisfies Record<string, { label: string; anchor: keyof typeof miiAnchors; layer: "back" | "body" | "front" }>;

export type MiiSlot = keyof typeof miiSlots;
export const miiSlotIds = Object.keys(miiSlots) as MiiSlot[];

type AccessoryItem = Item & {
  color?: ColorId<"fabric">;
  secondaryColor?: ColorId<"fabric">;
  flattensHair?: boolean;
  offset?: readonly [number, number];
  meshOffset?: readonly [number, number, number];
  tags?: readonly ("tall" | "wide" | "coversEars" | "bulkyBack")[];
};

export const miiAccessories = {
  hat: [
    { id: "cap", label: "Cap", color: "violet", secondaryColor: "cream", flattensHair: true },
    { id: "beanie", label: "Beanie", color: "coral", flattensHair: true },
  ],
  eyewear: [
    { id: "round-glasses", label: "Runde Brille", color: "navy" },
    { id: "square-glasses", label: "Eckige Brille", color: "coral" },
  ],
  neck: [{ id: "bow-tie", label: "Fliege", color: "gold" }],
  back: [{ id: "backpack", label: "Rucksack", color: "violet", secondaryColor: "gold", tags: ["bulkyBack"] }],
  faceExtra: [{ id: "star-sticker", label: "Stern-Sticker", color: "gold", offset: [22, 12], meshOffset: [0.398, -0.208, 0.034] }],
} as const satisfies Record<MiiSlot, readonly AccessoryItem[]>;

export type AccessoryId<S extends MiiSlot> = (typeof miiAccessories)[S][number]["id"];
export type HatId = AccessoryId<"hat">;
export type EyewearId = AccessoryId<"eyewear">;
export type NeckId = AccessoryId<"neck">;
export type BackId = AccessoryId<"back">;
export type FaceExtraId = AccessoryId<"faceExtra">;

export function accessoryItem<S extends MiiSlot>(slot: S, id: string) {
  const items: readonly ((typeof miiAccessories)[S][number] & AccessoryItem)[] = miiAccessories[slot];
  return items.find((item) => item.id === id);
}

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
  accessories: { hat: "none", eyewear: "none", neck: "none", back: "none", faceExtra: "none" },
} as const;
