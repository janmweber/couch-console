import { existsSync, readdirSync, readFileSync } from "node:fs";
import { choices, keysOf, langs, type ScribbleLang } from "../../shared/scribble.ts";
import { cryptoRng, shuffle } from "../tavern/rng.ts";

export type Pack = {
  id: string;
  lang?: ScribbleLang;
  title: string;
  note: string;
  words: string[];
};

export const defaultPack: Record<ScribbleLang, string> = { de: "klassik", en: "en-classic" };

// Ein Pack ohne Sprache (nur custom.local.json) steht in beiden Sprachen bereit.
export const packsFor = (all: readonly Pack[], lang: ScribbleLang) =>
  all.filter((p) => !p.lang || p.lang === lang);

const shape = /^\p{L}+(?:[ -]\p{L}+)*$/u;
const article = /^(der|die|das|den|ein|eine|einen|the|a|an) /i;

// Prüft ein Pack. Leere Liste = in Ordnung. `keys` sammelt Schlüssel über mehrere Packs einer Sprache.
export function packProblems(pack: Pack, keys = new Set<string>()): string[] {
  const problems: string[] = [];
  if (pack.lang !== undefined && !langs.includes(pack.lang))
    problems.push(pack.id + ": unbekannte Sprache");
  if (!Array.isArray(pack.words) || !pack.words.length)
    return [...problems, pack.id + ": „words“ fehlt oder ist leer"];
  for (const word of pack.words) {
    if (typeof word !== "string" || word !== word.normalize("NFC") || !shape.test(word)) {
      problems.push(word + ": nur Buchstaben, einzelne Leerzeichen und Bindestriche");
      continue;
    }
    if ([...word].length < 3 || [...word].length > 24) problems.push(word + ": 3 bis 24 Zeichen");
    if (article.test(word)) problems.push(word + ": Artikel am Anfang");
    const own = keysOf(word);
    if (own.some((key) => keys.has(key))) problems.push(word + ": doppelt");
    for (const key of own) keys.add(key);
  }
  return problems;
}

// Einmal beim Serverstart; ein kaputtes mitgeliefertes Pack fällt damit sofort auf.
function load(): Pack[] {
  const folder = new URL("./words/", import.meta.url);
  const keys = new Map(langs.map((lang) => [lang, new Set<string>()]));
  const loaded = readdirSync(folder)
    .filter((file) => file.endsWith(".json") && !file.endsWith(".local.json"))
    .map((file) => {
      const pack = JSON.parse(readFileSync(new URL(file, folder), "utf8")) as Pack;
      const problems = packProblems(pack, pack.lang && keys.get(pack.lang));
      if (!pack.lang) problems.push("Sprache fehlt");
      if (problems.length) throw Error("Pack " + file + ": " + problems.join("; "));
      return pack;
    });
  for (const { lang } of loaded)
    if (!loaded.some((p) => p.id === defaultPack[lang!])) throw Error("Pack " + defaultPack[lang!] + " fehlt");
  // Das Standard-Pack jeder Sprache steht im Setup vorn.
  const standard = Object.values(defaultPack);
  return loaded.sort(
    (a, b) =>
      Number(standard.includes(b.id)) - Number(standard.includes(a.id)) || a.id.localeCompare(b.id),
  );
}
export const packs = load();

// Eigenes Pack: wird bei jeder neuen Partie frisch gelesen. Fehlerhaft heißt: mit Meldung auslassen.
const customFile = new URL("./words/custom.local.json", import.meta.url);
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

export const keyOf = (word: string) => keysOf(word)[0];

// Drei verschiedene Wörter. Reichen die frischen nicht, beginnt die Liste neu, ohne die der laufenden Partie.
export function offer(words: readonly string[], used: Set<string>, drawn: ReadonlySet<string>) {
  let fresh = words.filter((word) => !used.has(keyOf(word)));
  if (fresh.length < choices) {
    fresh = words.filter((word) => !drawn.has(keyOf(word)));
    for (const word of fresh) used.delete(keyOf(word));
  }
  return shuffle(cryptoRng, fresh).slice(0, choices);
}
