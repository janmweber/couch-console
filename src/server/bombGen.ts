import {
  maxRuleText,
  ruleText,
  sampleName,
  symbols,
  tones,
  type Badge,
  type BombMove,
  type Module,
  type Ref,
  type Rule,
  type Switch,
  type Wire,
} from "../shared/bomb.ts";

export type Task = { seat: number; rule: Rule; module: Module };
export type Stage = { badges: Map<number, Badge>; tasks: Task[] };
type Rand = () => number;
type Attribute = "tone" | "number" | "symbol";

// mulberry32: kleiner, deterministischer PRNG. Gleicher Seed ergibt dieselbe Bombe.
export function rng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function mix(seed: number, stage: number, attempt: number) {
  let h = Math.imul(seed ^ Math.imul(stage, 0x9e3779b9), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13) ^ Math.imul(attempt, 0xc2b2ae35), 0x27d4eb2f);
  return (h ^ (h >>> 16)) >>> 0;
}
const int = (r: Rand, n: number) => Math.floor(r() * n);
const range = (n: number, from = 0) =>
  Array.from({ length: n }, (_, i) => i + from);
function shuffle<T>(r: Rand, values: readonly T[]) {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = int(r, i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const otherTone = (r: Rand, tone: number) =>
  (tone + 1 + int(r, tones.length - 1)) % tones.length;

// Löst einen Verweis auf genau einen Platz auf, sonst undefined.
export function resolve(
  ref: Ref,
  owner: number,
  badges: Map<number, Badge>,
): number | undefined {
  const all = [...badges];
  let hits: number[];
  if (ref.by === "seat") hits = badges.has(ref.seat) ? [ref.seat] : [];
  else if (ref.by === "self") hits = badges.has(owner) ? [owner] : [];
  else if (ref.by === "symbol")
    hits = all.filter(([, b]) => b.symbol === ref.symbol).map(([s]) => s);
  else if (ref.by === "number")
    hits = all.filter(([, b]) => b.number === ref.number).map(([s]) => s);
  else {
    const numbers = all.map(([, b]) => b.number);
    const best = ref.by === "max" ? Math.max(...numbers) : Math.min(...numbers);
    hits = all.filter(([, b]) => b.number === best).map(([s]) => s);
  }
  return hits.length === 1 ? hits[0] : undefined;
}

// Die einzige Stelle, die über richtig oder falsch entscheidet.
export function accepts(
  { seat, rule, module }: Task,
  badges: Map<number, Badge>,
  move: BombMove,
): boolean {
  const get = (ref: Ref) => {
    const target = resolve(ref, seat, badges);
    return target === undefined ? undefined : badges.get(target);
  };
  if (rule.module === "wires") {
    if (module.kind !== "wires" || move.kind !== "cut") return false;
    const wire = module.wires[move.wire];
    const a = get(rule.ref);
    if (!wire || !a) return false;
    if (rule.otherwise) {
      const b = get(rule.otherwise);
      if (!b) return false;
      return module.wires.some((w) => w.tone === a.tone)
        ? wire.tone === a.tone
        : wire.tag === b.number;
    }
    return rule.match === "tone" ? wire.tone === a.tone : wire.tag === a.number;
  }
  if (rule.module === "switches") {
    if (
      module.kind !== "switches" ||
      move.kind !== "switches" ||
      move.up.length !== module.switches.length
    )
      return false;
    const refs = rule.refs.map(get);
    if (!refs.length || refs.some((b) => !b)) return false;
    return module.switches.every(
      (s, i) =>
        move.up[i] ===
        (rule.match === "tone"
          ? s.tone === refs[0]!.tone
          : refs.some((b) => b!.symbol === s.symbol)),
    );
  }
  if (rule.module === "keypad") {
    if (module.kind !== "keypad" || move.kind !== "keys") return false;
    const values = rule.refs.map(get);
    if (!values.length || values.some((b) => !b)) return false;
    const wanted = values as Badge[];
    if (rule.order === "number") wanted.sort((x, y) => x.number - y.number);
    const keys = wanted.map((b) => module.keys.indexOf(b.symbol));
    return (
      !keys.includes(-1) &&
      move.order.length === keys.length &&
      keys.every((k, i) => move.order[i] === k)
    );
  }
  if (
    module.kind !== "code" ||
    move.kind !== "code" ||
    move.digits.length !== rule.refs.length
  )
    return false;
  const values = rule.refs.map(get);
  if (values.some((b) => !b)) return false;
  const numbers = values.map((b) => b!.number);
  if (rule.sorted) numbers.sort((x, y) => x - y);
  return numbers.every((n, i) => move.digits[i] === n);
}

// Alle Folgen verschiedener Tasten mit Länge 1 bis n (bei 4 Tasten: 4 + 12 + 24 + 24 = 64).
function sequences(n: number): number[][] {
  const all: number[][] = [];
  const grow = (prefix: number[]) => {
    for (let k = 0; k < n; k++)
      if (!prefix.includes(k)) {
        const next = [...prefix, k];
        all.push(next);
        grow(next);
      }
  };
  grow([]);
  return all;
}

// Alle möglichen Bestätigungen eines Moduls (höchstens 9³ = 729).
export function moves(module: Module): BombMove[] {
  if (module.kind === "keypad")
    return sequences(module.keys.length).map((order) => ({ kind: "keys", order }));
  if (module.kind === "wires")
    return module.wires.map((_, wire) => ({ kind: "cut", wire }));
  if (module.kind === "switches")
    return range(2 ** module.switches.length).map((bits) => ({
      kind: "switches",
      up: module.switches.map((_, i) => !!(bits & (1 << i))),
    }));
  let codes: number[][] = [[]];
  for (const _ of module.digits)
    codes = codes.flatMap((c) => range(9, 1).map((d) => [...c, d]));
  return codes.map((digits) => ({ kind: "code", digits }));
}

export function answer(task: Task, badges: Map<number, Badge>) {
  return moves(task.module).find((m) => accepts(task, badges, m));
}

function refsOf(rule: Rule): [Ref, Attribute][] {
  if (rule.module === "wires")
    return rule.otherwise
      ? [
          [rule.ref, "tone"],
          [rule.otherwise, "number"],
        ]
      : [[rule.ref, rule.match]];
  if (rule.module === "switches") return rule.refs.map((r) => [r, rule.match]);
  if (rule.module === "keypad")
    return rule.refs.flatMap((r): [Ref, Attribute][] =>
      rule.order === "number"
        ? [
            [r, "symbol"],
            [r, "number"],
          ]
        : [[r, "symbol"]],
    );
  return rule.refs.map((r) => [r, "number"]);
}

// Unabhängige Prüfung: zählt nach, statt der Konstruktion zu vertrauen.
export function check({ badges, tasks }: Stage, seats: number[]): string[] {
  const errors: string[] = [];
  const list = [...badges.values()];
  if (badges.size !== seats.length || !seats.every((s) => badges.has(s)))
    errors.push("Plaketten fehlen");
  if (new Set(list.map((b) => b.symbol)).size !== list.length)
    errors.push("Symbole doppelt");
  if (new Set(list.map((b) => b.number)).size !== list.length)
    errors.push("Zahlen doppelt");
  if (
    tasks.length !== seats.length ||
    !seats.every((s) => tasks.some((t) => t.seat === s))
  )
    errors.push("Module fehlen");
  const used = new Set<number>();
  for (const task of tasks) {
    const name = "Platz " + task.seat + ": ";
    const refs = refsOf(task.rule);
    const targets = refs.map(([ref]) => resolve(ref, task.seat, badges));
    if (targets.some((t) => t === undefined))
      errors.push(name + "Verweis nicht eindeutig");
    if (seats.length > 1 && !targets.some((t) => t !== task.seat))
      errors.push(name + "braucht keine fremde Plakette");
    for (const t of targets) if (t !== undefined && t !== task.seat) used.add(t);
    for (const [ref, attribute] of refs)
      if (
        (ref.by === "symbol" && attribute === "symbol") ||
        (ref.by === "number" && attribute === "number")
      )
        errors.push(name + "Verweis verrät die Lösung");
    const accepted = moves(task.module).filter((m) =>
      accepts(task, badges, m),
    );
    if (accepted.length !== 1)
      errors.push(name + accepted.length + " gültige Lösungen");
    const solution = accepted[0];
    const { module, rule } = task;
    if (module.kind === "wires" && module.wires.some((w) => w.cut))
      errors.push(name + "Kabel schon geschnitten");
    if (module.kind === "switches" && solution?.kind === "switches") {
      if (module.switches.every((s, i) => s.up === solution.up[i]))
        errors.push(name + "Schalter stehen schon richtig");
      const up = solution.up.filter(Boolean).length;
      if (up === 0 || up === module.switches.length)
        errors.push(name + "Schalterziel ist trivial");
    }
    if (module.kind === "keypad" && new Set(module.keys).size !== module.keys.length)
      errors.push(name + "Symbole doppelt auf dem Tastenfeld");
    if (rule.module !== module.kind) errors.push(name + "Regel passt nicht");
    if (ruleText(rule, () => sampleName).length > maxRuleText)
      errors.push(name + "Regeltext zu lang");
  }
  if (seats.length > 1)
    for (const s of seats)
      if (!used.has(s)) errors.push("Plakette von Platz " + s + " ungenutzt");
  return errors;
}

function build(r: Rand, seats: number[], stage: number, hard: boolean): Stage {
  const n = seats.length;
  const symbolPool = shuffle(r, range(symbols.length));
  const numberPool = shuffle(r, range(9, 1));
  const badges = new Map<number, Badge>(
    seats.map((s, i) => [
      s,
      { tone: int(r, tones.length), symbol: symbolPool[i], number: numberPool[i] },
    ]),
  );
  const numbers = [...badges.values()].map((b) => b.number);
  // Zyklus: Jeder braucht die Plakette seines Nachfolgers, jede Plakette wird gebraucht.
  const order = shuffle(r, seats);
  const partner = new Map(order.map((s, i) => [s, order[(i + 1) % n]]));
  const kinds = shuffle(
    r,
    stage === 1
      ? (["wires", "switches"] as const)
      : (["wires", "switches", "code", "keypad"] as const),
  );
  const pool = shuffle(
    r,
    seats.map((_, i) => kinds[i % kinds.length]),
  );
  function refer(
    target: number,
    owner: number,
    attribute: Attribute,
    extreme = false,
  ): Ref {
    if (target === owner) return { by: "self" };
    if (!hard) return { by: "seat", seat: target };
    const b = badges.get(target)!;
    if (extreme && n > 2 && r() < 0.5) {
      if (b.number === Math.max(...numbers)) return { by: "max" };
      if (b.number === Math.min(...numbers)) return { by: "min" };
    }
    if (attribute === "symbol") return { by: "number", number: b.number };
    if (attribute === "number") return { by: "symbol", symbol: b.symbol };
    return r() < 0.5
      ? { by: "symbol", symbol: b.symbol }
      : { by: "number", number: b.number };
  }
  function extra(owner: number, taken: number[]) {
    const rest = seats.filter((s) => !taken.includes(s));
    return rest.length ? rest[int(r, rest.length)] : owner;
  }
  const tasks = seats.map((seat, i): Task => {
    const p = partner.get(seat)!;
    const pb = badges.get(p)!;
    const kind = pool[i];
    if (kind === "wires") {
      const k = [3, 4, 5][stage - 1];
      const pos = int(r, k);
      const roll = r();
      const variant =
        stage === 3 && roll < 0.5 ? "if" : roll < 0.75 ? "tone" : "number";
      const tagsWith = (tag: number) => {
        const rest = shuffle(
          r,
          range(9, 1).filter((t) => t !== tag),
        ).slice(0, k - 1);
        rest.splice(pos, 0, tag);
        return rest;
      };
      let wires: Wire[];
      let rule: Rule;
      if (variant === "number") {
        wires = tagsWith(pb.number).map((tag) => ({
          tag,
          tone: int(r, tones.length),
          cut: false,
        }));
        rule = {
          module: "wires",
          match: "number",
          ref: refer(p, seat, "number", stage === 3),
        };
      } else {
        const o = variant === "if" ? extra(seat, [p]) : p;
        const present = variant === "tone" || r() < 0.5;
        const tags = present
          ? shuffle(r, range(9, 1)).slice(0, k)
          : tagsWith(badges.get(o)!.number);
        wires = tags.map((tag, w) => ({
          tag,
          tone: present && w === pos ? pb.tone : otherTone(r, pb.tone),
          cut: false,
        }));
        rule = {
          module: "wires",
          match: "tone",
          ref: refer(p, seat, "tone"),
          ...(variant === "if" ? { otherwise: refer(o, seat, "number") } : {}),
        };
      }
      return { seat, rule, module: { kind: "wires", wires } };
    }
    if (kind === "switches") {
      const k = stage === 1 ? 3 : 4;
      let switches: Switch[];
      let rule: Rule;
      let goal: (s: Switch) => boolean;
      if (stage > 1 && r() < 0.4) {
        const up = new Set(shuffle(r, range(k)).slice(0, 1 + int(r, k - 1)));
        switches = shuffle(r, range(symbols.length))
          .slice(0, k)
          .map((symbol, s) => ({
            symbol,
            tone: up.has(s) ? pb.tone : otherTone(r, pb.tone),
            up: false,
          }));
        rule = { module: "switches", match: "tone", refs: [refer(p, seat, "tone")] };
        goal = (s) => s.tone === pb.tone;
      } else {
        const targets = stage === 3 ? [p, extra(seat, [p])] : [p];
        const need = targets.map((t) => badges.get(t)!.symbol);
        const rest = shuffle(
          r,
          range(symbols.length).filter((s) => !need.includes(s)),
        ).slice(0, k - need.length);
        switches = shuffle(r, [...need, ...rest]).map((symbol) => ({
          symbol,
          tone: int(r, tones.length),
          up: false,
        }));
        rule = {
          module: "switches",
          match: "symbol",
          refs: targets.map((t) => refer(t, seat, "symbol")),
        };
        goal = (s) => need.includes(s.symbol);
      }
      for (const s of switches) s.up = r() < 0.5;
      if (switches.every((s) => s.up === goal(s))) {
        const flip = switches[int(r, k)];
        flip.up = !flip.up;
      }
      return { seat, rule, module: { kind: "switches", switches } };
    }
    if (kind === "keypad") {
      const len = stage === 3 && n >= 3 ? 3 : 2;
      const targets = [p];
      while (targets.length < len) targets.push(extra(seat, targets));
      const need = targets.map((t) => badges.get(t)!.symbol);
      // Attrappen dürfen auch auf fremden Plaketten stehen, nur nicht gesucht sein.
      const decoys = shuffle(
        r,
        range(symbols.length).filter((s) => !need.includes(s)),
      ).slice(0, 4 - len);
      // Merkmal-Verweise per Zahl würden die Reihenfolge nach Zahl verraten.
      const order = hard || r() < 0.5 ? "listed" : "number";
      return {
        seat,
        rule: {
          module: "keypad",
          order,
          refs: shuffle(r, targets).map((t) => refer(t, seat, "symbol")),
        },
        module: {
          kind: "keypad",
          keys: shuffle(r, [...need, ...decoys]),
          pressed: [],
        },
      };
    }
    const len = stage === 3 && n >= 3 ? 3 : 2;
    const targets = [p];
    while (targets.length < len) targets.push(extra(seat, targets));
    const sorted = stage === 3 && r() < 0.5;
    return {
      seat,
      rule: {
        module: "code",
        sorted,
        refs: shuffle(r, targets).map((t) =>
          refer(t, seat, "number", stage === 3 && !sorted),
        ),
      },
      module: { kind: "code", digits: targets.map(() => 1) },
    };
  });
  return { badges, tasks };
}

export const regularAttempts = 50;

// Rückfall: Zünder-1-Regeln mit Namen. Schon durch die Konstruktion gültig (Spec 4.3).
export function fallback(seed: number, seats: number[], stage: number, attempt = regularAttempts) {
  return build(rng(mix(seed, stage, attempt)), seats, 1, false);
}

// Liefert die Bombe und den Versuch, der sie ergeben hat (ab regularAttempts = Rückfall).
export function plan(seed: number, seats: number[], stage: number, hard = false) {
  for (let attempt = 0; attempt < regularAttempts; attempt++) {
    const result = build(rng(mix(seed, stage, attempt)), seats, stage, hard && stage > 1);
    if (!check(result, seats).length) return { result, attempt };
  }
  for (let attempt = regularAttempts; attempt < 1000; attempt++) {
    const result = fallback(seed, seats, stage, attempt);
    if (!check(result, seats).length) return { result, attempt };
  }
  throw Error("Keine lösbare Bombe gefunden");
}

export function generate(
  seed: number,
  seats: number[],
  stage: number,
  hard = false,
): Stage {
  return plan(seed, seats, stage, hard).result;
}
