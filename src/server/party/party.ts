// Ebbe & Flut: Zustandsautomat setup → round → turn → roll → move … → field → nächster Zug, nach jeder Runde bei Bedarf
// shift, am Ende finished (Spec 3.3). Einzige Stelle, die Münzen, Perlen und Positionen ändert. Alles, was nur ein Brett
// betrifft, kommt über `BoardRules` aus boards/.
import { randomUUID } from "node:crypto";
import {
  askMs,
  bankCoins,
  barrelMax,
  boardIds,
  boards,
  distance,
  fieldCoins,
  fieldMs,
  fieldOf,
  flyMs,
  hopMs,
  idleMs,
  investMs,
  maxPlayers,
  minPlayers,
  nextOf,
  pearlMs,
  rollMs,
  roundMs,
  roundOptions,
  shiftMs,
  startCoins,
  towerMs,
  turnMs,
  type BoardId,
  type PartyAsk,
  type PartyEffect,
  type PartyMove,
  type PartyNode,
  type PartyPhase,
  type PartyRounds,
  type PartyView,
} from "../../shared/party.ts";
import { stakeSteps, stakeUnit, towerSpots } from "../../shared/partyBoards/harbor.ts";
import { cryptoRng, shuffle, type Rng } from "../tavern/rng.ts";
import { suggest } from "./auto.ts";
import { createRules, type BoardRules } from "./boards/rules.ts";

type Person = { seat: number; name: string; character: number };
// directPearls: gekauft oder gewonnen. Perlen aus Türmen stehen nie hier, sie folgen immer dem Besitz (`board.towers`).
type Player = Person & { at: PartyNode; coins: number; directPearls: number; idle: number }; // idle: verpasste Fristen in Folge
export type PartyCarry = { board?: BoardId; rounds: PartyRounds; seats: number[] };

const tickMs = 50;

export class Party {
  readonly id = randomUUID();
  phase: PartyPhase = "setup";
  step = 0;
  boardId: BoardId;
  rounds: PartyRounds;
  private board: BoardRules;
  private picked: number[];
  private players: Player[] = []; // fest ab „Los geht’s“
  private order: number[] = [];
  private turn = 0; // Index in `order`
  private round = 0;
  private roll?: number;
  private left = 0;
  private walk?: { seat: number; path: PartyNode[] };
  private asking?: "path" | "pearl" | "tower";
  private effect?: PartyEffect;
  private midRound = false; // Der laufende Brettwechsel kam durch ein Ereignis, danach ist die nächste Person dran.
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
    this.boardId = previous?.board ?? "island";
    this.board = createRules[this.boardId](rng);
    this.rounds = previous?.rounds ?? 10;
    const there = this.there();
    const kept = previous?.seats.filter((seat) => there.includes(seat)) ?? [];
    this.picked = kept.length >= minPlayers ? kept : there.slice(0, maxPlayers);
  }

  dispose() {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  // Für die Revanche: gleiches Brett, gleiche Rundenzahl, gleiche Plätze.
  carry(): PartyCarry {
    const seats = this.players.length ? this.players.map((p) => p.seat) : [...this.picked];
    return { board: this.boardId, rounds: this.rounds, seats };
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
        return this.active.idle >= 2 ? idleMs : this.asking === "tower" ? investMs : askMs;
      case "roll":
        return rollMs;
      case "move":
        return this.walk!.path.length * hopMs;
      case "pearl":
        return pearlMs;
      case "tower":
        return towerMs;
      case "fly":
        return flyMs;
      case "field":
        return fieldMs;
      case "shift":
        return shiftMs;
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

  private configure({ board, rounds, seats }: Record<string, unknown>) {
    const known = this.roster().map((p) => p.seat);
    if (board !== undefined && !boardIds.includes(board as BoardId)) return;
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
    if (board !== undefined && board !== this.boardId) {
      this.boardId = board as BoardId;
      this.board = createRules[this.boardId](this.rng);
    }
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
      at: boards[this.boardId].start,
      coins: startCoins,
      directPearls: 0,
      idle: 0,
    }));
    this.order = shuffle(
      this.rng,
      cast.map((p) => p.seat),
    );
    this.startTimer();
    this.startRound();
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
      case "tower":
        return this.proceed();
      case "fly":
      case "field":
        return this.nextTurn();
      case "shift":
        return this.midRound ? this.nextTurn() : this.startRound();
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

  private nextTurn() {
    this.turn++;
    if (this.turn < this.order.length) this.startTurn();
    else this.endRound();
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
      if (a.type !== "path" || !this.ways(this.active.at).includes(a.to as PartyNode)) return false;
      this.go(a.to as PartyNode);
      return true;
    }
    if (this.asking === "tower") {
      if (a.type !== "invest" || (a.amount !== 0 && !this.stakes().includes(a.amount as number))) return false;
      if (a.amount) this.invest(a.amount as number);
      else this.proceed();
      return true;
    }
    if (a.type !== "pearl" || typeof a.buy !== "boolean") return false;
    if (a.buy) this.buyPearl();
    else this.proceed();
    return true;
  }

  private ways(id: PartyNode) {
    return nextOf(this.board.state(), id);
  }

  // Weiter, solange Schritte übrig sind: laufen, an einer Abzweigung fragen oder landen. Am Gipfel endet der Weg immer.
  private proceed() {
    this.asking = undefined;
    const ways = this.ways(this.active.at);
    if (!ways.length) return this.flyHome();
    if (!this.left) return this.land();
    if (ways.length === 1) return this.go(ways[0]);
    this.asking = "path";
    this.enter("ask");
  }

  // Läuft in einem Stück bis zum nächsten Halt: Abzweigung, Gipfel, Muschelbank, bezahlbare Perle, Turm oder letzter Schritt.
  private go(first: PartyNode) {
    const player = this.active;
    const path = [first];
    this.left--;
    while (this.left && !this.stops(path.at(-1)!)) {
      path.push(this.ways(path.at(-1)!)[0]);
      this.left--;
    }
    this.asking = undefined;
    // Eine Brücke betritt man nur direkt an der Abzweigung, der Zoll ist also immer mit dem ersten Schritt fällig.
    // Wer zu wenig hat, zahlt, was da ist.
    this.effect = undefined;
    const toll = this.board.toll(first);
    if (toll) {
      const amount = Math.min(toll, player.coins);
      player.coins -= amount;
      this.effect = { kind: "toll", seat: player.seat, amount };
    }
    this.walk = { seat: player.seat, path };
    this.enter("move");
  }

  private stops(id: PartyNode) {
    return (
      this.ways(id).length !== 1 ||
      fieldOf(this.boardId, id).kind === "bank" ||
      this.sells(id) ||
      this.offers(id)
    );
  }
  // Wer sich nichts leisten kann, läuft ohne Halt vorbei.
  private sells(id: PartyNode) {
    return id === this.board.pearl && this.active.coins >= this.board.price;
  }
  private offers(id: PartyNode) {
    return !!this.board.towers?.at(id) && this.active.coins >= stakeUnit;
  }
  private stakes(): number[] {
    return stakeSteps.filter((amount) => amount <= this.active.coins);
  }

  private arrive() {
    const player = this.active;
    player.at = this.walk!.path.at(-1)!;
    this.walk = undefined;
    if (fieldOf(this.boardId, player.at).kind === "bank") {
      player.coins += bankCoins;
      this.effect = { kind: "coins", seat: player.seat, amount: bankCoins };
    }
    if (!this.sells(player.at) && !this.offers(player.at)) return this.proceed();
    this.asking = this.sells(player.at) ? "pearl" : "tower";
    this.enter("ask");
  }

  // Zahlt in den Turm am Feld ein. Besitz, Stufe und Perlen ergeben sich daraus sofort für alle.
  private invest(amount: number) {
    const player = this.active;
    const towers = this.board.towers!,
      tower = towers.at(player.at)!;
    player.coins -= amount;
    const { before, after } = towers.invest(player.seat, tower, amount);
    const taken = before.owner !== after.owner;
    this.asking = undefined;
    this.effect = { kind: "tower", seat: player.seat, tower, amount, was: before.level, level: after.level, taken, from: taken ? before.owner : undefined };
    this.enter("tower");
  }

  private buyPearl() {
    const player = this.active;
    const from = this.board.pearl!;
    player.coins -= this.board.price;
    player.directPearls++;
    this.board.sold();
    this.asking = undefined;
    this.effect = { kind: "pearl", seat: player.seat, from, to: this.board.pearl! };
    this.enter("pearl");
  }

  // Vom Gipfel geht es immer zurück zum Start, mit oder ohne Perle. Restschritte verfallen.
  private flyHome() {
    const player = this.active;
    const from = player.at;
    const bought = this.effect?.kind === "pearl";
    player.at = boards[this.boardId].start;
    this.left = 0;
    this.effect = { kind: "fly", seat: player.seat, from, to: player.at, bought };
    this.enter("fly");
  }

  // Shop, Klau-Stand und Duell zählen bis M2 wie Blau, Turm-Felder und Ereignisse ohne eigene Brett-Regel ebenso. Die
  // Muschelbank hat schon beim Ankommen gezahlt.
  private land() {
    const player = this.active;
    const { kind } = fieldOf(this.boardId, player.at);
    const event = kind === "event" ? this.board.event(player.at) : undefined;
    if (event === "shift") return this.shift(true);
    if (event === "price") {
      this.effect = { kind: "price", seat: player.seat };
      return this.enter("field");
    }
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
    if (this.board.roundOver()) this.shift(false);
    else this.startRound();
  }

  // Gezeitenwechsel oder Vulkan-Grollen. Zielfelder lösen nichts aus.
  private shift(midRound: boolean) {
    const { kind, push } = this.board.shift!(midRound);
    const moved: PartyMove[] = [];
    for (const p of this.players) {
      const to = push(p.at);
      if (!to) continue;
      moved.push({ seat: p.seat, from: p.at, to });
      p.at = to;
    }
    this.midRound = midRound;
    this.roll = undefined;
    this.effect = { kind, moved };
    this.enter("shift");
  }

  private ask(): PartyAsk {
    if (this.phase === "turn") return { kind: "roll" };
    if (this.asking === "pearl") return { kind: "pearl" };
    if (this.asking === "tower") return { kind: "tower", tower: this.board.towers!.at(this.active.at)!, options: this.stakes() };
    return {
      kind: "path",
      options: this.ways(this.active.at).map((to) => ({
        to,
        toll: this.board.toll(to) || undefined,
        risk: this.risk(to) || undefined,
        ...this.goal(to),
      })),
    };
  }

  // Wohin ein Weg führt: zur Leuchtperle oder zum nächsten Turm. Der erste Schritt zählt mit.
  private goal(to: PartyNode) {
    const state = this.board.state();
    const steps = (node: PartyNode) => 1 + distance(state, to, node);
    if (state.id !== "harbor") return { distance: steps(this.board.pearl!) };
    return state.towers
      .map(({ id }) => ({ tower: id, distance: steps(towerSpots[id].node) }))
      .reduce((a, b) => (b.distance < a.distance ? b : a));
  }

  // Risiko-Felder am Stück, vom ersten Schritt an gezählt
  private risk(to: PartyNode) {
    let n = 0;
    for (let at = fieldOf(this.boardId, to); at.zone === "risk"; at = fieldOf(this.boardId, at.next[0])) n++;
    return n;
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
      board: this.board.state(),
      pearl: this.board.pearl,
      price: this.board.price,
      seats: players.map(({ seat, name, character, at, coins, directPearls }) => {
        const towerPearls = this.board.towers?.pearls(seat) ?? 0;
        return {
          seat,
          name,
          character,
          online: this.online(seat),
          at,
          coins,
          pearls: directPearls + towerPearls,
          directPearls,
          towerPearls,
        };
      }),
      order: [...this.order],
      active: running && phase !== "round" && phase !== "shift" ? this.active.seat : undefined,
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
