// Augen auf!: Bauplan einer Runde (Spec 2.1 und 2.2). Rein und deterministisch: gleicher Rng, gleiche Runde.
import { characters } from "../../shared/protocol.ts";
import {
  balloonGroups,
  colorGroups,
  levels,
  pools,
  quiet,
  stageOf,
  type EyesAct,
  type EyesActKind,
  type EyesActor,
  type EyesColor,
  type EyesItem,
  type EyesKind,
  type EyesPass,
  type EyesPlan,
  type EyesProp,
  type EyesRounds,
  type EyesSet,
  type EyesSign,
  type EyesStage,
  type EyesTask,
  type EyesWear,
} from "../../shared/eyes.ts";
import { sets, signNames, wearNames, type SlotKind } from "../../shared/eyesSets.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";
import { drawColor, isProp, makeAsk, pick, type Ask } from "./ask.ts";

// `sight`: Sichtzeiten in ms. `b` fehlt, wenn es nichts zu vergleichen gibt.
export type Round = { a: EyesPlan; b?: EyesPlan; ask: Ask; sight: { a: number; b: number } };

const actMs: Record<EyesActKind, number> = {
  steal: 3_400,
  topple: 2_800,
  drop: 2_000,
  release: 3_000,
  juggle: 2_800,
  dance: 2_600,
  hop: 2_200,
};
const briefMs = 2_000; // Ereignis und Durchfahrt im Vergleich, wo Szene A kurz ist
const gapMs = 900; // Abstand zweier Fahrzeuge, damit sie auf derselben Spur nicht ineinander stehen
const apart = 2; // so viele Meter rückt eine umgesetzte Figur mindestens

export const isCompare = (task: EyesTask) => task === "missing" || task === "diff";
const between = (rng: Rng, [min, max]: readonly [number, number]) => min + rng.int(max - min + 1);

// Nächste Aufgabe aus dem Topf der Stufe, nie dieselbe wie zuvor. Ein Ereignis und ein Vergleich gehören in jede Partie;
// wird es dafür knapp, kommt nur noch infrage, was fehlt.
export function nextTask(rng: Rng, rounds: EyesRounds, played: readonly EyesTask[]): EyesTask {
  const round = played.length + 1;
  const fresh = pools[stageOf(round, rounds)].filter((task) => task !== played.at(-1));
  const needs = [(task: EyesTask) => task === "event", isCompare].filter((need) => !played.some(need));
  const due = rounds - round < needs.length ? fresh.filter((task) => needs.some((need) => need(task))) : [];
  return pick(rng, due.length ? due : fresh);
}

// Verteilt Ereignisse auf die Zeit zwischen den Vorhängen. Passen sie nicht hintereinander, überlappen sie.
function schedule(rng: Rng, sight: number, lengths: number[]) {
  const end = sight - quiet.after;
  const room = (end - quiet.before) / lengths.length;
  return lengths.map((ms, i) => {
    const from = Math.min(quiet.before + room * i, end - ms);
    return Math.round(from + rng.int(Math.max(1, Math.floor(Math.min(room, end - from) - ms))));
  });
}

// Durchfahrten in zufälligem, aber ausreichendem Abstand.
function traffic(rng: Rng, sight: number, ms: number, count: number) {
  const spare = Math.max(0, sight - quiet.before - quiet.after - ms - gapMs * (count - 1));
  const shifts = Array.from({ length: count }, () => rng.int(spare + 1)).sort((a, b) => a - b);
  return shifts.map((shift, i) => quiet.before + shift + gapMs * i);
}

function chooseActs(rng: Rng, set: EyesSet, count: number, calm: boolean): EyesActKind[] {
  if (calm) return [pick<EyesActKind>(rng, ["juggle", "dance", "hop"])];
  // Dieb und Tollpatsch stünden sich am Tisch im Weg, Tanzen und Hüpfen sähen sich zu ähnlich: je nur eins davon.
  const others = (Object.keys(sets[set].tricks) as EyesActKind[]).filter((kind) => kind !== "steal" && kind !== "topple");
  const pool = [pick<EyesActKind>(rng, ["steal", "topple"]), ...others, "juggle", pick<EyesActKind>(rng, ["dance", "hop"])] as const;
  return shuffle(rng, pool).slice(0, count);
}

// `calm`: Szene A eines Vergleichs, höchstens ein Ereignis ohne bleibende Wirkung und eine Durchfahrt.
export function makePlan(rng: Rng, set: EyesSet, stage: EyesStage, calm = false): EyesPlan {
  const level = levels[stage];
  const sight = calm ? level.compare[0] : level.sight;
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
  const kinds = chooseActs(rng, set, level.acts, calm);
  const doers = shuffle(rng, actors);
  // Zum Tisch geht nur, wer hinten steht: Von vorn führte der Weg quer durch die Tiere.
  const near = kinds.findIndex((kind) => kind === "steal" || kind === "topple");
  const fit = doers.findIndex((x) => plan.slots[x.at].z < plan.walk);
  if (near >= 0 && plan.slots[doers[near].at].z >= plan.walk && fit >= 0) [doers[near], doers[fit]] = [doers[fit], doers[near]];

  const items: EyesItem[] = [];
  const add = (item: Omit<EyesItem, "id">) => items.push({ id: items.length, ...item }) - 1;
  const addProp = (kind: EyesProp) => {
    const at = take(plan.props[kind]!.on);
    if (at !== undefined) return add({ kind, at, ...trim(rng, set, kind) });
  };
  // Was stibitzt werden kann, steht immer da. Was umfallen soll, braucht seinen Platz, bevor der Tisch voll ist.
  const used = new Map<EyesActKind, number | undefined>();
  for (const kind of ["steal", "topple"] as const)
    if (kind === "steal" || kinds.includes(kind)) used.set(kind, addProp(plan.tricks[kind]!.item!));
  for (const kind of shuffle(rng, Object.keys(plan.props) as EyesProp[])) {
    if (items.length >= level.props) break;
    if (!items.some((i) => i.kind === kind)) addProp(kind);
  }

  const lengths = kinds.map((kind) => (calm ? briefMs : actMs[kind]));
  const starts = schedule(rng, sight, lengths);
  const acts: EyesAct[] = kinds.map((kind, i) => ({
    kind,
    who: doers[i].who,
    ...(used.get(kind) !== undefined && { item: used.get(kind) }),
    t: starts[i],
    ms: lengths[i],
  }));

  // Tiere: jede Art mindestens zweimal, sonst lohnt das Zählen nicht.
  const species = shuffle(rng, plan.pets).slice(0, level.species);
  const herd = species.flatMap((kind) => [kind, kind]);
  const pets = Math.max(herd.length, between(rng, level.pets));
  while (herd.length < pets) herd.push(pick(rng, species));
  for (const kind of herd) add({ kind, at: take(["pet"])! });

  // Ballons: höchstens drei klar verschiedene Farben, die erste davon sicher mehrfach.
  const palette = shuffle(rng, balloonGroups.map((group) => pick<EyesColor>(rng, group)));
  const balloons = between(rng, level.balloons);
  for (let i = 0; i < balloons; i++) add({ kind: "ballon", at: take(["air"])!, color: i < 2 ? palette[0] : pick(rng, palette) });

  const vehicles = shuffle(rng, plan.vehicles).slice(0, calm ? 1 : level.passes);
  const passMs = calm ? briefMs : level.passMs;
  const passStarts = traffic(rng, sight, passMs, vehicles.length);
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
    items: order.map((old, id) => ({ ...items[old], id })),
    actors,
    acts: acts
      .map((act) => (act.item === undefined ? act : { ...act, item: renamed.get(act.item)! }))
      .sort((a, b) => a.t - b.t),
    passes,
  };
}

// Farbe und Zeichen einer Requisite, soweit sie welche hat.
function trim(rng: Rng, set: EyesSet, kind: EyesProp): Pick<EyesItem, "color" | "sign"> {
  return {
    ...(sets[set].props[kind]!.tint && { color: drawColor(rng) }),
    ...(kind === "schild" && { sign: pick(rng, Object.keys(signNames) as EyesSign[]) }),
  };
}

// Szene B: dieselbe Szene in Ruhe, mit genau einer Abweichung. Nichts, wenn diese Änderung hier nicht möglich ist.
export function alter(rng: Rng, a: EyesPlan, task: "missing" | "diff"): EyesPlan | undefined {
  const { slots, props } = sets[a.set];
  const b: EyesPlan = { ...a, acts: [], passes: [] };
  const own = a.items.filter((i) => isProp(a, i.kind));
  const replace = (id: number, next: EyesItem) => ({ ...b, items: a.items.map((i) => (i.id === id ? next : i)) });

  if (task === "missing") {
    const gone = pick(rng, own);
    return { ...b, items: a.items.filter((i) => i !== gone) };
  }
  const change = pick(rng, ["color", "swap", "move"] as const);
  if (change === "color") {
    const tinted = own.filter((i) => i.color);
    if (!tinted.length) return;
    const item = pick(rng, tinted);
    // Nie zum Partner der Farbe: Rot und Grün oder Blau und Lila sind nicht für alle zu unterscheiden.
    const groups = colorGroups.filter((group: readonly EyesColor[]) => !group.includes(item.color!));
    return replace(item.id, { ...item, color: pick<EyesColor>(rng, pick(rng, groups)) });
  }
  if (change === "swap") {
    const spare = (Object.keys(props) as EyesProp[]).filter((kind) => !a.items.some((i) => (i.kind as EyesKind) === kind));
    const pairs = own.flatMap((item) => spare.filter((kind) => props[kind]!.on.includes(slots[item.at].on)).map((kind) => ({ item, kind })));
    if (!pairs.length) return;
    const { item, kind } = pick(rng, pairs);
    return replace(item.id, { id: item.id, kind, at: item.at, ...trim(rng, a.set, kind) });
  }
  const empty = slots.flatMap((s, at) => (s.on === "actor" && !a.actors.some((x) => x.at === at) ? [at] : []));
  const moves = a.actors.flatMap((actor) =>
    empty.filter((at) => Math.hypot(slots[at].x - slots[actor.at].x, slots[at].z - slots[actor.at].z) >= apart).map((at) => ({ actor, at })),
  );
  if (!moves.length) return;
  const { actor, at } = pick(rng, moves);
  return { ...b, actors: a.actors.map((x) => (x === actor ? { ...x, at } : x)) };
}

function draft(rng: Rng, set: EyesSet, stage: EyesStage, task: EyesTask): Round | undefined {
  if (task !== "missing" && task !== "diff") {
    const a = makePlan(rng, set, stage);
    const ask = makeAsk(rng, a, task);
    return ask && { a, ask, sight: { a: levels[stage].sight, b: 0 } };
  }
  const a = makePlan(rng, set, stage, true);
  const b = alter(rng, a, task);
  const ask = b && makeAsk(rng, a, task, b);
  const [first, second] = levels[stage].compare;
  return ask && { a, b, ask, sight: { a: first, b: second } };
}

// Wirft nie: Eine Ausnahme im Takt der Partie beendete den ganzen Server.
export function makeRound(rng: Rng, set: EyesSet, stage: EyesStage, task: EyesTask): Round {
  for (let attempt = 0; attempt < 20; attempt++) {
    const round = draft(rng, set, stage, task);
    if (round) return round;
  }
  // Ballons gibt es immer, ihre Gesamtzahl steht fest.
  const a = makePlan(rng, set, stage);
  const ids = a.items.filter((i) => i.kind === "ballon").map((i) => i.id);
  const claims = [0, 1, 2, 3].map((i) => ({ is: "count", kind: "ballon", n: ids.length + i }) as const);
  return {
    a,
    sight: { a: levels[stage].sight, b: 0 },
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
