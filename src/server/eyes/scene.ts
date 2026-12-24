// Augen auf!: Bauplan einer Runde (Spec 2.1 und 2.2). Rein und deterministisch: gleicher Rng, gleiche Runde.
import { characters } from "../../shared/protocol.ts";
import {
  levels,
  quiet,
  type EyesAct,
  type EyesActKind,
  type EyesActor,
  type EyesItem,
  type EyesPass,
  type EyesPlan,
  type EyesProp,
  type EyesSet,
  type EyesSign,
  type EyesStage,
  type EyesTask,
  type EyesWear,
} from "../../shared/eyes.ts";
import { sets, signNames, wearNames, type SlotKind } from "../../shared/eyesSets.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";
import { drawColor, makeAsk, type Ask } from "./ask.ts";

export type Round = { a: EyesPlan; ask: Ask };

const actMs: Record<EyesActKind, number> = { steal: 3_400, topple: 2_800, drop: 2_000, juggle: 2_800, dance: 2_600 };
const passMs = 2_800;

const between = (rng: Rng, [min, max]: readonly [number, number]) => min + rng.int(max - min + 1);

// Verteilt Dauern auf die Zeit zwischen den Vorhängen. Passen sie nicht hintereinander, überlappen sie.
function schedule(rng: Rng, sight: number, lengths: number[]) {
  const end = sight - quiet.after;
  const room = (end - quiet.before) / lengths.length;
  return lengths.map((ms, i) => {
    const from = Math.min(quiet.before + room * i, end - ms);
    return Math.round(from + rng.int(Math.max(1, Math.floor(Math.min(room, end - from) - ms))));
  });
}

export function makePlan(rng: Rng, set: EyesSet, stage: EyesStage): EyesPlan {
  const level = levels[stage];
  const plan = sets[set];
  const free = new Map<SlotKind, number[]>();
  for (const at of shuffle(rng, plan.slots.map((_, i) => i))) {
    const { on } = plan.slots[at];
    free.set(on, [...(free.get(on) ?? []), at]);
  }
  const take = (kinds: readonly SlotKind[]) => {
    for (const on of shuffle(rng, kinds)) {
      const at = free.get(on)?.pop();
      if (at !== undefined) return at;
    }
  };

  // Figuren und Ereignisse. Jede Figur tut höchstens eins, jedes Ereignis kommt höchstens einmal vor.
  const actors: EyesActor[] = shuffle(rng, characters.map((_, who) => who))
    .slice(0, level.actors)
    .map((who) => ({ who, at: take(["actor"])! }));
  const wears = shuffle(rng, Object.keys(wearNames) as EyesWear[]);
  for (const actor of shuffle(rng, actors).slice(0, 1 + rng.int(2))) actor.wears = wears.pop();
  const kinds = shuffle(rng, Object.keys(actMs) as EyesActKind[]).slice(0, level.acts);
  const doers = shuffle(rng, actors);

  const items: EyesItem[] = [];
  const add = (item: Omit<EyesItem, "id">) => items.push({ id: items.length, ...item }) - 1;
  const signs = Object.keys(signNames) as EyesSign[];
  const addProp = (kind: EyesProp) => {
    const { on, tint } = plan.props[kind]!;
    const at = take(on);
    if (at === undefined) return;
    return add({
      kind,
      at,
      ...(tint && { color: drawColor(rng) }),
      ...(kind === "schild" && { sign: signs[rng.int(signs.length)] }),
    });
  };
  const cake = addProp("kuchen");
  const vase = kinds.includes("topple") ? addProp("vase") : undefined;
  for (const kind of shuffle(rng, Object.keys(plan.props) as EyesProp[])) {
    if (items.length >= level.props) break;
    if (!items.some((i) => i.kind === kind)) addProp(kind);
  }

  const starts = schedule(rng, level.sight, kinds.map((kind) => actMs[kind]));
  const acts: EyesAct[] = kinds.map((kind, i) => ({
    kind,
    who: doers[i].who,
    ...(kind === "steal" && { item: cake }),
    ...(kind === "topple" && { item: vase }),
    t: starts[i],
    ms: actMs[kind],
  }));

  // Tiere: jede Art mindestens zweimal, sonst lohnt das Zählen nicht.
  const species = shuffle(rng, plan.pets).slice(0, level.species);
  const herd = species.flatMap((kind) => [kind, kind]);
  const pets = Math.max(herd.length, between(rng, level.pets));
  while (herd.length < pets) herd.push(species[rng.int(species.length)]);
  for (const kind of herd) add({ kind, at: take(["pet"])! });

  // Ballons: eine Farbe sicher mehrfach, die übrigen gemischt.
  const main = drawColor(rng);
  const balloons = between(rng, level.balloons);
  for (let i = 0; i < balloons; i++) add({ kind: "ballon", at: take(["air"])!, color: i < 2 ? main : drawColor(rng) });

  const vehicles = shuffle(rng, plan.vehicles).slice(0, level.passes);
  const passStarts = schedule(rng, level.sight, vehicles.map(() => passMs));
  const passes: EyesPass[] = vehicles.map((kind, i) => ({
    kind,
    color: drawColor(rng),
    dir: rng.int(2) ? 1 : -1,
    t: passStarts[i],
    ms: passMs,
  }));

  // Neu gemischt und nummeriert, damit weder Reihenfolge noch ID etwas verrät.
  const order = shuffle(rng, items.map((i) => i.id));
  const renamed = new Map(order.map((old, id) => [old, id]));
  return {
    set,
    ms: level.sight,
    items: order.map((old, id) => ({ ...items[old], id })),
    actors,
    acts: acts
      .map((act) => (act.item === undefined ? act : { ...act, item: renamed.get(act.item)! }))
      .sort((a, b) => a.t - b.t),
    passes: passes.sort((a, b) => a.t - b.t),
  };
}

// Wirft nie: Eine Ausnahme im Takt der Partie beendete den ganzen Server.
export function makeRound(rng: Rng, set: EyesSet, stage: EyesStage, task: EyesTask): Round {
  for (let attempt = 0; attempt < 20; attempt++) {
    const a = makePlan(rng, set, stage);
    const ask = makeAsk(rng, a, task);
    if (ask) return { a, ask };
  }
  // Ballons gibt es immer, ihre Gesamtzahl steht fest.
  const a = makePlan(rng, set, stage);
  const ids = a.items.filter((i) => i.kind === "ballon").map((i) => i.id);
  const claims = [0, 1, 2, 3].map((i) => ({ is: "count", kind: "ballon", n: ids.length + i }) as const);
  return {
    a,
    ask: {
      task: "count",
      text: "Wie viele Luftballons waren zu sehen?",
      options: claims.map(({ n }) => ({ text: String(n) })),
      claims,
      correct: 0,
      target: { type: "items", ids },
    },
  };
}
