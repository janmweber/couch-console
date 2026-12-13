import { estimates, nearest } from "./estimate.ts";
import { randomInt, randomUUID } from "node:crypto";
import { rounds, type QuizState } from "../shared/protocol.ts";

// Die erste Antwort ist richtig. Die Reihenfolge wird vor der Ausgabe gemischt.
const questions: [string, string, string, string, string][] = [
  [
    "Welche Hauptstadt liegt am Fluss Tajo?",
    "Lissabon",
    "Madrid",
    "Rom",
    "Athen",
  ],
  [
    "Welcher Planet dreht sich am schnellsten um die eigene Achse?",
    "Jupiter",
    "Merkur",
    "Erde",
    "Mars",
  ],
  [
    "Welches Tier hat drei Herzen?",
    "Oktopus",
    "Delfin",
    "Seepferdchen",
    "Seestern",
  ],
  [
    "Welche Farbe hat die Haut eines Eisbären?",
    "Schwarz",
    "Weiß",
    "Rosa",
    "Blau",
  ],
  [
    "Wie viele Tasten hat ein modernes Standardklavier?",
    "88",
    "72",
    "84",
    "96",
  ],
  ["Was misst man in Hertz?", "Frequenz", "Spannung", "Leistung", "Druck"],
  [
    "Wer malte „Die Sternennacht“ von 1889?",
    "Vincent van Gogh",
    "Claude Monet",
    "Edvard Munch",
    "Paul Klee",
  ],
  ["Wie viele Kanten hat ein Würfel?", "12", "6", "8", "16"],
  [
    "Welches Land hat die längste Küstenlinie der Welt?",
    "Kanada",
    "Australien",
    "Indonesien",
    "Norwegen",
  ],
  [
    "Woraus wird Tofu hergestellt?",
    "Sojabohnen",
    "Kichererbsen",
    "Reis",
    "Weizen",
  ],
  ["Welche Zahl ist eine Primzahl?", "37", "39", "49", "51"],
  [
    "Welches Element trägt das Symbol K?",
    "Kalium",
    "Kohlenstoff",
    "Kupfer",
    "Kalzium",
  ],
  [
    "In welcher Stadt fanden 1896 die ersten Olympischen Spiele der Neuzeit statt?",
    "Athen",
    "Paris",
    "London",
    "Rom",
  ],
  [
    "Welcher dieser Vögel kann rückwärts fliegen?",
    "Kolibri",
    "Schwalbe",
    "Pinguin",
    "Spatz",
  ],
  [
    "Welcher Ozean liegt zwischen Afrika und Australien?",
    "Indischer Ozean",
    "Pazifik",
    "Atlantik",
    "Arktischer Ozean",
  ],
  [
    "Wie heißt der größte Mond des Saturn?",
    "Titan",
    "Europa",
    "Ganymed",
    "Triton",
  ],
  [
    "Welches Instrument hat üblicherweise sechs Saiten?",
    "Gitarre",
    "Violine",
    "Cello",
    "Ukulele",
  ],
  [
    "Welches dieser Lebensmittel ist botanisch eine Beere?",
    "Banane",
    "Erdbeere",
    "Himbeere",
    "Kirsche",
  ],
  [
    "Wie viele Minuten dauert ein reguläres Handballspiel der Erwachsenen ohne Pausen?",
    "60",
    "45",
    "80",
    "90",
  ],
  [
    "Welcher Buchstabe kommt im deutschen Alphabet direkt vor Q?",
    "P",
    "R",
    "O",
    "S",
  ],
];
function shuffle<T>(values: T[]) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export class Quiz {
  readonly id = randomUUID();
  phase: QuizState["phase"] = "question";
  private round = 1;
  private mode: QuizState["mode"];
  private deck: { question: string; options: string[]; correct: number }[];
  private winners = new Set<number>();

  private answers = new Map<number, number>();
  private scores: { name: string; seat: number; points: number }[];
  private notify: () => void;
  private timer?: NodeJS.Timeout;
  private deadline = 0;

  constructor(
    players: { name: string; seat: number }[],
    notify: () => void,
    mode: QuizState["mode"] = "quiz",
  ) {
    this.mode = mode;
    this.deck =
      mode === "estimate"
        ? shuffle(estimates)
            .slice(0, rounds)
            .map(([question, correct]) => ({ question, correct, options: [] }))
        : shuffle(questions)
            .slice(0, rounds)
            .map(([question, ...values]) => {
              const options = shuffle(values);
              return { question, options, correct: options.indexOf(values[0]) };
            });
    this.scores = players.map(({ name, seat }) => ({ name, seat, points: 0 }));
    this.notify = notify;
    this.ask();
  }
  private get current() {
    return this.deck[this.round - 1];
  }
  private ask() {
    this.phase = "question";
    this.answers.clear();
    this.winners.clear();
    this.deadline = performance.now() + 15000;
    this.timer = setInterval(() => {
      if (performance.now() >= this.deadline) this.reveal();
      else this.notify();
    }, 1000).unref();
  }
  view(seat: number): QuizState {
    const open = this.phase === "question";
    const { question, options, correct } = this.current;
    return {
      id: this.id,
      round: this.round,
      phase: this.phase,
      mode: this.mode,
      question,
      options,
      seconds: open
        ? Math.max(0, Math.ceil((this.deadline - performance.now()) / 1000))
        : 0,
      choice: this.answers.get(seat),
      correct: open ? undefined : correct,
      scores: this.scores.map((p) => ({
        ...p,
        answered: this.answers.has(p.seat),
        guess:
          !open && this.mode === "estimate"
            ? this.answers.get(p.seat)
            : undefined,
        right: open ? undefined : this.winners.has(p.seat),
      })),
    };
  }
  answer(seat: number, id: string, round: number, choice: number) {
    if (
      this.phase !== "question" ||
      this.id !== id ||
      this.round !== round ||
      !Number.isInteger(choice) ||
      choice < 0 ||
      choice >=
        (this.mode === "estimate" ? 1000000000 : this.current.options.length) ||
      this.answers.has(seat) ||
      !this.scores.some((p) => p.seat === seat)
    )
      return;
    if (performance.now() >= this.deadline) return this.reveal();
    this.answers.set(seat, choice);
    if (this.answers.size === this.scores.length) this.reveal();
    else this.notify();
  }
  private reveal() {
    clearInterval(this.timer);
    this.phase = "reveal";
    this.winners =
      this.mode === "estimate"
        ? nearest(this.answers, this.current.correct)
        : new Set(
            [...this.answers]
              .filter(([, choice]) => choice === this.current.correct)
              .map(([seat]) => seat),
          );
    for (const p of this.scores) if (this.winners.has(p.seat)) p.points++;
    setTimeout(
      () => {
        if (this.round === rounds) this.phase = "finished";
        else {
          this.round++;
          this.ask();
        }
        this.notify();
      },
      this.mode === "estimate" ? 5000 : 3500,
    ).unref();
    this.notify();
  }
}
