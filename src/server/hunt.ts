// Lampionjagd: server-autoritative Simulation (Spec docs/lampionjagd-chase-spec.md, Meilenstein 2).
// Der Läufer-Zustand liegt ausschließlich in #secret und verlässt den Server nur über huntView.ts.
// In brief und chase gibt es genau ein notify() pro Takt am Takt-Ende; Kommandos senden nie selbst.
import { randomUUID } from "node:crypto";
import {
  apart,
  body,
  briefTicks,
  bump,
  chaserRules,
  chaserStarts,
  clearLine,
  defaultSeconds,
  depth,
  distEvery,
  durations,
  eventTicks,
  finalSeconds,
  grid,
  ground,
  guideRules,
  here,
  hintSeconds,
  leap,
  mapKeys,
  maxEvents,
  maxPlayers,
  meters,
  opaque,
  paceAt,
  replayTicks,
  resultTicks,
  returnShield,
  revealEvery,
  round3,
  runnerOfflineTicks,
  runnerRules,
  scale,
  sees,
  slideOn,
  slideStart,
  solidFor,
  staleTicks,
  star,
  touch,
  tps,
  width,
  zoneOf,
  type HuntArena,
  type HuntEvent,
  type HuntGrid,
  type HuntNext,
  type HuntPhase,
  type HuntView,
  type Outcome,
  type Pose,
  type Slide,
  type Solid,
  type StarState,
  type Zone,
} from "../shared/hunt.ts";
import { aim, drive, guide, throttle } from "./huntSteer.ts";
import { move, turn } from "./mansionPhysics.ts";
import { planRound } from "./heistRotation.ts";
import { projectChaser, projectHost, projectRunner, projectWatch, type Secret } from "./huntView.ts";
import { cryptoRng, type Rng } from "./tavern/rng.ts";

type Person = { seat: number; name: string; character: number };
type Member = Person & { points: number };
type Stick = { x: number; y: number; at: number };
type ChaserState = {
  seat: number;
  slot: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  px: number; // Position zu Beginn des Takts
  pz: number;
  wall: boolean; // hat in diesem Takt eine Wand berührt
  reach: number; // Fangradius dieses Takts, 0 = fängt nicht
  pose: Pose;
  left: number; // Restticks der Pose
  dir: number; // Richtung des laufenden Sprungs
  bounce: boolean; // in diesem Takt gegen die Wand gesprungen
  side: number; // festgehaltene Drehseite der Kehrtwende, 0 = keine
  spin: number; // was an der Kehrtwende noch fehlt, im Bogenmaß
  want: boolean; // Sprungdruck dieses Takts
  buffered: boolean; // Druck kurz vor Ende der Erholung
  acted: boolean; // hat in diesem Takt schon eine Aktion (Sprungdruck) verbraucht
  call: boolean; // „HIER!“ gedrückt
  cool: number; // Restticks bis zum nächsten „HIER!“
  shield: number; // Restticks, in denen ein Rückkehrer nicht fängt
  meters?: number;
  slide?: Slide; // gleitet gerade auf dieser Rutsche
  stick: Stick;
};

export type HuntOptions = {
  runner?: number;
  arena?: HuntArena;
  seconds?: number;
  manual?: boolean; // Dauer vom Host gewählt
  hints?: boolean; // Zonen-Hinweise im Endspurt (Vorgabe an)
  rotation?: boolean; // jede Person wird einmal Läufer (Vorgabe aus)
  rng?: Rng;
  timer?: boolean; // false: kein eigener Takt (Tests rufen step() selbst auf)
};

const still = (): Stick => ({ x: 0, y: 0, at: -Infinity });
const rad = (deg: number) => (deg * Math.PI) / 180;

type Track = { px: number; pz: number; x: number; z: number; wall: boolean };
// Kleinster Abstand zweier Bewegungen innerhalb eines Takts (Spec 2.4). Nach Wandkontakt zählt nur der Endpunkt.
export function closest(a: Track, b: Track) {
  const rx = b.px - a.px,
    rz = b.pz - a.pz;
  const vx = b.x - a.x - rx,
    vz = b.z - a.z - rz;
  const vv = vx * vx + vz * vz;
  const t = a.wall || b.wall || vv < 1e-12 ? 1 : Math.max(0, Math.min(1, -(rx * vx + rz * vz) / vv));
  const at = (p: Track) => ({ x: p.px + (p.x - p.px) * t, z: p.pz + (p.z - p.pz) * t });
  return { d: Math.hypot(rx + vx * t, rz + vz * t), a: at(a), b: at(b) };
}

export class Hunt {
  readonly id = randomUUID();
  arena: HuntArena = "garten";
  grid: HuntGrid = grid("garten");
  phase: HuntPhase = "setup";
  round = 1;
  // Alle Spieler der Serie (Besetzung und Zuschauer) mit Serienpunkten; `members` ist die Besetzung der Runde.
  readonly pool = new Map<number, Member>();
  members: Member[];
  runners: number[] = []; // bisherige Läufer der Serie, in Reihenfolge
  readonly idle = new Map<number, number>(); // Runden in Folge als Zuschauer
  readonly gain = new Map<number, number>();
  setup: { runner: number; random: boolean; seconds: number; manual: boolean; rotation: boolean; hints: boolean };
  runner: number;
  tick = 0;
  left = 0;
  elapsed = 0; // Takte seit Beginn der Jagd
  chasers: ChaserState[] = [];
  seen?: { x: number; z: number; yaw: number; speed: number; pose: "run" | "slide"; by: number[] }; // nur in Takten mit Sicht gesetzt
  events: HuntEvent[] = [];
  banner?: { text: string; ticks: number };
  star: StarState = { state: "none", left: 0 };
  private starred = false; // Läufer hat den Stern geholt
  outcome?: Outcome;
  caught?: number;
  ready = false;
  paused?: "host" | "laeufer" | "team";
  away = 0; // Takte, die der Läufer in Folge fehlt (nur in der Pause „laeufer“)
  private nudge = false; // „Weiter warten“: der nächste Takt der Pause sendet den neuen Zähler
  private settleLeft = 0; // Takte, bis die Auflösung vorbei ist
  private unsent = false; // Auflösung hat begonnen, ist aber noch nicht gesendet (Abbruch zwischen zwei Takten)
  private eventId = 0;
  private timer?: NodeJS.Timeout;
  private origin = 0;
  private done = 0;
  private readonly useTimer: boolean;
  private readonly rng: Rng;
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly directory?: () => Person[];
  private walk: Solid = solidFor(grid("garten"), false);
  private light: Solid = opaque(grid("garten"), false);
  private rides = new Map<Slide, Solid>(); // je Rutsche: Wer auf ihr gleitet, sieht sie als frei
  #secret?: Secret;

  constructor(
    players: Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    options: HuntOptions = {},
    watchers: number[] = [],
    directory?: () => Person[],
  ) {
    this.notify = notify;
    this.online = online;
    this.directory = directory;
    this.rng = options.rng ?? cryptoRng;
    this.useTimer = options.timer !== false;
    for (const { seat, name, character } of players) this.pool.set(seat, { seat, name, character, points: 0 });
    const known = directory?.() ?? [];
    for (const seat of watchers) {
      const p = known.find((k) => k.seat === seat);
      this.pool.set(seat, { seat, name: p?.name ?? "Zuschauer " + seat, character: p?.character ?? 0, points: 0 });
    }
    this.members = players.map((p) => this.pool.get(p.seat)!);
    if (options.arena && mapKeys.includes(options.arena)) this.arena = options.arena;
    this.runner = this.members.some((m) => m.seat === options.runner) ? options.runner! : this.members[0].seat;
    const manual = options.manual === true && (durations as readonly unknown[]).includes(options.seconds);
    const rotation = options.rotation === true;
    this.setup = {
      runner: this.runner,
      random: false,
      seconds: manual ? options.seconds! : defaultSeconds(rotation),
      manual,
      rotation,
      hints: options.hints !== false,
    };
    this.prepare();
  }

  // --- Öffentliche Hilfen ------------------------------------------------------------------
  // Runden der Serie: bei Rotation hat jede online erreichbare Person einmal den Lampion.
  get rounds() {
    if (!this.setup.rotation) return 1;
    const pending = [...this.pool.keys()].filter((s) => this.online(s) && !this.runners.includes(s)).length;
    return Math.max(this.round, this.runners.length + pending);
  }
  // Vorschau der nächsten Runde (nur bei Rotation, nach dem Fang oder Zeitablauf und solange noch jemand nicht Läufer war).
  preview(): HuntNext | undefined {
    if (!this.setup.rotation || this.phase !== "result") return undefined;
    this.sync();
    const plan = planRound({
      pool: [...this.pool.keys()],
      online: this.online,
      cast: this.members.map((m) => m.seat),
      thieves: this.runners,
      idle: (seat) => this.idle.get(seat) ?? 0,
      max: maxPlayers,
    });
    return plan && { round: this.round + 1, runner: plan.thief, cast: plan.cast, watchers: plan.watchers };
  }
  get watchers() {
    return [...this.pool.values()]
      .filter((m) => !this.members.includes(m) && this.online(m.seat))
      .map((m) => m.seat)
      .sort((a, b) => a - b);
  }
  // Wer gerade Läufer ist (im Setup: Vorschlag des Hosts, bei Zufall noch niemand).
  runnerSeat() {
    if (this.phase === "setup") return this.setup.random ? undefined : this.setup.runner;
    return this.runner;
  }
  isOnline(seat: number) {
    return this.online(seat);
  }
  board() {
    return [...this.pool.values()]
      .sort((a, b) => a.seat - b.seat)
      .map((m) => ({ seat: m.seat, points: m.points, round: this.gain.get(m.seat) ?? 0 }));
  }
  // Weg der Runde: erst ab der Auflösung öffentlich.
  reveal() {
    return this.phase === "result" || this.phase === "finished" ? this.#secret?.route : undefined;
  }
  // Letzte Takte vor dem Fang, nur für die Zeitlupe am TV und erst ab der Auflösung.
  replay() {
    return (this.phase === "result" || this.phase === "finished") && this.outcome === "gefangen"
      ? this.#secret?.trail
      : undefined;
  }
  leavable() {
    return this.phase === "setup" || this.phase === "finished" || (this.phase === "result" && this.ready);
  }
  // Neue Spieler im Raum: im Setup rücken sie in freie Plätze nach, sonst schauen sie zu.
  sync() {
    if (!this.directory) return;
    for (const p of this.directory()) {
      if (this.pool.has(p.seat)) continue;
      const m: Member = { seat: p.seat, name: p.name, character: p.character, points: 0 };
      this.pool.set(p.seat, m);
      // Wer mitten in der Runde dazukommt, schaut ihr schon zu und rückt in der Rotation nach Wartezeit nach.
      if (this.phase === "brief" || this.phase === "chase") this.idle.set(p.seat, 1);
      if (this.phase === "setup" && this.members.length < maxPlayers) {
        this.members = [...this.members, m].sort((a, b) => a.seat - b.seat);
        this.prepare();
      }
    }
  }
  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  // Karte, Startplätze und Rundenzustand zurücksetzen (Setup-Änderung und Rundenbeginn).
  private prepare() {
    this.grid = grid(this.arena);
    this.gates(false);
    const runner = this.runnerSeat();
    // Bei „Zufall“ steht die Rollenverteilung noch nicht fest, also gibt es noch keine Fänger.
    this.chasers =
      runner === undefined
        ? []
        : this.members
            .filter((m) => m.seat !== runner)
            .sort((a, b) => a.seat - b.seat)
            .map((m, slot) => {
              const start = chaserStarts[slot];
              return {
                seat: m.seat,
                slot,
                x: start.x,
                z: start.z,
                yaw: start.yaw,
                speed: 0,
                px: start.x,
                pz: start.z,
                wall: false,
                reach: 0,
                pose: "run" as const,
                left: 0,
                dir: 0,
                bounce: false,
                side: 0,
                spin: 0,
                want: false,
                buffered: false,
                acted: false,
                call: false,
                cool: 0,
                shield: 0,
                stick: still(),
              };
            });
    this.elapsed = this.away = this.left = 0;
    this.seen = undefined;
    this.events = [];
    this.banner = undefined;
    this.star = { state: "none", left: 0 };
    this.starred = false;
    this.outcome = undefined;
    this.caught = undefined;
    this.ready = false;
    this.paused = undefined;
    this.nudge = false;
    this.gain.clear();
    this.#secret = undefined;
  }
  private gates(open: boolean) {
    this.walk = solidFor(this.grid, open);
    this.light = opaque(this.grid, open);
    this.rides = new Map(this.grid.slides.map((s) => [s, solidFor(this.grid, open, s)]));
  }

  // --- Eingaben -------------------------------------------------------------------------------
  // Ungültiges wird still verworfen. In der Runde gibt es kein notify(): Rückmeldung kommt im Takt (Spec 2.6.3).
  command(seat: number, id: unknown, round: unknown, cmd: unknown) {
    if (id !== this.id || round !== this.round) return;
    if (!cmd || typeof cmd !== "object") return;
    const c = cmd as Record<string, unknown>;
    if (seat === 0) return this.hostCommand(c);
    if (this.halt() || this.phase !== "chase" || (c.type !== "leap" && c.type !== "here")) return;
    const h = this.chasers.find((x) => x.seat === seat);
    if (!h) return;
    if (c.type === "leap") h.want = true;
    else if (h.cool <= 0) h.call = true; // während der Abklingzeit verfällt der Druck
  }

  // Stick: x nach rechts, y nach unten. Läufer absolut (oben = Norden = −z), Fänger relativ zur Blickrichtung.
  stick(seat: number, id: unknown, round: unknown, x: unknown, y: unknown) {
    if (id !== this.id || round !== this.round || this.halt()) return;
    if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const len = Math.hypot(x, y);
    if (len > 1.001) return; // Reserve nur für Rundungsfehler
    const k = len > 1 ? 1 / len : 1;
    const value = { x: x * k, y: y * k, at: this.tick };
    if (seat === this.runner) {
      if (this.#secret && (this.phase === "brief" || this.phase === "chase")) this.#secret.stick = value;
      return;
    }
    const h = this.phase === "chase" && this.chasers.find((c) => c.seat === seat);
    if (h) h.stick = value;
  }

  private hostCommand(c: Record<string, unknown>) {
    if (this.phase === "setup") {
      if (c.type === "runner" && this.members.some((m) => m.seat === c.seat)) {
        this.setup.runner = this.runner = c.seat as number;
        this.setup.random = false;
      } else if (c.type === "random") this.setup.random = true;
      else if (c.type === "rotation" && typeof c.on === "boolean") {
        this.setup.rotation = c.on;
        if (!this.setup.manual) this.setup.seconds = defaultSeconds(c.on);
      }
      else if (c.type === "arena" && (mapKeys as unknown[]).includes(c.arena)) this.arena = c.arena as HuntArena;
      else if (c.type === "seconds" && (durations as readonly unknown[]).includes(c.seconds)) {
        this.setup.seconds = c.seconds as number;
        this.setup.manual = true;
      } else if (c.type === "hints" && typeof c.on === "boolean") this.setup.hints = c.on;
      else if (c.type === "watch" && this.bench(c.seat, c.on)) {
        // Besetzung geändert.
      } else if (c.type === "begin") return this.begin();
      else return;
      this.prepare();
      this.notify();
      return;
    }
    // Nach der Auflösung wartet die Serie auf den Host: nächste Runde oder Schluss.
    if (this.phase === "result" && this.ready) {
      if (c.type === "next") this.nextRound();
      else if (c.type === "end") {
        this.phase = "finished";
        this.dispose();
        this.notify();
      }
      return;
    }
    // Abbruch: kein eigener Frame, der nächste Takt zeigt die Auflösung.
    if (c.type === "abort" && (this.phase === "brief" || this.phase === "chase")) this.end("aborted");
    // Weiter warten: die 90 s des fehlenden Läufers beginnen von vorn. Auch hier kein eigener Frame (Spec 2.6.3).
    else if (c.type === "wait" && this.halt() === "laeufer") {
      this.nudge ||= this.away >= tps; // nur wenn sich der angezeigte Zähler ändert
      this.away = 0;
    }
  }

  // Setup: Spieler auf die Zuschauerbank setzen (on) oder zurück in die Besetzung holen.
  private bench(seat: unknown, on: unknown) {
    if (!Number.isInteger(seat) || typeof on !== "boolean") return false;
    const p = this.pool.get(seat as number);
    if (!p) return false;
    const playing = this.members.includes(p);
    if (on && playing) {
      if (p.seat === this.setup.runner || this.members.length <= 2) return false;
      this.members = this.members.filter((m) => m !== p);
    } else if (!on && !playing) {
      if (this.members.length >= maxPlayers || !this.online(p.seat)) return false;
      this.members = [...this.members, p].sort((a, b) => a.seat - b.seat);
    } else return false;
    return true;
  }

  private begin() {
    if (this.members.length < 2 || !this.members.every((m) => this.online(m.seat))) return;
    if (this.setup.random) this.runner = this.members[this.rng.int(this.members.length)].seat;
    this.setup.runner = this.runner;
    this.setup.random = false;
    this.runners = [this.runner];
    this.round = 1;
    this.startRound();
  }

  // Nächste Runde bei Rotation: neuer Läufer, ggf. neue Besetzung, gleiche Serie und gleiche ID.
  private nextRound() {
    const plan = this.preview();
    if (!plan) {
      this.phase = "finished";
      this.dispose();
      this.notify();
      return;
    }
    this.round = plan.round;
    this.runner = this.setup.runner = plan.runner;
    this.setup.random = false;
    this.members = plan.cast.map((seat) => this.pool.get(seat)!);
    this.runners.push(plan.runner);
    this.startRound();
  }

  private startRound() {
    this.phase = "brief";
    this.prepare();
    for (const m of this.pool.values()) this.idle.set(m.seat, this.members.includes(m) ? 0 : (this.idle.get(m.seat) ?? 0) + 1);
    this.left = briefTicks;
    this.star = { state: "none", left: this.half };
    // Genau ein Zufallswurf für den Startplatz, danach braucht die Runde keinen Zufall mehr (Spec 2.6.7).
    const start = this.grid.starts[this.rng.int(this.grid.starts.length)];
    const x = start.col + 0.5,
      z = start.row + 0.5;
    this.#secret = {
      x,
      z,
      yaw: round3(Math.atan2(depth / 2 - z, width / 2 - x)),
      speed: 0,
      px: x,
      pz: z,
      wall: false,
      stick: still(),
      route: [{ x, z }],
      trail: { runner: [], chasers: this.chasers.map((h) => ({ seat: h.seat, at: [] })) },
    };
    if (this.useTimer && !this.timer) {
      this.origin = performance.now();
      this.done = 0;
      // Fester 50-ms-Takt; verspätete Intervalle holen bis zu 5 Takte nach, älterer Rückstand verfällt.
      this.timer = setInterval(() => {
        const due = Math.floor((performance.now() - this.origin) / (1000 / tps));
        for (let n = 0; n < 5 && this.done < due && this.timer; n++) {
          this.done++;
          this.step();
        }
        if (this.done < due) this.done = due;
      }, 1000 / tps);
      this.timer.unref();
    }
    this.notify();
  }

  // Wer fehlt, hält die Runde an (Spec 2.9). Host (TV) vor Läufer vor Team: Wer die Runde am Laufen hält, entscheidet
  // auch über das Weiterwarten. Gerechnet wird aus dem Verbindungsstatus von jetzt, damit Eingaben unmittelbar nach
  // der Rückkehr gelten und unmittelbar nach einem Ausfall nicht mehr.
  private halt() {
    const live = this.phase === "brief" || this.phase === "chase";
    return !this.online(0)
      ? "host"
      : live && !this.online(this.runner)
        ? "laeufer"
        : live && this.chasers.length > 0 && this.chasers.every((h) => !this.online(h.seat))
          ? "team"
          : undefined;
  }

  // --- Takt (Spec 2.3) -------------------------------------------------------------------------
  step() {
    if (this.phase === "setup" || this.phase === "finished") return;
    // 1. Verbindung und Pause: nur öffentlicher Verbindungsstatus.
    const before = this.paused;
    this.paused = this.halt();
    this.away = this.paused === "laeufer" ? this.away + 1 : 0;
    if (this.paused === "laeufer" && this.away >= runnerOfflineTicks) {
      // Nach 90 s ohne Läufer endet die Runde ohne Punkte; die Auflösung geht im nächsten Takt hinaus.
      this.end("aborted");
      this.notify();
      this.unsent = false;
      return;
    }
    if (this.paused) {
      if (before !== this.paused) {
        // Nach der Pause startet niemand mit einem alten Stickwert.
        if (this.#secret) this.#secret.stick = still();
        for (const h of this.chasers) {
          h.stick = still();
          h.want = h.call = false;
        }
      }
      // Wer in der Pause fehlt, gilt schon als getrennt: Der Sprung endet, der Rückkehrer fängt erst nach 1 s wieder.
      for (const h of this.chasers) if (!this.online(h.seat)) this.drop(h);
      const wait = this.paused === "laeufer" && this.away % tps === 0;
      if (before !== this.paused || wait || this.nudge) this.notify();
      this.nudge = false;
      return;
    }
    if (this.phase === "result") {
      // Die Auflösung ändert sich nicht mehr: senden nur bei Zustandswechseln, sonst ginge die Route ständig mit.
      if (this.unsent) {
        this.unsent = false;
        this.notify();
      } else if (--this.settleLeft <= 0) {
        this.ready = true;
        if (!this.preview()) this.phase = "finished"; // ohne Rotation (oder wenn alle dran waren) ist die Serie zu Ende
        this.dispose();
        this.notify();
      } else if (before) this.notify();
      return;
    }
    this.tick++;
    // 3. Läufer. In der Vorphase bewegt sich nur er, bei geschlossenen Gattern.
    this.moveRunner();
    if (this.phase === "brief") {
      this.record();
      if (--this.left <= 0) this.startChase();
    } else this.chase();
    this.events = this.events.filter((e) => this.tick - e.tick < eventTicks);
    if (this.banner && --this.banner.ticks <= 0) this.banner = undefined;
    this.unsent = false;
    this.notify();
  }

  private startChase() {
    this.gates(true);
    this.phase = "chase";
    this.left = this.setup.seconds * tps;
    this.elapsed = 0;
    this.event("los");
    this.observe();
  }

  private chase() {
    this.elapsed++;
    for (const h of this.chasers) this.moveChaser(h); // 4.
    this.separate(); // 5.
    this.calls();
    this.shine(); // 6.
    // 7. Mit Stern ist der Läufer unverwundbar: Wer ihn berührt, prallt ab.
    const held = this.star.state === "held";
    if (held) this.repel();
    const catcher = held ? undefined : this.catcher();
    for (const h of this.chasers) {
      if (h.bounce) {
        // Rückprall erst jetzt: Der letzte Flugtakt zählt am Aufprallpunkt.
        const to = move(h.x, h.z, -Math.cos(h.dir) * leap.rebound, -Math.sin(h.dir) * leap.rebound, body, this.walk);
        h.x = to.x;
        h.z = to.z;
      } else if (h.pose === "leap" && h.left <= 0) {
        h.pose = "recover";
        h.left = leap.recover;
        if (catcher === undefined) this.event("fehlsprung", h.seat);
      }
    }
    this.observe(); // 8.
    this.hint();
    this.record(); // 9.
    // 10. Ein Fang im selben Takt zählt vor dem Zeitablauf.
    this.left--;
    if (catcher !== undefined) this.end("gefangen", catcher);
    else if (this.left <= 0) this.end("entkommen");
  }

  // Takte bis zum Erscheinen des Sterns: halbe Rundendauer.
  private get half() {
    return (this.setup.seconds * tps) / 2;
  }

  // 6. Stern: Erscheinen und Verschwinden hängen nur von der Uhr ab, allein die Aufnahme von der Läuferposition.
  private shine() {
    const s = this.star;
    const since = this.elapsed - this.half;
    if (s.state === "held") {
      if (--s.left > 0) return;
      this.star = { state: "gone", left: 0 };
      this.event("sternende");
      this.say("STERN VORBEI!", 2 * tps);
      return;
    }
    if (s.state === "gone") return;
    if (since < 0) {
      if (since === -star.soon) this.say("Gleich erscheint der Stern!", star.soon);
      this.star = { state: -since <= star.soon ? "soon" : "none", left: -since };
      return;
    }
    if (since >= star.stay) {
      this.star = { state: "gone", left: 0 };
      this.event("sternende");
      this.say("Der Stern ist verschwunden.", 2 * tps);
      return;
    }
    if (since === 0) {
      this.event("stern");
      this.say("Der Stern ist da! In der Mitte!", 3 * tps);
    }
    this.star = { state: "on", left: star.stay - since };
    const me = this.#secret!;
    if (Math.hypot(me.x - star.x, me.z - star.z) >= star.reach) return;
    this.star = { state: "held", left: star.ticks };
    this.starred = true;
    this.event("sternfang");
    this.say("DER LÄUFER HAT DEN STERN! AUSWEICHEN!", star.ticks);
  }

  // Abprall am Stern-Läufer: 1,0 m zurück und 1,0 s benommen (Spec 1.7).
  private repel() {
    const s = this.#secret!;
    for (const h of this.chasers) {
      if (h.slide || !this.touching(h)) continue;
      const d = Math.hypot(h.x - s.x, h.z - s.z);
      const ux = d > 1e-6 ? (h.x - s.x) / d : -Math.cos(h.yaw),
        uz = d > 1e-6 ? (h.z - s.z) / d : -Math.sin(h.yaw);
      const to = move(h.x, h.z, ux * star.push, uz * star.push, body, this.walk);
      h.x = to.x;
      h.z = to.z;
      h.pose = "stun";
      h.left = star.stun;
      h.bounce = false;
      h.buffered = false;
      this.event("abprall", h.seat);
    }
  }

  // „HIER!“: Der Fänger meldet am TV die Zone, in der er selbst steht (Spec 1.8).
  private calls() {
    for (const h of this.chasers) {
      if (h.cool > 0) h.cool--;
      if (!h.call || h.acted) continue; // je Takt höchstens eine Aktion: Der Ruf wartet auf den nächsten
      h.call = false;
      if (!this.online(h.seat)) continue;
      h.cool = here.cool;
      this.event("hier", h.seat, zoneOf(h.x, h.z));
    }
  }

  // Zonen-Hinweis und Endspurt allein nach der Uhr. Genannt wird nur die Zone, nie eine Koordinate.
  private hint() {
    const rest = (this.left - 1) / tps; // Restzeit am Ende dieses Takts
    if (rest === finalSeconds) {
      this.event("endspurt");
      if (this.star.state !== "held") this.say("ENDSPURT!", 2 * tps);
    }
    if (!hintSeconds(this.setup.seconds, this.chasers.length, this.setup.hints).includes(rest)) return;
    const s = this.#secret!;
    this.event("zone", undefined, zoneOf(round3(s.x), round3(s.z)));
  }

  private say(text: string, ticks: number) {
    this.banner = { text, ticks: ticks + 1 }; // gealtert wird schon am Ende dieses Takts
  }

  private moveRunner() {
    const s = this.#secret!;
    s.px = s.x;
    s.pz = s.z;
    s.wall = false;
    s.speed = 0;
    if (!s.slide) this.mount(s);
    if (s.slide) {
      s.yaw = Math.atan2(s.slide.dr, s.slide.dc);
      this.glide(s);
      return;
    }
    if (this.tick - s.stick.at > staleTicks) return;
    const { x, y } = s.stick;
    const m = Math.hypot(x, y);
    const k = throttle(m, runnerRules.dead, runnerRules.full);
    if (k <= 0) return;
    s.yaw = Math.atan2(y, x);
    const pace = paceAt(this.grid, s.x, s.z);
    const v = (scale(this.chasers.length, this.arena).runner * (this.star.state === "held" ? star.speed : 1) * k * pace) / tps;
    this.walkBy(s, (x / m) * v, (y / m) * v);
  }

  // Wer auf der Anfangskachel einer Rutsche steht, gleitet los (Spec 1.4). Das gilt für beide Rollen.
  private mount(p: { x: number; z: number; slide?: Slide }) {
    p.slide = slideStart(this.grid, p.x, p.z);
  }
  // Ein Takt Gleiten: 6,5 m/s in Pfeilrichtung, seitlich zur Mitte gezogen, der Stick wirkt nicht. Verlässt die Mitte
  // der Figur die drei Kacheln, endet die Fahrt.
  private glide(p: Track & { speed: number; slide?: Slide }) {
    const s = p.slide!;
    const a = s.cells[0];
    if (s.dc) p.z = a.row + 0.5;
    else p.x = a.col + 0.5;
    const v = ground.slide / tps;
    const to = move(p.x, p.z, s.dc * v, s.dr * v, body, this.rides.get(s) ?? this.walk);
    p.speed = Math.hypot(to.x - p.x, to.z - p.z) * tps;
    p.x = to.x;
    p.z = to.z;
    if (!slideOn(s, p.x, p.z)) p.slide = undefined;
  }

  // Bewegt eine Figur, merkt Wandkontakt und das tatsächliche Tempo.
  private walkBy(p: Track & { speed: number }, dx: number, dz: number) {
    const to = move(p.x, p.z, dx, dz, body, this.walk);
    if (Math.hypot(to.x - p.x - dx, to.z - p.z - dz) > 1e-9) p.wall = true;
    p.speed = Math.hypot(to.x - p.x, to.z - p.z) * tps;
    p.x = to.x;
    p.z = to.z;
  }

  private moveChaser(h: ChaserState) {
    h.px = h.x;
    h.pz = h.z;
    h.wall = false;
    h.reach = 0;
    h.speed = 0;
    h.bounce = false;
    const want = h.want;
    h.acted = want;
    h.want = false;
    if (!this.online(h.seat)) return this.drop(h);
    const harmless = h.shield > 0;
    if (harmless) h.shield--;
    // Rutsche: kein Absprung, der Stick wirkt nicht. Ein laufender Sprung geht in die Fahrt über.
    if (!h.slide) this.mount(h);
    if (h.slide) {
      h.pose = "slide";
      h.left = 0;
      h.buffered = false;
      h.side = 0;
      h.yaw = Math.atan2(h.slide.dr, h.slide.dc);
      this.glide(h);
      if (!h.slide) h.pose = "run";
      if (!harmless) h.reach = touch;
      return;
    }
    if (h.pose === "recover" && want && h.left <= leap.buffer) h.buffered = true;
    if (h.pose === "run" && (want || h.buffered)) {
      h.pose = "leap";
      h.left = leap.ticks;
      // Nur was der Fernseher diesem Fänger zuletzt gezeigt hat, nie der geheime Ort.
      const p = this.seen;
      if (p?.by.includes(h.seat) && this.star.state !== "held") h.yaw = aim(h, p, this.light);
      h.dir = h.yaw;
      h.side = 0;
      h.buffered = false;
    }
    if (h.pose === "leap") {
      this.fly(h);
      if (!harmless) h.reach = scale(this.chasers.length, this.arena).leap;
      return;
    }
    if (h.pose === "stun") {
      if (--h.left <= 0) this.rise(h);
      return;
    }
    const tired = h.pose === "recover";
    const fresh = this.tick - h.stick.at <= staleTicks;
    const d = drive(fresh ? h.stick.x : 0, fresh ? h.stick.y : 0);
    const slack = tired ? leap.recoverTurn : 1;
    let speed = d.speed;
    // Kehrtwende: genau einmal um 180°. Die Drehseite bleibt fest, damit sie bei ±180° nicht springt. Kurz zurückziehen
    // genügt; wer weiter zieht, läuft danach in die neue Richtung.
    if (d.uturn && !h.side) {
      h.side = d.theta < 0 ? -1 : 1;
      h.spin = Math.PI;
    } else if (!d.uturn && (d.speed > 0 || h.spin <= 0)) h.side = 0;
    const back = h.side !== 0;
    if (back && h.spin > 0) {
      const step = Math.min(h.spin, chaserRules.uturn * slack);
      h.spin = h.spin - step < 1e-9 ? 0 : h.spin - step;
      h.yaw = turn(h.yaw, h.yaw + h.side * step, step);
    } else if (d.speed > 0) {
      const theta = back ? 0 : d.theta;
      if (back) speed = 1;
      const lean = Math.abs(theta) > chaserRules.straight ? Math.sign(theta) : 0;
      const off = Math.abs(theta) <= guideRules.along ? guide(h.x, h.z, h.yaw, lean, this.walk, this.light) : 0;
      const rate = (off ? Math.min(Math.abs(off), chaserRules.turn) : back ? 0 : d.turn) * slack;
      h.yaw = turn(h.yaw, h.yaw + Math.sign(off || theta) * rate, rate);
      if (Math.abs(off) > guideRules.along) speed *= guideRules.slow;
    }
    const v = (scale(this.chasers.length, this.arena).chaser * speed * (tired ? leap.recoverSpeed : 1) * paceAt(this.grid, h.x, h.z)) / tps;
    if (v > 0) this.walkBy(h, Math.cos(h.yaw) * v, Math.sin(h.yaw) * v);
    if (tired) {
      if (--h.left <= 0) this.rise(h);
    } else if (!harmless) h.reach = touch;
  }
  // Getrennt (Spec 2.9): Die Figur friert ein, fängt nicht und blockiert nicht. Ein Sprung in der Luft endet in der
  // Erholung, damit niemand eingefroren schwebt; nach der Rückkehr fängt sie erst nach 1 s wieder.
  private drop(h: ChaserState) {
    h.stick = still();
    h.want = h.buffered = h.call = false;
    h.reach = 0;
    h.shield = returnShield;
    if (h.pose === "leap") {
      h.pose = "recover";
      h.left = leap.recover;
    }
  }
  private rise(h: ChaserState) {
    h.pose = "run";
    h.left = 0;
  }

  // Ein Flugtakt geradeaus. Frontal gegen die Wand (mehr als 30° Aufprallwinkel) endet der Sprung, streifend gleitet
  // die Figur entlang.
  private fly(h: ChaserState) {
    const step = leap.speed / tps;
    const dx = Math.cos(h.dir),
      dz = Math.sin(h.dir);
    this.walkBy(h, dx * step, dz * step);
    h.left--;
    if ((h.x - h.px) * dx + (h.z - h.pz) * dz >= step * 0.75) return;
    h.pose = "stun";
    h.left = leap.wall;
    h.bounce = true;
    this.event("wand", h.seat);
  }

  // 5. Fänger untereinander: Laufende schieben sich weich auseinander, ein Springer prallt ab (Spec 1.6).
  private separate() {
    // Wer rutscht, gleitet durch alle hindurch.
    const up = this.chasers.filter((h) => this.online(h.seat) && !h.slide);
    for (let i = 0; i < up.length; i++)
      for (let j = i + 1; j < up.length; j++) {
        const a = up[i],
          b = up[j];
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        if (d >= apart - 1e-6) continue;
        const ux = d > 1e-6 ? (b.x - a.x) / d : 1,
          uz = d > 1e-6 ? (b.z - a.z) / d : 0;
        const jumper = a.pose === "leap" ? a : b.pose === "leap" ? b : undefined;
        const push = jumper ? bump.push : (apart - d) / 2;
        for (const [h, s] of [
          [a, -1],
          [b, 1],
        ] as const) {
          const to = move(h.x, h.z, ux * s * push, uz * s * push, body, this.walk);
          h.x = to.x;
          h.z = to.z;
          if (!jumper) continue;
          // Eine noch laufende Erholung verkürzt der Zusammenstoß nicht.
          h.left = Math.max(bump.ticks, h.pose === "recover" || h.pose === "stun" ? h.left : 0);
          h.pose = "stun";
          h.buffered = false;
          h.reach = 0;
        }
        if (jumper) this.event("boing", jumper.seat);
      }
  }

  // 7. Wer fängt? Kleinster Abstand zählt, bei Gleichstand der kleinere Sitz. Nie durch eine Mauerecke.
  private catcher() {
    let best: { seat: number; d: number } | undefined;
    for (const h of this.chasers) {
      const c = this.touching(h);
      if (c && (!best || c.d < best.d)) best = { seat: h.seat, d: c.d };
    }
    return best?.seat;
  }
  // Kleinster Abstand zum Läufer in diesem Takt, sofern er im Fangradius und ohne Mauer dazwischen liegt.
  private touching(h: ChaserState) {
    if (h.reach <= 0) return undefined;
    const c = closest(h, this.#secret!);
    return c.d < h.reach && clearLine(c.a.x, c.a.z, c.b.x, c.b.z, this.light) ? c : undefined;
  }

  // 8. Sichtbarkeit je Fänger und Meterzahl. Gerechnet wird mit den gerundeten Werten, die auch gesendet werden:
  // TV und Server entscheiden so über dieselben Fakten.
  private observe() {
    const s = this.#secret!;
    const p = { x: round3(s.x), z: round3(s.z) };
    const spot = (h: ChaserState) => ({ x: round3(h.x), z: round3(h.z), yaw: round3(h.yaw) });
    const up = this.chasers.filter((h) => this.online(h.seat));
    const by = up.filter((h) => sees(spot(h), p, this.chasers.length, this.light)).map((h) => h.seat);
    this.seen = by.length ? { ...p, yaw: s.yaw, speed: s.speed, pose: s.slide ? "slide" : "run", by } : undefined;
    for (const h of this.chasers)
      if (!up.includes(h)) h.meters = undefined;
      else if (this.elapsed % distEvery === 0) h.meters = meters(Math.hypot(round3(h.x) - p.x, round3(h.z) - p.z));
  }

  // 9. Route für die Auflösung und die letzten 24 Takte für die Zeitlupe.
  private record() {
    const s = this.#secret!;
    if (this.tick % revealEvery === 0) s.route.push({ x: s.x, z: s.z });
    if (this.phase !== "chase") return;
    const keep = (list: number[], p: { x: number; z: number; yaw: number }) => {
      list.push(round3(p.x), round3(p.z), round3(p.yaw));
      if (list.length > replayTicks * 3) list.splice(0, 3);
    };
    keep(s.trail.runner, s);
    this.chasers.forEach((h, i) => keep(s.trail.chasers[i].at, h));
  }

  private event(kind: HuntEvent["kind"], seat?: number, zone?: Zone) {
    this.events.push({ id: ++this.eventId, tick: this.tick, kind, seat, zone });
    if (this.events.length > maxEvents) this.events.shift();
  }

  private end(outcome: Outcome, caught?: number) {
    const s = this.#secret!;
    const hunted = this.phase === "chase";
    this.outcome = outcome;
    this.caught = caught;
    this.paused = undefined;
    this.phase = "result";
    this.settleLeft = resultTicks;
    this.unsent = true;
    this.seen = undefined;
    this.banner = undefined;
    this.star = { state: "none", left: 0 };
    const last = s.route.at(-1)!;
    if (last.x !== s.x || last.z !== s.z) s.route.push({ x: s.x, z: s.z });
    this.gain.clear();
    if (outcome === "aborted") return;
    for (const m of this.members) {
      // Läufer: +1 je volle 20 s, +1 für den Stern, +3 bei „entkommen“. Fänger: +3 bei „gefangen“ (nur online), der Fangende +2 (Spec 1.9).
      const delta =
        m.seat === this.runner
          ? (hunted ? Math.floor(this.elapsed / (20 * tps)) : 0) + (this.starred ? 1 : 0) + (outcome === "entkommen" ? 3 : 0)
          : outcome === "gefangen" && this.online(m.seat)
            ? 3 + (m.seat === caught ? 2 : 0)
            : 0;
      m.points += delta;
      this.gain.set(m.seat, delta);
    }
  }

  // --- Projektion ------------------------------------------------------------------------------
  view(seat: number): HuntView {
    if (seat === 0) return projectHost(this);
    if (seat === this.runnerSeat()) return projectRunner(this, this.#secret);
    return projectChaser(this, seat) ?? projectWatch(this);
  }
}
