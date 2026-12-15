// Museums-Einbruch: server-autoritative Simulation (Spec docs/museum-heist-3d-spec.md).
// Geheimer Dieb-Zustand liegt ausschließlich in #secret und verlässt den Server nur über projectThief.
import { randomInt, randomUUID } from "node:crypto";
import {
  briefTicks,
  bundles,
  chargesFor,
  crackTicks,
  door as doorRules,
  duckTicks,
  durations,
  grid,
  handoverTicks,
  inCone,
  lockTicks,
  maxPings,
  opaque,
  pingTicks,
  resultTicks,
  roomOf,
  sneakSpeed,
  spot,
  sprintPingEvery,
  sprintSpeed,
  targets,
  thiefOfflineTicks,
  tile,
  tps,
  width,
  angleDiff,
  type Cell,
  type DoorState,
  type Grid,
  type HeistMap,
  type HeistPublic,
  type HeistView,
  type Outcome,
  type Ping,
  type PingKind,
  type Station,
} from "../shared/heist.ts";
import { findPath, reachable } from "./heistPath.ts";
import { projectPublic, projectThief, type Secret } from "./heistView.ts";

type Member = { seat: number; name: string; character: number; points: number };
type Waypoint = { cell: Cell; vitrine?: number };
type ThiefState = Secret & {
  path: Cell[];
  wp: Waypoint[];
  cell: Cell;
  prev: Cell;
  steps: number;
  trail: Cell[];
  replan: boolean;
};

const center = (c: Cell) => ({ x: c.col + 0.5, z: c.row + 0.5 });
const same = (a: Cell, b: Cell) => a.col === b.col && a.row === b.row;

export type HeistOptions = { thief?: number; manual?: boolean };

export class Heist {
  readonly id = randomUUID();
  readonly map: HeistMap = "galerie";
  phase: HeistPublic["phase"] = "setup";
  readonly round = 1;
  readonly rounds = 1;
  readonly members: Member[];
  readonly watchers: number[];
  readonly g: Grid;
  setup: HeistPublic["setup"];
  thief: number;
  tick = 0;
  left = 0;
  loot: boolean[];
  exitOpen = false;
  charges = 0;
  maxCharges = 0;
  lockT = 0;
  duck = 0;
  doors: { state: DoorState; ticks: number }[];
  lights: { id: Station; x: number; z: number; angle: number; target: number }[];
  pings: Ping[] = [];
  private pingId = 0;
  ticker?: { text: string; id: number };
  private tickerAge = 0;
  outcome?: Outcome;
  paused?: HeistPublic["paused"];
  away = 0;
  exposed?: { x: number; z: number; yaw: number };
  assignment = new Map<number, Station[]>();
  private offline = new Map<number, number>();
  private active = "";
  private timer?: NodeJS.Timeout;
  private readonly manual: boolean;
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  #secret?: ThiefState;

  constructor(
    players: { seat: number; name: string; character: number }[],
    notify: () => void,
    online: (seat: number) => boolean,
    options: HeistOptions = {},
    watchers: number[] = [],
  ) {
    this.members = players.map(({ seat, name, character }) => ({
      seat,
      name,
      character,
      points: 0,
    }));
    this.watchers = watchers;
    this.notify = notify;
    this.online = online;
    this.manual = options.manual === true;
    this.g = grid(this.map);
    this.thief = this.members.some((m) => m.seat === options.thief)
      ? options.thief!
      : this.members[0].seat;
    this.setup = { thief: this.thief, random: false, seconds: 180, target: 3 };
    this.loot = this.g.vitrines.map(() => false);
    this.doors = this.g.doors.map(() => ({ state: "open", ticks: 0 }));
    this.lights = this.g.def.spotlights.map((s) => ({
      ...s,
      target: s.angle,
    }));
  }

  // --- Öffentliche Hilfen -----------------------------------------------------
  security() {
    return this.members.filter((m) => m.seat !== this.thief);
  }
  solid() {
    return opaque(this.g, (i) => this.closed(i));
  }
  private closed(i: number) {
    const s = this.doors[i]?.state;
    return s === "closing" || s === "locked";
  }
  walk = (col: number, row: number) => {
    const t = tile(this.g, col, row);
    if (t === "#" || t === "v") return false;
    if (t === "D")
      return !this.closed(
        this.g.doors.findIndex((d) => d.col === col && d.row === row),
      );
    return true;
  };
  dispose() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  // --- Eingaben ---------------------------------------------------------------
  command(seat: number, id: unknown, round: unknown, cmd: unknown) {
    if (id !== this.id || round !== this.round) return;
    if (!cmd || typeof cmd !== "object") return;
    const c = cmd as Record<string, unknown>;
    if (seat === 0) return this.hostCommand(c);
    if (!this.members.some((m) => m.seat === seat)) return;
    if (this.paused) return;
    if (seat === this.thief) return this.thiefCommand(c);
    this.securityCommand(seat, c);
  }

  private hostCommand(c: Record<string, unknown>) {
    if (this.phase === "setup") {
      if (c.type === "thief" && this.members.some((m) => m.seat === c.seat)) {
        this.setup.thief = this.thief = c.seat as number;
        this.setup.random = false;
      } else if (c.type === "random") this.setup.random = !this.setup.random;
      else if (
        c.type === "seconds" &&
        (durations as readonly unknown[]).includes(c.seconds)
      )
        this.setup.seconds = c.seconds as number;
      else if (
        c.type === "target" &&
        (targets as readonly unknown[]).includes(c.target)
      )
        this.setup.target = c.target as number;
      else if (c.type === "begin") return this.begin();
      else return;
      this.notify();
      return;
    }
    if (
      c.type === "abort" &&
      (this.phase === "brief" || this.phase === "heist")
    ) {
      this.paused = undefined;
      this.end("aborted");
      this.notify();
    }
  }

  private begin() {
    if (this.members.length < 2) return;
    if (!this.members.every((m) => this.online(m.seat))) return;
    if (this.setup.random)
      this.thief = this.members[randomInt(this.members.length)].seat;
    this.setup.thief = this.thief;
    this.maxCharges = this.charges = chargesFor(this.members.length);
    this.phase = "brief";
    this.left = briefTicks;
    this.#secret = {
      x: 0,
      z: 0,
      yaw: 0,
      sprint: false,
      crack: 0,
      blocked: false,
      path: [],
      wp: [],
      cell: { col: 0, row: 0 },
      prev: { col: 0, row: 0 },
      steps: 0,
      trail: [],
      replan: false,
    };
    this.reassign(true);
    if (!this.manual) {
      this.timer = setInterval(() => this.step(), 1000 / tps);
      this.timer.unref();
    }
    this.notify();
  }

  private thiefCommand(c: Record<string, unknown>) {
    const s = this.#secret;
    if (!s) return;
    // Kein notify(): Ein zusätzlicher Frame an alle würde verraten, dass der Dieb gerade handelt.
    if (this.phase === "brief" && c.type === "entry") {
      if (Number.isInteger(c.entry) && (c.entry as number) >= 0 && (c.entry as number) < this.g.entries.length)
        s.entry = c.entry as number;
      return;
    }
    if (this.phase !== "heist") return;
    if (c.type === "sprint" && typeof c.on === "boolean") s.sprint = c.on;
    else if (c.type === "stop") {
      s.wp = [];
      s.crack = 0;
      s.path = [];
      s.replan = true;
    } else if (c.type === "route") this.route(c.to, c.append === true);
  }

  private route(to: unknown, append: boolean) {
    const s = this.#secret!;
    if (!Array.isArray(to) || !to.length || to.length > 4) return;
    const points: Waypoint[] = [];
    let from = append && s.wp.length ? s.wp[s.wp.length - 1].cell : s.cell;
    for (const p of to) {
      if (
        !Array.isArray(p) ||
        p.length !== 2 ||
        !p.every((n) => Number.isInteger(n) && n >= 0 && n < 32)
      )
        return;
      const resolved = this.resolve({ col: p[0], row: p[1] }, from);
      if (!resolved) return;
      points.push(resolved);
      from = resolved.cell;
    }
    if (append) s.wp = [...s.wp, ...points].slice(0, 4);
    else {
      s.wp = points;
      s.crack = 0;
    }
    s.replan = true;
  }

  // Ziel auflösen: Vitrine → angrenzende Zugangskachel, Wand → nächste begehbare Kachel (≤ 1,5).
  private resolve(cell: Cell, from: Cell): Waypoint | undefined {
    const t = tile(this.g, cell.col, cell.row);
    const v = this.g.vitrines.findIndex((x) => same(x, cell));
    if (t === "v" && v >= 0) {
      let best: Cell | undefined,
        cost = Infinity;
      for (const [dc, dr] of [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ]) {
        const n = { col: cell.col + dc, row: cell.row + dr };
        if (!this.walk(n.col, n.row)) continue;
        const path = findPath(from, n, this.walk);
        const len = path ? path.length : Infinity;
        if (len < cost) {
          cost = len;
          best = n;
        }
      }
      return best && { cell: best, vitrine: this.loot[v] ? undefined : v };
    }
    if (this.walk(cell.col, cell.row)) return { cell };
    let best: Cell | undefined,
      dist = Infinity;
    for (let dr = -1; dr <= 1; dr++)
      for (let dc = -1; dc <= 1; dc++) {
        const n = { col: cell.col + dc, row: cell.row + dr };
        const d = Math.hypot(dc, dr);
        if (d <= 1.5 && d < dist && this.walk(n.col, n.row)) {
          dist = d;
          best = n;
        }
      }
    return best && { cell: best };
  }

  private securityCommand(seat: number, c: Record<string, unknown>) {
    if (this.phase !== "heist" && this.phase !== "brief") return;
    const owned = this.assignment.get(seat) ?? [];
    if (c.type === "aim") {
      const light = this.lights.find((l) => l.id === c.light);
      if (!light || !owned.includes(light.id)) return;
      if (typeof c.angle !== "number" || !Number.isFinite(c.angle)) return;
      light.target = Math.atan2(Math.sin(c.angle), Math.cos(c.angle));
    } else if (c.type === "lock" && owned.includes("T")) {
      if (this.phase !== "heist") return;
      if (Number.isInteger(c.door)) this.lock(c.door as number);
    }
    // Kein notify(): Der nächste Tick sendet ohnehin an alle.
  }

  // Anti-Camping 1.7: max. 2 zu, Abklingzeit, Erreichbarkeit von Ausgängen und Vitrinen.
  canLock(i: number): string | undefined {
    const d = this.doors[i];
    if (!d) return "Unbekannte Tür";
    if (d.state === "cooldown") return "Abkühlen";
    if (d.state !== "open") return "Schon zu";
    if (this.doors.filter((x) => x.state === "closing" || x.state === "locked").length >= doorRules.max)
      return "Max. 2 Türen";
    const target = this.g.doors[i];
    const walk = (col: number, row: number) =>
      !(col === target.col && row === target.row) && this.walk(col, row);
    const goals = [
      ...this.g.exits,
      ...this.g.vitrines.filter((_, v) => !this.loot[v]),
    ];
    // Jede begehbare Kachel muss mindestens einen Ausgang und jede volle Vitrine erreichen.
    // Komponentenweise geprüft: Jede Zusammenhangskomponente braucht alle Ziele.
    const seen = new Uint8Array(this.g.tiles.length);
    for (let i2 = 0; i2 < this.g.tiles.length; i2++) {
      const c = { col: i2 % width, row: Math.floor(i2 / width) };
      if (seen[i2] || !walk(c.col, c.row)) continue;
      const comp = reachable(c, walk);
      comp.forEach((v, j) => {
        if (v) seen[j] = 1;
      });
      const touches = (cell: Cell) =>
        [
          [0, 0],
          [0, 1],
          [0, -1],
          [1, 0],
          [-1, 0],
        ].some(([dc, dr]) => comp[(cell.row + dr) * width + cell.col + dc] === 1);
      if (!this.g.exits.some((e) => comp[e.row * width + e.col])) return "Würde Weg abschneiden";
      if (!goals.every(touches)) return "Würde Weg abschneiden";
    }
    return undefined;
  }

  private lock(i: number) {
    if (this.canLock(i)) return;
    this.doors[i] = { state: "closing", ticks: doorRules.closing };
    const s = this.#secret!;
    const d = this.g.doors[i];
    // Steht der Dieb in der Tür, wird er still zurückgesetzt – ohne Rückmeldung an andere.
    if (same(s.cell, d)) {
      const c = center(s.prev);
      s.x = c.x;
      s.z = c.z;
      s.cell = { ...s.prev };
      s.path = [];
    }
    s.replan = true;
  }

  // --- Takt ---------------------------------------------------------------------
  step() {
    if (this.phase === "finished" || this.phase === "setup") return;
    const before = this.paused;
    if (!this.online(0)) this.paused = "host";
    else if (
      (this.phase === "brief" || this.phase === "heist") &&
      !this.online(this.thief)
    )
      this.paused = "dieb";
    else if (
      this.phase === "heist" &&
      !this.security().some((m) => this.online(m.seat))
    )
      this.paused = "team";
    else this.paused = undefined;
    if (this.paused === "dieb") {
      this.away++;
      if (this.away >= thiefOfflineTicks) {
        this.paused = undefined;
        this.end("aborted");
        this.notify();
        return;
      }
    } else this.away = 0;
    if (this.paused) {
      if (before !== this.paused || this.away % tps === 1) this.notify();
      return;
    }
    this.tick++;
    this.reassign(false);
    if (this.phase === "brief") {
      this.turn();
      if (--this.left <= 0) this.start();
    } else if (this.phase === "heist") {
      this.simulate();
      if (this.phase === "heist" && --this.left <= 0) this.end("timeout");
    } else if (this.phase === "result") {
      if (--this.left <= 0) {
        this.phase = "finished";
        this.dispose();
      }
    }
    this.pings = this.pings.filter((p) => this.tick - p.tick < pingTicks);
    if (this.ticker && ++this.tickerAge > 4 * tps) this.ticker = undefined;
    this.notify();
  }

  private start() {
    const s = this.#secret!;
    const entry = s.entry ?? randomInt(this.g.entries.length);
    s.entry = entry;
    const cell = this.g.entries[entry];
    const c = center(cell);
    Object.assign(s, { x: c.x, z: c.z, cell: { ...cell }, prev: { ...cell } });
    s.trail = [{ ...cell }];
    s.yaw = Math.PI / 2;
    this.phase = "heist";
    this.left = this.setup.seconds * tps;
  }

  private turn() {
    for (const l of this.lights) {
      const d = angleDiff(l.target, l.angle);
      l.angle += Math.max(-spot.rate, Math.min(spot.rate, d));
      l.angle = Math.atan2(Math.sin(l.angle), Math.cos(l.angle));
    }
  }

  private simulate() {
    this.turn();
    this.doors.forEach((d, i) => {
      if (d.state === "open" || --d.ticks > 0) return;
      if (d.state === "closing") this.doors[i] = { state: "locked", ticks: doorRules.locked };
      else if (d.state === "locked") {
        this.doors[i] = { state: "cooldown", ticks: doorRules.cooldown };
        this.#secret!.replan = true;
      } else this.doors[i] = { state: "open", ticks: 0 };
    });
    this.move();
    if (this.phase !== "heist") return;
    this.watch();
  }

  private plan() {
    const s = this.#secret!;
    s.replan = false;
    s.blocked = false;
    const next = s.wp[0];
    if (!next) {
      // Ohne Ziel auf die Kachelmitte einrasten.
      s.path = [{ ...s.cell }];
      return;
    }
    const path = findPath(s.cell, next.cell, this.walk);
    if (!path) {
      s.blocked = true;
      s.path = [];
      return;
    }
    const c = center(s.cell);
    const off = Math.hypot(s.x - c.x, s.z - c.z) > 0.02;
    const diagonal =
      path[0] && path[0].col !== s.cell.col && path[0].row !== s.cell.row;
    s.path = off && (diagonal || !path.length) ? [{ ...s.cell }, ...path] : path;
  }

  private move() {
    const s = this.#secret!;
    if (s.replan || s.blocked) this.plan();
    let budget = (s.sprint ? sprintSpeed : sneakSpeed) / tps;
    const head = s.wp[0];
    if (!s.path.length && head && same(head.cell, s.cell)) {
      if (head.vitrine !== undefined && !this.loot[head.vitrine]) {
        if (++s.crack >= crackTicks) {
          s.crack = 0;
          this.steal(head.vitrine);
          s.wp.shift();
          s.replan = true;
        }
        return;
      }
      s.wp.shift();
      this.plan();
    }
    while (budget > 1e-9 && s.path.length) {
      const target = center(s.path[0]);
      const dx = target.x - s.x,
        dz = target.z - s.z,
        d = Math.hypot(dx, dz);
      if (d > 1e-9) s.yaw = Math.atan2(dz, dx);
      if (d <= budget) {
        s.x = target.x;
        s.z = target.z;
        budget -= d;
        s.path.shift();
      } else {
        s.x += (dx / d) * budget;
        s.z += (dz / d) * budget;
        budget = 0;
      }
      s.crack = 0;
      const cell = { col: Math.floor(s.x), row: Math.floor(s.z) };
      if (!same(cell, s.cell)) {
        s.prev = s.cell;
        s.cell = cell;
        this.enter(cell);
        if (this.phase !== "heist") return;
      }
    }
  }

  private enter(cell: Cell) {
    const s = this.#secret!;
    s.trail.push({ ...cell });
    const t = tile(this.g, cell.col, cell.row);
    if (s.sprint) {
      if (++s.steps % sprintPingEvery === 0) this.ping("schritt", cell);
      if (t === "~") {
        this.ping("sensor", cell);
        this.say("BEWEGUNGSMELDER – " + roomOf(this.g, cell.col, cell.row).toUpperCase() + "!");
      }
    }
    if (t === "X" && this.exitOpen) this.end("escaped");
  }

  private steal(v: number) {
    this.loot[v] = true;
    const cell = this.g.vitrines[v];
    this.ping("glas", cell);
    const count = this.loot.filter(Boolean).length;
    if (count >= this.setup.target && !this.exitOpen) {
      this.exitOpen = true;
      this.say("FLUCHTWEG OFFEN!");
    } else this.say("EXPONAT GESTOHLEN – " + roomOf(this.g, cell.col, cell.row).toUpperCase() + "!");
  }

  private watch() {
    const s = this.#secret!;
    const solid = this.solid();
    const seen = this.lights.some((l) => inCone(l, s.x, s.z, solid));
    if (this.duck > 0) this.duck--;
    if (seen) {
      if (!this.exposed) this.ping("sicht", s.cell);
      this.exposed = { x: s.x, z: s.z, yaw: s.yaw };
      if (this.duck > 0) this.lockT = 0;
      else if (++this.lockT >= lockTicks) {
        this.lockT = 0;
        if (this.charges === 0) return this.end("caught");
        this.charges--;
        this.duck = duckTicks;
        this.say("TARNUNG VERLOREN – NOCH " + this.charges + "!");
      }
    } else {
      this.exposed = undefined;
      this.lockT = 0;
    }
  }

  private ping(kind: PingKind, cell: Cell) {
    this.pings.push({
      id: ++this.pingId,
      tick: this.tick,
      kind,
      col: cell.col,
      row: cell.row,
      room: roomOf(this.g, cell.col, cell.row),
    });
    if (this.pings.length > maxPings) this.pings.shift();
  }

  private say(text: string) {
    this.ticker = { text, id: (this.ticker?.id ?? 0) + 1 };
    this.tickerAge = 0;
  }

  private end(outcome: Outcome) {
    this.outcome = outcome;
    this.phase = "result";
    this.left = resultTicks;
    if (outcome === "caught") this.exposed = this.#secret && { x: this.#secret.x, z: this.#secret.z, yaw: this.#secret.yaw };
    const stolen = this.loot.filter(Boolean).length;
    if (outcome !== "aborted")
      for (const m of this.members) {
        if (m.seat === this.thief) m.points += stolen + (outcome === "escaped" ? 3 : 0);
        else m.points += outcome === "caught" ? 2 : outcome === "timeout" ? 1 : 0;
      }
    this.say(
      outcome === "escaped"
        ? "DER DIEB IST ENTKOMMEN!"
        : outcome === "caught"
          ? "FESTNAHME!"
          : outcome === "timeout"
            ? "ZEIT ABGELAUFEN – EINBRUCH GESCHEITERT!"
            : "EINBRUCH ABGEBROCHEN",
    );
  }

  // Stationen nach Spec 1.8 auf die online Sicherheit verteilen; Offline erst nach 8 s Frist.
  private reassign(force: boolean) {
    const team = this.security();
    for (const m of team) {
      if (this.online(m.seat)) this.offline.delete(m.seat);
      else this.offline.set(m.seat, (this.offline.get(m.seat) ?? 0) + 1);
    }
    let active = team.filter((m) => (this.offline.get(m.seat) ?? 0) < handoverTicks);
    if (!active.length) active = team;
    const key = active.map((m) => m.seat).join();
    if (!force && key === this.active) return;
    const changed = this.active !== "" && key !== this.active;
    this.active = key;
    const split = bundles(active.length);
    this.assignment = new Map(active.map((m, i) => [m.seat, split[i]]));
    if (changed) this.say("STATIONEN NEU VERTEILT");
  }

  // --- Projektion -----------------------------------------------------------------
  view(seat: number): HeistView {
    const role =
      seat === 0
        ? "host"
        : seat === this.thief
          ? "thief"
          : this.members.some((m) => m.seat === seat)
            ? "security"
            : "spectator";
    if (role === "thief") return projectThief(this, this.#secret);
    return projectPublic(this, role);
  }
  // Nur für die Ergebnisphase: die gesamte Spur.
  trail() {
    return this.phase === "result" || this.phase === "finished"
      ? this.#secret?.trail
      : undefined;
  }
}
