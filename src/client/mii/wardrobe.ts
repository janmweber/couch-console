import { useRef, useState } from "react";
import { defaultMii, readMii, sameMii, type MiiConfig } from "../../shared/mii.ts";
import { miiSlotIds } from "../../shared/miiCatalog.ts";
import { isCharacter } from "../../shared/protocol.ts";

const wardrobeKey = "couch:miis:v1";
const encoder = new TextEncoder();
export const miiPlaces = 3;
type SavedWardrobe = {
  v: 1;
  mode: "animal" | "mii";
  animal?: number;
  active: number;
  slots: MiiConfig[]; // lückenlos, höchstens miiPlaces
};
const empty: SavedWardrobe = { v: 1, mode: "animal", active: 0, slots: [] };

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

// Der Gerätespeicher ist nachsichtiger als der Server: Fehlende Angaben bekommen die Vorgabe, Slots ohne
// Stück „none“. Falsche Typen, Versionen und fremde Felder machen den Platz weiterhin unbrauchbar.
function restoreMii(saved: unknown): MiiConfig | undefined {
  if (!isObject(saved) || saved.v !== 1) return;
  const { eyes, outfit, accessories } = saved;
  if (!isObject(eyes) || !isObject(outfit) || !isObject(accessories)) return;
  const slots: Record<string, unknown> = { ...defaultMii.accessories, ...accessories };
  for (const slot of miiSlotIds) {
    const item = slots[slot];
    if (isObject(item) && item.id === undefined) slots[slot] = "none";
  }
  return readMii({
    ...defaultMii,
    ...saved,
    eyes: { ...defaultMii.eyes, ...eyes },
    outfit: { ...defaultMii.outfit, ...outfit },
    accessories: slots,
    tuning: isObject(saved.tuning) ? saved.tuning : undefined,
  });
}

export function loadWardrobe(): { value: SavedWardrobe; restricted: boolean } {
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
    if (!isObject(saved)) return { value: empty, restricted: false };
    // Eine andere Versionsnummer stammt von einem anderen Stand und bleibt unangetastet, Kaputtes wird ersetzt.
    if (saved.v !== 1) return { value: empty, restricted: typeof saved.v === "number" };
    // Jeder Platz wird einzeln geprüft, defekte fallen heraus.
    const read: (MiiConfig | undefined)[] = Array.isArray(saved.slots) ? saved.slots.slice(0, miiPlaces).map(restoreMii) : [];
    const slots = read.filter((mii): mii is MiiConfig => !!mii);
    const current = Number.isInteger(saved.active) ? read[saved.active as number] : undefined;
    return {
      value: {
        v: 1,
        mode: slots.length && saved.mode === "mii" ? "mii" : "animal",
        animal: isCharacter(saved.animal) ? saved.animal : undefined,
        active: current ? slots.indexOf(current) : 0,
        slots,
      },
      restricted: false,
    };
  } catch {
    return { value: empty, restricted: false };
  }
}

export function useWardrobe() {
  const [{ value, restricted }, set] = useState(loadWardrobe);
  // Mehrere Schritte in einem Handler bauen aufeinander auf, nicht auf dem letzten Rendern.
  const latest = useRef(value);
  function save(next: SavedWardrobe) {
    latest.current = next;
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
  const put = (slots: MiiConfig[], active: number) => save({ ...latest.current, mode: "mii", slots, active });
  function replace(mii: MiiConfig) {
    const { slots, active } = latest.current;
    put(slots.length ? slots.map((slot, i) => (i === active ? mii : slot)) : [mii], slots.length ? active : 0);
  }
  function append(mii: MiiConfig) {
    const { slots } = latest.current;
    if (slots.length < miiPlaces) put([...slots, mii], slots.length);
  }

  return {
    mii: value.slots[value.active],
    slots: value.slots,
    active: value.active,
    mode: value.mode,
    animal: value.animal,
    storageNote: restricted ? "Nur für diesen Besuch gespeichert." : undefined,
    // Der aktive Platz folgt der Bearbeitung. Gehört der Entwurf zu keinem Platz, bleibt alles stehen.
    edit(previous: MiiConfig, next: MiiConfig) {
      const slot = latest.current.slots[latest.current.active];
      if (!slot || sameMii(slot, previous)) replace(next);
      else save({ ...latest.current, mode: "mii" });
    },
    wear(mii: MiiConfig) {
      if (!latest.current.slots.length) replace(mii);
      else save({ ...latest.current, mode: "mii" });
    },
    // Ein Look aus der Lobby: passenden Platz wählen oder einen freien belegen, nie einen überschreiben.
    adopt(mii: MiiConfig) {
      const { slots } = latest.current;
      const found = slots.findIndex((slot) => sameMii(slot, mii));
      if (found >= 0) put(slots, found);
      else if (slots.length < miiPlaces) append(mii);
      else save({ ...latest.current, mode: "mii" });
    },
    select(index: number) {
      if (latest.current.slots[index]) put(latest.current.slots, index);
    },
    append,
    // Liefert den Mii, der danach aktiv ist. Ohne Miis geht es mit den Tieren weiter.
    remove(index: number) {
      const { slots, active } = latest.current;
      const rest = slots.filter((_, i) => i !== index);
      const next = Math.max(0, Math.min(index < active ? active - 1 : active, rest.length - 1));
      save({ ...latest.current, mode: rest.length ? latest.current.mode : "animal", slots: rest, active: next });
      return rest[next];
    },
    keepAnimal: (animal?: number) => save({ ...latest.current, mode: "animal", animal }),
  };
}

export type Wardrobe = ReturnType<typeof useWardrobe>;
