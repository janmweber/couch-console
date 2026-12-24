// Punktlandung (Spec: docs/pinpoint-spec.md): Typen, Spielwerte und reine Mathematik für Server, Fernseher und Handy.
// Alle Bahnen sind geschlossene Formeln. Server und Fernseher rechnen damit dasselbe, unabhängig von Takt und Bildrate.

export const minPlayers = 2;
export const roundOptions = [3, 5] as const;
export type PinRounds = (typeof roundOptions)[number];

export const pinDisciplines = ["cliff", "glass", "parachute", "bowling", "catapult"] as const;
export type PinDiscipline = (typeof pinDisciplines)[number];
export type PinInput = "tap" | "hold";
export const inputOf: Record<PinDiscipline, PinInput> = {
  cliff: "tap",
  glass: "hold",
  parachute: "tap",
  bowling: "hold",
  catapult: "hold",
};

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
export const fallMs = 900; // Sturz über die Kante bzw. Aufschlag
export const restMs = 600; // kurze Ruhe, bevor das Foto-Finish beginnt

// Foto-Finish: Lauf, Messung und ab `settleAt` die Punkte.
export const revealTiming: Record<PinInput, { run: number; settleAt: number; total: number }> = {
  tap: { run: 600, settleAt: 2_200, total: 5_000 },
  hold: { run: 2_600, settleAt: 4_000, total: 6_000 },
};

// --- Wertung ---------------------------------------------------------------------------------------
// Abstand, bei dem es noch 500 Punkte gibt: Meter bzw. Prozent.
export const halfOf: Record<PinDiscipline, number> = { cliff: 3, glass: 10, parachute: 4, bowling: 3, catapult: 7 };

export const pointsFor = (distance: number, half: number) =>
  distance >= 4 * half ? 0 : Math.round(1000 * 2 ** -((distance / half) ** 1.5));
export const isBullseye = (distance: number, half: number) => distance <= half / 10;

const tiny = 1e-9; // Rundungsfehler dürfen aus „genau auf der Kante“ keinen Absturz machen

// `value`: Klippe Rest bis zur Kante in m, Fallschirm Resthöhe in m, Glas Füllung in %, Bowling und Katapult Abweichung
// in m (negativ heißt zu kurz). Ohne Wert gab es keinen Versuch.
export function judge(discipline: PinDiscipline, value?: number): Pick<PinResult, "points" | "bust" | "bullseye"> {
  if (value === undefined) return { points: 0, bust: inputOf[discipline] === "tap", bullseye: false };
  const either = discipline === "bowling" || discipline === "catapult"; // zu weit ist so schlecht wie zu kurz
  const left = discipline === "glass" ? 100 - value : either ? Math.abs(value) : value;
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

// --- Spätzünder ------------------------------------------------------------------------------------
export const gravity = 9.81;
const glideMs = 1_200; // höchstens so lange gleitet jemand die Resthöhe hinab
const slowestBrakeMs = 2_200; // wer viel zu früh zieht, soll nicht minutenlang bremsen

export type ChuteRun = { brake: number; height: number }; // m
export type Jumper = { height: number; state: "fall" | "open" | "land" | "crash"; since: number };

const fallen = (ms: number) => (gravity * (ms / 1000) ** 2) / 2;
export const chuteMargin = ({ brake, height }: ChuteRun, tap: number) => height - fallen(tap) - brake;
export const chuteDrop = ({ height }: ChuteRun) => Math.sqrt((2 * height) / gravity) * 1000;
const chuteBrakeMs = ({ brake }: ChuteRun, tap: number) =>
  Math.min(slowestBrakeMs, (2 * brake * 1e6) / (gravity * Math.max(1, tap)));

// Zeitpunkt, an dem jemand am Boden ankommt, sanft oder nicht.
export function chuteRest(run: ChuteRun, tap?: number) {
  if (tap === undefined) return chuteDrop(run);
  const margin = chuteMargin(run, tap);
  const braking = chuteBrakeMs(run, tap);
  if (margin >= -tiny) return tap + braking + Math.min(glideMs, Math.max(0, margin) * 400);
  const room = Math.max(0, run.height - fallen(tap));
  return tap + braking * (1 - Math.sqrt(1 - Math.min(1, room / run.brake)));
}

// Höhe der Füße zur Zeit t in ms nach dem Absprung.
export function jumper(run: ChuteRun, tap: number | undefined, t: number): Jumper {
  const rest = chuteRest(run, tap);
  if (t >= rest) {
    const soft = tap !== undefined && chuteMargin(run, tap) >= -tiny;
    return { height: 0, state: soft ? "land" : "crash", since: t - rest };
  }
  if (tap === undefined || t <= tap) return { height: run.height - fallen(Math.max(0, t)), state: "fall", since: t };
  const braking = chuteBrakeMs(run, tap);
  const u = Math.min(1, (t - tap) / braking);
  const slowed = run.height - fallen(tap) - run.brake * (2 * u - u * u);
  if (u < 1) return { height: slowed, state: "open", since: t - tap };
  const glide = (t - tap - braking) / Math.max(1, rest - tap - braking);
  return { height: slowed * (1 - glide), state: "open", since: t - tap };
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

// --- Bowling und Katapult --------------------------------------------------------------------------
// Tempo wächst gleichmäßig mit der Haltedauer, die Weite deshalb mit ihrem Quadrat. Wie weit eine Sekunde trägt, fasst
// Kraft und Reibung bzw. Kraft und Schwerkraft zusammen und lässt sich aus dem Probelauf ablesen.
export const reachPerMs2 = (demo: { holdMs: number; reach: number }) => demo.reach / demo.holdMs ** 2;
// Unter 45° geworfen ändert eine gleichmäßige Beschleunigung durch den Wind die Weite genau um diesen Faktor.
export const windShift = (wind: number) => (0.2 * wind) / gravity;

// --- Runde -----------------------------------------------------------------------------------------
export type PinCourse = { facts: PinFacts; demo: PinDemo; target: number };

const cliffOf = ({ demo, target }: PinCourse) =>
  demo.kind === "cliff" ? { v: demo.v, skid: demo.skid, edge: target } : undefined;
const chuteOf = ({ demo, target }: PinCourse) =>
  demo.kind === "parachute" ? { brake: demo.brake, height: target } : undefined;
const throwOf = ({ demo, facts }: PinCourse) =>
  demo.kind === "bowling" || demo.kind === "catapult"
    ? reachPerMs2(demo) * (1 + windShift(facts.kind === "catapult" ? facts.wind : 0))
    : undefined;

function wrong(): never {
  throw Error("Diese Disziplin wird anders bedient");
}

// Tippen: Abstand zum Ideal in m, negativ heißt Absturz.
export function tapValue(course: PinCourse, tap: number): number {
  const cliff = cliffOf(course);
  const chute = chuteOf(course);
  return cliff ? cliffMargin(cliff, tap) : chute ? chuteMargin(chute, tap) : wrong();
}
// Ab hier kommt jedes Tippen zu spät.
export function tapDrop(course: PinCourse): number {
  const cliff = cliffOf(course);
  const chute = chuteOf(course);
  return cliff ? cliffDrop(cliff) : chute ? chuteDrop(chute) : wrong();
}
// Zeitpunkt, an dem die Figur steht, gelandet, gekippt oder aufgeschlagen ist.
export function tapRest(course: PinCourse, tap?: number): number {
  const cliff = cliffOf(course);
  const chute = chuteOf(course);
  return cliff ? cliffRest(cliff, tap) : chute ? chuteRest(chute, tap) : wrong();
}

// Halten: Füllung in % bzw. Abweichung in m.
export function holdValue(course: PinCourse, holdMs: number): number {
  const { demo, target } = course;
  if (demo.kind === "glass") return (100 * glassMl(flowOf(demo), holdMs)) / target;
  return (throwOf(course) ?? wrong()) * holdMs ** 2 - target;
}
// Umkehrung davon, damit der Fernseher den Versuch nachspielen kann.
export function holdFor(course: PinCourse, value: number): number {
  const { demo, target } = course;
  if (demo.kind === "glass") return Math.max(0, (((value / 100) * target) / flowOf(demo) - drip) * 1000);
  return Math.sqrt(Math.max(0, value + target) / (throwOf(course) ?? wrong()));
}

// Ideale Zeit in ms. Sie folgt aus Probelauf und Ziel, steht aber in keiner Ansicht.
export function idealMs(course: PinCourse): number {
  const { demo, target } = course;
  if (demo.kind === "cliff") return ((target - demo.skid) / demo.v) * 1000;
  if (demo.kind === "parachute") return Math.sqrt((2 * (target - demo.brake)) / gravity) * 1000;
  return holdFor(course, demo.kind === "glass" ? 100 : 0);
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
export type PinFacts =
  | { kind: "cliff"; kmh: number; wet: boolean }
  | { kind: "parachute"; big: boolean }
  | { kind: "glass"; strong: boolean }
  | { kind: "bowling"; fast: boolean }
  | { kind: "catapult"; wind: number }; // m/s, positiv ist Rückenwind
// Probelauf, nur am Fernseher
export type PinDemo =
  | { kind: "cliff"; v: number; skid: number }
  | { kind: "parachute"; brake: number }
  | { kind: "glass"; holdMs: number; ml: number }
  | { kind: "bowling"; holdMs: number; reach: number }
  | { kind: "catapult"; holdMs: number; reach: number }; // bei Windstille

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
  target?: number; // ab play: Kante m, Absprunghöhe m, Glas ml, Zielmarke m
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
  parachute: {
    title: "Spätzünder",
    rule: "Tippe einmal für den Fallschirm: so spät wie möglich, aber noch sanft landen.",
    call: "Nerven behalten: einmal tippen, dann öffnet sich der Schirm.",
    idle: "FALLSCHIRM ÖFFNEN!",
    pressed: "FALLSCHIRM ÖFFNEN!",
    done: "SCHIRM IST OFFEN!",
  },
  bowling: {
    title: "Ziel-Bowling",
    rule: "Halte gedrückt für mehr Schwung. Die Kugel soll genau auf der Marke liegen bleiben.",
    call: "Länger halten rollt weiter. Loslassen wirft die Kugel.",
    idle: "HALTEN & LOSLASSEN",
    pressed: "LÄDT …",
    done: "GEWORFEN!",
  },
  catapult: {
    title: "Katapult-Treffer",
    rule: "Halte gedrückt zum Spannen und triff ins Schwarze. Achte auf den Wind!",
    call: "Länger halten schießt weiter. Und der Wind schiebt mit.",
    idle: "HALTEN & LOSLASSEN",
    pressed: "SPANNT …",
    done: "ABGESCHOSSEN!",
  },
};

export function factsText(facts: PinFacts) {
  switch (facts.kind) {
    case "cliff":
      return `${facts.kmh} km/h · ${facts.wet ? "Nass" : "Trocken"}`;
    case "parachute":
      return facts.big ? "Großer Schirm" : "Kleiner Schirm";
    case "glass":
      return facts.strong ? "Kräftiger Strahl" : "Dünner Strahl";
    case "bowling":
      return facts.fast ? "Schnelle Bahn" : "Stumpfe Bahn";
    case "catapult":
      return `${facts.wind > 0 ? "Rückenwind" : "Gegenwind"} ${Math.abs(facts.wind)} m/s`;
  }
}

const oneDigit = (n: number) => n.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const lengthText = (m: number) => (Math.round(m * 100) < 100 ? `${Math.round(m * 100)} cm` : `${oneDigit(m)} m`);

export function valueText(discipline: PinDiscipline, { value, bust }: Pick<PinResult, "value" | "bust">) {
  if (discipline === "cliff") return bust || value === undefined ? "Abgestürzt!" : lengthText(Math.max(0, value));
  if (discipline === "parachute")
    return bust || value === undefined ? "Bruchlandung!" : `${oneDigit(Math.max(0, value))} m`;
  if (value === undefined) return "Kein Versuch";
  if (discipline === "glass") return bust ? "Übergelaufen!" : `${oneDigit(value)} %`;
  const off = Math.abs(value);
  if (off >= 4 * halfOf[discipline]) return "Weit daneben!";
  return lengthText(off) + (Math.round(off * 100) ? (value < 0 ? " zu kurz" : " zu weit") : "");
}
