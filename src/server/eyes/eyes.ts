// Augen auf!: Zustandsautomat setup → intro → watch → answer → reveal → intro … → finished (Spec 1.2 und 3.5).
import { randomUUID } from "node:crypto";
import {
  answerMs,
  cutMs,
  graceMs,
  introMs,
  lateMs,
  minPlayers,
  pointsFor,
  readyMs,
  revealMs,
  roundOptions,
  rushMs,
  settleMs,
  stageOf,
  type EyesBeat,
  type EyesPhase,
  type EyesRounds,
  type EyesSet,
  type EyesTask,
  type EyesView,
} from "../../shared/eyes.ts";
import { sets } from "../../shared/eyesSets.ts";
import { cryptoRng, shuffle, type Rng } from "../tavern/rng.ts";
import { makeRound, nextTask, type Round } from "./scene.ts";
import { projectAsk, projectPublic, projectReveal, projectScene, projectStage } from "./view.ts";

export type Person = { seat: number; name: string; character: number };
export type Player = Person & { points: number };
export type Lock = { choice: number; points: number };

// Was eine Revanche übernimmt.
export type EyesCarry = { rounds: EyesRounds; set?: EyesSet };

const tickMs = 100;

export class Eyes {
  readonly id = randomUUID();
  phase: EyesPhase = "setup";
  rounds: EyesRounds;
  step = 0;
  round = 0;
  elapsed = 0; // Spielzeit der laufenden Phase in ms
  settled = false; // Punkte dieser Runde gebucht
  players: Player[] = [];
  readonly roster: () => Person[];
  readonly online: (seat: number) => boolean;
  // Bauplan, Frage, Lösung und Antworten. Nur view() gibt daraus etwas weiter, jeweils erst ab der passenden Phase.
  #secret?: { round: Round; locks: Map<number, Lock> };
  private ready = false; // die Szene steht am Fernseher hinter dem Vorhang
  private beat: EyesBeat = "a"; // in watch: Vorher, Vorhang oder Nachher
  private readonly played: EyesTask[] = []; // Aufgaben der bisherigen Runden
  private bag: EyesSet[] = []; // gemischte Kulissen, die noch nicht dran waren
  private set?: EyesSet; // zuletzt gespielte Kulisse, auch über eine Revanche hinweg
  private readonly away = new Map<number, number>(); // Offline-Dauer je Platz in Spielzeit
  private halted?: "tv" | "players";
  private timer?: NodeJS.Timeout;
  private readonly notify: () => void;
  private readonly rng: Rng;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: EyesCarry,
    rng: Rng = cryptoRng,
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.rounds = previous?.rounds ?? 5;
    this.set = previous?.set;
    this.rng = rng;
  }

  carry(): EyesCarry {
    return { rounds: this.rounds, set: this.set };
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  get finale() {
    return this.round === this.rounds;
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
      if (this.phase === "intro" && a.type === "ready") this.ready = true;
      if (this.phase !== "setup") return;
      if (a.type === "setup" && roundOptions.includes(a.rounds as EyesRounds)) {
        this.rounds = a.rounds as EyesRounds;
        this.notify();
      } else if (a.type === "begin") this.begin();
      return;
    }
    if (a.type === "lock") this.lock(seat, a.choice);
  }

  private lock(seat: number, choice: unknown) {
    const secret = this.#secret;
    if (this.phase !== "answer" || !secret || secret.locks.has(seat)) return;
    if (!this.players.some((p) => p.seat === seat)) return;
    if (typeof choice !== "number" || !Number.isInteger(choice) || choice < 0 || choice > 3) return;
    const right = choice === secret.round.ask.correct;
    secret.locks.set(seat, { choice, points: right ? pointsFor(answerMs - this.elapsed, this.finale) : 0 });
    if (!this.closeAnswer()) this.notify();
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.players = players.map(({ seat, name, character }) => ({ seat, name, character, points: 0 }));
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.startRound();
  }

  private enter(phase: EyesPhase) {
    this.phase = phase;
    this.elapsed = 0;
    this.step++;
    this.notify();
  }

  private startRound() {
    this.round++;
    this.deal(this.nextSet());
  }

  // Nach einer Pause in intro oder watch: dieselbe Runde und Kulisse, aber eine neue Szene samt neuer Aufgabe. Eine halb
  // gesehene Szene wäre unfair, und nach dem Neuladen liefe sie weiter, bevor der Fernseher sie wieder aufgebaut hat.
  private restartRound() {
    this.played.pop();
    this.deal(this.set!);
  }

  private deal(set: EyesSet) {
    const task = nextTask(this.rng, this.rounds, this.played);
    const round = makeRound(this.rng, set, stageOf(this.round, this.rounds), task);
    this.played.push(round.ask.task);
    this.#secret = { round, locks: new Map() };
    this.ready = this.settled = false;
    this.beat = "a";
    this.enter("intro");
  }

  // Jede Kulisse kommt einmal dran, bevor sich eine wiederholt, und nie dieselbe zweimal hintereinander.
  private nextSet(): EyesSet {
    if (!this.bag.length) {
      this.bag = shuffle(this.rng, Object.keys(sets) as EyesSet[]);
      if (this.bag.at(-1) === this.set) this.bag.reverse();
    }
    return (this.set = this.bag.pop()!);
  }

  // Vorher, Vorhang, Nachher: Zeit seit Beginn des Abschnitts und der Abschnitt, der nach `elapsed` ms läuft.
  private watching(): { beat: EyesBeat; elapsed: number } | undefined {
    const { b, sight } = this.#secret!.round;
    const { elapsed } = this;
    if (elapsed < sight.a) return { beat: "a", elapsed };
    if (!b) return;
    const cut = elapsed - sight.a;
    if (cut < cutMs) return { beat: "cut", elapsed: cut };
    if (cut < cutMs + sight.b) return { beat: "b", elapsed: cut - cutMs };
  }

  // Beendet die Runde, sobald alle Verbundenen eingeloggt sind. Auf Getrennte wartet sie höchstens `graceMs`.
  private closeAnswer() {
    const { locks } = this.#secret!;
    if (this.players.some(({ seat }) => !locks.has(seat) && (this.online(seat) || (this.away.get(seat) ?? 0) < graceMs))) return false;
    this.enter("reveal");
    return true;
  }

  private settle() {
    this.settled = true;
    for (const [seat, { points }] of this.#secret!.locks) this.players.find((p) => p.seat === seat)!.points += points;
    this.notify();
  }

  private tick() {
    const { paused } = this;
    if (paused !== this.halted) {
      const fresh = !this.halted;
      this.halted = paused;
      if (fresh && (this.phase === "intro" || this.phase === "watch")) this.restartRound();
      else this.notify();
    }
    if (paused) return;
    for (const { seat } of this.players)
      if (this.online(seat)) this.away.delete(seat);
      else this.away.set(seat, (this.away.get(seat) ?? 0) + tickMs);
    this.elapsed += tickMs;
    const { elapsed, phase } = this;
    if (phase === "intro") {
      if (elapsed >= (this.ready ? introMs : readyMs)) this.enter("watch");
    } else if (phase === "watch") {
      const now = this.watching();
      if (!now) this.enter("answer");
      else if (now.beat !== this.beat) {
        this.beat = now.beat;
        this.notify();
      }
    } else if (phase === "answer") {
      if (this.closeAnswer()) return;
      if (elapsed >= answerMs + lateMs) this.enter("reveal");
      else if (elapsed === answerMs - rushMs) this.notify(); // für die Musik am Fernseher
    } else if (phase === "reveal") {
      if (!this.settled && elapsed >= settleMs) this.settle();
      if (elapsed < revealMs) return;
      if (this.round < this.rounds) return this.startRound();
      this.dispose();
      this.enter("finished");
    }
  }

  // Einzige Stelle, an der Geheimes eine Ansicht erreicht: Jede Projektion bekommt nur, was in dieser Phase offen ist.
  view(seat: number): EyesView {
    const { phase } = this;
    const secret = this.#secret;
    const view = projectPublic(this, new Set(secret?.locks.keys()));
    if (seat && phase !== "setup" && this.players.some((p) => p.seat === seat)) view.me = { locked: !!secret?.locks.has(seat) };
    if (!secret) return view;
    const { a, b, ask } = secret.round;
    if (seat === 0 && phase === "intro") view.stage = projectStage("a", 0, a);
    if (seat === 0 && phase === "watch") {
      const now = this.watching() ?? { beat: "a", elapsed: this.elapsed };
      // Szene B verlässt den Server erst, wenn der Vorhang zu ist.
      view.stage = projectStage(now.beat, now.elapsed, now.beat === "a" ? a : b!);
    }
    if (phase === "answer" || phase === "reveal") view.ask = projectAsk(ask.text, ask.options);
    if (phase === "reveal" && (seat === 0 || this.settled)) {
      view.reveal = projectReveal(ask.correct, this.settled, this.players, secret.locks);
      if (seat === 0) view.reveal.scene = projectScene(a, b, ask.target, this.elapsed);
    }
    return view;
  }
}
