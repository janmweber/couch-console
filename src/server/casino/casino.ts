import { randomUUID } from "node:crypto";
import {
  autoMs,
  awayBetMs,
  credits,
  exitMs,
  extras,
  interests,
  limitFactor,
  minStake,
  roomFor,
  slipSum,
  type CasinoPhase,
  type CasinoResult,
  type CasinoSetup,
  type CasinoView,
  type Exit,
  type Pause,
  type Slip,
  type TableKind,
  type TableStage,
} from "../../shared/casino/types.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { isTable, tableModules } from "./games/index.ts";
import type { TableCtx, TableModule, TableRound } from "./games/types.ts";
import { Ledger } from "./ledger.ts";
import { merge, slipKey, type Slips } from "./slips.ts";
import { project } from "./view.ts";

export type Person = { seat: number; name: string; character: number };

export type Table = {
  readonly module: TableModule;
  round: number;
  stage: TableStage;
  game: TableRound;
  left?: number; // Restzeit von bet, in payout nur mit automatischem Folgeschritt
  total: number;
  readonly ready: Set<number>;
  exit?: Exit;
  stakes?: { seat: number; slip: Slip }[]; // gewertete Zettel, ab play
  outcome?: "played" | "empty" | "void";
  results?: CasinoResult[];
};

const tickMs = 100;

// Sofa-Casino: setup → lounge ⇄ table[bet → play → payout → bet …] → summary. Der Kern kennt Konten, Zettel und
// Fristen, die Regeln eines Tisches stecken in seinem Modul unter games/.
export class Casino {
  readonly id = randomUUID();
  phase: CasinoPhase = "setup";
  step = 0; // steigt bei jedem Wechsel von Phase oder Abschnitt
  setup: CasinoSetup;
  ledger: Ledger;
  table?: Table;
  lastCredit?: { n: number; seat: number; amount: number }; // letzter Nachkredit, für den Stempel am TV
  readonly roster: () => Person[];
  readonly online: (seat: number) => boolean;
  readonly #slips: Slips = { open: new Map(), last: new Map() };
  private readonly notify: () => void;
  private readonly ctx: TableCtx;
  private readonly away = new Map<number, number>(); // Offline-Dauer je Platz in Spielzeit
  private timer?: NodeJS.Timeout;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: CasinoSetup,
    rng: Rng = cryptoRng,
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.setup = previous ?? { credit: 1000, extra: 500, interest: 0, auto: true };
    this.ledger = new Ledger(this.setup.credit);
    this.ctx = {
      rng,
      free: (seat) => this.ledger.free(seat),
      raise: (seat, amount) => this.ledger.bind(seat, amount),
      away: (seat) => this.awayFor(seat),
    };
  }

  // Ein neuer Abend übernimmt die Einstellungen, nicht die Konten.
  carry(): CasinoSetup {
    return this.setup;
  }

  // Der Kassensturz ist der Endstand: Erst dann darf der Host neu starten oder zurück zur Auswahl.
  leavable() {
    return this.phase === "summary";
  }

  get limit() {
    return this.setup.credit * limitFactor;
  }

  // Folgt unmittelbar aus den Verbindungen. Die Lobby schickt bei jedem Wechsel neue Ansichten, die Pause braucht
  // deshalb keine eigene Meldung. In Setup und Kassensturz läuft keine Uhr, in der Lounge fehlt nur der Fernseher.
  get paused(): Pause | undefined {
    if (this.phase === "setup" || this.phase === "summary") return;
    if (!this.online(0)) return "tv";
    if (this.phase === "table" && !this.ledger.accounts.some((a) => this.online(a.seat))) return "players";
  }

  // Der eine Takt trägt alle Fristen: Setzzeit, Tisch, automatischer Start und Offline-Dauer.
  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  view(seat: number): CasinoView {
    return project(this, seat, this.#slips);
  }

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step) return;
    // Ohne Fernseher ruht alles. Fehlen nur die Handys, kann der Host weiter wechseln und ein Nachzügler einsteigen.
    if (this.paused === "tv") return;
    const a = action as Record<string, unknown>;
    if (seat === 0) this.hostAct(a);
    else this.playerAct(seat, a);
  }

  private hostAct(a: Record<string, unknown>) {
    const table = this.table;
    if (this.phase === "setup") {
      if (a.type === "setup") this.configure(a.setup);
      else if (a.type === "open") this.open();
    } else if (this.phase === "lounge") {
      if (a.type === "table" && isTable(a.table)) this.sit(a.table);
      else if (a.type === "exit" && a.to === "summary") this.leaveTable("summary");
    } else if (table) {
      if (a.type === "next" && table.stage === "payout") this.startRound(table);
      else if (a.type === "void" && table.stage === "play" && table.game.voidable) {
        this.ledger.release();
        this.finishRound(table, "void");
      } else if (a.type === "exit") this.exit(table, a.to);
    }
  }

  private playerAct(seat: number, a: Record<string, unknown>) {
    if (this.phase !== "lounge" && this.phase !== "table") return;
    if (a.type === "join") {
      if (this.ledger.open(seat)) this.notify();
      return;
    }
    if (a.type === "credit") {
      if (this.ledger.credit(seat, this.setup.extra, this.setup.interest)) this.credited(seat);
      return;
    }
    const table = this.table;
    if (!table || !this.ledger.has(seat)) return;
    if (table.stage === "play") {
      if (a.type === "play" && table.stakes?.some((s) => s.seat === seat) && table.game.act(seat, a.move)) this.notify();
      return;
    }
    if (table.stage !== "bet") return;
    if (a.type === "ready") {
      if (typeof a.ready !== "boolean" || a.ready === table.ready.has(seat)) return;
      if (a.ready) table.ready.add(seat);
      else table.ready.delete(seat);
      if (!this.closeIfReady(table)) this.notify();
      return;
    }
    if (table.ready.has(seat)) return; // „Bereit“ sperrt den Zettel
    const next = this.editSlip(table, seat, a);
    if (!next) return;
    if (next.length) this.#slips.open.set(seat, next);
    else this.#slips.open.delete(seat);
    this.notify();
  }

  private credited(seat: number) {
    this.lastCredit = { n: (this.lastCredit?.n ?? 0) + 1, seat, amount: this.setup.extra };
    // Wer schon „Aussetzen“ gewählt hatte, darf mit dem frischen Geld noch setzen.
    if (this.table?.stage === "bet") this.table.ready.delete(seat);
    this.notify();
  }

  // Neuer Zettel nach einer Eingabe oder undefined, wenn sie nicht passt.
  private editSlip(table: Table, seat: number, a: Record<string, unknown>): Slip | undefined {
    const slip = this.#slips.open.get(seat) ?? [];
    const chips = this.ledger.chips(seat);
    if (a.type === "undo") return slip.length ? slip.slice(0, -1) : undefined;
    if (a.type === "clear") return slip.length ? [] : undefined;
    if (a.type === "repeat") {
      const last = this.#slips.last.get(slipKey(table.module.kind, seat));
      return last && slipSum(last) <= roomFor(chips, this.limit, 0) ? last : undefined;
    }
    if (a.type !== "place" || typeof a.spot !== "string" || !table.module.spots.has(a.spot)) return;
    const spot = a.spot;
    const kept = table.module.exclusive ? slip.filter((bet) => bet.spot === spot) : slip;
    const room = roomFor(chips, this.limit, slipSum(kept));
    const amount = a.amount === "max" ? room : a.amount;
    if (typeof amount !== "number" || !Number.isInteger(amount) || amount % minStake || amount < minStake || amount > room)
      return;
    return [...kept, { spot, amount }];
  }

  private configure(value: unknown) {
    if (!value || typeof value !== "object") return;
    const { credit, extra, interest, auto } = value as Record<string, unknown>;
    const start = credits.find((c) => c === credit);
    const more = extras.find((c) => c === extra);
    const rate = interests.find((c) => c === interest);
    if (!start || !more || rate === undefined || typeof auto !== "boolean") return;
    this.setup = { credit: start, extra: more, interest: rate, auto };
    this.notify();
  }

  private open() {
    const people = this.roster().filter((p) => this.online(p.seat));
    if (!people.length) return;
    this.ledger = new Ledger(this.setup.credit);
    for (const { seat } of people) this.ledger.open(seat);
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.phase = "lounge";
    this.enter();
  }

  private enter() {
    this.step++;
    this.notify();
  }

  private sit(kind: TableKind) {
    const module = tableModules[kind];
    this.table = { module, round: 0, stage: "bet", game: module.open(this.ctx), total: 0, ready: new Set() };
    this.phase = "table";
    this.startRound(this.table);
  }

  private startRound(table: Table) {
    // Eine Runde ohne Einsatz zählt nirgends, auch nicht in der Rundennummer.
    if (table.outcome !== "empty") table.round++;
    table.game = table.module.open(this.ctx, table.game);
    table.stage = "bet";
    table.left = table.total = table.module.betMs;
    table.ready.clear();
    table.exit = undefined;
    table.stakes = undefined;
    table.outcome = undefined;
    table.results = undefined;
    this.#slips.open.clear();
    this.enter();
  }

  private awayFor(seat: number) {
    return this.online(seat) ? 0 : (this.away.get(seat) ?? 0);
  }

  // Setzphase vorzeitig beenden, sobald alle bereit sind. Auf getrennte Handys wartet sie nur kurz.
  private closeIfReady(table: Table) {
    const present = this.ledger.accounts.filter((a) => this.awayFor(a.seat) < awayBetMs);
    if (!present.length || present.some((a) => !table.ready.has(a.seat))) return false;
    this.closeBets(table);
    return true;
  }

  // Ohne „Bereit“ gelten nur Jetons verbundener Spieler.
  private closeBets(table: Table) {
    const stakes = [...this.#slips.open]
      .filter(([seat]) => table.ready.has(seat) || this.online(seat))
      .sort(([a], [b]) => a - b)
      .map(([seat, slip]) => ({ seat, slip: merge(slip) }))
      .filter(({ seat, slip }) => this.ledger.bind(seat, slipSum(slip)));
    this.#slips.open.clear();
    if (!stakes.length) return this.finishRound(table, "empty");
    table.stakes = stakes;
    table.stage = "play";
    table.left = undefined;
    table.game.start(new Map(stakes.map(({ seat, slip }) => [seat, slip])));
    this.enter();
  }

  private finishRound(table: Table, outcome: NonNullable<Table["outcome"]>) {
    if (outcome === "played") {
      table.results = this.ledger.settle(table.game.payouts());
      for (const { seat, slip } of table.stakes ?? []) this.#slips.last.set(slipKey(table.module.kind, seat), slip);
    }
    table.outcome = outcome;
    table.stage = "payout";
    this.schedule(table);
    this.enter();
  }

  // Folgeschritt nach der Auszahlung. Nach leerer oder abgebrochener Runde wartet das Spiel auf den Host.
  private schedule(table: Table) {
    if (table.exit) table.left = table.total = exitMs;
    else if (this.setup.auto && table.outcome === "played") table.left = table.total = autoMs;
    else table.left = undefined;
  }

  // Solange Einsätze gebunden sind, wird ein Wechsel nur vorgemerkt.
  private exit(table: Table, to: unknown) {
    if (to === null) {
      if (!table.exit) return;
      table.exit = undefined;
      if (table.stage === "payout") this.schedule(table);
      this.notify();
    } else if (to === "lounge" || to === "summary") {
      if (table.stage !== "play") return this.leaveTable(to);
      table.exit = to;
      this.notify();
    }
  }

  private leaveTable(to: Exit) {
    this.table = undefined;
    this.#slips.open.clear();
    this.phase = to;
    if (to === "summary") this.dispose();
    this.enter();
  }

  private tick() {
    if (this.paused) return; // Spielzeit steht, auch die Offline-Dauer
    for (const { seat } of this.ledger.accounts)
      if (this.online(seat)) this.away.delete(seat);
      else this.away.set(seat, (this.away.get(seat) ?? 0) + tickMs);
    const table = this.table;
    if (!table) return;
    if (table.stage === "play") {
      const result = table.game.tick(tickMs);
      if (result === "done") this.finishRound(table, "played");
      else if (result === "changed") this.notify();
      return;
    }
    if (table.stage === "bet" && this.closeIfReady(table)) return;
    if (table.left === undefined) return;
    table.left -= tickMs;
    if (table.left > 0) return;
    if (table.stage === "bet") this.closeBets(table);
    else if (table.exit) this.leaveTable(table.exit);
    else this.startRound(table);
  }
}
