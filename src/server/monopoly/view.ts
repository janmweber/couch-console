// Monopoly: einzige Projektion des Spielstands. Bekommt nur den öffentlichen Stand, nie Kartenstapel oder Zufallsquelle.
import {
  worth,
  type AssetManifest,
  type Auction,
  type Can,
  type Debt,
  type Deed,
  type DeckId,
  type Dice,
  type EndReason,
  type LogEntry,
  type MonopolyMode,
  type MonopolyPhase,
  type MonopolyView,
  type Move,
  type PublicEdition,
  type Seat,
  type TokenChoice,
  type Trade,
} from "../../shared/monopoly.ts";
import type { Edition } from "./editions.ts";

const logLength = 8;

export type Snapshot = {
  id: string;
  step: number;
  paused: boolean;
  phase: MonopolyPhase;
  mode: MonopolyMode;
  editions: readonly Edition[];
  edition: Edition;
  assets: AssetManifest;
  picks: ReadonlyMap<number, string>; // gewählte Figur je Platz
  round: number;
  rounds?: number;
  actor?: number;
  doubles: number;
  dice?: Dice;
  clock?: { left: number; total: number };
  seats: Omit<Seat, "worth">[];
  deeds: Record<number, Deed>;
  move?: Move;
  card?: { n: number; deck: DeckId; text: string; seat: number };
  notice?: LogEntry;
  auction?: Auction;
  trade?: Trade;
  debt?: Debt;
  owed: ReadonlyMap<number, number>; // offene Schulden je Platz
  log: readonly LogEntry[];
  reason?: EndReason;
  can: Can; // des angefragten Platzes
};

const faces = new WeakMap<Edition, PublicEdition>();
function publicEdition(edition: Edition): PublicEdition {
  let face = faces.get(edition);
  if (!face) {
    const { cards: _, layers: __, ...rest } = edition;
    faces.set(edition, (face = rest));
  }
  return face;
}

// Kacheln der Figurenwahl. Mit nur einer Figur oder fester Verteilung gibt es nichts zu wählen.
function choices({ edition: { tokens }, assets, picks }: Snapshot, seat: number): TokenChoice[] | undefined {
  if (tokens === "cast" || tokens.assign === "seat" || tokens.list.length < 2) return;
  return tokens.list.map((token) => {
    const { id, name, type } = token;
    return {
      id,
      name,
      cast: type === "cast" ? true : undefined,
      image: type === "standee" ? assets.tokens[id] : undefined,
      icon: type === "glb" ? token.icon : undefined,
      takenBy: type === "cast" ? undefined : [...picks].find(([, picked]) => picked === id)?.[0],
      mine: picks.get(seat) === id ? true : undefined,
    };
  });
}

// Wer noch spielt, steht nach Vermögen vorn; danach die Ausgeschiedenen, zuletzt gefallene zuerst.
function ranking(seats: readonly Seat[]) {
  const ahead = (a: Seat, b: Seat) =>
    a.out === undefined || b.out === undefined
      ? a.out === undefined && (b.out !== undefined || a.worth > b.worth)
      : a.out > b.out;
  return seats
    .map((s) => ({ seat: s.seat, rank: 1 + seats.filter((other) => ahead(other, s)).length, worth: s.worth }))
    .sort((a, b) => a.rank - b.rank || a.seat - b.seat);
}

export function project(state: Snapshot, seat: number): MonopolyView {
  const { phase, edition, round, rounds, doubles } = state;
  const setup = phase === "setup";
  const seats = state.seats.map((s) => ({
    ...s,
    worth: worth(edition, state.deeds, s.seat, s.cash) - (state.owed.get(s.seat) ?? 0),
  }));
  return {
    id: state.id,
    step: state.step,
    paused: state.paused,
    phase,
    setup: { edition: edition.id, mode: state.mode },
    editions: setup ? state.editions.map(({ id, title, note }) => ({ id, title, note })) : undefined,
    tokens: setup ? choices(state, seat) : undefined,
    edition: publicEdition(edition),
    assets: seat === 0 ? state.assets : undefined,
    round,
    rounds,
    lastRound: rounds && round === rounds && phase !== "finished" ? true : undefined,
    actor: state.actor,
    doubles,
    again: phase === "turn" && doubles > 0,
    // Die Augen rollender Würfel kennt nur der Fernseher, sonst verrät das Handy den Wurf.
    dice: seat !== 0 && phase === "rolling" ? null : state.dice && [...state.dice],
    clock: state.clock,
    seats,
    deeds: Object.fromEntries(Object.entries(state.deeds).map(([index, deed]) => [index, { ...deed }])),
    move: state.move,
    card: phase === "card" ? state.card : undefined,
    notice: phase === "notice" ? state.notice : undefined,
    auction: phase === "auction" ? state.auction : undefined,
    trade: phase === "trade" ? state.trade : undefined,
    debt: phase === "debt" ? state.debt : undefined,
    log: state.log.slice(-logLength),
    results: phase === "finished" ? ranking(seats) : undefined,
    reason: phase === "finished" ? state.reason : undefined,
    me: seat ? { seat, spectator: !setup && !seats.some((s) => s.seat === seat), can: state.can } : undefined,
  };
}

