// Ebbe & Flut: Entscheidungen auf dem Brett. Bots und abgelaufene Fristen nutzen dieselbe Stelle, und beide sehen nur
// die Ansicht des eigenen Platzes.
import { distance, type PartyAction, type PartyPath, type PartyView } from "../../shared/party.ts";
import {
  investIn,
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

export function suggest({ me, seats, active, price, board, left = 0, round, rounds }: PartyView): PartyAction | undefined {
  const ask = me?.ask;
  if (!ask || active === undefined) return;
  if (ask.kind === "roll") return { type: "roll" };
  if (ask.kind === "pearl") return { type: "pearl", buy: true };
  const coins = seats.find((s) => s.seat === active)?.coins ?? 0;
  if (ask.kind === "tower") {
    const tower = board.id === "harbor" ? board.towers.find((t) => t.id === ask.tower) : undefined;
    return { type: "invest", amount: tower ? stake(tower, active, coins, rounds - round) : 0 };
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
  const best = ask.options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return { type: "path", to: best.to };
}
