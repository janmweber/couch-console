// Augen auf! (Spec: docs/eyes-open-spec.md): Typen und Spielwerte für Server, Fernseher und Handy.

export const minPlayers = 2;
export const roundOptions = [3, 5, 7] as const;
export type EyesRounds = (typeof roundOptions)[number];

export const introMs = 2_000;
export const readyMs = 8_000; // so lange wartet intro höchstens, bis die Szene am Fernseher steht
export const answerMs = 12_000;
export const lateMs = 300; // Nachlauf nach Anzeige 0
export const graceMs = 3_000; // so lange hält ein getrenntes Handy die anderen in answer höchstens auf
export const revealMs = 6_000;
export const settleMs = 2_500; // ab hier gelten die Punkte, und die Handys erfahren ihr Ergebnis
export const rushMs = 5_000; // Restzeit, ab der es drängt
export const cutMs = 1_000; // Vorhang zwischen Vorher und Nachher
export const swapMs = 1_200; // so lange stehen Vorher und Nachher in der Auflösung abwechselnd
export const quiet = { before: 800, after: 600 }; // direkt nach und vor dem Vorhang passiert nichts

export const basePoints = 600;
export const bonusPoints = 400;
// Punkte für die richtige Antwort bei `left` ms Restzeit.
export const pointsFor = (left: number, finale: boolean) =>
  (basePoints + Math.round((bonusPoints * Math.min(answerMs, Math.max(0, left))) / answerMs)) * (finale ? 2 : 1);

type Range = readonly [min: number, max: number];
export type EyesLevel = {
  sight: number; // Sichtzeit einer einzelnen Szene
  compare: readonly [a: number, b: number]; // Sichtzeiten im Vergleich
  actors: number;
  props: number;
  species: number;
  pets: Range;
  balloons: Range;
  acts: number;
  passes: number;
  passMs: number; // Dauer einer Durchfahrt
};
// Eskalation (Spec 1.3).
export const levels = {
  1: { sight: 8_000, compare: [4_500, 3_500], actors: 4, props: 8, species: 1, pets: [3, 5], balloons: [3, 4], acts: 1, passes: 1, passMs: 2_800 },
  2: { sight: 6_500, compare: [4_000, 3_000], actors: 5, props: 11, species: 2, pets: [5, 8], balloons: [4, 6], acts: 2, passes: 2, passMs: 2_800 },
  3: { sight: 5_500, compare: [3_500, 2_500], actors: 6, props: 14, species: 3, pets: [7, 10], balloons: [5, 8], acts: 3, passes: 3, passMs: 2_200 },
} as const satisfies Record<number, EyesLevel>;
export type EyesStage = keyof typeof levels;
// Stufe je Runde. Die letzte ist immer das Finale auf Stufe 3.
const course: Record<EyesRounds, readonly EyesStage[]> = { 3: [1, 2, 3], 5: [1, 1, 2, 2, 3], 7: [1, 1, 2, 2, 3, 3, 3] };
export const stageOf = (round: number, rounds: EyesRounds): EyesStage => course[rounds][round - 1] ?? 3;

export type EyesPhase = "setup" | "intro" | "watch" | "answer" | "reveal" | "finished";
export type EyesBeat = "a" | "cut" | "b";
export type EyesTask = "count" | "event" | "detail" | "missing" | "diff";
// Aufgaben je Stufe. Was doppelt steht, kommt doppelt so oft: Zum Ende hin überwiegt der Vergleich.
export const pools: Record<EyesStage, readonly EyesTask[]> = {
  1: ["count", "detail"],
  2: ["count", "detail", "event", "missing", "diff"],
  3: ["count", "detail", "event", "missing", "missing", "diff", "diff"],
};

// Rot/Grün und Blau/Lila sind Paare: In den Antworten steht aus jedem höchstens eine Farbe (Spec 2.2).
export const colorGroups = [["rot", "gruen"], ["blau", "lila"], ["gelb"], ["weiss"]] as const;
export type EyesColor = (typeof colorGroups)[number][number];

// Ballons hängen vor hellen Wänden und Himmel: nur kräftige Farben, aus jedem Paar höchstens eine je Szene.
export const balloonGroups = [["rot", "gruen"], ["blau", "lila"], ["gelb"]] as const satisfies readonly (readonly EyesColor[])[];

export type EyesSet = "party" | "markt" | "park";
export type EyesPet = "hund" | "schildkroete" | "papagei" | "taube" | "huhn" | "ente" | "igel" | "eichhoernchen";
export type EyesProp =
  | "kuchen"
  | "geschenk"
  | "teekanne"
  | "vase"
  | "radio"
  | "globus"
  | "kaktus"
  | "pokal"
  | "wanduhr"
  | "schild"
  | "dartscheibe"
  | "stehlampe"
  | "gitarre"
  | "trommel"
  | "koffer"
  // Marktplatz
  | "brezel"
  | "kuerbis"
  | "kaeserad"
  | "waage"
  | "giesskanne"
  | "blumentopf"
  | "milchkanne"
  | "apfelkorb"
  | "kranz"
  | "sonnenschirm"
  | "schubkarre"
  | "drehorgel"
  | "fass"
  // Stadtpark
  | "melone"
  | "picknickkorb"
  | "thermoskanne"
  | "kamera"
  | "limonade"
  | "vogelhaus"
  | "rettungsring"
  | "fussball"
  | "regenschirm"
  | "laterne"
  | "angel"
  | "schlauchboot"
  | "segelboot";
export type EyesKind = EyesProp | EyesPet | "ballon";
export type EyesVehicle = "auto" | "bus" | "fahrrad" | "traktor" | "roller" | "eiswagen";
export type EyesWear = "zylinder" | "krone" | "kochmuetze";
export type EyesSign = "stern" | "herz" | "mond" | "blitz";
export type EyesActKind = "steal" | "topple" | "drop" | "release" | "juggle" | "dance" | "hop";

export type EyesItem = { id: number; kind: EyesKind; at: number; color?: EyesColor; sign?: EyesSign }; // at = Stellplatz
export type EyesActor = { who: number; at: number; wears?: EyesWear }; // who = Figur 0..7, je höchstens einmal
export type EyesAct = { kind: EyesActKind; who: number; item?: number; t: number; ms: number }; // t ab Szenenbeginn
export type EyesPass = { kind: EyesVehicle; color: EyesColor; dir: 1 | -1; t: number; ms: number };
export type EyesPlan = {
  set: EyesSet;
  items: EyesItem[];
  actors: EyesActor[];
  acts: EyesAct[];
  passes: EyesPass[];
};

// Worauf die Auflösung zeigt.
export type EyesTarget =
  | { type: "items"; ids: number[] }
  | { type: "act"; index: number }
  | { type: "pass"; index: number }
  | { type: "actor"; who: number }
  | { type: "change"; a?: number; b?: number; who?: number }; // Requisite in A bzw. B oder umgesetzte Figur

export type EyesOption = { text: string; color?: EyesColor; character?: number };

export type EyesAction =
  | { type: "setup"; rounds: EyesRounds }
  | { type: "begin" }
  | { type: "ready" }
  | { type: "lock"; choice: number };

export type EyesSeat = {
  seat: number;
  name: string;
  character: number;
  online: boolean;
  points: number;
  locked: boolean;
};
export type EyesReveal = {
  correct: number;
  settled: boolean;
  answers: { seat: number; choice?: number; points: number }[];
  scene?: { a: EyesPlan; b?: EyesPlan; target: EyesTarget; elapsed: number }; // nur Fernseher
};
export type EyesView = {
  id: string;
  step: number;
  phase: EyesPhase;
  round: number;
  rounds: EyesRounds;
  finale: boolean;
  paused?: "tv" | "players";
  clock?: { left: number; total: number }; // nur answer
  seats: EyesSeat[];
  problem?: string; // setup: warum „Los geht’s“ gesperrt ist
  ask?: { text: string; options: EyesOption[] }; // answer, reveal
  stage?: { beat: EyesBeat; elapsed: number; plan: EyesPlan }; // nur Fernseher: intro, watch
  reveal?: EyesReveal; // Fernseher ab reveal, Handys ab settled
  champions?: number[]; // finished
  me?: { locked: boolean }; // fehlt bei Zuschauern
};
