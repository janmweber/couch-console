// Eisschollen-Arena: Zustandsautomat mit festem 50-ms-Takt (Spec docs/ice-arena-3d-spec.md).
import { randomUUID } from "node:crypto";
import {
  bounce,
  creditTicks,
  dash,
  dead,
  edgeTicks,
  endTicks,
  eventTicks,
  floeAt,
  introTicks,
  knockPoints,
  maxEvents,
  minPlayers,
  plainIce,
  roundOptions,
  staleTicks,
  startRadius,
  survivorPoints,
  tiePoints,
  tps,
  type IceBodyState,
  type IceEvent,
  type IceFloe,
  type IcePhase,
  type IceRounds,
  type IceSetup,
  type IceView,
} from "../../shared/ice.ts";
import { cryptoRng, shuffle, type Rng } from "../tavern/rng.ts";
import { slide, type Puck, type Push } from "./physics.ts";

type Person = { seat: number; name: string; character: number };
type Member = Person & { points: number };
type Body = Puck & {
  seat: number;
  state: IceBodyState;
  out: number; // Ticks in Folge außerhalb der Kante
  cool: number;
  wish: number; // Restticks eines zu frühen Dash-Drucks
  stick: { x: number; z: number; at: number };
  touch?: { by: number; at: number }; // letzte Berührung durch andere
  hits: number; // Zähler für die Vibration am Handy
};
type EventData = IceEvent extends infer E ? (E extends IceEvent ? Omit<E, "id" | "tick"> : never) : never;

export type IceOptions = {
  rng?: Rng;
  timer?: boolean; // false: kein eigener Takt, Tests rufen step() selbst auf
};

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const released = () => ({ x: 0, z: 0, at: -Infinity });

export class Ice {
  readonly id = randomUUID();
  phase: IcePhase = "setup";
  round = 0;
  bodies: Body[] = []; // Aufstellung dieser Runde, nach Platz sortiert
  members: Member[] = []; // Teilnehmer der Partie, fest ab „Los geht’s“
  private setup: IceSetup;
  private tick = 0;
  private left = 0; // Restticks von roundIntro und roundEnd
  private played = 0; // Ticks seit „LOS!“
  private floe: IceFloe = { start: 0, safe: 0 };
  private gains = new Map<number, number>();
  private falls: { seat: number; by?: number }[] = [];
  private events: IceEvent[] = [];
  private eventId = 0;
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
    previous?: IceSetup,
    options: IceOptions = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.setup = previous ?? { rounds: 5 };
    this.rng = options.rng ?? cryptoRng;
    this.useTimer = options.timer !== false;
  }

  // Eine Revanche übernimmt die Einstellungen, nicht die Punkte.
  carry(): IceSetup {
    return this.setup;
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  // Ohne Fernseher sieht niemand das Eis: Dann ruht die Runde. Folgt direkt aus der Verbindung.
  private get paused() {
    return this.phase !== "setup" && this.phase !== "finished" && !this.online(0);
  }

  // Rundenende abgelaufen, aber zu wenige Handys für eine neue Runde.
  private get waiting() {
    return this.phase === "roundEnd" && this.left <= 0 && this.present().length < minPlayers;
  }

  private present() {
    return this.members.filter((m) => this.online(m.seat));
  }

  // --- Eingaben. `seat` kommt aus der Sitzung, alles andere ist ungeprüft. ----------------------
  command(seat: number, id: unknown, round: unknown, cmd: unknown) {
    if (id !== this.id || round !== this.round || !cmd || typeof cmd !== "object") return;
    const c = cmd as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (c.type === "setup") this.configure(c.setup);
      else if (c.type === "begin") this.begin();
    } else if (c.type === "dash" && this.phase === "play" && !this.paused) {
      const body = this.standing(seat);
      if (body) body.wish = dash.wish;
    }
  }

  // Handy oben = am Fernseher nach hinten (−z). Schon beim Countdown erlaubt, wirkt aber erst ab „LOS!“.
  stick(seat: number, id: unknown, round: unknown, x: unknown, y: unknown) {
    if (id !== this.id || round !== this.round || this.paused) return;
    if (this.phase !== "play" && this.phase !== "roundIntro") return;
    if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const body = this.standing(seat);
    if (!body) return;
    const k = 1 / Math.max(1, Math.hypot(x, y));
    body.stick = { x: x * k, z: y * k, at: this.tick };
  }

  private standing(seat: number) {
    return this.bodies.find((b) => b.seat === seat && b.state !== "out");
  }

  private configure(input: unknown) {
    if (!input || typeof input !== "object") return;
    const { rounds } = input as Record<string, unknown>;
    if (!(roundOptions as readonly unknown[]).includes(rounds)) return;
    this.setup = { rounds: rounds as IceRounds };
    this.notify();
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.members = players.map(({ seat, name, character }) => ({ seat, name, character, points: 0 }));
    this.startRound();
    if (this.useTimer) this.startTimer();
    this.notify();
  }

  // Fester Takt; verspätete Intervalle holen bis zu 5 Ticks nach, älterer Rückstand verfällt.
  private startTimer() {
    const origin = performance.now();
    let done = 0;
    this.timer = setInterval(() => {
      const due = Math.floor((performance.now() - origin) / (1000 / tps));
      let changed = false;
      for (let n = 0; n < 5 && done < due && this.timer; n++) {
        done++;
        if (this.advance()) changed = true;
      }
      done = Math.max(done, due);
      if (changed) this.notify();
    }, 1000 / tps);
    this.timer.unref();
  }

  // --- Runden ------------------------------------------------------------------------------------
  // Nur wer gerade verbunden ist, wird aufgestellt; sonst gäbe es geschenkte KOs.
  private startRound() {
    this.round++;
    this.phase = "roundIntro";
    this.left = introTicks;
    this.played = 0;
    this.gains = new Map();
    this.falls = [];
    this.events = [];
    const cast = shuffle(this.rng, this.present());
    const start = startRadius(cast.length);
    this.floe = floeAt(start, 0);
    // Ohne Versatz stünden zwei Figuren hintereinander statt nebeneinander.
    this.bodies = cast
      .map((m, i): Body => {
        const angle = (i / cast.length) * 2 * Math.PI + Math.PI / cast.length - Math.PI / 2;
        return {
          seat: m.seat,
          x: Math.cos(angle) * start * 0.6,
          z: Math.sin(angle) * start * 0.6,
          vx: 0,
          vz: 0,
          yaw: Math.atan2(-Math.sin(angle), -Math.cos(angle)),
          mass: 1,
          dash: 0,
          state: "in",
          out: 0,
          cool: 0,
          wish: 0,
          stick: released(),
          hits: 0,
        };
      })
      .sort((a, b) => a.seat - b.seat);
  }

  private award(seat: number, points: number) {
    const member = this.members.find((m) => m.seat === seat);
    if (!member) return;
    member.points += points;
    this.gains.set(seat, (this.gains.get(seat) ?? 0) + points);
  }

  private endRound(fallen: Body[]) {
    const last = this.bodies.find((b) => b.state !== "out");
    if (last) {
      this.award(last.seat, survivorPoints);
      // Wer gewinnt, während er taumelt, landet wieder auf dem Eis.
      const d = Math.hypot(last.x, last.z),
        inside = Math.max(0, this.floe.safe - 0.3);
      if (d > inside) {
        last.x *= inside / d;
        last.z *= inside / d;
      }
      last.state = "in";
      last.vx = last.vz = last.dash = 0;
    } else for (const b of fallen) this.award(b.seat, tiePoints);
    this.phase = "roundEnd";
    this.left = endTicks;
  }

  // --- Takt (Spec 2.3) -----------------------------------------------------------------------------
  // Ein Tick mit Ansicht; der eigene Takt fasst nachgeholte Ticks dagegen zu einer Ansicht zusammen.
  step() {
    if (this.advance()) this.notify();
  }

  private count() {
    return this.phase === "roundIntro" ? Math.ceil(this.left / 17) : undefined;
  }

  // Rechnet einen Tick; true, wenn sich sichtbar etwas geändert hat.
  private advance(): boolean {
    if (this.phase === "setup" || this.phase === "finished") return false;
    if (this.paused) {
      // Nach der Pause startet niemand mit alten Eingaben.
      for (const b of this.bodies) {
        b.stick = released();
        b.wish = 0;
      }
      return false; // die Pause selbst meldet schon die Lobby beim Verbindungswechsel
    }
    this.tick++;
    if (this.phase === "play") {
      this.simulate();
      this.events = this.events.filter((e) => this.tick - e.tick < eventTicks).slice(-maxEvents);
      return true;
    }
    if (this.phase === "roundIntro") {
      const before = this.count();
      if (--this.left <= 0) this.phase = "play";
      return this.count() !== before;
    }
    if (this.left > 0 && --this.left > 0) return false;
    if (this.round >= this.setup.rounds) {
      this.phase = "finished";
      this.dispose();
    } else if (this.present().length >= minPlayers) this.startRound();
    else return this.tick % tps === 0; // wartet; ab und zu melden, damit der Hinweis erscheint
    return true;
  }

  private simulate() {
    const alive = this.bodies.filter((b) => b.state !== "out");
    for (const b of alive) this.steer(b);
    const contacts = slide(alive, (b): Push => b.stick, plainIce);
    for (const { a, b, x, z, power } of contacts) {
      a.touch = { by: b.seat, at: this.tick };
      b.touch = { by: a.seat, at: this.tick };
      if (power < bounce.loud) continue;
      a.hits++;
      b.hits++;
      this.say({ kind: "hit", a: a.seat, b: b.seat, x: round3(x), z: round3(z), power: round3(power) });
    }
    this.shrink();
    const fallen = alive.filter((b) => this.topples(b));
    for (const b of fallen) this.fall(b);
    if (alive.length - fallen.length <= 1) this.endRound(fallen);
  }

  // Übernimmt Stick und Dash-Wunsch. Ohne Verbindung oder frische Eingabe rutscht die Figur nur noch aus.
  private steer(b: Body) {
    if (b.cool > 0) b.cool--;
    const online = this.online(b.seat);
    const idle = !online || this.tick - b.stick.at > staleTicks || Math.hypot(b.stick.x, b.stick.z) < dead;
    if (idle) b.stick = { ...b.stick, x: 0, z: 0 };
    else if (b.dash === 0) b.yaw = Math.atan2(b.stick.z, b.stick.x);
    if (!online) b.wish = 0;
    if (b.wish === 0) return;
    b.wish--;
    if (b.cool > 0) return;
    b.wish = 0;
    b.dash = dash.ticks;
    b.cool = dash.cool;
    this.say({ kind: "dash", seat: b.seat });
  }

  private shrink() {
    const before = this.floe;
    this.floe = floeAt(before.start, ++this.played);
    const { safe, next } = this.floe;
    if (next !== undefined && before.next === undefined) this.say({ kind: "crack", radius: next });
    if (safe < before.safe && before.crack !== 1) this.say({ kind: "break", radius: safe });
  }

  // Kurze Gnadenfrist an der Kante statt Pixel-Tod: erst nach edgeTicks in Folge draußen geht es abwärts.
  private topples(b: Body) {
    const { safe } = this.floe;
    b.out = safe <= 0 || Math.hypot(b.x, b.z) > safe ? b.out + 1 : 0;
    b.state = b.out > 0 ? "edge" : "in";
    return b.out >= edgeTicks;
  }

  private fall(b: Body) {
    b.state = "out";
    b.dash = 0;
    const by = b.touch && this.tick - b.touch.at <= creditTicks ? b.touch.by : undefined;
    if (by !== undefined) this.award(by, knockPoints);
    this.falls.push({ seat: b.seat, by });
    this.say({ kind: "splash", seat: b.seat, x: round3(b.x), z: round3(b.z), vx: round3(b.vx), vz: round3(b.vz), by });
  }

  private say(data: EventData) {
    this.events.push({ id: ++this.eventId, tick: this.tick, ...data } as IceEvent);
  }

  // --- Ansichten -------------------------------------------------------------------------------------
  // Handys bekommen keine Positionen. Geheim ist hier nichts, das spart nur Bandbreite.
  view(seat: number): IceView {
    const { phase, round } = this;
    const people: Member[] = phase === "setup" ? this.roster().map((p) => ({ ...p, points: 0 })) : this.members;
    const last = this.bodies.find((b) => b.state !== "out");
    const best = Math.max(...this.members.map((m) => m.points));
    const base = {
      id: this.id,
      phase,
      round,
      rounds: this.setup.rounds,
      paused: this.paused,
      waiting: this.waiting,
      count: this.count(),
      seats: people.map(({ seat, name, character, points }) => ({
        seat,
        name,
        character,
        points,
        online: this.online(seat),
        alive: !!this.standing(seat),
      })),
      ...(phase === "roundEnd" && {
        gains: [...this.gains].map(([seat, points]) => ({ seat, points, survived: last?.seat === seat })),
        falls: this.falls,
      }),
      ...(phase === "finished" && {
        champions: this.members.filter((m) => m.points === best).map((m) => m.seat),
      }),
      ...(phase === "setup" && {
        setup: {
          ...this.setup,
          problem:
            people.filter((p) => this.online(p.seat)).length < minPlayers
              ? "Es müssen mindestens zwei Handys verbunden sein."
              : undefined,
        },
      }),
    };
    if (seat === 0)
      return {
        ...base,
        role: "tv",
        tick: this.tick,
        floe: phase === "setup" ? undefined : this.roundedFloe(),
        bodies: this.bodies.map((b) => ({
          seat: b.seat,
          x: round3(b.x),
          z: round3(b.z),
          yaw: round3(b.yaw),
          state: b.state,
          dash: b.dash > 0,
          cool: b.cool,
        })),
        events: this.events,
      };
    const body = this.bodies.find((b) => b.seat === seat);
    const member = this.members.some((m) => m.seat === seat);
    return {
      ...base,
      role: "pad",
      me: member
        ? { state: body?.state ?? "absent", cool: body?.cool ?? 0, hits: body?.hits ?? 0 }
        : undefined,
    };
  }

  private roundedFloe(): IceFloe {
    const { start, safe, next, crack } = this.floe;
    return { start, safe: round3(safe), next, crack: crack === undefined ? undefined : round3(crack) };
  }
}
