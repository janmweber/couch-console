// Eisschollen-Arena: Typen, Konstanten und Ring-Zeitplan (Spec docs/ice-arena-3d-spec.md).
// Einheiten: Meter, Sekunden bzw. Ticks zu 50 ms. +x ist rechts, +z zeigt zur Kamera.
export const tps = 20,
  minPlayers = 2;

export const roundOptions = [1, 3, 5] as const;
export type IceRounds = (typeof roundOptions)[number];
export const modKinds = ["bumper", "glatt", "wind", "kristall"] as const;
export type IceMod = (typeof modKinds)[number];
export type IceSetup = { rounds: IceRounds; mods: IceMod[] };
export type IcePhase = "setup" | "roundIntro" | "play" | "roundEnd" | "finished";

export const introTicks = 50, // 2,5 s
  modIntroTicks = 80, // 4 s, damit der Modifikator gelesen werden kann
  countTicks = 17, // je Zahl im Countdown 3-2-1
  endTicks = 70, // 3,5 s
  thawTicks = 1.5 * tps, // Vorlauf, wenn der Fernseher mitten in der Runde zurückkommt
  staleTicks = 8, // Stick ohne Update > 0,4 s gilt als losgelassen
  eventTicks = tps,
  maxEvents = 24;

// --- Physik (Spec 1.3) -----------------------------------------------------------------------
export const bodyRadius = 0.55,
  substeps = 4,
  dead = 0.12,
  topSpeed = 13;
export type Surface = { accel: number; drag: number };
export const plainIce: Surface = { accel: 9, drag: 1.8 },
  slickIce: Surface = { accel: 5, drag: 1 };
export const bounce = { e: 0.9, soft: 0.8, power: 1.35, loud: 1 };
export const dash = {
  speed: 9,
  ticks: 5,
  exit: 0.7, // Tempo-Anteil, wenn er niemanden trifft
  cool: 50,
  wish: 3, // so viele Ticks gilt ein zu früher Druck noch
};

// --- Scholle (Spec 1.4) ----------------------------------------------------------------------
export const radii = [7.2, 6, 4.8, 3.6, 2.4, 1.4] as const;
export const core = radii[radii.length - 1];
export const ringTicks = 8 * tps,
  warnTicks = 2.5 * tps,
  holdTicks = 6 * tps,
  meltTicks = 10 * tps;
export const startRadius = (players: number) => (players >= 5 ? radii[0] : radii[1]);

// safe: Kante, die gerade gilt. next: künftige Kante, nur in der Warnphase. crack: 0..1 bis zum Bruch.
export type IceFloe = { start: number; safe: number; next?: number; crack?: number };

// Zustand der Scholle `t` Ticks nach „LOS!“. Hängt nur von der Zeit ab, das Ende einer Runde steht also fest.
export function floeAt(start: number, t: number): IceFloe {
  const first = (radii as readonly number[]).indexOf(start);
  const breaks = radii.length - 1 - first;
  const broken = Math.floor(t / ringTicks);
  const warned = (into: number, length: number) => (into - (length - warnTicks)) / warnTicks;
  if (broken < breaks) {
    const safe = radii[first + broken];
    const crack = warned(t % ringTicks, ringTicks);
    return crack < 0 ? { start, safe } : { start, safe, next: radii[first + broken + 1], crack };
  }
  const rest = t - breaks * ringTicks;
  if (rest < holdTicks) {
    const crack = warned(rest, holdTicks);
    return crack < 0 ? { start, safe: core } : { start, safe: core, next: 0, crack };
  }
  return { start, safe: Math.max(0, core * (1 - (rest - holdTicks) / meltTicks)), next: 0, crack: 1 };
}

// --- Kante und Wertung (Spec 1.5, 1.6) ---------------------------------------------------------
export const edgeTicks = 4, // so viele Ticks in Folge draußen, dann fällt die Figur
  creditTicks = 3 * tps, // so lange nach der letzten Berührung zählt ein Sturz als KO
  survivorPoints = 3,
  tiePoints = 1,
  knockPoints = 1;

// --- Runden-Modifikatoren (Spec 1.7) -------------------------------------------------------------
export const modTexts: Record<IceMod, { title: string; text: string }> = {
  bumper: { title: "Eisberg-Bumper", text: "Eispfeiler schleudern jeden zurück, der dagegen rutscht." },
  glatt: { title: "Spiegelglatt", text: "Kaum Halt: Bremsen und Lenken dauern viel länger." },
  wind: { title: "Polarwind", text: "Böen schieben alle über das Eis. Der Pfeil zeigt, wohin." },
  kristall: { title: "Schwergewicht-Kristall", text: "Aufsammeln macht sechs Sekunden lang doppelt so schwer." },
};
export type Spot = { x: number; z: number };
export const bumper = {
  radius: 0.6,
  few: 3, // Abstand zur Mitte bis vier Spieler: ein Pfeiler
  many: 4.2, // ab fünf Spielern: zwei Pfeiler
  gain: 1.1,
  min: 6, // so schnell prallt mindestens ab, wer den Pfeiler berührt
};
export const gust = { first: 5 * tps, every: 7 * tps, warn: tps, blow: 2.5 * tps, push: 2.5 };
export const crystal = {
  first: 4 * tps,
  again: 8 * tps, // nach dem Aufsammeln
  reach: 0.9,
  clear: 2, // so weit weg von allen Figuren, soweit Platz ist
  inset: 0.5, // Abstand zur (künftigen) Kante
  ticks: 6 * tps,
  mass: 2,
};

// --- Reaktionen und Spaß-Titel (Spec 1.6, 2.1) ---------------------------------------------------
export const emoteKinds = ["jubel", "spott", "brrr", "autsch"] as const;
export type IceEmote = (typeof emoteKinds)[number];
export const emoteTexts: Record<IceEmote, string> = {
  jubel: "Jaaa!",
  spott: "Haha!",
  brrr: "Brrr!",
  autsch: "Autsch!",
};
export const emoteTicks = tps; // höchstens eine Reaktion je Sekunde und Platz

export const saveTicks = 2, // so lange draußen und zurück gilt als Kantenrettung
  saveGap = tps; // höchstens eine je Sekunde
export type IceTitle = "eisbrecher" | "akrobat" | "platscher";
export type IceAward = { title: IceTitle; seats: number[]; value: number };
export const awardTexts: Record<IceTitle, { title: string; one: string; many: string }> = {
  eisbrecher: { title: "Eisbrecher", one: "Rauswurf", many: "Rauswürfe" },
  akrobat: { title: "Kanten-Akrobat", one: "Rettung an der Kante", many: "Rettungen an der Kante" },
  platscher: { title: "Eigen-Platscher", one: "Bad ganz ohne Hilfe", many: "Bäder ganz ohne Hilfe" },
};

// --- Protokoll (Spec 2) ------------------------------------------------------------------------
export type IceCommand =
  | { type: "setup"; setup: IceSetup }
  | { type: "begin" }
  | { type: "finish" } // nur bei `waiting`
  | { type: "dash" }
  | { type: "emote"; emote: IceEmote };

export type IceBodyState = "in" | "edge" | "out";
export type IceBody = {
  seat: number;
  x: number;
  z: number;
  yaw: number; // Blickrichtung (cos, sin) auf (x, z)
  state: IceBodyState;
  dash: boolean;
  cool: number; // Restticks der Abklingzeit
  heavy?: number; // Restticks als Schwergewicht
};

export type IceEvent = { id: number; tick: number } & (
  | { kind: "dash"; seat: number }
  | { kind: "hit"; a: number; b: number; x: number; z: number; power: number }
  | { kind: "bump"; seat: number; post: number; x: number; z: number; power: number } // power: Tempo danach
  | { kind: "save"; seat: number }
  | { kind: "gust"; x: number; z: number } // Ankündigung, der Schub folgt eine Sekunde später
  | { kind: "kristall"; seat: number; x: number; z: number }
  | { kind: "emote"; seat: number; emote: IceEmote }
  | { kind: "crack"; radius: number }
  | { kind: "break"; radius: number }
  | { kind: "splash"; seat: number; x: number; z: number; vx: number; vz: number; by?: number }
);

export type IceSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  alive: boolean; // steht in dieser Runde noch auf dem Eis
};

type IceBase = {
  id: string;
  phase: IcePhase;
  round: number; // 0 im Setup
  rounds: IceRounds;
  paused: boolean; // Fernseher getrennt
  waiting: boolean; // Rundenende, aber weniger als zwei verbunden
  count?: number; // 3, 2, 1: vor „LOS!“ und in `play` im Vorlauf nach einer Pause
  mod?: IceMod; // von roundIntro bis roundEnd
  seats: IceSeat[];
  gains?: { seat: number; points: number; survived: boolean }[]; // roundEnd
  falls?: { seat: number; by?: number }[]; // roundEnd, bei nur einer Runde auch finished; in Sturzreihenfolge
  champions?: number[]; // finished
  awards?: IceAward[]; // finished
  setup?: IceSetup & { problem?: string };
};
export type IceTvView = IceBase & {
  role: "tv";
  tick: number;
  floe?: IceFloe;
  bodies: IceBody[];
  bumpers?: Spot[];
  crystal?: Spot;
  wind?: Spot & { blowing: boolean }; // Richtung mit Länge 1
  guests: { seat: number; name: string; character: number }[]; // verbundene Zuschauer
  events: IceEvent[];
};
export type IcePadView = IceBase & {
  role: "pad";
  // Fehlt im Setup und bei Zuschauern. absent: in dieser Runde nicht aufgestellt.
  me?: { state: IceBodyState | "absent"; cool: number; heavy?: number; hits: number };
  emote?: { ready: boolean }; // nur für alle, die gerade reagieren dürfen
};
export type IceView = IceTvView | IcePadView;
