import type { MiiConfig } from "../../shared/mii.ts";
import { accessoryItem, accessoryTagged, type FeatureId, type MiiSlot } from "../../shared/miiCatalog.ts";

export type SceneLooks = {
  at: (seat: number) => MiiConfig | undefined;
  signal: AbortSignal;
};

export type Appearance = {
  hideSlots?: readonly MiiSlot[];
  flattenHair?: boolean;
  compact?: boolean;
  movableHat?: boolean;
  role?: "crown" | "visor" | "mask" | "ghost";
};

export const seated = { hideSlots: ["back"], compact: true } as const satisfies Appearance;
export const bodyWidth: Record<FeatureId<"bodyBuild">, number> = { regular: 1, slim: 0.92, sturdy: 1.08 };

// Nur die sichtbare Auswahl ableiten. Kein Eintrag der Sitzung wird verändert.
export function appearance(mii: MiiConfig, options: Appearance = {}) {
  const accessories: MiiConfig["accessories"] = { ...mii.accessories };
  for (const slot of options.hideSlots ?? []) accessories[slot] = "none";
  const { hat, eyewear, neck, back, faceExtra } = accessories;
  const hatItem = hat === "none" ? undefined : accessoryItem("hat", hat.id);
  if (faceExtra !== "none") {
    const sticker = accessoryTagged("faceExtra", faceExtra.id, "sticker") && (eyewear !== "none" || options.role === "mask");
    const covered = accessoryItem("faceExtra", faceExtra.id)?.anchor === "ears" &&
      !!hatItem && accessoryTagged("hat", hatItem.id, "coversEars");
    if (sticker || covered) accessories.faceExtra = "none";
  }
  return {
    ...options,
    accessories,
    flattenHair: options.flattenHair || !!hatItem?.flattensHair,
    collarCovered: neck !== "none" && accessoryTagged("neck", neck.id, "coversCollar"),
    backTaken: back !== "none",
    width: bodyWidth[mii.bodyBuild],
  };
}
