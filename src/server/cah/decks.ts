import { existsSync, readdirSync, readFileSync } from "node:fs";
import { gaps, langs, type CahBlack, type CahCard, type CahLang } from "../../shared/cah.ts";
import { cryptoRng, shuffle } from "../tavern/rng.ts";

export type Deck = {
  id: string;
  lang?: CahLang;
  title: string;
  note: string;
  black: CahBlack[];
  white: CahCard[];
};

export const defaultDecks: Record<CahLang, readonly string[]> = {
  de: ["bissig", "eskalation"],
  en: ["en-biting", "en-unhinged"],
};

// Ein Pack ohne Sprache (z. B. custom.local.json) steht in beiden Sprachen bereit.
export const packMatchesLang = (deck: Deck, lang: CahLang) =>
  !deck.lang || deck.lang === lang;

// Prüft ein einzelnes Deck. Leere Liste = in Ordnung.
export function deckProblems(deck: Deck): string[] {
  const problems: string[] = [];
  if (deck.lang !== undefined && !langs.includes(deck.lang))
    problems.push(deck.id + ": unbekannte Sprache");
  const ids = new Set<string>();
  const texts = new Set<string>();
  for (const card of [...deck.black, ...deck.white]) {
    const text = card.text.normalize("NFC").replace(/\s+/g, " ").trim();
    const key = text.toLowerCase();
    if (text !== card.text || !text) problems.push(card.id + ": unsaubere Leerzeichen");
    if (!card.id.startsWith(deck.id + "-")) problems.push(card.id + ": ID passt nicht zum Deck");
    if (ids.has(card.id)) problems.push(card.id + ": ID doppelt");
    if (texts.has(key)) problems.push(card.id + ": Text doppelt");
    ids.add(card.id);
    texts.add(key);
  }
  for (const card of deck.black) {
    if ((card.pick !== 1 && card.pick !== 2) || gaps(card.text) !== card.pick)
      problems.push(card.id + ": Lücken passen nicht zu pick");
    if (/___(?![.,:;!?])/.test(card.text))
      problems.push(card.id + ": nach der Lücke fehlt ein Satzzeichen");
    if (card.text.length > 140) problems.push(card.id + ": zu lang");
  }
  for (const card of deck.white) {
    if (gaps(card.text) || /[.!?]$/.test(card.text) || card.text.length > 60)
      problems.push(card.id + ": keine gültige Antwortkarte");
  }
  return problems;
}

// Mitgelieferte Decks werden einmal beim Serverstart gelesen; ein kaputtes Deck fällt damit sofort auf.
// Ohne "lang" im JSON gelten mitgelieferte Decks als deutsch ("de").
function load(): Deck[] {
  const folder = new URL("./decks/", import.meta.url);
  return readdirSync(folder)
    .filter((file) => file.endsWith(".json") && !file.endsWith(".local.json"))
    .sort()
    .map((file) => {
      const deck = JSON.parse(readFileSync(new URL(file, folder), "utf8")) as Deck;
      const problems = deckProblems(deck);
      if (problems.length) throw Error("Deck " + file + ": " + problems.join("; "));
      return { ...deck, lang: deck.lang ?? "de" };
    });
}
export const decks = load();

// Eigenes Deck: wird bei jedem neuen Spiel frisch gelesen. Fehlerhaft heißt: mit Meldung auslassen.
// Optionales "lang": "de" | "en" begrenzt es auf eine Sprache; weggelassen erscheint es in beiden.
export function loadCustom(): Deck | undefined {
  const file = new URL("./decks/custom.local.json", import.meta.url);
  if (!existsSync(file)) return;
  try {
    const deck = JSON.parse(readFileSync(file, "utf8")) as Deck;
    const problems =
      deck.id === "custom" && Array.isArray(deck.black) && Array.isArray(deck.white)
        ? deckProblems(deck)
        : ['"id" muss "custom" sein, "black" und "white" müssen Listen sein'];
    if (problems.length) throw Error(problems.join("; "));
    return {
      ...deck,
      title: String(deck.title || (deck.lang === "en" ? "Custom Deck" : "Eigenes Deck")),
      note: String(deck.note ?? ""),
    };
  } catch (error) {
    console.warn("Eigenes Deck custom.local.json wird ausgelassen:", (error as Error).message);
  }
}

// Nachziehstapel mit Ablage: Ist er leer, wird die Ablage neu gemischt.
export class Pile<T> {
  private draw: T[];
  private readonly used: T[] = [];
  constructor(cards: readonly T[]) {
    this.draw = shuffle(cryptoRng, cards);
  }
  take(): T | undefined {
    if (!this.draw.length) this.draw = shuffle(cryptoRng, this.used.splice(0));
    return this.draw.pop();
  }
  discard(...cards: T[]) {
    this.used.push(...cards);
  }
}
