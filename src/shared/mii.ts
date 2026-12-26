import {
  accessoryItem, miiAccessories, miiDefaults, miiFeatures, miiPalettes, miiSlotIds,
  type AccessoryId, type ColorId, type FeatureId, type MiiSlot,
} from "./miiCatalog.ts";

type Fabric = ColorId<"fabric">;
export type MiiAccessory<S extends MiiSlot> =
  | "none"
  | { id: AccessoryId<S>; color?: Fabric; secondaryColor?: Fabric };

export type MiiConfig = {
  v: 1;
  skin: ColorId<"skin">;
  headShape: FeatureId<"headShape">;
  bodyBuild: FeatureId<"bodyBuild">;
  hairStyle: FeatureId<"hairStyle">;
  hairColor: ColorId<"hair">;
  eyes: { style: FeatureId<"eyeStyle">; color: ColorId<"eyes"> };
  brows: FeatureId<"brows">;
  nose: FeatureId<"nose">;
  mouth: FeatureId<"mouth">;
  blush: boolean;
  freckles: boolean;
  facialHair: FeatureId<"facialHair">;
  outfit: {
    outfitStyle: FeatureId<"outfitStyle">;
    outfitPrimary: Fabric;
    outfitSecondary: Fabric;
    pantsColor: Fabric;
    shoeColor: Fabric;
    chestPattern?: FeatureId<"chestPattern">;
  };
  accessories: { [S in MiiSlot]: MiiAccessory<S> };
};

export const defaultMii = { v: 1, ...miiDefaults } as const satisfies MiiConfig;
const encoder = new TextEncoder();
const fields = ["v", ...Object.keys(miiDefaults)];
const eyeFields = Object.keys(miiDefaults.eyes);
const outfitFields = Object.keys(miiDefaults.outfit);
const colorFields = ["id", "color", "secondaryColor"];

function record(value: unknown, fields: readonly string[]): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object") return;
  const proto = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) return;

  // Socket.IO liefert Datenobjekte. Akzeptiere ausschließlich eigene, benannte Datenfelder.
  const result: Record<string, unknown> = Object.create(null);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== "string" || !fields.includes(key)) return;
    const field = Object.getOwnPropertyDescriptor(value, key);
    if (!field?.enumerable || !Object.hasOwn(field, "value")) return;
    result[key] = field.value;
  }
  return result;
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 24 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

function idOr<I extends string>(items: readonly { id: I }[], value: unknown, fallback: NoInfer<I>): I {
  return items.find((item) => item.id === value)?.id ?? fallback;
}

function readAccessory<S extends MiiSlot>(slot: S, value: unknown): MiiAccessory<S> | undefined {
  if (value === "none") return value;
  const fields = record(value, colorFields);
  if (!fields || !isId(fields.id)) return;
  for (const key of ["color", "secondaryColor"] as const) {
    if (Object.hasOwn(fields, key) && !isId(fields[key])) return;
  }
  const item = accessoryItem(slot, fields.id);
  if (!item) return "none";
  return {
    id: item.id,
    ...(item.color && { color: idOr(miiPalettes.fabric, fields.color, item.color) }),
    ...(item.secondaryColor && { secondaryColor: idOr(miiPalettes.fabric, fields.secondaryColor, item.secondaryColor) }),
  };
}

// Fehlerhafte Struktur wird abgelehnt. Alte IDs können einzeln auf die Vorgabe zurückfallen.
export function readMii(input: unknown): MiiConfig | undefined {
  const value = record(input, fields);
  if (!value || value.v !== 1 || typeof value.blush !== "boolean" || typeof value.freckles !== "boolean") return;
  const ids = ["skin", "headShape", "bodyBuild", "hairStyle", "hairColor", "brows", "nose", "mouth", "facialHair"];
  if (!ids.every((key) => isId(value[key]))) return;

  const eyes = record(value.eyes, eyeFields);
  if (!eyes || !eyeFields.every((key) => isId(eyes[key]))) return;
  const outfit = record(value.outfit, outfitFields);
  if (!outfit || !outfitFields.every((key) =>
    (key === "chestPattern" && !Object.hasOwn(outfit, key)) || isId(outfit[key])
  )) return;

  const slots = record(value.accessories, miiSlotIds);
  if (!slots) return;
  const hat = readAccessory("hat", slots.hat);
  const eyewear = readAccessory("eyewear", slots.eyewear);
  const neck = readAccessory("neck", slots.neck);
  const back = readAccessory("back", slots.back);
  const faceExtra = readAccessory("faceExtra", slots.faceExtra);
  if (!hat || !eyewear || !neck || !back || !faceExtra) return;

  if (encoder.encode(JSON.stringify(input)).byteLength > 2048) return;
  const { fabric } = miiPalettes;
  return {
    v: 1,
    skin: idOr(miiPalettes.skin, value.skin, defaultMii.skin),
    headShape: idOr(miiFeatures.headShape, value.headShape, defaultMii.headShape),
    bodyBuild: idOr(miiFeatures.bodyBuild, value.bodyBuild, defaultMii.bodyBuild),
    hairStyle: idOr(miiFeatures.hairStyle, value.hairStyle, defaultMii.hairStyle),
    hairColor: idOr(miiPalettes.hair, value.hairColor, defaultMii.hairColor),
    eyes: {
      style: idOr(miiFeatures.eyeStyle, eyes.style, defaultMii.eyes.style),
      color: idOr(miiPalettes.eyes, eyes.color, defaultMii.eyes.color),
    },
    brows: idOr(miiFeatures.brows, value.brows, defaultMii.brows),
    nose: idOr(miiFeatures.nose, value.nose, defaultMii.nose),
    mouth: idOr(miiFeatures.mouth, value.mouth, defaultMii.mouth),
    blush: value.blush,
    freckles: value.freckles,
    facialHair: idOr(miiFeatures.facialHair, value.facialHair, defaultMii.facialHair),
    outfit: {
      outfitStyle: idOr(miiFeatures.outfitStyle, outfit.outfitStyle, defaultMii.outfit.outfitStyle),
      outfitPrimary: idOr(fabric, outfit.outfitPrimary, defaultMii.outfit.outfitPrimary),
      outfitSecondary: idOr(fabric, outfit.outfitSecondary, defaultMii.outfit.outfitSecondary),
      pantsColor: idOr(fabric, outfit.pantsColor, defaultMii.outfit.pantsColor),
      shoeColor: idOr(fabric, outfit.shoeColor, defaultMii.outfit.shoeColor),
      chestPattern: idOr(miiFeatures.chestPattern, outfit.chestPattern, defaultMii.outfit.chestPattern),
    },
    accessories: { hat, eyewear, neck, back, faceExtra },
  };
}

function randomId<I extends string>(items: readonly { id: I }[]): I {
  return items[Math.floor(Math.random() * items.length)].id;
}

function randomAccessory<S extends MiiSlot>(slot: S): MiiAccessory<S> {
  const items: readonly { id: AccessoryId<S> }[] = miiAccessories[slot];
  return Math.random() < 0.6 ? "none" : readAccessory(slot, { id: randomId(items) }) ?? "none";
}

export function randomMii(): MiiConfig {
  const f = miiFeatures;
  const p = miiPalettes;
  return {
    v: 1,
    skin: randomId(p.skin),
    headShape: randomId(f.headShape),
    bodyBuild: randomId(f.bodyBuild),
    hairStyle: randomId(f.hairStyle),
    hairColor: randomId(p.hair),
    eyes: { style: randomId(f.eyeStyle), color: randomId(p.eyes) },
    brows: randomId(f.brows),
    nose: randomId(f.nose),
    mouth: randomId(f.mouth),
    blush: Math.random() < 0.5,
    freckles: Math.random() < 0.35,
    facialHair: randomId(f.facialHair),
    outfit: {
      outfitStyle: randomId(f.outfitStyle),
      outfitPrimary: randomId(p.fabric),
      outfitSecondary: randomId(p.fabric),
      pantsColor: randomId(p.fabric),
      shoeColor: randomId(p.fabric),
      chestPattern: randomId(f.chestPattern),
    },
    accessories: {
      hat: randomAccessory("hat"),
      eyewear: randomAccessory("eyewear"),
      neck: randomAccessory("neck"),
      back: randomAccessory("back"),
      faceExtra: randomAccessory("faceExtra"),
    },
  };
}
