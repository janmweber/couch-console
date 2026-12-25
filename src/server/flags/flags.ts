// Shy Guy Says: Zustandsautomat setup → countdown → play → roundEnd → … → finished (Spec Kapitel 1 und 2).
import { randomUUID } from "node:crypto";
import {
  answerOf,
  closeMs,
  countMs,
  dryLimit,
  endMs,
  fallMs,
  fasterMs,
  isSide,
  judge,
  lagMs,
  minPlayers,
  roundOptions,
  ruleMs,
  suddenMs,
  tempos,
  type FlagsOut,
  type FlagsPhase,
  type FlagsRounds,
  type FlagsView,
  type Side,
} from "../../shared/flags.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { drawBeat, type Beat } from "./beat.ts";

type Person = { seat: number; name: string; character: number };
type Member = Person & { points: number };
// Aufstellung einer Runde. outAt: Nummer des Takts, in dem jemand flog.
type Runner = { seat: number; out?: FlagsOut; outAt: number; gain?: number };
type Running = Beat & {
  done: number; // so viele Bewegungen sind schon hinausgegangen
  openAt: number; // letzte Bewegung; ab hier läuft das Fenster
  open: boolean;
  presses: Map<number, { side: Side; at: number }>;
};

export type FlagsCarry = { rounds: FlagsRounds };
export type FlagsOptions = {
  rng?: Rng;
  now?: () => number; // monotone Serveruhr in ms
  timer?: boolean; // false: kein eigener Timer, Tests rufen tick() selbst auf
};

const pollMs = 100; // spätestens so oft wird geprüft, ob Fernseher und Handys noch da sind

export class Flags {
  readonly id = randomUUID();
  phase: FlagsPhase = "setup";
  step = 0;
  round = 0;
  private rounds: FlagsRounds;
  private members: Member[] = []; // Teilnehmer der Partie, fest ab „Los geht’s“
  private runners: Runner[] = [];
  private tempo = 0; // Index in `tempos`
  private counted = 0; // Takte in dieser Stufe
  private beats = 0; // Takte in dieser Runde
  private sudden = false;
  private dry = 0; // ergebnislose Takte im Stechen
  private winners?: number[];
  #beat?: Running; // Art und kommende Bewegungen; nur view() gibt daraus etwas weiter
  private since = 0; // Beginn und Ende des laufenden Abschnitts
  private due = 0;
  private halted = false;
  private last = 0;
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
    previous?: FlagsCarry,
    options: FlagsOptions = {},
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

  carry(): FlagsCarry {
    return { rounds: this.rounds };
  }

  dispose() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private get running() {
    return this.phase !== "setup" && this.phase !== "finished";
  }

  // Folgt direkt aus den Verbindungen: Ohne Fernseher oder ohne ein einziges Handy steht die Zeit.
  get paused(): "tv" | "players" | undefined {
    if (!this.running) return;
    if (!this.online(0)) return "tv";
    return this.members.some((m) => this.online(m.seat)) ? undefined : "players";
  }

  // --- Eingaben. `seat` kommt aus der Sitzung, alles andere ist ungeprüft. -------------------------
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "setup" && (roundOptions as readonly unknown[]).includes(a.rounds)) {
        this.rounds = a.rounds as FlagsRounds;
        this.notify();
      } else if (a.type === "begin") this.begin();
    } else if (a.type === "press" && isSide(a.side)) this.press(seat, a.side);
  }

  // Es zählt der erste Druck je Takt, gemessen am Eingang. Zwischen den Takten bleibt er folgenlos.
  private press(seat: number, side: Side) {
    const beat = this.#beat;
    const at = this.now();
    if (!beat?.open || beat.presses.has(seat) || !this.alive().some((r) => r.seat === seat)) return;
    if (beat.done === beat.moves.length && at > beat.openAt + this.pace.window + lagMs) return;
    beat.presses.set(seat, { side, at });
    this.push(seat);
    this.push(0);
  }

  // --- Ablauf --------------------------------------------------------------------------------------
  private get pace() {
    return tempos[this.tempo];
  }

  private alive() {
    return this.runners.filter((r) => !r.out);
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.members = players.map(({ seat, name, character }) => ({ seat, name, character, points: 0 }));
    this.last = this.now();
    this.startRound();
    this.arm();
  }

  // Genau ein Timer: bis zur nächsten Frist, aber nie länger als `pollMs`, damit eine Trennung sofort auffällt.
  private arm() {
    this.dispose();
    if (!this.useTimer || !this.running) return;
    // In der Pause bewegt sich die Frist mit, dann genügt das Nachsehen.
    const wait = this.paused ? pollMs : Math.ceil(Math.min(pollMs, Math.max(1, this.due - this.now())));
    this.timer = setTimeout(() => {
      this.tick();
      this.arm();
    }, wait);
    this.timer.unref();
  }

  private enter(phase: FlagsPhase, ms = 0) {
    this.phase = phase;
    this.step++;
    this.wait(ms);
    this.notify();
  }

  private wait(ms: number) {
    this.since = this.now();
    this.due = this.since + ms;
  }

  private startRound() {
    this.round++;
    this.runners = this.members.filter((m) => this.online(m.seat)).map(({ seat }) => ({ seat, outAt: Infinity }));
    this.tempo = this.counted = this.beats = this.dry = 0;
    this.sudden = false;
    this.winners = undefined;
    this.#beat = undefined;
    this.enter("countdown", countMs + (this.round === 1 ? ruleMs : 0));
  }

  private signal() {
    this.beats++;
    this.#beat = { ...drawBeat(this.rng, this.pace, this.sudden), done: 0, openAt: 0, open: true, presses: new Map() };
    this.move();
  }

  // Jede Bewegung geht einzeln hinaus. Das Fenster beginnt mit ihr neu, gemessen am tatsächlichen Versand.
  private move() {
    const beat = this.#beat!;
    beat.done++;
    beat.openAt = this.now();
    this.wait(beat.moves[beat.done]?.at ?? this.pace.window + lagMs);
    this.notify();
  }

  // Urteil für alle gemeinsam (Spec 1.3 und 1.6).
  private close() {
    const beat = this.#beat!;
    beat.open = false;
    const alive = this.alive();
    const fallen = new Map<Runner, FlagsOut>();
    for (const r of alive) {
      const press = beat.presses.get(r.seat);
      const verdict = judge(beat.kind, beat.side, press?.side);
      if (verdict !== "ok") fallen.set(r, verdict === "late" && !this.online(r.seat) ? "gone" : verdict);
    }
    if (this.sudden && !fallen.size) {
      const slowest = Math.max(...alive.map((r) => beat.presses.get(r.seat)!.at));
      for (const r of alive) if (beat.presses.get(r.seat)!.at === slowest) fallen.set(r, "slow");
    }
    let extra = 0;
    if (fallen.size === alive.length) {
      // Alle zugleich: Ins Stechen kommen nur die Verbundenen, ein ergebnisloser Takt wirft dort niemanden hinaus.
      const stay = alive.filter((r) => this.online(r.seat));
      if (stay.length) for (const r of stay) fallen.delete(r);
      else fallen.clear();
      if (stay.length < minPlayers || (this.sudden && ++this.dry >= dryLimit))
        this.winners = (stay.length ? stay : alive).map((r) => r.seat);
      else if (!this.sudden) extra += this.startSudden();
    } else {
      this.dry = 0;
      if (alive.length - fallen.size === 1) this.winners = alive.filter((r) => !fallen.has(r)).map((r) => r.seat);
    }
    for (const [r, out] of fallen) Object.assign(r, { out, outAt: this.beats });
    if (fallen.size) extra += fallMs;
    if (this.winners) {
      this.score();
      this.wait(closeMs);
    } else {
      if (!this.sudden && ++this.counted >= this.pace.beats) extra += this.advance();
      this.wait(this.pace.rest + extra);
    }
    this.notify();
  }

  private startSudden() {
    this.sudden = true;
    this.dry = 0;
    return suddenMs;
  }

  private advance() {
    if (this.tempo === tempos.length - 1) return this.startSudden();
    this.tempo++;
    this.counted = 0;
    return fasterMs;
  }

  // Ein Punkt je überlebtem Mitspieler.
  private score() {
    for (const r of this.runners) {
      r.gain = this.runners.filter((other) => other.outAt < r.outAt).length;
      this.members.find((m) => m.seat === r.seat)!.points += r.gain;
    }
  }

  private finish() {
    this.dispose();
    this.enter("finished");
  }

  // Nächster Schritt, sobald die Frist abgelaufen ist.
  private proceed() {
    const beat = this.#beat;
    if (this.phase === "countdown") this.enter("play", this.pace.rest);
    else if (this.phase === "roundEnd") {
      if (this.members.filter((m) => this.online(m.seat)).length < minPlayers) this.finish();
      else this.startRound();
    } else if (beat?.open) {
      if (beat.done < beat.moves.length) this.move();
      else this.close();
    } else if (!this.winners) this.signal();
    // Nach der letzten Runde folgt direkt der Endstand.
    else if (this.round >= this.rounds) this.finish();
    else this.enter("roundEnd", endMs);
  }

  tick() {
    const now = this.now();
    const passed = now - this.last;
    this.last = now;
    if (!this.running) return;
    const paused = !!this.paused;
    const fresh = paused && !this.halted;
    this.halted = paused;
    if (fresh && !this.winners) {
      // Der laufende Takt verfällt, danach geht es mit einem Countdown im selben Stand weiter.
      this.#beat = undefined;
      this.enter("countdown", countMs);
    } else if (paused) {
      this.since += passed;
      this.due += passed;
    } else if (now >= this.due) this.proceed();
  }

  // Einzige Stelle, an der Geheimes eine Ansicht erreicht (Spec 2.5). `kind` und kommende Bewegungen bleiben hier.
  view(seat: number): FlagsView {
    const { phase, winners } = this;
    const beat = phase === "play" ? this.#beat : undefined;
    const setup = phase === "setup";
    const people: Member[] = setup ? this.roster().map((p) => ({ ...p, points: 0 })) : this.members;
    const best = Math.max(...this.members.map((m) => m.points));
    const pose = beat?.moves[beat.done - 1];
    const shared = {
      id: this.id,
      step: this.step,
      phase,
      paused: this.paused,
      rounds: this.rounds,
      round: this.round,
      tempo: this.tempo + 1,
      sudden: this.sudden || undefined,
      seats: people.map(({ seat: s, name, character, points }) => {
        const runner = this.runners.find((r) => r.seat === s);
        const settled = runner && (!!runner.out || !!winners);
        return {
          seat: s,
          name,
          character,
          points,
          online: this.online(s),
          alive: !!runner && !runner.out,
          out: runner?.out,
          place: settled ? 1 + this.runners.filter((r) => r.outAt > runner.outAt).length : undefined,
          gain: winners ? runner?.gain : undefined,
          press: beat && (seat === 0 || !beat.open) ? beat.presses.get(s)?.side : undefined,
        };
      }),
      beat: beat &&
        pose && {
          n: this.beats,
          moves: beat.done,
          left: pose.left,
          right: pose.right,
          open: beat.open,
          answer: beat.open ? undefined : answerOf(beat.kind, beat.side),
        },
      clock: this.running ? this.clock(beat) : undefined,
      winners,
      champions: phase === "finished" ? this.members.filter((m) => m.points === best).map((m) => m.seat) : undefined,
    };
    if (seat === 0) return { role: "tv", ...shared };
    const own = this.runners.find((r) => r.seat === seat);
    const member = !setup && this.members.some((m) => m.seat === seat);
    return {
      role: "pad",
      ...shared,
      me: member
        ? { alive: !!own && !own.out, press: beat?.open ? beat.presses.get(seat)?.side : undefined }
        : undefined,
    };
  }

  // Bei offenem Takt immer das ganze Fenster ab der letzten Bewegung, auch wenn noch eine folgt.
  private clock(beat?: Running) {
    const [from, total] = beat?.open ? [beat.openAt, this.pace.window] : [this.since, this.due - this.since];
    const now = this.paused ? this.last : this.now();
    return { left: Math.round(Math.min(total, Math.max(0, from + total - now))), total: Math.round(total) };
  }
}
