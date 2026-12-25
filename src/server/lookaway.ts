// Look Away: Zustandsautomat setup → choose → reveal → choose … → roundEnd → choose … → finished (Spec Kapitel 1 und 3).
import { randomUUID } from "node:crypto";
import {
  chooseMs,
  dirs,
  isDir,
  lagMs,
  leadOf,
  maxTakts,
  minPlayers,
  modes,
  openCount,
  resolve,
  revealMs,
  roundEndMs,
  roundOptions,
  type LookDir,
  type LookMode,
  type LookPhase,
  type LookResult,
  type LookRounds,
  type LookView,
} from "../shared/lookaway.ts";
import { cryptoRng, shuffle, type Rng } from "./tavern/rng.ts";

type Person = { seat: number; name: string; character: number };
type Player = Person & { alive: boolean; points: number; place?: number };

export type LookCarry = { mode: LookMode; rounds: LookRounds };
export type LookOptions = {
  rng?: Rng;
  now?: () => number; // monotone Serveruhr in ms
  timer?: boolean; // false: kein eigener Takt, Tests rufen tick() selbst auf
};

const tickMs = 50;

export class LookAway {
  readonly id = randomUUID();
  phase: LookPhase = "setup";
  step = 0;
  private mode: LookMode;
  private rounds: LookRounds;
  private round = 0;
  private takt = 0;
  private players: Player[] = []; // fest ab „Los geht’s“
  private blocked: LookDir[] = [];
  private queue: number[] = []; // Reihenfolge der Fänger, je Runde ausgelost; leer gegen den Ansager
  private catcher?: number; // Platz des Fängers in diesem Takt
  // Die Wahlen dieses Takts. Nur reveal() liest sie; view() nennt höchstens, wer schon gewählt hat.
  #looks = new Map<number, LookDir>();
  private result?: LookResult;
  private phaseAt = 0; // Beginn der Phase; Pausen schieben ihn nach hinten
  private halted?: "tv" | "players";
  private last = 0; // letzter Takt der Uhr
  private timer?: NodeJS.Timeout;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private readonly now: () => number;
  private readonly useTimer: boolean;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: LookCarry,
    options: LookOptions = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.mode = previous?.mode ?? "caller";
    this.rounds = previous?.rounds ?? 1;
    this.rng = options.rng ?? cryptoRng;
    this.now = options.now ?? (() => performance.now());
    this.useTimer = options.timer !== false;
  }

  carry(): LookCarry {
    return { mode: this.mode, rounds: this.rounds };
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  // Folgt direkt aus den Verbindungen: Ohne Fernseher oder ohne ein einziges Handy steht die Zeit.
  private get paused(): "tv" | "players" | undefined {
    if (this.phase === "setup" || this.phase === "finished") return;
    if (!this.online(0)) return "tv";
    return this.players.some((p) => this.online(p.seat)) ? undefined : "players";
  }

  private get alive() {
    return this.players.filter((p) => p.alive);
  }

  private get open() {
    return dirs.filter((d) => !this.blocked.includes(d));
  }

  // --- Eingaben. `seat` kommt aus der Sitzung, alles andere ist ungeprüft. -------------------------
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "setup") this.configure(a);
      else if (a.type === "begin") this.begin();
    } else if (a.type === "look") this.choose(seat, a.dir);
  }

  private configure({ mode = this.mode, rounds = this.rounds }: Record<string, unknown>) {
    if (!modes.includes(mode as LookMode) || !roundOptions.includes(rounds as LookRounds)) return;
    this.mode = mode as LookMode;
    this.rounds = rounds as LookRounds;
    this.notify();
  }

  // Die erste Wahl gilt. Dass jemand gewählt hat, dürfen alle wissen, die Richtung niemand.
  private choose(seat: number, dir: unknown) {
    const elapsed = this.now() - this.phaseAt - leadOf(this.takt);
    if (this.phase !== "choose" || elapsed < 0 || elapsed >= chooseMs + lagMs) return;
    if (!isDir(dir) || !this.open.includes(dir) || this.#looks.has(seat)) return;
    if (!this.alive.some((p) => p.seat === seat)) return;
    this.#looks.set(seat, dir);
    this.notify();
  }

  // --- Ablauf --------------------------------------------------------------------------------------
  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.players = players.map(({ seat, name, character }) => ({ seat, name, character, alive: true, points: 0 }));
    this.last = this.now();
    if (this.useTimer) {
      this.timer = setInterval(() => this.tick(), tickMs);
      this.timer.unref();
    }
    this.startRound();
  }

  private enter(phase: LookPhase) {
    this.phase = phase;
    this.phaseAt = this.now();
    this.step++;
    this.notify();
  }

  private startRound() {
    this.round++;
    this.takt = 0;
    for (const p of this.players) {
      p.alive = true;
      p.place = undefined;
    }
    this.queue = this.mode === "catcher" ? shuffle(this.rng, this.players.map((p) => p.seat)) : [];
    this.startTakt();
  }

  private startTakt() {
    this.takt++;
    this.result = undefined;
    this.blocked = shuffle(this.rng, dirs).slice(openCount(this.takt));
    this.catcher = this.nextCatcher();
    this.openTakt();
  }

  // Ausgeschiedene fallen aus der Reihe, und wer dran ist, stellt sich wieder hinten an. Wer getrennt ist, wird
  // übersprungen und kommt nach der Rückkehr zuerst dran. Sind alle Überlebenden getrennt, bleibt es beim Vordersten.
  private nextCatcher() {
    const queue = this.queue.filter((seat) => this.alive.some((p) => p.seat === seat));
    const next = queue.find((seat) => this.online(seat)) ?? queue[0];
    if (next === undefined) return;
    this.queue = [...queue.filter((seat) => seat !== next), next];
    return next;
  }

  // Beginnt den laufenden Takt, nach einem Ausfall auch noch einmal: Dann verfallen alle Wahlen, Fänger und Sperren bleiben.
  private openTakt() {
    this.#looks.clear();
    this.enter("choose");
  }

  // „3!“: Erst jetzt entsteht die Richtung des Ansagers, vorher gibt es sie nirgends. Ein Fänger hat selbst gewählt.
  private reveal() {
    const { open, alive, catcher } = this;
    const pick = () => open[this.rng.int(open.length)];
    const caller = (catcher !== undefined && this.#looks.get(catcher)) || pick();
    const targets = alive.filter((p) => p.seat !== catcher);
    const looks = targets.map(({ seat }) => {
      const dir = this.#looks.get(seat);
      return { seat, dir: dir ?? pick(), auto: dir === undefined };
    });
    this.#looks.clear();
    const { caught, spared } = resolve(caller, looks, catcher === undefined);
    this.result = {
      caller,
      seats: looks.map(({ seat, dir, auto }) => ({
        seat,
        dir,
        caught: caught.includes(seat),
        ...(auto && { auto: true as const }),
      })),
      ...(spared && { spared: true as const }),
    };
    if (!spared) this.drop(alive, caught);
    this.enter("reveal");
  }

  // Punkte: wie viele Mitspieler in einem früheren Takt ausgeschieden sind. Wer gemeinsam fliegt, teilt sich den Platz.
  private drop(alive: Player[], caught: number[]) {
    for (const p of alive)
      if (caught.includes(p.seat)) {
        p.alive = false;
        p.place = alive.length - caught.length + 1;
        p.points += this.players.length - alive.length;
      }
  }

  private afterReveal() {
    const { alive } = this;
    if (alive.length > 1 && this.takt < maxTakts) return this.startTakt();
    for (const p of alive) {
      p.place = 1;
      p.points += this.players.length - alive.length;
    }
    this.result = undefined;
    if (this.round < this.rounds) return this.enter("roundEnd");
    this.dispose();
    this.enter("finished");
  }

  tick() {
    const now = this.now();
    const passed = now - this.last;
    this.last = now;
    if (this.phase === "setup" || this.phase === "finished") return;
    const { paused } = this;
    if (paused) this.phaseAt += passed;
    if (paused !== this.halted) {
      const fresh = !this.halted;
      this.halted = paused;
      // Aus dem Rhythmus gerissen: derselbe Takt beginnt von vorn.
      if (fresh && this.phase === "choose") return this.openTakt();
      this.notify();
    }
    if (paused) return;
    const elapsed = now - this.phaseAt;
    if (this.phase === "choose") {
      if (elapsed >= leadOf(this.takt) + chooseMs + lagMs) this.reveal();
    } else if (this.phase === "reveal") {
      if (elapsed >= revealMs) this.afterReveal();
    } else if (elapsed >= roundEndMs) this.startRound();
  }

  // Einzige Projektion und für alle Plätze dieselbe (Spec 3.3). Richtungen stehen nur in `look`, und das nur in reveal.
  view(_seat?: number): LookView {
    const { phase } = this;
    const setup = phase === "setup";
    const people: Player[] = setup ? this.roster().map((p) => ({ ...p, alive: true, points: 0 })) : this.players;
    const best = Math.max(...people.map((p) => p.points));
    return {
      id: this.id,
      step: this.step,
      phase,
      paused: this.paused,
      mode: this.mode,
      rounds: this.rounds,
      round: this.round,
      takt: this.takt,
      elapsed: setup || phase === "finished" ? 0 : Math.max(0, Math.round(this.now() - this.phaseAt)),
      blocked: [...this.blocked],
      catcher: phase === "choose" || phase === "reveal" ? this.catcher : undefined,
      seats: people.map((p) => ({
        seat: p.seat,
        name: p.name,
        character: p.character,
        online: this.online(p.seat),
        alive: p.alive,
        locked: phase === "choose" && this.#looks.has(p.seat),
        points: p.points,
        place: p.place,
      })),
      look: phase === "reveal" ? this.result : undefined,
      winners:
        phase === "roundEnd"
          ? people.filter((p) => p.place === 1).map((p) => p.seat)
          : phase === "finished"
            ? people.filter((p) => p.points === best).map((p) => p.seat)
            : undefined,
    };
  }
}
