// UNO: Zustandsautomat setup → deal → turn → [drawn] → [choose] → settle → turn … → finished (Spec 3.8).
// Jede Phase nennt beim Eintritt, was nach ihrer Frist geschieht; Eingaben kürzen die Frist nur ab. Richtung und Strafe
// ändern sich beim Ablegen, wer als Nächstes dran ist, entscheidet erst das Ende von `settle`. Zwischenwerfen ersetzt
// diese Fortsetzung durch die des Werfers (Spec 3.4).
import { randomUUID } from "node:crypto";
import {
  awayMs,
  chooseMs,
  dealMs,
  drawMs,
  drawnMs,
  effect,
  effectsFor,
  graceMs,
  isColor,
  isMode,
  jumps,
  maxPlayers,
  minPlayers,
  modes,
  nextSeat,
  owedMs,
  pilotMs,
  playable,
  playMs,
  pointsOf,
  ranking,
  rulesFor,
  sortHand,
  stacks,
  swapMs,
  turnMs,
  unplayableMs,
  winMs,
  type AssetManifest,
  type Can,
  type ColorId,
  type HandCard,
  type Mode,
  type Result,
  type UnoEvent,
  type UnoPhase,
  type UnoView,
} from "../../shared/uno.ts";
import { cryptoRng, type Rng } from "../tavern/rng.ts";
import { listAssets } from "./assets.ts";
import { favorite, suggest } from "./auto.ts";
import { Deck } from "./deck.ts";
import { currentEditions, type Edition } from "./editions.ts";
import { project, usableTokens } from "./view.ts";

export type Person = { seat: number; name: string; character: number; bot?: boolean };
export type Carry = { edition: string; mode: Mode; tokens?: ReadonlyMap<number, string> }; // was „Nochmal“ übernimmt
export type Options = {
  rng?: Rng;
  editions?: readonly Edition[];
  assets?: (edition: Edition) => AssetManifest;
};

const tickMs = 100;
const keptEvents = 30;

export class Uno {
  readonly id = randomUUID();
  phase: UnoPhase = "setup";
  step = 0;
  private mode: Mode;
  private readonly editions: readonly Edition[];
  private edition: Edition;
  private assets: AssetManifest;
  private players: (Person & { token?: string; away: number })[] = []; // away: so lange schon getrennt, in Spielzeit
  private picks = new Map<number, string>(); // Figurenwahl vor dem Start: Platz → Figur
  // Hände und Nachziehstapel. Nach außen gehen nur die eigene Hand und Anzahlen.
  #secret?: { hands: Map<number, HandCard[]>; deck: Deck };
  #then?: () => void; // Fortsetzung nach Ablauf der Phase
  private actor?: number;
  private direction: 1 | -1 = 1;
  private penalty = 0; // Karten, die die nächste Person noch zieht
  private level = 0; // Zahl der letzten Ziehkarte, mit weniger wird nicht gekontert
  private skips = 0; // so viele Personen setzen nach dieser Karte aus
  private jumpable = false; // seit dem letzten Ablegen hat niemand gezogen
  private choosing: "color" | "target" = "color";
  private least = playMs; // so lange dauert `settle` mindestens, auch nach einem Ruf
  private drawn?: number; // gerade gezogene Karte, id
  private stuck = 0; // Züge in Folge, in denen es nichts mehr zu ziehen gab
  private owed?: { seat: number; n: number; since: number; open: boolean }; // offener UNO-Ruf, since in Spielzeit
  private readonly called = new Set<number>(); // vorab gerufen, nur für die eigene Person sichtbar
  private readonly safe = new Set<number>(); // hat gerufen und hält eine Karte
  private log: UnoEvent[] = [];
  private count = 0; // fortlaufende Nummer der Ereignisse
  private results?: Result[];
  private reason?: UnoView["reason"];
  private time = 0; // Spielzeit, steht in der Pause
  private total = 0;
  private elapsed = 0; // Spielzeit der laufenden Phase
  private timer?: NodeJS.Timeout;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly push: (seat: number) => void;
  private readonly rng: Rng;
  private readonly assetsOf: (edition: Edition) => AssetManifest;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    push: (seat: number) => void,
    previous?: Carry,
    { rng = cryptoRng, editions = currentEditions(), assets = (edition) => listAssets(edition) }: Options = {},
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.push = push;
    this.rng = rng;
    this.editions = editions;
    this.assetsOf = assets;
    this.mode = previous?.mode ?? modes[0];
    this.edition = editions.find((e) => e.id === previous?.edition) ?? editions[0];
    this.assets = assets(this.edition);
    if (this.edition.id === previous?.edition) this.picks = new Map(previous.tokens);
  }

  carry(): Carry {
    const tokens = new Map(this.picks);
    for (const { seat, token } of this.players) if (token) tokens.set(seat, token);
    return { edition: this.edition.id, mode: this.mode, tokens };
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private get live() {
    return this.phase !== "setup" && this.phase !== "finished";
  }
  // Ohne Fernseher sieht niemand den Tisch: Alle Fristen stehen. Ebenso, wenn von den Menschen am Tisch niemand
  // verbunden ist, sonst spielten Bots und Autopilot allein zu Ende.
  private get paused() {
    if (!this.live) return false;
    const humans = this.players.filter((p) => !p.bot);
    return !this.online(0) || (humans.length > 0 && !humans.some((p) => this.online(p.seat)));
  }
  private get rules() {
    return rulesFor(this.edition, this.mode);
  }
  private get seats() {
    return this.players.map((p) => p.seat);
  }
  private hand(seat: number): HandCard[] {
    return this.#secret?.hands.get(seat) ?? [];
  }
  private get top() {
    const { n, card, color } = this.#secret!.deck.top;
    return { n, card: card.card, color };
  }

  // ---------- Eingaben ----------

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object") return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup" || step !== this.step) return;
      if (a.type === "setup") this.configure(a.edition, a.mode);
      else if (a.type === "begin") this.begin();
      return;
    }
    if (this.phase === "setup") {
      if (a.type === "token" && step === this.step) this.choose(seat, a.token);
      return;
    }
    if (!this.#secret || !this.live || this.paused) return;
    const can = this.can(seat);
    // Diese drei sind über Kartennummer und Handstand abgesichert. Sie gelten auch, wenn gerade die Phase gewechselt hat.
    switch (a.type) {
      case "play": {
        if (a.on !== this.top.n) return; // schon überholt, etwa weil jemand schneller dazwischen war
        const card = a.card as number;
        if (can.play.includes(card)) this.play(seat, card);
        else if (can.jump.includes(card)) this.play(seat, card, true);
        return;
      }
      case "uno":
        if (can.uno) this.call(seat);
        return;
      case "catch":
        if (can.catch && a.seat === this.owed?.seat && a.n === this.owed?.n) this.catch(seat);
        return;
    }
    if (step !== this.step) return;
    if (a.type === "draw" && can.draw !== undefined) this.draw(seat);
    else if (a.type === "keep" && can.keep) this.#then?.();
    else if (a.type === "color" && can.colors && isColor(a.color)) this.chooseColor(a.color);
    else if (a.type === "target" && can.targets?.includes(a.seat as number)) this.target(seat, a.seat as number);
  }

  // Was dieser Platz gerade darf: zugleich Serverprüfung, Knöpfe am Handy und Auswahl der Bots.
  private can(seat: number): Can {
    const can: Can = { play: [], jump: [] };
    const { phase, owed, penalty } = this;
    if (!this.#secret || !this.live || this.paused || !this.seats.includes(seat)) return can;
    const hand = this.hand(seat);
    const asked = seat === this.actor && phase === "turn";
    if (seat === this.actor) {
      if (phase === "turn") {
        // Offene Strafe: nur kontern oder alles nehmen.
        const fits = (c: HandCard) => (penalty ? stacks(this.level, this.edition.cards[c.card]) : playable(this.top, c));
        can.play = hand.filter(fits).map((c) => c.id);
        can.draw = Math.min(penalty || 1, this.#secret.deck.available);
      } else if (phase === "drawn") {
        can.play = hand.filter((c) => c.id === this.drawn && playable(this.top, c)).map((c) => c.id);
        if (can.play.length) can.keep = true;
      } else if (phase === "choose") {
        if (this.choosing === "color") can.colors = true;
        else can.targets = this.seats.filter((other) => other !== seat);
      }
    }
    // Außer der Reihe, auch auf die eigene Karte. Wer regulär dran ist, legt sie einfach.
    if (this.rules.jumpIn && this.jumpable && !asked && (phase === "turn" || phase === "settle"))
      can.jump = hand.filter((c) => jumps(this.top, c)).map((c) => c.id);
    // Vorab rufen darf, wer mit dem nächsten Ablegen bei einer Karte landet.
    const ready = can.play.length || can.jump.length;
    if (owed?.seat === seat || (ready && hand.length === 2 && !this.called.has(seat))) can.uno = true;
    if (owed?.open && owed.seat !== seat) can.catch = true;
    return can;
  }

  // ---------- Vorbereitung ----------

  private configure(edition: unknown, mode: unknown) {
    const next = this.editions.find((e) => e.id === edition);
    if (!next || !isMode(mode)) return;
    if (next !== this.edition) {
      this.assets = this.assetsOf(next);
      this.picks.clear();
    }
    this.edition = next;
    this.mode = mode;
    this.step++;
    this.notify();
  }

  // Figurenwahl am Handy: Wer zuerst tippt, hat sie. Nur wer getrennt ist, verliert sie wieder. `step` bleibt dabei
  // stehen, sonst gingen gleichzeitige Tipps der anderen verloren.
  private choose(seat: number, id: unknown) {
    const { tokens } = this.edition;
    if (tokens === "cast" || tokens.assign === "seat") return;
    const token = usableTokens(this.edition, this.assets).find((one) => one.id === id);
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
    if (tokens.assign === "seat") {
      for (const seat of seats) if (tokens.list[seat - 1]) given.set(seat, tokens.list[seat - 1].id);
      return given;
    }
    const list = usableTokens(this.edition, this.assets);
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
    const players = this.roster().filter((p) => this.online(p.seat)).slice(0, maxPlayers);
    if (players.length < minPlayers) return;
    const tokens = this.handOut(players.map((p) => p.seat));
    this.players = players.map((p) => ({ ...p, token: tokens.get(p.seat), away: 0 }));
    const deck = new Deck(this.rng, this.edition);
    const hands = new Map<number, HandCard[]>(players.map((p) => [p.seat, []]));
    for (let i = 0; i < this.rules.startingHand; i++)
      for (const hand of hands.values()) hand.push(deck.draw(() => undefined)!);
    this.#secret = { hands, deck };
    this.jumpable = true; // auch auf die aufgedeckte Startkarte
    const first = players[this.rng.int(players.length)].seat;
    this.timer = setInterval(() => this.tick(), tickMs);
    this.timer.unref();
    this.enter("deal", dealMs, () => this.turn(first));
  }

  // ---------- Takt ----------

  private enter(phase: UnoPhase, total: number, then?: () => void) {
    this.phase = phase;
    this.step++;
    this.total = total;
    this.elapsed = 0;
    this.#then = then;
    this.notify();
  }

  private tick() {
    // Wer zurück ist, hat sofort selbst wieder das Wort, mit der Restzeit der laufenden Phase. Das gilt auch in der Pause.
    for (const p of this.players) if (this.online(p.seat)) p.away = 0;
    if (!this.live || this.paused) return;
    this.time += tickMs;
    this.elapsed += tickMs;
    for (const p of this.players) if (!this.online(p.seat) && (p.away += tickMs) === awayMs) this.notify();
    const { owed } = this;
    if (owed && !owed.open && this.time - owed.since >= graceMs) {
      owed.open = true;
      this.notify();
    }
    if (this.elapsed >= this.total) this.#then?.();
    else this.cover();
  }

  // Vertritt Getrennte (Spec 3.10): nach `awayMs`, jede Entscheidung `pilotMs` nach Beginn ihrer Phase. Er ruft UNO,
  // wirft aber nie dazwischen und erwischt niemanden.
  private cover() {
    const absent = (seat: number) => this.players.some((p) => p.seat === seat && p.away >= awayMs);
    if (this.owed && absent(this.owed.seat)) return this.call(this.owed.seat);
    const { actor, phase } = this;
    if (phase !== "turn" && phase !== "drawn" && phase !== "choose") return;
    if (actor === undefined || this.elapsed < pilotMs || !absent(actor)) return;
    const action = suggest(this.view(actor));
    if (action) this.act(actor, this.step, action);
  }

  private note(event: Omit<UnoEvent, "n">) {
    this.log.push({ n: ++this.count, ...event });
    if (this.log.length > keptEvents) this.log.shift();
  }

  // ---------- Zug ----------

  private turn(seat: number) {
    this.actor = seat;
    this.drawn = undefined;
    // Wer die Frist verstreichen lässt, zieht und behält.
    this.enter("turn", turnMs, () => this.draw(seat, true));
  }

  // Zieht bis zu `amount` Karten und liefert, was es gab.
  private take(seat: number, amount: number): HandCard[] {
    const { hands, deck } = this.#secret!;
    const got: HandCard[] = [];
    while (got.length < amount) {
      const card = deck.draw(() => this.note({ kind: "shuffle", seat }));
      if (!card) break;
      got.push(card);
    }
    hands.get(seat)!.push(...got);
    if (got.length) this.forget(seat);
    return got;
  }

  // Die Hand hat sich geändert, ohne dass die Person selbst gelegt hat: Ruf und Rufpflicht verfallen.
  private forget(seat: number) {
    this.safe.delete(seat);
    this.called.delete(seat);
    if (this.owed?.seat === seat) this.owed = undefined;
  }

  private draw(seat: number, keep = false) {
    this.owed = undefined; // das Fenster zum Erwischen ist zu
    this.called.delete(seat);
    this.jumpable = false;
    if (this.penalty) {
      // Strafe nehmen statt kontern. Wer zieht, setzt auch aus.
      const from = this.#secret!.deck.top.seat ?? seat;
      const after = nextSeat(this.seats, seat, this.direction, Math.max(1, this.skips));
      return this.punish(seat, from, () => this.turn(after));
    }
    const next = () => {
      this.called.delete(seat);
      this.turn(nextSeat(this.seats, seat, this.direction));
    };
    let taken = 0;
    let last: HandCard | undefined;
    do {
      last = this.take(seat, 1)[0];
      if (last) taken++;
    } while (this.rules.drawUntilPlayable && last && !playable(this.top, last));
    if (!taken) {
      // Nichts mehr zu ziehen. Kann oder will reihum niemand legen, ist die Partie blockiert.
      const open = [...this.#secret!.hands.values()].some((hand) => hand.some((c) => playable(this.top, c)));
      if (++this.stuck >= this.players.length || !open) return this.finish("blocked");
      return this.settle(drawMs(0), next);
    }
    this.stuck = 0;
    this.note({ kind: "draw", seat, amount: taken });
    // Ohne `last` war der Stapel leer, bevor etwas passte.
    if (keep || !last) return this.settle(drawMs(taken), next);
    this.drawn = last.id;
    this.enter("drawn", Math.max(playable(this.top, last) ? drawnMs : unplayableMs, drawMs(taken)), next);
  }

  // Effekte der obersten Karte unter den geltenden Regeln
  private topEffects() {
    return { effects: effectsFor(this.edition.cards[this.#secret!.deck.top.card.card], this.rules) };
  }

  // Ablegen, regulär oder dazwischen. Reihenfolge der Effekte nach Spec 1.3: discardColor → Sieg → reverse → wild →
  // Zielwahl → rotateHands → draw, skip. `draw` und `skip` wirken erst am Ende von `settle`.
  private play(seat: number, id: number, jumped = false) {
    const { hands, deck } = this.#secret!;
    const hand = hands.get(seat)!;
    const card = hand.splice(hand.findIndex((c) => c.id === id), 1)[0];
    this.actor = seat; // nach dem Zwischenwerfen geht es ab hier weiter
    this.owed = undefined;
    this.drawn = undefined;
    this.stuck = 0;
    this.jumpable = true;
    this.least = playMs;
    deck.lay(card, seat);
    this.note({ kind: jumped ? "jump" : "play", seat, card: card.card, color: card.color });
    const effects = this.topEffects();

    if (effect(effects, "discardColor") && card.color) {
      const more = hand.filter((c) => c.color === card.color);
      if (more.length) {
        hands.set(seat, hand.filter((c) => c.color !== card.color));
        deck.bury(more);
        this.note({ kind: "discard", seat, amount: more.length, color: card.color });
      }
    }

    // Gerufen ist vorab oder gar nicht: Ohne Ruf beginnt jetzt die Pflicht.
    const left = this.hand(seat).length;
    this.safe.delete(seat);
    if (left === 1) {
      if (this.called.has(seat)) {
        this.safe.add(seat);
        this.note({ kind: "uno", seat });
      } else this.owed = { seat, n: this.top.n, since: this.time, open: false };
    }
    this.called.delete(seat);

    // Ein noch offenes Aussetzen ersetzt die neue Karte, Strafen addieren sich.
    this.skips = effect(effects, "skip") ? (effect(effects, "skip")!.count ?? 1) : 0;
    const draws = effect(effects, "draw");
    if (draws) {
      this.penalty += draws.amount;
      this.level = draws.amount;
    }

    if (!left) {
      this.jumpable = false;
      this.note({ kind: "win", seat });
      // Eine Ziehkarte wirkt noch, denn die Strafe zählt für die Rangliste.
      return this.settle(this.penalty ? playMs : winMs, () => {
        if (this.penalty) this.punish(nextSeat(this.seats, seat, this.direction), seat, () => this.finish("empty"));
        else this.finish("empty");
      });
    }

    if (effect(effects, "reverse")) {
      // Zu zweit wirkt der Richtungswechsel wie Aussetzen.
      if (this.players.length === 2) this.skips++;
      else this.direction = this.direction === 1 ? -1 : 1;
      this.note({ kind: "reverse", seat });
    }
    if (this.skips && !this.penalty)
      for (let i = 1; i <= this.skips; i++) {
        const other = nextSeat(this.seats, seat, this.direction, i);
        if (other !== seat) this.note({ kind: "skip", seat, other });
      }

    if (effect(effects, "wild")) return this.ask(seat, "color");
    this.aim(seat);
  }

  private ask(seat: number, choosing: "color" | "target") {
    this.choosing = choosing;
    this.enter("choose", chooseMs, () => this.expire(seat));
  }

  // Frist abgelaufen: Farbe bzw. Person wie der Autopilot.
  private expire(seat: number) {
    const action = suggest(this.view(seat));
    if (this.choosing === "color") this.chooseColor(action?.type === "color" ? action.color : favorite(this.hand(seat)));
    else this.target(seat, action?.type === "target" ? action.seat : this.seats.find((other) => other !== seat)!);
  }

  private chooseColor(color: ColorId) {
    const seat = this.actor!;
    this.#secret!.deck.top.color = color;
    this.note({ kind: "color", seat, color });
    this.aim(seat);
  }

  // Braucht die Karte eine Person? Gibt es nur eine, entfällt die Frage.
  private aim(seat: number) {
    const effects = this.topEffects();
    if (!effect(effects, "swapHand") && !effect(effects, "targetDraw")) return this.spin(seat);
    const others = this.seats.filter((other) => other !== seat);
    if (others.length === 1) return this.target(seat, others[0]);
    this.ask(seat, "target");
  }

  private target(seat: number, other: number) {
    const effects = this.topEffects();
    if (effect(effects, "swapHand")) {
      this.swap(seat, other);
      this.least = swapMs;
    }
    const hit = effect(effects, "targetDraw");
    if (hit) {
      const amount = this.take(other, hit.amount).length;
      if (amount) this.note({ kind: "penalty", seat: other, other: seat, amount });
      this.least = Math.max(this.least, drawMs(amount));
    }
    this.spin(seat);
  }

  private swap(a: number, b: number) {
    const { hands } = this.#secret!;
    const mine = hands.get(a)!;
    hands.set(a, hands.get(b)!);
    hands.set(b, mine);
    this.forget(a);
    this.forget(b);
    this.note({ kind: "swap", seat: a, other: b });
  }

  // Alle Hände eine Person weiter in Spielrichtung
  private spin(seat: number) {
    if (effect(this.topEffects(), "rotateHands")) {
      const { hands } = this.#secret!;
      const old = this.seats.map((s) => hands.get(s)!);
      this.seats.forEach((s, i) => hands.set(nextSeat(this.seats, s, this.direction), old[i]));
      this.seats.forEach((s) => this.forget(s));
      this.note({ kind: "rotate", seat });
      this.least = swapMs;
    }
    this.land(seat);
  }

  // Die Karte liegt und ist fertig ausgewählt. Bis zum Ruf bleibt Zeit zum Erwischen, damit schnelle Bots sie nicht nehmen.
  private land(seat: number) {
    const window = this.owed ? owedMs - (this.time - this.owed.since) : 0;
    this.settle(Math.max(this.least, window), () => {
      const steps = 1 + this.skips;
      if (!this.penalty) return this.turn(nextSeat(this.seats, seat, this.direction, steps));
      const victim = nextSeat(this.seats, seat, this.direction);
      // Beim Stapeln darf die nächste Person erst kontern.
      if (this.rules.stacking) return this.turn(victim);
      // Wer zieht, setzt auch aus. Ein `skip` auf derselben Karte zählt diese Person mit.
      this.punish(victim, seat, () => this.turn(nextSeat(this.seats, seat, this.direction, Math.max(2, steps))));
    });
  }

  private settle(total: number, then: () => void) {
    this.enter("settle", total, then);
  }

  // `victim` zieht die ganze offene Strafe.
  private punish(victim: number, from: number, then: () => void) {
    const amount = this.take(victim, this.penalty).length;
    this.penalty = 0;
    this.level = 0;
    this.jumpable = false;
    this.stuck = 0;
    this.least = drawMs(amount);
    if (amount) this.note({ kind: "penalty", seat: victim, other: from, amount });
    this.settle(this.least, then);
  }

  // ---------- UNO ----------

  private call(seat: number) {
    if (this.owed?.seat !== seat) {
      // Vorab gerufen: Das sieht bis zum Ablegen nur das eigene Handy.
      this.called.add(seat);
      return this.push(seat);
    }
    this.owed = undefined;
    this.safe.add(seat);
    this.note({ kind: "uno", seat });
    // Mit dem Ruf entfällt die zusätzliche Wartezeit.
    if (this.phase === "settle") this.total = Math.min(this.total, Math.max(this.elapsed, this.least));
    this.notify();
  }

  private catch(by: number) {
    const { seat } = this.owed!;
    this.owed = undefined;
    const amount = this.take(seat, this.rules.unoPenalty).length;
    this.note({ kind: "caught", seat, other: by, amount });
    // Die Strafkarten sollen am Fernseher noch ankommen.
    if (this.phase === "settle") this.total = this.elapsed + drawMs(amount);
    this.notify();
  }

  private finish(reason: "empty" | "blocked") {
    this.owed = undefined;
    this.penalty = 0;
    this.level = 0;
    this.jumpable = false;
    this.actor = undefined;
    this.reason = reason;
    this.results = ranking(
      this.seats.map((seat) => ({ seat, cards: this.hand(seat).length, points: pointsOf(this.edition, this.hand(seat)) })),
    );
    this.dispose();
    this.enter("finished", 0);
  }

  // ---------- Ansicht ----------

  view(seat: number): UnoView {
    const { edition, owed, live } = this;
    const deck = this.#secret?.deck;
    return project(
      {
        id: this.id,
        step: this.step,
        paused: this.paused,
        phase: this.phase,
        mode: this.mode,
        editions: this.editions,
        edition,
        rules: this.rules,
        assets: this.assets,
        picks: this.picks,
        seats: this.players.map((p) => {
          const online = this.online(p.seat);
          return {
            seat: p.seat,
            name: p.name,
            character: p.character,
            token: p.token,
            online,
            auto: live && !online && p.away >= awayMs ? (true as const) : undefined,
            handCount: this.hand(p.seat).length,
            uno: this.safe.has(p.seat) || undefined,
          };
        }),
        actor: this.actor,
        direction: this.direction,
        color: deck?.top.color,
        penalty: this.penalty,
        choosing: this.choosing,
        discard: (deck?.discard ?? []).slice(-5).map(({ n, card, color, seat: from }) => ({ n, card: card.card, color, seat: from })),
        pileCount: deck?.size ?? 0,
        owed: owed && { seat: owed.seat, n: owed.n, open: owed.open },
        clock: live ? { left: Math.max(0, this.total - this.elapsed), total: this.total } : undefined,
        log: this.log,
        results: this.results,
        reason: this.reason,
        own: {
          hand: sortHand(edition, this.hand(seat)),
          drawn: this.phase === "drawn" && seat === this.actor ? this.drawn : undefined,
          called: this.called.has(seat),
          can: this.can(seat),
        },
      },
      seat,
    );
  }
}
