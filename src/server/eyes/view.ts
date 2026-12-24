// Augen auf!: baut jede Ansicht Feld für Feld auf (Spec 3.4). Was eine Phase noch nicht zeigen darf, bekommt die
// Projektion gar nicht erst übergeben; wann welche läuft, entscheidet allein Eyes.view().
import {
  answerMs,
  minPlayers,
  type EyesBeat,
  type EyesItem,
  type EyesOption,
  type EyesPlan,
  type EyesReveal,
  type EyesTarget,
  type EyesView,
} from "../../shared/eyes.ts";
import type { Eyes, Lock, Player } from "./eyes.ts";

export function projectPublic(game: Eyes, locked: ReadonlySet<number>): EyesView {
  const { phase } = game;
  const setup = phase === "setup";
  const people = setup ? game.roster().map((p) => ({ ...p, points: 0 })) : game.players;
  const ready = people.filter((p) => game.online(p.seat)).length;
  const top = Math.max(...game.players.map((p) => p.points));
  return {
    id: game.id,
    step: game.step,
    phase,
    round: game.round,
    rounds: game.rounds,
    finale: !setup && game.finale,
    paused: game.paused,
    clock: phase === "answer" ? { left: Math.max(0, answerMs - game.elapsed), total: answerMs } : undefined,
    seats: people.map((p) => ({
      seat: p.seat,
      name: p.name,
      character: p.character,
      online: game.online(p.seat),
      points: p.points,
      locked: locked.has(p.seat),
    })),
    problem: setup && ready < minPlayers ? "Zwei verbundene Mitspieler benötigt." : undefined,
    champions: phase === "finished" ? game.players.filter((p) => p.points === top).map((p) => p.seat) : undefined,
  };
}

const copyItem = ({ id, kind, at, color, sign }: EyesItem): EyesItem => ({ id, kind, at, color, sign });
const copyPlan = ({ set, items, actors, acts, passes }: EyesPlan): EyesPlan => ({
  set,
  items: items.map(copyItem),
  actors: actors.map(({ who, at, wears }) => ({ who, at, wears })),
  acts: acts.map(({ kind, who, item, t, ms }) => ({ kind, who, item, t, ms })),
  passes: passes.map(({ kind, color, dir, t, ms }) => ({ kind, color, dir, t, ms })),
});

// Immer nur der Plan, der gerade zu sehen ist. Ob ein zweiter folgt und wie lange dieser steht, verrät die Ansicht nicht.
export const projectStage = (beat: EyesBeat, elapsed: number, plan: EyesPlan): NonNullable<EyesView["stage"]> => ({
  beat,
  elapsed,
  plan: copyPlan(plan),
});

export const projectAsk = (text: string, options: readonly EyesOption[]): NonNullable<EyesView["ask"]> => ({
  text,
  options: options.map(({ text, color, character }) => ({ text, color, character })),
});

export const projectReveal = (
  correct: number,
  settled: boolean,
  players: readonly Player[],
  locks: ReadonlyMap<number, Lock>,
): EyesReveal => ({
  correct,
  settled,
  answers: players.map(({ seat }) => ({ seat, choice: locks.get(seat)?.choice, points: locks.get(seat)?.points ?? 0 })),
});

export const projectScene = (
  a: EyesPlan,
  b: EyesPlan | undefined,
  target: EyesTarget,
  elapsed: number,
): NonNullable<EyesReveal["scene"]> => ({
  a: copyPlan(a),
  b: b && copyPlan(b),
  target,
  elapsed,
});
