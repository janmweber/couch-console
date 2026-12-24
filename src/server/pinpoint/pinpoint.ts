// Punktlandung: Zustandsautomat setup → intro → play → reveal → intro … → finished (Spec Kapitel 1, 3 und 4).
import { randomUUID } from "node:crypto";
import {
  cliffDrop,
  cliffMargin,
  cliffRest,
  fallMs,
  flowOf,
  glassMl,
  graceMs,
  holdMaxMs,
  holdMinMs,
  inputOf,
  introMs,
  judge,
  lagMs,
  leadMs,
  minPlayers,
  restMs,
  revealTiming,
  roundOptions,
  rushMs,
  windowMs,
  type CliffRun,
  type PinDiscipline,
  type PinPhase,
  type PinResult,
  type PinRounds,
  type PinView,
} from "../../shared/pinpoint.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { planCourse, planOrder, type Course } from "./plan.ts";

type Person = { seat: number; name: string; character: number };
type Player = Person & { points: number };
// tap: ms nach dem Start. down: Eingang des Drückens in Serverzeit. hold: gewertete Haltedauer.
type Attempt = { done: boolean; tap?: number; down?: number; hold?: number };
type Secret = { order: PinDiscipline[]; course: Course; attempts: Map<number, Attempt>; results: PinResult[] };

export type PinCarry = { rounds: PinRounds };
export type PinOptions = {
  rng?: Rng;
  now?: () => number; // monotone Serveruhr in ms
  timer?: boolean; // false: kein eigener Takt, Tests rufen tick() selbst auf
};

const tickMs = 50;
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export class Pinpoint {
  readonly id = randomUUID();
  readonly now: () => number;
  phase: PinPhase = "setup";
  step = 0;
  round = 0;
  private rounds: PinRounds;
  private players: Player[] = [];
  private phaseAt = 0; // Beginn der Phase; Pausen schieben ihn nach hinten
  private startAt = 0; // Start von play, kurz nach dem Phasenwechsel
  private rush = false;
  private settled = false; // Punkte dieser Disziplin gebucht
  // Rundenwerte, Haltedauern, Ergebnisse und kommende Disziplinen. Nur view() gibt daraus etwas weiter.
  #secret?: Secret;
  private readonly away = new Map<number, number>(); // Offline-Dauer je Platz
  private halted?: "tv" | "players";
  private last = 0; // letzter Takt
  private timer?: NodeJS.Timeout;
  private readonly rng: Rng;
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
    previous?: PinCarry,
    options: PinOptions = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.push = push;
    this.rounds = previous?.rounds ?? 5;
    this.rng = options.rng ?? cryptoRng;
    this.now = options.now ?? (() => performance.now());
    this.useTimer = options.timer !== false;
  }

  carry(): PinCarry {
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
      if (a.type === "setup" && roundOptions.includes(a.rounds as PinRounds)) {
        this.rounds = a.rounds as PinRounds;
        this.notify();
      } else if (a.type === "begin") this.begin();
      return;
    }
    const secret = this.#secret;
    const attempt = secret?.attempts.get(seat);
    if (this.phase !== "play" || !secret || !attempt || attempt.done) return;
    if (inputOf[secret.course.discipline] === "tap") {
      if (a.type === "tap") this.tap(attempt, a.at);
    } else if (a.type === "down") this.down(seat, attempt);
    else if (a.type === "up") this.up(seat, attempt, a.holdMs);
    else if (a.type === "cancel") this.release(seat, attempt);
  }

  // Es zählt der Zeitpunkt der Berührung, höchstens `lagMs` vor dem Eingang und nie in der Zukunft.
  private tap(attempt: Attempt, at: unknown) {
    const arrival = this.now();
    if (at !== undefined && (typeof at !== "number" || !Number.isFinite(at))) return;
    const t = (at === undefined ? arrival : clamp(at, arrival - lagMs, arrival)) - this.startAt;
    if (t < 0 || t >= cliffDrop(this.cliff())) return;
    attempt.tap = t;
    attempt.done = true;
    this.notify();
  }

  // Beginn und Abbruch erfährt nur das eigene Handy.
  private down(seat: number, attempt: Attempt) {
    const arrival = this.now();
    if (attempt.down !== undefined || arrival >= this.startAt + windowMs) return;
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
    if (attempt.done && !this.closeHold()) this.notify();
  }

  private lock(seat: number, attempt: Attempt, holdMs: number) {
    if (holdMs < holdMinMs) return this.release(seat, attempt);
    attempt.hold = Math.min(holdMs, holdMaxMs);
    attempt.done = true;
  }

  // --- Ablauf --------------------------------------------------------------------------------------
  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.players = players.map(({ seat, name, character }) => ({ seat, name, character, points: 0 }));
    this.last = this.now();
    if (this.useTimer) {
      this.timer = setInterval(() => this.tick(), tickMs);
      this.timer.unref();
    }
    this.deal(planOrder(this.rng, this.rounds), 1);
  }

  private enter(phase: PinPhase) {
    this.phase = phase;
    this.phaseAt = this.now();
    this.step++;
    this.notify();
  }

  // Neue Werte für eine Disziplin, auch wenn sie nach einem Ausfall von vorn beginnt.
  private deal(order: PinDiscipline[], round: number) {
    this.round = round;
    this.rush = this.settled = false;
    this.away.clear();
    this.#secret = {
      order,
      course: planCourse(this.rng, order[round - 1]),
      attempts: new Map(this.players.map((p) => [p.seat, { done: false }])),
      results: [],
    };
    this.enter("intro");
  }

  private cliff(): CliffRun {
    const { demo, target } = this.#secret!.course;
    if (demo.kind !== "cliff") throw Error("Falsche Disziplin");
    return { v: demo.v, skid: demo.skid, edge: target };
  }

  // Tippen: endet, wenn alle stehen oder abgestürzt sind. Wer nicht tippt, gilt erst nach dem WLAN-Ausgleich als gescheitert.
  private closeTap() {
    const run = this.cliff();
    const t = this.now() - this.startAt;
    const attempts = [...this.#secret!.attempts.values()];
    let changed = false;
    for (const a of attempts)
      if (!a.done && t > cliffDrop(run) + lagMs) changed = a.done = true;
    const end = Math.max(
      ...attempts.map(({ tap }) => {
        const fell = tap === undefined || cliffMargin(run, tap) < 0;
        return cliffRest(run, tap) + (fell ? fallMs : 0);
      }),
    );
    if (attempts.every((a) => a.done) && t >= end + restMs) this.startReveal();
    else if (changed) this.notify();
  }

  // Halten: endet, sobald niemand mehr fehlt. Auf Getrennte wartet die Runde höchstens `graceMs`.
  private closeHold() {
    const open = [...this.#secret!.attempts].some(
      ([seat, a]) => !a.done && (this.online(seat) || (this.away.get(seat) ?? 0) < graceMs),
    );
    if (open) return false;
    this.startReveal();
    return true;
  }

  private watchHold() {
    const now = this.now();
    const end = this.startAt + windowMs;
    let changed = false;
    for (const [seat, a] of this.#secret!.attempts) {
      if (a.done || a.down === undefined) continue;
      if (!this.online(seat)) a.down = undefined;
      else if (now - a.down >= holdMaxMs) this.lock(seat, a, holdMaxMs);
      else if (now >= end + lagMs) this.lock(seat, a, end - a.down);
      changed ||= a.done;
    }
    if (now >= end + lagMs) return this.startReveal();
    if (this.closeHold()) return;
    if (!this.rush && now >= end - rushMs) changed = this.rush = true;
    if (changed) this.notify();
  }

  private startReveal() {
    const secret = this.#secret!;
    const { discipline, demo, target } = secret.course;
    const results = [...secret.attempts].map(([seat, { tap, hold }]) => {
      let value: number | undefined;
      if (demo.kind === "cliff") value = tap === undefined ? undefined : cliffMargin(this.cliff(), tap);
      else value = hold === undefined ? undefined : (100 * glassMl(flowOf(demo), hold)) / target;
      return { seat, value, ...judge(discipline, value) };
    });
    const best = Math.max(...results.map((r) => r.points));
    secret.results = results.map((r) => ({ ...r, winner: best > 0 && r.points === best }));
    this.enter("reveal");
  }

  private settle() {
    this.settled = true;
    for (const { seat, points } of this.#secret!.results) this.players.find((p) => p.seat === seat)!.points += points;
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
      // Aus dem Timing gerissen: dieselbe Disziplin beginnt mit neuen Werten von vorn.
      if (fresh && (this.phase === "intro" || this.phase === "play")) return this.deal(this.#secret!.order, this.round);
      this.notify();
    }
    if (paused) return;
    for (const { seat } of this.players)
      if (this.online(seat)) this.away.delete(seat);
      else this.away.set(seat, (this.away.get(seat) ?? 0) + passed);
    const { order, course } = this.#secret!;
    const input = inputOf[course.discipline];
    const elapsed = now - this.phaseAt;
    if (this.phase === "intro") {
      if (elapsed < introMs) return;
      this.startAt = now + leadMs;
      this.enter("play");
    } else if (this.phase === "play") {
      if (input === "tap") this.closeTap();
      else this.watchHold();
    } else {
      const { settleAt, total } = revealTiming[input];
      if (!this.settled && elapsed >= settleAt) this.settle();
      if (elapsed < total) return;
      if (this.round < order.length) return this.deal(order, this.round + 1);
      this.dispose();
      this.enter("finished");
    }
  }

  // Einzige Stelle, an der Geheimes eine Ansicht erreicht (Spec 4.5). Jedes Feld wird einzeln freigegeben.
  view(seat: number): PinView {
    const { phase, settled } = this;
    const secret = this.#secret;
    const active = secret && phase !== "setup" && phase !== "finished" ? secret : undefined;
    const shared = {
      id: this.id,
      step: this.step,
      phase,
      paused: this.paused,
      rounds: secret?.order.length ?? this.rounds,
      round: this.round,
      seats: (phase === "setup" ? this.roster().map((p) => ({ ...p, points: 0 })) : this.players).map((p) => ({
        seat: p.seat,
        name: p.name,
        character: p.character,
        online: this.online(p.seat),
        points: p.points,
        done: !!active?.attempts.get(p.seat)?.done,
      })),
      discipline: active?.course.discipline,
      facts: active?.course.facts,
      results: active && phase === "reveal" && (seat === 0 || settled) ? active.results : undefined,
    };
    if (seat) {
      const attempt = active?.attempts.get(seat);
      const member = this.players.some((p) => p.seat === seat);
      const tried = attempt?.tap !== undefined || attempt?.hold !== undefined;
      const state = attempt?.done ? (tried ? "done" : "missed") : attempt?.down === undefined ? "ready" : "holding";
      return { role: "pad", ...shared, me: member ? { state } : undefined };
    }
    if (!active) return { role: "tv", ...shared };
    const started = phase === "play" || phase === "reveal";
    const { discipline, demo, target } = active.course;
    return {
      role: "tv",
      ...shared,
      clock: { now: this.now(), phaseAt: this.phaseAt, startAt: started ? this.startAt : undefined },
      demo,
      target: started ? target : undefined,
      taps:
        started && inputOf[discipline] === "tap"
          ? [...active.attempts].flatMap(([seat, { tap }]) => (tap === undefined ? [] : [{ seat, t: tap }]))
          : undefined,
      rush: (phase === "play" && this.rush) || undefined,
      settled: settled || undefined,
    };
  }
}
