// Blinde Stoppuhr: Zustandsautomat setup → countdown → run → reveal → (roundEnd → countdown …) → finished (Spec Kapitel 1 bis 3).
import { randomUUID } from "node:crypto";
import {
  countdownMs,
  judge,
  lagMs,
  minPlayers,
  overMs,
  restMs,
  revealMs,
  roundEndMs,
  roundOptions,
  settleAt,
  visibleMs,
  type SwNoise,
  type SwPhase,
  type SwResult,
  type SwRounds,
  type SwView,
} from "../../shared/stopwatch.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { planRound } from "./plan.ts";

type Person = { seat: number; name: string; character: number };
type Player = Person & { points: number };
type Secret = {
  used: number[]; // Zielzeiten dieser Partie
  stops: Map<number, number>; // je Platz ms nach dem Start
  results: SwResult[];
  noise: SwNoise[]; // Störplan, nur für den Fernseher
};

export type SwCarry = { rounds: SwRounds };
export type SwOptions = {
  rng?: Rng;
  now?: () => number; // monotone Serveruhr in ms
  timer?: boolean; // false: kein eigener Takt, Tests rufen tick() selbst auf
};

const tickMs = 50;

export class Stopwatch {
  readonly id = randomUUID();
  readonly now: () => number;
  phase: SwPhase = "setup";
  step = 0;
  round = 0;
  private rounds: SwRounds;
  private players: Player[] = [];
  private targetMs = 0;
  private phaseAt = 0; // Beginn der Phase; Pausen schieben ihn nach hinten
  private startAt = 0; // Start der Uhr, steht schon im Countdown fest
  private lastStopAt = 0;
  private blind = false;
  private settled = false; // Punkte dieser Runde gebucht
  // Stoppzeiten, Ergebnisse und Störplan. Nur view() gibt daraus etwas weiter.
  #secret: Secret = { used: [], stops: new Map(), results: [], noise: [] };
  private halted?: "tv" | "players";
  private last = 0; // letzter Takt
  private timer?: NodeJS.Timeout;
  private readonly rng: Rng;
  private readonly useTimer: boolean;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: SwCarry,
    options: SwOptions = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.rounds = previous?.rounds ?? 1;
    this.rng = options.rng ?? cryptoRng;
    this.now = options.now ?? (() => performance.now());
    this.useTimer = options.timer !== false;
  }

  carry(): SwCarry {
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
      if (a.type === "setup" && roundOptions.includes(a.rounds as SwRounds)) {
        this.rounds = a.rounds as SwRounds;
        this.notify();
      } else if (a.type === "begin") this.begin();
    } else if (a.type === "stop" && this.phase === "run") this.stop(seat, a.at);
  }

  // Es zählt der Zeitpunkt der Berührung, höchstens `lagMs` vor dem Eingang und nie in der Zukunft. Der erste gilt.
  private stop(seat: number, at: unknown) {
    const { stops } = this.#secret;
    if (stops.has(seat) || !this.players.some((p) => p.seat === seat)) return;
    if (at !== undefined && (typeof at !== "number" || !Number.isFinite(at))) return;
    const arrival = this.now();
    const ms = Math.min(arrival, Math.max(arrival - lagMs, at ?? arrival)) - this.startAt;
    if (ms < visibleMs || ms > this.targetMs + overMs) return;
    stops.set(seat, ms);
    this.lastStopAt = arrival;
    this.notify();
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
    this.deal(1);
  }

  private enter(phase: SwPhase) {
    this.phase = phase;
    this.phaseAt = this.now();
    this.step++;
    this.notify();
  }

  // Neue Zielzeit und neues Störfeuer, auch wenn die Runde nach einem Ausfall von vorn beginnt.
  private deal(round: number) {
    const { used } = this.#secret;
    this.round = round;
    this.blind = this.settled = false;
    const { targetMs, noise } = planRound(this.rng, used);
    this.targetMs = targetMs;
    this.#secret = { used: [...used, targetMs], stops: new Map(), results: [], noise };
    this.startAt = this.lastStopAt = this.now() + countdownMs;
    this.enter("countdown");
  }

  private watchRun(now: number) {
    const { stops } = this.#secret;
    const waiting = this.players.some((p) => !stops.has(p.seat) && this.online(p.seat));
    // Ein rechtzeitiger, aber langsamer Tipp darf nach der Grenze noch ankommen.
    if (now - this.startAt > this.targetMs + overMs + lagMs || (!waiting && now - this.lastStopAt >= restMs))
      return this.startReveal();
    if (this.blind || now - this.startAt < visibleMs) return;
    this.blind = true;
    this.notify();
  }

  private startReveal() {
    const { stops } = this.#secret;
    const results = this.players.map(({ seat }) => ({ seat, ...judge(this.targetMs, stops.get(seat)) }));
    const best = Math.max(...results.map((r) => r.points));
    this.#secret.results = results.map((r) => ({ ...r, winner: best > 0 && r.points === best }));
    this.enter("reveal");
  }

  private settle() {
    this.settled = true;
    for (const { seat, points } of this.#secret.results) this.players.find((p) => p.seat === seat)!.points += points;
    this.notify();
  }

  // Der Takt prüft nur Fristen, gewertet wird immer mit der genauen Zeit.
  tick() {
    const now = this.now();
    const passed = now - this.last;
    this.last = now;
    if (this.phase === "setup" || this.phase === "finished") return;
    const { paused } = this;
    if (paused) {
      this.phaseAt += passed;
      this.startAt += passed;
    }
    if (paused !== this.halted) {
      const fresh = !this.halted;
      this.halted = paused;
      // Aus dem Zählen gerissen: dieselbe Runde beginnt mit neuer Zielzeit von vorn.
      if (fresh && (this.phase === "countdown" || this.phase === "run")) return this.deal(this.round);
      this.notify();
    }
    if (paused) return;
    const elapsed = now - this.phaseAt;
    if (this.phase === "countdown") {
      if (now >= this.startAt) this.enter("run");
    } else if (this.phase === "run") this.watchRun(now);
    else if (this.phase === "reveal") {
      if (!this.settled && elapsed >= settleAt) this.settle();
      if (elapsed < revealMs) return;
      if (this.round < this.rounds) return this.enter("roundEnd");
      this.dispose();
      this.enter("finished");
    } else if (elapsed >= roundEndMs) this.deal(this.round + 1);
  }

  // Einzige Stelle, an der Geheimes eine Ansicht erreicht (Spec 3.5). Jedes Feld wird einzeln freigegeben.
  view(seat: number): SwView {
    const { phase, settled } = this;
    const { stops, results, noise } = this.#secret;
    const setup = phase === "setup";
    const over = phase === "reveal" || phase === "roundEnd" || phase === "finished";
    const shared = {
      id: this.id,
      step: this.step,
      phase,
      paused: this.paused,
      rounds: this.rounds,
      round: this.round,
      targetMs: setup ? undefined : this.targetMs,
      blind: (phase === "run" && this.blind) || undefined,
      settled: settled || undefined,
      seats: (setup ? this.roster().map((p) => ({ ...p, points: 0 })) : this.players).map((p) => ({
        seat: p.seat,
        name: p.name,
        character: p.character,
        online: this.online(p.seat),
        points: p.points,
        stopped: stops.has(p.seat),
      })),
      results: over && (seat === 0 || settled) ? results : undefined,
    };
    if (seat) return { role: "pad", ...shared, playing: this.players.some((p) => p.seat === seat) };
    if (setup || phase === "finished") return { role: "tv", ...shared };
    // In run bekommt der Fernseher die Zeit nur über den Uhrenabgleich.
    const now = phase === "run" ? undefined : this.now();
    return {
      role: "tv",
      ...shared,
      clock: { now, phaseAt: this.phaseAt, startAt: this.startAt },
      noise: phase === "countdown" || phase === "run" ? noise : undefined,
    };
  }
}
