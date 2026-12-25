// Bowser's Big Blast: Typen und Spielwerte für Server und Client (Spec docs/bowsers-big-blast-spec.md).

export const minPlayers = 2;
export const roundOptions = [1, 3] as const;
export type BlastRounds = (typeof roundOptions)[number];

// --- Zeiten in ms ----------------------------------------------------------------------------------
export const pickMs = 10_000;
export const freshMs = 1_500; // Zuschlag im ersten Zug, solange die neuen Zünder auftauchen
export const graceMs = 3_000; // so lange am Stück getrennt, dann drückt der Server
export const awayMs = 1_200; // so lange bleibt mindestens erkennbar, wer am Zug ist
export const safeMs = 900;
export const explodeMs = 2_800;
export const roundEndMs = 5_000;
// Hängt nur an der Zahl freier Zünder vor dem Druck. Die sieht ohnehin jeder, das Ergebnis verrät sie nicht.
export const suspenseMs = (open: number) => (open <= 1 ? 2_400 : open === 2 ? 2_000 : 1_400);

// Immer ein Vielfaches der aktiven Spieler, nur dann trägt jede Person in einem Zyklus dasselbe Risiko (Spec 1.3).
export const plungersFor = (active: number) => (active <= 2 ? 4 : active === 3 ? 6 : active);

// Die acht Zünder: Farbe und Symbol gehören immer zusammen. Pfade im Feld 24 × 24, für Canvas und SVG gleich.
export const looks = [
  { name: "Rot", hex: "#e8384f", symbol: "Stern", path: "M12 1.5l3.2 6.9 7.5.9-5.6 5.1 1.5 7.4L12 18.1l-6.6 3.7 1.5-7.4L1.3 9.3l7.5-.9z" },
  { name: "Blau", hex: "#2f7bff", symbol: "Blitz", path: "M14.5 1L4 13.5h6L8.5 23 20 9.5h-6.6z" },
  { name: "Rosa", hex: "#ff7ac0", symbol: "Herz", path: "M12 21.5C5 16 1.5 12.3 1.5 8A5.6 5.6 0 0 1 12 5.5 5.6 5.6 0 0 1 22.5 8C22.5 12.3 19 16 12 21.5z" },
  { name: "Grün", hex: "#2fb457", symbol: "Kreuz", path: "M8.5 2h7v6.5H22v7h-6.5V22h-7v-6.5H2v-7h6.5z" },
  { name: "Gelb", hex: "#ffd02e", symbol: "Kreis", path: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z" },
  { name: "Lila", hex: "#9156e8", symbol: "Mond", path: "M15.5 1.8A10.5 10.5 0 1 0 21.8 16.5 9 9 0 0 1 15.5 1.8z" },
  { name: "Orange", hex: "#ff8a1f", symbol: "Dreieck", path: "M12 2.5L23 21.5H1z" },
  { name: "Türkis", hex: "#17c3c9", symbol: "Tropfen", path: "M12 1.5C16 7.5 19.5 11 19.5 15a7.5 7.5 0 0 1-15 0C4.5 11 8 7.5 12 1.5z" },
] as const;

export type BlastPhase = "setup" | "pick" | "suspense" | "safe" | "explode" | "roundEnd" | "finished";

export type BlastAction =
  | { type: "setup"; rounds: BlastRounds } // nur Host, nur setup
  | { type: "begin" } // nur Host, nur setup
  | { type: "press"; plunger: number }; // nur wer am Zug ist, nur pick

export type BlastSeat = { seat: number; name: string; character: number; online: boolean; points: number };

export type BlastAuto = "time" | "away"; // Zeit um oder Handy getrennt

export type BlastView = {
  id: string;
  step: number; // steigt bei jedem Phasenwechsel, jede Aktion nennt ihn
  phase: BlastPhase;
  paused?: "tv" | "players"; // Fernseher oder alle Mitspieler getrennt
  rounds: BlastRounds;
  round: number; // ab 1, in setup 0
  elapsed: number; // Spielzeit seit Beginn der Phase in ms
  limit?: number; // Dauer der Phase in ms, fehlt in setup und finished
  plungers: { look: number; used: boolean }[];
  turn?: number; // Sitz am Zug; in safe und explode: wer gedrückt hat
  pressed?: number; // Index, nur suspense, safe und explode
  auto?: BlastAuto; // der Server hat gedrückt, nur suspense, safe und explode
  seats: BlastSeat[];
  out: number[]; // Ausgeschiedene dieser Runde, in dieser Reihenfolge
  guests: number;
  me?: { canPress: boolean }; // nur eigenes Handy, fehlt bei Zuschauern
};

// So viele Zünder waren oder sind zur Wahl. In der Spannungspause zählt der gedrückte noch mit, sie hängt an ihm.
export const openOf = ({ phase, plungers }: Pick<BlastView, "phase" | "plungers">) =>
  plungers.filter((p) => !p.used).length + (phase === "suspense" ? 1 : 0);
// Die letzten zwei Zünder: Bild und Ton spitzen sich zu. Das hängt nur an der öffentlichen Zahl, nie am Ergebnis.
export const isTight = (view: Pick<BlastView, "phase" | "plungers">) =>
  (view.phase === "pick" || view.phase === "suspense" || view.phase === "safe") && openOf(view) <= 2;

// Nächste aktive Person nach `seat` in Sitzreihenfolge. `seat` selbst darf schon ausgeschieden sein.
export function nextSeat(seats: readonly number[], out: readonly number[], seat: number) {
  const active = seats.filter((s) => !out.includes(s)).sort((a, b) => a - b);
  return active.find((s) => s > seat) ?? active[0];
}
