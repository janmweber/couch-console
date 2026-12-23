import { randomUUID } from "node:crypto";
import { forfeitAfterMs } from "../../shared/tavern/timing.ts";
import {
  clockSettings,
  isPlayable,
  type ClockSetting,
  type DiceVariant,
  deckCards,
  fullDeckOn,
  liesOn,
  tableLimit,
  type TavernPhase,
  type TavernSetup,
  type TavernView,
} from "../../shared/tavern/types.ts";
import type { RevolverVariant } from "../../shared/tavern/deck.ts";
import { DeckGame } from "./deck.ts";
import { DiceGame } from "./dice.ts";
import { LiesGame } from "./lies.ts";
import { PokerGame } from "./poker.ts";
import { Director } from "./director.ts";
import { cryptoRng, type Rng } from "./rng.ts";

type Candidate = { seat: number; name: string; character: number };

// Fassade für lobby.ts: Vorphase (Modus, Variante, Tisch) und danach die laufende Partie.
export class Tavern {
  readonly id = randomUUID();
  setup: TavernSetup;
  readonly candidates: Candidate[];
  private game?: DeckGame | LiesGame | DiceGame | PokerGame;
  private readonly director: Director;
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private presence?: NodeJS.Timeout;
  private readonly offlineSince = new Map<number, number>();

  constructor(
    players: Candidate[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: TavernSetup,
    rng: Rng = cryptoRng,
  ) {
    this.candidates = players.map(({ seat, name, character }) => ({
      seat,
      name,
      character,
    }));
    this.notify = notify;
    this.online = online;
    this.rng = rng;
    this.director = new Director(notify);
    const mode = previous?.mode ?? "deck";
    const variant = previous?.variant ?? "basic";
    // Standard bleibt das klassische 20er-Deck; eine Revanche übernimmt die Wahl.
    const cards = deckCards({ mode, variant, cards: previous?.cards });
    const limit = tableLimit({ mode, variant, cards });
    const kept =
      previous?.seats.filter((s) => this.candidates.some((c) => c.seat === s)).slice(0, limit.max) ?? [];
    this.setup = {
      mode,
      variant,
      clock: previous?.clock ?? 30,
      seats: kept.length >= limit.min ? kept : this.candidates.slice(0, limit.max).map((c) => c.seat),
      cards,
      jokers: fullDeckOn({ mode, variant, cards }) && !!previous?.jokers,
    };
  }

  get phase(): TavernPhase {
    return this.game?.phase ?? "setup";
  }
  get turn() {
    return this.game?.turn ?? 0;
  }
  get paused() {
    return this.director.paused;
  }

  // Einziger Eingang für Aktionen. `seat` kommt aus der Sitzung, alles andere ist untrusted.
  act(seat: number, turn: unknown, action: unknown) {
    if (!action || typeof action !== "object" || turn !== this.turn) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase === "setup") {
        if (a.type === "setup") this.configure(a.setup);
        else if (a.type === "begin") this.begin();
      } else if (a.type === "forfeit") this.forfeit(a.seat);
      return;
    }
    const game = this.game;
    if (!game || this.director.paused || !game.order.includes(seat)) return;
    if (game instanceof PokerGame) {
      if (a.type === "check" || a.type === "call" || a.type === "raise" || a.type === "allin") game.move(seat, a.type);
      else if (a.type === "fold") game.fold(seat);
      else if (a.type === "coward") game.coward(seat);
      else if (a.type === "swap") game.swap(seat, a.card);
      else if (a.type === "trigger") game.trigger(seat);
      return;
    }
    if (a.type === "liar") game.liar(seat);
    else if (game instanceof DeckGame) {
      if (a.type === "play") game.play(seat, a.cards);
      else if (a.type === "trigger") game.trigger(seat);
      else if (a.type === "aim") game.aim(seat, a.target);
    } else if (game instanceof LiesGame) {
      if (a.type === "play") game.play(seat, a.cards, a.rank);
    } else if (a.type === "bid") game.bidAction(seat, a);
    else if (a.type === "spotOn") game.spotOn(seat);
  }

  private configure(input: unknown) {
    if (!input || typeof input !== "object") return;
    const s = input as Record<string, unknown>;
    const seats = s.seats;
    if (
      !isPlayable(s.mode, s.variant) ||
      !clockSettings.includes(s.clock as ClockSetting) ||
      (s.cards !== undefined && s.cards !== "classic" && s.cards !== "full") ||
      (s.jokers !== undefined && typeof s.jokers !== "boolean") ||
      !Array.isArray(seats) ||
      new Set(seats).size !== seats.length ||
      !seats.every((x) => this.candidates.some((c) => c.seat === x))
    )
      return;
    const mode = s.mode as TavernSetup["mode"];
    const variant = s.variant as TavernSetup["variant"];
    // Eine Deckwahl gibt es nur im klassischen Kartenbluff und beim Lügen; sonst fällt die Wahl auf den Standard zurück.
    const cards = deckCards({ mode, variant, cards: s.cards as TavernSetup["cards"] });
    // Zu viele Gäste (etwa beim Zurückschalten auf Klassisch): die ersten Plätze bleiben, der Rest schaut zu.
    const max = tableLimit({ mode, variant, cards }).max;
    this.setup = {
      mode,
      variant,
      clock: s.clock as ClockSetting,
      seats: this.candidates
        .map((c) => c.seat)
        .filter((x) => seats.includes(x))
        .slice(0, max),
      cards,
      jokers: fullDeckOn({ mode, variant, cards }) && s.jokers === true,
    };
    this.notify();
  }

  private begin() {
    const seats = this.setup.seats;
    const limit = tableLimit(this.setup);
    if (seats.length < limit.min || seats.length > limit.max || !seats.every((s) => this.online(s)))
      return;
    const players = this.candidates.filter((c) => seats.includes(c.seat));
    const options = {
      director: this.director,
      notify: this.notify,
      online: this.online,
      rng: this.rng,
      clockMs: this.setup.clock * 1000,
    };
    this.game =
      this.setup.mode === "poker"
        ? new PokerGame(players, options)
        : this.setup.mode === "dice"
        ? new DiceGame(players, { ...options, variant: this.setup.variant as DiceVariant })
        : liesOn(this.setup)
        ? new LiesGame(players, { ...options, cards: this.setup.cards })
        : new DeckGame(players, {
            ...options,
            variant: this.setup.variant as RevolverVariant,
            cards: this.setup.cards,
            jokers: this.setup.jokers,
          });
    this.presence = setInterval(() => this.tick(), 500);
    this.presence.unref();
    this.game.begin();
  }

  // Vorzeitiges Ende durch den Host: Anwesenheitstakt und Zeitleiste anhalten.
  dispose() {
    clearInterval(this.presence);
    this.director.cancel();
  }

  private tick() {
    const game = this.game;
    if (!game) return;
    if (game.phase === "finished") {
      clearInterval(this.presence);
      return;
    }
    const now = Date.now();
    for (const seat of game.order) {
      if (this.online(seat)) this.offlineSince.delete(seat);
      else if (!this.offlineSince.has(seat)) this.offlineSince.set(seat, now);
    }
    // Ohne Fernseher sieht niemand das Geschehen: dann pausiert die Kneipe.
    if (!this.online(0) && !this.director.paused) {
      this.director.pause();
      this.notify();
    } else if (this.online(0) && this.director.paused) {
      this.director.resume();
      this.notify();
    }
    if (!this.director.paused) game.presence();
  }

  private forfeit(seat: unknown) {
    const game = this.game;
    if (!game || typeof seat !== "number" || this.online(seat)) return;
    const since = this.offlineSince.get(seat);
    if (since === undefined || Date.now() - since < forfeitAfterMs) return;
    if (game.forfeit(seat) && game.phase === "finished")
      clearInterval(this.presence);
  }

  // Darf der Host diesen Spieler aufgeben lassen? (Für das Host-Menü.)
  private forfeitable(seat: number) {
    const since = this.offlineSince.get(seat);
    return (
      !this.online(seat) &&
      since !== undefined &&
      Date.now() - since >= forfeitAfterMs &&
      (this.phase === "turn" || this.phase === "trigger" || this.phase === "aim") &&
      !!this.game?.sit(seat)?.alive
    );
  }

  view(seat: number): TavernView {
    const game = this.game;
    const table = this.setup.seats;
    const base: TavernView = {
      id: this.id,
      mode: this.setup.mode,
      variant: this.setup.variant,
      phase: this.phase,
      round: game?.round ?? 0,
      turn: this.turn,
      paused: this.director.paused,
      seats: game
        ? game.seats(this.online)
        : this.candidates
            .filter((c) => table.includes(c.seat))
            .map((c) => ({
              ...c,
              online: this.online(c.seat),
              alive: true,
              pulls: 0,
              cards: 0,
            })),
      actors: game ? [...game.actors] : [],
      clock: this.director.clockView(),
      autopilot: game?.autopilot,
      beat: this.director.beatView(),
      deck: game instanceof DeckGame || game instanceof LiesGame ? game.table() : undefined,
      dice: game instanceof DiceGame ? game.table() : undefined,
      poker: game instanceof PokerGame ? game.table() : undefined,
      winner: game?.winner,
    };
    if (!game)
      base.setup = {
        ...this.setup,
        seats: [...table],
        candidates: this.candidates.map((c) => ({
          ...c,
          online: this.online(c.seat),
        })),
      };
    if (seat === 0) {
      base.forfeitable = game
        ? game.order.filter((s) => this.forfeitable(s))
        : [];
      return base;
    }
    const seated = table.includes(seat);
    base.me = {
      seat,
      spectator: !seated,
      hand: seated && (game instanceof DeckGame || game instanceof LiesGame || game instanceof PokerGame) ? game.hand(seat) : undefined,
      dice: seated && game instanceof DiceGame ? game.diceOf(seat) : undefined,
      legal: seated && game && !this.director.paused ? game.legal(seat) : {},
      aim: seated && game instanceof DeckGame ? game.aimOf(seat) : undefined,
    };
    return base;
  }
}
