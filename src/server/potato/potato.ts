// Heiße Kartoffel: Zustandsautomat setup → countdown → solve → aim → flight → solve … → finished, im K.O. mit boom vor jeder
// neuen Kartoffel (Spec 1.2).
import { randomUUID } from "node:crypto";
import {
  autoMs,
  boomMs,
  countdownMs,
  flightMs,
  graceMs,
  lockMs,
  minPlayers,
  modes,
  type PotatoMode,
  type PotatoPhase,
  type PotatoView,
  type TaskKind,
} from "../../shared/potato.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { heatAt, isOver, makeFuse, type Fuse } from "./fuse.ts";
import { check, makeTask, nextKind, projectTask, totalOf, type Task } from "./tasks.ts";

type Person = { seat: number; name: string; character: number };
type Player = Person & { throws: number; last?: TaskKind; away: number }; // away: ms am Stück getrennt
export type PotatoOptions = { rng?: Rng; fuse?: () => Fuse }; // nur für Tests

const tickMs = 100;

export class Potato {
  readonly id = randomUUID();
  phase: PotatoPhase = "setup";
  step = 0;
  mode: PotatoMode;
  players: Player[] = []; // fest ab „Los geht’s“
  private out: number[] = [];
  // Bleibt hier: Nach außen geht nur die Stufe aus heatAt().
  #fuse?: { parts: Fuse; burnt: number };
  #task?: Task;
  private holder?: number;
  private flight?: { from: number; to: number };
  private done = 0;
  private misses = 0;
  private lockedUntil = 0; // Spielzeit in solve
  private piloted = 0; // so lange löst der Autopilot schon, in ms
  private elapsed = 0; // Spielzeit der laufenden Phase in ms, in ganzen Ticks
  private ticked = 0; // performance.now(), zu dem der letzte Tick fällig war
  private timer?: NodeJS.Timeout;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private readonly fuse: () => Fuse;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    mode: PotatoMode = "single",
    { rng = cryptoRng, fuse = () => makeFuse(rng, this.mode) }: PotatoOptions = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.mode = mode;
    this.rng = rng;
    this.fuse = fuse;
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  // Folgt direkt aus den Verbindungen: Ohne Fernseher oder ganz ohne Mitspieler steht alles, auch die Zündzeit.
  private get paused(): "tv" | "players" | undefined {
    if (this.phase === "setup" || this.phase === "finished") return;
    if (!this.online(0)) return "tv";
    return this.players.some((p) => this.online(p.seat)) ? undefined : "players";
  }

  // Hat gerade jemand die Kartoffel, der seit der Schonfrist getrennt ist? Wer zurück ist, spielt sofort selbst weiter.
  private get auto() {
    if ((this.phase !== "solve" && this.phase !== "aim") || this.online(this.holder!)) return false;
    return this.players.find((p) => p.seat === this.holder)!.away >= graceMs;
  }

  // Spielzeit der Phase, genauer als der Takt. Der Balken braucht das.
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
      else if (a.type === "setup" && modes.includes(a.mode as PotatoMode)) {
        this.mode = a.mode as PotatoMode;
        this.notify();
      }
      return;
    }
    if (seat !== this.holder) return;
    if (this.phase === "solve") this.solve(a);
    else if (this.phase === "aim" && a.type === "throw") this.throwTo(a.to);
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.players = players.map(({ seat, name, character }) => ({ seat, name, character, throws: 0, away: 0 }));
    this.startTimer();
    this.newPotato();
  }

  // Beginnt bei jemandem, der gerade verbunden ist.
  private newPotato() {
    const active = this.active();
    const there = active.filter((seat) => this.online(seat));
    const pool = there.length ? there : active;
    this.#fuse = { parts: this.fuse(), burnt: 0 };
    this.holder = pool[this.rng.int(pool.length)];
    this.enter("countdown");
  }

  private active() {
    return this.players.map((p) => p.seat).filter((seat) => !this.out.includes(seat));
  }

  // Verspätete Intervalle holen bis zu 5 Ticks nach, sonst liefe die Spielzeit der Uhr am Handy hinterher.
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

  private enter(phase: PotatoPhase) {
    this.phase = phase;
    this.elapsed = 0;
    this.step++;
    this.notify();
  }

  private startSolve(seat: number) {
    const player = this.players.find((p) => p.seat === seat)!;
    player.last = nextKind(this.rng, player.last);
    this.#task = makeTask(this.rng, player.last);
    this.holder = seat;
    this.flight = undefined;
    this.done = this.misses = this.lockedUntil = this.piloted = 0;
    this.enter("solve");
  }

  private solve(input: Record<string, unknown>) {
    const task = this.#task!;
    const now = this.now();
    if (now < this.lockedUntil || (input.type !== "stop" && input.at !== this.done)) return;
    const verdict = check(task, this.done, input, now);
    if (verdict === "void") return;
    if (verdict === "miss") {
      this.misses++;
      this.lockedUntil = now + lockMs;
      if (task.kind !== "math") this.done = 0; // Folgen beginnen von vorn
    } else if (++this.done >= totalOf(task)) return this.solved();
    // Auch nach einem Fehler eine neue Rechnung, damit Durchprobieren nicht schneller ist als Rechnen.
    if (task.kind === "math") this.#task = makeTask(this.rng, "math");
    this.notify();
  }

  private targets() {
    return this.active().filter((seat) => seat !== this.holder);
  }

  // Bei nur einem Ziel gibt es nichts zu wählen, dann fliegt die Kartoffel sofort.
  private solved() {
    this.#task = undefined;
    const targets = this.targets();
    if (targets.length === 1) this.throwTo(targets[0]);
    else this.enter("aim");
  }

  private throwTo(to: unknown) {
    const from = this.holder!;
    if (typeof to !== "number" || !this.targets().includes(to)) return;
    this.players.find((p) => p.seat === from)!.throws++;
    this.flight = { from, to };
    this.holder = undefined;
    this.enter("flight");
  }

  private explode(seat: number) {
    this.holder = seat;
    this.flight = this.#task = undefined;
    this.out.push(seat);
    if (this.mode === "ko" && this.active().length > 1) return this.enter("boom");
    this.dispose();
    this.enter("finished");
  }

  private tick() {
    if (this.paused) return;
    const piloted = this.auto;
    for (const p of this.players) p.away = this.online(p.seat) ? 0 : p.away + tickMs;
    this.elapsed += tickMs;
    if (this.phase === "countdown") {
      if (this.elapsed >= countdownMs) this.startSolve(this.holder!);
      else if (this.elapsed % 1000 === 0) this.notify();
      return;
    }
    if (this.phase === "boom") {
      if (this.elapsed >= boomMs) this.newPotato();
      return;
    }
    const fuse = this.#fuse!;
    const before = heatAt(fuse.parts, fuse.burnt);
    fuse.burnt++;
    const over = isOver(fuse.parts, fuse.burnt);
    if (this.flight) {
      // Der Abwurf fällt zwischen zwei Ticks, deshalb zählt erst der nächste volle. Läuft die Zündzeit im Flug ab,
      // merkt man davon bis zur Landung nichts; dann trifft es den Empfänger.
      if (this.elapsed >= flightMs + tickMs) return over ? this.explode(this.flight.to) : this.startSolve(this.flight.to);
    } else if (over) return this.explode(this.holder!);
    this.piloted = this.auto ? this.piloted + tickMs : 0;
    if (this.piloted >= autoMs) return this.autopilot();
    if (heatAt(fuse.parts, fuse.burnt) !== before || this.auto !== piloted) this.notify();
  }

  // Wirft für getrennte Mitspieler, möglichst zu jemandem, der da ist.
  private autopilot() {
    const targets = this.targets();
    const there = targets.filter((seat) => this.online(seat));
    const pool = there.length ? there : targets;
    this.#task = undefined;
    this.throwTo(pool[this.rng.int(pool.length)]);
  }

  // Einzige Stelle für Ansichten.
  view(seat: number): PotatoView {
    const { phase, players } = this;
    const people = phase === "setup" ? this.roster().map((p) => ({ ...p, throws: 0 })) : players;
    const view: PotatoView = {
      id: this.id,
      step: this.step,
      mode: this.mode,
      phase,
      paused: this.paused,
      auto: this.auto || undefined,
      elapsed: Math.round(this.now()),
      heat: this.#fuse ? heatAt(this.#fuse.parts, this.#fuse.burnt) : 0,
      holder: this.holder,
      flight: this.flight,
      seats: people.map(({ seat, name, character, throws }) => ({ seat, name, character, online: this.online(seat), throws })),
      guests: phase === "setup" ? 0 : this.roster().filter((p) => !players.some((q) => q.seat === p.seat)).length,
      out: [...this.out],
    };
    if (phase === "solve") {
      const { kind } = this.#task!;
      view.doing = { kind, done: this.done, total: totalOf(this.#task!), misses: this.misses };
    }
    if (seat && players.some((p) => p.seat === seat)) {
      view.me = {};
      if (seat === this.holder && phase === "solve") view.me.task = projectTask(this.#task!);
      if (seat === this.holder && phase === "aim") view.me.targets = this.targets();
    }
    return view;
  }
}
