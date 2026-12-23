// Alle Zeichnungen als ein eigener Chunk, erst beim Öffnen von Augenmaß geladen (Spec 2.6 und 5).
import { useSyncExternalStore } from "react";
import type { ScaleId } from "../../../shared/scaleCatalog.ts";
import type { Art } from "./draw.ts";

let art: Record<ScaleId, Art> | undefined;
let loading: Promise<void> | undefined;
const listeners = new Set<() => void>();

function load() {
  loading ??= import("./index.ts").then(
    (module) => {
      art = module.art;
      for (const listener of listeners) listener();
    },
    () => {
      // Funkloch beim Nachladen: später noch einmal versuchen.
      loading = undefined;
      setTimeout(load, 2_000);
    },
  );
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  load();
  return () => void listeners.delete(listener);
};

export const useArt = () => useSyncExternalStore(subscribe, () => art);
