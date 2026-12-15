// Boxkampf: server-autoritativer Kampf-Zustandsautomat (Meilenstein 1: KI-Kampf und 1v1).
// Alle Zeiten laufen auf einer pausierbaren Kampfuhr. Treffer werden exakt zum Impact-Zeitpunkt
// aufgelöst; vor jeder Eingabe werden fällige Impacts abgearbeitet, damit die Eingangsreihenfolge zählt.
import { randomInt, randomUUID } from "node:crypto";
import {
  aiNames,
  blockTable,
  bodyFactor,
  bufferMs,
  comboGap,
  defaultOptions,
  forfeitMs,
  gassedMs,
  grazeFactor,
  guardDelay,
  guardRegenFactor,
  isMove,
  knockdownPenalty,
  leanDelay,
  meterRegen,
  meterRegenGuard,
  phaseMs,
  regenDelay,
  regenPerSecond,
  resumeMs,
  roundBonus,
  spamCost,
  spamLimit,
  tiredBelow,
  tiredDamage,
  tiredMeter,
  tiredRecovery,
  tiredWindup,
  timing,
  type BoxEvent,
  type BoxingCommand,
  type BoxingOptions,
  type BoxingView,
  type FighterView,
  type Hand,
  type Lean,
  type Outcome,
  type Phase,
  type PunchKind,
  type Zone,
} from "../shared/boxing.ts";
import { createBot, type Bot, type Random, type Sight, type Snapshot } from "./boxingBot.ts";

type Punch = {
  kind: PunchKind;
  hand: Hand;
  zone: Zone;
  start: number;
  impact: number;
  end: number;
  lock: number; // frühester Start eines Schlags mit der anderen Hand
  tired: boolean;
  order: number;
  result?: "hit" | "block" | "dodge" | "miss";
};
type Fighter = {
  seat: number;
  name: string;
  character: number;
  ready: boolean;
  hp: number;
  stamina: number;
  guardMeter: number;
  guard: boolean;
  guardAt: number;
  lean: Lean;
  leanAt: number;
  action?: Punch;
  queued?: { kind: PunchKind; hand: Hand; zone: Zone };
  lastStart: number;
  stunUntil: number;
  counterUntil: number;
  invulnUntil: number;
  kdRound: number;
  kdTotal: number;
  stats: { thrown: number; landed: number; counters: number; damage: number };
  inputs: number[];
  roundDamage: number;
  rounds: number;
  wins: number;
  offlineSince?: number;
};
export type Participant = { seat: number; name: string; character: number };

const AI = -1;

export class Boxing {
  readonly id = randomUUID();
  readonly bout = 1;
  readonly mode: "ai" | "duel";
  readonly options: BoxingOptions;
  phase: Phase = "brief";
  round = 1;
  outcome?: Outcome;
  private readonly fighters: [Fighter, Fighter];
  private readonly spectators: Participant[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly bot?: Bot;
  private readonly origin = performance.now();
  private pausedAt?: number;
  private pausedTotal = 0;
  private pauseSince = 0;
  private resumeAt?: number;
  private hostHold = false;
  private phaseEnd = 0;
  private endsAt = 0;
  private lastTick = 0;
  private ticks = 0;
  private order = 0;
  private seq = 0;
  private events: BoxEvent[] = [];
  private cards: (0 | 1 | -1)[] = [];
  private shown = "";
  private readonly timer: NodeJS.Timeout;
  private wake?: NodeJS.Timeout;

  constructor(
    players: Participant[],
    notify: () => void,
    online: (seat: number) => boolean,
    options: BoxingOptions = defaultOptions,
    rand: Random = (max) => randomInt(max),
  ) {
    this.notify = notify;
    this.online = online;
    this.options = { ...options };
    const fighter = (p: Participant): Fighter => ({
      seat: p.seat,
      name: p.name,
      character: p.character,
      ready: p.seat === AI,
      hp: 100,
      stamina: 100,
      guardMeter: 100,
      guard: false,
      guardAt: -Infinity,
      lean: 0,
      leanAt: -Infinity,
      lastStart: -Infinity,
      stunUntil: -Infinity,
      counterUntil: -Infinity,
      invulnUntil: -Infinity,
      kdRound: 0,
      kdTotal: 0,
      stats: { thrown: 0, landed: 0, counters: 0, damage: 0 },
      inputs: [],
      roundDamage: 0,
      rounds: 0,
      wins: 0,
    });
    if (players.length === 1) {
      this.mode = "ai";
      const human = players[0];
      this.fighters = [
        fighter(human),
        fighter({
          seat: AI,
          name: "KI · " + aiNames[this.options.ai],
          character: (human.character + 4) % 8,
        }),
      ];
      this.bot = createBot(this.options.ai, rand);
      this.spectators = [];
    } else {
      this.mode = "duel";
      this.fighters = [fighter(players[0]), fighter(players[1])];
      this.spectators = players.slice(2);
    }
    this.phaseEnd = this.clock() + phaseMs.brief;
    this.timer = setInterval(() => this.tick(), 100);
    this.timer.unref();
  }

  // Kampfuhr: steht während einer Pause.
  private clock() {
    return (this.pausedAt ?? performance.now()) - this.origin - this.pausedTotal;
  }
  private cornerOf(seat: number): 0 | 1 | undefined {
    if (this.fighters[0].seat === seat) return 0;
    if (this.fighters[1].seat === seat) return 1;
  }
  private humans() {
    return this.fighters.filter((f) => f.seat !== AI);
  }
  private event(e: Omit<BoxEvent, "seq">) {
    this.events.push({ ...e, at: Math.round(e.at), seq: ++this.seq });
    if (this.events.length > 16) this.events.shift();
  }
  // Bricht laufende Schläge ab: sie gehen ins Leere und blockieren nichts mehr.
  private stopActions() {
    const c = this.clock();
    for (const f of this.fighters) {
      const a = f.action;
      if (a) {
        a.result ??= "miss";
        a.end = Math.min(a.end, c);
        a.lock = Math.min(a.lock, c);
      }
      f.queued = undefined;
    }
    clearTimeout(this.wake);
    this.wake = undefined;
  }

  // ---------- Eingaben ----------

  act(seat: number, id: unknown, bout: unknown, move: unknown) {
    if (id !== this.id || bout !== this.bout || this.phase === "finished") return;
    if (!isMove(move)) return;
    const corner = this.cornerOf(seat);
    if (corner === undefined || this.pausedAt !== undefined) return;
    const f = this.fighters[corner];
    const t = this.clock();
    if (this.phase === "fight") {
      this.run(Math.min(t, this.endsAt));
      if (this.phase === "fight" && t >= this.endsAt) this.endRound(t);
    }
    switch (move.t) {
      case "ready":
        if (this.phase !== "brief" || f.ready) return;
        f.ready = true;
        if (this.fighters.every((x) => x.ready)) this.enter("intro");
        break;
      case "guard":
        if (this.phase === "result" || f.guard === move.on) return;
        f.guard = move.on;
        f.guardAt = t;
        break;
      case "lean":
        if (this.phase === "result" || f.lean === move.dir) return;
        f.lean = move.dir;
        f.leanAt = t;
        break;
      case "punch":
        if (this.phase !== "fight") return;
        this.punch(f, move, t);
        break;
      default:
        return; // Aufstehen und Publikum folgen in späteren Meilensteinen.
    }
    this.schedule();
    this.notify();
  }

  // Deckung und Lean lösen, z. B. beim Verbindungsabbruch.
  release(seat: number) {
    const corner = this.cornerOf(seat);
    if (corner === undefined || this.phase === "finished") return;
    const f = this.fighters[corner];
    if (!f.guard && f.lean === 0) return;
    const t = this.clock();
    if (this.phase === "fight") this.run(Math.min(t, this.endsAt));
    f.guard = false;
    f.guardAt = t;
    f.lean = 0;
    f.leanAt = t;
    this.notify();
  }

  command(cmd: BoxingCommand) {
    if (this.phase === "finished") return;
    const real = performance.now();
    if (cmd === "pause") {
      if (this.hostHold) return;
      this.hostHold = true;
      this.resumeAt = undefined;
      if (this.pausedAt === undefined) this.halt(real);
    } else if (cmd === "resume") {
      if (!this.hostHold) return;
      this.hostHold = false;
    } else if (cmd === "forfeit") {
      const gone = this.humans().find((f) => !this.online(f.seat));
      if (this.mode === "duel" && gone && this.phase !== "result")
        return this.forfeit(gone);
      return this.abort();
    } else if (this.pausedAt !== undefined) return;
    else if (cmd === "begin") {
      if (this.phase !== "brief") return;
      this.enter("intro");
    } else if (cmd === "skip") {
      if (this.phase === "fight") return;
      this.advance();
    }
    this.notify();
  }

  private punch(
    f: Fighter,
    move: { kind: PunchKind; hand: Hand; zone: Zone },
    t: number,
  ) {
    // Spam-Bremse: mehr als sechs Schlag-Eingaben pro gleitender Sekunde werden verworfen.
    f.inputs = f.inputs.filter((x) => x > t - 1000);
    f.inputs.push(t);
    if (f.inputs.length > spamLimit) {
      f.stamina = Math.max(0, f.stamina - spamCost);
      return;
    }
    const at = this.earliest(f, move.hand);
    const p = { kind: move.kind, hand: move.hand, zone: move.zone };
    if (at <= t) this.start(f, p, t);
    else if (!f.queued && at - t <= bufferMs) f.queued = p;
  }

  private earliest(f: Fighter, hand: Hand) {
    let at = f.stunUntil;
    const a = f.action;
    if (a) at = Math.max(at, a.hand === hand ? a.end : a.lock);
    return at;
  }

  private start(
    f: Fighter,
    p: { kind: PunchKind; hand: Hand; zone: Zone },
    at: number,
  ) {
    const s = timing[p.kind];
    const corner = this.cornerOf(f.seat)!;
    if (f.stamina <= 0 || f.stamina - s.cost < 0) {
      // Ausgepumpt: Schlag fällt aus, Deckung fällt (Taumeln).
      f.stunUntil = Math.max(f.stunUntil, at + gassedMs);
      f.queued = undefined;
      this.event({ kind: "gassed", corner, at });
      return;
    }
    const tired = f.stamina < tiredBelow;
    f.stamina -= s.cost;
    const impact = at + s.windup * (tired ? tiredWindup : 1);
    f.action = {
      ...p,
      start: at,
      impact,
      end: impact + s.recovery * (tired ? tiredRecovery : 1),
      lock: impact + comboGap,
      tired,
      order: ++this.order,
    };
    f.lastStart = at;
    f.stats.thrown++;
  }

  // Arbeitet fällige Impacts und gepufferte Schläge in zeitlicher Reihenfolge ab.
  private run(limit: number) {
    for (let n = 0; n < 64; n++) {
      if (this.phase !== "fight" || this.pausedAt !== undefined) return;
      let best:
        | { at: number; f: Fighter; impact: boolean; start: number; order: number }
        | undefined;
      for (const f of this.fighters) {
        const a = f.action;
        const options = [];
        if (a && !a.result && a.impact <= limit)
          options.push({ at: a.impact, f, impact: true, start: a.start, order: a.order });
        if (f.queued) {
          const at = this.earliest(f, f.queued.hand);
          if (at <= limit)
            options.push({ at, f, impact: false, start: at, order: Infinity });
        }
        for (const o of options)
          if (
            !best ||
            o.at < best.at ||
            (o.at === best.at &&
              (Number(o.impact) > Number(best.impact) ||
                (o.impact === best.impact &&
                  (o.start < best.start ||
                    (o.start === best.start && o.order < best.order)))))
          )
            best = o;
      }
      if (!best) return;
      if (best.impact) this.resolve(best.f, best.at);
      else {
        const q = best.f.queued!;
        best.f.queued = undefined;
        this.start(best.f, q, best.at);
      }
    }
  }

  private schedule() {
    clearTimeout(this.wake);
    this.wake = undefined;
    if (this.phase !== "fight" || this.pausedAt !== undefined) return;
    let next = Infinity;
    for (const f of this.fighters) {
      if (f.action && !f.action.result) next = Math.min(next, f.action.impact);
      if (f.queued) next = Math.min(next, this.earliest(f, f.queued.hand));
    }
    if (next === Infinity) return;
    this.wake = setTimeout(() => {
      this.wake = undefined;
      if (this.phase !== "fight" || this.pausedAt !== undefined) return;
      const now = this.clock();
      this.run(Math.min(now, this.endsAt));
      this.schedule();
      this.notify();
    }, Math.max(0, Math.ceil(next - this.clock())));
    this.wake.unref();
  }

  // Trefferauflösung zum Zeitpunkt T in der festgelegten Reihenfolge.
  private resolve(att: Fighter, T: number) {
    const a = att.action!;
    const corner = this.cornerOf(att.seat)!;
    const target = (1 - corner) as 0 | 1;
    const def = this.fighters[target];
    const s = timing[a.kind];
    const base = { corner: target, at: T, punch: a.kind, hand: a.hand, zone: a.zone };
    if (def.invulnUntil > T) {
      a.result = "miss";
      return;
    }
    const stunned = def.stunUntil > T;
    let graze = false;
    if (!stunned && def.lean !== 0 && def.leanAt <= T - leanDelay) {
      if (a.zone === "head") {
        a.result = "dodge";
        this.event({ ...base, kind: "dodge" });
        return;
      }
      graze = true; // Körpertreffer streift den ausweichenden Gegner.
    }
    const busy = def.action && def.action.start <= T && T < def.action.end;
    const lastEnd = def.action && def.action.end <= T ? def.action.end : -Infinity;
    const guarded =
      !graze &&
      def.guard &&
      !stunned &&
      !busy &&
      Math.max(def.guardAt, def.stunUntil, lastEnd) <= T - guardDelay;
    const factor =
      (a.zone === "body" ? bodyFactor : 1) *
      (a.tired ? tiredDamage : 1) *
      (graze ? grazeFactor : 1);
    let damage: number;
    let stun = 0;
    let kind: "hit" | "block" = "hit";
    if (guarded) {
      const b = blockTable[a.kind][a.zone];
      def.guardMeter = Math.max(
        0,
        def.guardMeter - b.meter * (def.stamina < tiredBelow ? tiredMeter : 1),
      );
      damage = b.flat ?? Math.round(s.damage * factor * b.factor);
      if (b.recoil) {
        a.end += b.recoil;
        a.lock = Math.max(a.lock, T + b.recoil);
      }
      if (b.through) {
        if (a.zone === "head") stun = s.stun;
      } else kind = "block";
    } else {
      damage = Math.round(s.damage * factor);
      if (a.zone === "head" && !graze) stun = s.stun;
      if (a.zone === "body")
        def.stamina = Math.max(0, def.stamina - s.drain * (graze ? grazeFactor : 1));
    }
    damage = Math.max(1, damage);
    a.result = kind;
    def.hp = Math.max(0, def.hp - damage);
    if (stun) def.stunUntil = Math.max(def.stunUntil, T + stun);
    att.stats.damage += damage;
    att.roundDamage += damage;
    if (kind === "hit") att.stats.landed++;
    this.event({ ...base, kind, damage, graze: graze || undefined });
    if (def.hp <= 0) {
      // Meilenstein 1: HP 0 ist sofort KO (Anzählen folgt später).
      this.event({ kind: "ko", corner: target, at: T });
      this.stopActions();
      this.outcome = { winner: corner, method: "ko" };
      att.wins++;
      this.enter("result");
    }
  }

  // ---------- Takt, Phasen, Pause ----------

  private tick() {
    if (this.phase === "finished") return;
    const real = performance.now();
    this.ticks++;
    this.watch(real);
    if ((this.phase as Phase) === "finished") return;
    if (this.pausedAt !== undefined) {
      this.show(this.pauseKey(real));
      return;
    }
    const c = this.clock();
    const dt = Math.max(0, Math.min(500, c - this.lastTick));
    this.lastTick = c;
    if (this.phase === "fight") {
      this.run(Math.min(c, this.endsAt));
      if (this.phase !== "fight") return;
      if (c >= this.endsAt) return this.endRound(c);
      for (const f of this.fighters) this.regen(f, c, dt);
      if (this.bot)
        for (const move of this.bot.decide(this.sight(1)))
          this.act(AI, this.id, this.bout, move);
      this.schedule();
      if (this.ticks % 2 === 0) this.notify(); // Balken mit 5 Hz
      return;
    }
    if (c >= this.phaseEnd) {
      this.advance();
      this.notify();
      return;
    }
    this.show(this.phase + Math.ceil((this.phaseEnd - c) / 1000));
  }

  private show(key: string) {
    if (key === this.shown) return;
    this.shown = key;
    this.notify();
  }

  private regen(f: Fighter, c: number, dt: number) {
    const active = f.action && c < f.action.end;
    if (c - f.lastStart >= regenDelay && !active && c >= f.stunUntil)
      f.stamina = Math.min(
        100,
        f.stamina + (regenPerSecond * dt * (f.guard ? guardRegenFactor : 1)) / 1000,
      );
    f.guardMeter = Math.min(
      100,
      f.guardMeter + ((f.guard ? meterRegenGuard : meterRegen) * dt) / 1000,
    );
  }

  private enter(phase: Phase) {
    const c = this.clock();
    this.phase = phase;
    this.lastTick = c;
    if (phase === "fight") {
      this.endsAt = c + this.options.seconds * 1000;
      this.event({ kind: "bell", corner: 0, at: c });
    } else if (phase === "finished") {
      clearInterval(this.timer);
      this.stopActions();
    } else if (phase !== "knockdown" && phase !== "between")
      this.phaseEnd = c + phaseMs[phase];
  }

  private advance() {
    switch (this.phase) {
      case "brief":
        return this.enter("intro");
      case "intro":
        return this.enter("fight");
      case "roundEnd":
        this.round++;
        for (const f of this.fighters) {
          f.roundDamage = 0;
          f.kdRound = 0;
        }
        return this.enter("fight");
      case "decision":
        this.outcome = this.decide();
        if (this.outcome.winner !== undefined)
          this.fighters[this.outcome.winner].wins++;
        return this.enter("result");
      case "result":
        return this.enter("finished");
    }
  }

  private endRound(c: number) {
    this.stopActions();
    this.event({ kind: "bell", corner: 0, at: c });
    const [a, b] = this.fighters.map(
      (f) => f.roundDamage - knockdownPenalty * f.kdRound,
    );
    const card = a > b ? 0 : b > a ? 1 : -1;
    this.cards.push(card);
    if (card !== -1) this.fighters[card].rounds++;
    if (this.round >= this.options.rounds) this.enter("decision");
    else {
      for (const f of this.fighters) {
        f.hp = Math.min(100, f.hp + roundBonus);
        f.stamina = 100;
        f.guardMeter = 100;
        f.stunUntil = Math.min(f.stunUntil, c);
      }
      this.enter("roundEnd");
    }
    this.notify();
  }

  // Gewonnene Runden → Gesamtschaden → verbleibende HP → Unentschieden.
  private decide(): Outcome {
    const [a, b] = this.fighters;
    for (const [x, y] of [
      [a.rounds, b.rounds],
      [a.stats.damage, b.stats.damage],
      [a.hp, b.hp],
    ])
      if (x !== y) return { winner: x > y ? 0 : 1, method: "points" };
    return { method: "draw" };
  }

  private watch(real: number) {
    for (const f of this.humans()) {
      if (this.online(f.seat)) f.offlineSince = undefined;
      else {
        f.offlineSince ??= real;
        if (f.guard || f.lean !== 0) this.release(f.seat);
      }
    }
    const hostOff = !this.online(0);
    // Ist der Ausgang entschieden, blockieren fehlende Kämpfer nicht mehr.
    const gone =
      this.phase === "result" ? [] : this.humans().filter((f) => !this.online(f.seat));
    if (hostOff || gone.length || this.hostHold) {
      this.resumeAt = undefined;
      if (this.pausedAt === undefined) this.halt(real);
      if (this.mode === "duel") {
        const lost = gone.find((f) => real - f.offlineSince! >= forfeitMs);
        if (lost) this.forfeit(lost);
      }
      return;
    }
    if (this.pausedAt === undefined) return;
    this.resumeAt ??= real + resumeMs;
    if (real >= this.resumeAt) {
      this.pausedTotal += real - this.pausedAt;
      this.pausedAt = undefined;
      this.resumeAt = undefined;
      this.lastTick = this.clock();
      this.schedule();
      this.notify();
    }
  }

  private halt(real: number) {
    if (this.phase === "fight") this.run(Math.min(this.clock(), this.endsAt));
    this.stopActions();
    this.pauseSince = this.clock();
    this.pausedAt = real;
    this.notify();
  }

  private forfeit(f: Fighter) {
    const real = performance.now();
    if (this.pausedAt !== undefined) {
      this.pausedTotal += real - this.pausedAt;
      this.pausedAt = undefined;
    }
    this.hostHold = false;
    this.resumeAt = undefined;
    this.stopActions();
    const loser = this.cornerOf(f.seat)!;
    const winner = (1 - loser) as 0 | 1;
    this.event({ kind: "forfeit", corner: loser, at: this.clock() });
    this.outcome = { winner, method: "forfeit" };
    this.fighters[winner].wins++;
    this.enter("result");
    this.notify();
  }

  private abort() {
    if (this.pausedAt !== undefined) {
      this.pausedTotal += performance.now() - this.pausedAt;
      this.pausedAt = undefined;
    }
    this.outcome ??= { method: "aborted" };
    this.enter("finished");
    this.notify();
  }

  stop() {
    clearInterval(this.timer);
    clearTimeout(this.wake);
  }

  private pauseKey(real: number) {
    const p = this.pauseInfo(real);
    return "p" + p.reason + p.seat + p.forfeitIn + ":" + p.resumeIn;
  }

  private pauseInfo(real: number): NonNullable<BoxingView["paused"]> {
    const hostOff = !this.online(0);
    const gone =
      this.phase === "result" ? [] : this.humans().filter((f) => !this.online(f.seat));
    const offline = hostOff || gone.length > 0;
    const since = Math.round(this.pauseSince);
    if (!offline) {
      const resumeIn =
        this.resumeAt !== undefined
          ? Math.max(0, Math.ceil((this.resumeAt - real) / 1000))
          : undefined;
      return { reason: "host", since, resumeIn };
    }
    const first = gone[0];
    const forfeitIn =
      this.mode === "duel" && first
        ? Math.max(
            0,
            Math.ceil((forfeitMs - (real - (first.offlineSince ?? real))) / 1000),
          )
        : undefined;
    return { reason: "offline", seat: hostOff ? 0 : first.seat, since, forfeitIn };
  }

  // ---------- Sicht ----------

  private snapshot(f: Fighter): Snapshot {
    const a = f.action;
    return {
      hp: f.hp,
      stamina: f.stamina,
      guard: f.guard,
      lean: f.lean,
      stunUntil: f.stunUntil,
      action: a && {
        kind: a.kind,
        hand: a.hand,
        zone: a.zone,
        start: a.start,
        impact: a.impact,
        end: a.end,
        result: a.result,
      },
    };
  }

  // Lagebild für eine KI-Ecke (nur serverintern, nie in einer View).
  sight(corner: 0 | 1): Sight {
    return {
      now: this.clock(),
      me: this.snapshot(this.fighters[corner]),
      foe: this.snapshot(this.fighters[1 - corner]),
    };
  }

  private fighterView(f: Fighter, c: number): FighterView {
    const a = f.action;
    const r = (x: number) => Math.round(x);
    return {
      seat: f.seat,
      name: f.name,
      character: f.character,
      online: f.seat === AI || this.online(f.seat),
      ready: f.ready,
      hp: Math.ceil(f.hp),
      stamina: r(f.stamina),
      guardMeter: r(f.guardMeter),
      guard: f.guard,
      lean: f.lean,
      action:
        a && a.end > c - 600
          ? {
              kind: a.kind,
              hand: a.hand,
              zone: a.zone,
              start: r(a.start),
              impact: r(a.impact),
              end: r(a.end),
            }
          : undefined,
      stun: f.stunUntil > c ? r(f.stunUntil) : 0,
      tired: f.stamina < tiredBelow,
      rounds: f.rounds,
      stats: { ...f.stats },
    };
  }

  view(seat: number): BoxingView {
    const c = this.clock();
    const real = performance.now();
    const corner = seat > 0 ? this.cornerOf(seat) : undefined;
    let you: BoxingView["you"];
    if (corner !== undefined)
      you = { role: "fighter", corner, ready: this.fighters[corner].ready };
    else if (this.spectators.some((s) => s.seat === seat)) you = { role: "spectator" };
    else if (seat > 0) you = { role: "waiting" };
    const fighting = this.phase === "fight";
    return {
      id: this.id,
      bout: this.bout,
      mode: this.mode,
      phase: this.phase,
      paused: this.pausedAt !== undefined ? this.pauseInfo(real) : undefined,
      now: Math.round(c),
      options: this.options,
      round: this.round,
      endsAt: fighting ? Math.round(this.endsAt) : undefined,
      until: !fighting && this.phase !== "finished" ? Math.round(this.phaseEnd) : undefined,
      corners: [this.fighterView(this.fighters[0], c), this.fighterView(this.fighters[1], c)],
      // Ringpuffer der letzten 16 Ereignisse, in der View nur die frischen (Payload klein halten).
      events: this.events.filter((e) => e.at >= c - 2000),
      cards: this.cards.slice(),
      outcome: this.outcome,
      standings: [
        ...this.fighters.filter((f) => f.seat !== AI),
        ...this.spectators.map((p) => ({ ...p, wins: 0 })),
      ].map(({ seat, name, character, wins }) => ({ seat, name, character, wins })),
      hype: [0, 0],
      you,
    };
  }
}
