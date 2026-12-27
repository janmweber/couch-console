// Monopoly-Bot (Spec 6.6): kauft, bietet, baut, handelt und tilgt Schulden. Sieht nur `view(seat)` und wählt nur, was
// `me.can` erlaubt. Jede Aktion ändert den Stand oder beendet die Phase, dahinter liegen die Fristen des Servers.
import {
  boardSize,
  family,
  houseCost,
  isProperty,
  mortgageOf,
  nextRelief,
  ownedBy,
  ownsFamily,
  raisable,
  redeemCost,
  rentOf,
  tradable,
  tradeProblem,
  type Bundle,
  type Deeds,
  type MonopolyAction,
  type MonopolyView,
  type PublicEdition,
} from "../../../shared/monopoly.ts";
import type { BotCue, TurnAdapter } from "../types.ts";

const usualRoll = 7;
const askAgain = 4; // Runden, bis er nach demselben Feld noch einmal fragt
type Memory = { offered: number; asked: Map<number, number> }; // Runde des letzten Angebots, insgesamt und je Feld
type Move = { action: MonopolyAction; delay: BotCue["delay"] };

const seatIn = ({ seats }: MonopolyView, seat: number) => seats.find((s) => s.seat === seat)!;
const priceOf = ({ tiles }: PublicEdition, index: number) => {
  const tile = tiles[index];
  return isProperty(tile) ? tile.price : 0;
};
const best = <T>(list: readonly T[], score: (item: T) => number) =>
  list.reduce<T | undefined>((top, item) => (top === undefined || score(item) > score(top) ? item : top), undefined);

// Geld, das für die nächsten Felder in der Hinterhand bleiben soll.
function reserve({ edition, deeds, seats }: MonopolyView, seat: number) {
  const from = seats.find((s) => s.seat === seat)!.tile;
  const rents = Array.from({ length: 12 }, (_, i) => {
    const index = (from + 1 + i) % boardSize;
    return deeds[index]?.owner === seat ? 0 : rentOf(edition, deeds, index, usualRoll);
  });
  return Math.max(edition.rules.salary, 0.6 * Math.max(...rents));
}

// Fehlt dieser Person nur noch dieses eine Feld?
const completes = (game: MonopolyView, seat: number, index: number) =>
  family(game.edition, index).every((i) => i === index || game.deeds[i]?.owner === seat);

function wants(game: MonopolyView, seat: number) {
  const { edition } = game;
  const { tile: index, cash } = seatIn(game, seat);
  // Die letzte Karte einer Gruppe nimmt er immer.
  return completes(game, seat, index) || cash - priceOf(edition, index) >= reserve(game, seat) / 2;
}

// ---------- Auktion ----------

function bidOn(game: MonopolyView, seat: number): MonopolyAction {
  const { edition, deeds, seats } = game;
  const { n, tile } = game.auction!;
  const { cash } = seatIn(game, seat);
  const factor = completes(game, seat, tile)
    ? 1.6
    : family(edition, tile).some((i) => deeds[i]?.owner === seat)
      ? 1.3
      : seats.some((s) => s.seat !== seat && s.out === undefined && completes(game, s.seat, tile))
        ? 1.2
        : 1;
  const limit = Math.min(priceOf(edition, tile) * factor, cash - reserve(game, seat) / 2);
  const bids = game.me!.can.bids ?? [];
  // Weit unter der Grenze in großen Schritten, damit es flott bleibt, danach nur noch im kleinsten.
  const to = bids.filter((bid) => bid <= 0.7 * limit).at(-1) ?? bids.find((bid) => bid <= limit);
  return to === undefined ? { type: "pass", n } : { type: "bid", n, to };
}

// ---------- Handel ----------

// Was der Besitz einer Person wert ist. Zusammenhängende Gruppen zählen mehr, Hypotheken weniger.
function assets(edition: PublicEdition, deeds: Deeds, seat: number) {
  return ownedBy(deeds, seat).reduce((sum, index) => {
    const mates = family(edition, index).filter((i) => i !== index && deeds[i]?.owner === seat).length;
    const land = priceOf(edition, index) * (ownsFamily(edition, deeds, seat, index) ? 1.8 : mates ? 1.2 : 1);
    return sum + land - (deeds[index].mortgaged ? redeemCost(edition, index) : 0) + deeds[index].level * houseCost(edition, index);
  }, 0);
}
const extras = ({ cash, pardons }: Bundle, { edition }: MonopolyView) => cash + pardons * edition.rules.bail;

function moved(deeds: Deeds, tiles: readonly number[], owner: number): Deeds {
  return { ...deeds, ...Object.fromEntries(tiles.map((i) => [i, { ...deeds[i], owner }])) };
}
function without(deeds: Deeds, tiles: readonly number[]): Deeds {
  return Object.fromEntries(Object.entries(deeds).filter(([i]) => !tiles.includes(Number(i))));
}

// Nimmt an, wenn er mindestens 10 % mehr bekommt, als er gibt. Eine Gruppe macht er anderen nur komplett, wenn er selbst
// eine komplettiert.
function fair(game: MonopolyView, seat: number): boolean {
  const { edition, deeds } = game;
  const { from, give, get } = game.trade!;
  const after = moved(moved(deeds, give.tiles, seat), get.tiles, from);
  const helps = (who: number, tiles: number[]) =>
    tiles.some((i) => edition.tiles[i].type === "street" && ownsFamily(edition, after, who, i));
  if (helps(from, get.tiles) && !helps(seat, give.tiles)) return false;
  const { cash } = seatIn(game, seat);
  if (get.cash && cash + give.cash - get.cash < reserve(game, seat) / 2) return false;
  const base = assets(edition, without(deeds, get.tiles), seat);
  const got = assets(edition, after, seat) - base + extras(give, game);
  const gave = assets(edition, deeds, seat) - base + extras(get, game);
  return got >= 1.1 * gave;
}

// Fragt nach dem letzten fehlenden Feld einer Gruppe, gegen ein entbehrliches Feld, Geld oder beides.
function proposal(game: MonopolyView, seat: number, { offered, asked }: Memory): MonopolyAction | undefined {
  const { edition, deeds, round } = game;
  const partners = game.me!.can.partners;
  if (!partners || offered === round) return;
  const me = seatIn(game, seat);
  const spare = me.cash - reserve(game, seat);
  for (const index of ownedBy(deeds, seat)) {
    if (edition.tiles[index].type !== "street") continue;
    const missing = family(edition, index).filter((i) => deeds[i]?.owner !== seat);
    const [tile] = missing;
    const owner = deeds[tile]?.owner;
    if (missing.length !== 1 || owner === undefined || !partners.includes(owner) || !tradable(edition, deeds, tile)) continue;
    if (round - (asked.get(tile) ?? -askAgain) < askAgain) continue;
    const loose = ownedBy(deeds, seat).filter(
      (i) => tradable(edition, deeds, i) && family(edition, i).every((other) => other === i || deeds[other]?.owner !== seat),
    );
    // Am liebsten ein Feld, das auch der anderen Person die Gruppe schließt, sonst das wertvollste entbehrliche.
    const swap = best(loose, (i) => (completes(game, owner, i) ? 10_000 : 0) + priceOf(edition, i));
    const goal = 1.6 * priceOf(edition, tile);
    const options = [swap === undefined ? [] : [swap], []];
    for (const tiles of options) {
      const cash = Math.max(0, Math.ceil((goal - tiles.reduce((sum, i) => sum + priceOf(edition, i), 0)) / 10) * 10);
      const give: Bundle = { tiles, cash, pardons: 0 };
      const get: Bundle = { tiles: [tile], cash: 0, pardons: 0 };
      if (cash > Math.max(0, spare) || tradeProblem(edition, deeds, me, seatIn(game, owner), give, get)) continue;
      return { type: "offer", to: owner, give, get };
    }
  }
}

// ---------- Bauen und Schulden ----------

function invest(game: MonopolyView, seat: number): MonopolyAction | undefined {
  const { edition, deeds } = game;
  const { build, redeem } = game.me!.can;
  const { cash } = seatIn(game, seat);
  const keep = reserve(game, seat);
  // Erst überall drei Häuser, dann weiter. Zuerst, was die Miete je Betrag am meisten hebt.
  const site = best(
    build.filter((i) => cash - houseCost(edition, i) >= keep),
    (i) => {
      const { owner, level } = deeds[i];
      const higher = rentOf(edition, { ...deeds, [i]: { owner, level: level + 1 } }, i, usualRoll);
      return (level < 3 ? 1_000_000 : 0) + (higher - rentOf(edition, deeds, i, usualRoll)) / Math.max(1, houseCost(edition, i));
    },
  );
  if (site !== undefined) return { type: "build", tile: site, to: deeds[site].level + 1 };
  // Großer Abstand zur Reserve, sonst ginge dasselbe Feld ständig hin und her.
  const back = best(
    redeem.filter((i) => cash - redeemCost(edition, i) >= 3 * keep),
    (i) => (ownsFamily(edition, deeds, seat, i) ? 1_000_000 : 0) + mortgageOf(edition, i),
  );
  if (back !== undefined) return { type: "redeem", tile: back };
}

function relieve(game: MonopolyView, seat: number): MonopolyAction {
  const { edition, deeds, debt } = game;
  const { can } = game.me!;
  if (can.pay) return { type: "pay" };
  if (seatIn(game, seat).cash + raisable(edition, deeds, seat) < debt!.amount) return { type: "bankrupt" };
  const relief = nextRelief(edition, deeds, seat);
  if (!relief || !can[relief.type].includes(relief.tile)) return { type: "bankrupt" };
  const { type, tile } = relief;
  return type === "sell" ? { type, tile, to: relief.to } : { type, tile };
}

// ---------- Zug ----------

// Solange viel zu kaufen ist, kostet jeder Zug im Gefängnis Grundstücke. Später sitzt er die Strafe ab.
function hurried({ edition, deeds }: MonopolyView) {
  const lots = edition.tiles.flatMap((tile, i) => (isProperty(tile) ? [i] : []));
  return lots.filter((i) => !deeds[i]).length > 0.4 * lots.length;
}

function choose(game: MonopolyView, seat: number, memory: Memory): Move | undefined {
  const can = game.me?.can;
  if (!can) return;
  const { phase } = game;
  const move = (action: MonopolyAction, delay: Move["delay"] = "think"): Move => ({ action, delay });
  if (can.pass) return move(bidOn(game, seat));
  // Angebote und Karten sollen am Fernseher lesbar bleiben.
  if (can.answer) return move({ type: "answer", n: game.trade!.n, accept: fair(game, seat) }, "read");
  if (can.bankrupt) return move(relieve(game, seat));
  if (phase === "buy" && can.decline) return move({ type: can.buy && wants(game, seat) ? "buy" : "decline" });
  if (game.actor === seat && (phase === "turn" || phase === "manage")) {
    const spend = invest(game, seat);
    if (spend) return move(spend, 350);
    const offer = phase === "manage" ? proposal(game, seat, memory) : undefined;
    if (offer) return move(offer);
  }
  if (can.pardon && hurried(game)) return move({ type: "pardon" });
  if (can.bail && hurried(game)) return move({ type: "bail" });
  if (can.roll) return move({ type: "roll" });
  if (can.next) return move({ type: "next" }, "read");
  if (can.end) return move({ type: "end" });
}

export const monopoly: TurnAdapter<MonopolyView, Memory> = {
  memory: () => ({ offered: 0, asked: new Map() }),
  cue({ game, seat, memory }) {
    const move = game.paused ? undefined : choose(game, seat, memory);
    // Bauen andere nebenbei, bleibt die Entscheidung gleich und die Denkzeit läuft weiter.
    return move && { key: game.step + JSON.stringify(move.action), delay: move.delay };
  },
  act({ game, seat, memory }) {
    const action = game.paused ? undefined : choose(game, seat, memory)?.action;
    if (!action) return;
    if (action.type === "offer") {
      memory.offered = game.round;
      memory.asked.set(action.get.tiles[0], game.round);
    }
    return ["monopoly", game.id, game.step, action];
  },
};
