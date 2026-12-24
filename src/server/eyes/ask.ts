// Augen auf!: Fragen aus einem fertigen Bauplan (Spec 2.3). Jede Antwort ist eine Behauptung, die `holds` allein anhand
// des Plans prüft. So können Szene und Lösung nicht auseinanderlaufen.
import { characters } from "../../shared/protocol.ts";
import {
  colorGroups,
  type EyesActKind,
  type EyesColor,
  type EyesKind,
  type EyesOption,
  type EyesPlan,
  type EyesSign,
  type EyesTarget,
  type EyesTask,
  type EyesVehicle,
  type EyesWear,
} from "../../shared/eyes.ts";
import { antics, colorNames, kindNames, sets, signNames, vehicleNames, wearNames, whoNames } from "../../shared/eyesSets.ts";
import { shuffle, type Rng } from "../tavern/rng.ts";

export type Claim =
  | { is: "count"; kind: EyesKind; color?: EyesColor; n: number }
  | { is: "act"; act: EyesActKind; who: number }
  | { is: "wears"; wear: EyesWear; who: number }
  | { is: "passed"; kind: EyesVehicle }
  | { is: "passColor"; kind: EyesVehicle; color: EyesColor }
  | { is: "color"; kind: EyesKind; color: EyesColor }
  | { is: "sign"; sign: EyesSign }
  // Vergleich von A und B
  | { is: "gone"; kind: EyesKind }
  | { is: "recolored"; kind: EyesKind }
  | { is: "swapped"; kind: EyesKind }
  | { is: "moved"; who: number };

export type Ask = { task: EyesTask; text: string; options: EyesOption[]; claims: Claim[]; correct: number; target: EyesTarget };

// Was in B am Platz einer Requisite aus A steht.
function compare(kind: EyesKind, a: EyesPlan, b?: EyesPlan) {
  const before = a.items.find((i) => i.kind === kind);
  return before && b ? { before, after: b.items.find((i) => i.at === before.at) } : undefined;
}

export function holds(claim: Claim, plan: EyesPlan, b?: EyesPlan): boolean {
  switch (claim.is) {
    case "gone": {
      const pair = compare(claim.kind, plan, b);
      return !!pair && !pair.after;
    }
    case "recolored": {
      const pair = compare(claim.kind, plan, b);
      return pair?.after?.kind === claim.kind && pair.after.color !== pair.before.color;
    }
    case "swapped": {
      const after = compare(claim.kind, plan, b)?.after;
      return !!after && after.kind !== claim.kind;
    }
    case "moved": {
      const at = (p?: EyesPlan) => p?.actors.find((x) => x.who === claim.who)?.at;
      return !!b && at(plan) !== at(b);
    }
    case "count":
      return plan.items.filter((i) => i.kind === claim.kind && (!claim.color || i.color === claim.color)).length === claim.n;
    case "act":
      return plan.acts.some((a) => a.kind === claim.act && a.who === claim.who);
    case "wears":
      return plan.actors.some((a) => a.who === claim.who && a.wears === claim.wear);
    case "passed":
      return plan.passes.some((p) => p.kind === claim.kind);
    case "passColor":
      return plan.passes.some((p) => p.kind === claim.kind && p.color === claim.color);
    case "color":
      return plan.items.some((i) => i.kind === claim.kind && i.color === claim.color);
    case "sign":
      return plan.items.some((i) => i.sign === claim.sign);
  }
}

export const pick = <T>(rng: Rng, list: readonly T[]): T => list[rng.int(list.length)];

// Erst die Gruppe, dann die Farbe: So ist jede Farbe unter den vier Antworten gleich wahrscheinlich richtig.
export const drawColor = (rng: Rng): EyesColor => pick<EyesColor>(rng, pick(rng, colorGroups));

type Draft = { text: string; options: { claim: Claim; option: EyesOption }[]; target: EyesTarget; sorted?: boolean };

// Aus jeder Farbgruppe eine; neben der Lösung bevorzugt eine, die in der Szene vorkommt.
function colorOptions(rng: Rng, plan: EyesPlan, right: EyesColor, claim: (color: EyesColor) => Claim) {
  const seen = new Set<EyesColor | undefined>([...plan.items, ...plan.passes].map((x) => x.color));
  return colorGroups.map((group: readonly EyesColor[]) => {
    const known = group.filter((c) => seen.has(c));
    const color = group.includes(right) ? right : pick(rng, known.length ? known : group);
    return { claim: claim(color), option: { text: colorNames[color].text, color } };
  });
}

// Die gesuchte Figur und drei andere aus der Szene, bevorzugt solche, die auch aufgefallen sind.
function whoOptions(rng: Rng, plan: EyesPlan, right: number, claim: (who: number) => Claim) {
  const busy = new Set([...plan.acts.map((a) => a.who), ...plan.actors.filter((a) => a.wears).map((a) => a.who)]);
  const others = shuffle(rng, plan.actors.map((a) => a.who).filter((who) => who !== right));
  others.sort((a, b) => Number(busy.has(b)) - Number(busy.has(a)));
  return [right, ...others.slice(0, 3)].map((who) => ({ claim: claim(who), option: { text: characters[who], character: who } }));
}

// Die drei Fahrzeuge der Kulisse und ein fremdes.
function vehicleOptions(rng: Rng, plan: EyesPlan): Draft["options"] {
  const local = sets[plan.set].vehicles;
  const others = (Object.keys(vehicleNames) as EyesVehicle[]).filter((kind) => !local.includes(kind));
  return [...local, pick(rng, others)].map((kind) => ({ claim: { is: "passed", kind }, option: { text: vehicleNames[kind].text } }));
}

function count(rng: Rng, plan: EyesPlan): Draft[] {
  const groups = new Map<string, { kind: EyesKind; color?: EyesColor }>();
  for (const { kind, color } of plan.items) {
    if (kind === "ballon") groups.set(kind, { kind }).set(kind + color, { kind, color });
    else if ((sets[plan.set].pets as readonly string[]).includes(kind)) groups.set(kind, { kind });
  }
  return [...groups.values()].flatMap(({ kind, color }) => {
    const ids = plan.items.filter((i) => i.kind === kind && (!color || i.color === color)).map((i) => i.id);
    const n = ids.length;
    if (n < 2) return [];
    const from = n - rng.int(Math.min(4, n));
    const what = (color ? colorNames[color].many + " " : "") + kindNames[kind].many;
    return {
      text: `Wie viele ${what} waren zu sehen?`,
      options: [0, 1, 2, 3].map((i) => ({ claim: { is: "count", kind, color, n: from + i } as Claim, option: { text: String(from + i) } })),
      target: { type: "items", ids },
      sorted: true,
    } satisfies Draft;
  });
}

const event = (rng: Rng, plan: EyesPlan): Draft[] =>
  plan.acts.map((act, index) => ({
    text: ({ ...antics, ...sets[plan.set].tricks } as Partial<Record<EyesActKind, { ask: string }>>)[act.kind]!.ask,
    options: whoOptions(rng, plan, act.who, (who) => ({ is: "act", act: act.kind, who })),
    target: { type: "act", index },
  }));

// Je Merkmalsart eine Liste, damit häufige Merkmale nicht öfter drankommen.
function detail(rng: Rng, plan: EyesPlan): Draft[][] {
  const passColors = plan.passes.map((pass, index): Draft => ({
    text: `Welche Farbe hatte ${vehicleNames[pass.kind].the}?`,
    options: colorOptions(rng, plan, pass.color, (color) => ({ is: "passColor", kind: pass.kind, color })),
    target: { type: "pass", index },
  }));
  const passed: Draft[] =
    plan.passes.length === 1
      ? [
          {
            text: "Was fuhr vorbei?",
            options: vehicleOptions(rng, plan),
            target: { type: "pass", index: 0 },
          },
        ]
      : [];
  const wears = plan.actors.flatMap(({ who, wears }): Draft[] =>
    wears
      ? [
          {
            text: `Wer trug ${wearNames[wears]}?`,
            options: whoOptions(rng, plan, who, (other) => ({ is: "wears", wear: wears, who: other })),
            target: { type: "actor", who },
          },
        ]
      : [],
  );
  const signs = plan.items.flatMap(({ id, sign }): Draft[] =>
    sign
      ? [
          {
            text: "Welches Symbol war auf dem Schild?",
            options: (Object.keys(signNames) as EyesSign[]).map((s) => ({ claim: { is: "sign", sign: s }, option: { text: signNames[s] } })),
            target: { type: "items", ids: [id] },
          },
        ]
      : [],
  );
  const colors = plan.items.flatMap(({ id, kind, color }): Draft[] =>
    color && kind !== "ballon"
      ? [
          {
            text: `Welche Farbe hatte ${kindNames[kind].the}?`,
            options: colorOptions(rng, plan, color, (c) => ({ is: "color", kind, color: c })),
            target: { type: "items", ids: [id] },
          },
        ]
      : [],
  );
  return [passColors, passed, wears, signs, colors].filter((list) => list.length);
}

export const isProp = (plan: EyesPlan, kind: EyesKind) => kind in sets[plan.set].props;
const upper = (text: string) => text[0].toUpperCase() + text.slice(1);

// Was fehlt in B? Zur Auswahl stehen daneben drei Requisiten, die in beiden Szenen stehen.
function missing(rng: Rng, a: EyesPlan, b: EyesPlan): Draft[] {
  const props = a.items.filter((i) => isProp(a, i.kind));
  const gone = props.find((i) => !b.items.some((o) => o.at === i.at));
  if (!gone) return [];
  const others = shuffle(rng, props.filter((i) => i !== gone)).slice(0, 3);
  return [
    {
      text: "Welcher Gegenstand ist verschwunden?",
      options: [gone, ...others].map(({ kind }) => ({ claim: { is: "gone", kind }, option: { text: upper(kindNames[kind].the) } })),
      target: { type: "change", a: gone.id },
    },
  ];
}

// Was ist in B anders? Jede Aussage betrifft ein anderes Objekt aus A und nennt nur die Art der Änderung.
type Change = Extract<Claim, { is: "recolored" | "swapped" | "moved" }>;
const changes = ["recolored", "swapped", "moved"] as const satisfies readonly Change["is"][];
function diff(rng: Rng, a: EyesPlan, b: EyesPlan): Draft[] {
  const props = a.items.filter((i) => isProp(a, i.kind));
  const pool: Record<Change["is"], Change[]> = {
    recolored: props.filter((i) => i.color).map(({ kind }) => ({ is: "recolored", kind })),
    swapped: props.map(({ kind }) => ({ is: "swapped", kind })),
    moved: a.actors.map(({ who }) => ({ is: "moved", who })),
  };
  const right = Object.values(pool).flat().find((claim) => holds(claim, a, b));
  if (!right) return [];
  const about = (claim: Change) => (claim.is === "moved" ? claim.who : claim.kind);
  // Jede Art kommt vor, eine doppelt. In der Hälfte der Fälle ist das nicht die Art der Lösung, sonst verriete die
  // doppelte Art, wo man suchen muss.
  const rest = changes.filter((is) => is !== right.is);
  const kinds = [...rest, rng.int(2) ? right.is : pick(rng, rest)];
  const claims: Change[] = [right];
  for (const is of kinds) {
    const free = pool[is].filter((claim) => !claims.some((c) => about(c) === about(claim)));
    if (!free.length) return [];
    claims.push(pick(rng, free));
  }
  const say = (claim: Change): EyesOption =>
    claim.is === "moved"
      ? { text: whoNames[claim.who] + " steht woanders", character: claim.who }
      : { text: upper(kindNames[claim.kind].the) + (claim.is === "swapped" ? " wurde ausgetauscht" : " hat eine andere Farbe") };
  const id = right.is === "moved" ? undefined : props.find((i) => i.kind === right.kind)!.id;
  return [
    {
      text: "Was hat sich verändert?",
      options: claims.map((claim) => ({ claim, option: say(claim) })),
      target: right.is === "moved" ? { type: "change", who: right.who } : { type: "change", a: id, b: id },
    },
  ];
}

function draftsFor(rng: Rng, task: EyesTask, a: EyesPlan, b?: EyesPlan): Draft[] {
  if (task === "missing" || task === "diff") return b ? (task === "missing" ? missing : diff)(rng, a, b) : [];
  if (task === "count") return count(rng, a);
  return task === "event" ? event(rng, a) : pick(rng, detail(rng, a));
}

// Eine Frage der gewünschten Art oder nichts, wenn der Plan keine eindeutige hergibt. `b` nur im Vergleich.
export function makeAsk(rng: Rng, plan: EyesPlan, task: EyesTask, b?: EyesPlan): Ask | undefined {
  const drafts = draftsFor(rng, task, plan, b);
  if (!drafts.length) return;
  const { text, options, target, sorted } = pick(rng, drafts);
  const mixed = sorted ? options : shuffle(rng, options);
  const claims = mixed.map((o) => o.claim);
  const right = claims.flatMap((claim, i) => (holds(claim, plan, b) ? [i] : []));
  if (claims.length !== 4 || right.length !== 1 || new Set(mixed.map((o) => o.option.text)).size !== 4) return;
  return { task, text, options: mixed.map((o) => o.option), claims, correct: right[0], target };
}
