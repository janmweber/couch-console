// Spukvilla: server-autoritative Simulation (Spec docs/ghost-mansion-3d-spec.md, Meilenstein 1).
// Geheimer Geist-Zustand liegt ausschließlich in #secret und verlässt den Server nur über projectGhost.
// Während brief und hunt gibt es genau ein notify() pro Tick am Tick-Ende; Kommandos senden nie selbst.
import { randomUUID } from "node:crypto";
import {
  briefTicks,
  clearLine,
  defaultSeconds,
  dps,
  durations,
  eventTicks,
  flickerRules,
  ghostRules,
  grid,
  helpRules,
  hunterRules,
  lamp,
  lampFlickers,
  lit,
  mapKeys,
  maxEvents,
  mirrorGlide,
  mirrorRules,
  maxPlayers,
  opaque,
  packSpawnMin,
  proximityOf,
  resultTicks,
  reviveRules,
  revealEvery,
  roomOf,
  scareRules,
  scale,
  snap,
  solidFor,
  solo as soloRules,
  staleTicks,
  storm,
  tps,
  type Hunter,
  type MansionEvent,
  type MansionGrid,
  type MansionMap,
  type MansionNext,
  type MansionPack,
  type MansionPublic,
  type MansionView,
  type Outcome,
  type GhostSeen,
  type Solid,
} from "../shared/mansion.ts";
import { cryptoRng, seeded, type Rng } from "./tavern/rng.ts";
import { move, turn } from "./mansionPhysics.ts";
import { projectGhost, projectHunter, projectPublic, type Secret } from "./mansionView.ts";
import { pendingThieves, planRound } from "./heistRotation.ts";

type Person = { seat: number; name: string; character: number };
type Member = Person & { points: number };
type Stick = { x: number; y: number; at: number };
type HunterState = {
  seat: number;
  x: number;
  z: number;
  yaw: number;
  lamp: boolean; // Schalter (an/aus); ob sie leuchtet, entscheidet lampActive()
  battery: number;
  empty: boolean; // Akku war leer: Einschalten erst ab lamp.relight wieder möglich
  damage: number; // Treffer-Schaden dieser Runde (für Punkte)
  revives: number; // Wiederbelebungen dieser Runde (für Punkte)
  state: Hunter["state"];
  shock: number; // Restticks Schock
  stun: number; // Restticks Betäubung (nur Solo: liegt, steht von selbst auf)
  revive: number; // 0..100
  shield: number; // Restticks Schutz vor Erschrecken
  help: number; // Restticks, die der Hilfe-Ruf sichtbar ist
  helpCool: number;
  hearts: number; // Mut-Herzen (nur Solo-Jäger)
  near: number; // eigener Näherungswert, nur an diesen Jäger (Spec 1.9)
  stick: Stick;
  queue: Record<string, unknown>[];
};

export type MansionOptions = {
  ghost?: number;
  map?: MansionMap;
  seconds?: number;
  manual?: boolean; // Dauer vom Host gewählt
  rotation?: boolean;
  rng?: Rng;
  timer?: boolean; // false: kein eigener Takt (Tests rufen step() selbst auf)
};

const center = (c: { col: number; row: number }) => ({ x: c.col + 0.5, z: c.row + 0.5 });
const still = (): Stick => ({ x: 0, y: 0, at: -Infinity });

export class Mansion {
  readonly id = randomUUID();
  map: MansionMap = "villa";
  grid: MansionGrid = grid("villa");
  phase: MansionPublic["phase"] = "setup";
  round = 1;
  readonly pool = new Map<number, Member>();
  members: Member[];
  readonly gain = new Map<number, number>();
  setup: { ghost: number; random: boolean; rotation: boolean; seconds: number; manual: boolean };
  ghost: number;
  tick = 0;
  left = 0;
  elapsed = 0; // Ticks seit Beginn der Jagd
  hp = 0;
  maxHp = 0;
  hunters: HunterState[] = [];
  flash = 0;
  flicker = 0; // verbleibende Ticks des globalen Licht-Flackerns (öffentlich, Spec 1.5)
  readonly ghosts: number[] = []; // Sitze, die in dieser Serie schon Geist waren
  private readonly idle = new Map<number, number>(); // Runden in Folge als Zuschauer
  seen?: GhostSeen; // öffentlich, nur in Sichtbarkeits-Ticks gesetzt
  scare?: { target: number; ticks: number }; // öffentlich, nur während des Ausholens (der Geist ist dann sichtbar)
  packs: MansionPack[] = [];
  readonly hitting = new Set<number>(); // Jäger, deren Lampe den Geist in diesem Tick trifft
  events: MansionEvent[] = [];
  banner?: { text: string; ticks: number };
  outcome?: Outcome;
  endLeft?: number;
  ready = false;
  paused?: MansionPublic["paused"];
  away = 0;
  private eventId = 0;
  private packId = 0;
  private packWait = 0; // Ticks, seit ein Pack fehlt
  private lastHit = -1e9; // Tick des letzten Lichttreffers (entprellt das Treffer-Ereignis)
  // Eigener Zufallsstrom für Packs: Der Blitz-Zeitplan hängt dann nur von rng ab, nie vom Spielverlauf (Spec 2.6.5).
  private packRng: Rng = seeded(0);
  private beams = 0; // Kegel auf dem Geist im letzten Tick
  private timer?: NodeJS.Timeout;
  private origin = 0;
  private done = 0;
  private readonly useTimer: boolean;
  private readonly rng: Rng;
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly directory?: () => Person[];
  private light: Solid = opaque(grid("villa"));
  private walkHunter: Solid = solidFor(grid("villa"), "hunter");
  private walkGhost: Solid = solidFor(grid("villa"), "ghost");
  #secret?: Secret;

  constructor(
    players: Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    options: MansionOptions = {},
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
    if (options.map && mapKeys.includes(options.map)) this.map = options.map;
    this.ghost = this.members.some((m) => m.seat === options.ghost) ? options.ghost! : this.members[0].seat;
    const rotation = options.rotation === true;
    const manual = options.manual === true && (durations as readonly unknown[]).includes(options.seconds);
    this.setup = {
      ghost: this.ghost,
      random: false,
      rotation,
      seconds: manual ? options.seconds! : defaultSeconds(rotation),
      manual,
    };
    this.prepare();
  }

  // --- Öffentliche Hilfen ------------------------------------------------------------------
  // Rundenzahl der Serie: mit Rotation darf jeder online einmal Geist sein, sonst genau eine Runde.
  get rounds() {
    const pending = pendingThieves({ pool: [...this.pool.keys()], online: this.online, thieves: this.ghosts }).length;
    return this.setup.rotation ? Math.max(this.round, this.ghosts.length + pending) : 1;
  }
  // Vorschau der nächsten Runde (nur bei Rotation, in der Auflösung, solange noch jemand nicht Geist war).
  // Die Rotation ist rein funktional (Sitzreihenfolge und Wartezeit), also öffentlich und ohne Geheimnis.
  preview(): MansionNext | undefined {
    if (!this.setup.rotation || this.phase !== "result") return undefined;
    const plan = planRound({
      pool: [...this.pool.keys()],
      online: this.online,
      cast: this.members.map((m) => m.seat),
      thieves: this.ghosts,
      idle: (seat) => this.idle.get(seat) ?? 0,
      max: maxPlayers,
    });
    return plan && { round: this.round + 1, ghost: plan.thief, cast: plan.cast, watchers: plan.watchers };
  }
  // Einzelner Jäger (2 Spieler): Mut-Herzen statt Ohnmacht (Spec 1.7).
  get solo() {
    return this.hunters.length === 1;
  }
  get watchers() {
    return [...this.pool.values()]
      .filter((m) => !this.members.includes(m) && this.online(m.seat))
      .map((m) => m.seat)
      .sort((a, b) => a - b);
  }
  // Wer gerade Geist ist (im Setup: Vorschlag des Hosts, bei Zufall noch niemand).
  ghostSeat() {
    if (this.phase === "setup") return this.setup.random ? undefined : this.setup.ghost;
    return this.ghost;
  }
  isOnline(seat: number) {
    return this.online(seat);
  }
  shielded() {
    return this.phase === "hunt" && this.elapsed < hunterRules.startShield;
  }
  // Leuchtet die Lampe in diesem Tick? Schalter an, Jäger online und wach, kein Flacker-Aus-Tick.
  lampActive(h: HunterState) {
    return h.lamp && h.state === "active" && this.online(h.seat) && this.flicker === 0 && !lampFlickers(h.battery, this.tick);
  }
  // Öffentlicher Lampenzustand (Spec 2.7): "flicker" = schwach, dieser Tick aus.
  lampState(h: HunterState): Hunter["lamp"] {
    if (!h.lamp) return h.empty || h.battery <= 0 ? "empty" : "off";
    return this.flicker > 0 || lampFlickers(h.battery, this.tick) ? "flicker" : "on";
  }
  board() {
    return [...this.pool.values()]
      .sort((a, b) => a.seat - b.seat)
      .map((m) => ({ seat: m.seat, points: m.points, round: this.gain.get(m.seat) ?? 0 }));
  }
  // Weg der Runde: erst ab der Auflösung öffentlich.
  reveal() {
    return this.phase === "result" || this.phase === "finished" ? this.#secret?.trail : undefined;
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

  // Karte, Jäger-Startplätze und Rundenzustand zurücksetzen (Setup-Änderung und Rundenbeginn).
  private prepare() {
    this.grid = grid(this.map);
    this.light = opaque(this.grid);
    this.walkHunter = solidFor(this.grid, "hunter");
    this.walkGhost = solidFor(this.grid, "ghost");
    const ghost = this.ghostSeat();
    this.hunters = this.members
      .filter((m) => m.seat !== ghost)
      .sort((a, b) => a.seat - b.seat)
      .map((m, i) => {
        const start = this.grid.hunters[i % this.grid.hunters.length];
        return {
          seat: m.seat,
          ...center(start),
          // Obere Reihe blickt nach Norden, untere nach Süden – in die Zimmer.
          yaw: start.row <= 7 ? -Math.PI / 2 : Math.PI / 2,
          lamp: false,
          battery: 100,
          empty: false,
          damage: 0,
          revives: 0,
          state: "active" as const,
          shock: 0,
          stun: 0,
          revive: 0,
          shield: 0,
          help: 0,
          helpCool: 0,
          hearts: soloRules.hearts,
          near: 0,
          stick: still(),
          queue: [],
        };
      });
    const h = Math.max(1, this.hunters.length);
    this.hp = this.maxHp = scale(h).hp;
    this.flash = this.flicker = this.elapsed = this.away = this.beams = 0;
    this.packs = [];
    this.packWait = 0;
    this.lastHit = -1e9;
    this.seen = undefined;
    this.scare = undefined;
    this.hitting.clear();
    this.events = [];
    this.banner = undefined;
    this.outcome = undefined;
    this.endLeft = undefined;
    this.ready = false;
    this.paused = undefined;
    this.gain.clear();
    this.#secret = undefined;
  }

  // --- Eingaben -------------------------------------------------------------------------------
  command(seat: number, id: unknown, round: unknown, cmd: unknown) {
    if (id !== this.id || round !== this.round) return;
    if (!cmd || typeof cmd !== "object") return;
    const c = cmd as Record<string, unknown>;
    if (seat === 0) return this.hostCommand(c);
    if (!this.members.some((m) => m.seat === seat)) return;
    if (this.paused) return;
    // Kein notify(): Rückmeldung kommt im Takt (Spec 2.6.2).
    if (seat === this.ghost && this.phase !== "setup") return this.ghostCommand(c);
    const h = this.hunters.find((x) => x.seat === seat);
    if (!h || this.phase !== "hunt") return;
    if (h.queue.length >= 4) return;
    if (c.type === "lamp" && typeof c.on === "boolean") h.queue.push({ type: "lamp", on: c.on });
    else if (c.type === "help") h.queue.push({ type: "help" });
  }

  // Stick: Handy oben = Norden = −z. x nach rechts (+x), y nach unten (+z). Länge auf ≤ 1 normiert.
  stick(seat: number, id: unknown, round: unknown, x: unknown, y: unknown) {
    if (id !== this.id || round !== this.round || this.phase !== "hunt" || this.paused) return;
    if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (!this.members.some((m) => m.seat === seat)) return;
    const len = Math.hypot(x, y);
    const k = len > 1 ? 1 / len : 1;
    const value = { x: x * k, y: y * k, at: this.tick };
    if (seat === this.ghost) {
      if (this.#secret) this.#secret.stick = value;
      return;
    }
    const h = this.hunters.find((p) => p.seat === seat);
    if (h) h.stick = value;
  }

  private ghostCommand(c: Record<string, unknown>) {
    const s = this.#secret;
    if (!s) return;
    if (this.phase === "brief" && c.type === "corner") {
      if (Number.isInteger(c.corner) && (c.corner as number) >= 0 && (c.corner as number) < this.grid.corners.length)
        s.corner = c.corner as number;
    }
    // Ungültiges (falsche Phase, kaputtes Ziel) wird still verworfen (Spec 2.6.7). Das Spiegelgleiten löst der Stick aus.
    if (this.phase !== "hunt" || s.queue.length >= 4) return;
    if (c.type === "sprint") s.queue.push({ type: "sprint" });
    else if (c.type === "flicker") s.queue.push({ type: "flicker" });
    else if (c.type === "scare") {
      if (c.target === undefined) s.queue.push({ type: "scare" });
      else if (Number.isInteger(c.target)) s.queue.push({ type: "scare", target: c.target });
    }
  }

  private hostCommand(c: Record<string, unknown>) {
    if (this.phase === "setup") {
      if (c.type === "ghost" && this.members.some((m) => m.seat === c.seat)) {
        this.setup.ghost = this.ghost = c.seat as number;
        this.setup.random = false;
      } else if (c.type === "random") this.setup.random = true;
      else if (c.type === "map" && typeof c.map === "string" && (mapKeys as string[]).includes(c.map))
        this.map = c.map as MansionMap;
      else if (c.type === "seconds" && (durations as readonly unknown[]).includes(c.seconds)) {
        this.setup.seconds = c.seconds as number;
        this.setup.manual = true;
      } else if (c.type === "rotation" && typeof c.on === "boolean") {
        this.setup.rotation = c.on;
        if (!this.setup.manual) this.setup.seconds = defaultSeconds(c.on);
      } else if (c.type === "watch" && this.bench(c.seat, c.on)) {
        // Besetzung geändert.
      } else if (c.type === "begin") return this.begin();
      else return;
      this.prepare();
      this.notify();
      return;
    }
    // Abbruch: kein eigener Frame, der nächste Tick zeigt die Auflösung.
    if (c.type === "abort" && (this.phase === "brief" || this.phase === "hunt")) {
      this.paused = undefined;
      this.end("aborted");
    } else if (c.type === "next" && this.phase === "result" && this.ready) this.nextRound();
    else if (c.type === "end" && this.phase === "result" && this.ready) {
      this.phase = "finished";
      this.dispose();
      this.notify();
    }
    // "wait": Abbruch-Automatik folgt mit Meilenstein 4.
  }

  // Setup: Spieler auf die Zuschauerbank setzen (on) oder zurück in die Besetzung holen.
  private bench(seat: unknown, on: unknown) {
    if (!Number.isInteger(seat) || typeof on !== "boolean") return false;
    const p = this.pool.get(seat as number);
    if (!p) return false;
    const playing = this.members.includes(p);
    if (on && playing) {
      if (p.seat === this.setup.ghost || this.members.length <= 2) return false;
      this.members = this.members.filter((m) => m !== p);
    } else if (!on && !playing) {
      if (this.members.length >= maxPlayers || !this.online(p.seat)) return false;
      this.members = [...this.members, p].sort((a, b) => a.seat - b.seat);
    } else return false;
    return true;
  }

  private begin() {
    if (this.members.length < 2 || !this.members.every((m) => this.online(m.seat))) return;
    if (this.setup.random) this.ghost = this.members[this.rng.int(this.members.length)].seat;
    this.setup.ghost = this.ghost;
    this.setup.random = false;
    this.ghosts.length = 0;
    this.ghosts.push(this.ghost);
    this.idle.clear();
    this.round = 1;
    this.startRound();
  }

  // Nächste Runde bei Rotation: neuer Geist, ggf. neue Besetzung, gleiche Serie, gleiche ID, Punkte bleiben.
  private nextRound() {
    const plan = this.preview();
    if (!plan) {
      this.phase = "finished";
      this.dispose();
      this.notify();
      return;
    }
    this.round = plan.round;
    this.ghost = this.setup.ghost = plan.ghost;
    this.members = plan.cast.map((seat) => this.pool.get(seat)!);
    this.ghosts.push(plan.ghost);
    this.startRound();
  }

  private startRound() {
    this.prepare();
    for (const m of this.pool.values())
      this.idle.set(m.seat, this.members.includes(m) ? 0 : (this.idle.get(m.seat) ?? 0) + 1);
    this.phase = "brief";
    this.left = briefTicks;
    this.#secret = {
      x: 0,
      z: 0,
      yaw: 0,
      slow: 1,
      storm: 0,
      trail: [],
      stick: still(),
      queue: [],
      sprintLeft: 0,
      sprintCool: 0,
      scareCool: 0,
      after: 0,
      scares: 0,
      canScare: [],
      mirrorCool: 0,
      flickers: flickerRules.charges,
      flickerCool: 0,
    };
    if (this.useTimer && !this.timer) {
      this.origin = performance.now();
      this.done = 0;
      // Fester 50-ms-Takt; verspätete Intervalle holen bis zu 5 Ticks nach, älterer Rückstand verfällt.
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

  // Ende der Vorphase: Geist an seine (geheime) Ecke, erstes Gewitter planen.
  private startHunt() {
    const s = this.#secret!;
    // Der Zufallswurf fällt immer, damit der Blitz-Zeitplan nicht verrät, ob der Geist gewählt hat.
    const fallback = this.rng.int(this.grid.corners.length);
    s.corner ??= fallback;
    const start = center(this.grid.corners[s.corner]);
    s.x = start.x;
    s.z = start.z;
    s.yaw = start.z < 8 ? Math.PI / 2 : -Math.PI / 2;
    s.trail = [{ x: s.x, z: s.z }];
    s.storm = this.nextStorm();
    // Eigener Zufallsstrom für Packs, gespeist erst nach dem Blitz-Zeitplan.
    this.packRng = seeded(this.rng.int(2 ** 30));
    this.phase = "hunt";
    this.left = this.setup.seconds * tps;
    this.elapsed = 0;
    this.packWait = 0;
    while (this.packs.length < scale(this.hunters.length).packs && this.spawnPack(false));
    this.say("DIE SPUKNACHT BEGINNT!");
  }

  private nextStorm() {
    return storm.min + this.rng.int(storm.max - storm.min + 1);
  }

  // --- Takt (Spec 2.3) -------------------------------------------------------------------------
  step() {
    if (this.phase === "setup" || this.phase === "finished") return;
    // 1. Verbindung/Pause: nur öffentlicher Verbindungsstatus.
    const before = this.paused;
    if (!this.online(0)) this.paused = "host";
    else if ((this.phase === "brief" || this.phase === "hunt") && !this.online(this.ghost)) this.paused = "geist";
    else this.paused = undefined;
    if (this.paused === "geist") this.away++;
    else this.away = 0;
    if (this.paused) {
      if (before !== this.paused || (this.paused === "geist" && this.away % tps === 0)) this.notify();
      return;
    }
    this.tick++;
    if (this.phase === "brief") {
      if (--this.left <= 0) this.startHunt();
    } else if (this.phase === "hunt") this.simulate();
    else if (this.phase === "result" && !this.ready && --this.left <= 0) this.settle();
    // 14. Ereignisse und Banner altern.
    this.events = this.events.filter((e) => this.tick - e.tick < eventTicks);
    if (this.banner && --this.banner.ticks <= 0) this.banner = undefined;
    this.notify();
  }

  private simulate() {
    const s = this.#secret!;
    this.elapsed++;
    if (s.sprintCool > 0) s.sprintCool--;
    if (s.scareCool > 0) s.scareCool--;
    if (s.after > 0) s.after--;
    if (s.mirrorCool > 0) s.mirrorCool--;
    if (s.flickerCool > 0) s.flickerCool--;
    if (this.flicker > 0) this.flicker--;
    // Zähler vor den Eingaben: Ein Ruf von diesem Tick ist dann genau help/helpCool/shield Takte lang aktiv.
    for (const h of this.hunters) {
      if (!this.online(h.seat)) continue;
      if (h.shield > 0) h.shield--;
      if (h.help > 0) h.help--;
      if (h.helpCool > 0) h.helpCool--;
    }
    // 2. Eingaben übernehmen (je Sitz höchstens eine Aktion pro Tick).
    for (const h of this.hunters) {
      if (!this.online(h.seat)) {
        h.lamp = false;
        h.queue = [];
        h.stick = still();
        continue;
      }
      const a = h.queue.shift();
      if (a?.type === "lamp") this.switchLamp(h, a.on === true);
      else if (a?.type === "help") this.callHelp(h);
    }
    const ga = s.queue.shift();
    if (ga?.type === "sprint") this.startSprint(s);
    else if (ga?.type === "flicker") this.startFlicker(s);
    else if (ga?.type === "scare") s.want = { target: ga.target as number | undefined };
    // 3. Jäger drehen und laufen (nur wach und online), danach Schock und Betäubung.
    for (const h of this.hunters) {
      if (!this.online(h.seat) || h.state !== "active") continue;
      const fresh = this.tick - h.stick.at <= staleTicks;
      const x = fresh ? h.stick.x : 0,
        y = fresh ? h.stick.y : 0;
      const m = Math.hypot(x, y);
      if (m < hunterRules.dead) continue;
      h.yaw = turn(h.yaw, Math.atan2(y, x), hunterRules.turn);
      if (m < hunterRules.aimOnly) continue;
      const v = (h.lamp ? hunterRules.walkLit : hunterRules.walk) / tps;
      const p = move(h.x, h.z, (x / m) * v, (y / m) * v, hunterRules.radius, this.walkHunter);
      h.x = p.x;
      h.z = p.z;
    }
    for (const h of this.hunters) {
      if (!this.online(h.seat)) continue;
      if (h.state === "shock" && --h.shock <= 0) this.faint(h);
      else if (h.state === "fainted" && h.stun > 0 && --h.stun <= 0) this.standUp(h);
    }
    // 4. Akku: Verbrauch bei leuchtender Lampe, Not-Aufladen bei ausgeschalteter (nur bis 30 %).
    for (const h of this.hunters) {
      if (!this.online(h.seat) || h.state !== "active") continue;
      if (h.lamp && this.flicker > 0) continue; // Licht gestört: weder Verbrauch noch Aufladen
      if (h.lamp) {
        h.battery = Math.max(0, h.battery - lamp.drain);
        if (h.battery <= 0) {
          h.lamp = false;
          h.empty = true;
          this.event({ kind: "leer", seat: h.seat });
        }
      } else if (h.battery < lamp.rechargeCap) h.battery = Math.min(lamp.rechargeCap, h.battery + lamp.recharge);
      if (h.empty && h.battery >= lamp.relight) h.empty = false;
    }
    // 5. Geist: Licht-Faktor aus dem Vortick; im Ausholen steht er still. Sprint: halbe Verlangsamung.
    {
      const fresh = this.tick - s.stick.at <= staleTicks;
      const x = fresh ? s.stick.x : 0,
        y = fresh ? s.stick.y : 0;
      const m = Math.hypot(x, y);
      const sprinting = s.sprintLeft > 0;
      if (s.glide) {
        // Spiegelgleiten: lineare Interpolation ohne Kollision, 0,6 s.
        const gl = s.glide;
        gl.left--;
        const k = 1 - gl.left / mirrorRules.ticks;
        s.x = gl.x0 + (gl.x1 - gl.x0) * k;
        s.z = gl.z0 + (gl.z1 - gl.z0) * k;
        if (gl.left <= 0) s.glide = undefined;
      } else if (!s.windup) {
        const gm = s.mirrorCool === 0 && m >= hunterRules.dead ? mirrorGlide(this.grid, s.x, s.z, Math.atan2(y, x)) : undefined;
        if (gm) this.startGlide(s, gm.mirror, gm.target);
      }
      if (!s.windup && !s.glide) {
        let dx = 0,
          dz = 0,
          v = 0;
        if (sprinting) {
          // Ohne Stick schießt der Geist in Blickrichtung los.
          if (m >= hunterRules.dead) s.yaw = Math.atan2(y, x);
          dx = Math.cos(s.yaw);
          dz = Math.sin(s.yaw);
          v = (ghostRules.sprint * (1 - (1 - s.slow) / 2)) / tps;
        } else if (m >= hunterRules.dead) {
          // Volle Geschwindigkeit ab derselben Auslenkung wie beim Jäger, darunter anteilig.
          const throttle = Math.min(1, (m - hunterRules.dead) / (hunterRules.aimOnly - hunterRules.dead));
          dx = x / m;
          dz = y / m;
          v = (scale(this.hunters.length).speed * s.slow * throttle) / tps;
          s.yaw = Math.atan2(y, x);
        }
        if (v > 0) {
          const p = move(s.x, s.z, dx * v, dz * v, ghostRules.radius, this.walkGhost);
          s.x = p.x;
          s.z = p.z;
        }
      }
      if (sprinting && s.sprintLeft > 0) {
        // Ektoplasma-Spur: alle 0,25 s ein Fleck auf dem 0,5-m-Raster (öffentlich, Spec 1.5).
        if ((ghostRules.sprintTicks - s.sprintLeft) % ghostRules.trailEvery === 0)
          this.event({ kind: "spur", x: snap(s.x), z: snap(s.z) });
        s.sprintLeft--;
      }
    }
    // 6. Packs: aufsammeln, Nachschub.
    this.stepPacks();
    // 7. Gewitter: Countdown, Blitz.
    if (this.flash > 0) this.flash--;
    if (--s.storm <= 0) {
      this.flash = storm.flash;
      s.storm = this.nextStorm();
      this.event({ kind: "blitz" });
      this.say("GEWITTER!");
    }
    // 8. Licht: aktive Lampen, Kegeltest auf den Mittelpunkt des Geists.
    this.hitting.clear();
    for (const h of this.hunters) if (this.lampActive(h) && lit(h, s.x, s.z, this.light)) this.hitting.add(h.seat);
    const k = this.hitting.size;
    // 9. Schaden mit Teamwork-Bonus, Gutschrift je beteiligtem Jäger.
    if (k > 0) {
      const hit = dps(k) / tps;
      this.hp = Math.max(0, this.hp - hit);
      for (const h of this.hunters) if (this.hitting.has(h.seat)) h.damage += hit / k;
      if (this.beams === 0 && this.tick - this.lastHit > 10) this.event({ kind: "treffer", x: s.x, z: s.z });
      this.lastHit = this.tick;
    }
    this.beams = k;
    s.slow = k === 0 ? 1 : k === 1 ? ghostRules.lit1 : ghostRules.lit2;
    // 10. Erschrecken: Ausholen fortsetzen, durch Licht abbrechen oder auflösen; sonst Wunsch auswerten.
    this.stepScare(s, k);
    // 11. Wiederbeleben: Ring-Fortschritt durch die Lampen anderer Jäger.
    this.stepRevive();
    // 12. Sichtbarkeit (Spec 1.6), Näherung je Jäger (Spec 1.9) und Spur für die Auflösung.
    this.seen =
      k > 0
        ? { x: s.x, z: s.z, yaw: s.yaw, why: "licht", beams: k }
        : s.windup || s.after > 0
          ? { x: s.x, z: s.z, yaw: s.yaw, why: "schreck", beams: 0 }
          : this.flash > 0
            ? { x: s.x, z: s.z, yaw: s.yaw, why: "blitz", beams: 0 }
            : undefined;
    this.scare = s.windup && { target: s.windup.seat, ticks: s.windup.left };
    for (const h of this.hunters) h.near = this.online(h.seat) ? proximityOf(Math.hypot(h.x - s.x, h.z - s.z)) : 0;
    s.canScare = !s.windup && !s.glide && s.scareCool === 0 && k === 0 ? this.targets(s).map((h) => h.seat) : [];
    if (this.elapsed % revealEvery === 0) s.trail.push({ x: s.x, z: s.z });
    // 13. Siegbedingungen (Spec 1.10) und Timer.
    if (this.hp <= 0) return this.end("gebannt");
    const alive = this.hunters.filter((h) => this.online(h.seat));
    if (this.solo ? this.hunters[0].hearts <= 0 : alive.length > 0 && alive.every((h) => h.state === "fainted"))
      return this.end("erschreckt");
    if (--this.left <= 0) return this.end("ueberstanden");
    if (this.left === 30 * tps) this.say("NOCH 30 SEKUNDEN");
  }

  // --- Lampe, Hilfe, Sprint ---------------------------------------------------------------------
  private switchLamp(h: HunterState, on: boolean) {
    if (!on) h.lamp = false;
    else if (h.state === "active" && !h.empty && h.battery > 0) h.lamp = true;
  }

  // Hilfe-Ruf: nur wer ohnmächtig liegt (nicht die Solo-Betäubung), 2 s sichtbar, Abklingzeit 3 s.
  private callHelp(h: HunterState) {
    if (h.state !== "fainted" || h.stun > 0 || h.helpCool > 0) return;
    h.help = helpRules.show;
    h.helpCool = helpRules.cool;
    this.event({ kind: "hilfe", seat: h.seat });
  }

  // Ektoplasma-Schub: nur ohne Abklingzeit und nicht im Ausholen; ungültig = still verworfen.
  private startSprint(s: Secret) {
    if (s.sprintCool > 0 || s.sprintLeft > 0 || s.windup || s.glide) return;
    s.sprintLeft = ghostRules.sprintTicks;
    s.sprintCool = ghostRules.sprintCool;
  }

  // Licht-Flackern: alle Lampen 1,5 s aus; zwei Ladungen je Runde, Abklingzeit 35 s. Öffentlich ohne Ortshinweis.
  private startFlicker(s: Secret) {
    if (s.flickers <= 0 || s.flickerCool > 0 || this.flicker > 0) return;
    s.flickers--;
    s.flickerCool = flickerRules.cool;
    this.flicker = flickerRules.ticks;
    this.event({ kind: "flackern" });
    this.say("DIE LICHTER FLACKERN!");
  }

  // Spiegelgleiten: auf die Kachel hinter dem Spiegel; öffentlich nur das Flimmern am festen Spiegelort.
  private startGlide(s: Secret, mirror: { col: number; row: number }, target: { col: number; row: number }) {
    const to = center(target);
    s.glide = { x0: s.x, z0: s.z, x1: to.x, z1: to.z, left: mirrorRules.ticks };
    s.mirrorCool = mirrorRules.cool;
    s.sprintLeft = 0;
    s.yaw = Math.atan2(target.row - mirror.row, target.col - mirror.col);
    this.event({ kind: "spiegel", col: mirror.col, row: mirror.row });
  }

  // --- Packs --------------------------------------------------------------------------------------
  private stepPacks() {
    for (const p of [...this.packs]) {
      const cx = p.col + 0.5,
        cz = p.row + 0.5;
      const taker = this.hunters.find(
        (h) => h.state === "active" && this.online(h.seat) && Math.hypot(h.x - cx, h.z - cz) <= lamp.pickup,
      );
      if (!taker) continue;
      taker.battery = Math.min(100, taker.battery + lamp.pack);
      if (taker.empty && taker.battery >= lamp.relight) taker.empty = false;
      this.packs = this.packs.filter((q) => q !== p);
      this.event({ kind: "aufgesammelt", seat: taker.seat, col: p.col, row: p.row });
    }
    const spec = scale(this.hunters.length);
    if (this.packs.length >= spec.packs) this.packWait = 0;
    else if (++this.packWait >= spec.respawn * tps && this.spawnPack(true)) this.packWait = 0;
  }

  // Freier Spawnpunkt, mindestens 3 m von jedem Jäger. Zufall nur aus dem Packstrom, nie vom Geist abhängig.
  private spawnPack(announce: boolean) {
    const free = this.grid.packs.filter(
      (c) =>
        !this.packs.some((p) => p.col === c.col && p.row === c.row) &&
        this.hunters.every((h) => Math.hypot(h.x - (c.col + 0.5), h.z - (c.row + 0.5)) >= packSpawnMin),
    );
    if (!free.length) return false;
    const c = free[this.packRng.int(free.length)];
    this.packs.push({ id: ++this.packId, col: c.col, row: c.row });
    if (announce) {
      this.event({ kind: "batterie", col: c.col, row: c.row });
      const room = roomOf(this.grid, c.col, c.row)?.name;
      this.say("NEUE BATTERIE" + (room ? " – " + room.toLocaleUpperCase("de") : ""), true);
    }
    return true;
  }

  // --- Erschrecken, Ohnmacht, Wiederbeleben (Spec 1.7) -------------------------------------------
  // Mögliche Ziele: wach, online, ohne Schutz, ≤ 1,3 m, freie Sicht – der Nächste zuerst.
  private targets(s: Secret) {
    if (this.shielded()) return [];
    return this.hunters
      .filter(
        (h) =>
          h.state === "active" &&
          h.shield === 0 &&
          this.online(h.seat) &&
          Math.hypot(h.x - s.x, h.z - s.z) <= scareRules.reach &&
          clearLine(s.x, s.z, h.x, h.z, this.light),
      )
      .sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z));
  }

  private stepScare(s: Secret, k: number) {
    const want = s.want;
    s.want = undefined;
    const w = s.windup;
    if (w) {
      if (k > 0) {
        // Gegenwehr: Ein Kegel auf dem Geist bricht den Schreck ab; die Abklingzeit läuft trotzdem.
        s.windup = undefined;
        s.after = scareRules.after;
        s.scareCool = scareRules.cool;
        this.event({ kind: "fehlschlag", seat: w.seat });
      } else if (--w.left <= 0) this.resolveScare(s, w.seat);
      return;
    }
    // Der Geist darf in diesem Tick nicht im Licht stehen.
    if (!want || s.scareCool > 0 || k > 0 || s.glide) return;
    const list = this.targets(s);
    const target = want.target === undefined ? list[0] : list.find((h) => h.seat === want.target);
    if (!target) return;
    s.sprintLeft = 0;
    s.windup = { seat: target.seat, left: scareRules.windup };
    this.event({ kind: "schreck", seat: target.seat, x: s.x, z: s.z });
  }

  private resolveScare(s: Secret, seat: number) {
    s.windup = undefined;
    s.after = scareRules.after;
    const t = this.hunters.find((h) => h.seat === seat);
    if (!t) return;
    // Ziel inzwischen offline: schlägt fehl, kostet aber keine Abklingzeit (Spec 2.9).
    if (!this.online(seat)) {
      s.scareCool = 0;
      this.event({ kind: "fehlschlag", seat });
      return;
    }
    const near = Math.hypot(t.x - s.x, t.z - s.z) <= scareRules.hold;
    if (t.state !== "active" || t.shield > 0 || this.shielded() || !near) {
      s.scareCool = scareRules.cool;
      this.event({ kind: "fehlschlag", seat });
      return;
    }
    s.scares++;
    t.lamp = false;
    t.queue = [];
    t.state = "shock";
    t.shock = scareRules.shock;
    t.revive = 0;
    t.help = 0;
    if (this.solo) {
      t.hearts = Math.max(0, t.hearts - 1);
      s.scareCool = soloRules.scareCool;
      if (t.hearts > 0) this.say(`${this.nameOf(seat)} VERLIERT EIN HERZ – NOCH ${t.hearts}!`);
    } else s.scareCool = scareRules.cool;
  }

  // Schock vorbei: ohnmächtig (Solo: betäubt, steht nach 2 s von selbst auf).
  private faint(h: HunterState) {
    h.state = "fainted";
    h.shock = 0;
    h.revive = 0;
    h.help = 0;
    h.helpCool = 0;
    if (this.solo) h.stun = soloRules.stun;
    else this.say(`${this.nameOf(h.seat)} IST OHNMÄCHTIG – MIT LICHT WIEDERBELEBEN!`);
    this.event({ kind: "ohnmacht", seat: h.seat });
  }

  private standUp(h: HunterState) {
    h.state = "active";
    h.stun = 0;
    h.revive = 0;
    h.help = 0;
    h.helpCool = 0;
    h.battery = Math.max(h.battery, reviveRules.battery);
    h.empty = false;
    h.shield = reviveRules.shield;
    this.event({ kind: "belebt", seat: h.seat });
    this.say(`${this.nameOf(h.seat)} IST WIEDER AUF DEN BEINEN!`);
  }

  // Revive-Ring: +2 je Tick bei einer Lampe, +3 bei mindestens zwei, ohne Licht −4. Offline friert ein.
  private stepRevive() {
    for (const f of this.hunters) {
      if (f.state !== "fainted" || f.stun > 0 || !this.online(f.seat)) continue;
      const lamps = this.hunters.filter(
        (h) => h !== f && this.lampActive(h) && lit(h, f.x, f.z, this.light),
      );
      f.revive =
        lamps.length === 0
          ? Math.max(0, f.revive - reviveRules.decay)
          : Math.min(reviveRules.full, f.revive + (lamps.length >= 2 ? reviveRules.many : reviveRules.one));
      if (f.revive >= reviveRules.full) {
        for (const h of lamps) h.revives++;
        this.standUp(f);
      }
    }
  }

  private nameOf(seat: number) {
    return (this.pool.get(seat)?.name ?? "Jäger").toLocaleUpperCase("de");
  }

  private event(e: Omit<MansionEvent, "id" | "tick">) {
    const x = e.x === undefined ? undefined : Math.round(e.x * 1000) / 1000;
    const z = e.z === undefined ? undefined : Math.round(e.z * 1000) / 1000;
    this.events.push({ id: ++this.eventId, tick: this.tick, kind: e.kind, seat: e.seat, x, z, col: e.col, row: e.row });
    if (this.events.length > maxEvents) this.events.shift();
  }
  // soft: nur wenn gerade kein anderes Banner steht (Packs sollen Wichtigeres nicht verdrängen).
  private say(text: string, soft = false) {
    if (soft && this.banner) return;
    this.banner = { text, ticks: eventTicks };
  }

  private end(outcome: Outcome) {
    const s = this.#secret;
    this.outcome = outcome;
    this.endLeft = outcome === "aborted" ? undefined : Math.max(0, Math.ceil(this.left / tps));
    this.phase = "result";
    this.left = resultTicks;
    this.seen = undefined;
    this.scare = undefined;
    this.hitting.clear();
    this.flash = 0;
    if (s && this.elapsed > 0) {
      const last = s.trail.at(-1);
      if (!last || last.x !== s.x || last.z !== s.z) s.trail.push({ x: s.x, z: s.z });
    }
    this.gain.clear();
    if (outcome !== "aborted")
      for (const m of this.members) {
        const hunter = this.hunters.find((h) => h.seat === m.seat);
        // Geist: +1 je erfolgreichem Schreck, +3 bei erschreckt, +2 bei überstanden.
        // Jäger: +1 je 20 eigenem Treffer-Schaden, +1 je Wiederbelebung, +2 bei gebannt (auch ohnmächtig).
        const delta =
          m.seat === this.ghost
            ? (s?.scares ?? 0) + (outcome === "ueberstanden" ? 2 : outcome === "erschreckt" ? 3 : 0)
            : hunter
              ? Math.floor(hunter.damage / 20 + 1e-9) + hunter.revives + (outcome === "gebannt" ? 2 : 0)
              : 0;
        m.points += delta;
        this.gain.set(m.seat, delta);
      }
    this.say(
      outcome === "gebannt"
        ? "GEIST GEBANNT!"
        : outcome === "ueberstanden"
          ? "DER GEIST HAT DIE NACHT ÜBERSTANDEN!"
          : outcome === "erschreckt"
            ? "ALLE ERSCHRECKT!"
            : "SPUKNACHT ABGEBROCHEN",
    );
  }

  // Auflösung vorbei: mit Rotation wartet der Host auf "Nächste Runde", sonst (oder nach dem letzten Geist) ist die Serie zu Ende.
  private settle() {
    this.ready = true;
    if (!this.preview()) this.phase = "finished";
    this.dispose();
  }

  // --- Projektion ------------------------------------------------------------------------------
  view(seat: number): MansionView {
    if (seat === 0) return projectPublic(this, "host");
    if (seat === this.ghostSeat()) return projectGhost(this, this.#secret);
    if (this.members.some((m) => m.seat === seat)) {
      const v = projectHunter(this, seat);
      if (v) return v;
    }
    return projectPublic(this, "spectator");
  }
}
