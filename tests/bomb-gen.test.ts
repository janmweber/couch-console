import test from "node:test";
import assert from "node:assert/strict";
import {
  accepts,
  answer,
  check,
  generate,
  moves,
  resolve,
} from "../src/server/bombGen.ts";
import { ruleText, type Ref } from "../src/shared/bomb.ts";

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
