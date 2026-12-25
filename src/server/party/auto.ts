// Ebbe & Flut: Entscheidungen auf dem Brett. Bots und abgelaufene Fristen nutzen dieselbe Stelle, und beide sehen nur
// die Ansicht des eigenen Platzes.
import {
  distance,
  fieldOf,
  grantCoins,
  nextOf,
  raidCoins,
  raidFee,
  type PartyAction,
  type PartyAsk,
  type PartyItem,
  type PartyNode,
  type PartyPath,
  type PartySeat,
  type PartyUse,
  type PartyView,
} from "../../shared/party.ts";
import {
  investIn,
  raidIn,
  stakeMost,
  stakeOf,
  stakeSteps,
  takeoverCost,
  towerSpots,
  type HarborState,
  type HarborTower,
} from "../../shared/partyBoards/harbor.ts";

const tollWeight = 3; // so viele Felder Umweg ist der Zoll wert, wenn er die nächste Perle kosten würde
const riskWeight = 6; // mehr, als jeder Risiko-Pfad an Feldern spart

/* Türme am Schatz-Hafen, gerechnet in Münzen */

const pearlWorth = 24; // so viel darf eine Perle aus einem Turm kosten
const robWeight = 0.5; // Perlen, die ein Gegner dabei verliert, zählen halb
const holdWeight = 0.35; // Vorsprung im eigenen Turm, voll ab `safeLead` Münzen
const safeLead = 15;
const patience = 0.93; // ein Turm verliert mit jedem Feld Abstand etwas an Reiz
const pocketMoney = 3; // kommt auf dem Weg zum nächsten Turm im Schnitt dazu

// Was ein Turm der Person gerade wert ist: seine Perlen und wie sicher sie ihr gehören
function holding(tower: HarborTower, seat: number) {
  if (tower.owner !== seat) return 0;
  const rival = Math.max(0, ...tower.stakes.filter((s) => s.seat !== seat).map((s) => s.coins));
  return tower.level * (1 + (holdWeight * Math.min(safeLead, stakeOf(tower, seat) - rival)) / safeLead);
}
// Bester Betrag für einen Besuch. Weil jede Münze zählt, gewinnt der kleinste, der dasselbe erreicht: Er überbietet knapp oder
// trifft genau die nächste Stufe. Lohnt sich nichts, bleibt das Geld in der Tasche.
function bestStake(tower: HarborTower, seat: number, coins: number) {
  let best = { amount: 0, gain: 0 };
  for (const amount of stakeSteps) {
    if (amount > coins) break;
    const after = investIn(tower, seat, amount);
    const robbed = tower.owner !== seat && after.owner === seat ? tower.level : 0;
    const gain = pearlWorth * (holding(after, seat) - holding(tower, seat) + robWeight * robbed) - amount;
    if (gain > best.gain) best = { amount, gain };
  }
  return best;
}
function stake(tower: HarborTower, seat: number, coins: number, roundsLeft: number) {
  const { amount } = bestStake(tower, seat, coins);
  if (amount) return amount;
  // Teurer als ein Besuch erlaubt: nur anzahlen, wenn das Geld für den Rest schon da ist und noch ein Besuch folgen kann.
  const missing = takeoverCost(tower, seat);
  return tower.level && missing > stakeMost && coins >= missing && roundsLeft > 2 ? stakeMost : 0;
}
// Reiz eines Wegs: der lohnendste Turm, je näher, desto besser
const appeal = (board: HarborState, seat: number, coins: number, { to }: PartyPath) =>
  Math.max(
    ...board.towers.map(
      (tower) => bestStake(tower, seat, coins + pocketMoney).gain * patience ** (1 + distance(board, to, towerSpots[tower.id].node)),
    ),
  );


/* Gegenstände, Shop, Klau-Stand und Duell */

type Ask<K extends PartyAsk["kind"]> = Extract<PartyAsk, { kind: K }>;
type Mind = { game: PartyView; self: PartySeat; others: PartySeat[] };

const farAway = 8; // ab hier lohnt sich ein Doppelfass
const whirlFrom = 7; // so weit muss das Ziel weg sein, damit der Strudel sein Geld wert ist
const swapGain = 6; // so viele Felder muss ein Tausch bringen
const towerBudget = 10; // so viel behält der Bot am Hafen für den nächsten Turm

const seatIn = (seats: readonly PartySeat[], list: readonly number[]) => seats.filter((s) => list.includes(s.seat));
const best = <T,>(list: readonly T[], worth: (item: T) => number): T | undefined =>
  list.length ? list.reduce((a, b) => (worth(b) > worth(a) ? b : a)) : undefined;
// Wer vorn liegt: erst Perlen, dann Münzen
const lead = (s: PartySeat) => s.pearls * 100 + s.coins;
const leader = (seats: readonly PartySeat[]) => best(seats, lead);
const unguarded = (seats: readonly PartySeat[]) => seats.filter((s) => !s.shield);

// Wohin es gerade geht: zur Leuchtperle, sobald das Geld reicht, am Hafen zum lohnendsten Turm.
function target({ game: { board, pearl, price }, self }: Mind): { node: PartyNode; ready: boolean } {
  if (board.id !== "harbor") return { node: pearl!, ready: self.coins >= price };
  const rated = board.towers.map((tower) => {
    const node = towerSpots[tower.id].node;
    const { gain } = bestStake(tower, self.seat, self.coins);
    return { node, gain, worth: gain * patience ** distance(board, self.at, node) };
  });
  const top = best(rated, (r) => r.worth)!;
  return { node: top.node, ready: top.gain > 0 };
}
// Wer genau auf dem Ziel steht, muss einmal herum.
function away(board: PartyView["board"], from: PartyNode, to: PartyNode) {
  if (from !== to) return distance(board, from, to);
  return Math.min(...nextOf(board, from).map((next) => 1 + distance(board, next, to)));
}
// Feld nach so vielen Schritten auf dem kürzesten Weg zum Ziel
function ahead(board: PartyView["board"], from: PartyNode, goal: PartyNode, steps: number) {
  let at = from;
  for (let i = 0; i < steps; i++) at = best(nextOf(board, at), (next) => -distance(board, next, goal)) ?? at;
  return fieldOf(board.id, at).kind;
}
const landing: Partial<Record<string, number>> = { steal: 8, event: 5, bank: 5, tower: 3, blue: 3, versus: 2, shop: 1, summit: 0, red: -3 };

// Höchstens ein Gegenstand je Zug, der wirksamste zuerst
function chooseUse({ uses }: Ask<"roll">, mind: Mind): PartyAction {
  const { game, self, others } = mind;
  const { board } = game;
  const goal = target(mind);
  const far = away(board, self.at, goal.node);
  const has = (item: PartyItem) => uses.find((u) => u.item === item);
  const use = (found: PartyUse, extra: object = {}): PartyAction => ({ type: "item", item: found.item, ...extra });

  const whirl = has("whirl");
  if (whirl && goal.ready && far >= whirlFrom) {
    const tower = whirl.towers?.find((id) => towerSpots[id].node === goal.node);
    if (!whirl.towers || tower) return use(whirl, { tower });
  }
  const wish = has("wish");
  if (wish) {
    const most = wish.values!.at(-1)!;
    const worth = (steps: number) => landing[ahead(board, self.at, goal.node, steps)] ?? 0;
    // Sicher bis zum Ziel, oder genau auf einen Klau-Stand
    const reaching = goal.ready && far <= most ? wish.values!.filter((v) => v >= far) : [];
    const value = best(reaching, worth) ?? wish.values!.find((v) => ahead(board, self.at, goal.node, v) === "steal");
    if (value) return use(wish, { value });
  }
  const swap = has("swap");
  if (swap && goal.ready) {
    const closest = best(seatIn(others, swap.targets!), (s) => -away(board, s.at, goal.node))!;
    if (far - away(board, closest.at, goal.node) >= swapGain) return use(swap, { target: closest.seat });
  }
  const double = has("double");
  if (double && goal.ready && far > farAway) return use(double);
  const shield = has("shield");
  if (shield && (self.coins >= 8 || self.directPearls > 0)) return use(shield);
  const curse = has("curse");
  if (curse) {
    const victim = leader(unguarded(seatIn(others, curse.targets!)));
    if (victim && (lead(victim) >= lead(self) || self.items.length > 2)) return use(curse, { target: victim.seat });
  }
  if (double && far > farAway) return use(double);
  return { type: "roll" };
}

// Kauft nur, was neben der nächsten Perle oder dem nächsten Turm noch drin ist. Weit weg vom Ziel sitzt das Geld lockerer.
function chooseGoods({ offers }: Ask<"shop">, mind: Mind): PartyAction {
  const { game, self, others } = mind;
  const { board, price } = game;
  const goal = target(mind);
  const far = away(board, self.at, goal.node);
  const reserve = board.id === "harbor" ? towerBudget : far > 12 ? price / 2 : price;
  const last = game.round >= game.rounds; // Danach kommt kein Zug mehr, in dem etwas zu nutzen wäre.
  const wanted: Record<PartyItem, boolean> = {
    whirl: far >= whirlFrom,
    shield: !self.shield && (self.directPearls > 0 || self.coins >= 12),
    double: far > farAway,
    curse: others.some((s) => lead(s) > lead(self) && !s.shield),
    swap: others.some((s) => far - away(board, s.at, goal.node) >= swapGain),
    wish: true,
  };
  const order: PartyItem[] = ["whirl", "shield", "double", "curse", "swap", "wish"];
  const cost = (item: PartyItem) => offers.find((o) => o.item === item)?.price ?? Infinity;
  const item = last ? undefined : order.find((i) => wanted[i] && !self.items.includes(i) && self.coins - cost(i) >= reserve);
  return { type: "shop", item };
}

// Eine Perle ist die Gebühr immer wert, Sabotage nur, wenn der Turm dabei spürbar fällt. Sonst Münzen vom Reichsten ohne Schild.
function chooseLoot({ coins, pearls, raids, fee }: Ask<"steal">, { game: { board }, self, others }: Mind): PartyAction {
  const rich = leader(unguarded(seatIn(others, pearls)));
  if (rich && self.coins >= fee) return { type: "steal", loot: "pearl", target: rich.seat };
  if (board.id === "harbor" && self.coins >= fee) {
    const rated = board.towers
      .filter((t) => raids.includes(t.id) && !others.find((s) => s.seat === t.owner)?.shield)
      .map((tower) => {
        const after = raidIn(tower, raidCoins);
        const lost = tower.level - (after.owner === tower.owner ? after.level : 0);
        return { id: tower.id, gain: pearlWorth * (holding(after, self.seat) + robWeight * lost) - raidFee };
      });
    const top = best(rated, (r) => r.gain);
    if (top && top.gain > 0) return { type: "raid", tower: top.id };
  }
  const purses = seatIn(others, coins);
  const victim = best(unguarded(purses), (s) => s.coins) ?? best(purses, (s) => s.coins);
  return victim ? { type: "steal", loot: "coins", target: victim.seat } : { type: "skip" };
}

// Der Zuschuss kostet nichts: Er geht dorthin, wo fünf Münzen am meisten bewirken.
function chooseGrant({ game: { board }, self }: Mind): PartyAction | undefined {
  if (board.id !== "harbor") return;
  const top = best(board.towers, (tower) => {
    const after = investIn(tower, self.seat, grantCoins);
    const robbed = tower.owner !== self.seat && after.owner === self.seat ? tower.level : 0;
    // Bringt er noch keine Perle, zählt, wie wenig danach zum Übernehmen oder zur ersten Stufe fehlt.
    return pearlWorth * (holding(after, self.seat) - holding(tower, self.seat) + robWeight * robbed) - 0.1 * takeoverCost(after, self.seat) + 0.05 * stakeOf(after, self.seat);
  })!;
  return { type: "grant", tower: top.id };
}

// Beide Seiten gewinnen gleich oft. Mit dünnem Beutel bleibt der Einsatz klein, sonst trifft er die Person, die vorn liegt.
function chooseRival({ rivals }: Ask<"versus">, { self, others }: Mind): PartyAction {
  const free = rivals.find((r) => r.bank);
  const top = leader(others)!;
  const rival = rivals.find((r) => r.seat === top.seat && !r.bank) ?? free ?? rivals[0];
  const brave = self.coins >= 20 || self.pearls < top.pearls;
  return { type: "versus", target: rival.seat, stake: brave ? rival.stakes.at(-1)! : rival.stakes[0] };
}

export function suggest(game: PartyView): PartyAction | undefined {
  const { me, seats, active, price, board, left = 0, round, rounds } = game;
  const ask = me?.ask;
  if (!ask || active === undefined) return;
  // Im Duell fragt der Server auch, wer nicht am Zug ist.
  if (ask.kind === "draw") return { type: "draw" };
  if (ask.kind === "pearl") return { type: "pearl", buy: true };
  const self = seats.find((s) => s.seat === active)!;
  const mind: Mind = { game, self, others: seats.filter((s) => s !== self) };
  const { coins } = self;
  switch (ask.kind) {
    case "roll":
      return chooseUse(ask, mind);
    case "shop":
      return chooseGoods(ask, mind);
    case "steal":
      return chooseLoot(ask, mind);
    case "versus":
      return chooseRival(ask, mind);
    case "grant":
      return chooseGrant(mind);
    // Wer schon auf der Seite der Perle steht (das Zollhaus führt nach Osten), lässt die anderen zahlen.
    case "toll": {
      const east = (node: PartyNode) => fieldOf(board.id, node).x >= 0;
      return { type: "toll", value: game.pearl && east(self.at) === east(game.pearl) ? 10 : 0 };
    }
    case "tower": {
      const tower = board.id === "harbor" ? board.towers.find((t) => t.id === ask.tower) : undefined;
      return { type: "invest", amount: tower ? stake(tower, active, coins, rounds - round) : 0 };
    }
  }
  if (board.id === "harbor") {
    const rated = ask.options.map((way) => ({ to: way.to, worth: appeal(board, active, coins, way) }));
    return { type: "path", to: rated.reduce((a, b) => (b.worth > a.worth ? b : a)).to };
  }
  // Der Risiko-Pfad lohnt sich, solange der Berg nach dieser Runde ruhig bleibt. Sonst nur mit genug Münzen für den
  // Gipfel und genug Schritten, um noch in diesem Zug drüben anzukommen.
  const daring = (risk: number) => board.id !== "volcano" || board.rumbleLeft > 1 || (coins >= price && left > risk);
  const cost = ({ toll = 0, risk = 0, distance }: PartyPath) =>
    distance + (toll && coins - toll < price ? tollWeight : 0) + (risk && !daring(risk) ? riskWeight : 0);
  return { type: "path", to: ask.options.reduce((a, b) => (cost(b) < cost(a) ? b : a)).to };
}
