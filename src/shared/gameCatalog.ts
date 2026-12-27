import type { ClientEvents } from "./protocol.ts";

// Zentraler Spielkatalog für die Host-Spielübersicht und die Musik-Zuordnung.
// Alle hier aufgeführten Spieltypen entsprechen genau den `kind`-Werten aus `protocol.ts`.
export type GameKind = Exclude<
  NonNullable<Parameters<ClientEvents["start"]>[1]>,
  "lobby"
>;

export type GameCategoryId = "minigames" | "tabletop" | "creative" | "quiz" | "asymmetric";
export type GameSubcategoryId = "mario-party";

export type GameCategory = {
  id: GameCategoryId;
  label: string;
  description: string;
  // Unterkategorie: Ihre Spiele stehen in der Übersicht oben, die übrigen darunter unter `rest`.
  sub?: { id: GameSubcategoryId; label: string; rest: string };
};

// Die Reihenfolge hier ist die Reihenfolge in der Übersicht.
export const gameCategories: readonly GameCategory[] = [
  {
    id: "minigames",
    label: "Minispiele",
    description: "Kurze Runden für zwischendurch",
    sub: { id: "mario-party", label: "Mario Party Minispiele", rest: "Weitere Minispiele" },
  },
  {
    id: "tabletop",
    label: "Brett- & Kartenspiele",
    description: "Würfeln, ziehen und am Tisch bluffen",
  },
  {
    id: "creative",
    label: "Party & Kreativ",
    description: "Zeichnen, reden und gemeinsam lachen",
  },
  {
    id: "quiz",
    label: "Quiz & Schätzen",
    description: "Wissen, Augenmaß und ein gutes Gespür",
  },
  {
    id: "asymmetric",
    label: "1 gegen alle",
    description: "Verstecken, jagen und gemeinsam einkreisen",
  },
] as const;

export type GameMeta = {
  kind: GameKind;
  title: string;
  summary: string;
  category: GameCategoryId;
  sub?: GameSubcategoryId;
  minPlayers: number;
  maxPlayers: number;
  // Weitere verbundene Personen schauen bei vollen Runden automatisch zu.
  supportsSpectators?: boolean;
  playersLabel: string;
  duration: string;
  tags: readonly string[];
  accent: string;
};

export const gameCatalog: readonly GameMeta[] = [
  {
    kind: "flags",
    title: "Shy Guy Says",
    summary: "Rot oder blau? Hebe dieselbe Flagge wie der Ansager, und zwar schnell",
    category: "minigames",
    sub: "mario-party",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–5 Min.",
    tags: ["2D", "Tempo", "Finten"],
    accent: "#ff7a6b",
  },
  {
    kind: "ice",
    title: "Bumper Balls",
    summary: "3D · Rammen und schlittern: Wer zuletzt auf der Scholle steht, gewinnt",
    category: "minigames",
    sub: "mario-party",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "ca. 1 Min.",
    tags: ["3D", "Tempo", "Rammen"],
    accent: "#7fd4ff",
  },
  {
    kind: "blast",
    title: "Bowser's Big Blast",
    summary: "Reihum einen Zünder drücken: Genau einer ist scharf, wer übrig bleibt, gewinnt",
    category: "minigames",
    sub: "mario-party",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–7 Min.",
    tags: ["2D", "Nerven", "Glück"],
    accent: "#ff5a36",
  },
  {
    kind: "lookaway",
    title: "Look Away",
    summary: "Geheim eine Richtung wählen: Wer bei „3!“ dahin schaut wie der Ansager, ist raus",
    category: "minigames",
    sub: "mario-party",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–4 Min.",
    tags: ["2D", "Bluff", "Tempo"],
    accent: "#f58bd0",
  },
  {
    kind: "balloon",
    title: "Balloon Burst",
    summary: "Pumpen, so lange ihr euch traut: Wer am knappsten vor dem Knall loslässt, gewinnt",
    category: "minigames",
    sub: "mario-party",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–2 Min.",
    tags: ["2D", "Nervenkitzel", "Ein Finger"],
    accent: "#ff6b81",
  },
  {
    kind: "stopwatch",
    title: "Blinde Stoppuhr",
    summary: "Nach zwei Sekunden verschwindet die Uhr: im Kopf weiterzählen und genau stoppen",
    category: "minigames",
    sub: "mario-party",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–2 Min.",
    tags: ["2D", "Timing", "Kopfzählen"],
    accent: "#e5c07b",
  },
  {
    kind: "slice",
    title: "Perfect Slice",
    summary: "Ein Fingerstrich, zwei gleiche Hälften: Wer trifft die Mitte am genauesten?",
    category: "minigames",
    sub: "mario-party",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "ca. 1 Min.",
    tags: ["2D", "Schneiden", "Ein Strich"],
    accent: "#ffc46b",
  },
  {
    kind: "potato",
    title: "Heiße Kartoffel",
    summary: "3D · Aufgabe am Handy lösen und schnell weiterwerfen, bevor es knallt",
    category: "minigames",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–4 Min.",
    tags: ["3D", "Tempo", "Minispiele"],
    accent: "#ff8a4c",
  },
  {
    kind: "eyes",
    title: "Augen auf!",
    summary: "3D · Kurz hinschauen, alles merken und danach die Frage dazu beantworten",
    category: "minigames",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–3 Min.",
    tags: ["3D", "Beobachten", "Tempo"],
    accent: "#ff9f8a",
  },
  {
    kind: "pinpoint",
    title: "Punktlandung",
    summary: "Bremsen, einschenken, loslassen: Mit einem Finger so genau wie möglich",
    category: "minigames",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–2 Min.",
    tags: ["2D", "Timing", "Ein Finger"],
    accent: "#ffa94d",
  },
  {
    kind: "duel",
    title: "Reaktionsduell",
    summary: "Eine schnelle Runde · Erst bei „JETZT“ auf den Buzzer drücken",
    category: "minigames",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "unter 1 Min.",
    tags: ["Tempo", "Buzzer"],
    accent: "#ffcb54",
  },
  {
    kind: "tavern",
    title: "Lügen",
    summary: "Liar's Deck, Liar's Dice & Liar's Poker am schummrigen Tisch",
    category: "tabletop",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    playersLabel: "2–6 am Tisch",
    duration: "5–10 Min.",
    tags: ["3D", "Bluff", "Tischspiel"],
    accent: "#ffd58a",
  },
  {
    kind: "monopoly",
    title: "Monopoly",
    summary: "3D · Straßen kaufen, Miete kassieren und die anderen in die Pleite treiben",
    category: "tabletop",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    playersLabel: "2–6 aktiv",
    duration: "30–90 Min.",
    tags: ["3D", "Brettspiel", "Handel"],
    accent: "#f0b13c",
  },
  {
    kind: "casino",
    title: "Casino",
    summary: "3D · Offener Casino-Abend auf Kredit, am Ende zählt der Kassensturz",
    category: "tabletop",
    minPlayers: 1,
    maxPlayers: 8,
    playersLabel: "1–8 Personen",
    duration: "Offen",
    tags: ["3D", "Tischspiel", "Solo"],
    accent: "#d9b25f",
  },
  {
    kind: "uno",
    title: "UNO",
    summary: "3D · Karten loswerden, UNO rufen und Vergessliche erwischen",
    category: "tabletop",
    minPlayers: 2,
    maxPlayers: 8,
    supportsSpectators: true,
    playersLabel: "2–8 Personen",
    duration: "3–10 Min.",
    tags: ["3D", "Karten", "Chaos"],
    accent: "#ff7a5c",
  },
  {
    kind: "kniffel",
    title: "Kniffel",
    summary: "3D · Klau-Kniffel auf einem gemeinsamen Block oder Klassik",
    category: "tabletop",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    playersLabel: "2–6 am Tisch",
    duration: "5–8 Min.",
    tags: ["3D", "Würfel", "Tischspiel"],
    accent: "#9fd08a",
  },
  {
    kind: "party",
    title: "Mario Party",
    summary: "Brettspiel auf Sonnen-Insel, Vulkan-Gipfel oder im Schatz-Hafen · Münzen sammeln, klauen und duellieren, Leuchtperlen kaufen, Türme erobern",
    category: "tabletop",
    minPlayers: 2,
    maxPlayers: 4,
    supportsSpectators: true,
    playersLabel: "2–4 aktiv",
    duration: "ca. 5–15 Min.",
    tags: ["3D", "Brettspiel"],
    accent: "#4fd0c8",
  },
  {
    kind: "cah",
    title: "Cards Against Humanity",
    summary: "Ab 18 · Bitterböse Antwortkarten, ein Zar und keine Gnade",
    category: "creative",
    minPlayers: 3,
    maxPlayers: 8,
    playersLabel: "3–8 Personen",
    duration: "15–30 Min.",
    tags: ["Karten", "Ab 18"],
    accent: "#e8c36a",
  },
  {
    kind: "draw",
    title: "Drawful",
    summary: "Absurdes am Handy zeichnen, falsche Titel erfinden, das Original entlarven",
    category: "creative",
    minPlayers: 3,
    maxPlayers: 8,
    playersLabel: "3–8 Personen",
    duration: "5–15 Min.",
    tags: ["2D", "Zeichnen", "Bluff"],
    accent: "#f2b880",
  },
  {
    kind: "scribble",
    title: "skribbl.io",
    summary: "Eine Person zeichnet live, alle anderen tippen um die Wette die Lösung",
    category: "creative",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "3–13 Min.",
    tags: ["2D", "Zeichnen", "Raten"],
    accent: "#8ec5ff",
  },
  {
    kind: "bomb",
    title: "Keep Talking and Nobody Explodes",
    summary: "Koop · Regeln am TV, Module und Plaketten auf den Handys",
    category: "creative",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "2–4 Min.",
    tags: ["3D", "Koop", "Reden"],
    accent: "#ffb6a6",
  },
  {
    kind: "quiz",
    title: "Quizduell",
    summary: "Kategorien wählen · 5 Fragen, je 15 Sekunden im TV-Studio",
    category: "quiz",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "2–3 Min.",
    tags: ["3D-Studio", "Wissen"],
    accent: "#c9b8ff",
  },
  {
    kind: "estimate",
    title: "Schätzspiel",
    summary: "Wer mit seinem Tipp am nächsten an der Lösung liegt, punktet",
    category: "quiz",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "2–3 Min.",
    tags: ["Show", "Zahlen"],
    accent: "#72ecc2",
  },
  {
    kind: "scale-guess",
    title: "Augenmaß",
    summary: "Ein Objekt am Handy auf seine echte Größe ziehen · auch allein spielbar",
    category: "quiz",
    minPlayers: 1,
    maxPlayers: 8,
    playersLabel: "1–8 Personen",
    duration: "ca. 1 Min.",
    tags: ["2D", "Schätzen", "Solo"],
    accent: "#e8dcc0",
  },
  {
    kind: "hunt",
    title: "Mario Chase",
    summary: "3D-Split-Screen · Eine Person läuft davon, alle anderen jagen sie",
    category: "asymmetric",
    minPlayers: 2,
    maxPlayers: 5,
    supportsSpectators: true,
    playersLabel: "2–5 aktiv",
    duration: "ca. 3 Min.",
    tags: ["3D", "Split-Screen", "Jagd"],
    accent: "#ffcb54",
  },
  {
    kind: "heist",
    title: "Museums-Einbruch",
    summary: "3D · Ein Dieb schleicht an Kameras, Lasern und Wachen vorbei",
    category: "asymmetric",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    playersLabel: "2–6 aktiv",
    duration: "3–4 Min.",
    tags: ["3D", "Stealth", "Team"],
    accent: "#9ee8ff",
  },
  {
    kind: "ghost-mansion",
    title: "Luigi's Ghost Mansion",
    summary: "3D · Unsichtbarer Geist gegen Geisterjäger mit Taschenlampen",
    category: "asymmetric",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    playersLabel: "2–6 aktiv",
    duration: "3–4 Min.",
    tags: ["3D", "Spuk", "Lichtkegel"],
    accent: "#c9b8ff",
  },
] as const;

export const allGameKinds: readonly GameKind[] = [
  "hunt",
  "quiz",
  "estimate",
  "duel",
  "bomb",
  "tavern",
  "heist",
  "ghost-mansion",
  "cah",
  "kniffel",
  "scale-guess",
  "casino",
  "draw",
  "scribble",
  "ice",
  "eyes",
  "potato",
  "pinpoint",
  "stopwatch",
  "blast",
  "slice",
  "monopoly",
  "uno",
  "flags",
  "lookaway",
  "balloon",
  "party",
] as const;

export function canStartGame(game: GameMeta, onlineCount: number): boolean {
  return onlineCount >= game.minPlayers;
}

export type PlayerFit = "ready" | "spectators" | "need-more";

export function playerFit(game: GameMeta, onlineCount: number): PlayerFit {
  if (onlineCount < game.minPlayers) return "need-more";
  if (onlineCount > game.maxPlayers && game.supportsSpectators) {
    return "spectators";
  }
  return "ready";
}

export function gamesByCategory(category: GameCategoryId): GameMeta[] {
  return gameCatalog.filter((game) => game.category === category);
}

export function filterGames({
  category = "all",
  onlyPlayable = false,
  onlineCount = 0,
}: {
  category?: GameCategoryId | "all";
  onlyPlayable?: boolean;
  onlineCount?: number;
}): GameMeta[] {
  return gameCatalog.filter((game) => {
    if (category !== "all" && game.category !== category) return false;
    if (onlyPlayable && !canStartGame(game, onlineCount)) return false;
    return true;
  });
}

export function pickRandomPlayable(
  onlineCount: number,
  random: () => number = Math.random,
): GameMeta | undefined {
  const playable = gameCatalog.filter((game) => canStartGame(game, onlineCount));
  if (!playable.length) return undefined;
  const index = Math.min(
    playable.length - 1,
    Math.max(0, Math.floor(random() * playable.length)),
  );
  return playable[index];
}
