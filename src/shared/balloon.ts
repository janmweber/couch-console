// Balloon Burst (Spec: docs/balloon-burst-spec.md): Typen, Spielwerte und reine Rechnungen für Server, Fernseher und Handy.

export const minPlayers = 2;
export const roundOptions = [1, 3, 5] as const;
export type BalloonRounds = (typeof roundOptions)[number];

export const balloonKinds = ["classic", "mega", "thin"] as const;
export type BalloonKind = (typeof balloonKinds)[number];
// Die Spanne ist öffentlich, die Grenze darin kennt bis zur Auflösung nur der Server.
export const balloons: Record<BalloonKind, { title: string; hint: string; minMs: number; maxMs: number }> = {
  classic: { title: "Klassik", hint: "Platzt irgendwann zwischen 4 und 9 Sekunden.", minMs: 4_000, maxMs: 9_000 },
  mega: { title: "Mega-Kugel", hint: "Hält viel aus: 6 bis 14 Sekunden.", minMs: 6_000, maxMs: 14_000 },
  thin: { title: "Dünnhaut", hint: "Hauchdünn: 2 bis 6 Sekunden!", minMs: 2_000, maxMs: 6_000 },
};

// --- Zeiten in ms ----------------------------------------------------------------------------------
export const countdownMs = 4_000;
export const spareMs = 4_000; // so viel länger als `maxMs` ist das Fenster zum Pumpen
export const windowOf = (kind: BalloonKind) => balloons[kind].maxMs + spareMs;
export const holdMinMs = 150; // darunter gilt es als Fehlberührung
export const lagMs = 150; // so viel WLAN-Schwankung gleicht der Server aus
export const graceMs = 3_000; // so lange wartet die Runde auf ein getrenntes Handy
export const roundEndMs = 4_000;
// Auflösung: Der Lauf bläst alle Ballons gemeinsam auf, danach platzen die übrigen nacheinander.
export const revealTiming = { runAt: 800, run: 5_600, popGap: 110, settleAt: 7_600, total: 9_200 };

// Druck (0…1) nach dem Anteil k der Laufzeit, zum Schluss langsamer. `runAt` ist die Umkehrung.
export const pctAt = (k: number) => 1.5 * k - 0.5 * k * k;
export const runAt = (p: number) => 1.5 - Math.sqrt(2.25 - 2 * p);

// --- Wertung ---------------------------------------------------------------------------------------
export type BalloonResult = {
  seat: number;
  outcome: "safe" | "bust" | "none";
  pct?: number; // nur safe
  overMs?: number; // nur bust: so viel zu lang
  points: number;
  winner: boolean;
};

// Hoch drei, damit sich Risiko lohnt (Spec Kapitel 2). Gerechnet wird mit dem angezeigten Wert.
export const pointsFor = (pct: number) => Math.round(1000 * (pct / 100) ** 3);

function judge(holdMs: number | undefined, burstMs: number): Omit<BalloonResult, "seat" | "winner"> {
  if (holdMs === undefined) return { outcome: "none", points: 0 };
  if (holdMs >= burstMs) return { outcome: "bust", overMs: holdMs - burstMs, points: 0 };
  const pct = Math.floor((1000 * holdMs) / burstMs) / 10;
  return { outcome: "safe", pct, points: pointsFor(pct) };
}

// Ohne einen einzigen Punkt gewinnt niemand.
export function score(holds: readonly { seat: number; holdMs?: number }[], burstMs: number): BalloonResult[] {
  const results = holds.map(({ seat, holdMs }) => ({ seat, ...judge(holdMs, burstMs) }));
  const best = Math.max(0, ...results.map((r) => r.points));
  return results.map((r) => ({ ...r, winner: best > 0 && r.points === best }));
}

// Zeitpunkt in der Auflösung, an dem dieser Ballon stehen bleibt bzw. platzt. Die gierigste Person kommt zuletzt dran.
export function endsAt(results: readonly BalloonResult[], seat: number): number {
  const own = results.find((r) => r.seat === seat);
  if (!own || own.outcome === "none") return 0;
  const { runAt: from, run, popGap } = revealTiming;
  if (own.outcome === "safe") return from + run * runAt(own.pct! / 100);
  const busted = results.filter((r) => r.outcome === "bust").sort((a, b) => a.overMs! - b.overMs! || a.seat - b.seat);
  return from + run + popGap * busted.indexOf(own);
}

// --- Texte -----------------------------------------------------------------------------------------
export const noWinner = "Der Ballon gewinnt!";
export const pctText = (pct: number) => pct.toLocaleString("de-DE", { minimumFractionDigits: 1 }) + " %";
export const secondsText = (ms: number) =>
  (ms / 1000).toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " s";
export const overText = (ms: number) => (ms < 50 ? "hauchdünn zu lang" : secondsText(ms) + " zu lang");
export const resultText = (r: BalloonResult) =>
  r.outcome === "safe" ? pctText(r.pct!) : r.outcome === "bust" ? "Geplatzt!" : "Nicht gepumpt";

// --- Protokoll -------------------------------------------------------------------------------------
export type BalloonPhase = "setup" | "countdown" | "pump" | "reveal" | "roundEnd" | "finished";
export type BalloonAction =
  | { type: "setup"; rounds: BalloonRounds } // Host
  | { type: "begin" } // Host
  | { type: "down" }
  | { type: "up"; holdMs: number }
  | { type: "cancel" };

type Shared = {
  id: string;
  step: number; // steigt mit jeder Phase, alte Aktionen verfallen
  phase: BalloonPhase;
  paused?: "tv" | "players";
  rounds: BalloonRounds;
  round: number;
  balloon?: BalloonKind; // ab countdown
  seats: { seat: number; name: string; character: number; online: boolean; points: number; done: boolean }[];
  // Fernseher ab reveal, Handy ab settled, dann bis zum Ende der Runde bzw. Partie
  results?: BalloonResult[];
  burstMs?: number;
};
export type BalloonTvView = Shared & {
  role: "tv";
  clock?: { now: number; phaseAt: number }; // Serverzeit in ms
  settled?: true; // Punkte gebucht
};
export type BalloonPadView = Shared & {
  role: "pad";
  me?: { state: "ready" | "holding" | "done" }; // fehlt bei Zuschauern
};
export type BalloonView = BalloonTvView | BalloonPadView;
