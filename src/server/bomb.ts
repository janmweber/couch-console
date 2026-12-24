import { randomInt, randomUUID } from "node:crypto";
import {
  clearedMs,
  cooldownMs,
  graceMs,
  holdMs,
  introMs,
  maxStrikes,
  penaltyMs,
  secondsFor,
  stageCount,
  type BombMove,
  type BombView,
  type Module,
  type Shape,
} from "../shared/bomb.ts";
import { minPlayers } from "../shared/protocol.ts";
import { accepts, answer, generate, type Stage, type Task } from "./bombGen.ts";

type Member = {
  seat: number;
  name: string;
  solved: boolean;
  bypassed: boolean;
  holding: boolean;
  offlineSince?: number;
  cooldown: number;
  // Hat in diesem Zünder schon bestätigt (Code und Tasten erscheinen erst dann am TV).
  touched: boolean;
};

// Öffentlicher Zustand eines Moduls: Farben und bestätigte Stellungen, keine Nummern oder Symbole.
function shapeOf(module: Module, touched: boolean): Shape {
  if (module.kind === "wires")
    return {
      size: module.wires.length,
      tones: module.wires.map((w) => w.tone),
      cut: module.wires.flatMap((w, i) => (w.cut ? [i] : [])),
    };
  if (module.kind === "switches")
    return {
      size: module.switches.length,
      tones: module.switches.map((s) => s.tone),
      up: module.switches.map((s) => s.up),
    };
  if (module.kind === "code")
    return {
      size: module.digits.length,
      ...(touched ? { code: [...module.digits] } : {}),
    };
  return {
    size: module.keys.length,
    ...(touched ? { keys: [...module.pressed] } : {}),
  };
}

// Prüft eine untrusted Eingabe gegen das eigene Modul und liefert eine saubere Kopie.
function parse(
  move: unknown,
  module: Module,
): Exclude<BombMove, { kind: "hold" }> | undefined {
  if (!move || typeof move !== "object") return;
  const m = move as Record<string, unknown>;
  if (m.kind === "cut" && module.kind === "wires") {
    const wire = m.wire;
    if (
      typeof wire === "number" &&
      Number.isInteger(wire) &&
      module.wires[wire] &&
      !module.wires[wire].cut
    )
      return { kind: "cut", wire };
  }
  if (m.kind === "switches" && module.kind === "switches") {
    const up = m.up;
    if (
      Array.isArray(up) &&
      up.length === module.switches.length &&
      up.every((u) => typeof u === "boolean")
    )
      return { kind: "switches", up: [...up] };
  }
  if (m.kind === "keys" && module.kind === "keypad") {
    const order = m.order;
    if (
      Array.isArray(order) &&
      order.length >= 1 &&
      order.length <= module.keys.length &&
      order.every((k) => Number.isInteger(k) && k >= 0 && k < module.keys.length) &&
      new Set(order).size === order.length
    )
      return { kind: "keys", order: [...order] };
  }
  if (m.kind === "code" && module.kind === "code") {
    const digits = m.digits;
    if (
      Array.isArray(digits) &&
      digits.length === module.digits.length &&
      digits.every((d) => Number.isInteger(d) && d >= 1 && d <= 9)
    )
      return { kind: "code", digits: [...digits] };
  }
}

export class Bomb {
  readonly id = randomUUID();
  hard: boolean;
  phase: BombView["phase"] = "setup";
  outcome?: BombView["outcome"];
  stage = 1;
  strikes = 0;
  private readonly seed: number;
  private members: Member[] = []; // leer bis zum Start
  private readonly roster: () => { seat: number; name: string }[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private current!: Stage;
  private timer?: NodeJS.Timeout;
  private deadline = 0;
  private phaseEnd = 0;
  private left = 0;
  private pausedAt?: number;
  private pauseReason: BombView["paused"] = false;
  private holdSince?: number;
  private flash?: BombView["flash"];
  private flashes = 0;
  private shown = "";

  constructor(
    roster: () => { seat: number; name: string }[],
    notify: () => void,
    online: (seat: number) => boolean,
    hard = false,
    seed = randomInt(2 ** 32),
  ) {
    this.hard = hard;
    this.seed = seed;
    this.notify = notify;
    this.online = online;
    this.roster = roster;
  }

  // Vom Fernseher, nur in der Vorphase. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  command(seat: number, id: unknown, action: unknown) {
    if (seat !== 0 || id !== this.id || this.phase !== "setup") return;
    const { type, hard } = (action ?? {}) as { type?: unknown; hard?: unknown };
    if (type === "begin") this.begin();
    else if (type === "setup" && typeof hard === "boolean") {
      this.hard = hard;
      this.notify();
    }
  }

  // Wer jetzt verbunden ist, bekommt ein Modul.
  begin() {
    if (this.phase !== "setup") return;
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.members = players.map(({ seat, name }) => ({
      seat,
      name,
      solved: false,
      bypassed: false,
      holding: false,
      cooldown: 0,
      touched: false,
    }));
    this.prepare(performance.now());
    this.timer = setInterval(() => this.tick(), 100);
    this.timer.unref();
    this.notify();
  }

  private prepare(now: number) {
    const seats = this.members.map((m) => m.seat);
    this.current = generate(this.seed, seats, this.stage, this.hard);
    for (const m of this.members) {
      m.solved = m.bypassed = m.holding = m.touched = false;
      m.cooldown = 0;
    }
    this.phase = "intro";
    this.phaseEnd = now + introMs;
    this.left = this.stageMs();
  }

  private stageMs() {
    return secondsFor(this.hard, this.stage) * 1000;
  }

  private task(seat: number): Task | undefined {
    return this.current.tasks.find((t) => t.seat === seat);
  }

  private remaining(now: number) {
    if (this.phase === "armed" || this.phase === "finale")
      return Math.max(0, this.deadline - (this.pausedAt ?? now));
    return this.left;
  }

  private holdProgress(now: number) {
    if (this.phase !== "finale" || this.holdSince === undefined) return 0;
    return Math.min(1, ((this.pausedAt ?? now) - this.holdSince) / holdMs);
  }

  private tick() {
    if (this.phase === "finished") return;
    const now = performance.now();
    let changed = false;
    // Ohne Fernseher sind die Regeln unsichtbar, ohne Team würde alles überbrückt:
    // in beiden Fällen pausiert die Bombe.
    const reason: BombView["paused"] = !this.online(0)
      ? "host"
      : this.members.every((m) => !this.online(m.seat))
        ? "team"
        : false;
    if (reason) {
      if (this.pausedAt === undefined) {
        this.pausedAt = now;
        this.holdSince = undefined;
      }
      if (this.pauseReason !== reason) {
        this.pauseReason = reason;
        this.notify();
      }
      return;
    }
    if (this.pausedAt !== undefined) {
      const pause = now - this.pausedAt;
      this.deadline += pause;
      this.phaseEnd += pause;
      for (const m of this.members)
        if (m.offlineSince !== undefined) m.offlineSince += pause;
      this.pausedAt = undefined;
      this.pauseReason = false;
      changed = true;
    }
    for (const m of this.members) {
      if (this.online(m.seat)) {
        if (m.offlineSince !== undefined) {
          m.offlineSince = undefined;
          changed = true;
        }
        continue;
      }
      if (m.holding) {
        m.holding = false;
        this.holdSince = undefined;
        changed = true;
      }
      if (m.offlineSince === undefined) {
        m.offlineSince = now;
        changed = true;
      }
      if (
        this.phase === "armed" &&
        !m.solved &&
        !m.bypassed &&
        now - m.offlineSince >= graceMs
      ) {
        m.bypassed = true;
        changed = true;
      }
    }
    if (this.phase === "intro" && now >= this.phaseEnd) {
      this.phase = "armed";
      this.deadline = now + this.stageMs();
      changed = true;
    } else if (this.phase === "cleared" && now >= this.phaseEnd) {
      this.stage++;
      this.prepare(now);
      changed = true;
    } else if (this.phase === "armed" || this.phase === "finale") {
      if (now >= this.deadline) return this.finish("exploded", now);
      if (this.phase === "armed") changed = this.advance(now) || changed;
      else {
        const needed = this.members.filter((m) => this.online(m.seat));
        if (needed.length && needed.every((m) => m.holding)) {
          this.holdSince ??= now;
          if (now - this.holdSince >= holdMs)
            return this.finish("defused", now);
        } else this.holdSince = undefined;
      }
    }
    const shown =
      this.phase +
      Math.ceil(this.remaining(now) / 1000) +
      Math.floor(this.holdProgress(now) * 10);
    if (changed || shown !== this.shown) {
      this.shown = shown;
      this.notify();
    }
  }

  // Sind alle Module gelöst oder überbrückt, geht es zum nächsten Zünder oder ins Finale.
  private advance(now: number) {
    if (
      this.phase !== "armed" ||
      !this.members.every((m) => m.solved || m.bypassed)
    )
      return false;
    if (this.stage < stageCount) {
      this.phase = "cleared";
      this.left = Math.max(0, this.deadline - now);
      this.phaseEnd = now + clearedMs;
    } else this.phase = "finale";
    return true;
  }

  // Vorzeitiges Ende durch den Host: Takt anhalten, nichts mehr melden.
  dispose() {
    clearInterval(this.timer);
  }

  private finish(outcome: NonNullable<BombView["outcome"]>, now: number) {
    this.phase = "finished";
    this.outcome = outcome;
    this.left = outcome === "defused" ? Math.max(0, this.deadline - now) : 0;
    this.holdSince = undefined;
    for (const m of this.members) m.holding = false;
    clearInterval(this.timer);
    this.notify();
  }

  move(seat: number, id: unknown, stage: unknown, move: unknown) {
    if (id !== this.id || stage !== this.stage || this.pausedAt !== undefined)
      return;
    const member = this.members.find((m) => m.seat === seat);
    if (!member || !move || typeof move !== "object") return;
    const now = performance.now();
    if (
      (this.phase === "armed" || this.phase === "finale") &&
      now >= this.deadline
    )
      return this.finish("exploded", now);
    if ((move as { kind?: unknown }).kind === "hold") {
      if (this.phase !== "finale") return;
      const down = (move as { down?: unknown }).down === true;
      if (member.holding === down) return;
      member.holding = down;
      if (!down) this.holdSince = undefined;
      this.notify();
      return;
    }
    if (
      this.phase !== "armed" ||
      member.solved ||
      member.bypassed ||
      now < member.cooldown
    )
      return;
    const task = this.task(seat)!;
    const parsed = parse(move, task.module);
    if (!parsed) return;
    const module = task.module;
    if (parsed.kind === "cut" && module.kind === "wires")
      module.wires[parsed.wire].cut = true;
    if (parsed.kind === "switches" && module.kind === "switches")
      module.switches.forEach((s, i) => (s.up = parsed.up[i]));
    if (parsed.kind === "code" && module.kind === "code")
      module.digits = parsed.digits;
    if (parsed.kind === "keys" && module.kind === "keypad")
      module.pressed = parsed.order;
    member.touched = true;
    if (accepts(task, this.current.badges, parsed)) {
      member.solved = true;
      this.flash = { kind: "solved", seat, n: ++this.flashes, move: parsed.kind };
      this.advance(now);
    } else {
      this.strikes++;
      this.deadline -= penaltyMs;
      member.cooldown = now + cooldownMs;
      this.flash = { kind: "strike", seat, n: ++this.flashes, move: parsed.kind };
      if (this.strikes >= maxStrikes || this.deadline <= now)
        return this.finish("exploded", now);
    }
    this.notify();
  }

  solution(seat: number) {
    const task = this.task(seat);
    return task && answer(task, this.current.badges);
  }

  view(seat: number): BombView {
    if (this.phase === "setup")
      return {
        id: this.id,
        hard: this.hard,
        stage: 1,
        phase: this.phase,
        seconds: 0,
        paused: false,
        strikes: 0,
        hold: 0,
        team: [],
      };
    const now = performance.now();
    const base: BombView = {
      id: this.id,
      hard: this.hard,
      stage: this.stage,
      phase: this.phase,
      outcome: this.outcome,
      seconds: Math.ceil(this.remaining(now) / 1000),
      paused: this.pauseReason,
      strikes: this.strikes,
      hold: this.holdProgress(now),
      flash: this.flash,
      team: this.members.map((m) => ({
        seat: m.seat,
        name: m.name,
        kind: this.task(m.seat)!.module.kind,
        solved: m.solved,
        bypassed: m.bypassed,
        holding: m.holding,
        online: this.online(m.seat),
        shape: shapeOf(this.task(m.seat)!.module, m.touched),
      })),
    };
    if (seat === 0)
      return {
        ...base,
        rules: this.current.tasks.map(({ seat, rule }) => ({ seat, rule })),
        // Plaketten Abwesender sofort zeigen, damit jede Regel lösbar bleibt (Invariante I1).
        open: this.members
          .filter((m) => m.bypassed || !this.online(m.seat))
          .map((m) => ({
            seat: m.seat,
            badge: { ...this.current.badges.get(m.seat)! },
          })),
        solutions:
          this.outcome === "exploded"
            ? this.members
                .filter((m) => !m.solved && !m.bypassed)
                .map((m) => ({ seat: m.seat, move: this.solution(m.seat)! }))
            : undefined,
      };
    const task = this.task(seat);
    if (!task) return base;
    return {
      ...base,
      module: structuredClone(task.module),
      badge: { ...this.current.badges.get(seat)! },
    };
  }
}
