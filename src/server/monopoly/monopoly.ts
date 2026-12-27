// Monopoly: Zustandsautomat setup → intro (Turbo) → turn → rolling → moving → card | notice | buy | auction | debt
// → turn (Pasch) | manage → … → finished, dazu trade aus turn, manage und debt (Spec 5.9).
// Jede Phase nennt beim Eintritt, was nach ihrer Frist geschieht; Eingaben kürzen die Frist nur ab.
import { randomUUID } from "node:crypto";
import {
  awayMs,
  bidMs,
  boardSize,
  buildBlock,
  family,
  houseCost,
  houseRefund,
  isProperty,
  jailMs,
  jailTile,
  jailTries,
  maxOffers,
  maxPlayers,
  minPlayers,
  modes,
  mortgageBlock,
  mortgageOf,
  nextRelief,
  ownedBy,
  phaseMs,
  pilotMs,
  raisable,
  redeemBlock,
  redeemCost,
  rentOf,
  sellBlock,
  tradeProblem,
  walkMs,
  type AssetManifest,
  type Auction,
  type Bundle,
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
  type Trade,
} from "../../shared/monopoly.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { listAssets } from "./assets.ts";
import { Bank, type Payee } from "./bank.ts";
import { cardText, Deck, nextOf } from "./cards.ts";
import { currentEditions, type Edition } from "./editions.ts";
import { project } from "./view.ts";

export type Person = { seat: number; name: string; character: number; bot?: boolean };
type Pardon = { deck: DeckId; card: Card };
type Player = Person & {
  token?: string;
  tile: number;
  pardons: Pardon[];
  jail?: number;
  out?: number;
  away: number; // so lange schon getrennt, in Spielzeit
  idle: number; // so lange wartet das Spiel schon auf den Autopiloten
};
type Timed = keyof typeof phaseMs;
type Claim = { seat: number; to: Payee; amount: number; kind: LogEntry["kind"]; tile?: number }; // offene Schuld
type Paused = { phase: MonopolyPhase; total: number; elapsed: number; then?: () => void }; // Phase, die ein Handel unterbricht

const nothing = (): Can => ({ build: [], sell: [], mortgage: [], redeem: [] });
// Phasen, in denen Bauen und Ablösen erlaubt sind. Solange Würfel, Figur oder Karte unterwegs sind, ruht der Besitz.
const spending: ReadonlySet<MonopolyPhase> = new Set(["turn", "buy", "manage", "notice"]);
// Hier darf man nur Geld beschaffen: Rückbau und Hypothek.
const raising: ReadonlySet<MonopolyPhase> = new Set([...spending, "auction", "trade", "debt"]);

const whole = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
function bundleOf(value: unknown): Bundle | undefined {
  if (!value || typeof value !== "object") return;
  const { tiles, cash, pardons } = value as Record<string, unknown>;
  if (!Array.isArray(tiles) || tiles.length > boardSize || !tiles.every((i) => whole(i) && i < boardSize)) return;
  if (!whole(cash) || !whole(pardons)) return;
  return { tiles: [...(tiles as number[])], cash, pardons };
}

// Was eine Revanche übernimmt. `seats` hat zuletzt gespielt: Wer zusah, kommt zuerst dran.
export type Carry = { edition: string; mode: MonopolyMode; seats: number[]; tokens?: ReadonlyMap<number, string> };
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
  private readonly picks = new Map<number, string>(); // Platz → gewählte Figur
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
  private notice?: LogEntry;
  private auction?: Omit<Auction, "active" | "passed"> & { joined: number[]; passed: Set<number> };
  private trade?: Trade;
  private held?: Paused; // kehrt nach dem Handel zurück
  private offers = 0; // Angebote in diesem Zug
  private claims: Claim[] = []; // Schulden der Reihe nach
  #after?: () => void; // geht weiter, wenn alle Schulden geklärt sind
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
    if (this.edition.id === previous?.edition) this.picks = new Map(previous.tokens);
    this.bank = new Bank(this.edition, []);
  }

  carry(): Carry {
    const tokens = new Map(this.picks);
    for (const { seat, token } of this.players) if (token) tokens.set(seat, token);
    return { edition: this.edition.id, mode: this.mode, seats: this.players.map((p) => p.seat), tokens };
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private get live() {
    return this.phase !== "setup" && this.phase !== "finished";
  }
  // Ohne Fernseher sieht niemand das Brett: Alle Fristen stehen. Ebenso, wenn von den Menschen, die noch im Spiel sind,
  // niemand verbunden ist, sonst spielten Bots und Autopilot allein zu Ende.
  private get paused() {
    if (!this.live) return false;
    const humans = this.alive.filter((p) => !p.bot);
    return !this.online(0) || (humans.length > 0 && !humans.some((p) => this.online(p.seat)));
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
    const can = this.can(seat);
    // Diese Aktionen nennen Nummer oder Zielzustand selbst. Sie gelten auch, wenn gleichzeitig die Phase gewechselt hat.
    switch (a.type) {
      case "bid":
        return a.n === this.auction?.n && can.bids ? this.bid(seat, a.to) : undefined;
      case "pass":
        return a.n === this.auction?.n && can.pass ? this.pass(seat) : undefined;
      case "answer":
        return a.n === this.trade?.n && can.answer ? this.answer(a.accept === true) : undefined;
      case "withdraw":
        return a.n === this.trade?.n && can.withdraw ? this.closeTrade("withdraw") : undefined;
      case "build":
      case "sell":
      case "mortgage":
      case "redeem":
        return whole(a.tile) && can[a.type].includes(a.tile) ? this.manage(seat, a.type, a.tile, a.to) : undefined;
    }
    if (step !== this.step) return;
    if (a.type === "token") return this.choose(seat, a.token);
    if (a.type === "roll" && can.roll) this.roll();
    else if (a.type === "bail" && can.bail) this.bail();
    else if (a.type === "pardon" && can.pardon) this.pardon();
    else if (a.type === "buy" && can.buy) this.buy();
    else if (a.type === "decline" && can.decline) this.#then?.();
    else if (a.type === "next" && can.next) this.#then?.();
    else if (a.type === "end" && can.end) this.#then?.();
    else if (a.type === "pay" && can.pay) this.repay();
    else if (a.type === "bankrupt" && can.bankrupt) this.giveUp();
    else if (a.type === "offer" && can.partners) this.offer(seat, a, can.partners);
  }

  // Was dieser Platz gerade darf: zugleich Serverprüfung, Knöpfe am Handy und Auswahl der Bots.
  private can(seat: number): Can {
    const can = nothing();
    const p = this.players.find((one) => one.seat === seat);
    if (!p || p.out !== undefined || this.paused || !this.live) return can;
    const { phase, bank, edition } = this;
    const cash = bank.cash(seat);

    const locked = this.trade ? [...this.trade.give.tiles, ...this.trade.get.tiles] : [];
    const mine = ownedBy(bank.deeds, seat).filter((i) => !locked.includes(i));
    if (raising.has(phase)) {
      can.sell = mine.filter((i) => !sellBlock(edition, bank.deeds, seat, i));
      can.mortgage = mine.filter((i) => !mortgageBlock(edition, bank.deeds, seat, i));
    }
    if (spending.has(phase) && !this.claims.some((claim) => claim.seat === seat)) {
      can.build = mine.filter((i) => !buildBlock(edition, bank.deeds, seat, cash, i));
      can.redeem = mine.filter((i) => !redeemBlock(edition, bank.deeds, seat, cash, i));
    }

    const { auction, trade } = this;
    if (phase === "auction" && auction) {
      if (auction.leader === seat || !this.contends(seat)) return can;
      can.bids = edition.rules.bidSteps.map((by) => auction.price + by).filter((to) => to <= cash);
      can.pass = true;
      return can;
    }
    if (phase === "trade" && trade) {
      if (trade.to === seat) can.answer = true;
      if (trade.from === seat) can.withdraw = true;
      return can;
    }
    if (phase === "debt") {
      const [claim] = this.claims;
      if (claim?.seat !== seat) return can;
      if (cash >= claim.amount) can.pay = true;
      can.bankrupt = true;
      this.allowTrade(can, seat);
      return can;
    }
    if (p !== this.actor) return can;
    if (phase === "buy") {
      const tile = edition.tiles[p.tile];
      if (isProperty(tile) && cash >= tile.price) can.buy = true; // wer inzwischen baut, hat es vielleicht nicht mehr
      can.decline = true;
    } else if (phase === "card") can.next = true;
    else if (phase === "manage") {
      can.end = true;
      this.allowTrade(can, seat);
    } else if (phase === "turn") {
      can.roll = true;
      if (p.jail !== undefined && cash >= edition.rules.bail) can.bail = true;
      if (p.jail !== undefined && p.pardons.length) can.pardon = true;
      this.allowTrade(can, seat);
    }
    return can;
  }

  // Wer getrennt ist, könnte nicht antworten und hielte nur alle auf.
  private allowTrade(can: Can, seat: number) {
    if (this.offers >= maxOffers) return;
    const partners = this.alive.filter((p) => p.seat !== seat && this.online(p.seat)).map((p) => p.seat);
    if (partners.length) can.partners = partners;
  }

  private configure({ edition: id, mode }: Record<string, unknown>) {
    const edition = this.editions.find((e) => e.id === id);
    if (!edition || !modes.includes(mode as MonopolyMode)) return;
    if (edition !== this.edition) {
      this.assets = this.assetsOf(edition);
      this.picks.clear();
    }
    this.edition = edition;
    this.mode = mode as MonopolyMode;
    this.notify();
  }

  // Figurenwahl am Handy: Wer zuerst tippt, hat sie. Nur wer getrennt ist, verliert sie wieder.
  private choose(seat: number, id: unknown) {
    const { tokens } = this.edition;
    if (this.phase !== "setup" || tokens === "cast" || tokens.assign === "seat") return;
    const token = tokens.list.find((one) => one.id === id);
    if (!token || this.picks.get(seat) === token.id) return;
    if (token.type !== "cast") {
      const holder = [...this.picks].find(([, picked]) => picked === token.id)?.[0];
      if (holder !== undefined && this.online(holder)) return;
      if (holder !== undefined) this.picks.delete(holder);
    }
    this.picks.set(seat, token.id);
    this.notify();
  }

  // Wer welche Figur bekommt: erst die eigene Wahl, dann die nächste freie der Liste. Ohne Eintrag bleibt die eigene Figur.
  private handOut(seats: readonly number[]): Map<number, string> {
    const { tokens } = this.edition;
    const given = new Map<number, string>();
    if (tokens === "cast") return given;
    const { list, assign } = tokens;
    if (assign === "seat") {
      for (const seat of seats) if (list[seat - 1]) given.set(seat, list[seat - 1].id);
      return given;
    }
    const taken = new Set<string>();
    for (const chosen of [true, false])
      for (const seat of seats) {
        if (given.has(seat)) continue;
        const token = list.find((t) => (t.type === "cast" || !taken.has(t.id)) && (!chosen || t.id === this.picks.get(seat)));
        if (!token) continue;
        given.set(seat, token.id);
        taken.add(token.id);
      }
    return given;
  }

  private begin() {
    const ready = this.roster().filter((p) => this.online(p.seat));
    if (ready.length < minPlayers) return;
    // Höchstens sechs spielen mit; wer bei der letzten Partie nur zusah, hat Vorrang.
    const waited = (p: Person) => this.watched.length > 0 && !this.watched.includes(p.seat);
    const cast = [...ready.filter(waited), ...ready.filter((p) => !waited(p))].slice(0, maxPlayers);
    cast.sort((a, b) => a.seat - b.seat);
    const tokens = this.handOut(cast.map((p) => p.seat));
    this.players = cast.map(({ seat, name, character, bot }) => ({
      seat,
      name,
      character,
      bot,
      token: tokens.get(seat),
      tile: 0,
      pardons: [],
      away: 0,
      idle: 0,
    }));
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
    if (this.mode === "turbo" && this.deal()) this.wait("intro", () => this.startTurn());
    else this.startTurn();
  }

  // Turbo: Straßen verschenken, abwechselnd aus der billigeren und der teureren Hälfte. Keine Gruppe wird dabei komplett.
  private deal(): boolean {
    const { tiles, rules } = this.edition;
    const price = (index: number) => {
      const tile = tiles[index];
      return isProperty(tile) ? tile.price : 0;
    };
    const streets = tiles.flatMap((tile, i) => (tile.type === "street" ? [i] : [])).sort((a, b) => price(a) - price(b));
    const middle = Math.ceil(streets.length / 2);
    const halves = [streets.slice(0, middle), streets.slice(middle)];
    let dealt = false;
    for (let n = 0; n < rules.turboStartingProperties; n++)
      for (const { seat } of this.players) {
        const fits = (index: number) =>
          !this.bank.deeds[index] && family(this.edition, index).some((i) => i !== index && this.bank.deeds[i]?.owner !== seat);
        const wanted = halves[n % 2].filter(fits);
        const pool = wanted.length ? wanted : streets.filter(fits);
        if (pool.length) dealt = this.bank.buy(seat, pool[this.rng.int(pool.length)], 0) || dealt;
      }
    return dealt;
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
    if (phase === "notice") this.notice = this.log.at(-1);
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
    for (const p of this.alive) this.cover(p);
  }

  // Vertritt Getrennte: die erste Entscheidung nach `awayMs`, jede weitere nach `pilotMs`. Wer zurückkehrt, hat sofort
  // selbst wieder das Wort, mit der Restzeit der laufenden Phase.
  private cover(p: Player) {
    if (this.online(p.seat)) p.away = p.idle = 0;
    else if (this.live) {
      p.away += tickMs;
      if (p.away === awayMs) this.notify();
      const can = this.can(p.seat);
      const asked = can.pass || can.answer || can.bankrupt || can.roll || can.decline || can.next || can.end;
      p.idle = asked ? p.idle + tickMs : 0;
      if (p.away < awayMs || p.idle < pilotMs) return;
      p.idle = 0;
      // Er gibt nie freiwillig Geld aus: passen, Schulden tilgen, sonst dasselbe wie beim Ablauf der Frist.
      if (can.pass) this.pass(p.seat);
      else if (!can.bankrupt) this.#then?.();
      else if (this.relieve()) this.notify();
    }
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

  // Abgelehnt oder zu wenig Geld: Das Feld kommt sofort unter den Hammer, sofern jemand bieten kann.
  private decline(kind: "decline" | "short") {
    const { seat, tile } = this.actor;
    this.note(kind, seat, { tile });
    const joined = this.alive.map((p) => p.seat).filter((s) => this.bank.cash(s) >= this.edition.rules.bidSteps[0]);
    if (!joined.length) {
      this.note("unsold", seat, { tile });
      return this.wait("notice", () => this.settle());
    }
    this.auction = { n: ++this.count, tile, price: 0, joined, passed: new Set() };
    this.wait("auction", () => this.hammer());
  }

  // ---------- Auktion ----------

  // Kann noch mitgehen: nicht gepasst und mit Rückbau oder Hypotheken flüssig genug für das nächste Gebot.
  private contends(seat: number): boolean {
    const { auction, bank, edition } = this;
    if (!auction?.joined.includes(seat) || auction.passed.has(seat)) return false;
    if (auction.leader === seat) return true;
    return bank.cash(seat) + raisable(edition, bank.deeds, seat) >= auction.price + edition.rules.bidSteps[0];
  }

  private bid(seat: number, to: unknown) {
    const auction = this.auction!;
    // Der Zielbetrag entscheidet: Von zwei gleichzeitigen gleichen Geboten zählt nur das erste.
    if (!whole(to) || to < auction.price + this.edition.rules.bidSteps[0] || to > this.bank.cash(seat)) return;
    auction.price = to;
    auction.leader = seat;
    this.total = bidMs;
    this.elapsed = 0;
    this.closeAuction();
  }

  private pass(seat: number) {
    this.auction!.passed.add(seat);
    this.closeAuction();
  }

  private closeAuction() {
    const { joined, leader } = this.auction!;
    if (joined.some((seat) => seat !== leader && this.contends(seat))) this.notify();
    else this.hammer();
  }

  private hammer() {
    const { tile, price, leader } = this.auction!;
    this.auction = undefined;
    if (leader !== undefined && this.bank.buy(leader, tile, price)) this.note("won", leader, { tile, amount: price });
    else this.note("unsold", this.actor.seat, { tile });
    this.wait("notice", () => this.settle());
  }

  // ---------- Bauen und Hypotheken ----------

  // Ändert die laufende Phase nicht, auch ihre Uhr läuft weiter.
  private manage(seat: number, type: "build" | "sell" | "mortgage" | "redeem", tile: number, to: unknown) {
    const { bank, edition } = this;
    if (type === "build" || type === "sell") {
      if (!whole(to) || !bank[type](seat, tile, to)) return;
      const amount = type === "build" ? houseCost(edition, tile) : houseRefund(edition, tile);
      this.note(type, seat, { tile, amount, level: to });
    } else {
      if (!bank[type](seat, tile)) return;
      this.note(type, seat, { tile, amount: type === "mortgage" ? mortgageOf(edition, tile) : redeemCost(edition, tile) });
    }
    this.notify();
  }

  // ---------- Handel ----------

  private side(seat: number) {
    const p = this.players.find((one) => one.seat === seat);
    return p && { seat, cash: this.bank.cash(seat), pardons: p.pardons.length, out: p.out };
  }
  private problemOf({ from, to, give, get }: Omit<Trade, "n">) {
    const indebted = this.claims.some((claim) => claim.seat === from);
    return tradeProblem(this.edition, this.bank.deeds, this.side(from), this.side(to), give, get, indebted);
  }

  private offer(from: number, a: Record<string, unknown>, partners: number[]) {
    const { to } = a;
    const give = bundleOf(a.give);
    const get = bundleOf(a.get);
    if (!whole(to) || !partners.includes(to) || !give || !get || this.problemOf({ from, to, give, get })) return;
    this.offers++;
    this.held = { phase: this.phase, total: this.total, elapsed: this.elapsed, then: this.#then };
    this.trade = { n: ++this.count, from, to, give, get };
    this.wait("trade", () => this.closeTrade("refuse"));
  }

  private answer(accept: boolean) {
    const trade = this.trade!;
    if (!accept) return this.closeTrade("refuse");
    // Seit dem Angebot kann sich etwas geändert haben.
    if (this.problemOf(trade)) return this.closeTrade("void");
    const { from, to, give, get } = trade;
    this.bank.swap(from, to, give, get);
    const [a, b] = [from, to].map((seat) => this.players.find((p) => p.seat === seat)!);
    const given = a.pardons.splice(0, give.pardons);
    const got = b.pardons.splice(0, get.pardons);
    a.pardons.push(...got);
    b.pardons.push(...given);
    this.closeTrade("trade");
  }

  // Zeigt den Ausgang und kehrt dann mit der alten Restzeit in die unterbrochene Phase zurück.
  private closeTrade(kind: "trade" | "refuse" | "withdraw" | "void") {
    const { from, to } = this.trade!;
    const held = this.held!;
    this.trade = this.held = undefined;
    this.note(kind, from, { other: to });
    this.wait("notice", () => {
      this.phase = held.phase;
      this.step++;
      this.total = held.total;
      this.elapsed = held.elapsed;
      this.#then = held.then;
      this.notify();
    });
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

  // Karte „jeder“: + von allen, − an alle. Was jemand nicht zahlen kann, wird zur Schuld.
  private share(amount: number) {
    const { seat } = this.actor;
    this.note("each", seat, { amount });
    for (const { seat: other } of this.alive) {
      if (other === seat) continue;
      const [from, to] = amount > 0 ? [other, seat] : [seat, other];
      const sum = Math.abs(amount);
      if (!this.bank.pay(from, sum, to)) this.claims.push({ seat: from, to, amount: sum, kind: "fee" });
    }
    this.wait("notice", () => this.collect(() => this.settle()));
  }

  // ---------- Zahlen und Ausscheiden ----------

  private charge(p: Player, amount: number, to: Payee, entry: Pick<LogEntry, "kind" | "tile">, then: () => void) {
    if (!amount) return then();
    this.claims.push({ seat: p.seat, to, amount, ...entry });
    this.collect(then);
  }

  // Arbeitet alle Forderungen der Reihe nach ab. Reicht das Geld, wird sofort gebucht, sonst beginnt `debt`.
  private collect(then: () => void) {
    if (this.alive.length < 2) return this.finish("last");
    if (!this.claims.length) return this.actor.out === undefined ? then() : this.nextPlayer();
    this.#after = then;
    if (this.settled()) return this.wait("notice", () => this.collect(then));
    this.offers = 0;
    this.wait("debt", () => this.force());
  }

  // Bucht die vorderste Forderung, wenn das Bargeld reicht.
  private settled(): boolean {
    const { seat, to, amount, kind, tile } = this.claims[0];
    if (!this.bank.pay(seat, amount, to)) return false;
    this.claims.shift();
    this.note(kind, seat, { amount, ...(tile !== undefined && { tile }), ...(typeof to === "number" && { other: to }) });
    return true;
  }

  private repay() {
    if (this.settled()) this.wait("notice", () => this.collect(this.#after!));
  }

  private giveUp() {
    const { seat, to } = this.claims[0];
    this.ruin(this.players.find((p) => p.seat === seat)!, to);
    if (this.alive.length < 2) return this.finish("last");
    this.wait("notice", () => this.collect(this.#after!));
  }

  // Zeit abgelaufen: Notverkauf in einem Zug.
  private force() {
    while (this.relieve());
  }

  // Ein Schritt aus den Schulden: begleichen, sonst etwas zu Geld machen, sonst Bankrott. `true`, solange welche bleiben.
  private relieve(): boolean {
    const { bank, edition } = this;
    const { seat, amount } = this.claims[0];
    const cash = bank.cash(seat);
    const relief =
      cash < amount && cash + raisable(edition, bank.deeds, seat) >= amount ? nextRelief(edition, bank.deeds, seat) : undefined;
    if (relief) {
      const { type, tile } = relief;
      if (type === "sell" ? bank.sell(seat, tile, relief.to) : bank.mortgage(seat, tile)) {
        this.note(type, seat, { tile, amount: relief.amount, ...(type === "sell" && { level: relief.to }) });
        return true;
      }
    }
    if (cash >= amount) this.repay();
    else this.giveUp();
    return false;
  }

  private ruin(p: Player, to: Payee) {
    this.bank.liquidate(p.seat, to);
    // Alle weiteren Forderungen an diese Person und von ihr verfallen.
    this.claims = this.claims.filter((claim) => claim.seat !== p.seat && claim.to !== p.seat);
    const heir = this.players.find((other) => other.seat === to);
    if (heir) heir.pardons.push(...p.pardons);
    else for (const { deck, card } of p.pardons) this.#secret![deck].bury(card);
    p.pardons = [];
    p.jail = undefined;
    p.out = ++this.fallen;
    this.note("out", p.seat, heir && { other: heir.seat });
  }

  // Feld abgewickelt: nach einem Pasch noch einmal würfeln, sonst endet der Zug.
  private settle() {
    if (this.doubles && this.actor.jail === undefined) this.startTurn();
    else this.wait("manage", () => this.nextPlayer());
  }

  private nextPlayer() {
    this.acted.add(this.actor.seat);
    this.doubles = 0;
    this.offers = 0;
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
    this.auction = this.trade = this.held = undefined; // offene Auktionen und Angebote verfallen
    this.#then = this.#after = undefined;
    this.notify();
  }

  // ---------- Ansicht ----------

  view(seat: number): MonopolyView {
    const { live, bank, auction } = this;
    const [claim] = this.claims;
    const owed = new Map<number, number>();
    for (const { seat: debtor, amount } of this.claims) owed.set(debtor, (owed.get(debtor) ?? 0) + amount);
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
        picks: this.picks,
        round: this.round,
        rounds: this.limit,
        actor: live ? this.actor.seat : undefined,
        doubles: this.doubles,
        dice: this.dice,
        clock: live ? { left: Math.max(0, this.total - this.elapsed), total: this.total } : undefined,
        seats: this.players.map(({ seat, name, character, token, tile, pardons, jail, out, away }) => {
          const online = this.online(seat);
          const auto = live && !online && out === undefined && away >= awayMs ? (true as const) : undefined;
          return { seat, name, character, token, online, auto, tile, cash: bank.cash(seat), pardons: pardons.length, jail, out };
        }),
        deeds: bank.deeds,
        move: this.move,
        card: this.card,
        notice: this.notice,
        auction: auction && {
          n: auction.n,
          tile: auction.tile,
          price: auction.price,
          leader: auction.leader,
          active: auction.joined.filter((s) => this.contends(s)),
          passed: [...auction.passed],
        },
        trade: this.trade,
        debt: claim && { ...claim, to: typeof claim.to === "number" ? claim.to : undefined },
        owed,
        log: this.log,
        reason: this.reason,
        can: this.can(seat),
      },
      seat,
    );
  }
}
