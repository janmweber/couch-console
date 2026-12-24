// Punktlandung (Spec: docs/pinpoint-spec.md): Typen, Spielwerte und reine Mathematik für Server, Fernseher und Handy.
// Alle Bahnen sind geschlossene Formeln. Server und Fernseher rechnen damit dasselbe, unabhängig von Takt und Bildrate.

export const minPlayers = 2;
export const roundOptions = [3, 5] as const;
export type PinRounds = (typeof roundOptions)[number];

export const pinDisciplines = ["cliff", "glass"] as const; // M2: parachute, bowling, catapult
export type PinDiscipline = (typeof pinDisciplines)[number];
export type PinInput = "tap" | "hold";
export const inputOf: Record<PinDiscipline, PinInput> = { cliff: "tap", glass: "hold" };

// --- Zeiten in ms ----------------------------------------------------------------------------------
export const introMs = 4_500;
export const demoAt = 1_000; // Beginn der Vorführung im Intro
export const leadMs = 400; // so lange kennen alle Geräte den Start vorher
export const windowMs = 10_000; // Zeitfenster zum Halten
export const rushMs = 3_000; // „Letzte Chance!“
export const holdMinMs = 150; // darunter gilt es als Fehlberührung
export const holdMaxMs = 6_000; // für alle Runden gleich, verrät also nichts
export const lagMs = 150; // so viel WLAN-Verzögerung gleicht der Server aus
export const graceMs = 3_000; // so lange wartet eine Halte-Disziplin auf ein getrenntes Handy
export const fallMs = 900; // Sturz über die Kante
export const restMs = 600; // kurze Ruhe, bevor das Foto-Finish beginnt

// Foto-Finish: Lauf, Messung und ab `settleAt` die Punkte.
export const revealTiming: Record<PinInput, { run: number; settleAt: number; total: number }> = {
  tap: { run: 600, settleAt: 2_200, total: 5_000 },
  hold: { run: 2_600, settleAt: 4_000, total: 6_000 },
};

// --- Wertung ---------------------------------------------------------------------------------------
// Abstand, bei dem es noch 500 Punkte gibt: Meter bzw. Prozent.
export const halfOf: Record<PinDiscipline, number> = { cliff: 3, glass: 10 };

export const pointsFor = (distance: number, half: number) =>
  distance >= 4 * half ? 0 : Math.round(1000 * 2 ** -((distance / half) ** 1.5));
export const isBullseye = (distance: number, half: number) => distance <= half / 10;

const tiny = 1e-9; // Rundungsfehler dürfen aus „genau auf der Kante“ keinen Absturz machen

// `value` ist bei der Klippe der Rest bis zur Kante in m, beim Glas die Füllung in %. Ohne Wert gab es keinen Versuch.
export function judge(discipline: PinDiscipline, value?: number): Pick<PinResult, "points" | "bust" | "bullseye"> {
  if (value === undefined) return { points: 0, bust: inputOf[discipline] === "tap", bullseye: false };
  const left = discipline === "glass" ? 100 - value : value;
  if (left < -tiny) return { points: 0, bust: true, bullseye: false };
  const distance = Math.max(0, left);
  const half = halfOf[discipline];
  return { points: pointsFor(distance, half), bust: false, bullseye: isBullseye(distance, half) };
}

// --- Klippen-Bremse --------------------------------------------------------------------------------
export type CliffRun = { v: number; skid: number; edge: number }; // m/s, m, m
export type CliffCar = { x: number; speed: number; state: "drive" | "brake" | "stop" | "fall"; since: number };

export const cliffMargin = ({ v, skid, edge }: CliffRun, tap: number) => edge - (v * tap) / 1000 - skid;
// Zeitpunkt, an dem ein ungebremstes Auto die Kante erreicht. Danach hilft kein Bremsen mehr.
export const cliffDrop = ({ v, edge }: CliffRun) => (edge / v) * 1000;

// Zeitpunkt, an dem das Auto steht oder über die Kante kippt.
export function cliffRest(run: CliffRun, tap?: number) {
  const { v, skid, edge } = run;
  if (tap === undefined) return cliffDrop(run);
  const brake = (v * v) / (2 * skid);
  if (cliffMargin(run, tap) >= -tiny) return tap + (v / brake) * 1000;
  const room = Math.max(0, edge - (v * tap) / 1000);
  return tap + ((v - Math.sqrt(Math.max(0, v * v - 2 * brake * room))) / brake) * 1000;
}

// Stoßstange des Autos zur Zeit t in ms nach dem Start.
export function cliffCar(run: CliffRun, tap: number | undefined, t: number): CliffCar {
  const { v, skid, edge } = run;
  const rest = cliffRest(run, tap);
  const brake = (v * v) / (2 * skid);
  if (t <= 0) return { x: 0, speed: v, state: "drive", since: 0 };
  if (t >= rest) {
    if (tap !== undefined && cliffMargin(run, tap) >= -tiny)
      return { x: (v * tap) / 1000 + skid, speed: 0, state: "stop", since: t - rest };
    const speed = tap === undefined ? v : Math.max(0, v - (brake * (rest - tap)) / 1000);
    return { x: edge, speed, state: "fall", since: t - rest };
  }
  if (tap === undefined || t <= tap) return { x: (v * t) / 1000, speed: v, state: "drive", since: t };
  const s = (t - tap) / 1000;
  return { x: (v * tap) / 1000 + v * s - (brake * s * s) / 2, speed: v - brake * s, state: "brake", since: t - tap };
}

// --- Randvoll --------------------------------------------------------------------------------------
export const drip = 0.25; // der Nachlauf entspricht so vielen Sekunden Strahl
const dripMs = drip * 2000; // er verebbt gleichmäßig über diese Zeit

export const glassMl = (flow: number, holdMs: number) => flow * (holdMs / 1000 + drip);
export const flowOf = (demo: { holdMs: number; ml: number }) => demo.ml / (demo.holdMs / 1000 + drip);
export const pourMs = (holdMs: number) => holdMs + dripMs;

// Menge und Stärke des Strahls (0…1) zur Zeit t in ms nach dem Drücken.
export function pour(flow: number, holdMs: number, t: number): { ml: number; jet: number } {
  if (t <= 0) return { ml: 0, jet: 0 };
  if (t <= holdMs) return { ml: (flow * t) / 1000, jet: 1 };
  const u = Math.min(1, (t - holdMs) / dripMs);
  return { ml: flow * (holdMs / 1000 + drip * (2 * u - u * u)), jet: 1 - u };
}

// --- Protokoll -------------------------------------------------------------------------------------
export type PinPhase = "setup" | "intro" | "play" | "reveal" | "finished";

export type PinAction =
  | { type: "setup"; rounds: PinRounds } // nur Host
  | { type: "begin" } // nur Host
  | { type: "tap"; at?: number } // Zeitpunkt der Berührung in Serverzeit
  | { type: "down" }
  | { type: "up"; holdMs: number }
  | { type: "cancel" };

// Bedingung der Runde, öffentlich und gerundet
export type PinFacts = { kind: "cliff"; kmh: number; wet: boolean } | { kind: "glass"; strong: boolean };
// Probelauf, nur am Fernseher
export type PinDemo = { kind: "cliff"; v: number; skid: number } | { kind: "glass"; holdMs: number; ml: number };

export type PinResult = {
  seat: number;
  value?: number; // siehe judge()
  points: number;
  bust: boolean;
  bullseye: boolean;
  winner: boolean;
};

export type PinSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  done: boolean; // Versuch abgeschlossen, mehr erfährt vor der Auflösung niemand
};

type Shared = {
  id: string;
  step: number;
  phase: PinPhase;
  paused?: "tv" | "players";
  rounds: number; // in setup die Auswahl, danach die Zahl der gespielten Disziplinen
  round: number;
  seats: PinSeat[];
  discipline?: PinDiscipline;
  facts?: PinFacts;
  results?: PinResult[]; // Fernseher ab reveal, Handys erst mit den Punkten
};
export type PinTvView = Shared & {
  role: "tv";
  clock?: { now: number; phaseAt: number; startAt?: number }; // Serverzeit in ms
  demo?: PinDemo;
  target?: number; // ab play: Klippe m, Glas ml
  taps?: { seat: number; t: number }[]; // nur Tipp-Disziplinen, ms nach startAt
  rush?: true;
  settled?: true;
};
export type PinPadView = Shared & {
  role: "pad";
  me?: { state: "ready" | "holding" | "done" | "missed" }; // missed: nicht getippt; fehlt bei Zuschauern
};
export type PinView = PinTvView | PinPadView;

// --- Texte -----------------------------------------------------------------------------------------
export const pinTexts: Record<
  PinDiscipline,
  { title: string; rule: string; call: string; idle: string; pressed: string; done: string }
> = {
  cliff: {
    title: "Klippen-Bremse",
    rule: "Tippe einmal zum Bremsen und bleib so knapp wie möglich vor der Kante stehen.",
    call: "Jetzt gut abschätzen: einmal tippen, dann wird gebremst.",
    idle: "TIPPEN ZUM BREMSEN!",
    pressed: "TIPPEN ZUM BREMSEN!",
    done: "GEBREMST!",
  },
  glass: {
    title: "Randvoll",
    rule: "Halte gedrückt zum Einschenken und lass los, bevor das Glas überläuft.",
    call: "Halten schenkt ein, Loslassen stoppt. Es läuft noch kurz nach.",
    idle: "HALTEN ZUM EINSCHENKEN",
    pressed: "LÄUFT …",
    done: "EINGESCHENKT!",
  },
};

export function factsText(facts: PinFacts) {
  if (facts.kind === "cliff") return `${facts.kmh} km/h · ${facts.wet ? "Nass" : "Trocken"}`;
  return facts.strong ? "Kräftiger Strahl" : "Dünner Strahl";
}

const oneDigit = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const lengthText = (m: number) => (Math.round(m * 100) < 100 ? `${Math.round(m * 100)} cm` : `${oneDigit(m)} m`);

export function valueText(discipline: PinDiscipline, { value, bust }: Pick<PinResult, "value" | "bust">) {
  if (discipline === "cliff") return bust || value === undefined ? "Abgestürzt!" : lengthText(Math.max(0, value));
  if (value === undefined) return "Kein Versuch";
  return bust ? "Übergelaufen!" : `${oneDigit(value)} %`;
}
