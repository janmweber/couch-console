// UNO: einzige Projektion des Spielstands. Sie bekommt nur die Hand des angefragten Platzes, nie den Nachziehstapel.
import {
  type AssetManifest,
  type Can,
  type ColorId,
  type HandCard,
  type Laid,
  type Mode,
  type PublicEdition,
  type Result,
  type Rules,
  type Seat,
  type Token,
  type TokenChoice,
  type UnoEvent,
  type UnoPhase,
  type UnoView,
} from "../../shared/uno.ts";
import type { Edition } from "./editions.ts";

const logLength = 12;
const discardLength = 5;

export type Snapshot = {
  id: string;
  step: number;
  paused: boolean;
  phase: UnoPhase;
  mode: Mode;
  editions: readonly Edition[];
  edition: Edition;
  rules: Rules;
  assets: AssetManifest;
  picks: ReadonlyMap<number, string>; // Figurenwahl vor dem Start
  seats: Seat[];
  actor?: number;
  direction: 1 | -1;
  color?: ColorId;
  penalty: number;
  choosing: "color" | "target";
  discard: (Laid & { seat?: number })[];
  pileCount: number;
  owed?: { seat: number; n: number; open: boolean };
  clock?: { left: number; total: number };
  log: readonly UnoEvent[];
  results?: Result[];
  reason?: UnoView["reason"];
  // Nur vom angefragten Platz
  own: { hand: HandCard[]; drawn?: number; called: boolean; can: Can };
};

const faces = new WeakMap<Edition, PublicEdition>();
function publicEdition(edition: Edition): PublicEdition {
  let face = faces.get(edition);
  if (!face) {
    const { layers: _, ...rest } = edition;
    faces.set(edition, (face = rest));
  }
  return face;
}

// Figuren, die der Fernseher auch zeigen kann. Fehlt eine Datei, stünde dort ohnehin nur die eigene Figur.
export const usableTokens = ({ tokens }: Edition, assets: AssetManifest): Token[] =>
  tokens === "cast" ? [] : tokens.list.filter((token) => token.type === "cast" || assets.tokens[token.id]);

// Kacheln der Figurenwahl. Mit nur einer Figur oder fester Verteilung gibt es nichts zu wählen.
function choices({ edition, assets, picks }: Snapshot, seat: number): TokenChoice[] | undefined {
  const list = usableTokens(edition, assets);
  if (list.length < 2 || (edition.tokens !== "cast" && edition.tokens.assign === "seat")) return;
  return list.map((token) => {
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

export function project(state: Snapshot, seat: number): UnoView {
  const { phase, edition, assets, seats, own } = state;
  const setup = phase === "setup";
  const playing = seats.some((s) => s.seat === seat);
  return {
    id: state.id,
    step: state.step,
    paused: state.paused,
    phase,
    setup: { edition: edition.id, mode: state.mode },
    editions: setup ? state.editions.map(({ id, name, subtitle }) => ({ id, name, subtitle })) : undefined,
    tokens: setup ? choices(state, seat) : undefined,
    edition: publicEdition(edition),
    rules: state.rules,
    assets: seat === 0 ? assets : { cards: assets.cards },
    seats,
    actor: state.actor,
    direction: state.direction,
    color: state.color,
    penalty: state.penalty,
    top: state.discard.at(-1),
    discard: state.discard.slice(-discardLength).map(({ n, card, color }) => ({ n, card, color })),
    pileCount: state.pileCount,
    owed: state.owed,
    choosing: phase === "choose" ? state.choosing : undefined,
    // Die Frist nach dem Ziehen hängt daran, ob die Karte passt. Sie steht deshalb nur auf dem eigenen Handy.
    clock: phase === "drawn" && state.actor !== seat ? undefined : state.clock,
    log: state.log.slice(-logLength),
    results: state.results,
    reason: state.reason,
    me: seat
      ? {
          seat,
          spectator: !setup && !playing,
          hand: own.hand,
          drawn: own.drawn,
          called: own.called || undefined,
          can: own.can,
        }
      : undefined,
  };
}
