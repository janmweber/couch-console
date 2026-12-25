// Perfect Slice: Zustandsautomat setup → countdown → cut → reveal → (roundEnd → countdown …) → finished (Spec 1.2).
import { randomUUID } from "node:crypto";
import {
  countdownMs,
  cutMs,
  graceMs,
  isPerfect,
  lateMs,
  minPlayers,
  pointsFor,
  posed,
  readLine,
  resumeMs,
  revealPlan,
  roundEndMs,
  roundOptions,
  rushMs,
  type SliceFigure,
  type SliceLine,
  type SlicePhase,
  type SliceResult,
  type SliceRounds,
  type SliceView,
} from "../../shared/slice.ts";
import { sliceShapeIds, type SliceShapeId } from "../../shared/sliceShapes.ts";
import { cryptoRng, shuffle, type Rng } from "../tavern/rng.ts";
import { split } from "./geometry.ts";

export type Person = { seat: number; name: string; character: number };
type Player = Person & { points: number };
type Secret = { figure: SliceFigure; cuts: Map<number, SliceLine>; results: SliceResult[] };

// Was eine Revanche übernimmt: auch die Figuren, die noch nicht dran waren, und die letzte, damit sie nicht gleich wiederkommt.
export type SliceCarry = { rounds: SliceRounds; bag: SliceShapeId[]; last?: SliceShapeId };

const tickMs = 100;

export class Slice {
  readonly id = randomUUID();
  phase: SlicePhase = "setup";
  step = 0;
  round = 0;
  private rounds: SliceRounds;
  private elapsed = 0; // Spielzeit der laufenden Phase in ms
  private settled = false; // Punkte dieser Runde gebucht
  private players: Player[] = [];
  // Figur, Schnitte und Ergebnisse. Nur view() gibt daraus etwas weiter, jeweils erst ab der passenden Phase.
  #secret?: Secret;
  private bag: SliceShapeId[]; // gemischte Figuren, die noch nicht dran waren
  private readonly played: SliceShapeId[];
  private readonly away = new Map<number, number>(); // Offline-Dauer je Platz in Spielzeit
  private halted?: "tv" | "players";
  private timer?: NodeJS.Timeout;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: SliceCarry,
    rng: Rng = cryptoRng,
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.rounds = previous?.rounds ?? 1;
    this.bag = [...(previous?.bag ?? [])];
    this.played = previous?.last ? [previous.last] : [];
    this.rng = rng;
  }

  carry(): SliceCarry {
    return { rounds: this.rounds, bag: [...this.bag], last: this.played.at(-1) };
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

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "setup" && roundOptions.includes(a.rounds as SliceRounds)) {
        this.rounds = a.rounds as SliceRounds;
        this.notify();
      } else if (a.type === "begin") this.begin();
    } else if (a.type === "cut") this.cut(seat, a.line);
  }

  private cut(seat: number, value: unknown) {
    const secret = this.#secret;
    if (this.phase !== "cut" || !secret || secret.cuts.has(seat) || !this.players.some((p) => p.seat === seat)) return;
    const line = readLine(value);
    if (!line) return;
    secret.cuts.set(seat, line);
    if (!this.closeCut()) this.notify();
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.players = players.map(({ seat, name, character }) => ({ seat, name, character, points: 0 }));
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.startRound();
  }

  private enter(phase: SlicePhase) {
    this.phase = phase;
    this.elapsed = 0;
    this.step++;
    this.notify();
  }

  private startRound() {
    this.round++;
    this.settled = false;
    this.away.clear();
    this.#secret = { figure: { shape: this.nextShape(), angle: this.rng.int(360) }, cuts: new Map(), results: [] };
    this.enter("countdown");
  }

  // Jede Figur höchstens einmal je Partie. Der Rest des Beutels wandert in die Revanche.
  private nextShape(): SliceShapeId {
    const fresh = (id: SliceShapeId) => !this.played.includes(id);
    if (!this.bag.some(fresh)) this.bag = shuffle(this.rng, sliceShapeIds.filter(fresh));
    const [shape] = this.bag.splice(this.bag.map(fresh).lastIndexOf(true), 1);
    this.played.push(shape);
    return shape;
  }

  // Endet, sobald niemand mehr fehlt. Auf Getrennte wartet die Runde höchstens `graceMs`.
  private closeCut() {
    const { cuts } = this.#secret!;
    if (this.players.some(({ seat }) => !cuts.has(seat) && (this.online(seat) || (this.away.get(seat) ?? 0) < graceMs)))
      return false;
    this.startReveal();
    return true;
  }

  private startReveal() {
    const secret = this.#secret!;
    const shape = posed(secret.figure);
    const results = this.players.map(({ seat }) => {
      const line = secret.cuts.get(seat);
      if (!line) return { seat, outcome: "none" as const, points: 0, perfect: false };
      const share = split(shape, line);
      if (share <= 0 || share >= 1000) return { seat, outcome: "miss" as const, line, points: 0, perfect: false };
      return { seat, outcome: "cut" as const, line, share, points: pointsFor(share), perfect: isPerfect(share) };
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

  // Aus dem Timing gerissen: Der Countdown beginnt von vorn, beim Schneiden bleibt nach der Rückkehr etwas Zeit.
  private halt(paused: "tv" | "players" | undefined) {
    this.halted = paused;
    if (this.phase === "countdown") this.elapsed = 0;
    if (this.phase === "cut" && !paused) this.elapsed = Math.min(this.elapsed, cutMs - resumeMs);
    this.notify();
  }

  private tick() {
    const { paused } = this;
    if (paused !== this.halted) this.halt(paused);
    if (paused) return;
    for (const { seat } of this.players)
      if (this.online(seat)) this.away.delete(seat);
      else this.away.set(seat, (this.away.get(seat) ?? 0) + tickMs);
    this.elapsed += tickMs;
    const { elapsed, phase } = this;
    if (phase === "countdown") {
      if (elapsed >= countdownMs) this.enter("cut");
    } else if (phase === "cut") {
      if (this.closeCut()) return;
      if (elapsed >= cutMs + lateMs) this.startReveal();
      else if (elapsed === cutMs - rushMs) this.notify(); // für die Musik am Fernseher
    } else if (phase === "reveal") {
      const { settleAt, total } = revealPlan(this.#secret!.results);
      if (!this.settled && elapsed >= settleAt) this.settle();
      if (elapsed < total) return;
      if (this.round < this.rounds) return this.enter("roundEnd");
      this.dispose();
      this.enter("finished");
    } else if (phase === "roundEnd" && elapsed >= roundEndMs) this.startRound();
  }

  // Einzige Stelle, an der Geheimes eine Ansicht erreicht (Spec 3.4).
  view(seat: number): SliceView {
    const { phase, elapsed, paused, settled } = this;
    const secret = this.#secret;
    const setup = phase === "setup";
    const people = setup ? this.roster().map((p) => ({ ...p, points: 0 })) : this.players;
    const ready = people.filter((p) => this.online(p.seat)).length;
    const total = phase === "countdown" ? countdownMs : phase === "cut" ? cutMs : undefined;
    const open = phase === "reveal" || phase === "roundEnd" || phase === "finished";
    const view: SliceView = {
      id: this.id,
      step: this.step,
      phase,
      round: this.round,
      rounds: this.rounds,
      paused,
      clock: total === undefined ? undefined : { left: Math.max(0, total - elapsed), total },
      seats: people.map((p) => ({
        seat: p.seat,
        name: p.name,
        character: p.character,
        online: this.online(p.seat),
        points: p.points,
        locked: phase === "cut" && !!secret?.cuts.has(p.seat),
      })),
      problem: setup && ready < minPlayers ? "Zwei verbundene Mitspieler benötigt." : undefined,
      settled: settled || undefined,
    };
    if (seat && !setup && this.players.some((p) => p.seat === seat)) view.me = { locked: !!secret?.cuts.has(seat) };
    if (!secret) return view;
    // Während der Pause bleibt die Figur am Handy verdeckt, sonst gäbe es Bedenkzeit geschenkt.
    if (open || (phase === "cut" && !(seat && paused))) view.figure = { ...secret.figure };
    if (open && (seat === 0 || settled)) view.results = secret.results.map((r) => ({ ...r }));
    if (phase === "reveal" && seat === 0) view.elapsed = elapsed;
    return view;
  }
}
