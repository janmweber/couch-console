// Monopoly-Editionen: JSON-Dateien finden, über „extends“ zusammenführen und prüfen (Spec 2). Die Engine arbeitet nur mit
// dem fertigen, eingefrorenen `Edition`-Objekt ohne optionale Lücken.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import {
  audioSlots,
  boardSize,
  boardSlots,
  defaultLabels,
  groupIds,
  jailTile,
  modelSlots,
  type Card,
  type DeckId,
  type PublicEdition,
  type PublicTile,
  type Rules,
} from "../../shared/monopoly.ts";

type Raw = Record<string, unknown>;
type SlotNames = Partial<Record<string, string | null>>;
// Eine Ebene der Vererbung, die eigene Edition zuerst. `assets.ts` sucht Dateien in dieser Reihenfolge.
export type Layer = { id: string; board: SlotNames; models: SlotNames; audio: SlotNames };
export type Edition = PublicEdition & { cards: Record<DeckId, Card[]>; layers: Layer[] };
export type Problem = { path: string; text: string; fatal: boolean };

export const defaultRules: Rules = {
  cash: 1500,
  salary: 200,
  bail: 50,
  stationRent: [25, 50, 100, 200],
  utilityFactor: [4, 10],
  bidSteps: [10, 50, 100],
  doubleSalaryOnGo: false,
  parkingPot: false,
  turboStartingProperties: 2,
  turboRoundLimit: 20,
};

const maxLayers = 4;
const maxAmount = 1_000_000;
const idPattern = /^[a-z0-9][a-z0-9-]{0,31}$/;
const isRaw = (value: unknown): value is Raw => !!value && typeof value === "object" && !Array.isArray(value);
const raw = (value: unknown): Raw => (isRaw(value) ? value : {});

// ---------- Zusammenführen (2.3) ----------

// Objekte feldweise, Listen und Einzelwerte ersetzen, null entfernt. Wechselt `type`, gilt nur noch der neue Eintrag.
function merge(base: unknown, patch: unknown): unknown {
  if (!isRaw(patch)) return patch;
  const from = isRaw(base) && (patch.type === undefined || patch.type === base.type) ? base : {};
  const out: Raw = { ...from };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete out[key];
    else out[key] = merge(out[key], value);
  }
  return out;
}

function mergeTiles(base: unknown, patch: unknown): unknown {
  if (!isRaw(patch)) return patch;
  const tiles = Array.isArray(base) ? [...base] : [];
  for (const [index, change] of Object.entries(patch)) {
    if (!/^\d+$/.test(index) || Number(index) >= boardSize) throw Error(`tiles.${index}: dieses Feld gibt es nicht (0–${boardSize - 1})`);
    const old = raw(tiles[Number(index)]);
    // Ein neuer Name macht den geerbten Kurznamen falsch.
    const { short: _, ...rest } = old;
    tiles[Number(index)] = merge(isRaw(change) && "name" in change ? rest : old, change);
  }
  return tiles;
}

function mergeCards(base: unknown, patch: unknown): unknown {
  if (!isRaw(patch)) return patch;
  const cards = new Map((Array.isArray(base) ? base : []).map((card) => [String(raw(card).id), card as unknown]));
  for (const [id, change] of Object.entries(patch))
    if (change === null) cards.delete(id);
    else cards.set(id, merge(cards.get(id) ?? { id }, change));
  return [...cards.values()];
}

function mergeEdition(base: Raw, patch: Raw): Raw {
  const { tiles, cards, extends: _, ...rest } = patch;
  const out = merge(base, rest) as Raw;
  if (tiles !== undefined) out.tiles = mergeTiles(base.tiles, tiles);
  if (cards !== undefined) {
    const old = raw(base.cards);
    const next = raw(cards);
    out.cards = {
      ...old,
      ...next,
      ...(next.chance !== undefined && { chance: mergeCards(old.chance, next.chance) }),
      ...(next.chest !== undefined && { chest: mergeCards(old.chest, next.chest) }),
    };
  }
  return out;
}

// ---------- Prüfen (2.4) ----------

const corners: Record<number, PublicTile["type"]> = { 0: "go", [jailTile]: "jail", 20: "parking", 30: "gotojail" };
const tileKeys: Record<PublicTile["type"], readonly string[]> = {
  street: ["group", "price", "rent", "mortgage"],
  station: ["price", "mortgage"],
  utility: ["price", "mortgage"],
  tax: ["amount"],
  chance: [],
  chest: [],
  go: [],
  jail: [],
  parking: [],
  gotojail: [],
};
const effectKeys: Record<Card["effect"]["type"], readonly string[]> = {
  money: ["amount"],
  each: ["amount"],
  move: ["to"],
  steps: ["by"],
  nearest: ["kind", "rent"],
  repairs: ["house", "hotel"],
  jail: [],
  pardon: [],
};
const has = <T extends object>(table: T, key: unknown): key is keyof T => typeof key === "string" && Object.hasOwn(table, key);
const plainFile = /^[^/\\:*?"<>|]+$/;

// Prüft eine zusammengeführte Edition, ohne Dateizugriff. Nur `fatal` macht sie unbrauchbar.
export function editionProblems(edition: unknown): Problem[] {
  const problems: Problem[] = [];
  const bad = (path: string, text: string): undefined => {
    problems.push({ path, text, fatal: true });
  };
  if (!isRaw(edition)) return [{ path: "", text: "ist kein JSON-Objekt", fatal: true }];

  // Objekt mit bekannten Schlüsseln; Unbekanntes ist nur ein Hinweis, meist ein Tippfehler.
  function object(path: string, value: unknown, known: readonly string[]): Raw | undefined {
    if (!isRaw(value)) return bad(path, value === undefined ? "fehlt" : "muss ein Objekt sein");
    for (const key of Object.keys(value))
      if (!known.includes(key))
        problems.push({ path: (path && path + ".") + key, text: "ist unbekannt und wird ignoriert", fatal: false });
    return value;
  }
  function text(path: string, value: unknown, max: number) {
    if (typeof value !== "string" || !value.trim()) bad(path, value === undefined ? "fehlt" : "muss ein Text sein");
    else if (value.length > max) bad(path, `ist zu lang (${value.length} Zeichen, höchstens ${max})`);
  }
  function whole(path: string, value: unknown, min = 0, max = maxAmount): value is number {
    if (typeof value === "number" && Number.isInteger(value) && value >= min && value <= max) return true;
    bad(path, value === undefined ? "fehlt" : `muss eine ganze Zahl von ${min} bis ${max} sein`);
    return false;
  }
  function numbers(path: string, value: unknown, count?: number, min = 0) {
    if (!Array.isArray(value)) return bad(path, value === undefined ? "fehlt" : "muss eine Liste sein");
    if (count === undefined ? !value.length : value.length !== count)
      return bad(path, count === undefined ? "ist leer" : `braucht genau ${count} Werte, gefunden ${value.length}`);
    if (value.every((n, i) => whole(path + "." + i, n, min)) && value.some((n, i) => i && n <= value[i - 1]))
      bad(path, "muss ansteigen");
  }
  function hex(path: string, value: unknown) {
    if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) bad(path, "muss eine Farbe wie #2f5fd0 sein");
  }
  function oneOf(path: string, value: unknown, options: readonly unknown[]) {
    if (!options.includes(value)) bad(path, "erlaubt sind " + options.join(", "));
  }
  function flag(path: string, value: unknown) {
    if (typeof value !== "boolean") bad(path, "muss true oder false sein");
  }
  function slots(path: string, value: unknown, known: readonly string[], endings: RegExp) {
    if (value === undefined) return;
    for (const [slot, file] of Object.entries(object(path, value, known) ?? {}))
      if (file !== null && (typeof file !== "string" || !plainFile.test(file) || !endings.test(file)))
        bad(path + "." + slot, "muss ein Dateiname ohne Pfad mit passender Endung sein");
  }
  const images = /\.(png|webp|jpg)$/i;
  const models = /\.(glb|gltf)$/i;

  object("", edition, [
    "id", "extends", "title", "note", "currency", "labels", "groups", "tiles", "cards", "rules", "tokens", "board", "models", "audio", "theme",
  ]);
  text("title", edition.title, 24);
  if (edition.note !== undefined && edition.note !== "") text("note", edition.note, 60);
  const currency = object("currency", edition.currency, ["symbol", "before"]);
  if (currency) {
    text("currency.symbol", currency.symbol, 8);
    if (currency.before !== undefined) flag("currency.before", currency.before);
  }
  if (edition.labels !== undefined)
    for (const [key, value] of Object.entries(object("labels", edition.labels, Object.keys(defaultLabels)) ?? {}))
      if (has(defaultLabels, key)) text("labels." + key, value, 24);
  const groups = object("groups", edition.groups, groupIds);
  if (groups)
    for (const id of groupIds) {
      const group = object("groups." + id, groups[id], ["name", "color", "house"]);
      if (!group) continue;
      text(`groups.${id}.name`, group.name, 24);
      hex(`groups.${id}.color`, group.color);
      whole(`groups.${id}.house`, group.house, 1);
    }

  // Brett
  const { tiles } = edition;
  if (!Array.isArray(tiles) || tiles.length !== boardSize)
    bad("tiles", Array.isArray(tiles) ? `braucht genau ${boardSize} Felder, gefunden ${tiles.length}` : "fehlt");
  else {
    const count = { station: 0, utility: 0 };
    const streets = new Map<unknown, number>();
    for (let i = 0; i < boardSize; i++) {
      const path = "tiles." + i;
      const type = raw(tiles[i]).type;
      if (!has(tileKeys, type)) {
        bad(path + ".type", type === undefined ? "fehlt" : "ist kein bekannter Feldtyp");
        continue;
      }
      const tile = object(path, tiles[i], ["type", "name", "short", "icon", ...tileKeys[type]])!;
      if (corners[i] ? type !== corners[i] : Object.values(corners).includes(type))
        bad(path + ".type", corners[i] ? "muss " + corners[i] + " sein" : type + " gibt es nur auf seinem festen Eckfeld");
      text(path + ".name", tile.name, 24);
      if (tile.short !== undefined) text(path + ".short", tile.short, 12);
      if (tile.icon !== undefined) text(path + ".icon", tile.icon, 8);
      if (type === "tax") whole(path + ".amount", tile.amount);
      if (type !== "street" && type !== "station" && type !== "utility") continue;
      if (whole(path + ".price", tile.price, 1) && tile.mortgage !== undefined) whole(path + ".mortgage", tile.mortgage, 0, tile.price);
      if (type !== "street") {
        count[type]++;
        continue;
      }
      numbers(path + ".rent", tile.rent, 6);
      oneOf(path + ".group", tile.group, groupIds);
      streets.set(tile.group, (streets.get(tile.group) ?? 0) + 1);
    }
    for (const id of groupIds) {
      const n = streets.get(id) ?? 0;
      if (n < 2 || n > 4) bad("groups." + id, `braucht 2 bis 4 Straßen, gefunden ${n}`);
    }
    if (count.station < 1 || count.station > 4) bad("tiles", `braucht 1 bis 4 Bahnhöfe, gefunden ${count.station}`);
    if (count.utility > 2) bad("tiles", `erlaubt höchstens 2 Werke, gefunden ${count.utility}`);
  }
  const holds = (type: string) => Array.isArray(tiles) && tiles.some((tile) => raw(tile).type === type);

  // Karten
  const cards = object("cards", edition.cards, ["chance", "chest"]);
  for (const deck of ["chance", "chest"] as const) {
    if (!cards) break;
    const list = cards[deck];
    if (!Array.isArray(list) || list.length < 4 || list.length > 40) {
      bad("cards." + deck, "braucht 4 bis 40 Karten" + (Array.isArray(list) ? ", gefunden " + list.length : ""));
      continue;
    }
    const ids = new Set<unknown>();
    let pardons = 0;
    list.forEach((entry, i) => {
      const id = raw(entry).id;
      const path = `cards.${deck}.${typeof id === "string" && id ? id : i}`;
      const card = object(path, entry, ["id", "text", "effect"]);
      if (!card) return;
      text(path + ".id", id, 32);
      if (ids.has(id)) bad(path, "gibt es doppelt");
      ids.add(id);
      text(path + ".text", card.text, 140);
      const type = raw(card.effect).type;
      if (!has(effectKeys, type)) return bad(path + ".effect.type", type === undefined ? "fehlt" : "ist kein bekannter Effekt");
      const effect = object(path + ".effect", card.effect, ["type", ...effectKeys[type]])!;
      const at = (key: string) => `${path}.effect.${key}`;
      if (type === "money" || type === "each") whole(at("amount"), effect.amount, -maxAmount);
      if (type === "steps" && whole(at("by"), effect.by, -12, 12) && effect.by === 0) bad(at("by"), "darf nicht 0 sein");
      if (type === "repairs") {
        whole(at("house"), effect.house);
        whole(at("hotel"), effect.hotel);
      }
      if (type === "move" && !(Number.isInteger(effect.to) && (effect.to as number) >= 0 && (effect.to as number) < boardSize))
        bad(at("to"), `Feld ${String(effect.to)} gibt es nicht (0–${boardSize - 1})`);
      if (type === "nearest") {
        oneOf(at("kind"), effect.kind, ["station", "utility"]);
        whole(at("rent"), effect.rent, 1, 3);
        if (effect.kind === "utility" && !holds("utility")) bad(at("kind"), "auf diesem Brett gibt es kein Werk");
      }
      if (type === "pardon") pardons++;
    });
    if (pardons > list.length / 2) bad("cards." + deck, "höchstens die Hälfte darf eine Frei-Karte sein");
  }

  // Regeln, Figuren, Dateien, Theme
  if (edition.rules !== undefined) {
    const rules = object("rules", edition.rules, Object.keys(defaultRules)) ?? {};
    for (const key of ["cash", "salary", "bail"] as const) if (rules[key] !== undefined) whole("rules." + key, rules[key]);
    if (rules.stationRent !== undefined) numbers("rules.stationRent", rules.stationRent, 4);
    if (rules.utilityFactor !== undefined) numbers("rules.utilityFactor", rules.utilityFactor, 2);
    if (rules.bidSteps !== undefined) numbers("rules.bidSteps", rules.bidSteps, undefined, 1);
    for (const key of ["doubleSalaryOnGo", "parkingPot"] as const) if (rules[key] !== undefined) flag("rules." + key, rules[key]);
    if (rules.turboStartingProperties !== undefined) whole("rules.turboStartingProperties", rules.turboStartingProperties, 0, 4);
    if (rules.turboRoundLimit !== undefined) whole("rules.turboRoundLimit", rules.turboRoundLimit, 0, 999);
  }
  if (edition.tokens !== undefined && edition.tokens !== "cast") {
    const setup = object("tokens", edition.tokens, ["assign", "list"]);
    if (setup?.assign !== undefined) oneOf("tokens.assign", setup.assign, ["choose", "seat"]);
    if (setup && (!Array.isArray(setup.list) || !setup.list.length || setup.list.length > 24))
      bad("tokens.list", "braucht 1 bis 24 Figuren");
    else if (setup) {
      const ids = new Set<unknown>();
      (setup.list as unknown[]).forEach((entry, i) => {
        const path = "tokens.list." + i;
        const type = raw(entry).type;
        const extra = type === "glb" ? ["file", "height", "yaw", "base", "icon"] : type === "standee" ? ["file", "height"] : [];
        const token = object(path, entry, ["id", "name", "type", ...extra]);
        if (!token) return;
        oneOf(path + ".type", type, ["cast", "glb", "standee"]);
        text(path + ".id", token.id, 32);
        if (ids.has(token.id)) bad(path + ".id", "gibt es doppelt");
        ids.add(token.id);
        text(path + ".name", token.name, 24);
        if (type === "glb" || type === "standee") {
          const { file, height } = token;
          if (typeof file !== "string" || !plainFile.test(file) || !(type === "glb" ? models : images).test(file))
            bad(path + ".file", "muss ein Dateiname ohne Pfad mit passender Endung sein");
          if (height !== undefined && !(typeof height === "number" && height >= 0.5 && height <= 1.5))
            bad(path + ".height", "muss zwischen 0.5 und 1.5 liegen");
        }
        if (token.yaw !== undefined && !Number.isFinite(token.yaw)) bad(path + ".yaw", "muss eine Zahl sein");
        if (token.base !== undefined) flag(path + ".base", token.base);
        if (token.icon !== undefined) text(path + ".icon", token.icon, 8);
      });
    }
  }
  slots("board", edition.board, boardSlots, images);
  slots("models", edition.models, modelSlots, models);
  slots("audio", edition.audio, audioSlots, /\.(mp3|ogg|wav)$/i);
  if (edition.theme !== undefined) {
    const theme = object("theme", edition.theme, ["plugin", "palette", "lighting", "boardStyle"]) ?? {};
    if (theme.plugin !== undefined && !(typeof theme.plugin === "string" && idPattern.test(theme.plugin)))
      bad("theme.plugin", "muss der Name einer Theme-Datei sein");
    if (theme.palette !== undefined)
      for (const [key, value] of Object.entries(
        object("theme.palette", theme.palette, ["board", "tile", "ink", "frame", "accent", "table"]) ?? {},
      ))
        hex("theme.palette." + key, value);
    if (theme.lighting !== undefined) oneOf("theme.lighting", theme.lighting, ["day", "sunset", "night"]);
    if (theme.boardStyle !== undefined) oneOf("theme.boardStyle", theme.boardStyle, ["classic", "wood", "dark"]);
  }
  return problems;
}

// ---------- Fertigstellen ----------

function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) freeze(child);
  }
  return value;
}

// Nur für geprüfte Daten: Vorgaben einsetzen, Lücken schließen, einfrieren.
function complete(merged: Raw, layers: Layer[]): Edition {
  const source = merged as unknown as Edition;
  const theme = raw(merged.theme);
  const content = {
    id: source.id,
    title: source.title,
    note: source.note ?? "",
    currency: source.currency,
    labels: { ...defaultLabels, ...source.labels },
    groups: source.groups,
    tiles: source.tiles.map(
      (tile) =>
        ({
          ...tile,
          short: tile.short ?? tile.name,
          ...("price" in tile && { mortgage: tile.mortgage ?? Math.floor(tile.price / 2) }),
        }) as PublicTile,
    ),
    rules: { ...defaultRules, ...source.rules },
    tokens: source.tokens ?? "cast",
    theme: { palette: {}, lighting: "day", boardStyle: "classic", ...theme } as Edition["theme"],
    cards: source.cards,
  };
  const rev = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 12);
  return freeze(structuredClone({ ...content, rev, layers }));
}

// ---------- Laden (2.1) ----------

const standard = new URL("./editions/", import.meta.url);

// Liest alle Editionen, `classic` zuerst. Fehlerhafte Dateien werden mit Meldung ausgelassen, nur `classic` muss stimmen.
export function loadEditions(folder: URL = standard, warn: (text: string) => void = console.warn): Edition[] {
  const files = new Map<string, { file: string; data: Raw }>();
  const skip = (file: string, lines: string[]) =>
    warn(`Monopoly-Edition ${file} übersprungen:\n` + lines.map((line) => "  " + line).join("\n"));

  // Dateien ohne `.local` zuerst, sie gewinnen bei doppelter ID.
  const names = readdirSync(folder)
    .filter((file) => file.endsWith(".json"))
    .sort((a, b) => Number(a.endsWith(".local.json")) - Number(b.endsWith(".local.json")) || a.localeCompare(b));
  for (const file of names) {
    const id = file.replace(/(\.local)?\.json$/, "");
    try {
      const data: unknown = JSON.parse(readFileSync(new URL(encodeURIComponent(file), folder), "utf8").replace(/^\uFEFF/, ""));
      if (!isRaw(data)) throw Error("ist kein JSON-Objekt");
      if (!idPattern.test(id) || id === "local") throw Error(`„${id}“ ist als ID nicht erlaubt (a–z, 0–9 und -, nicht „local“)`);
      if (data.id !== id) throw Error(`id: muss „${id}“ heißen wie die Datei`);
      if (files.has(id)) throw Error(`id: „${id}“ gibt es schon in ${files.get(id)!.file}`);
      files.set(id, { file, data });
    } catch (error) {
      skip(file, [(error as Error).message]);
    }
  }

  // Von der eigenen Edition bis zur Wurzel.
  function lineage(id: string): Raw[] {
    const chain: Raw[] = [];
    const seen: string[] = [];
    for (let next: unknown = id; next !== undefined; ) {
      if (typeof next !== "string" || !files.has(next)) throw Error(`extends: „${String(next)}“ gibt es nicht`);
      if (seen.includes(next)) throw Error("extends: Kreis " + [...seen, next].join(" → "));
      if (seen.length === maxLayers) throw Error(`extends: höchstens ${maxLayers} Ebenen`);
      seen.push(next);
      const { data } = files.get(next)!;
      chain.push(data);
      next = data.extends;
    }
    return chain;
  }

  const editions: Edition[] = [];
  for (const [id, { file }] of files) {
    try {
      const chain = lineage(id);
      const merged = chain.reduceRight<Raw>((base, patch) => mergeEdition(base, patch), {});
      const problems = editionProblems(merged);
      const lines = (fatal: boolean) => problems.filter((p) => p.fatal === fatal).map((p) => `${p.path}: ${p.text}`);
      const hints = lines(false);
      if (hints.length) warn(`Monopoly-Edition ${file}, Hinweis: ` + hints.join("; "));
      if (lines(true).length) {
        skip(file, lines(true));
        continue;
      }
      const layers = chain.map((data) => ({
        id: data.id as string,
        board: raw(data.board) as SlotNames,
        models: raw(data.models) as SlotNames,
        audio: raw(data.audio) as SlotNames,
      }));
      editions.push(complete(merged, layers));
    } catch (error) {
      skip(file, [(error as Error).message]);
    }
  }
  if (!editions.some((edition) => edition.id === "classic")) throw Error("Monopoly: classic.json fehlt oder ist fehlerhaft");
  return editions.sort(
    (a, b) => Number(b.id === "classic") - Number(a.id === "classic") || a.title.localeCompare(b.title, "de"),
  );
}

// Beim Serverstart, damit ein kaputtes classic.json sofort auffällt.
let latest = loadEditions();

// Bei jeder neuen Partie frisch, ohne Neustart. Ist classic.json inzwischen kaputt, gilt weiter der letzte gute Stand.
export function currentEditions(): readonly Edition[] {
  try {
    latest = loadEditions();
  } catch (error) {
    console.warn((error as Error).message);
  }
  return latest;
}
