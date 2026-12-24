import { existsSync, readdirSync, readFileSync } from "node:fs";
import {
  article,
  cleanTitle,
  langs,
  titleKey,
  tooClose,
  type DrawLang,
} from "../../shared/draw.ts";
import { cryptoRng, shuffle } from "../tavern/rng.ts";

export type Prompt = { id: string; text: string; decoys?: string[] };
export type Pack = {
  id: string;
  lang?: DrawLang;
  title: string;
  note: string;
  prompts: Prompt[];
};

// Standard je Sprache; aus demselben Pack kommen auch die letzten Haus-Lügen.
export const defaultPack: Record<DrawLang, string> = { de: "skurril", en: "en-quirky" };

// Ein Pack ohne Sprache (nur custom.local.json) steht in beiden Sprachen bereit.
export const packsFor = (all: readonly Pack[], lang: DrawLang) =>
  all.filter((p) => !p.lang || p.lang === lang);

// Prüft ein Pack. Leere Liste = in Ordnung.
export function packProblems(pack: Pack): string[] {
  const problems: string[] = [];
  if (pack.lang !== undefined && !langs.includes(pack.lang))
    problems.push(pack.id + ": unbekannte Sprache");
  if (!Array.isArray(pack.prompts) || !pack.prompts.length)
    return [...problems, pack.id + ": „prompts“ fehlt oder ist leer"];
  const articles = langs.filter((lang) => !pack.lang || pack.lang === lang);
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const { id, text, decoys = [] } of pack.prompts) {
    if (typeof id !== "string" || !id.startsWith(pack.id + "-"))
      problems.push(id + ": ID passt nicht zum Pack");
    if (ids.has(id)) problems.push(id + ": ID doppelt");
    ids.add(id);
    if (!Array.isArray(decoys) || decoys.length > 2) {
      problems.push(id + ": höchstens zwei Haus-Lügen als Liste");
      continue;
    }
    for (const title of [text, ...decoys]) {
      if (typeof title !== "string" || cleanTitle(title) !== title) {
        problems.push(id + ": leer, zu lang oder unsaubere Leerzeichen");
        continue;
      }
      if (/[.!?…]$/.test(title)) problems.push(id + ": Satzzeichen am Ende");
      if (articles.some((lang) => article[lang].test(title)))
        problems.push(id + ": Artikel am Anfang");
      const key = titleKey(title);
      if (keys.has(key)) problems.push(id + ": Text doppelt: " + title);
      keys.add(key);
      if (title !== text && typeof text === "string" && tooClose(title, text))
        problems.push(id + ": Haus-Lüge zu nah am Original");
    }
  }
  return problems;
}

// Einmal beim Serverstart; ein kaputtes mitgeliefertes Pack fällt damit sofort auf.
function load(): Pack[] {
  const folder = new URL("./prompts/", import.meta.url);
  const loaded = readdirSync(folder)
    .filter((file) => file.endsWith(".json") && !file.endsWith(".local.json"))
    .map((file) => {
      const pack = JSON.parse(readFileSync(new URL(file, folder), "utf8")) as Pack;
      const problems = packProblems(pack);
      if (!pack.lang) problems.push("Sprache fehlt");
      for (const { id, decoys } of pack.prompts ?? [])
        if (decoys?.length !== 2) problems.push(id + ": braucht genau zwei Haus-Lügen");
      if (problems.length) throw Error("Pack " + file + ": " + problems.join("; "));
      return pack;
    });
  for (const lang of langs)
    if (!loaded.some((p) => p.id === defaultPack[lang] && p.lang === lang))
      throw Error("Pack " + defaultPack[lang] + " fehlt");
  // Das Standard-Pack jeder Sprache steht im Setup vorn.
  const standard = Object.values(defaultPack);
  return loaded.sort(
    (a, b) =>
      Number(standard.includes(b.id)) - Number(standard.includes(a.id)) || a.id.localeCompare(b.id),
  );
}
export const packs = load();

// Eigenes Pack: wird bei jeder neuen Partie frisch gelesen. Fehlerhaft heißt: mit Meldung auslassen.
const customFile = new URL("./prompts/custom.local.json", import.meta.url);
export function loadCustom(file: URL = customFile): Pack | undefined {
  if (!existsSync(file)) return;
  try {
    const pack = JSON.parse(readFileSync(file, "utf8")) as Pack;
    if (pack?.id !== "custom") throw Error('"id" muss "custom" sein');
    const problems = packProblems(pack);
    if (problems.length) throw Error(problems.join("; "));
    return {
      ...pack,
      title: String(pack.title || (pack.lang === "en" ? "Custom pack" : "Eigenes Pack")),
      note: String(pack.note ?? ""),
    };
  } catch (error) {
    console.warn("Eigenes Pack custom.local.json wird ausgelassen:", (error as Error).message);
  }
}

// Zieht verschiedene Prompts und merkt sie in `used`. Reicht der Rest nicht, beginnt die Liste neu.
export function deal(prompts: readonly Prompt[], count: number, used: Set<string>): Prompt[] {
  let fresh = prompts.filter((p) => !used.has(p.id));
  if (fresh.length < count) {
    for (const p of prompts) used.delete(p.id);
    fresh = [...prompts];
  }
  const dealt = shuffle(cryptoRng, fresh).slice(0, count);
  for (const p of dealt) used.add(p.id);
  return dealt;
}

// Haus-Lügen: ergänzt `taken` um bis zu `count` Titel. `tiers` nach Vorrang, innerhalb gemischt.
// Was einem vorhandenen Titel zu nahe kommt oder in dieser Partie schon hing (`shown`), entfällt.
export function houseLies(
  count: number,
  taken: readonly string[],
  tiers: readonly (readonly string[])[],
  shown: Set<string>,
): string[] {
  const chosen: string[] = [];
  for (const tier of tiers)
    for (const text of shuffle(cryptoRng, tier)) {
      if (chosen.length >= count) return chosen;
      if (shown.has(titleKey(text)) || [...taken, ...chosen].some((t) => tooClose(t, text)))
        continue;
      shown.add(titleKey(text));
      chosen.push(text);
    }
  return chosen;
}
