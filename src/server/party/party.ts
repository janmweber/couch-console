// Ebbe & Flut: Zustandsautomat setup → round → turn → roll → move … → field → nächster Zug, nach jeder Runde bei Bedarf
// tide, am Ende finished (Spec 3.3). Einzige Stelle, die Münzen, Perlen und Positionen ändert.
import { randomUUID } from "node:crypto";
import {
  askMs,
  bankCoins,
  barrelMax,
  distance,
  fieldCoins,
  fieldMs,
  fieldOf,
  hopMs,
  idleMs,
  isBridge,
  isSand,
  maxPlayers,
  minPlayers,
  nextOf,
  pearlMs,
  pearlPrice,
  pearlSpots,
  rollMs,
  roundMs,
  roundOptions,
  shoreOf,
  startCoins,
  startNode,
  startToll,
  tideMs,
  tideRounds,
  turnMs,
  type PartyAsk,
  type PartyEffect,
  type PartyNode,
  type PartyPhase,
  type PartyRounds,
  type PartyTide,
  type PartyView,
} from "../../shared/party.ts";
import { cryptoRng, shuffle, type Rng } from "../tavern/rng.ts";
import { suggest } from "./auto.ts";

type Person = { seat: number; name: string; character: number };
type Player = Person & { at: PartyNode; coins: number; pearls: number; idle: number }; // idle: verpasste Fristen in Folge
export type PartyCarry = { rounds: PartyRounds; seats: number[] };

const tickMs = 50;

export class Party {
  readonly id = randomUUID();
  phase: PartyPhase = "setup";
  step = 0;
  rounds: PartyRounds;
  private picked: number[];
  private players: Player[] = []; // fest ab „Los geht’s“
  private order: number[] = [];
  private turn = 0; // Index in `order`
  private round = 0;
  private tide: PartyTide = "ebb";
  private tideLeft = tideRounds;
  private toll = startToll;
  private pearl?: PartyNode;
  private roll?: number;
  private left = 0;
  private walk?: { seat: number; path: PartyNode[] };
  private asking?: "path" | "pearl";
  private effect?: PartyEffect;
  private elapsed = 0; // Spielzeit der laufenden Phase in ms, in ganzen Ticks
  private ticked = 0; // performance.now(), zu dem der letzte Tick fällig war
  private timer?: NodeJS.Timeout;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: PartyCarry,
    rng: Rng = cryptoRng,
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.rng = rng;
    this.rounds = previous?.rounds ?? 10;
    const there = this.there();
    const kept = previous?.seats.filter((seat) => there.includes(seat)) ?? [];
    this.picked = kept.length >= minPlayers ? kept : there.slice(0, maxPlayers);
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  // Für die Revanche: gleiche Rundenzahl, gleiche Plätze.
  carry(): PartyCarry {
    return { rounds: this.rounds, seats: this.players.length ? this.players.map((p) => p.seat) : [...this.picked] };
  }

  // „Nochmal“ überspringt das Setup nur, wenn genau die Leute von eben da sind. Sonst wählt der Host.
  again({ seats }: PartyCarry) {
    const there = this.there();
    if (there.length === seats.length && there.every((seat) => seats.includes(seat))) this.begin();
  }

  private there() {
    return this.roster()
      .map((p) => p.seat)
      .filter((seat) => this.online(seat));
  }

  private get paused() {
    return this.phase !== "setup" && this.phase !== "finished" && !this.online(0);
  }

  private get active() {
    return this.players.find((p) => p.seat === this.order[this.turn])!;
  }

  // Wer am Zug ist, solange eine Eingabe offen ist.
  private get waiting() {
    return this.phase === "turn" || this.phase === "ask" ? this.active : undefined;
  }

  // Dauer der laufenden Phase. Ohne Eintrag läuft keine Frist.
  private get limit(): number {
    switch (this.phase) {
      case "round":
        return roundMs;
      case "turn":
        return this.active.idle >= 2 ? idleMs : turnMs;
      case "ask":
        return this.active.idle >= 2 ? idleMs : askMs;
      case "roll":
        return rollMs;
      case "move":
        return this.walk!.path.length * hopMs;
      case "pearl":
        return pearlMs;
      case "field":
        return fieldMs;
      case "tide":
        return tideMs;
      default:
        return Infinity;
    }
  }

  // Spielzeit der Phase, genauer als der Takt: Danach richten sich die Bewegungen am Fernseher.
  private now() {
    if (!this.timer || this.paused) return this.elapsed;
    return this.elapsed + Math.min(tickMs, Math.max(0, performance.now() - this.ticked));
  }

  // Einziger Eingang. `seat` kommt aus der Sitzung, alles andere ist ungeprüft.
  act(seat: number, step: unknown, action: unknown) {
    if (!action || typeof action !== "object" || step !== this.step || this.paused) return;
    const a = action as Record<string, unknown>;
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "begin") this.begin();
      else if (a.type === "setup") this.configure(a);
      return;
    }
    if (this.waiting?.seat === seat && this.move(a)) this.active.idle = 0;
  }

  private configure({ rounds, seats }: Record<string, unknown>) {
    const known = this.roster().map((p) => p.seat);
    if (rounds !== undefined && !roundOptions.includes(rounds as PartyRounds)) return;
    if (
      seats !== undefined &&
      !(
        Array.isArray(seats) &&
        seats.length <= maxPlayers &&
        new Set(seats).size === seats.length &&
        seats.every((seat) => known.includes(seat))
      )
    )
      return;
    if (rounds !== undefined) this.rounds = rounds as PartyRounds;
    if (seats !== undefined) this.picked = known.filter((seat) => (seats as number[]).includes(seat));
    this.notify();
  }

  private begin() {
    const cast = this.roster().filter((p) => this.picked.includes(p.seat) && this.online(p.seat));
    if (cast.length < minPlayers) return;
    this.players = cast.map(({ seat, name, character }) => ({
      seat,
      name,
      character,
      at: startNode,
      coins: startCoins,
      pearls: 0,
      idle: 0,
    }));
    this.order = shuffle(
      this.rng,
      cast.map((p) => p.seat),
    );
    // Der Platz direkt hinter dem Start wäre für die Ersten geschenkt.
    this.pearl = this.pick(pearlSpots.slice(1));
    this.startTimer();
    this.startRound();
  }

  private pick<T>(list: readonly T[]) {
    return list[this.rng.int(list.length)];
  }

  // Verspätete Intervalle holen bis zu 5 Ticks nach.
  private startTimer() {
    this.ticked = performance.now();
    this.timer = setInterval(() => {
      const now = performance.now();
      for (let n = 0; n < 5 && this.timer && now - this.ticked >= tickMs; n++) {
        this.ticked += tickMs;
        this.tick();
      }
      if (now - this.ticked >= tickMs) this.ticked = now;
    }, tickMs);
    this.timer.unref();
  }

  private tick() {
    if (this.paused) return;
    this.elapsed += tickMs;
    if (this.elapsed >= this.limit) this.expire();
  }

  private enter(phase: PartyPhase) {
    this.phase = phase;
    this.elapsed = 0;
    this.step++;
    this.notify();
  }

  private expire() {
    switch (this.phase) {
      case "round":
        this.turn = 0;
        return this.startTurn();
      case "turn":
      case "ask": {
        // Niemand hält die Runde auf: Nach der Frist entscheidet dieselbe Regel wie beim Bot.
        const player = this.active;
        player.idle++;
        this.move(suggest(this.view(player.seat)) as Record<string, unknown>);
        return;
      }
      case "roll":
        return this.proceed();
      case "move":
        return this.arrive();
      case "pearl":
        return this.proceed();
      case "field":
        this.turn++;
        return this.turn < this.order.length ? this.startTurn() : this.endRound();
      case "tide":
        return this.startRound();
    }
  }

  private startRound() {
    this.round++;
    this.roll = this.effect = undefined;
    this.enter("round");
  }

  private startTurn() {
    this.roll = this.effect = undefined;
    this.left = 0;
    this.enter("turn");
  }

  // Eingabe der aktiven Person. Meldet, ob sie gegolten hat.
  private move(a: Record<string, unknown>): boolean {
    if (this.phase === "turn") {
      if (a.type !== "roll") return false;
      this.roll = this.left = 1 + this.rng.int(barrelMax);
      this.enter("roll");
      return true;
    }
    if (this.asking === "path") {
      if (a.type !== "path" || !nextOf(this.active.at, this.tide).includes(a.to as PartyNode)) return false;
      this.go(a.to as PartyNode);
      return true;
    }
    if (a.type !== "pearl" || typeof a.buy !== "boolean") return false;
    if (a.buy) this.buyPearl();
    else this.proceed();
    return true;
  }

  // Weiter, solange Schritte übrig sind: laufen, an einer Abzweigung fragen oder landen.
  private proceed() {
    this.asking = undefined;
    if (!this.left) return this.land();
    const ways = nextOf(this.active.at, this.tide);
    if (ways.length === 1) return this.go(ways[0]);
    this.asking = "path";
    this.enter("ask");
  }

  // Läuft in einem Stück bis zum nächsten Halt: Abzweigung, Muschelbank, bezahlbare Perle oder letzter Schritt.
  private go(first: PartyNode) {
    const player = this.active;
    const path = [first];
    this.left--;
    while (this.left && !this.stops(path.at(-1)!)) {
      path.push(nextOf(path.at(-1)!, this.tide)[0]);
      this.left--;
    }
    this.asking = undefined;
    // Eine Brücke betritt man nur direkt an der Abzweigung, der Zoll ist also immer mit dem ersten Schritt fällig.
    // Wer zu wenig hat, zahlt, was da ist.
    this.effect = undefined;
    if (isBridge(first)) {
      const amount = Math.min(this.toll, player.coins);
      player.coins -= amount;
      this.effect = { kind: "toll", seat: player.seat, amount };
    }
    this.walk = { seat: player.seat, path };
    this.enter("move");
  }

  private stops(id: PartyNode) {
    return (
      nextOf(id, this.tide).length > 1 ||
      fieldOf(id).kind === "bank" ||
      (id === this.pearl && this.active.coins >= pearlPrice)
    );
  }

  private arrive() {
    const player = this.active;
    player.at = this.walk!.path.at(-1)!;
    this.walk = undefined;
    if (fieldOf(player.at).kind === "bank") {
      player.coins += bankCoins;
      this.effect = { kind: "coins", seat: player.seat, amount: bankCoins };
    }
    if (player.at !== this.pearl || player.coins < pearlPrice) return this.proceed();
    this.asking = "pearl";
    this.enter("ask");
  }

  private buyPearl() {
    const player = this.active;
    const from = this.pearl!;
    player.coins -= pearlPrice;
    player.pearls++;
    this.pearl = this.pick(pearlSpots.filter((spot) => spot !== from));
    this.asking = undefined;
    this.effect = { kind: "pearl", seat: player.seat, from, to: this.pearl };
    this.enter("pearl");
  }

  // Ereignis, Shop, Klau-Stand und Duell zählen bis M2 wie Blau. Die Muschelbank hat schon beim Ankommen gezahlt.
  private land() {
    const player = this.active;
    const { kind } = fieldOf(player.at);
    if (kind !== "bank") {
      const amount = kind === "red" ? -Math.min(fieldCoins, player.coins) : fieldCoins;
      player.coins += amount;
      this.effect = { kind: "coins", seat: player.seat, amount };
    }
    this.enter("field");
  }

  private endRound() {
    if (this.round >= this.rounds) {
      this.roll = this.effect = undefined;
      this.dispose();
      return this.enter("finished");
    }
    if (--this.tideLeft) return this.startRound();
    this.turnTide();
  }

  private turnTide() {
    this.tide = this.tide === "ebb" ? "flood" : "ebb";
    this.tideLeft = tideRounds;
    const washed: { seat: number; from: PartyNode; to: PartyNode }[] = [];
    if (this.tide === "flood")
      for (const p of this.players) {
        if (!isSand(p.at)) continue;
        const from = p.at;
        p.at = shoreOf(from);
        washed.push({ seat: p.seat, from, to: p.at });
      }
    this.roll = undefined;
    this.effect = { kind: "tide", washed };
    this.enter("tide");
  }

  private ask(): PartyAsk {
    if (this.phase === "turn") return { kind: "roll" };
    if (this.asking === "pearl") return { kind: "pearl" };
    return {
      kind: "path",
      options: nextOf(this.active.at, this.tide).map((to) => ({
        to,
        toll: isBridge(to) ? this.toll : undefined,
        distance: 1 + distance(to, this.pearl!, this.tide),
      })),
    };
  }

  // Einzige Stelle für Ansichten. Persönlich ist nur `me`.
  view(seat: number): PartyView {
    const { phase, players, waiting } = this;
    const setup = phase === "setup";
    const plays = players.some((p) => p.seat === seat);
    const running = !setup && phase !== "finished";
    const view: PartyView = {
      id: this.id,
      step: this.step,
      phase,
      role: seat === 0 ? "tv" : plays ? "pad" : "watch",
      rounds: this.rounds,
      round: this.round,
      tide: this.tide,
      tideLeft: this.tideLeft,
      toll: this.toll,
      pearl: this.pearl,
      seats: players.map(({ seat, name, character, at, coins, pearls }) => ({
        seat,
        name,
        character,
        online: this.online(seat),
        at,
        coins,
        pearls,
      })),
      order: [...this.order],
      active: running && phase !== "round" && phase !== "tide" ? this.active.seat : undefined,
      asking: phase === "ask" ? this.asking : undefined,
      roll: this.roll,
      left: running ? this.left : undefined,
      walk: this.walk && { seat: this.walk.seat, path: [...this.walk.path] },
      effect: this.effect,
      clock: waiting && { left: Math.max(0, this.limit - this.elapsed), total: this.limit },
      elapsed: Math.round(this.now()),
      paused: this.paused || undefined,
    };
    if (setup) view.picked = [...this.picked];
    if (setup && seat === 0)
      view.candidates = this.roster().map((p) => ({ ...p, online: this.online(p.seat) }));
    if (plays) view.me = { ask: waiting?.seat === seat ? this.ask() : undefined };
    return view;
  }
}
