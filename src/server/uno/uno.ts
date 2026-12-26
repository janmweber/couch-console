// UNO: Zustandsautomat setup → deal → turn → [drawn] → [choose] → settle → turn … → finished (Spec 3.8).
// Jede Phase nennt beim Eintritt, was nach ihrer Frist geschieht; Eingaben kürzen die Frist nur ab. Richtung und Strafe
// ändern sich beim Ablegen, wer als Nächstes dran ist, entscheidet erst das Ende von `settle`.
import { randomUUID } from "node:crypto";
import {
  chooseMs,
  dealMs,
  drawMs,
  drawnMs,
  effect,
  graceMs,
  isColor,
  isMode,
  maxPlayers,
  minPlayers,
  modes,
  nextSeat,
  owedMs,
  playable,
  playMs,
  pointsOf,
  ranking,
  rulesFor,
  sortHand,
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
import { favorite } from "./auto.ts";
import { Deck } from "./deck.ts";
import { currentEditions, type Edition } from "./editions.ts";
import { project } from "./view.ts";

export type Person = { seat: number; name: string; character: number };
export type Carry = { edition: string; mode: Mode }; // was „Nochmal“ übernimmt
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
  private players: Person[] = [];
  // Hände und Nachziehstapel. Nach außen gehen nur die eigene Hand und Anzahlen.
  #secret?: { hands: Map<number, HandCard[]>; deck: Deck };
  #then?: () => void; // Fortsetzung nach Ablauf der Phase
  private actor?: number;
  private direction: 1 | -1 = 1;
  private penalty = 0; // Karten, die die nächste Person noch zieht
  private skips = 0; // so viele Personen setzen nach dieser Karte aus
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
  }

  carry(): Carry {
    return { edition: this.edition.id, mode: this.mode };
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private get live() {
    return this.phase !== "setup" && this.phase !== "finished";
  }
  // Ohne Fernseher sieht niemand den Tisch: Alle Fristen stehen.
  private get paused() {
    return this.live && !this.online(0);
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
    if (!this.#secret || !this.live || this.paused) return;
    const can = this.can(seat);
    // Diese drei sind über Kartennummer und Handstand abgesichert. Sie gelten auch, wenn gerade die Phase gewechselt hat.
    switch (a.type) {
      case "play":
        if (a.on === this.top.n && can.play.includes(a.card as number)) this.play(seat, a.card as number);
        return;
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
    else if (a.type === "color" && can.colors && isColor(a.color)) this.choose(a.color);
  }

  // Was dieser Platz gerade darf: zugleich Serverprüfung, Knöpfe am Handy und Auswahl der Bots.
  private can(seat: number): Can {
    const can: Can = { play: [] };
    const { phase, owed } = this;
    if (!this.#secret || !this.live || this.paused || !this.seats.includes(seat)) return can;
    const hand = this.hand(seat);
    if (seat === this.actor) {
      if (phase === "turn") {
        can.play = hand.filter((c) => playable(this.top, c)).map((c) => c.id);
        can.draw = Math.min(1, this.#secret.deck.available);
      } else if (phase === "drawn") {
        can.play = hand.filter((c) => c.id === this.drawn && playable(this.top, c)).map((c) => c.id);
        if (can.play.length) can.keep = true;
      } else if (phase === "choose") can.colors = true;
    }
    // Vorab rufen darf, wer mit dem nächsten Ablegen bei einer Karte landet.
    if (owed?.seat === seat || (can.play.length && hand.length === 2 && !this.called.has(seat))) can.uno = true;
    if (owed?.open && owed.seat !== seat) can.catch = true;
    return can;
  }

  // ---------- Vorbereitung ----------

  private configure(edition: unknown, mode: unknown) {
    const next = this.editions.find((e) => e.id === edition);
    if (!next || !isMode(mode)) return;
    if (next !== this.edition) this.assets = this.assetsOf(next);
    this.edition = next;
    this.mode = mode;
    this.step++;
    this.notify();
  }

  private begin() {
    const players = this.roster().filter((p) => this.online(p.seat)).slice(0, maxPlayers);
    if (players.length < minPlayers) return;
    this.players = players;
    const deck = new Deck(this.rng, this.edition);
    const hands = new Map<number, HandCard[]>(players.map((p) => [p.seat, []]));
    for (let i = 0; i < this.rules.startingHand; i++)
      for (const hand of hands.values()) hand.push(deck.draw(() => undefined)!);
    this.#secret = { hands, deck };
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
    if (!this.live || this.paused) return;
    this.time += tickMs;
    this.elapsed += tickMs;
    const { owed } = this;
    if (owed && !owed.open && this.time - owed.since >= graceMs) {
      owed.open = true;
      this.notify();
    }
    if (this.elapsed >= this.total) this.#then?.();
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
    if (got.length) this.safe.delete(seat);
    return got;
  }

  private draw(seat: number, keep = false) {
    this.owed = undefined; // das Fenster zum Erwischen ist zu
    this.called.delete(seat);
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

  private play(seat: number, id: number) {
    const { hands, deck } = this.#secret!;
    const hand = hands.get(seat)!;
    const card = hand.splice(hand.findIndex((c) => c.id === id), 1)[0];
    const def = this.edition.cards[card.card];
    this.owed = undefined;
    this.drawn = undefined;
    this.stuck = 0;
    deck.lay(card, seat);
    this.note({ kind: "play", seat, card: card.card, color: card.color });

    // Gerufen ist vorab oder gar nicht: Ohne Ruf beginnt jetzt die Pflicht.
    this.safe.delete(seat);
    if (hand.length === 1) {
      if (this.called.has(seat)) {
        this.safe.add(seat);
        this.note({ kind: "uno", seat });
      } else this.owed = { seat, n: this.top.n, since: this.time, open: false };
    }
    this.called.delete(seat);

    this.skips = effect(def, "skip") ? (effect(def, "skip")!.count ?? 1) : 0;
    if (effect(def, "reverse")) {
      // Zu zweit wirkt der Richtungswechsel wie Aussetzen.
      if (this.players.length === 2) this.skips++;
      else this.direction = this.direction === 1 ? -1 : 1;
      this.note({ kind: "reverse", seat });
    }
    this.penalty = effect(def, "draw")?.amount ?? 0;
    if (this.skips && !this.penalty)
      for (let i = 1; i <= this.skips; i++) {
        const other = nextSeat(this.seats, seat, this.direction, i);
        if (other !== seat) this.note({ kind: "skip", seat, other });
      }

    if (!hand.length) {
      this.note({ kind: "win", seat });
      // Eine Ziehkarte wirkt noch, denn die Strafe zählt für die Rangliste.
      return this.settle(this.penalty ? playMs : winMs, () => {
        if (this.penalty) this.punish(seat, () => this.finish("empty"));
        else this.finish("empty");
      });
    }
    if (effect(def, "wild")) return this.enter("choose", chooseMs, () => this.choose(favorite(this.hand(seat))));
    this.land(seat);
  }

  private choose(color: ColorId) {
    const seat = this.actor!;
    this.#secret!.deck.top.color = color;
    this.note({ kind: "color", seat, color });
    this.land(seat);
  }

  // Die Karte liegt und ist fertig ausgewählt. Bis zum Ruf bleibt Zeit zum Erwischen, damit schnelle Bots sie nicht nehmen.
  private land(seat: number) {
    const window = this.owed ? owedMs - (this.time - this.owed.since) : 0;
    this.settle(Math.max(playMs, window), () => {
      const steps = 1 + this.skips;
      if (this.penalty)
        // Wer zieht, setzt auch aus. Ein `skip` auf derselben Karte zählt diese Person mit.
        return this.punish(seat, () => this.turn(nextSeat(this.seats, seat, this.direction, Math.max(2, steps))));
      this.turn(nextSeat(this.seats, seat, this.direction, steps));
    });
  }

  private settle(total: number, then: () => void) {
    this.enter("settle", total, then);
  }

  // Die nächste Person zieht die offene Strafe.
  private punish(from: number, then: () => void) {
    const victim = nextSeat(this.seats, from, this.direction);
    const amount = this.take(victim, this.penalty).length;
    this.penalty = 0;
    if (amount) this.note({ kind: "penalty", seat: victim, other: from, amount });
    this.settle(drawMs(amount), then);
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
    if (this.phase === "settle") this.total = Math.min(this.total, Math.max(this.elapsed, playMs));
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
        seats: this.players.map((p) => ({
          seat: p.seat,
          name: p.name,
          character: p.character,
          online: this.online(p.seat),
          handCount: this.hand(p.seat).length,
          uno: this.safe.has(p.seat) || undefined,
        })),
        actor: this.actor,
        direction: this.direction,
        color: deck?.top.color,
        penalty: this.penalty,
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
