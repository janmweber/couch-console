// Ebbe & Flut: Zustandsautomat setup → loading → round → turn → roll → move … → field → nächster Zug, nach jeder Runde ready, bonus, payout
// und bei Bedarf shift, am Ende awards und finished (Spec 3.3). Einzige Stelle, die Münzen, Perlen und Positionen ändert. Alles, was nur ein Brett
// betrifft, kommt über `BoardRules` aus boards/.
import { randomUUID } from "node:crypto";
import {
  autoMs,
  awardKinds,
  awardMs,
  bankCoins,
  bankStake,
  barrelMax,
  boardIds,
  boards,
  botStartMs,
  cheapest,
  clashMs,
  cursedMax,
  distance,
  dueCoins,
  duelStakes,
  eventMs,
  fieldCoins,
  fieldMs,
  fieldOf,
  flyMs,
  graceMs,
  grantCoins,
  hopMs,
  itemKinds,
  itemMs,
  loadMs,
  lootCoins,
  maxPlayers,
  minPlayers,
  nextOf,
  payoutMs,
  pearlFee,
  pearlMs,
  pocketMax,
  priceOf,
  raidCoins,
  raidFee,
  rainCoins,
  rollMs,
  roundMs,
  roundOptions,
  rushMs,
  rushRounds,
  secondMs,
  shiftMs,
  shopMs,
  startCoins,
  startItems,
  stuckMs,
  swapMs,
  tollSteps,
  towerMs,
  whirlMs,
  whirlSpots,
  wishMax,
  type AwardKind,
  type BoardId,
  type BonusRank,
  type PartyAsk,
  type PartyAsking,
  type PartyAward,
  type PartyDuel,
  type PartyEffect,
  type PartyItem,
  type PartyMove,
  type PartyNode,
  type PartyPhase,
  type PartyRival,
  type PartyRounds,
  type PartyUse,
  type PartyView,
} from "../../shared/party.ts";
import { stakeSteps, stakeUnit, towerIds, towerSpots, type TowerId } from "../../shared/partyBoards/harbor.ts";
import { cryptoRng, pick, shuffle, type Rng } from "../tavern/rng.ts";
import { suggest } from "./auto.ts";
import { createRoundBonus, rankBonus, type RoundBonus } from "./bonus.ts";
import { createRules, type BoardRules } from "./boards/rules.ts";

type Person = { seat: number; name: string; character: number; bot?: boolean };
// directPearls: gekauft oder gewonnen. Perlen aus Türmen stehen nie hier, sie folgen immer dem Besitz (`board.towers`).
type Player = Person & {
  at: PartyNode;
  coins: number;
  directPearls: number;
  items: PartyItem[];
  shield: boolean;
  cursed: boolean;
  away: number; // ms Spielzeit, die die gefragte Person schon getrennt ist
  // Für die Bonus-Perlen: selbst gelaufene Felder, eingesetzte Gegenstände, gewonnene Duelle und Rundenboni
  steps: number;
  used: number;
  wins: number;
};
export type PartyCarry = { board?: BoardId; rounds: PartyRounds; seats: number[] };

const tickMs = 50;
// Notbremse, falls ein Minispiel nie fertig wird. Ein Big Blast zu viert mit langen Bedenkzeiten dauert gut 3 Minuten.
const bonusCapMs = 240_000;
const statOf: Record<AwardKind, (p: Player) => number> = { steps: (p) => p.steps, items: (p) => p.used, wins: (p) => p.wins };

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
  private dice?: number[];
  private left = 0;
  private spent = false; // in diesem Zug schon einen Gegenstand eingesetzt
  private shopped = false; // war an diesem Halt schon im Shop
  private landed = false; // Das Feld wirkt gerade, danach ist der Zug vorbei.
  private walk?: { seat: number; path: PartyNode[] };
  private asking?: PartyAsking;
  private duel?: PartyDuel;
  private bonus?: RoundBonus;
  private ready: number[] = []; // Menschen, die vor dem Minispiel „Bereit!“ getippt haben
  private readonly nextBonus = createRoundBonus();
  private ranks?: BonusRank[];
  private awards: PartyAward[] = [];
  private effect?: PartyEffect;
  private midRound = false; // Der laufende Brettwechsel kam durch ein Ereignis, danach ist die nächste Person dran.
  private elapsed = 0; // Spielzeit der laufenden Phase in ms, in ganzen Ticks
  private ticked = 0; // performance.now(), zu dem der letzte Tick fällig war
  private timer?: NodeJS.Timeout;
  private readonly roster: () => Person[];
  private readonly notify: () => void;
  private readonly online: (seat: number) => boolean;
  private readonly rng: Rng;
  private readonly push: (seat: number) => void;

  constructor(
    roster: () => Person[],
    notify: () => void,
    online: (seat: number) => boolean,
    previous?: PartyCarry,
    rng: Rng = cryptoRng,
    push: (seat: number) => void = () => notify(), // Ansicht nur für einen Platz, für die Minispiele
  ) {
    this.roster = roster;
    this.notify = notify;
    this.online = online;
    this.push = push;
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
    this.bonus?.dispose();
    this.bonus = undefined;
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

  private get rush() {
    return this.round > this.rounds - rushRounds;
  }

  // Wer am Zug ist, solange eine Eingabe offen ist. Im Duell sind es zwei, siehe `draws`.
  private get waiting() {
    return this.phase === "turn" || this.phase === "ask" ? this.active : undefined;
  }

  // Von wem gerade eine Eingabe fehlt
  private demanded(player: Player) {
    return this.waiting === player || this.draws(player.seat) || (this.phase === "ready" && !player.bot);
  }

  // Wer seit der Schonfrist getrennt ist, für den spielt der Autopilot. Er endet mit der Rückkehr sofort.
  private auto(player: Player) {
    return player.away >= graceMs && !this.online(player.seat);
  }

  private draws(seat: number) {
    return this.phase === "duel" && this.duel!.seats.includes(seat) && !this.duel!.ready.includes(seat);
  }

  // Dauer der laufenden Phase. Ohne Eintrag läuft keine Frist: Wer etwas entscheiden muss, hat Zeit.
  private get limit(): number {
    switch (this.phase) {
      case "loading":
        return loadMs;
      case "round":
        return this.round === this.rounds - rushRounds + 1 ? rushMs : roundMs;
      case "roll":
        return this.dice!.length > 1 ? rollMs + secondMs : rollMs;
      case "item":
        return this.effect?.kind === "whirl" ? whirlMs : this.effect?.kind === "swap" ? swapMs : itemMs;
      case "shop":
        return shopMs;
      case "clash":
        return clashMs;
      case "payout":
        return payoutMs;
      case "awards":
        return awardMs;
      case "move":
        return this.walk!.path.length * hopMs;
      case "pearl":
        return pearlMs;
      case "tower":
        return towerMs;
      case "fly":
        return flyMs;
      case "field":
        return this.effect && ["coins", "shut", "price"].includes(this.effect.kind) ? fieldMs : eventMs;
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
    if (this.phase === "loading") {
      if (seat === 0 && a.type === "sceneReady") this.startRound();
      return;
    }
    if (this.phase === "ready") return this.gather(seat, a.type);
    if (seat === 0) {
      if (this.phase !== "setup") return;
      if (a.type === "begin") this.begin();
      else if (a.type === "setup") this.configure(a);
      return;
    }
    if (this.draws(seat)) {
      if (a.type === "draw") this.draw(seat);
      return;
    }
    if (this.phase === "bonus") {
      if (a.type === "bonus" && this.players.some((p) => p.seat === seat)) this.bonus!.action(seat, a.input);
      return;
    }
    // Nach dem Zug kann schon die nächste Person dran sein.
    if (this.waiting?.seat === seat) this.move(a);
  }

  // Bereit-Phase: `step` bleibt, sonst würde die zweite von zwei gleichzeitigen Eingaben verworfen.
  private gather(seat: number, type: unknown) {
    if (seat === 0) {
      if (type === "start") this.play();
      return;
    }
    if (type !== "ready" || this.ready.includes(seat) || !this.players.some((p) => p.seat === seat && !p.bot)) return;
    this.ready = [...this.ready, seat];
    if (this.gathered()) this.play();
    else this.notify();
  }

  // Alle verbundenen Menschen sind bereit. Ist keiner verbunden, geht es nach einem kurzen Blick los, getrennte Menschen
  // bekommen vorher ihre Schonfrist.
  private gathered() {
    const humans = this.players.filter((p) => !p.bot);
    const here = humans.filter((p) => this.online(p.seat));
    if (here.length) return here.every((p) => this.ready.includes(p.seat));
    return this.elapsed >= botStartMs && humans.every((p) => p.away >= graceMs);
  }

  // Das Minispiel läuft sofort los.
  private play() {
    this.phase = "bonus";
    this.elapsed = 0;
    this.step++;
    this.bonus!.tick(0);
    this.notify();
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
    this.players = cast.map(({ seat, name, character, bot }) => ({
      seat,
      name,
      character,
      bot,
      at: boards[this.boardId].start,
      coins: startCoins,
      directPearls: 0,
      items: [...startItems],
      shield: false,
      cursed: false,
      away: 0,
      steps: 0,
      used: 0,
      wins: 0,
    }));
    this.order = shuffle(
      this.rng,
      cast.map((p) => p.seat),
    );
    this.startTimer();
    this.enter("loading"); // Runde 1 beginnt erst, wenn das Brett am Fernseher steht.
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
    let taken = false; // Der Autopilot hat gerade einen Platz übernommen.
    for (const p of this.players) {
      // Die Schonfrist läuft erst, wenn die Person gefragt ist. Wer sie einmal verpasst hat, bleibt bis zur Rückkehr beim
      // Autopiloten.
      p.away = !this.online(p.seat) && (p.away >= graceMs || this.demanded(p)) ? p.away + tickMs : 0;
      taken ||= p.away === graceMs;
    }
    this.elapsed += tickMs;
    const { step } = this;
    if (this.phase === "ready") {
      if (this.gathered()) return this.play();
    } else if (this.phase === "bonus") {
      this.bonus!.tick(this.elapsed);
      if (this.bonus!.done || this.elapsed >= bonusCapMs) this.payOut();
    } else if (this.elapsed >= autoMs && this.pilot()) return;
    else if (this.elapsed >= this.limit) this.expire();
    if (taken && step === this.step) this.notify(); // sonst ist die neue Ansicht schon unterwegs
  }

  // Handelt für getrennte Plätze, sobald sie gefragt sind, und meldet, ob er etwas getan hat. Bots handeln selbst, nur
  // ein hängender wird nach `stuckMs` vertreten.
  private pilot() {
    const player = this.players.find((p) => (this.auto(p) || (p.bot && this.elapsed >= stuckMs)) && (this.waiting === p || this.draws(p.seat)));
    if (!player) return false;
    if (this.phase === "duel") this.draw(player.seat);
    else this.decide(player);
    return true;
  }

  // Dieselbe Entscheidung wie beim Bot, allein aus der Ansicht des Platzes. Gilt sie nicht, geht es trotzdem weiter.
  private decide(player: Player) {
    const action = suggest(this.view(player.seat));
    if (action && this.move(action as Record<string, unknown>)) return;
    if (this.phase === "turn") this.throwBarrels([this.spin()]);
    else if (this.asking === "path") this.go(this.ways(player.at)[0]);
    else this.goOn();
  }

  private enter(phase: PartyPhase) {
    this.phase = phase;
    this.elapsed = 0;
    this.step++;
    this.notify();
  }

  private expire() {
    switch (this.phase) {
      case "loading": // kein Signal vom Fernseher
        return this.startRound();
      case "round":
        this.turn = 0;
        return this.startTurn();
      case "item":
        this.effect = undefined;
        return this.enter("turn");
      case "roll":
        this.active.cursed = false; // Der Fluch gilt für genau einen Wurf.
        return this.proceed();
      case "move":
        return this.arrive();
      case "pearl":
      case "tower":
      case "shop":
        return this.goOn();
      case "fly":
      case "field":
      case "clash":
        return this.nextTurn();
      case "payout":
        return this.closeRound();
      case "awards":
        return this.honor();
      case "shift":
        return this.midRound ? this.nextTurn() : this.startRound();
    }
  }

  private startRound() {
    this.round++;
    this.roll = this.dice = this.effect = undefined;
    this.enter("round");
  }

  private startTurn() {
    this.roll = this.dice = this.effect = this.duel = undefined;
    this.left = 0;
    this.spent = this.shopped = this.landed = false;
    this.enter("turn");
  }

  private nextTurn() {
    this.asking = undefined;
    this.turn++;
    if (this.turn < this.order.length) this.startTurn();
    else this.endRound();
  }

  // Eingabe der aktiven Person. Meldet, ob sie gegolten hat.
  private move(a: Record<string, unknown>): boolean {
    if (this.phase === "turn") {
      if (a.type === "item") return this.useItem(a);
      if (a.type !== "roll") return false;
      this.throwBarrels([this.spin()]);
      return true;
    }
    switch (this.asking) {
      case "path":
        if (a.type !== "path" || !this.ways(this.active.at).includes(a.to as PartyNode)) return false;
        this.go(a.to as PartyNode);
        return true;
      case "pearl":
        if (a.type !== "pearl" || typeof a.buy !== "boolean") return false;
        if (a.buy) this.buyPearl();
        else this.proceed();
        return true;
      case "tower":
        if (a.type !== "invest" || (a.amount !== 0 && !this.stakes().includes(a.amount as number))) return false;
        if (a.amount) this.invest(this.board.towers!.at(this.active.at)!, a.amount as number);
        else this.proceed();
        return true;
      case "shop":
        return a.type === "shop" && this.buyItem(a.item);
      case "steal":
        return this.steal(a);
      case "versus":
        return a.type === "versus" && this.challenge(a);
      case "toll":
        if (a.type !== "toll" || !tollSteps.includes(a.value as (typeof tollSteps)[number])) return false;
        this.board.setToll!(a.value as number);
        return this.settle({ kind: "tariff", seat: this.active.seat, value: a.value as number });
      case "grant":
        if (a.type !== "grant" || !towerIds.includes(a.tower as TowerId)) return false;
        this.invest(a.tower as TowerId, grantCoins, true);
        return true;
      default:
        return false;
    }
  }

  private question(asking: PartyAsking) {
    this.asking = asking;
    this.enter("ask");
  }
  // Das Feld hat gewirkt, sein Ergebnis bleibt kurz stehen.
  private settle(effect: PartyEffect) {
    this.asking = undefined;
    this.effect = effect;
    this.enter("field");
    return true;
  }
  // Nach einem Halt: unterwegs geht der Weg weiter, auf dem letzten Feld ist der Zug vorbei.
  private goOn() {
    if (this.landed) this.nextTurn();
    else this.proceed();
  }

  private rivals() {
    return this.players.filter((p) => p !== this.active);
  }

  /* Würfeln und Gegenstände */

  private spin() {
    return 1 + this.rng.int(this.active.cursed ? cursedMax : barrelMax);
  }
  private throwBarrels(dice: number[]) {
    this.effect = undefined;
    this.dice = dice;
    this.roll = this.left = dice.reduce((a, b) => a + b, 0);
    this.enter("roll");
  }

  // Was sich gerade einsetzen lässt: höchstens ein Gegenstand je Zug, immer vor dem Wurf.
  private uses(): PartyUse[] {
    const player = this.active;
    if (this.spent) return [];
    return [...new Set(player.items)].flatMap((item): PartyUse[] => {
      switch (item) {
        case "double":
          return [{ item }];
        case "wish":
          return [{ item, values: Array.from({ length: player.cursed ? cursedMax : wishMax }, (_, i) => i + 1) }];
        case "shield":
          return player.shield ? [] : [{ item }];
        case "curse":
        case "swap": {
          const targets = this.rivals().filter((p) => (item === "curse" ? !p.cursed : p.at !== player.at));
          return targets.length ? [{ item, targets: targets.map((p) => p.seat) }] : [];
        }
        case "whirl": {
          const spots = whirlSpots(this.boardId, this.board.pearl).filter((s) => s.node !== player.at);
          if (!spots.length) return [];
          return [this.board.towers ? { item, towers: spots.map((s) => s.tower!) } : { item }];
        }
      }
    });
  }

  private useItem(a: Record<string, unknown>): boolean {
    const player = this.active;
    const use = this.uses().find((u) => u.item === a.item);
    if (!use) return false;
    if (use.targets && !use.targets.includes(a.target as number)) return false;
    if (use.values && !use.values.includes(a.value as number)) return false;
    if (use.towers && !use.towers.includes(a.tower as TowerId)) return false;
    const target = this.players.find((p) => p.seat === a.target)!; // nur mit `targets` gebraucht
    player.items.splice(player.items.indexOf(use.item), 1);
    player.used++;
    this.spent = true;
    switch (use.item) {
      case "double":
        this.throwBarrels([this.spin(), this.spin()]);
        return true;
      case "wish":
        this.throwBarrels([a.value as number]);
        return true;
      case "shield":
        player.shield = true;
        this.effect = { kind: "shield", seat: player.seat };
        break;
      case "curse": {
        const blocked = this.blocks(target);
        if (!blocked) target.cursed = true;
        this.effect = { kind: "curse", seat: player.seat, target: target.seat, blocked };
        break;
      }
      case "swap":
        this.trade(target, false);
        break;
      case "whirl": {
        const tower = use.towers && (a.tower as TowerId);
        const { node } = whirlSpots(this.boardId, this.board.pearl).find((s) => s.tower === tower)!;
        this.effect = { kind: "whirl", seat: player.seat, from: player.at, to: node, tower };
        player.at = node; // zählt nicht als gelaufen und löst kein Feld aus
        break;
      }
    }
    this.enter("item");
    return true;
  }

  // Ein Schutzschild wehrt genau einmal ab.
  private blocks(target: Player) {
    const held = target.shield;
    target.shield = false;
    return held;
  }

  // Beide Felder lösen nichts aus.
  private trade(other: Player, event: boolean) {
    const player = this.active;
    const moved = [
      { seat: player.seat, from: player.at, to: other.at },
      { seat: other.seat, from: other.at, to: player.at },
    ];
    player.at = moved[0].to;
    other.at = moved[1].to;
    this.effect = { kind: "swap", seat: player.seat, moved, event };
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
    this.question("path");
  }

  // Läuft in einem Stück bis zum nächsten Halt: Abzweigung, Gipfel, Muschelbank, bezahlbare Perle, Turm, Shop oder letzter
  // Schritt.
  private go(first: PartyNode) {
    const player = this.active;
    this.asking = this.effect = undefined;
    this.shopped = false;
    // Eine Brücke betritt man nur direkt an der Abzweigung, der Zoll ist also immer mit dem ersten Schritt fällig.
    // Wer zu wenig hat, zahlt, was da ist.
    const toll = Math.min(this.board.toll(first), player.coins);
    if (toll) {
      player.coins -= toll;
      this.effect = { kind: "toll", seat: player.seat, amount: toll };
    }
    const path = [first];
    this.left--;
    while (this.left && !this.stops(path.at(-1)!)) {
      path.push(this.ways(path.at(-1)!)[0]);
      this.left--;
    }
    player.steps += path.length;
    // Mit voller Tasche läuft man am Shop vorbei, sieht aber, warum.
    if (!this.effect && player.items.length >= pocketMax && path.some((id) => this.isShop(id)))
      this.effect = { kind: "shut", seat: player.seat, why: "full" };
    this.walk = { seat: player.seat, path };
    this.enter("move");
  }

  private stops(id: PartyNode) {
    return (
      this.ways(id).length !== 1 ||
      fieldOf(this.boardId, id).kind === "bank" ||
      this.sells(id) ||
      this.offers(id) ||
      this.trades(id)
    );
  }
  // Wer sich nichts leisten kann, läuft ohne Halt vorbei.
  private sells(id: PartyNode) {
    return id === this.board.pearl && this.active.coins >= this.board.price;
  }
  private offers(id: PartyNode) {
    return !!this.board.towers?.at(id) && this.active.coins >= stakeUnit;
  }
  private isShop(id: PartyNode) {
    return fieldOf(this.boardId, id).kind === "shop";
  }
  private trades(id: PartyNode) {
    return this.isShop(id) && this.active.items.length < pocketMax && this.active.coins >= cheapest;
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
    if (this.sells(player.at)) return this.question("pearl");
    if (this.offers(player.at)) return this.question("tower");
    if (!this.trades(player.at)) return this.proceed();
    this.shopped = true;
    this.question("shop");
  }

  // Ein Kauf je Halt, ohne Auswahl geht es weiter.
  private buyItem(item: unknown): boolean {
    const player = this.active;
    if (item === undefined) {
      this.proceed();
      return true;
    }
    if (!itemKinds.includes(item as PartyItem)) return false;
    const price = priceOf(this.boardId, item as PartyItem);
    if (player.coins < price) return false;
    player.coins -= price;
    player.items.push(item as PartyItem);
    this.asking = undefined;
    this.effect = { kind: "buy", seat: player.seat, item: item as PartyItem };
    this.enter("shop");
    return true;
  }

  // Zahlt in einen Turm ein. Besitz, Stufe und Perlen ergeben sich daraus sofort für alle. gift: Der Hafen zahlt.
  private invest(tower: TowerId, amount: number, gift = false) {
    const player = this.active;
    if (!gift) player.coins -= amount;
    const { before, after } = this.board.towers!.invest(player.seat, tower, amount);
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

  // Letzter Schritt: Das Feld wirkt. Die Muschelbank hat schon beim Ankommen gezahlt, der Shop beim Halt davor bedient.
  private land() {
    const player = this.active;
    const { kind } = fieldOf(this.boardId, player.at);
    this.landed = true;
    switch (kind) {
      case "event":
        return this.happen();
      case "versus":
        return this.question("versus");
      case "steal":
        if (this.victims()) return this.question("steal");
        return this.collect(fieldCoins); // Bei niemandem ist etwas zu holen.
      case "shop":
        if (this.shopped) return this.nextTurn();
        this.settle({ kind: "shut", seat: player.seat, why: player.items.length >= pocketMax ? "full" : "broke" });
        return;
      case "bank":
        return this.enter("field");
      case "blue":
      case "red": {
        const amount = this.rush ? 2 * fieldCoins : fieldCoins;
        return this.collect(kind === "red" ? -amount : amount);
      }
      default:
        return this.collect(fieldCoins); // Turm-Feld
    }
  }
  private collect(wanted: number) {
    const player = this.active;
    const amount = Math.max(wanted, -player.coins); // nie unter 0
    player.coins += amount;
    this.settle({ kind: "coins", seat: player.seat, amount });
  }

  /* Ereignisse */

  private happen() {
    const player = this.active;
    const { seat } = player;
    const elsewhere = this.rivals().filter((p) => p.at !== player.at);
    const common = ["rain", ...(elsewhere.length ? ["swap"] : []), ...(player.items.length < pocketMax ? ["gift"] : [])] as ("rain" | "swap" | "gift")[];
    const event = this.board.event(player.at) ?? pick(this.rng, common);
    switch (event) {
      case "shift":
        return this.shift(true);
      case "price":
        this.settle({ kind: "price", seat });
        return;
      case "toll":
      case "grant":
        return this.question(event);
      case "bonus":
      case "tax":
        return this.collectDues(event === "bonus");
      case "rain":
        for (const p of this.players) p.coins += p === player ? rainCoins.own : rainCoins.all;
        this.settle({ kind: "rain", seat });
        return;
      case "swap":
        this.trade(pick(this.rng, elsewhere), true);
        return this.enter("field");
      case "gift": {
        const item = pick(this.rng, itemKinds);
        player.items.push(item);
        this.settle({ kind: "gift", seat, item });
        return;
      }
    }
  }

  // Hafen-Bonus oder Hafen-Steuer: Es zählt jeder Turm, der gerade Perlen bringt. Ohne solche Türme gibt es einen Zuschuss.
  private collectDues(good: boolean) {
    const state = this.board.state();
    const paid = this.players.flatMap((p) => {
      const owned = state.id === "harbor" ? state.towers.filter((t) => t.level > 0 && t.owner === p.seat).length : 0;
      const amount = good ? owned * dueCoins : Math.min(owned * dueCoins, p.coins);
      return amount ? [{ player: p, amount }] : [];
    });
    if (!paid.length) return this.question("grant");
    for (const { player, amount } of paid) player.coins += good ? amount : -amount;
    this.settle({ kind: "dues", seat: this.active.seat, good, paid: paid.map(({ player, amount }) => ({ seat: player.seat, amount })) });
  }

  /* Klau-Stand */

  // Bei wem etwas zu holen ist. Perlen aus Türmen lassen sich nicht klauen, dafür die Türme sabotieren.
  private victims() {
    const state = this.board.state();
    const rivals = this.rivals();
    const seats = (list: Player[]) => list.map((p) => p.seat);
    const found = {
      coins: seats(rivals.filter((p) => p.coins > 0)),
      pearls: state.id === "harbor" ? [] : seats(rivals.filter((p) => p.directPearls > 0)),
      raids: state.id === "harbor" ? state.towers.filter((t) => t.owner !== undefined && t.owner !== this.active.seat).map((t) => t.id) : [],
    };
    return found.coins.length || found.pearls.length || found.raids.length ? found : undefined;
  }

  // Wehrt ein Schild ab, kostet der Versuch keine Gebühr.
  private steal(a: Record<string, unknown>): boolean {
    const player = this.active,
      { seat } = player;
    const { coins, pearls, raids } = this.victims()!;
    if (a.type === "skip") {
      this.nextTurn();
      return true;
    }
    if (a.type === "raid") {
      const state = this.board.state();
      const tower = state.id === "harbor" ? state.towers.find((t) => t.id === a.tower) : undefined;
      if (!tower || !raids.includes(tower.id) || player.coins < raidFee) return false;
      const from = tower.owner!;
      const base = { kind: "raid", seat, from, tower: tower.id, was: tower.level } as const;
      if (this.blocks(this.players.find((p) => p.seat === from)!))
        return this.settle({ ...base, amount: 0, level: tower.level, taken: false, blocked: true });
      player.coins -= raidFee;
      const { before, after } = this.board.towers!.raid(tower.id, raidCoins);
      const sum = (t: typeof before) => t.stakes.reduce((n, s) => n + s.coins, 0);
      return this.settle({ ...base, amount: sum(before) - sum(after), level: after.level, taken: after.owner !== from, blocked: false });
    }
    if (a.type !== "steal" || (a.loot !== "coins" && a.loot !== "pearl")) return false;
    const { loot } = a;
    if (!(loot === "coins" ? coins : pearls).includes(a.target as number) || (loot === "pearl" && player.coins < pearlFee)) return false;
    const victim = this.players.find((p) => p.seat === a.target)!;
    const blocked = this.blocks(victim);
    let amount = 0;
    if (!blocked && loot === "pearl") {
      amount = 1;
      player.coins -= pearlFee;
      victim.directPearls--;
      player.directPearls++;
    } else if (!blocked) {
      amount = Math.min(victim.coins, lootCoins.min + this.rng.int(lootCoins.max - lootCoins.min + 1));
      victim.coins -= amount;
      player.coins += amount;
    }
    return this.settle({ kind: "steal", seat, from: victim.seat, loot, amount, blocked });
  }

  /* Duell */

  // Es geht höchstens um das, was beide haben. Hat jemand nichts, stiftet die Bank den Einsatz.
  private challengers(): PartyRival[] {
    return this.rivals().map((p) => {
      const most = Math.min(p.coins, this.active.coins);
      if (!most) return { seat: p.seat, stakes: [bankStake], bank: true };
      const stakes = duelStakes.filter((stake) => stake <= most);
      return { seat: p.seat, stakes: stakes.length ? stakes : [most] };
    });
  }

  private challenge({ target, stake }: Record<string, unknown>): boolean {
    const rival = this.challengers().find((r) => r.seat === target && r.stakes.includes(stake as number));
    if (!rival) return false;
    this.asking = this.effect = undefined;
    this.duel = { seats: [this.active.seat, rival.seat], stake: stake as number, bank: !!rival.bank, ready: [] };
    this.enter("duel");
    return true;
  }

  // Wer schon gezogen hat, ist öffentlich. Geworfen wird erst, wenn beide so weit sind. `step` bleibt, sonst würde die zweite
  // von zwei gleichzeitigen Eingaben verworfen.
  private draw(seat: number) {
    const duel = this.duel!;
    this.duel = { ...duel, ready: [...duel.ready, seat] };
    if (this.duel.ready.length === duel.seats.length) this.clash();
    else this.notify();
  }

  private clash() {
    const duel = this.duel!;
    const rolls: [number, number] = [1 + this.rng.int(barrelMax), 1 + this.rng.int(barrelMax)];
    const pair = duel.seats.map((seat) => this.players.find((p) => p.seat === seat)!);
    const won = rolls[0] === rolls[1] ? undefined : rolls[0] > rolls[1] ? 0 : 1;
    if (won !== undefined) {
      pair[won].coins += duel.stake;
      pair[won].wins++;
      if (!duel.bank) pair[1 - won].coins -= duel.stake;
    }
    this.duel = { ...duel, rolls, winner: won === undefined ? undefined : duel.seats[won] };
    this.enter("clash");
  }

  /* Rundenende */

  private endRound() {
    this.roll = this.dice = this.effect = this.duel = undefined;
    this.bonus = this.nextBonus({
      players: this.players.map(({ seat, name, character }) => ({ seat, name, character })),
      round: this.round,
      rng: this.rng,
      online: this.online,
      notify: this.notify,
      push: this.push,
    });
    this.ready = [];
    this.enter("ready");
  }

  // Serverzeit des eingebetteten Minispiels mit dieser ID, für den Uhrenabgleich
  clockOf(id: string) {
    return this.bonus?.clockOf(id);
  }

  private payOut() {
    this.ranks = rankBonus(this.bonus!.scores());
    this.bonus!.dispose(); // die Ansicht bleibt, seine Timer nicht
    for (const { seat, score, place, coins } of this.ranks) {
      const player = this.players.find((p) => p.seat === seat)!;
      player.coins += coins;
      if (score > 0 && place === 1) player.wins++;
    }
    // Ab jetzt würfelt zuerst, wer im Minispiel vorn lag. Bei Gleichstand bleibt es bei der bisherigen Folge.
    const places = new Map(this.ranks.map((r) => [r.seat, r.place]));
    this.order.sort((a, b) => places.get(a)! - places.get(b)!);
    this.enter("payout");
  }

  private closeRound() {
    this.bonus?.dispose();
    this.bonus = this.ranks = undefined;
    if (this.round >= this.rounds) return this.honor();
    if (this.board.roundOver()) this.shift(false);
    else this.startRound();
  }

  // Siegerehrung: eine Bonus-Perle nach der anderen. Sie gehört der Person fest, auch am Hafen.
  private honor() {
    const kind = awardKinds[this.awards.length];
    if (!kind) {
      this.dispose();
      return this.enter("finished");
    }
    const stat = statOf[kind];
    const value = Math.max(...this.players.map(stat));
    const winners = value ? this.players.filter((p) => stat(p) === value) : [];
    for (const p of winners) p.directPearls++;
    this.awards = [...this.awards, { kind, value, seats: winners.map((p) => p.seat) }];
    this.enter("awards");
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
    this.roll = this.dice = undefined;
    this.effect = { kind, moved };
    this.enter("shift");
  }

  private ask(): PartyAsk {
    if (this.phase === "duel") return { kind: "draw" };
    if (this.phase === "turn") return { kind: "roll", uses: this.uses(), spent: this.spent };
    switch (this.asking!) {
      case "pearl":
      case "toll":
      case "grant":
        return { kind: this.asking as "pearl" | "toll" | "grant" };
      case "tower":
        return { kind: "tower", tower: this.board.towers!.at(this.active.at)!, options: this.stakes() };
      case "shop":
        return { kind: "shop", offers: itemKinds.map((item) => ({ item, price: priceOf(this.boardId, item) })) };
      case "steal":
        return { kind: "steal", fee: this.board.towers ? raidFee : pearlFee, ...this.victims()! };
      case "versus":
        return { kind: "versus", rivals: this.challengers() };
      case "path":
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
    const between = ["loading", "round", "shift", "ready", "bonus", "payout", "awards"].includes(phase); // niemand ist am Zug
    const view: PartyView = {
      id: this.id,
      step: this.step,
      phase,
      role: seat === 0 ? "tv" : plays ? "pad" : "watch",
      rounds: this.rounds,
      round: this.round,
      rush: running && this.rush,
      board: this.board.state(),
      pearl: this.board.pearl,
      price: this.board.price,
      seats: players.map((player) => {
        const { seat, name, character, at, coins, directPearls, items, shield, cursed, wins } = player;
        const towerPearls = this.board.towers?.pearls(seat) ?? 0;
        return {
          seat,
          name,
          character,
          online: this.online(seat),
          auto: (running && this.auto(player)) || undefined,
          at,
          coins,
          pearls: directPearls + towerPearls,
          directPearls,
          towerPearls,
          items: [...items],
          shield,
          cursed,
          wins,
        };
      }),
      order: [...this.order],
      active: running && !between ? this.active.seat : undefined,
      asking: phase === "ask" ? this.asking : undefined,
      roll: this.roll,
      dice: this.dice,
      left: running ? this.left : undefined,
      walk: this.walk && { seat: this.walk.seat, path: [...this.walk.path] },
      effect: this.effect,
      duel: this.duel,
      bonus: this.bonus && { game: this.bonus.view(seat), ranks: this.ranks },
      awards: this.awards.length ? this.awards : undefined,
      ready: phase === "ready" ? players.filter((p) => p.bot || this.ready.includes(p.seat)).map((p) => p.seat) : undefined,
      elapsed: Math.round(this.now()),
      paused: this.paused || undefined,
    };
    if (setup) view.picked = [...this.picked];
    if (setup && seat === 0)
      view.candidates = this.roster().map((p) => ({ ...p, online: this.online(p.seat) }));
    if (plays) view.me = { ask: waiting?.seat === seat || this.draws(seat) ? this.ask() : undefined };
    return view;
  }
}
