// Balloon Burst: Zustandsautomat setup → countdown → pump → reveal → roundEnd → countdown … → finished (Spec Kapitel 1 bis 4).
import { randomUUID } from "node:crypto";
import {
  balloonKinds,
  balloons,
  countdownMs,
  graceMs,
  holdMinMs,
  lagMs,
  minPlayers,
  revealTiming,
  roundEndMs,
  roundOptions,
  score,
  windowOf,
  type BalloonKind,
  type BalloonPhase,
  type BalloonResult,
  type BalloonRounds,
  type BalloonView,
} from "../shared/balloon.ts";
import { cryptoRng, shuffle, type Rng } from "./tavern/rng.ts";

type Person = { seat: number; name: string; character: number };
type Player = Person & { points: number };
// down: Eingang des Drückens in Serverzeit. holdMs: gewertete Haltedauer.
type Attempt = { done: boolean; down?: number; holdMs?: number };
type Secret = {
  kinds: BalloonKind[];
  burstMs: number;
  attempts: Map<number, Attempt>;
  results?: BalloonResult[]; // ab reveal
};

export type BalloonCarry = { rounds: BalloonRounds };
export type BalloonOptions = {
  rng?: Rng;
  now?: () => number; // monotone Serveruhr in ms
  timer?: boolean; // false: kein eigener Takt, Tests rufen tick() selbst auf
};

const tickMs = 100;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

// Erst jeder Typ einmal in zufälliger Reihenfolge, danach nie derselbe zweimal hintereinander.
export function planKinds(rng: Rng, rounds: BalloonRounds): BalloonKind[] {
  const kinds = shuffle(rng, balloonKinds).slice(0, rounds);
  while (kinds.length < rounds) {
    const others = balloonKinds.filter((kind) => kind !== kinds.at(-1));
    kinds.push(others[rng.int(others.length)]);
  }
  return kinds;
}

export function drawBurst(rng: Rng, kind: BalloonKind) {
  const { minMs, maxMs } = balloons[kind];
  return minMs + rng.int(maxMs - minMs + 1);
}

export class Balloon {
  readonly id = randomUUID();
  phase: BalloonPhase = "setup";
  step = 0;
  round = 0;
  private rounds: BalloonRounds;
  private players: Player[] = [];
  private phaseAt = 0; // Beginn der Phase; Pausen schieben ihn nach hinten
  private settled = false; // Punkte dieser Runde gebucht
  // Grenze, Haltedauern, Ergebnisse und kommende Ballons. Nur view() gibt daraus etwas weiter.
  #secret?: Secret;
  private readonly away = new Map<number, number>(); // Offline-Dauer je Platz
  private halted?: "tv" | "players";
  private last = 0; // letzter Takt
  private timer?: NodeJS.Timeout;
  private readonly rng: Rng;
  private readonly now: () => number;
  private readonly useTimer: boolean;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly push: (seat: number) => void;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    push: (seat: number) => void, // Ansicht nur für einen Platz
    previous?: BalloonCarry,
    options: BalloonOptions = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.push = push;
    this.rounds = previous?.rounds ?? 1;
    this.rng = options.rng ?? cryptoRng;
    this.now = options.now ?? (() => performance.now());
    this.useTimer = options.timer !== false;
  }

  carry(): BalloonCarry {
    return { rounds: this.rounds };
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  // Folgt direkt aus den Verbindungen: Ohne Fernseher oder ohne ein einziges Handy steht die Zeit.
  get paused(): "tv" | "players" | undefined {
    if (this.phase === "setup" || this.phase === "finished") return;
    if (!this.online(0)) return "tv";
    return this.players.some((p) => this.online(p.seat)) ? undefined : "players";
  }

  // --- Eingaben. `seat` kommt aus der Sitzung, alles andere ist ungeprüft. -------------------------
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "setup" && roundOptions.includes(a.rounds as BalloonRounds)) {
        this.rounds = a.rounds as BalloonRounds;
        this.notify();
      } else if (a.type === "begin") this.begin();
      return;
    }
    const attempt = this.#secret?.attempts.get(seat);
    if (this.phase !== "pump" || !attempt || attempt.done) return;
    if (a.type === "down") this.down(seat, attempt);
    else if (a.type === "up") this.up(seat, attempt, a.holdMs);
    else if (a.type === "cancel") this.release(seat, attempt);
  }

  // Beginn und Abbruch erfährt nur das eigene Handy.
  private down(seat: number, attempt: Attempt) {
    const arrival = this.now();
    if (attempt.down !== undefined || arrival >= this.phaseAt + windowOf(this.kind)) return;
    attempt.down = arrival;
    this.push(seat);
  }

  private release(seat: number, attempt: Attempt) {
    if (attempt.down === undefined) return;
    attempt.down = undefined;
    this.push(seat);
  }

  private up(seat: number, attempt: Attempt, holdMs: unknown) {
    if (attempt.down === undefined || typeof holdMs !== "number" || !Number.isFinite(holdMs) || holdMs < 0) return;
    const span = this.now() - attempt.down;
    this.lock(seat, attempt, clamp(holdMs, span - lagMs, span + lagMs));
    if (attempt.done && !this.close()) this.notify();
  }

  private lock(seat: number, attempt: Attempt, holdMs: number) {
    if (holdMs < holdMinMs) return this.release(seat, attempt);
    attempt.holdMs = Math.min(holdMs, balloons[this.kind].maxMs);
    attempt.done = true;
  }

  // --- Ablauf --------------------------------------------------------------------------------------
  private get kind() {
    return this.#secret!.kinds[this.round - 1];
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.players = players.map(({ seat, name, character }) => ({ seat, name, character, points: 0 }));
    this.last = this.now();
    if (this.useTimer) {
      this.timer = setInterval(() => this.tick(), tickMs);
      this.timer.unref();
    }
    this.deal(planKinds(this.rng, this.rounds), 1);
  }

  private enter(phase: BalloonPhase) {
    this.phase = phase;
    this.phaseAt = this.now();
    this.step++;
    this.notify();
  }

  // Neue Grenze, auch wenn dieselbe Runde nach einem Ausfall von vorn beginnt.
  private deal(kinds: BalloonKind[], round: number) {
    this.round = round;
    this.settled = false;
    this.away.clear();
    this.#secret = {
      kinds,
      burstMs: drawBurst(this.rng, kinds[round - 1]),
      attempts: new Map(this.players.map((p) => [p.seat, { done: false }])),
    };
    this.enter("countdown");
  }

  // Endet, sobald niemand mehr fehlt. Auf Getrennte wartet die Runde höchstens `graceMs`.
  private close() {
    const open = [...this.#secret!.attempts].some(
      ([seat, a]) => !a.done && (this.online(seat) || (this.away.get(seat) ?? 0) < graceMs),
    );
    if (open) return false;
    this.startReveal();
    return true;
  }

  // Alle Fristen hier hängen nur an der öffentlichen Spanne. An der Grenze selbst geschieht nichts, sonst wäre sie verraten.
  private watch() {
    const now = this.now();
    const { maxMs } = balloons[this.kind];
    const end = this.phaseAt + windowOf(this.kind);
    let changed = false;
    for (const [seat, a] of this.#secret!.attempts) {
      if (a.done || a.down === undefined) continue;
      if (!this.online(seat)) a.down = undefined;
      else if (now >= end + lagMs) this.lock(seat, a, end - a.down);
      else if (now - a.down >= maxMs + lagMs) this.lock(seat, a, maxMs);
      changed ||= a.done;
    }
    if (now >= end + lagMs) this.startReveal();
    else if (!this.close() && changed) this.notify();
  }

  private startReveal() {
    const secret = this.#secret!;
    secret.results = score(
      [...secret.attempts].map(([seat, { holdMs }]) => ({ seat, holdMs })),
      secret.burstMs,
    );
    this.enter("reveal");
  }

  private settle() {
    this.settled = true;
    for (const { seat, points } of this.#secret!.results!) this.players.find((p) => p.seat === seat)!.points += points;
    this.notify();
  }

  // Der Takt prüft nur Fristen, gewertet wird immer mit der genauen Eingangszeit.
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
      // Aus dem Halten gerissen: Dieselbe Runde beginnt mit neuer Grenze von vorn.
      if (fresh && (this.phase === "countdown" || this.phase === "pump")) return this.deal(this.#secret!.kinds, this.round);
      this.notify();
    }
    if (paused) return;
    for (const { seat } of this.players)
      if (this.online(seat)) this.away.delete(seat);
      else this.away.set(seat, (this.away.get(seat) ?? 0) + passed);
    const elapsed = now - this.phaseAt;
    if (this.phase === "countdown") {
      if (elapsed >= countdownMs) this.enter("pump");
    } else if (this.phase === "pump") this.watch();
    else if (this.phase === "reveal") {
      if (!this.settled && elapsed >= revealTiming.settleAt) this.settle();
      if (elapsed < revealTiming.total) return;
      if (this.round < this.rounds) return this.enter("roundEnd");
      this.dispose();
      this.enter("finished");
    } else if (elapsed >= roundEndMs) this.deal(this.#secret!.kinds, this.round + 1);
  }

  // Einzige Stelle, an der Geheimes eine Ansicht erreicht (Spec 4.5). Jedes Feld wird einzeln freigegeben.
  view(seat: number): BalloonView {
    const { phase, settled } = this;
    const secret = this.#secret;
    // Der Fernseher löst auf, die Handys erfahren das Ergebnis erst danach.
    const open = secret?.results && (seat === 0 || settled) ? secret : undefined;
    const shared = {
      id: this.id,
      step: this.step,
      phase,
      paused: this.paused,
      rounds: this.rounds,
      round: this.round,
      balloon: secret && this.kind,
      seats: (phase === "setup" ? this.roster().map((p) => ({ ...p, points: 0 })) : this.players).map((p) => ({
        seat: p.seat,
        name: p.name,
        character: p.character,
        online: this.online(p.seat),
        points: p.points,
        done: !!secret?.attempts.get(p.seat)?.done,
      })),
      results: open?.results,
      burstMs: open?.burstMs,
    };
    if (seat) {
      const attempt = secret?.attempts.get(seat);
      const state = attempt?.done ? "done" : attempt?.down === undefined ? "ready" : "holding";
      return { role: "pad", ...shared, me: attempt && { state } };
    }
    return {
      role: "tv",
      ...shared,
      clock: secret && { now: this.now(), phaseAt: this.phaseAt },
      settled: settled || undefined,
    };
  }
}
