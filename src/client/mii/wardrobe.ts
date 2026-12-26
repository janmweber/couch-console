import { useState } from "react";
import { readMii, type MiiConfig } from "../../shared/mii.ts";
import { isCharacter } from "../../shared/protocol.ts";

const wardrobeKey = "couch:miis:v1";
const encoder = new TextEncoder();
type SavedWardrobe = {
  v: 1;
  mode: "animal" | "mii";
  animal?: number;
  active: 0;
  slots: MiiConfig[];
};
const empty: SavedWardrobe = { v: 1, mode: "animal", active: 0, slots: [] };

function loadWardrobe(): { value: SavedWardrobe; restricted: boolean } {
  let text: string | null;
  try {
    text = localStorage.getItem(wardrobeKey);
  } catch {
    return { value: empty, restricted: true };
  }
  if (!text || text.length > 8192 || encoder.encode(text).byteLength > 8192) {
    return { value: empty, restricted: false };
  }
  try {
    const saved = JSON.parse(text);
    if (!saved || typeof saved !== "object" || Array.isArray(saved)) return { value: empty, restricted: false };
    if (saved.v !== 1) return { value: empty, restricted: true };
    const mii = saved.active === 0 && Array.isArray(saved.slots) ? readMii(saved.slots[0]) : undefined;
    return {
      value: {
        ...empty,
        mode: mii && saved.mode === "mii" ? "mii" : "animal",
        animal: isCharacter(saved.animal) ? saved.animal : undefined,
        slots: mii ? [mii] : [],
      },
      restricted: false,
    };
  } catch {
    return { value: empty, restricted: false };
  }
}

export function useWardrobe() {
  const [{ value, restricted }, set] = useState(loadWardrobe);
  function save(next: SavedWardrobe) {
    if (!restricted) {
      try {
        localStorage.setItem(wardrobeKey, JSON.stringify(next));
      } catch {
        set({ value: next, restricted: true });
        return;
      }
    }
    set({ value: next, restricted });
  }
  return {
    mii: value.slots[0],
    mode: value.mode,
    animal: value.animal,
    storageNote: restricted ? "Nur für diesen Besuch gespeichert." : undefined,
    keepMii: (mii: MiiConfig) => save({ ...value, mode: "mii", slots: [mii] }),
    keepAnimal: (animal?: number) => save({ ...value, mode: "animal", animal }),
  };
}

export type Wardrobe = ReturnType<typeof useWardrobe>;
