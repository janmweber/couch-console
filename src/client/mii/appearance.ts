import type { MiiConfig } from "../../shared/mii.ts";
import { accessoryItem, accessoryTagged, type FeatureId, type TuningPart } from "../../shared/miiCatalog.ts";

export type SceneLooks = {
  at: (seat: number) => MiiConfig | undefined;
  signal: AbortSignal;
};

// Flächen, die ein Spiel selbst belegt. Das Stück des Spielers weicht dann aus, es verschwindet nie.
export type Taken = "head" | "back" | "waist" | "rightHand" | "leftHand";
export type Appearance = {
  taken?: readonly Taken[];
  // Haken am Stuhl in Figurenmaß: Mit Lehne hängt das Rückenteil dort statt auf dem Rücken.
  chair?: readonly [x: number, y: number, z: number];
  hipsHidden?: boolean; // Tisch oder Pult vor der Hüfte
  flattenHair?: boolean;
  compact?: boolean;
  movableHat?: boolean;
  role?: "crown" | "visor" | "mask" | "ghost";
};

// Farbe der blonden Strähnen. Auf hellem Haar weicht sie ab, sonst sähe man sie nicht.
export const streakTone = ({ hairColor }: MiiConfig) =>
  hairColor === "blond" ? "#fdf0c2" : hairColor === "platinum" ? "#e0a84a" : "#efc36a";

export const seated = { compact: true } as const satisfies Appearance;
export const bodyWidth: Record<FeatureId<"bodyBuild">, number> = { regular: 1, slim: 0.92, sturdy: 1.08 };

// Wo die Stücke sitzen. Nur für die Darstellung, die gespeicherte Auswahl bleibt unberührt.
export type Places = {
  hat: "head" | "belt";
  back: "back" | "high" | "hip" | "chair"; // high: über einem Reifen um die Taille
  hand: "right" | "left" | "hip";
  faceExtra: "face" | "low"; // low: tiefer, unter Brille, Maske oder Kopfhörer
  belt: "waist" | "high"; // high: über Reifen, Schoß oder Tischkante
};

function placesOf({ accessories }: MiiConfig, { taken = [], chair, role, hipsHidden }: Appearance): Places {
  const { hat, eyewear, faceExtra } = accessories;
  const has = (area: Taken) => taken.includes(area);
  const sticker = faceExtra !== "none" && accessoryTagged("faceExtra", faceExtra.id, "sticker") &&
    (eyewear !== "none" || role === "mask");
  const ears = faceExtra !== "none" && accessoryItem("faceExtra", faceExtra.id)?.anchor === "ears" &&
    hat !== "none" && !has("head") && accessoryTagged("hat", hat.id, "coversEars");
  return {
    hat: has("head") ? "belt" : "head",
    back: chair ? "chair" : has("back") ? "hip" : has("waist") ? "high" : "back",
    hand: !has("rightHand") ? "right" : !has("leftHand") ? "left" : "hip",
    faceExtra: sticker || ears ? "low" : "face",
    belt: has("waist") || chair || hipsHidden ? "high" : "waist",
  };
}

// Feintuning in Einheiten der SVG-Figur, y nach oben. `faceUnit` rechnet sie in Cast-Einheiten um:
// Die Augen stehen in 2D bei ±16 und in 3D bei ±0,26.
export const faceUnit = 0.26 / 16;
const sizeStep = 0.06;
function layoutOf({ accessories, tuning }: MiiConfig) {
  const y = (part: TuningPart) => tuning?.[part]?.y ?? 0;
  const scale = (part: TuningPart) => 1 + sizeStep * (tuning?.[part]?.scale ?? 0);
  const extra = accessories.faceExtra === "none" ? undefined : accessoryItem("faceExtra", accessories.faceExtra.id);
  return {
    eyes: { x: 16 + (tuning?.eyes?.spacing ?? 0), y: y("eyes"), scale: scale("eyes") },
    // Brauen und Brille folgen den Augen, Mundstücke dem Mund.
    brows: { y: y("eyes") + y("brows"), scale: scale("brows") },
    nose: { y: y("nose"), scale: scale("nose") },
    mouth: { y: y("mouth"), scale: scale("mouth") },
    eyewear: { y: y("eyes") + y("eyewear"), scale: scale("eyewear") },
    faceExtra: {
      y: y("faceExtra") + (extra?.coversMouth ? y("mouth") : 0),
      scale: extra?.fitted ? 1 : scale("faceExtra"),
    },
  };
}
export type FaceLayout = ReturnType<typeof layoutOf>;

// Der Darstellungsplan für 2D und 3D. Kein Eintrag der Sitzung wird verändert.
export function appearance(mii: MiiConfig, options: Appearance = {}) {
  const { accessories } = mii;
  const { hat, neck, back, faceExtra } = accessories;
  const places = placesOf(mii, options);
  const worn = hat !== "none" && places.hat === "head" ? accessoryItem("hat", hat.id) : undefined;
  return {
    ...options,
    accessories,
    places,
    layout: layoutOf(mii),
    flattenHair: options.flattenHair || !!worn?.flattensHair,
    hairWrapped: !!worn && accessoryTagged("hat", worn.id, "wrapsHair"),
    mouthCovered: faceExtra !== "none" && !!accessoryItem("faceExtra", faceExtra.id)?.coversMouth,
    collarCovered: neck !== "none" && accessoryTagged("neck", neck.id, "coversCollar"),
    backTaken: back !== "none" && (places.back === "back" || places.back === "high"),
    width: bodyWidth[mii.bodyBuild],
  };
}
