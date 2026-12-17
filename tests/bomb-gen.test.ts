import test from "node:test";
import assert from "node:assert/strict";
import {
  accepts,
  answer,
  check,
  fallback,
  generate,
  moves,
  plan,
  regularAttempts,
  resolve,
} from "../src/server/bombGen.ts";
import { maxRuleText, ruleText, sampleName, type Ref } from "../src/shared/bomb.ts";

const seats = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
function refs(rule: ReturnType<typeof generate>["tasks"][number]["rule"]) {
  if (rule.module === "wires")
    return rule.otherwise ? [rule.ref, rule.otherwise] : [rule.ref];
  return rule.refs;
}

test("Jede erzeugte Bombe ist eindeutig lösbar und braucht jede Plakette", () => {
  for (let seed = 0; seed < 40; seed++)
    for (let n = 2; n <= 8; n++)
      for (const stage of [1, 2, 3])
        for (const hard of [false, true]) {
          const s = seats(n);
          const bomb = generate(seed * 7919 + n, s, stage, hard);
          assert.deepEqual(check(bomb, s), [], `seed ${seed}, n ${n}, Stufe ${stage}`);
          const used = new Set<number>();
          for (const task of bomb.tasks) {
            // Unabhängig nachgezählt: genau eine Bestätigung wird angenommen.
            const ok = moves(task.module).filter((m) =>
              accepts(task, bomb.badges, m),
            );
            assert.equal(ok.length, 1);
            assert.deepEqual(answer(task, bomb.badges), ok[0]);
            const targets = refs(task.rule).map((r) =>
              resolve(r, task.seat, bomb.badges),
            );
            assert(targets.some((t) => t !== undefined && t !== task.seat));
            for (const t of targets) if (t !== task.seat) used.add(t!);
          }
          assert.deepEqual([...used].sort(), s);
        }
});

test("Gleicher Seed ergibt dieselbe Bombe, anderer Seed eine andere", () => {
  const a = generate(42, seats(5), 2);
  assert.deepEqual(generate(42, seats(5), 2), a);
  assert.notDeepEqual(generate(43, seats(5), 2), a);
  assert.notDeepEqual(generate(42, seats(5), 3), a);
});

test("Standard nennt Namen, Profi-Regeln ab Zünder 2 Merkmale", () => {
  const kinds = (hard: boolean, stage: number) =>
    new Set(
      Array.from({ length: 40 }, (_, seed) =>
        generate(seed, seats(6), stage, hard).tasks.flatMap((t) =>
          refs(t.rule).map((r: Ref) => r.by),
        ),
      ).flat(),
    );
  assert.deepEqual([...kinds(false, 3)].sort(), ["seat", "self"]);
  assert.deepEqual([...kinds(true, 1)], ["seat"]);
  const hard = kinds(true, 3);
  for (const by of ["symbol", "number", "max"]) assert(hard.has(by as Ref["by"]));
  assert(!hard.has("seat"));
});

test("Regeltexte bleiben kurz und auf Deutsch", () => {
  const names = (seat: number) => ["", "Ada", "Ben", "Cem", "Dana", "Eli", "Finn"][seat];
  const texts = new Set<string>();
  for (let seed = 0; seed < 40; seed++)
    for (const hard of [false, true])
      for (const stage of [1, 2, 3])
        for (const t of generate(seed, seats(6), stage, hard).tasks)
          texts.add(ruleText(t.rule, names));
  for (const text of texts) assert(text.length <= 80, text);
  assert(texts.has("Schneide das Kabel in der Farbe von Ben.") || texts.size > 20);
  assert([...texts].some((t) => t.includes("vom ")));
});

test("Der Rückfall greift nie: 250 Seeds × 2–8 Spieler × 3 Zünder × beide Regelarten", () => {
  const tries = new Map<number, number>();
  for (let seed = 0; seed < 250; seed++)
    for (let n = 2; n <= 8; n++)
      for (const stage of [1, 2, 3])
        for (const hard of [false, true]) {
          const { attempt } = plan(seed * 104729 + n, seats(n), stage, hard);
          assert(attempt < regularAttempts, `Rückfall bei seed ${seed}, n ${n}, Zünder ${stage}, hard ${hard}`);
          tries.set(attempt, (tries.get(attempt) ?? 0) + 1);
        }
  // Statistik für neue Regelvorlagen: wie oft musste neu gewürfelt werden?
  console.log("Versuche bis zur gültigen Bombe:", Object.fromEntries(tries));
});

test("Rückfall-Konstruktion ist schon beim ersten Versuch gültig", () => {
  for (let seed = 0; seed < 300; seed++)
    for (let n = 2; n <= 8; n++)
      for (const stage of [1, 2, 3]) {
        const s = seats(n);
        assert.deepEqual(check(fallback(seed, s, stage), s), [], `seed ${seed}, n ${n}`);
      }
});

test("Tastenfeld: 64 mögliche Folgen, genau eine richtig, Profi nur in genannter Reihenfolge", () => {
  let found = 0;
  const orders = new Set<string>();
  for (let seed = 0; seed < 60; seed++)
    for (const hard of [false, true])
      for (const stage of [2, 3]) {
        const bomb = generate(seed, seats(4 + (seed % 5)), stage, hard);
        for (const task of bomb.tasks) {
          if (task.module.kind !== "keypad" || task.rule.module !== "keypad") continue;
          found++;
          assert.equal(moves(task.module).length, 64);
          assert.equal(new Set(task.module.keys).size, 4);
          assert.equal(task.rule.refs.length, stage === 3 ? 3 : 2);
          if (hard) assert.equal(task.rule.order, "listed");
          orders.add(task.rule.order);
          const ok = moves(task.module).filter((m) => accepts(task, bomb.badges, m));
          assert.equal(ok.length, 1);
          assert(ok[0].kind === "keys" && ok[0].order.length === task.rule.refs.length);
        }
      }
  assert(found > 100);
  assert.deepEqual([...orders].sort(), ["listed", "number"]);
});

test("Kein Regeltext ist mit achtstelligen Namen länger als 80 Zeichen", () => {
  for (let seed = 0; seed < 60; seed++)
    for (let n = 2; n <= 8; n += 3)
      for (const stage of [1, 2, 3])
        for (const hard of [false, true])
          for (const t of generate(seed, seats(n), stage, hard).tasks)
            assert(ruleText(t.rule, () => sampleName).length <= maxRuleText);
});

test("check erkennt kaputte Bomben", () => {
  const s = seats(4);
  const bomb = () => generate(7, s, 2);
  const keypad = (b: ReturnType<typeof bomb>) =>
    b.tasks.find((t) => t.module.kind === "keypad")!;
  // Zielsymbol fehlt auf dem Tastenfeld ⇒ keine Lösung.
  let b = bomb();
  let task = keypad(b);
  assert(task.module.kind === "keypad" && task.rule.module === "keypad");
  const target = b.badges.get(resolve(task.rule.refs[0], task.seat, b.badges)!)!.symbol;
  task.module.keys = task.module.keys.map((k) => (k === target ? 99 : k));
  assert(check(b, s).some((e) => e.includes("0 gültige Lösungen")));
  // Doppelte Zahl auf zwei Plaketten.
  b = bomb();
  b.badges.get(2)!.number = b.badges.get(1)!.number;
  assert(check(b, s).includes("Zahlen doppelt"));
  // Doppelte Taste.
  b = bomb();
  task = keypad(b);
  assert(task.module.kind === "keypad");
  task.module.keys[1] = task.module.keys[0];
  assert(check(b, s).some((e) => e.includes("Symbole doppelt auf dem Tastenfeld")));
  // Zu langer Regeltext.
  b = bomb();
  task = keypad(b);
  assert(task.rule.module === "keypad");
  task.rule.refs = [...task.rule.refs, ...task.rule.refs, ...task.rule.refs];
  assert(check(b, s).some((e) => e.includes("Regeltext zu lang")));
  // Unveränderte Bombe ist gültig.
  assert.deepEqual(check(bomb(), s), []);
});
