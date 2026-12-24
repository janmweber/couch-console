import { randomUUID } from "node:crypto";
import {
  basePoints,
  bonusPoints,
  bullseyeError,
  errorOf,
  factor,
  graceMs,
  guessMs,
  introMs,
  kindOf,
  lateMs,
  minPlayers,
  revealTiming,
  roundOptions,
  rushMs,
  zoomFactor,
  type ScalePair,
  type ScalePhase,
  type ScaleRounds,
  type ScaleTip,
  type ScaleView,
  type ScaleWindow,
} from "../shared/scale.ts";
import type { ScaleId } from "../shared/scaleCatalog.ts";
import { makeWindow, planGame, ratioOf } from "./scalePairs.ts";
import { projectFinale, projectMe, projectPublic, projectReveal } from "./scaleView.ts";
import { cryptoRng, type Rng } from "./tavern/rng.ts";

export type Person = { seat: number; name: string; character: number };
type Player = Person & { points: number };

// Geheimer Zustand einer Partie. Nur scaleView.ts macht daraus Ansichten, und nur ab der Auflösung.
export type Secret = {
  plan: ScalePair[]; // auch die kommenden Runden
  ratio: number;
  window: ScaleWindow;
  start: number;
  drafts: Map<number, number>; // Platz → Reglerstellung
  tips: ScaleTip[];
  history: PastTip[]; // alle gewerteten Tipps für die Auszeichnungen, nach Runde und Platz
};

export type PastTip = { seat: number; round: number; target: ScaleId; factor: number; ratio: number };

// Was eine Revanche übernimmt.
export type ScaleCarry = { rounds: ScaleRounds; recent: ScaleId[] };

const tickMs = 100;

// Augenmaß: Zustandsautomat setup → intro → guess → reveal → intro … → finished. Ein fester Takt zählt alle Fristen in
// Spielzeit herunter und steht still, solange der Fernseher oder alle Mitspieler fehlen.
export class ScaleGuess {
  readonly id = randomUUID();
  phase: ScalePhase = "setup";
  rounds: ScaleRounds;
  step = 0;
  round = 0;
  paused?: "tv" | "players";
  players: Player[] = [];
  readonly locked = new Set<number>();
  pair?: ScalePair;
  left = 0; // Restzeit von intro und guess, in guess bis −lateMs
  beat?: { elapsed: number; total: number; snapAt: number };
  settled = false; // Wahrheit eingerastet, Punkte gebucht
  readonly roster: () => Person[];
  readonly online: (seat: number) => boolean;
  #secret?: Secret;
  private readonly notify: () => void;
  private readonly rng: Rng;
  private readonly recent: ReadonlySet<ScaleId>;
  private readonly away = new Map<number, number>(); // Offline-Dauer je Platz
  private timer?: NodeJS.Timeout;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: ScaleCarry,
    rng: Rng = cryptoRng,
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.rng = rng;
    this.rounds = previous?.rounds ?? 1;
    this.recent = new Set(previous?.recent);
  }

  carry(): ScaleCarry {
    const played = this.#secret?.plan.slice(0, this.round) ?? [];
    return { rounds: this.rounds, recent: played.flatMap((p) => [p.ref, p.target]) };
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "setup" && roundOptions.includes(a.rounds as ScaleRounds)) {
        this.rounds = a.rounds as ScaleRounds;
        this.notify();
      } else if (a.type === "begin") this.begin();
      return;
    }
    if (
      this.phase !== "guess" ||
      !this.players.some((p) => p.seat === seat) ||
      this.locked.has(seat) ||
      typeof a.s !== "number" ||
      !(a.s >= 0 && a.s <= 1)
    )
      return;
    const s = Math.round(a.s * 1e4) / 1e4;
    // Entwürfe bleiben still: Eine neue Ansicht würde allen zeigen, wer gerade schiebt.
    if (a.type === "draft") this.#secret!.drafts.set(seat, s);
    else if (a.type === "lock") {
      this.#secret!.drafts.set(seat, s);
      this.locked.add(seat);
      if (!this.closeGuess()) this.notify();
    }
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.players = players.map(({ seat, name, character }) => ({ seat, name, character, points: 0 }));
    this.#secret = {
      plan: planGame(this.rounds, this.rng, this.recent),
      ratio: 1,
      window: { fMin: 1, fMax: 1 },
      start: 0,
      drafts: new Map(),
      tips: [],
      history: [],
    };
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.startRound();
  }

  private enter(phase: ScalePhase) {
    this.phase = phase;
    this.step++;
    this.notify();
  }

  private startRound() {
    const secret = this.#secret!;
    this.pair = secret.plan[this.round++];
    secret.ratio = ratioOf(this.pair);
    Object.assign(secret, makeWindow(secret.ratio, this.rng));
    secret.drafts.clear();
    secret.tips = [];
    this.locked.clear();
    this.settled = false;
    this.beat = undefined;
    this.left = introMs;
    this.enter("intro");
  }

  // Beendet die Tipprunde, sobald niemand mehr fehlt, auf den noch gewartet wird: Wer online ist, zählt immer (auch
  // nach dem Wiederverbinden vor dem nächsten Takt), ein getrenntes Handy nur während der Schonfrist.
  private closeGuess() {
    const missing = this.players.some(
      (p) => !this.locked.has(p.seat) && (this.online(p.seat) || (this.away.get(p.seat) ?? 0) < graceMs),
    );
    if (missing) return false;
    this.startReveal();
    return true;
  }

  private startReveal() {
    const secret = this.#secret!;
    const tips = [...secret.drafts].map(([seat, s]) => {
      const tip = factor(s, secret.window);
      const error = errorOf(tip, secret.ratio);
      return { seat, factor: tip, error };
    });
    const best = tips.length > 1 ? Math.min(...tips.map((t) => t.error)) : -1;
    const times = kindOf(this.round, this.rounds) === "zoom" ? zoomFactor : 1;
    secret.tips = tips
      .map((t) => ({
        ...t,
        points: times * basePoints(t.error) + (t.error === best ? bonusPoints : 0),
        bonus: t.error === best,
        bullseye: t.error < bullseyeError,
      }))
      .sort((a, b) => b.error - a.error || a.seat - b.seat);
    for (const { seat, factor } of [...tips].sort((a, b) => a.seat - b.seat))
      secret.history.push({ seat, round: this.round, target: this.pair!.target, factor, ratio: secret.ratio });
    this.beat = { elapsed: 0, ...revealTiming(tips.length) };
    this.enter("reveal");
  }

  // Die Punkte erscheinen erst mit der Wahrheit, sonst verriete die Rangliste das Ergebnis.
  private settle() {
    this.settled = true;
    for (const tip of this.#secret!.tips) this.players.find((p) => p.seat === tip.seat)!.points += tip.points;
    this.notify();
  }

  private tick() {
    const paused = !this.online(0) ? "tv" : this.players.some((p) => this.online(p.seat)) ? undefined : "players";
    if (paused !== this.paused) {
      this.paused = paused;
      this.notify();
    }
    if (paused) return;
    for (const { seat } of this.players)
      if (this.online(seat)) this.away.delete(seat);
      else this.away.set(seat, (this.away.get(seat) ?? 0) + tickMs);
    if (this.phase === "intro") {
      this.left -= tickMs;
      if (this.left > 0) return;
      this.left = guessMs;
      this.enter("guess");
    } else if (this.phase === "guess") {
      this.left -= tickMs;
      if (this.closeGuess()) return;
      if (this.left <= -lateMs) this.startReveal();
      // Eine Ansicht zusätzlich, damit die Musik am Fernseher den Endspurt mitbekommt.
      else if (this.left === rushMs) this.notify();
    } else if (this.phase === "reveal" && this.beat) {
      this.beat.elapsed += tickMs;
      if (!this.settled && this.beat.elapsed >= this.beat.snapAt) this.settle();
      if (this.beat.elapsed < this.beat.total) return;
      if (this.round < this.rounds) return this.startRound();
      this.dispose();
      this.beat = undefined;
      this.enter("finished");
    }
  }

  view(seat: number): ScaleView {
    const secret = this.#secret;
    const view = projectPublic(this);
    // Fernseher ab Beginn der Auflösung, Handys erst nach dem Einrasten.
    if (secret && this.pair && this.phase === "reveal" && (seat === 0 || this.settled))
      view.reveal = projectReveal(this.pair, secret);
    if (secret && this.phase === "finished") Object.assign(view, projectFinale(secret.history, this.players.length === 1));
    if (seat) view.me = projectMe(this, seat, secret);
    return view;
  }
}
