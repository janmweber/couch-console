/// <reference types="vite/client" />
// Monopoly: findet alle `*.theme.ts` in diesem Ordner von selbst und lädt nur die gewählte.
import type { ThemeFactory } from "./types.ts";

const fallback = "classic-city";
const files = import.meta.glob<{ default: ThemeFactory }>("./*.theme.ts");

async function load(name: string): Promise<ThemeFactory | undefined> {
  const file = files[`./${name}.theme.ts`];
  if (!file) return void console.warn(`Monopoly-Theme „${name}“ gibt es nicht, es gilt ${fallback}`);
  try {
    return (await file()).default;
  } catch (error) {
    console.warn(`Monopoly-Theme „${name}“ lässt sich nicht laden`, error);
  }
}

// Gewünschtes Theme zuerst, dahinter immer der Ersatz.
export async function loadThemes(name = fallback): Promise<ThemeFactory[]> {
  const themes = await Promise.all([...new Set([name, fallback])].map(load));
  return themes.filter((theme) => theme !== undefined);
}
