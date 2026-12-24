import type { ClientEvents } from "./protocol.ts";

// Zentraler Spielkatalog für die Host-Spielübersicht und die Musik-Zuordnung.
// Alle hier aufgeführten Spieltypen entsprechen genau den `kind`-Werten aus `protocol.ts`.
export type GameKind = Exclude<
  NonNullable<Parameters<ClientEvents["start"]>[1]>,
  "lobby"
>;

export type GameCategoryId = "asymmetric" | "coop-bluff" | "show" | "solo";

export type GameCategory = {
  id: GameCategoryId;
  label: string;
  description: string;
};

export const gameCategories: readonly GameCategory[] = [
  {
    id: "asymmetric",
    label: "1 gegen alle (3D)",
    description: "Verstecken, jagen und gemeinsam einkreisen",
  },
  {
    id: "coop-bluff",
    label: "Koop & Bluff (3D)",
    description: "Zusammen entschärfen oder am Tisch täuschen",
  },
  {
    id: "show",
    label: "Show & Tempo",
    description: "Wissen, Schätzen und schnelle Reflexe",
  },
  {
    id: "solo",
    label: "Solo",
    description: "Klassisches Jump-’n’-Run für eine Person",
  },
] as const;

export type GameMeta = {
  kind: GameKind;
  title: string;
  summary: string;
  category: GameCategoryId;
  minPlayers: number;
  maxPlayers: number;
  // Wenn gesetzt, lässt der Server das Spiel nur bei exakt dieser Spielerzahl starten.
  exactPlayers?: number;
  // Weitere verbundene Personen schauen bei vollen Runden automatisch zu.
  supportsSpectators?: boolean;
  playersLabel: string;
  duration: string;
  tags: readonly string[];
  accent: string;
};

export const gameCatalog: readonly GameMeta[] = [
  {
    kind: "hunt",
    title: "Lampionjagd",
    summary: "3D-Split-Screen · Läufer gegen Fänger-Team in drei Arenen",
    category: "asymmetric",
    minPlayers: 2,
    maxPlayers: 5,
    supportsSpectators: true,
    playersLabel: "2–5 aktiv",
    duration: "3–5 Min.",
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
    duration: "3–6 Min.",
    tags: ["3D", "Stealth", "Team"],
    accent: "#9ee8ff",
  },
  {
    kind: "ghost-mansion",
    title: "Spukvilla",
    summary: "3D · Unsichtbarer Geist gegen Geisterjäger mit Taschenlampen",
    category: "asymmetric",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    playersLabel: "2–6 aktiv",
    duration: "3–5 Min.",
    tags: ["3D", "Spuk", "Lichtkegel"],
    accent: "#c9b8ff",
  },
  {
    kind: "bomb",
    title: "Bombenentschärfung",
    summary: "Koop · Regeln am TV, Module und Plaketten auf den Handys",
    category: "coop-bluff",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "2–4 Min.",
    tags: ["3D", "Koop", "Reden"],
    accent: "#ffb6a6",
  },
  {
    kind: "tavern",
    title: "Zur letzten Kugel",
    summary: "Kartenbluff, Würfelbluff & Kugelpoker am schummrigen Tisch",
    category: "coop-bluff",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    playersLabel: "2–6 am Tisch",
    duration: "5–10 Min.",
    tags: ["3D", "Bluff", "Tischspiel"],
    accent: "#ffd58a",
  },
  {
    kind: "kniffel",
    title: "Klau-Kniffel",
    summary: "3D · Ein gemeinsamer Block: Felder erwürfeln und sich gegenseitig klauen",
    category: "coop-bluff",
    minPlayers: 2,
    maxPlayers: 6,
    supportsSpectators: true,
    playersLabel: "2–6 am Tisch",
    duration: "5–8 Min.",
    tags: ["3D", "Würfel", "Tischspiel"],
    accent: "#9fd08a",
  },
  {
    kind: "casino",
    title: "Sofa-Casino",
    summary: "3D · Offener Casino-Abend auf Kredit, am Ende zählt der Kassensturz",
    category: "coop-bluff",
    minPlayers: 1,
    maxPlayers: 8,
    playersLabel: "1–8 Personen",
    duration: "Offen",
    tags: ["3D", "Tischspiel", "Solo"],
    accent: "#d9b25f",
  },
  {
    kind: "cah",
    title: "Kein Anstand",
    summary: "Ab 18 · Bitterböse Antwortkarten, ein Zar und keine Gnade",
    category: "show",
    minPlayers: 3,
    maxPlayers: 8,
    playersLabel: "3–8 Personen",
    duration: "15–30 Min.",
    tags: ["Karten", "Ab 18"],
    accent: "#e8c36a",
  },
  {
    kind: "draw",
    title: "Kritzel-Bluff",
    summary: "Absurdes am Handy zeichnen, falsche Titel erfinden, das Original entlarven",
    category: "show",
    minPlayers: 3,
    maxPlayers: 8,
    playersLabel: "3–8 Personen",
    duration: "5–15 Min.",
    tags: ["2D", "Zeichnen", "Bluff"],
    accent: "#f2b880",
  },
  {
    kind: "ice",
    title: "Eisschollen-Arena",
    summary: "3D · Rammen und schlittern: Wer zuletzt auf der Scholle steht, gewinnt",
    category: "show",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "2–7 Min.",
    tags: ["3D", "Tempo", "Rammen"],
    accent: "#7fd4ff",
  },
  {
    kind: "quiz",
    title: "Quizduell",
    summary: "Kategorien wählen · 5 Fragen, je 15 Sekunden im TV-Studio",
    category: "show",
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
    category: "show",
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
    summary: "Objekte am Handy auf ihre echte Größe ziehen · auch allein spielbar",
    category: "show",
    minPlayers: 1,
    maxPlayers: 8,
    playersLabel: "1–8 Personen",
    duration: "3–6 Min.",
    tags: ["2D", "Schätzen", "Solo"],
    accent: "#e8dcc0",
  },
  {
    kind: "duel",
    title: "Reaktionsduell",
    summary: "5 schnelle Runden · Erst bei „JETZT“ auf den Buzzer drücken",
    category: "show",
    minPlayers: 2,
    maxPlayers: 8,
    playersLabel: "2–8 Personen",
    duration: "1–2 Min.",
    tags: ["Tempo", "Buzzer"],
    accent: "#ffcb54",
  },
  {
    kind: "platformer",
    title: "Sprungwerk",
    summary: "Windwiese · Klassisches 2D-Jump-’n’-Run mit Querformat-Pad",
    category: "solo",
    minPlayers: 1,
    maxPlayers: 1,
    exactPlayers: 1,
    playersLabel: "Genau 1 Person",
    duration: "2–4 Min.",
    tags: ["2D", "Jump-’n’-Run"],
    accent: "#9bf0b8",
  },
] as const;

export const allGameKinds: readonly GameKind[] = [
  "platformer",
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
  "ice",
] as const;

export function canStartGame(game: GameMeta, onlineCount: number): boolean {
  if (game.exactPlayers !== undefined) return onlineCount === game.exactPlayers;
  return onlineCount >= game.minPlayers;
}

export type PlayerFit = "ready" | "spectators" | "need-more" | "only-solo";

export function playerFit(game: GameMeta, onlineCount: number): PlayerFit {
  if (game.exactPlayers !== undefined) {
    return onlineCount === game.exactPlayers ? "ready" : "only-solo";
  }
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
