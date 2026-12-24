import { randomInt, randomUUID } from "node:crypto";
import { cleanText } from "../../shared/cah.ts";
import {
  applyInk,
  chooseMs,
  drawerPoints,
  guessPauseMs,
  guessPoints,
  hintsAt,
  judge,
  langs,
  letterSpots,
  maskOf,
  maxGuess,
  minPlayers,
  paintMs,
  readInk,
  revealMs,
  rushMs,
  type ScribbleLang,
  type ScribbleLast,
  type ScribblePhase,
  type ScribbleProblem,
  type ScribbleSetup,
  type ScribbleStroke,
  type ScribbleTick,
  type ScribbleView,
} from "../../shared/scribble.ts";
import { cryptoRng, shuffle } from "../tavern/rng.ts";
import { defaultPack, keyOf, loadCustom, offer, packs, packsFor, type Pack } from "./words.ts";

type Candidate = { seat: number; name: string; character: number };
type Player = Candidate & { points: number };

// Was eine Revanche übernimmt: Optionen und schon gezeichnete Wörter.
export type ScribbleCarry = { setup: ScribbleSetup; used: Set<string> };

const tickMs = 250;
export const graceMs = 10_000; // so lange wartet das Bild auf einen getrennten Zeichner
const tickerSize = 5;

// skribbl.io: setup → (choose → paint → reveal) je Zug → … → finished.
export class Scribble {
  readonly id = randomUUID();
  phase: ScribblePhase = "setup";
  private setup: ScribbleSetup;
  private readonly packs: Pack[];
  private readonly used: Set<string>;
  private readonly drawn = new Set<string>(); // Wörter dieser Partie
  private readonly candidates: Candidate[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  // Schickt die vollständige Ansicht an nur einen Platz. Striche und Fehltipps gehen so nicht an alle.
  private readonly push: (seat: number) => void;
  private players: Player[] = [];
  private order: number[] = []; // Zeichner aller Züge
  private turn = 0; // Index in `order`
  private step = 0;
  private left = 0;
  private total = 0;
  // Der laufende Zug. Wort und Auswahl verlassen den Server vor reveal nur Richtung Zeichner, siehe view().
  private options: string[] = [];
  private word = "";
  private strokes: ScribbleStroke[] = [];
  private readonly shown = new Set<number>(); // aufgedeckte Stellen im Wort
  private gone = 0; // so lange ist der Zeichner am Stück getrennt
  private readonly solved = new Map<number, number>(); // Platz → Punkte
  private readonly last = new Map<number, ScribbleLast>();
  private readonly guessed = new Map<number, number>(); // Platz → Restzeit beim letzten Tipp
  private ticker: ScribbleTick[] = [];
  private ticks = 0;
  private gains: { seat: number; points: number }[] = [];
  private timer?: NodeJS.Timeout;

  constructor(
    players: Candidate[],
    notify: () => void,
    online: (seat: number) => boolean,
    push: (seat: number) => void,
    previous?: ScribbleCarry,
  ) {
    this.candidates = players.map(({ seat, name, character }) => ({ seat, name, character }));
    this.notify = notify;
    this.online = online;
    this.push = push;
    const custom = loadCustom();
    this.packs = custom ? [...packs, custom] : [...packs];
    this.setup = previous?.setup ?? { lang: "de", packs: [defaultPack.de], rounds: 1 };
    // Das eigene Pack kann seit der letzten Partie verschwunden sein.
    const { lang } = this.setup;
    const chosen = this.setup.packs.filter((id) => this.available(lang).some((p) => p.id === id));
    this.setup = { ...this.setup, packs: chosen.length ? chosen : [defaultPack[lang]] };
    this.used = previous?.used ?? new Set();
  }

  carry(): ScribbleCarry {
    return { setup: { ...this.setup, packs: [...this.setup.packs] }, used: new Set(this.used) };
  }

  dispose() {
    clearInterval(this.timer);
  }

  private get playing() {
    return this.phase === "choose" || this.phase === "paint" || this.phase === "reveal";
  }

  private get drawer() {
    return this.playing ? this.order[this.turn] : undefined;
  }

  // Ohne Fernseher sieht niemand das Bild: Dann ruht die Partie.
  private get paused() {
    return this.playing && !this.online(0);
  }

  // Zeichnen und Raten braucht zwei. Nur die letzte Auflösung läuft auch allein in den Endstand.
  private get waiting() {
    if (!this.playing || (this.phase === "reveal" && this.turn + 1 >= this.order.length)) return false;
    return this.players.filter((p) => this.online(p.seat)).length < 2;
  }

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (a.type === "skip") this.skip();
      else if (this.phase !== "setup") return;
      else if (a.type === "setup") this.configure(a.setup);
      else if (a.type === "begin") this.begin();
      return;
    }
    if (this.waiting) return;
    const drawing = seat === this.drawer;
    if (this.phase === "choose") {
      if (drawing && a.type === "choose") this.choose(a.index);
    } else if (this.phase === "paint") {
      if (drawing) this.draw(a);
      else if (a.type === "guess") this.guess(seat, a.text);
    }
  }

  // ---------- Setup ----------
  private available(lang: ScribbleLang) {
    return packsFor(this.packs, lang);
  }

  private configure(input: unknown) {
    if (!input || typeof input !== "object") return;
    const { lang: value, packs: ids, rounds } = input as Record<string, unknown>;
    const lang = value as ScribbleLang;
    if (!langs.includes(lang) || (rounds !== 1 && rounds !== 2) || !Array.isArray(ids)) return;
    // Ein Sprachwechsel setzt die Packs auf den Standard der Sprache.
    let chosen = [defaultPack[lang]];
    if (lang === this.setup.lang) {
      chosen = this.available(lang)
        .map((p) => p.id)
        .filter((id) => ids.includes(id));
      if (!chosen.length || chosen.length !== ids.length) return;
    }
    this.setup = { lang, packs: chosen, rounds };
    this.notify();
  }

  // Jedes Wort einmal, auch wenn das eigene Pack ein mitgeliefertes wiederholt.
  private pool() {
    const words = this.available(this.setup.lang)
      .filter((p) => this.setup.packs.includes(p.id))
      .flatMap((p) => p.words);
    return [...new Map(words.map((word) => [keyOf(word), word])).values()];
  }

  private problem(): ScribbleProblem | undefined {
    const count = this.candidates.filter((c) => this.online(c.seat)).length;
    if (count < minPlayers) return "players";
    // Auch der letzte Zug braucht noch drei Wörter zur Wahl.
    if (this.pool().length < count * this.setup.rounds + 2) return "words";
  }

  private begin() {
    if (this.problem()) return;
    this.players = this.candidates
      .filter((c) => this.online(c.seat))
      .map((c) => ({ ...c, points: 0 }));
    const once = shuffle(cryptoRng, this.players.map((p) => p.seat));
    this.order = this.setup.rounds === 2 ? [...once, ...once] : once;
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.startTurn();
  }

  // ---------- Züge ----------
  private enter(phase: ScribblePhase, ms: number) {
    this.phase = phase;
    this.step++;
    this.left = this.total = ms;
    this.notify();
  }

  private startTurn() {
    this.options = offer(this.pool(), this.used, this.drawn);
    this.word = "";
    this.strokes = [];
    this.shown.clear();
    this.gone = 0;
    this.solved.clear();
    this.last.clear();
    this.guessed.clear();
    this.ticker = [];
    this.gains = [];
    this.enter("choose", chooseMs);
  }

  private choose(index: unknown) {
    const word = typeof index === "number" ? this.options[index] : undefined;
    if (!word) return;
    this.word = word;
    this.used.add(keyOf(word));
    this.drawn.add(keyOf(word));
    this.enter("paint", paintMs);
  }

  private nextTurn() {
    this.turn++;
    if (this.turn < this.order.length) return this.startTurn();
    this.dispose();
    this.enter("finished", 0);
  }

  private skip() {
    if (this.phase === "paint") this.closeTurn();
    else if (this.phase === "choose" || this.phase === "reveal") this.nextTurn();
  }

  // ---------- Zeichnen ----------
  private draw(action: Record<string, unknown>) {
    if (action.type === "ink") {
      const ink = readInk(action);
      if (!ink || !applyInk(this.strokes, ink)) return;
    } else if (action.type === "undo") {
      if (!this.strokes.pop()) return;
    } else if (action.type === "clear") {
      if (!this.strokes.length) return;
      this.strokes = [];
    } else return;
    this.push(0);
  }

  // ---------- Raten ----------
  // Verbundene Rater, die noch suchen.
  private open() {
    return this.players.filter(
      ({ seat }) => seat !== this.drawer && this.online(seat) && !this.solved.has(seat),
    ).length;
  }

  private guess(seat: number, input: unknown) {
    const text = cleanText(input);
    if (text === undefined || [...text].length > maxGuess) return;
    if (!this.players.some((p) => p.seat === seat) || this.solved.has(seat)) return;
    // Ein Takt Spielraum, weil die Uhr nur in ganzen Takten zählt.
    if ((this.guessed.get(seat) ?? Infinity) - this.left < guessPauseMs - tickMs) return;
    this.guessed.set(seat, this.left);
    const result = judge(text, this.word);
    const points = result === "hit" ? guessPoints(this.left, this.total) : undefined;
    this.last.set(seat, { n: (this.last.get(seat)?.n ?? 0) + 1, result, text, points });
    if (points !== undefined) {
      this.solved.set(seat, points);
      this.announce({ seat });
      if (!this.closeIfDone()) this.notify();
      return;
    }
    if (result === "miss") {
      this.announce({ seat, text });
      this.push(0);
    }
    this.push(seat);
  }

  private announce(entry: Omit<ScribbleTick, "n">) {
    this.ticker = [...this.ticker, { n: ++this.ticks, ...entry }].slice(-tickerSize);
  }

  private closeIfDone(): boolean {
    if (this.phase !== "paint" || !this.solved.size || this.open()) return false;
    this.closeTurn();
    return true;
  }

  private closeTurn() {
    const own = drawerPoints(this.solved.size, this.open());
    this.gains = [...this.solved].map(([seat, points]) => ({ seat, points }));
    if (own) this.gains.push({ seat: this.order[this.turn], points: own });
    for (const { seat, points } of this.gains)
      this.players.find((p) => p.seat === seat)!.points += points;
    this.enter("reveal", revealMs);
  }

  private tick() {
    if (this.paused || this.waiting || this.closeIfDone()) return;
    this.left -= tickMs;
    if (this.phase === "paint") {
      this.gone = this.online(this.order[this.turn]) ? 0 : this.gone + tickMs;
      if (this.gone >= graceMs) return this.closeTurn();
    }
    if (this.left > 0) {
      const rush = this.phase === "paint" && this.left <= rushMs && this.left + tickMs > rushMs;
      if (this.hint() || rush) this.notify(); // `rush` einmal, für die Musik am TV
      return;
    }
    if (this.phase === "paint") this.closeTurn();
    else if (this.phase === "choose" && this.online(this.order[this.turn]))
      this.choose(randomInt(this.options.length));
    else this.nextTurn(); // Auflösung vorbei oder Zeichner nicht zurückgekommen
  }

  // Deckt auf, was laut Uhr fällig ist. `true` heißt: Die Maske hat sich geändert.
  private hint(): boolean {
    if (this.phase !== "paint") return false;
    const due = hintsAt(this.word, this.left, this.total) - this.shown.size;
    if (due <= 0) return false;
    const hidden = letterSpots(this.word).filter((i) => !this.shown.has(i));
    for (const i of shuffle(cryptoRng, hidden).slice(0, due)) this.shown.add(i);
    return true;
  }

  // Einzige Stelle für Ansichten. Felder werden einzeln aufgebaut, damit nichts Geheimes mitrutscht:
  // Auswahl und Wort stehen vor reveal nur in `me` des Zeichners, „knapp daneben“ nur beim eigenen Platz.
  view(seat: number): ScribbleView {
    const { phase, drawer } = this;
    const painting = phase === "paint";
    const shown = painting || phase === "reveal";
    const tv = seat === 0;
    const list: (Candidate & { points?: number })[] =
      phase === "setup" ? this.candidates : this.players;
    const view: ScribbleView = {
      id: this.id,
      lang: this.setup.lang,
      phase,
      step: this.step,
      paused: this.paused,
      waiting: this.waiting,
      turn: Math.min(this.turn + 1, this.order.length),
      turns: this.order.length,
      clock:
        phase === "choose" || painting
          ? { left: Math.max(0, this.left), total: this.total }
          : undefined,
      seats: list.map((p) => ({
        seat: p.seat,
        name: p.name,
        character: p.character,
        online: this.online(p.seat),
        points: p.points ?? 0,
        solved: shown ? this.solved.has(p.seat) : undefined,
      })),
      drawer,
      mask: painting ? maskOf(this.word, this.shown) : undefined,
      strokes: tv && shown ? this.strokes : undefined,
      ticker: tv && painting ? this.ticker : undefined,
      reveal: phase === "reveal" ? { word: this.word, gains: this.gains } : undefined,
    };
    if (phase === "finished") {
      const most = Math.max(...this.players.map((p) => p.points));
      view.champions = this.players.filter((p) => p.points === most).map((p) => p.seat);
    }
    if (phase === "setup")
      view.setup = {
        lang: this.setup.lang,
        packs: [...this.setup.packs],
        rounds: this.setup.rounds,
        available: this.available(this.setup.lang).map((p) => ({
          id: p.id,
          title: p.title,
          note: p.note,
          count: p.words.length,
        })),
        problem: this.problem(),
      };
    if (!tv && list.some((p) => p.seat === seat)) {
      const drawing = seat === drawer;
      view.me = {
        options: drawing && phase === "choose" ? [...this.options] : undefined,
        word: drawing && painting ? this.word : undefined,
        strokes: drawing && painting ? this.strokes : undefined,
        last: !drawing && painting ? this.last.get(seat) : undefined,
      };
    }
    return view;
  }
}
