// Eisschollen-Arena: Zustandsautomat mit festem 50-ms-Takt (Spec docs/ice-arena-3d-spec.md).
import { randomUUID } from "node:crypto";
import {
  bodyRadius,
  bounce,
  bumper,
  core,
  countTicks,
  creditTicks,
  crystal,
  dash,
  dead,
  edgeTicks,
  emoteKinds,
  emoteTicks,
  endTicks,
  eventTicks,
  floeAt,
  gust,
  introTicks,
  knockPoints,
  maxEvents,
  minPlayers,
  modIntroTicks,
  modKinds,
  plainIce,
  roundOptions,
  saveGap,
  saveTicks,
  slickIce,
  staleTicks,
  startRadius,
  survivorPoints,
  thawTicks,
  tiePoints,
  tps,
  type IceAward,
  type IceBodyState,
  type IceEmote,
  type IceEvent,
  type IceFloe,
  type IceMod,
  type IcePhase,
  type IceRounds,
  type IceSetup,
  type IceTitle,
  type IceView,
  type Spot,
} from "../../shared/ice.ts";
import { cryptoRng, shuffle, type Rng } from "../tavern/rng.ts";
import { slide, type Puck, type Push } from "./physics.ts";

type Person = { seat: number; name: string; character: number };
// knocks, saves und flops (Stürze ohne fremde Hilfe) entscheiden am Ende über die Spaß-Titel.
type Member = Person & { points: number; knocks: number; saves: number; flops: number };
type Body = Puck & {
  seat: number;
  state: IceBodyState;
  out: number; // Ticks in Folge außerhalb der Kante
  cool: number;
  wish: number; // Restticks eines zu frühen Dash-Drucks
  stick: { x: number; z: number; at: number };
  touch?: { by: number; at: number }; // letzte Berührung durch andere
  hits: number; // Zähler für die Vibration am Handy
  heavy: number; // Restticks als Schwergewicht
  saved: number; // Tick der letzten Kantenrettung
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
  private thaw = 0; // Restticks des Vorlaufs nach einer Pause in `play`
  private played = 0; // Ticks seit „LOS!“
  private floe: IceFloe = { start: 0, safe: 0 };
  private gains = new Map<number, number>();
  private falls: { seat: number; by?: number }[] = [];
  private mod?: IceMod;
  private bag: IceMod[] = []; // Modifikatoren, die in diesem Durchgang noch nicht dran waren
  private posts: Spot[] = [];
  private wind?: Spot & { blowing: boolean };
  private gem?: Spot; // liegender Kristall
  private gemAt = 0; // Tick der Runde, ab dem der nächste liegt
  private emoted = new Map<number, number>(); // Platz → Tick der letzten Reaktion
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
    this.setup = previous ?? { rounds: 1, mods: [...modKinds] };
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
      if (c.type === "finish" && this.waiting) {
        this.finish();
        this.notify();
      }
      if (this.phase !== "setup") return;
      if (c.type === "setup") this.configure(c.setup);
      else if (c.type === "begin") this.begin();
    } else if (this.paused) return;
    else if (c.type === "dash" && this.phase === "play" && !this.thaw) {
      const body = this.standing(seat);
      if (body) body.wish = dash.wish;
    } else if (c.type === "emote") this.emote(seat, c.emote);
  }

  // Rein kosmetisch, für alle im Wasser und für Zuschauer.
  private mayEmote(seat: number) {
    return (this.phase === "play" || this.phase === "roundEnd") && !this.standing(seat);
  }

  private emoteReady(seat: number) {
    return !this.thaw && this.tick - (this.emoted.get(seat) ?? -Infinity) >= emoteTicks;
  }

  private emote(seat: number, emote: unknown) {
    if (!(emoteKinds as readonly unknown[]).includes(emote)) return;
    if (!this.mayEmote(seat) || !this.emoteReady(seat)) return;
    this.emoted.set(seat, this.tick);
    this.say({ kind: "emote", seat, emote: emote as IceEmote });
    if (this.phase === "roundEnd") this.notify(); // in `play` geht ohnehin jeder Tick hinaus
  }

  // Handy oben = am Fernseher nach hinten (−z). Schon beim Countdown und im Vorlauf erlaubt, wirkt aber erst danach.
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
    const { rounds, mods } = input as Record<string, unknown>;
    if (!(roundOptions as readonly unknown[]).includes(rounds) || !Array.isArray(mods)) return;
    if (mods.length > modKinds.length || !mods.every((m) => (modKinds as readonly unknown[]).includes(m))) return;
    this.setup = { rounds: rounds as IceRounds, mods: modKinds.filter((m) => mods.includes(m)) };
    this.notify();
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat));
    if (players.length < minPlayers) return;
    this.members = players.map(({ seat, name, character }) => ({
      seat,
      name,
      character,
      points: 0,
      knocks: 0,
      saves: 0,
      flops: 0,
    }));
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
    this.mod = this.round > 1 ? this.drawMod() : undefined;
    this.left = this.mod ? modIntroTicks : introTicks;
    this.played = 0;
    this.gains = new Map();
    this.falls = [];
    this.events = [];
    const cast = shuffle(this.rng, this.present());
    const start = startRadius(cast.length);
    this.floe = floeAt(start, 0);
    this.wind = this.gem = undefined;
    this.gemAt = crystal.first;
    this.posts = this.mod === "bumper" ? this.placePosts(cast.length) : [];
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
          heavy: 0,
          saved: -Infinity,
        };
      })
      .sort((a, b) => a.seat - b.seat);
  }

  // Ohne Wiederholung, bis alle dran waren. Auch über die Grenze zweier Durchgänge nie zweimal hintereinander.
  private drawMod() {
    if (!this.bag.length) {
      this.bag = shuffle(this.rng, this.setup.mods);
      if (this.bag.length > 1 && this.bag[0] === this.mod) this.bag.push(this.bag.shift()!);
    }
    return this.bag.shift();
  }

  // Mitten zwischen zwei Startplätzen. Bei ungerader Zahl stehen sich zwei Pfeiler deshalb nur fast gegenüber.
  private placePosts(players: number): Spot[] {
    const first = this.rng.int(players);
    const gaps = players >= 5 ? [first, first + Math.floor(players / 2)] : [first];
    const r = players >= 5 ? bumper.many : bumper.few;
    return gaps.map((gap) => {
      const angle = (gap / players) * 2 * Math.PI - Math.PI / 2;
      return { x: Math.cos(angle) * r, z: Math.sin(angle) * r };
    });
  }

  // Die Pfeiler versinken mit ihrem Ring.
  private standingPosts() {
    return this.posts.filter((p) => Math.hypot(p.x, p.z) < this.floe.safe);
  }

  private member(seat: number) {
    return this.members.find((m) => m.seat === seat);
  }

  private award(seat: number, points: number) {
    const member = this.member(seat);
    if (!member) return;
    member.points += points;
    this.gains.set(seat, (this.gains.get(seat) ?? 0) + points);
  }

  private endRound(fallen: Body[]) {
    const last = this.bodies.find((b) => b.state !== "out");
    if (last) {
      this.award(last.seat, survivorPoints);
      // Wer gewinnt, während er taumelt, landet wieder auf dem Eis.
      const inside = Math.max(0, this.floe.safe - 0.3);
      if (Math.hypot(last.x, last.z) > inside) {
        const posts = this.standingPosts();
        let angle = Math.atan2(last.z, last.x);
        const put = () => {
          last.x = Math.cos(angle) * inside;
          last.z = Math.sin(angle) * inside;
        };
        put();
        // Nicht in einen Pfeiler hinein; die Pfeiler verdecken nur einen kleinen Teil der Kante.
        while (posts.some((p) => Math.hypot(p.x - last.x, p.z - last.z) < bodyRadius + bumper.radius)) {
          angle += 0.05;
          put();
        }
      }
      last.state = "in";
      last.vx = last.vz = last.dash = 0;
    } else for (const b of fallen) this.award(b.seat, tiePoints);
    this.wind = undefined;
    // Eine einzelne Runde endet direkt mit dem Endstand, ein Rundenende davor wäre doppelt.
    if (this.setup.rounds === 1) return this.finish();
    this.phase = "roundEnd";
    this.left = endTicks;
  }

  // --- Takt (Spec 2.3) -----------------------------------------------------------------------------
  // Ein Tick mit Ansicht; der eigene Takt fasst nachgeholte Ticks dagegen zu einer Ansicht zusammen.
  step() {
    if (this.advance()) this.notify();
  }

  private count() {
    if (this.thaw) return Math.ceil((3 * this.thaw) / thawTicks);
    if (this.phase !== "roundIntro" || this.left > 3 * countTicks) return undefined;
    return Math.ceil(this.left / countTicks);
  }

  // Rechnet einen Tick; true, wenn sich sichtbar etwas geändert hat.
  private advance(): boolean {
    if (this.phase === "setup" || this.phase === "finished") return false;
    // Ohne Handy oder Fernseher gilt alles als losgelassen. So startet auch nach der Rückkehr niemand mit alten Eingaben.
    for (const b of this.bodies)
      if (this.paused || !this.online(b.seat)) {
        b.stick = released();
        b.wish = 0;
      }
    if (this.paused) {
      if (this.phase === "play") this.thaw = thawTicks;
      return false; // die Pause selbst meldet schon die Lobby beim Verbindungswechsel
    }
    if (this.thaw) {
      // Auch im Vorlauf stehen Takt und alle Fristen still.
      const before = this.count();
      this.thaw--;
      return this.count() !== before;
    }
    this.tick++;
    if (this.phase === "play") {
      this.simulate();
      this.expire();
      return true;
    }
    this.expire();
    if (this.phase === "roundIntro") {
      const before = this.count();
      if (--this.left <= 0) this.phase = "play";
      return this.count() !== before;
    }
    // Abgelaufene Sperren melden, sonst blieben die Reaktions-Knöpfe am Handy grau.
    const rearmed = [...this.emoted.values()].some((at) => this.tick - at === emoteTicks);
    const due = this.left === 1;
    if (this.left > 0 && --this.left > 0) return rearmed;
    if (this.round >= this.setup.rounds) this.finish();
    else if (this.present().length >= minPlayers) this.startRound();
    else return rearmed || due; // wartet; Rückkehrer meldet die Lobby
    return true;
  }

  private finish() {
    this.phase = "finished";
    this.dispose();
  }

  private expire() {
    this.events = this.events.filter((e) => this.tick - e.tick < eventTicks).slice(-maxEvents);
  }

  private simulate() {
    const alive = this.bodies.filter((b) => b.state !== "out");
    for (const b of alive) this.steer(b);
    if (this.mod === "wind") this.blow();
    if (this.mod === "kristall") this.sparkle(alive);
    const wind = this.wind?.blowing ? { x: this.wind.x * gust.push, z: this.wind.z * gust.push } : undefined;
    const { contacts, bumps } = slide(alive, (b): Push => b.stick, {
      surface: this.mod === "glatt" ? slickIce : plainIce,
      wind,
      posts: this.standingPosts(),
    });
    for (const { a, b, x, z, power } of contacts) {
      a.touch = { by: b.seat, at: this.tick };
      b.touch = { by: a.seat, at: this.tick };
      if (power < bounce.loud) continue;
      a.hits++;
      b.hits++;
      this.say({ kind: "hit", a: a.seat, b: b.seat, x: round3(x), z: round3(z), power: round3(power) });
    }
    for (const { p, post, x, z, power } of bumps) {
      p.hits++;
      this.say({ kind: "bump", seat: p.seat, post, x: round3(x), z: round3(z), power: round3(power) });
    }
    this.shrink();
    const fallen = alive.filter((b) => this.topples(b));
    for (const b of fallen) this.fall(b);
    if (alive.length - fallen.length <= 1) this.endRound(fallen);
  }

  // Übernimmt Stick und Dash-Wunsch. Ohne frische Eingabe rutscht die Figur nur noch aus.
  private steer(b: Body) {
    if (b.cool > 0) b.cool--;
    const idle = this.tick - b.stick.at > staleTicks || Math.hypot(b.stick.x, b.stick.z) < dead;
    if (idle) b.stick = { ...b.stick, x: 0, z: 0 };
    else if (b.dash === 0) b.yaw = Math.atan2(b.stick.z, b.stick.x);
    if (b.wish === 0) return;
    b.wish--;
    if (b.cool > 0) return;
    b.wish = 0;
    b.dash = dash.ticks;
    b.cool = dash.cool;
    this.say({ kind: "dash", seat: b.seat });
  }

  private fraction() {
    return this.rng.int(10_000) / 10_000;
  }

  // Polarwind: erst eine Sekunde Ankündigung mit Richtung, dann der Schub.
  private blow() {
    const into = this.played < gust.first ? -1 : (this.played - gust.first) % gust.every;
    if (into === 0) {
      const angle = this.fraction() * 2 * Math.PI;
      this.wind = { x: round3(Math.cos(angle)), z: round3(Math.sin(angle)), blowing: false };
      this.say({ kind: "gust", x: this.wind.x, z: this.wind.z });
    } else if (into === gust.warn && this.wind) this.wind = { ...this.wind, blowing: true };
    else if (into === gust.warn + gust.blow) this.wind = undefined;
  }

  // Schwergewicht-Kristall: Laufzeiten, Aufsammeln, Untergang mit dem Ring und Nachlegen.
  private sparkle(alive: Body[]) {
    for (const b of alive) if (b.heavy > 0 && --b.heavy === 0) b.mass = 1;
    if (this.gem) {
      const { x, z } = this.gem;
      const range = (b: Body) => Math.hypot(b.x - x, b.z - z);
      if (Math.hypot(x, z) > this.floe.safe) this.gem = undefined;
      else {
        const near = alive.filter((b) => range(b) <= crystal.reach).sort((a, b) => range(a) - range(b))[0];
        if (near) {
          near.heavy = crystal.ticks;
          near.mass = crystal.mass;
          this.gem = undefined;
          this.gemAt = this.played + crystal.again;
          this.say({ kind: "kristall", seat: near.seat, x: round3(x), z: round3(z) });
        }
      }
    }
    // Auf der schmelzenden Restscholle gibt es kein sicheres Eis mehr.
    if (!this.gem && this.played >= this.gemAt && this.floe.safe >= core) this.gem = this.placeGem(alive);
  }

  // Zufälliger Ort innerhalb der künftigen Kante; ist es überall zu eng, der mit dem meisten Abstand.
  private placeGem(alive: Body[]): Spot {
    const { safe, next } = this.floe;
    const reach = (next || safe) - crystal.inset;
    let best: Spot = { x: 0, z: 0 },
      room = -1;
    for (let n = 0; n < 40 && room < crystal.clear; n++) {
      const r = reach * Math.sqrt(this.fraction()),
        angle = this.fraction() * 2 * Math.PI;
      const spot = { x: round3(Math.cos(angle) * r), z: round3(Math.sin(angle) * r) };
      const free = Math.min(...alive.map((b) => Math.hypot(b.x - spot.x, b.z - spot.z)));
      if (free > room) [best, room] = [spot, free];
    }
    return best;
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
    const before = b.out;
    b.out = safe <= 0 || Math.hypot(b.x, b.z) > safe ? b.out + 1 : 0;
    if (b.out === 0 && before >= saveTicks && this.tick - b.saved >= saveGap) {
      b.saved = this.tick;
      const member = this.member(b.seat);
      if (member) member.saves++;
      this.say({ kind: "save", seat: b.seat });
    }
    b.state = b.out > 0 ? "edge" : "in";
    return b.out >= edgeTicks;
  }

  private fall(b: Body) {
    b.state = "out";
    b.dash = 0;
    const by = b.touch && this.tick - b.touch.at <= creditTicks ? b.touch.by : undefined;
    if (by !== undefined) this.award(by, knockPoints);
    const credited = this.member(by ?? b.seat);
    if (credited) credited[by === undefined ? "flops" : "knocks"]++;
    this.falls.push({ seat: b.seat, by });
    this.say({ kind: "splash", seat: b.seat, x: round3(b.x), z: round3(b.z), vx: round3(b.vx), vz: round3(b.vz), by });
  }

  private say(data: EventData) {
    this.events.push({ id: ++this.eventId, tick: this.tick, ...data } as IceEvent);
  }

  private awards(): IceAward[] {
    const by: [IceTitle, "knocks" | "saves" | "flops"][] = [
      ["eisbrecher", "knocks"],
      ["akrobat", "saves"],
      ["platscher", "flops"],
    ];
    return by.flatMap(([title, key]) => {
      const value = Math.max(...this.members.map((m) => m[key]));
      const seats = this.members.filter((m) => m[key] === value).map((m) => m.seat);
      return value >= 1 && seats.length <= 2 ? [{ title, seats, value }] : [];
    });
  }

  // --- Ansichten -------------------------------------------------------------------------------------
  // Handys bekommen keine Positionen. Geheim ist hier nichts, das spart nur Bandbreite.
  view(seat: number): IceView {
    const { phase, round } = this;
    const people: (Person & { points: number })[] =
      phase === "setup" ? this.roster().map((p) => ({ ...p, points: 0 })) : this.members;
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
      mod: phase === "finished" ? undefined : this.mod,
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
        awards: this.awards(),
        ...(this.setup.rounds === 1 && { falls: this.falls }),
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
          heavy: b.heavy || undefined,
        })),
        bumpers: this.posts.length ? this.standingPosts().map(({ x, z }) => ({ x: round3(x), z: round3(z) })) : undefined,
        crystal: this.gem,
        wind: this.wind,
        guests:
          phase === "setup"
            ? []
            : this.roster()
                .filter((p) => this.online(p.seat) && !this.member(p.seat))
                .map(({ seat, name, character }) => ({ seat, name, character })),
        events: this.events,
      };
    const body = this.bodies.find((b) => b.seat === seat);
    const member = this.members.some((m) => m.seat === seat);
    return {
      ...base,
      role: "pad",
      me: member
        ? {
            state: body?.state ?? "absent",
            cool: body?.cool ?? 0,
            heavy: body?.heavy || undefined,
            hits: body?.hits ?? 0,
          }
        : undefined,
      emote: this.mayEmote(seat) ? { ready: this.emoteReady(seat) } : undefined,
    };
  }

  private roundedFloe(): IceFloe {
    const { start, safe, next, crack } = this.floe;
    return { start, safe: round3(safe), next, crack: crack === undefined ? undefined : round3(crack) };
  }
}
