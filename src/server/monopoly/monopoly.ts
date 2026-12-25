// Monopoly: Zustandsautomat setup → turn → rolling → moving → card | notice | buy → turn (Pasch) | manage → … → finished
// (Spec 5.9). Jede Phase nennt beim Eintritt, was nach ihrer Frist geschieht; Eingaben kürzen die Frist nur ab.
//
// Vorläufig in Meilenstein 1: Abgelehnte Felder bleiben frei, wer nicht zahlen kann, ist sofort bankrott.
import { randomUUID } from "node:crypto";
import {
  boardSize,
  isProperty,
  jailMs,
  jailTile,
  jailTries,
  maxPlayers,
  minPlayers,
  modes,
  phaseMs,
  rentOf,
  walkMs,
  type AssetManifest,
  type Can,
  type Card,
  type DeckId,
  type Dice,
  type EndReason,
  type LogEntry,
  type MonopolyMode,
  type MonopolyPhase,
  type MonopolyView,
  type Move,
} from "../../shared/monopoly.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { listAssets } from "./assets.ts";
import { Bank, type Payee } from "./bank.ts";
import { cardText, Deck, nextOf } from "./cards.ts";
import { currentEditions, type Edition } from "./editions.ts";
import { project } from "./view.ts";

export type Person = { seat: number; name: string; character: number };
type Pardon = { deck: DeckId; card: Card };
type Player = Person & { tile: number; pardons: Pardon[]; jail?: number; out?: number };
type Timed = keyof typeof phaseMs;

// Was eine Revanche übernimmt. `seats` hat zuletzt gespielt: Wer zusah, kommt zuerst dran.
export type Carry = { edition: string; mode: MonopolyMode; seats: number[] };
export type Options = {
  rng?: Rng;
  editions?: readonly Edition[];
  assets?: (edition: Edition) => AssetManifest;
};

const tickMs = 100;

export class Monopoly {
  readonly id = randomUUID();
  phase: MonopolyPhase = "setup";
  step = 0;
  round = 0;
  private mode: MonopolyMode;
  private readonly editions: readonly Edition[];
  private edition: Edition;
  private assets: AssetManifest;
  private readonly watched: readonly number[]; // Plätze der letzten Partie
  private players: Player[] = [];
  private bank: Bank;
  // Gemischte Kartenstapel. Den nächsten Wurf gibt es nirgends: Gewürfelt wird erst bei „roll“.
  #secret?: Record<DeckId, Deck>;
  #then?: () => void; // Fortsetzung nach Ablauf der Phase
  private index = 0; // wer am Zug ist, in `players`
  private readonly acted = new Set<number>(); // war in dieser Runde schon am Zug
  private doubles = 0;
  private fallen = 0;
  private dice?: Dice;
  private factor = 1; // Mietfaktor aus der letzten Karte
  private move?: Move;
  private card?: MonopolyView["card"];
  private log: LogEntry[] = [];
  private count = 0; // fortlaufende Nummer für Züge, Karten und Ereignisse
  private reason?: EndReason;
  private total = 0;
  private elapsed = 0; // Spielzeit der laufenden Phase
  private halted = false;
  private timer?: NodeJS.Timeout;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private readonly assetsOf: (edition: Edition) => AssetManifest;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: Carry,
    { rng = cryptoRng, editions = currentEditions(), assets = (edition) => listAssets(edition) }: Options = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.rng = rng;
    this.editions = editions;
    this.assetsOf = assets;
    this.mode = previous?.mode ?? modes[0];
    this.watched = previous?.seats ?? [];
    this.edition = editions.find((e) => e.id === previous?.edition) ?? editions[0];
    this.assets = assets(this.edition);
    this.bank = new Bank(this.edition, []);
  }

  carry(): Carry {
    return { edition: this.edition.id, mode: this.mode, seats: this.players.map((p) => p.seat) };
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private get live() {
    return this.phase !== "setup" && this.phase !== "finished";
  }
  // Ohne Fernseher sieht niemand das Brett: Alle Fristen stehen.
  private get paused() {
    return this.live && !this.online(0);
  }
  private get actor() {
    return this.players[this.index];
  }
  private get alive() {
    return this.players.filter((p) => p.out === undefined);
  }
  private get limit() {
    return this.mode === "turbo" ? this.edition.rules.turboRoundLimit || undefined : undefined;
  }

  // ---------- Eingaben ----------

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object") return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      // Auswerten gilt jederzeit, auch wenn die Phase gerade gewechselt hat.
      if (a.type === "evaluate") return this.live ? this.finish("evaluated") : undefined;
      if (this.phase !== "setup" || step !== this.step) return;
      if (a.type === "setup") this.configure(a);
      else if (a.type === "begin") this.begin();
      return;
    }
    if (step !== this.step) return;
    const can = this.can(seat);
    if (a.type === "roll" && can.roll) this.roll();
    else if (a.type === "bail" && can.bail) this.bail();
    else if (a.type === "pardon" && can.pardon) this.pardon();
    else if (a.type === "buy" && can.buy) this.buy();
    else if (a.type === "decline" && can.decline) this.#then?.();
    else if (a.type === "next" && can.next) this.#then?.();
    else if (a.type === "end" && can.end) this.#then?.();
  }

  // Was dieser Platz gerade darf: zugleich Serverprüfung, Knöpfe am Handy und Auswahl der Bots.
  private can(seat: number): Can {
    const p = this.actor;
    if (!p || p.seat !== seat || this.paused) return {};
    if (this.phase === "buy") return { buy: true, decline: true };
    if (this.phase === "card") return { next: true };
    if (this.phase === "manage") return { end: true };
    if (this.phase !== "turn") return {};
    if (p.jail === undefined) return { roll: true };
    return {
      roll: true,
      ...(this.bank.cash(seat) >= this.edition.rules.bail && { bail: true }),
      ...(p.pardons.length && { pardon: true }),
    };
  }

  private configure({ edition: id, mode }: Record<string, unknown>) {
    const edition = this.editions.find((e) => e.id === id);
    if (!edition || !modes.includes(mode as MonopolyMode)) return;
    if (edition !== this.edition) this.assets = this.assetsOf(edition);
    this.edition = edition;
    this.mode = mode as MonopolyMode;
    this.notify();
  }

  private begin() {
    const ready = this.roster().filter((p) => this.online(p.seat));
    if (ready.length < minPlayers) return;
    // Höchstens sechs spielen mit; wer bei der letzten Partie nur zusah, hat Vorrang.
    const waited = (p: Person) => this.watched.length > 0 && !this.watched.includes(p.seat);
    const cast = [...ready.filter(waited), ...ready.filter((p) => !waited(p))].slice(0, maxPlayers);
    this.players = cast
      .sort((a, b) => a.seat - b.seat)
      .map(({ seat, name, character }) => ({ seat, name, character, tile: 0, pardons: [] }));
    this.bank = new Bank(
      this.edition,
      this.players.map((p) => p.seat),
    );
    const { chance, chest } = this.edition.cards;
    this.#secret = { chance: new Deck(chance, this.rng), chest: new Deck(chest, this.rng) };
    this.index = this.rng.int(this.players.length);
    this.round = 1;
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.startTurn();
  }

  // ---------- Ablauf ----------

  private enter(phase: MonopolyPhase, ms: number, then: () => void) {
    this.phase = phase;
    this.step++;
    this.total = ms;
    this.elapsed = 0;
    this.#then = then;
    this.notify();
  }
  private wait(phase: Timed, then: () => void) {
    this.enter(phase, phaseMs[phase], then);
  }
  private note(kind: LogEntry["kind"], seat: number, rest: Partial<LogEntry> = {}) {
    this.log = [...this.log, { n: ++this.count, kind, seat, ...rest }].slice(-20);
  }

  private tick() {
    const { paused } = this;
    if (paused !== this.halted) {
      this.halted = paused;
      this.notify();
    }
    if (paused) return;
    this.elapsed += tickMs;
    if (this.elapsed >= this.total) this.#then?.();
  }

  private startTurn() {
    this.wait("turn", () => this.roll());
  }

  private roll() {
    this.dice = [this.rng.int(6) + 1, this.rng.int(6) + 1];
    this.wait("rolling", () => this.rolled());
  }

  private rolled() {
    const p = this.actor;
    const [a, b] = this.dice!;
    if (p.jail !== undefined) {
      if (a === b) {
        // Befreit und zieht, aber ohne weiteren Wurf: `doubles` bleibt 0.
        p.jail = undefined;
        this.note("free", p.seat);
        return this.walk(a + b);
      }
      p.jail++;
      if (p.jail < jailTries) {
        this.note("stuck", p.seat, { amount: p.jail });
        return this.wait("notice", () => this.settle());
      }
      p.jail = undefined;
      return this.charge(p, this.edition.rules.bail, "bank", { kind: "bail" }, () => this.walk(a + b));
    }
    this.doubles = a === b ? this.doubles + 1 : 0;
    if (this.doubles === 3) return this.arrest();
    this.walk(a + b);
  }

  private go(to: number, kind: Move["kind"], ms: number, then: () => void) {
    const p = this.actor;
    this.move = { n: ++this.count, seat: p.seat, from: p.tile, to, kind, ms };
    p.tile = to;
    this.enter("moving", ms, then);
  }

  private walk(by: number) {
    const p = this.actor;
    const { tile: from } = p;
    const to = (from + by + boardSize) % boardSize;
    this.go(to, by > 0 ? "walk" : "back", walkMs(Math.abs(by)), () => {
      if (from + by >= boardSize) {
        const { salary, doubleSalaryOnGo } = this.edition.rules;
        const amount = to === 0 && doubleSalaryOnGo ? 2 * salary : salary;
        this.bank.grant(p.seat, amount);
        this.note("salary", p.seat, { amount });
      }
      this.arrive();
    });
  }

  private walkTo(to: number) {
    this.walk((to - this.actor.tile + boardSize) % boardSize || boardSize);
  }

  // Ins Gefängnis, ohne über Los zu gehen. Der Zug endet immer, auch nach einem Pasch.
  private arrest() {
    const p = this.actor;
    this.note("jail", p.seat);
    this.go(jailTile, "jail", jailMs, () => {
      p.jail = 0;
      this.nextPlayer();
    });
  }

  private arrive() {
    const p = this.actor;
    const index = p.tile;
    const tile = this.edition.tiles[index];
    const { factor } = this;
    this.factor = 1;
    if (isProperty(tile)) {
      const deed = this.bank.deeds[index];
      if (!deed) {
        if (this.bank.cash(p.seat) >= tile.price) return this.wait("buy", () => this.decline("decline"));
        return this.decline("short");
      }
      if (deed.owner === p.seat) return this.settle();
      const [a, b] = this.dice!;
      const rent = rentOf(this.edition, this.bank.deeds, index, a + b, factor);
      return this.charge(p, rent, deed.owner, { kind: "rent", tile: index }, () => this.settle());
    }
    switch (tile.type) {
      case "tax":
        return this.charge(p, tile.amount, "pot", { kind: "tax", tile: index }, () => this.settle());
      case "chance":
      case "chest":
        return this.draw(tile.type);
      case "gotojail":
        return this.arrest();
      case "parking": {
        const amount = this.bank.empty(p.seat);
        if (!amount) return this.settle();
        this.note("pot", p.seat, { amount });
        return this.wait("notice", () => this.settle());
      }
      default:
        return this.settle();
    }
  }

  private decline(kind: "decline" | "short") {
    this.note(kind, this.actor.seat, { tile: this.actor.tile });
    this.wait("notice", () => this.settle());
  }

  private buy() {
    const p = this.actor;
    const tile = this.edition.tiles[p.tile];
    if (!isProperty(tile) || !this.bank.buy(p.seat, p.tile)) return;
    this.note("buy", p.seat, { tile: p.tile, amount: tile.price });
    this.wait("notice", () => this.settle());
  }

  private bail() {
    const p = this.actor;
    const amount = this.edition.rules.bail;
    if (!this.bank.pay(p.seat, amount, "bank")) return;
    p.jail = undefined;
    this.note("bail", p.seat, { amount });
    this.startTurn();
  }

  private pardon() {
    const p = this.actor;
    const used = p.pardons.shift();
    if (!used) return;
    this.#secret![used.deck].bury(used.card);
    p.jail = undefined;
    this.note("pardon", p.seat);
    this.startTurn();
  }

  // ---------- Karten ----------

  private draw(deck: DeckId) {
    const card = this.#secret![deck].draw();
    if (!card) return this.settle();
    this.card = { n: ++this.count, deck, text: cardText(this.edition, card), seat: this.actor.seat };
    this.wait("card", () => this.play(deck, card));
  }

  private play(deck: DeckId, card: Card) {
    const p = this.actor;
    const { effect } = card;
    if (effect.type === "pardon") {
      p.pardons.push({ deck, card });
      this.note("keep", p.seat);
      return this.wait("notice", () => this.settle());
    }
    this.#secret![deck].discard(card);
    switch (effect.type) {
      case "money":
        if (effect.amount < 0) return this.charge(p, -effect.amount, "pot", { kind: "fee" }, () => this.settle());
        this.bank.grant(p.seat, effect.amount);
        this.note("gain", p.seat, { amount: effect.amount });
        return this.wait("notice", () => this.settle());
      case "each":
        return this.share(effect.amount);
      case "move":
        return this.walkTo(effect.to);
      case "steps":
        return this.walk(effect.by);
      case "nearest":
        this.factor = effect.rent;
        return this.walkTo(nextOf(this.edition, effect.kind, p.tile));
      case "repairs": {
        const cost = Object.values(this.bank.deeds)
          .filter((deed) => deed.owner === p.seat)
          .reduce((sum, { level }) => sum + (level === 5 ? effect.hotel : level * effect.house), 0);
        return this.charge(p, cost, "pot", { kind: "fee" }, () => this.settle());
      }
      case "jail":
        return this.arrest();
    }
  }

  // Karte „jeder“: + von allen, − an alle. Wer nicht zahlen kann, ist raus.
  private share(amount: number) {
    const p = this.actor;
    const others = this.alive.filter((other) => other !== p);
    this.note("each", p.seat, { amount });
    for (const other of others) {
      if (amount > 0) {
        if (!this.bank.pay(other.seat, amount, p.seat)) this.ruin(other, p.seat);
      } else if (!this.bank.pay(p.seat, -amount, other.seat)) {
        this.ruin(p, other.seat);
        break;
      }
    }
    this.conclude(() => this.settle());
  }

  // ---------- Zahlen und Ausscheiden ----------

  private charge(p: Player, amount: number, to: Payee, entry: Pick<LogEntry, "kind" | "tile">, then: () => void) {
    if (!amount) return then();
    const { kind, ...rest } = entry;
    if (this.bank.pay(p.seat, amount, to))
      this.note(kind, p.seat, { ...rest, amount, ...(typeof to === "number" && { other: to }) });
    else this.ruin(p, to);
    this.conclude(then);
  }

  private ruin(p: Player, to: Payee) {
    this.bank.liquidate(p.seat, to);
    const heir = this.players.find((other) => other.seat === to);
    if (heir) heir.pardons.push(...p.pardons);
    else for (const { deck, card } of p.pardons) this.#secret![deck].bury(card);
    p.pardons = [];
    p.jail = undefined;
    p.out = ++this.fallen;
    this.note("out", p.seat, heir && { other: heir.seat });
  }

  // Zeigt die Zahlung und geht dann weiter, außer die Partie oder der Zug ist damit vorbei.
  private conclude(then: () => void) {
    if (this.alive.length < 2) return this.finish("last");
    this.wait("notice", this.actor.out === undefined ? then : () => this.nextPlayer());
  }

  // Feld abgewickelt: nach einem Pasch noch einmal würfeln, sonst endet der Zug.
  private settle() {
    if (this.doubles && this.actor.jail === undefined) this.startTurn();
    else this.wait("manage", () => this.nextPlayer());
  }

  private nextPlayer() {
    this.acted.add(this.actor.seat);
    this.doubles = 0;
    // Eine Runde ist vorbei, wenn alle Verbliebenen einmal am Zug waren.
    if (this.alive.every((p) => this.acted.has(p.seat))) {
      if (this.limit && this.round >= this.limit) return this.finish("rounds");
      this.acted.clear();
      this.round++;
    }
    do this.index = (this.index + 1) % this.players.length;
    while (this.actor.out !== undefined);
    this.startTurn();
  }

  private finish(reason: EndReason) {
    this.dispose();
    this.reason = reason;
    this.phase = "finished";
    this.step++;
    this.#then = undefined;
    this.notify();
  }

  // ---------- Ansicht ----------

  view(seat: number): MonopolyView {
    const { live, bank } = this;
    return project(
      {
        id: this.id,
        step: this.step,
        paused: this.paused,
        phase: this.phase,
        mode: this.mode,
        editions: this.editions,
        edition: this.edition,
        assets: this.assets,
        round: this.round,
        rounds: this.limit,
        actor: live ? this.actor.seat : undefined,
        doubles: this.doubles,
        dice: this.dice,
        clock: live ? { left: Math.max(0, this.total - this.elapsed), total: this.total } : undefined,
        seats: this.players.map(({ pardons, ...p }) => ({
          ...p,
          online: this.online(p.seat),
          cash: bank.cash(p.seat),
          pardons: pardons.length,
        })),
        deeds: bank.deeds,
        move: this.move,
        card: this.card,
        log: this.log,
        reason: this.reason,
        can: this.can(seat),
      },
      seat,
    );
  }
}
