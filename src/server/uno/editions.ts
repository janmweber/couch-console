// UNO-Editionen: JSON-Dateien finden, über „extends“ zusammenführen und prüfen (Spec 1). Die Engine arbeitet nur mit dem
// fertigen, eingefrorenen `Edition`-Objekt.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import {
  audioSlots,
  colorIds,
  defaultLabels,
  effect,
  maxPlayers,
  modelSlots,
  paletteKeys,
  standardCards,
  tableSlots,
  type Effect,
  type Labels,
  type Mode,
  type PublicCard,
  type PublicEdition,
  type Rules,
} from "../../shared/uno.ts";

type Raw = Record<string, unknown>;
type SlotNames = Partial<Record<string, string | null>>;
// Eine Ebene der Vererbung, die eigene Edition zuerst. `assets.ts` sucht Dateien in dieser Reihenfolge.
export type Layer = { id: string; table: SlotNames; models: SlotNames; audio: SlotNames };
export type Edition = PublicEdition & { layers: Layer[] };
export type Problem = { path: string; text: string; fatal: boolean };

const base: Omit<Rules, "stacking" | "jumpIn" | "sevenSwap" | "zeroRotate"> = {
  drawUntilPlayable: false,
  unoPenalty: 2,
  startingHand: 7,
};
export const defaultRules: Record<Mode, Rules> = {
  chaos: { stacking: true, jumpIn: true, sevenSwap: true, zeroRotate: true, ...base },
  classic: { stacking: false, jumpIn: false, sevenSwap: false, zeroRotate: false, ...base },
};

const maxLayers = 4;
const maxDeck = 240;
const spareCards = 20; // so viele bleiben nach dem Austeilen an acht Personen mindestens übrig
const minPlain = 10;
const idPattern = /^[a-z0-9][a-z0-9-]{0,31}$/;
const plainFile = /^[^/\\:*?"<>|]+$/;
const defaultSymbols = { red: "▲", yellow: "●", green: "■", blue: "◆" };
const isRaw = (value: unknown): value is Raw => !!value && typeof value === "object" && !Array.isArray(value);
const raw = (value: unknown): Raw => (isRaw(value) ? value : {});
const has = <T extends object>(table: T, key: unknown): key is keyof T => typeof key === "string" && Object.hasOwn(table, key);
const isStandard = (id: string) => (standardCards as readonly string[]).includes(id);

// Objekte feldweise, Listen und Einzelwerte ersetzen, null entfernt.
function merge(old: unknown, patch: unknown): unknown {
  if (!isRaw(patch)) return patch;
  const out: Raw = { ...raw(old) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete out[key];
    else out[key] = merge(out[key], value);
  }
  return out;
}

// ---------- Prüfen (1.4) ----------

const effectKeys: Record<Effect["type"], readonly string[]> = {
  draw: ["amount"],
  skip: ["count"],
  reverse: [],
  wild: [],
  swapHand: [],
  rotateHands: [],
  discardColor: [],
  targetDraw: ["amount"],
};
// Schon prüfbar, aber noch ohne Wirkung im Spiel. Meilenstein 2 leert diese Listen.
const dormantEffects: ReadonlySet<string> = new Set(["swapHand", "rotateHands", "discardColor", "targetDraw"]);
const dormantRules = ["stacking", "jumpIn", "sevenSwap", "zeroRotate"] as const;

function mergedRules(rules: unknown, mode: Mode): Rules {
  const { classic, chaos, ...shared } = raw(rules);
  return { ...defaultRules[mode], ...shared, ...raw(mode === "classic" ? classic : chaos) };
}

// Prüft eine zusammengeführte Edition, ohne Dateizugriff. Nur `fatal` macht sie unbrauchbar.
export function editionProblems(edition: unknown): Problem[] {
  const problems: Problem[] = [];
  const bad = (path: string, text: string): undefined => {
    problems.push({ path, text, fatal: true });
  };
  const hint = (path: string, text: string) => void problems.push({ path, text, fatal: false });
  if (!isRaw(edition)) return [{ path: "", text: "ist kein JSON-Objekt", fatal: true }];

  // Objekt mit bekannten Schlüsseln; Unbekanntes ist nur ein Hinweis, meist ein Tippfehler.
  function object(path: string, value: unknown, known: readonly string[]): Raw | undefined {
    if (!isRaw(value)) return bad(path, value === undefined ? "fehlt" : "muss ein Objekt sein");
    for (const key of Object.keys(value))
      if (!known.includes(key)) hint((path && path + ".") + key, "ist unbekannt und wird ignoriert");
    return value;
  }
  function text(path: string, value: unknown, max: number) {
    if (typeof value !== "string" || !value.trim()) bad(path, value === undefined ? "fehlt" : "muss ein Text sein");
    else if (value.length > max) bad(path, `ist zu lang (${value.length} Zeichen, höchstens ${max})`);
  }
  function whole(path: string, value: unknown, min: number, max: number): value is number {
    if (typeof value === "number" && Number.isInteger(value) && value >= min && value <= max) return true;
    bad(path, value === undefined ? "fehlt" : `muss eine ganze Zahl von ${min} bis ${max} sein`);
    return false;
  }
  function hex(path: string, value: unknown): value is string {
    if (typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)) return true;
    bad(path, value === undefined ? "fehlt" : "muss eine Farbe wie #e5383b sein");
    return false;
  }
  function oneOf(path: string, value: unknown, options: readonly unknown[]) {
    if (!options.includes(value)) bad(path, "erlaubt sind " + options.join(", "));
  }
  function slots(path: string, value: unknown, known: readonly string[], endings: RegExp) {
    if (value === undefined) return;
    for (const [slot, file] of Object.entries(object(path, value, known) ?? {}))
      if (typeof file !== "string" || !plainFile.test(file) || !endings.test(file))
        bad(path + "." + slot, "muss ein Dateiname ohne Pfad mit passender Endung sein");
  }
  const images = /\.(png|webp|jpg)$/i;
  const models = /\.(glb|gltf)$/i;

  object("", edition, [
    "id", "extends", "name", "subtitle", "labels", "colors", "cards", "customCards", "rules", "tokens", "table", "models", "audio", "theme",
  ]);
  text("name", edition.name, 24);
  if (edition.subtitle !== undefined && edition.subtitle !== "") text("subtitle", edition.subtitle, 60);
  if (edition.labels !== undefined)
    for (const [key, value] of Object.entries(object("labels", edition.labels, Object.keys(defaultLabels)) ?? {}))
      if (has(defaultLabels, key)) text("labels." + key, value, 16);

  // Farben
  const colors = object("colors", edition.colors, colorIds);
  if (colors) {
    const seen: { id: string; rgb: number[] }[] = [];
    for (const id of colorIds) {
      const color = object("colors." + id, colors[id], ["name", "hex", "symbol"]);
      if (!color) continue;
      text(`colors.${id}.name`, color.name, 16);
      if (color.symbol !== undefined) text(`colors.${id}.symbol`, color.symbol, 8);
      if (!hex(`colors.${id}.hex`, color.hex)) continue;
      const value = color.hex;
      const rgb = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
      const twin = seen.find((other) => Math.hypot(...rgb.map((v, i) => v - other.rgb[i])) < 70);
      if (twin) hint(`colors.${id}.hex`, `ist kaum von ${twin.id} zu unterscheiden`);
      seen.push({ id, rgb });
    }
  }

  // Karten
  let total = 0;
  let plain = 0;
  function card(path: string, value: unknown) {
    const c = object(path, value, ["name", "symbol", "color", "count", "effects", "points", "flavorText"]);
    if (!c) return;
    if (c.name !== undefined) text(path + ".name", c.name, 20);
    if (c.symbol !== undefined) text(path + ".symbol", c.symbol, 8);
    if (c.flavorText !== undefined) text(path + ".flavorText", c.flavorText, 60);
    if (c.points !== undefined) whole(path + ".points", c.points, 0, 99);
    if (c.color !== undefined) oneOf(path + ".color", c.color, ["each", "wild", ...colorIds]);
    const wild = c.color === "wild";
    const effects: unknown[] = Array.isArray(c.effects) ? c.effects : [];
    if (whole(path + ".count", c.count, 0, 20)) {
      const copies = c.count * (c.color === undefined || c.color === "each" ? colorIds.length : 1);
      total += copies;
      if (!wild && !effects.length) plain += copies;
    }
    if (c.effects !== undefined && !Array.isArray(c.effects)) return bad(path + ".effects", "muss eine Liste sein");
    if (effects.length > 3) bad(path + ".effects", "erlaubt höchstens drei Effekte");
    const types = effects.map((e) => raw(e).type);
    effects.forEach((entry, i) => {
      const at = `${path}.effects.${i}`;
      const { type } = raw(entry);
      if (!has(effectKeys, type)) return bad(at + ".type", type === undefined ? "fehlt" : "ist kein bekannter Effekt");
      const e = object(at, entry, ["type", ...effectKeys[type]])!;
      if (types.indexOf(type) !== i) bad(at + ".type", `${type} darf nur einmal vorkommen`);
      if (type === "draw" || type === "targetDraw") whole(at + ".amount", e.amount, 1, 10);
      if (type === "skip" && e.count !== undefined) whole(at + ".count", e.count, 1, 3);
      if (type === "discardColor" && wild) bad(at + ".type", "discardColor geht nicht mit color „wild“");
      if (dormantEffects.has(type)) hint(at + ".type", `${type} wirkt in dieser Version noch nicht`);
    });
    if (wild !== types.includes("wild"))
      bad(path + ".effects", wild ? "braucht bei color „wild“ den Effekt wild" : "der Effekt wild braucht color „wild“");
    if (types.includes("swapHand") && types.includes("rotateHands"))
      bad(path + ".effects", "swapHand und rotateHands schließen sich aus");
  }
  if (!isRaw(edition.cards)) bad("cards", edition.cards === undefined ? "fehlt" : "muss ein Objekt sein");
  else
    for (const [id, value] of Object.entries(edition.cards))
      if (isStandard(id)) card("cards." + id, value);
      else bad("cards." + id, "ist keine Standardkarte, eigene Karten gehören nach customCards");
  if (edition.customCards !== undefined) {
    if (!isRaw(edition.customCards)) bad("customCards", "muss ein Objekt sein");
    else
      for (const [id, value] of Object.entries(edition.customCards))
        if (!idPattern.test(id) || id === "back") bad("customCards." + id, "ist als ID nicht erlaubt (a–z, 0–9 und -, nicht „back“)");
        else if (isStandard(id)) bad("customCards." + id, "ist eine Standardkarte und gehört nach cards");
        else card("customCards." + id, value);
  }

  // Regeln
  if (edition.rules !== undefined) {
    const names = Object.keys(defaultRules.classic);
    const check = (path: string, rules: Raw | undefined) => {
      for (const [key, value] of Object.entries(rules ?? {}))
        if (key === "unoPenalty") whole(`${path}.${key}`, value, 0, 10);
        else if (key === "startingHand") whole(`${path}.${key}`, value, 3, 10);
        else if (names.includes(key) && typeof value !== "boolean") bad(`${path}.${key}`, "muss true oder false sein");
    };
    const rules = object("rules", edition.rules, [...names, "classic", "chaos"]);
    check("rules", rules);
    for (const mode of ["classic", "chaos"] as const)
      if (rules?.[mode] !== undefined) check("rules." + mode, object("rules." + mode, rules[mode], names));
    const classic = mergedRules(rules, "classic");
    for (const key of dormantRules) if (classic[key]) hint("rules." + key, "wirkt in dieser Version noch nicht");
  }
  const hand = Math.max(...(["classic", "chaos"] as const).map((mode) => Number(mergedRules(edition.rules, mode).startingHand) || 0));
  const least = maxPlayers * hand + spareCards;
  if (total > maxDeck) bad("cards", `zusammen höchstens ${maxDeck} Karten, gefunden ${total}`);
  if (total < least) bad("cards", `zusammen mindestens ${least} Karten, gefunden ${total}`);
  if (plain < minPlain) bad("cards", `braucht mindestens ${minPlain} farbige Karten ohne Effekt, gefunden ${plain}`);

  // Figuren, Dateien, Theme
  if (edition.tokens !== undefined && edition.tokens !== "cast") {
    const setup = object("tokens", edition.tokens, ["assign", "list"]);
    if (setup?.assign !== undefined) oneOf("tokens.assign", setup.assign, ["choose", "seat"]);
    if (setup && (!Array.isArray(setup.list) || !setup.list.length || setup.list.length > 24))
      bad("tokens.list", "braucht 1 bis 24 Figuren");
    else if (setup) {
      const ids = new Set<unknown>();
      (setup.list as unknown[]).forEach((entry, i) => {
        const path = "tokens.list." + i;
        const { type } = raw(entry);
        const extra = type === "glb" ? ["file", "height", "yaw", "icon"] : type === "standee" ? ["file", "height"] : [];
        const token = object(path, entry, ["id", "name", "type", ...extra]);
        if (!token) return;
        oneOf(path + ".type", type, ["cast", "glb", "standee"]);
        text(path + ".id", token.id, 32);
        if (ids.has(token.id)) bad(path + ".id", "gibt es doppelt");
        ids.add(token.id);
        text(path + ".name", token.name, 24);
        if (type !== "glb" && type !== "standee") return;
        const { file, height } = token;
        if (typeof file !== "string" || !plainFile.test(file) || !(type === "glb" ? models : images).test(file))
          bad(path + ".file", "muss ein Dateiname ohne Pfad mit passender Endung sein");
        if (height !== undefined && !(typeof height === "number" && height >= 0.5 && height <= 1.5))
          bad(path + ".height", "muss zwischen 0.5 und 1.5 liegen");
        if (token.yaw !== undefined && !Number.isFinite(token.yaw)) bad(path + ".yaw", "muss eine Zahl sein");
        if (token.icon !== undefined) text(path + ".icon", token.icon, 8);
      });
    }
  }
  slots("table", edition.table, tableSlots, images);
  slots("models", edition.models, modelSlots, models);
  slots("audio", edition.audio, audioSlots, /\.(mp3|ogg|wav)$/i);
  if (edition.theme !== undefined) {
    const theme = object("theme", edition.theme, ["plugin", "palette", "lighting", "tableStyle"]) ?? {};
    if (theme.plugin !== undefined && !(typeof theme.plugin === "string" && idPattern.test(theme.plugin)))
      bad("theme.plugin", "muss der Name einer Theme-Datei sein");
    if (theme.palette !== undefined)
      for (const [key, value] of Object.entries(object("theme.palette", theme.palette, paletteKeys) ?? {}))
        hex("theme.palette." + key, value);
    if (theme.lighting !== undefined) oneOf("theme.lighting", theme.lighting, ["day", "sunset", "night"]);
    if (theme.tableStyle !== undefined) oneOf("theme.tableStyle", theme.tableStyle, ["felt", "wood", "dark"]);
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

function completeCard(id: string, source: Partial<PublicCard>, labels: Labels): PublicCard {
  const card: PublicCard = {
    ...source,
    id,
    name: source.name ?? id,
    color: source.color ?? "each",
    count: source.count ?? 0,
    effects: source.effects ?? [],
    points: 0,
    ...(!isStandard(id) && { custom: true as const }),
  };
  const drawn = effect(card, "draw") ?? effect(card, "targetDraw");
  card.symbol ??= /^\d$/.test(id) ? id : drawn ? "+" + drawn.amount : undefined;
  card.name = source.name ?? (id === "skip" || id === "reverse" || id === "wild" ? labels[id] : (card.symbol ?? id));
  const digits = card.symbol && /^\d{1,2}$/.test(card.symbol) ? Number(card.symbol) : 0;
  card.points = source.points ?? (card.color === "wild" ? 50 : card.effects.length ? 20 : digits);
  return card;
}

// Nur für geprüfte Daten: Vorgaben einsetzen, Lücken schließen, einfrieren.
function complete(merged: Raw, layers: Layer[]): Edition {
  const source = merged as unknown as Omit<PublicEdition, "cards"> & Record<"cards" | "customCards", Record<string, Partial<PublicCard>>>;
  const labels: Labels = { ...defaultLabels, ...source.labels };
  const content: Omit<PublicEdition, "rev"> = {
    id: source.id,
    name: source.name,
    subtitle: source.subtitle ?? "",
    labels,
    colors: Object.fromEntries(
      colorIds.map((id) => [id, { ...source.colors[id], symbol: source.colors[id].symbol ?? defaultSymbols[id] }]),
    ) as PublicEdition["colors"],
    cards: Object.fromEntries(
      Object.entries({ ...source.cards, ...source.customCards }).map(([id, card]) => [id, completeCard(id, card, labels)]),
    ),
    rules: { classic: mergedRules(merged.rules, "classic"), chaos: mergedRules(merged.rules, "chaos") },
    tokens: source.tokens ?? "cast",
    theme: { palette: {}, lighting: "day", tableStyle: "felt", ...raw(merged.theme) },
  };
  const rev = createHash("sha256").update(JSON.stringify(content)).digest("hex").slice(0, 12);
  return freeze(structuredClone({ ...content, rev, layers }));
}

// ---------- Laden (1.1) ----------

const standard = new URL("./editions/", import.meta.url);

// Liest alle Editionen, `classic` zuerst. Fehlerhafte Dateien werden mit Meldung ausgelassen, nur `classic` muss stimmen.
export function loadEditions(folder: URL = standard, warn: (text: string) => void = console.warn): Edition[] {
  const files = new Map<string, { file: string; data: Raw }>();
  const skip = (file: string, lines: string[]) =>
    warn(`UNO-Edition ${file} übersprungen:\n` + lines.map((line) => "  " + line).join("\n"));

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
      const merged = raw(chain.reduceRight<unknown>((old, { extends: _, ...patch }) => merge(old, patch), {}));
      const problems = editionProblems(merged);
      const lines = (fatal: boolean) => problems.filter((p) => p.fatal === fatal).map((p) => `${p.path}: ${p.text}`);
      const hints = lines(false);
      if (hints.length) warn(`UNO-Edition ${file}, Hinweis: ` + hints.join("; "));
      if (lines(true).length) {
        skip(file, lines(true));
        continue;
      }
      const layers = chain.map((data) => ({
        id: data.id as string,
        table: raw(data.table) as SlotNames,
        models: raw(data.models) as SlotNames,
        audio: raw(data.audio) as SlotNames,
      }));
      editions.push(complete(merged, layers));
    } catch (error) {
      skip(file, [(error as Error).message]);
    }
  }
  if (!editions.some((edition) => edition.id === "classic")) throw Error("UNO: classic.json fehlt oder ist fehlerhaft");
  return editions.sort(
    (a, b) => Number(b.id === "classic") - Number(a.id === "classic") || a.name.localeCompare(b.name, "de"),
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
