// Bowser's Big Blast: Zustandsautomat setup → pick → suspense → safe | explode → pick … → roundEnd → finished (Spec 1.2).
import { randomUUID } from "node:crypto";
import {
  awayMs,
  explodeMs,
  freshMs,
  graceMs,
  looks,
  minPlayers,
  nextSeat,
  pickMs,
  plungersFor,
  roundEndMs,
  roundOptions,
  safeMs,
  suspenseMs,
  type BlastAuto,
  type BlastPhase,
  type BlastRounds,
  type BlastView,
} from "../../shared/blast.ts";
import { cryptoRng, shuffle, type Rng } from "../tavern/rng.ts";

type Person = { seat: number; name: string; character: number };
type Player = Person & { points: number };
export type BlastOptions = { rng?: Rng; arm?: (count: number) => number }; // `arm` nur für Tests

const tickMs = 100;

export class Blast {
  readonly id = randomUUID();
  phase: BlastPhase = "setup";
  step = 0;
  rounds: BlastRounds;
  private round = 0;
  private players: Player[] = []; // fest ab „Los geht’s“, in Sitzreihenfolge
  private out: number[] = [];
  private plungers: { look: number; used: boolean }[] = [];
  // Der scharfe Zünder steht ab Beginn des Zyklus fest. Keine Ansicht, kein Log und kein Getter gibt ihn heraus.
  #armedIndex = -1;
  private first = 0; // Index der Person, die Runde 1 beginnt
  private turn?: number;
  private pressed?: number;
  private auto?: BlastAuto;
  private readonly away = new Map<number, number>(); // je Platz: wie lange am Stück getrennt, in ms
  private limit?: number;
  private elapsed = 0; // Spielzeit der laufenden Phase in ms, in ganzen Ticks
  private ticked = 0; // performance.now(), zu dem der letzte Tick fällig war
  private timer?: NodeJS.Timeout;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private readonly arm: (count: number) => number;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    rounds: BlastRounds = 1,
    { rng = cryptoRng, arm = (count) => rng.int(count) }: BlastOptions = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.rounds = rounds;
    this.rng = rng;
    this.arm = arm;
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  // Folgt direkt aus den Verbindungen: Ohne Fernseher oder ganz ohne Mitspieler steht alles.
  private get paused(): "tv" | "players" | undefined {
    if (this.phase === "setup" || this.phase === "finished") return;
    if (!this.online(0)) return "tv";
    return this.players.some((p) => this.online(p.seat)) ? undefined : "players";
  }

  // Spielzeit der Phase, genauer als der Takt.
  private now() {
    if (!this.timer || this.paused) return this.elapsed;
    return this.elapsed + Math.min(tickMs, Math.max(0, performance.now() - this.ticked));
  }

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "begin") this.begin();
      else if (a.type === "setup" && roundOptions.includes(a.rounds as BlastRounds)) {
        this.rounds = a.rounds as BlastRounds;
        this.notify();
      }
      return;
    }
    if (this.phase !== "pick" || seat !== this.turn || a.type !== "press") return;
    if (typeof a.plunger === "number" && this.open().includes(a.plunger)) this.press(a.plunger);
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.players = players
      .map(({ seat, name, character }) => ({ seat, name, character, points: 0 }))
      .sort((a, b) => a.seat - b.seat);
    this.first = this.rng.int(players.length);
    this.startTimer();
    this.newRound();
  }

  // Verspätete Intervalle holen bis zu 5 Ticks nach, sonst liefe die Spielzeit den Anzeigen hinterher.
  private startTimer() {
    this.ticked = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      for (let n = 0; n < 5 && this.timer && now - this.ticked >= tickMs; n++) {
        this.ticked += tickMs;
        this.tick();
      }
      if (now - this.ticked >= tickMs) this.ticked = now;
    }, tickMs);
    this.timer.unref();
  }

  private enter(phase: BlastPhase, limit?: number) {
    this.phase = phase;
    this.limit = limit;
    this.elapsed = 0;
    this.step++;
    this.notify();
  }

  private open() {
    return this.plungers.flatMap((p, i) => (p.used ? [] : [i]));
  }

  // Jede Runde beginnt eine Person später als die vorige.
  private newRound() {
    this.out = [];
    this.round++;
    this.newCycle(this.players[(this.first + this.round - 1) % this.players.length].seat);
  }

  private newCycle(seat: number) {
    const count = plungersFor(this.players.length - this.out.length);
    this.plungers = shuffle(this.rng, looks.map((_, look) => look))
      .slice(0, count)
      .map((look) => ({ look, used: false }));
    this.#armedIndex = this.arm(count);
    this.startTurn(seat, freshMs);
  }

  private startTurn(seat: number, extra = 0) {
    this.turn = seat;
    this.pressed = this.auto = undefined;
    this.enter("pick", pickMs + extra);
  }

  // Bis zum Ende der Spannungspause darf nichts erkennen lassen, ob es knallt: Entschieden wird erst in resolve().
  private press(plunger: number, auto?: BlastAuto) {
    const limit = suspenseMs(this.open().length);
    this.plungers[plunger].used = true;
    this.pressed = plunger;
    this.auto = auto;
    this.enter("suspense", limit);
  }

  private resolve() {
    if (this.pressed !== this.#armedIndex) return this.enter("safe", safeMs);
    // Ein Punkt für jede Person, die man in dieser Runde überlebt hat.
    this.player(this.turn!).points += this.out.length;
    this.out.push(this.turn!);
    const left = this.players.filter((p) => !this.out.includes(p.seat));
    if (left.length === 1) left[0].points += this.out.length;
    this.enter("explode", explodeMs);
  }

  private player(seat: number) {
    return this.players.find((p) => p.seat === seat)!;
  }

  private next() {
    return nextSeat(this.players.map((p) => p.seat), this.out, this.turn!);
  }

  private afterBlast() {
    this.pressed = this.auto = undefined;
    if (this.players.length - this.out.length > 1) return this.newCycle(this.next());
    if (this.round < this.rounds) return this.enter("roundEnd", roundEndMs);
    this.dispose();
    this.enter("finished");
  }

  private pressAny(auto: BlastAuto) {
    const open = this.open();
    this.press(open[this.rng.int(open.length)], auto);
  }

  private tick() {
    if (this.paused) return;
    for (const { seat } of this.players) this.away.set(seat, this.online(seat) ? 0 : (this.away.get(seat) ?? 0) + tickMs);
    this.elapsed += tickMs;
    if (this.phase === "pick" && this.elapsed >= awayMs && this.away.get(this.turn!)! >= graceMs) return this.pressAny("away");
    if (this.limit === undefined || this.elapsed < this.limit) return;
    if (this.phase === "pick") this.pressAny("time");
    else if (this.phase === "suspense") this.resolve();
    else if (this.phase === "safe") this.startTurn(this.next());
    else if (this.phase === "explode") this.afterBlast();
    else if (this.phase === "roundEnd") this.newRound();
  }

  // Einzige Stelle für Ansichten. Bis auf `me` sehen Fernseher, Mitspieler und Zuschauer dasselbe.
  view(seat: number): BlastView {
    const { phase, players } = this;
    const people = phase === "setup" ? this.roster().map((p) => ({ ...p, points: 0 })) : players;
    const view: BlastView = {
      id: this.id,
      step: this.step,
      phase,
      paused: this.paused,
      rounds: this.rounds,
      round: this.round,
      elapsed: Math.round(this.now()),
      limit: this.limit,
      plungers: this.plungers.map(({ look, used }) => ({ look, used })),
      turn: this.turn,
      pressed: this.pressed,
      auto: this.auto,
      seats: people.map(({ seat, name, character, points }) => ({ seat, name, character, online: this.online(seat), points })),
      out: [...this.out],
      guests: phase === "setup" ? 0 : this.roster().filter((p) => !players.some((q) => q.seat === p.seat)).length,
    };
    if (seat && players.some((p) => p.seat === seat))
      view.me = { canPress: phase === "pick" && seat === this.turn && !this.paused };
    return view;
  }
}
