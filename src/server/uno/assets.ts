// UNO: Dateiliste der eigenen Bilder, Modelle und Töne (Spec 2.1). Gelesen wird nur, was Express wirklich ausliefert.
// Der Client lädt ausschließlich, was hier steht, deshalb gibt es keine 404.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { audioSlots, colorIds, modelSlots, tableSlots, type AssetManifest } from "../../shared/uno.ts";
import type { Edition } from "./editions.ts";

const maxBytes = 25 * 1024 * 1024;
const images = [".png", ".webp", ".jpg"];
const models = [".glb", ".gltf"];
const sounds = [".mp3", ".ogg", ".wav"];

type Folder = Map<string, string>; // Dateiname klein geschrieben → echter Name

function read(path: string): Folder {
  try {
    return new Map(readdirSync(path).map((name) => [name.toLowerCase(), name]));
  } catch {
    return new Map(); // Ordner gibt es nicht
  }
}

// Eine .gltf verweist auf Nachbardateien (.bin, Bilder). Fehlt eine davon, gäbe es beim Laden doch eine 404.
// Liefert, was gegen die Datei spricht.
function brokenParts(folder: string, name: string): string | undefined {
  try {
    const { buffers = [], images = [] } = JSON.parse(readFileSync(join(folder, name), "utf8")) as Record<string, { uri?: unknown }[]>;
    let bytes = statSync(join(folder, name)).size;
    for (const { uri } of [...buffers, ...images]) {
      if (typeof uri !== "string" || uri.startsWith("data:")) continue;
      const part = decodeURIComponent(uri);
      if (/^[a-z]+:|^[/\\]|(^|[/\\])\.\.([/\\]|$)/i.test(part)) return `verweist auf ${part} außerhalb des Ordners`;
      const stat = statSync(join(folder, part), { throwIfNoEntry: false });
      if (!stat?.isFile()) return `${part} fehlt daneben`;
      bytes += stat.size;
    }
    if (bytes > maxBytes) return "mit allen Teilen größer als 25 MB";
  } catch {
    return "ist keine lesbare .gltf-Datei";
  }
}

export function listAssets(
  edition: Edition,
  root = "dist/assets/uno",
  warn: (text: string) => void = console.warn,
): AssetManifest {
  const base = read(root);
  const local = base.get("local");
  const locals = local ? read(join(root, local)) : new Map<string, string>();
  // Je Ebene erst der private, dann der eingecheckte Ordner.
  const layers = edition.layers.map((layer) => {
    const own = locals.get(layer.id);
    const shared = base.get(layer.id);
    const places = [...(local && own ? [[local, own]] : []), ...(shared ? [[shared]] : [])].map((parts) => {
      const kinds = read(join(root, ...parts));
      return { parts, kinds, files: new Map<string, Folder>() };
    });
    return { ...layer, places };
  });
  type Place = (typeof layers)[number]["places"][number];

  // URL der ersten passenden Datei in diesem Ordner.
  function pick(place: Place, kind: string, names: readonly string[]): string | undefined {
    const folder = place.kinds.get(kind);
    if (!folder) return;
    const parts = [...place.parts, folder];
    let files = place.files.get(kind);
    if (!files) place.files.set(kind, (files = read(join(root, ...parts))));
    for (const wanted of names) {
      const name = files.get(wanted.toLowerCase());
      if (!name) continue;
      const stat = statSync(join(root, ...parts, name), { throwIfNoEntry: false });
      if (!stat?.isFile()) continue;
      if (stat.size > maxBytes) {
        warn(`UNO-Datei ${[...parts, name].join("/")} ausgelassen: größer als 25 MB`);
        continue;
      }
      const broken = name.toLowerCase().endsWith(".gltf") ? brokenParts(join(root, ...parts), name) : undefined;
      if (broken) {
        warn(`UNO-Datei ${[...parts, name].join("/")} ausgelassen: ${broken}`);
        continue;
      }
      return "/assets/uno/" + [...parts, name].map(encodeURIComponent).join("/");
    }
  }

  // `named`: Dateiname je Ebene statt der Konvention, null schaltet alles Geerbte ab.
  function find(
    kind: string,
    slot: string,
    endings: readonly string[],
    named?: (layer: (typeof layers)[number]) => string | null | undefined,
  ): string | undefined {
    let names = endings.map((ending) => slot + ending);
    let missing: string | undefined;
    for (const layer of layers) {
      const name = named?.(layer);
      if (name === null) break;
      // Ein genannter Name gilt auch für die Ordner der Eltern, aber nur bis dort jemand einen anderen nennt.
      if (name !== undefined) names = [(missing = name)];
      for (const place of layer.places) {
        const url = pick(place, kind, names);
        if (url) return url;
      }
    }
    if (missing) warn(`UNO-Edition ${edition.id}, Hinweis: ${kind}/${missing} fehlt, es gilt der Ersatz`);
  }

  function slots<K extends string>(
    kind: string,
    keys: readonly K[],
    endings: readonly string[],
    named?: "table" | "models" | "audio",
  ) {
    const out: Partial<Record<K, string>> = {};
    for (const key of keys) {
      const url = find(kind, key, endings, named && ((layer) => layer[named][key]));
      if (url) out[key] = url;
    }
    return out;
  }

  const tokens: AssetManifest["tokens"] = {};
  if (edition.tokens !== "cast")
    for (const token of edition.tokens.list) {
      if (token.type === "cast") continue;
      const url = find("tokens", token.id, [], () => token.file);
      if (url) tokens[token.id] = url;
    }
  // `red_7` ersetzt eine einzelne Karte, `7` bei farbigen Karten nur das Motiv, bei wild die ganze Vorderseite.
  const faces = Object.values(edition.cards).flatMap(({ id, color }) =>
    color === "wild" ? [id] : [id, ...(color === "each" ? colorIds : [color]).map((c) => `${c}_${id}`)],
  );
  return {
    cards: slots("cards", ["back", ...faces], images) as Record<string, string>,
    table: slots("table", tableSlots, images, "table"),
    models: slots("models", modelSlots, models, "models"),
    tokens,
    audio: slots("audio", audioSlots, sounds, "audio"),
  };
}
