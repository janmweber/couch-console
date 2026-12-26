import type { MiiConfig } from "../../shared/mii.ts";
import { accessoryItem, type FeatureId, type MiiSlot } from "../../shared/miiCatalog.ts";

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
  if (accessories.eyewear !== "none" || options.role === "mask") accessories.faceExtra = "none";
  const hat = accessories.hat;
  return {
    ...options,
    accessories,
    flattenHair: options.flattenHair || (hat !== "none" && !!accessoryItem("hat", hat.id)?.flattensHair),
    width: bodyWidth[mii.bodyBuild],
  };
}
