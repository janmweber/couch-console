import {
  accessoryItem, miiAccessories, miiDefaults, miiFeatures, miiNaturalHair, miiPalettes, miiSchemes, miiSlotIds, miiTuning, tuningParts,
  type AccessoryId, type ColorId, type FeatureId, type MiiSlot, type TuningField, type TuningPart,
} from "./miiCatalog.ts";

type Fabric = ColorId<"fabric">;
export type MiiAccessory<S extends MiiSlot> =
  | "none"
  | { id: AccessoryId<S>; color?: Fabric; secondaryColor?: Fabric };

// Nur Abweichungen von der Vorgabe, in ganzen Schritten laut `miiTuning`.
export type MiiTuning = Partial<Record<TuningPart, Partial<Record<TuningField, number>>>>;

export type MiiConfig = {
  v: 1;
  skin: ColorId<"skin">;
  headShape: FeatureId<"headShape">;
  bodyBuild: FeatureId<"bodyBuild">;
  hairStyle: FeatureId<"hairStyle">;
  hairColor: ColorId<"hair">;
  streaks?: boolean; // blonde Strähnen, fehlt ohne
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
  tuning?: MiiTuning; // fehlt bei älteren Ständen und ohne Feintuning
};

export const defaultMii = { v: 1, ...miiDefaults } as const satisfies MiiConfig;
const encoder = new TextEncoder();
const fields = ["v", ...Object.keys(miiDefaults), "streaks", "tuning"];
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

// Von der üblichen Schreibweise dürfen nur bekannte Katalogeinträge abweichen, etwa `ribbedTank`.
const featureIds = new Set<string>(Object.values(miiFeatures).flatMap((items) => items.map((item) => item.id)));
function isId(value: unknown): value is string {
  return typeof value === "string" && value.length <= 24 &&
    (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || featureIds.has(value));
}

function idOr<I extends string>(items: readonly { id: I }[], value: unknown, fallback: NoInfer<I>): I {
  return items.find((item) => item.id === value)?.id ?? fallback;
}

function readAccessory<S extends MiiSlot>(slot: S, value: unknown): MiiAccessory<S> | undefined {
  if (value === "none") return value;
  const fields = record(value, colorFields);
  if (!fields || typeof fields.id !== "string" || fields.id.length > 24) return;
  for (const key of ["color", "secondaryColor"] as const) {
    if (Object.hasOwn(fields, key) && !isId(fields[key])) return;
  }
  const item = accessoryItem(slot, fields.id);
  // Nur bekannte Katalogeinträge dürfen von der üblichen ID-Schreibweise abweichen.
  if (!item) return isId(fields.id) ? "none" : undefined;
  return {
    id: item.id,
    ...(item.color && { color: idOr(miiPalettes.fabric, fields.color, item.color) }),
    ...(item.secondaryColor && { secondaryColor: idOr(miiPalettes.fabric, fields.secondaryColor, item.secondaryColor) }),
  };
}

const limitsOf = (part: TuningPart) =>
  Object.entries(miiTuning[part].steps) as [TuningField, readonly [number, number]][];

// Zu große Werte werden begrenzt, Nullen entfallen. Fremde Felder und falsche Typen weisen die Figur ab.
function readTuning(value: unknown): MiiTuning | undefined {
  const parts = record(value, tuningParts);
  if (!parts) return;
  const result: MiiTuning = {};
  for (const part of tuningParts) {
    if (parts[part] === undefined) continue;
    const limits = limitsOf(part);
    const given = record(parts[part], limits.map(([field]) => field));
    if (!given) return;
    const kept: Partial<Record<TuningField, number>> = {};
    for (const [field, [min, max]] of limits) {
      const step = given[field];
      if (step === undefined) continue;
      if (typeof step !== "number" || !Number.isFinite(step)) return;
      const whole = Math.round(Math.min(max, Math.max(min, step)));
      if (whole) kept[field] = whole;
    }
    if (Object.keys(kept).length) result[part] = kept;
  }
  return result;
}

function withTuning(mii: MiiConfig, tuning: MiiTuning): MiiConfig {
  const { tuning: _, ...rest } = mii;
  return Object.keys(tuning).length ? { ...rest, tuning } : rest;
}
// Ein Schritt am Handy. An der Grenze bleibt alles, wie es ist.
export function tuneMii(mii: MiiConfig, part: TuningPart, field: TuningField, delta: number): MiiConfig {
  const own = mii.tuning?.[part];
  const next = readTuning({ ...mii.tuning, [part]: { ...own, [field]: (own?.[field] ?? 0) + delta } });
  return next ? withTuning(mii, next) : mii;
}
export function resetTuning(mii: MiiConfig, part: TuningPart): MiiConfig {
  const { [part]: _, ...rest } = mii.tuning ?? {};
  return withTuning(mii, rest);
}

// Fehlerhafte Struktur wird abgelehnt. Alte IDs können einzeln auf die Vorgabe zurückfallen.
export function readMii(input: unknown): MiiConfig | undefined {
  const value = record(input, fields);
  if (!value || value.v !== 1 || typeof value.blush !== "boolean" || typeof value.freckles !== "boolean") return;
  const ids = ["skin", "headShape", "bodyBuild", "hairStyle", "hairColor", "brows", "nose", "mouth", "facialHair"];
  if (!ids.every((key) => isId(value[key]))) return;
  if (value.streaks !== undefined && typeof value.streaks !== "boolean") return;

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
  // Ältere Stände kennen diese beiden Slots noch nicht.
  const hand = Object.hasOwn(slots, "hand") ? readAccessory("hand", slots.hand) : "none";
  const belt = Object.hasOwn(slots, "belt") ? readAccessory("belt", slots.belt) : "none";
  if (!hat || !eyewear || !neck || !back || !faceExtra || !hand || !belt) return;

  const tuning = value.tuning === undefined ? {} : readTuning(value.tuning);
  if (!tuning) return;

  if (encoder.encode(JSON.stringify(input)).byteLength > 2048) return;
  const { fabric } = miiPalettes;
  return withTuning({
    v: 1,
    skin: idOr(miiPalettes.skin, value.skin, defaultMii.skin),
    headShape: idOr(miiFeatures.headShape, value.headShape, defaultMii.headShape),
    bodyBuild: idOr(miiFeatures.bodyBuild, value.bodyBuild, defaultMii.bodyBuild),
    hairStyle: idOr(miiFeatures.hairStyle, value.hairStyle, defaultMii.hairStyle),
    hairColor: idOr(miiPalettes.hair, value.hairColor, defaultMii.hairColor),
    ...(value.streaks === true && { streaks: true }),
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
    accessories: { hat, eyewear, neck, back, faceExtra, hand, belt },
  }, tuning);
}

// Gleich nach Normalisierung, unabhängig von der Reihenfolge der Schlüssel.
export function sameMii(a: MiiConfig, b: MiiConfig) {
  return JSON.stringify(readMii(a)) === JSON.stringify(readMii(b));
}

function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}
function randomId<I extends string>(items: readonly { id: I }[]): I {
  return pick(items).id;
}
const chance = (p: number) => Math.random() < p;

function randomAccessory<S extends MiiSlot>(slot: S, wanted: ReadonlySet<MiiSlot>, tint?: Fabric): MiiAccessory<S> {
  if (!wanted.has(slot)) return "none";
  const items: readonly { id: AccessoryId<S> }[] = miiAccessories[slot];
  const id = randomId(items);
  return readAccessory(slot, { id, ...(tint && accessoryItem(slot, id)?.dyed && { color: tint }) }) ?? "none";
}

// Stimmig statt bunt gewürfelt: ein Farbschema fürs Outfit, meist natürliche Haare,
// höchstens zwei Accessoires.
export function randomMii(): MiiConfig {
  const f = miiFeatures;
  const p = miiPalettes;
  const look = pick(miiSchemes);
  const count = pick([0, 1, 1, 1, 2, 2]);
  const wanted = new Set<MiiSlot>();
  while (wanted.size < count) wanted.add(pick(miiSlotIds));
  return {
    v: 1,
    skin: randomId(p.skin),
    headShape: randomId(f.headShape),
    bodyBuild: randomId(f.bodyBuild),
    hairStyle: chance(0.05) ? "bald" : randomId(f.hairStyle.filter((item) => item.id !== "bald")),
    hairColor: chance(0.82) ? pick(miiNaturalHair) : randomId(p.hair),
    ...(chance(0.12) && { streaks: true }),
    eyes: { style: randomId(f.eyeStyle), color: randomId(p.eyes) },
    brows: randomId(f.brows),
    nose: randomId(f.nose),
    mouth: pick(["smile", "smile", "smile", "grin", "grin", "neutral", "surprised"] as const),
    blush: chance(0.3),
    freckles: chance(0.15),
    facialHair: chance(0.2) ? randomId(f.facialHair) : "none",
    outfit: {
      outfitStyle: randomId(f.outfitStyle),
      outfitPrimary: look.primary,
      outfitSecondary: look.secondary,
      pantsColor: look.pants,
      shoeColor: look.shoes,
      chestPattern: chance(0.45) ? "plain" : randomId(f.chestPattern),
    },
    accessories: {
      hat: randomAccessory("hat", wanted, look.primary),
      eyewear: randomAccessory("eyewear", wanted),
      neck: randomAccessory("neck", wanted, look.secondary),
      back: randomAccessory("back", wanted),
      faceExtra: randomAccessory("faceExtra", wanted),
      hand: randomAccessory("hand", wanted, look.primary),
      belt: randomAccessory("belt", wanted),
    },
  };
}
