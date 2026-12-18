// Spukvilla: server-autoritative Simulation (Spec docs/ghost-mansion-3d-spec.md, Meilenstein 1).
// Geheimer Geist-Zustand liegt ausschließlich in #secret und verlässt den Server nur über projectGhost.
// Während brief und hunt gibt es genau ein notify() pro Tick am Tick-Ende; Kommandos senden nie selbst.
import { randomUUID } from "node:crypto";
import {
  briefTicks,
  defaultSeconds,
  dps,
  durations,
  eventTicks,
  ghostRules,
  grid,
  hunterRules,
  lit,
  mapKeys,
  maxEvents,
  maxPlayers,
  opaque,
  resultTicks,
  revealEvery,
  scale,
  solidFor,
  staleTicks,
  storm,
  tps,
  type MansionEvent,
  type MansionGrid,
  type MansionMap,
  type MansionPublic,
  type MansionView,
  type Outcome,
  type GhostSeen,
  type Solid,
} from "../shared/mansion.ts";
import { cryptoRng, type Rng } from "./tavern/rng.ts";
import { move, turn } from "./mansionPhysics.ts";
import { projectGhost, projectHunter, projectPublic, type Secret } from "./mansionView.ts";

type Person = { seat: number; name: string; character: number };
type Member = Person & { points: number };
type Stick = { x: number; y: number; at: number };
type HunterState = {
  seat: number;
  x: number;
  z: number;
  yaw: number;
  lamp: boolean;
  battery: number;
  damage: number; // Treffer-Schaden dieser Runde (für Punkte)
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
  seen?: GhostSeen; // öffentlich, nur in Sichtbarkeits-Ticks gesetzt
  readonly hitting = new Set<number>(); // Jäger, deren Lampe den Geist in diesem Tick trifft
  events: MansionEvent[] = [];
  banner?: { text: string; ticks: number };
  outcome?: Outcome;
  endLeft?: number;
  ready = false;
  paused?: MansionPublic["paused"];
  away = 0;
  private eventId = 0;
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
    const rotation = options.rotation ?? true;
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
  get rounds() {
    return 1; // Rotation über mehrere Runden folgt mit Meilenstein 3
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
          damage: 0,
          stick: still(),
          queue: [],
        };
      });
    const h = Math.max(1, this.hunters.length);
    this.hp = this.maxHp = scale(h).hp;
    this.flash = this.elapsed = this.away = this.beams = 0;
    this.seen = undefined;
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
    if (c.type === "lamp" && typeof c.on === "boolean" && h.queue.length < 4) h.queue.push({ type: "lamp", on: c.on });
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
    // Erschrecken, Sprint und Flackern folgen mit Meilenstein 2/3 – bis dahin still verworfen.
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
    }
    // "wait", "next", "end": Abbruch-Automatik und Rotation folgen mit Meilenstein 3/4.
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
    this.round = 1;
    this.prepare();
    this.phase = "brief";
    this.left = briefTicks;
    this.#secret = { x: 0, z: 0, yaw: 0, slow: 1, storm: 0, trail: [], stick: still() };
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
    this.phase = "hunt";
    this.left = this.setup.seconds * tps;
    this.elapsed = 0;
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
    // 2. Eingaben übernehmen (je Sitz höchstens eine Aktion pro Tick).
    for (const h of this.hunters) {
      if (!this.online(h.seat)) {
        h.lamp = false;
        h.queue = [];
        h.stick = still();
        continue;
      }
      const a = h.queue.shift();
      if (a?.type === "lamp") h.lamp = a.on === true;
    }
    // 3. Jäger drehen und laufen.
    for (const h of this.hunters) {
      if (!this.online(h.seat)) continue;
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
    // 4. Akku folgt mit Meilenstein 2.
    // 5. Geist: Licht-Faktor aus dem Vortick.
    {
      const fresh = this.tick - s.stick.at <= staleTicks;
      const x = fresh ? s.stick.x : 0,
        y = fresh ? s.stick.y : 0;
      const m = Math.hypot(x, y);
      if (m >= hunterRules.dead) {
        // Volle Geschwindigkeit ab derselben Auslenkung wie beim Jäger, darunter anteilig.
        const throttle = Math.min(1, (m - hunterRules.dead) / (hunterRules.aimOnly - hunterRules.dead));
        const v = (scale(this.hunters.length).speed * s.slow * throttle) / tps;
        const p = move(s.x, s.z, (x / m) * v, (y / m) * v, ghostRules.radius, this.walkGhost);
        s.x = p.x;
        s.z = p.z;
        s.yaw = Math.atan2(y, x);
      }
    }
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
    for (const h of this.hunters)
      if (h.lamp && this.online(h.seat) && lit(h, s.x, s.z, this.light)) this.hitting.add(h.seat);
    const k = this.hitting.size;
    // 9. Schaden mit Teamwork-Bonus, Gutschrift je beteiligtem Jäger.
    if (k > 0) {
      const hit = dps(k) / tps;
      this.hp = Math.max(0, this.hp - hit);
      for (const h of this.hunters) if (this.hitting.has(h.seat)) h.damage += hit / k;
      if (this.beams === 0) this.event({ kind: "treffer", x: s.x, z: s.z });
    }
    this.beams = k;
    s.slow = k === 0 ? 1 : k === 1 ? ghostRules.lit1 : ghostRules.lit2;
    // 12. Sichtbarkeit (Spec 1.6) und Spur für die Auflösung.
    this.seen =
      k > 0
        ? { x: s.x, z: s.z, yaw: s.yaw, why: "licht", beams: k }
        : this.flash > 0
          ? { x: s.x, z: s.z, yaw: s.yaw, why: "blitz", beams: 0 }
          : undefined;
    if (this.elapsed % revealEvery === 0) s.trail.push({ x: s.x, z: s.z });
    // 13. Siegbedingungen und Timer.
    if (this.hp <= 0) return this.end("gebannt");
    if (--this.left <= 0) return this.end("ueberstanden");
    if (this.left === 30 * tps) this.say("NOCH 30 SEKUNDEN");
  }

  private event(e: Omit<MansionEvent, "id" | "tick">) {
    const x = e.x === undefined ? undefined : Math.round(e.x * 1000) / 1000;
    const z = e.z === undefined ? undefined : Math.round(e.z * 1000) / 1000;
    this.events.push({ id: ++this.eventId, tick: this.tick, kind: e.kind, seat: e.seat, x, z, col: e.col, row: e.row });
    if (this.events.length > maxEvents) this.events.shift();
  }
  private say(text: string) {
    this.banner = { text, ticks: eventTicks };
  }

  private end(outcome: Outcome) {
    const s = this.#secret;
    this.outcome = outcome;
    this.endLeft = outcome === "aborted" ? undefined : Math.max(0, Math.ceil(this.left / tps));
    this.phase = "result";
    this.left = resultTicks;
    this.seen = undefined;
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
        const delta =
          m.seat === this.ghost
            ? outcome === "ueberstanden"
              ? 2
              : outcome === "erschreckt"
                ? 3
                : 0
            : hunter
              ? Math.floor(hunter.damage / 20 + 1e-9) + (outcome === "gebannt" ? 2 : 0)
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

  // Auflösung vorbei. Ohne Rotation (M1: immer) ist die Serie damit zu Ende.
  private settle() {
    this.ready = true;
    this.phase = "finished";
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
