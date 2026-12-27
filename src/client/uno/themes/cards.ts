/// <reference types="vite/client" />
// UNO: Registry der Kartenzeichner für HUD und Handy, ohne `three`. Hat ein Theme keine eigene Datei `<name>.cards.ts`,
// zeichnet classic-table.
import { useEffect, useState } from "react";
import * as classic from "./classic-table.cards.ts";
import type { CardArt } from "./types.ts";

const files = import.meta.glob<CardArt>(["./*.cards.ts", "!./classic-table.cards.ts"]);

export function useCardArt(plugin?: string): CardArt {
  const [art, setArt] = useState<CardArt>(classic);
  useEffect(() => {
    let gone = false;
    setArt(classic);
    files[`./${plugin}.cards.ts`]?.()
      .then((found) => !gone && setArt(found))
      .catch((error: unknown) => console.warn(`UNO-Karten „${plugin}“ lassen sich nicht laden`, error));
    return () => void (gone = true);
  }, [plugin]);
  return art;
}
