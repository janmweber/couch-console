import { estimates, nearest } from "./estimate.ts";
import { randomInt, randomUUID } from "node:crypto";
import { categories, minPlayers, rounds, type Category, type QuizState } from "../shared/protocol.ts";
import { questions } from "./questions.ts";

function draw(topics: readonly Category[], previous: Set<string>) {
  const piles = topics.map((category) =>
    shuffle(questions[category].filter(([text]) => !previous.has(text))).map(
      ([question, ...values]) => {
        const options = shuffle(values);
        return {
          category,
          question,
          options,
          correct: options.indexOf(values[0]),
        };
      },
    ),
  );
  // Pro Durchgang eine Frage aus jedem gewählten Thema.
  const cards = [];
  while (cards.length < rounds) {
    for (const pile of shuffle(piles)) {
      const card = pile.pop();
      if (card) cards.push(card);
    }
    if (!piles.some((p) => p.length)) break;
  }
  return cards.slice(0, rounds);
}
function shuffle<T>(values: T[]) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
// Haben im Quiz alle geantwortet, bleibt so lange Zeit, die Antwort noch zu ändern.
const lastCall = 3000;
export class Quiz {
  readonly id = randomUUID();
  phase: QuizState["phase"] = "setup";
  private round = 1;
  private mode: QuizState["mode"];
  topics: readonly Category[]; // leer: alle Themen gemischt
  private asked: Set<string>; // Fragen der letzten Partie kommen nicht gleich wieder
  private deck: {
    category?: Category;
    question: string;
    options: string[];
    correct: number;
  }[] = [];
  private winners = new Set<number>();

  private answers = new Map<number, number>();
  private scores: { name: string; seat: number; points: number }[] = [];
  private roster: () => { name: string; seat: number }[];
  private notify: () => void;
  private online: (seat: number) => boolean;
  private timer?: NodeJS.Timeout;
  private next?: NodeJS.Timeout;
  private closing?: NodeJS.Timeout;
  private deadline = 0;

  constructor(
    roster: () => { name: string; seat: number }[],
    notify: () => void,
    online: (seat: number) => boolean,
    mode: QuizState["mode"] = "quiz",
    previous?: Quiz,
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.mode = mode;
    this.topics = previous?.topics ?? [];
    this.asked = new Set(previous?.deck.map((q) => q.question));
  }

  // Vom Fernseher, nur in der Vorphase. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  command(seat: number, id: unknown, action: unknown) {
    if (seat !== 0 || id !== this.id || this.phase !== "setup") return;
    const { type, topics } = (action ?? {}) as { type?: unknown; topics?: unknown };
    if (type === "begin") this.begin();
    else if (type === "setup" && this.mode === "quiz" && Array.isArray(topics)) {
      // Feste Reihenfolge, keine Dopplungen; alle einzeln gewählt ist dasselbe wie gemischt.
      const chosen = categories.filter((c) => topics.includes(c));
      if (chosen.length !== topics.length) return;
      this.topics = chosen.length === categories.length ? [] : chosen;
      this.notify();
    }
  }

  // Wer jetzt verbunden ist, spielt mit.
  begin() {
    if (this.phase !== "setup") return;
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.deck =
      this.mode === "estimate"
        ? shuffle(estimates)
            .slice(0, rounds)
            .map(([question, correct]) => ({ question, correct, options: [] }))
        : draw(this.topics.length ? this.topics : categories, this.asked);
    this.scores = players.map(({ name, seat }) => ({ name, seat, points: 0 }));
    this.ask();
    this.notify();
  }
  // Vorzeitiges Ende durch den Host: Frist und Übergang zur nächsten Frage anhalten.
  dispose() {
    clearInterval(this.timer);
    clearTimeout(this.next);
    clearTimeout(this.closing);
  }
  private get current() {
    return this.deck[this.round - 1];
  }
  private ask() {
    this.phase = "question";
    this.answers.clear();
    this.winners.clear();
    this.closing = undefined;
    this.deadline = performance.now() + 15000;
    this.timer = setInterval(() => {
      if (performance.now() >= this.deadline) this.reveal();
      else this.notify();
    }, 1000).unref();
  }
  view(seat: number): QuizState {
    if (this.phase === "setup")
      return {
        id: this.id,
        round: this.round,
        phase: this.phase,
        mode: this.mode,
        topics: this.topics,
        question: "",
        options: [],
        seconds: 0,
        // In der Vorphase kommen und gehen noch Leute.
        scores: this.roster().map(({ name, seat }) => ({ name, seat, points: 0, answered: false })),
      };
    const open = this.phase === "question";
    const { question, options, correct } = this.current;
    return {
      id: this.id,
      round: this.round,
      phase: this.phase,
      mode: this.mode,
      category: this.current.category,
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
      // Tipps im Schätzspiel sind endgültig, Quizantworten bis zum Zeitablauf änderbar.
      (this.mode === "estimate" && this.answers.has(seat)) ||
      !this.scores.some((p) => p.seat === seat)
    )
      return;
    if (performance.now() >= this.deadline) return this.reveal();
    this.answers.set(seat, choice);
    if (this.answers.size === this.scores.length) {
      if (this.mode === "estimate") return this.reveal();
      // Einmalig: Weitere Änderungen verlängern die Nachfrist nicht.
      if (!this.closing) {
        const now = performance.now();
        this.deadline = Math.min(this.deadline, now + lastCall);
        this.closing = setTimeout(
          () => this.reveal(),
          this.deadline - now,
        ).unref();
      }
    }
    this.notify();
  }
  private reveal() {
    clearInterval(this.timer);
    clearTimeout(this.closing);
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
    this.next = setTimeout(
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
