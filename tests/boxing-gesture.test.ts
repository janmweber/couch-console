import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { calibrate, createClassifier, type Sample, type Vec } from "../src/client/boxing/gesture.ts";
import type { Recording } from "../src/client/boxing/recording.ts";
import { isMove } from "../src/shared/boxing.ts";
import { profiles, synthetic } from "./fixtures/boxing-motion/synthetic.ts";

const sample = (t: number, acceleration: Vec = [0, 0, 0], extra: Partial<Sample> = {}): Sample =>
  ({ t, acceleration, raw: [0, 9.81, 0], beta: 80, gamma: 3, ...extra });
const calibration = calibrate([sample(0), sample(1500)])!;
const jab: Vec = [0, 0, -36], upper: Vec = [0, 36, 0];
const punch = { t: "punch", hand: "left", kind: "jab", zone: "head" };
function pulse(a: Vec, extra: Partial<Sample> = {}, sensitivity?: Recording["sensitivity"]) {
  const c = createClassifier({ calibration, sensitivity });
  return [sample(0, a, extra), sample(30), sample(60)].flatMap(c.push);
}

test("Kalibrierung braucht 1,5 s Ruhe, mittelt die Winkel und projiziert bei schrägem Handy", () => {
  assert.equal(calibrate([sample(0), sample(1499)]), undefined);
  assert.equal(calibrate([sample(0), sample(1500, jab, { raw: [0, 15, 0] })]), undefined);
  assert.equal(calibrate([0, 1500].map(t => sample(t, jab, { raw: [0, 0, 9.81] }))), undefined);
  const c = calibrate([0, 1500].map((t, i) => sample(t, jab, { raw: [0, 8, 6], beta: 52 + i * 2, gamma: i * 10 })))!;
  assert.deepEqual(c.g0, [0, 8, 6]);
  assert.deepEqual(c.up, [0, 0.8, 0.6]);
  assert.equal(c.beta0, 53);
  assert.equal(c.gamma0, 5);
  const classifier = createClassifier({ calibration: c });
  assert.deepEqual([sample(0, [0, 24, -32]), sample(60)].flatMap(classifier.push), [punch]);
});

test("Peak bis einschließlich 60 ms bestimmt Art, Hand und Körperzone", () => {
  const c = createClassifier({ calibration });
  assert.deepEqual(c.push(sample(0, jab)), []);
  assert.deepEqual(c.push(sample(59)), []);
  assert.deepEqual(c.push(sample(60, [0, 55, 0], { beta: 59, hand: "right" })),
    [{ ...punch, kind: "upper", hand: "right", zone: "body" }]);
  assert.deepEqual(pulse(jab, { beta: 60 }), [punch]);
  assert.deepEqual(pulse(jab, { hand: "right" }), [{ ...punch, hand: "right" }]);
  assert.deepEqual(pulse(upper), [{ ...punch, kind: "upper" }]);
  assert.deepEqual(pulse([-36, 0, 0]), [{ ...punch, kind: "hook", hand: "right" }]);
  assert.deepEqual(pulse([36, 0, 0]), [{ ...punch, kind: "hook" }]);
  assert.deepEqual(pulse([0, 0, 36], { rotation: [0, -301, 0] }), [{ ...punch, kind: "hook" }]);
  assert.deepEqual(pulse([0, 0, 36], { rotation: [0, 300, 0] }), []);
  assert.deepEqual(pulse([0, -36, 0]), []);
  assert.deepEqual(pulse([24, 0, -30]), []);
});

test("EMA und Empfindlichkeit mit strikten Schwellen", () => {
  assert.deepEqual(pulse([0, 0, -28]), []);
  assert.deepEqual(pulse([0, 0, -28], {}, "light"), [punch]);
  assert.deepEqual(pulse(jab, {}, "strong"), []);
  assert.deepEqual(pulse([0, 0, -37], {}, "strong"), [punch]);
});

test("Bremspeak, Sperrzeit und erneute Freigabe erst nach 80 ms Ruhe", () => {
  const c = createClassifier({ calibration });
  const result = Array.from({ length: 81 }, (_, i) => {
    const t = i * 10;
    return sample(t, t === 0 || t === 240 || t === 410 || t === 700 ? jab :
      t === 140 ? [0, 0, 55] : t >= 250 && t <= 370 ? [0, 8, 0] : undefined);
  }).flatMap(c.push);
  assert.deepEqual(result, [punch, { ...punch, hand: "right" }]);
  for (const gap of [249, 250]) {
    const classifier = createClassifier({ calibration });
    const moves = [sample(0, jab), sample(20), sample(40), sample(60), sample(150), sample(200),
      sample(60 + gap, jab), sample(120 + gap)].flatMap(classifier.push);
    assert.equal(moves.length, gap === 249 ? 1 : 2);
  }
});

test("Gehen und Rauschen über 10 Sekunden lösen keine Schläge aus", () => {
  const classifier = createClassifier({ calibration });
  for (let t = 0; t < 10000; t += 16)
    assert.deepEqual(classifier.push(sample(t, [Math.cos(t), 6 * Math.sin(t / 80), Math.sin(t)])), []);
});

test("Ausweichen relativ zur Ruhelage, 60 ms stabil, Hysterese bei 18° und 10°", () => {
  const c = createClassifier({ calibration });
  const tilt = (t: number, d: number) => c.push(sample(t, undefined, { gamma: d + 3 }));
  assert.deepEqual(tilt(0, 18), []);
  assert.deepEqual(tilt(100, 19), []);
  assert.deepEqual(tilt(159, 19), []);
  assert.deepEqual(tilt(160, 19), [{ t: "lean", dir: 1 }]);
  assert.deepEqual(tilt(240, 10), []);
  assert.deepEqual(tilt(340, 10), []);
  assert.deepEqual(tilt(350, 9), []);
  assert.deepEqual(tilt(410, 9), [{ t: "lean", dir: 0 }]);
  assert.deepEqual(tilt(420, -19), []);
  assert.deepEqual(tilt(450, -18), []);
  assert.deepEqual(tilt(480, -22), []);
  assert.deepEqual(tilt(540, -22), [{ t: "lean", dir: -1 }]);
});

test("Neigung während des Peaks und 200 ms nach dem Schlag wird ignoriert", () => {
  const c = createClassifier({ calibration });
  for (const t of [0, 60, 120, 199, 259, 260, 319, 320])
    assert.deepEqual(c.push(sample(t, t ? undefined : jab, { gamma: 30 })),
      t === 60 ? [punch] : t === 320 ? [{ t: "lean", dir: 1 }] : []);
});

// Die Sollfolge kommt aus der Aufnahmeanleitung, nie aus den erkannten Events.
// Editierdistanz zählt auch zusätzliche und ausgelassene Schläge als Fehler.
function replay(recording: Recording) {
  assert.equal(recording.version, 1);
  assert.ok(recording.motion.length && recording.orientation.length);
  const classifier = createClassifier(recording);
  const moves = recording.motion.flatMap(classifier.push);
  assert.ok(moves.every(isMove));
  const kinds = moves.flatMap(m => m.t === "punch" ? [m.kind] : []);
  const expected = ["jab", "hook", "upper"].flatMap(kind => Array(5).fill(kind));
  let row = [0, ...expected.map((_, i) => i + 1)];
  for (const kind of kinds) {
    const next = [row[0] + 1];
    expected.forEach((want, i) => next.push(Math.min(next[i] + 1, row[i + 1] + 1, row[i] + Number(kind !== want))));
    row = next;
  }
  const score = Math.max(0, 1 - row.at(-1)! / expected.length);
  assert.ok(score >= 0.9, "Trefferquote " + (100 * score).toFixed(1) + "%: " + kinds.join(", "));
  assert.deepEqual(moves.flatMap(m => m.t === "lean" ? [m.dir] : []), [-1, 0, 1, 0]);
  assert.deepEqual(recording.events.flatMap(e => e.move.t === "guard" ? [e.move.on] : []), [true, false]);
  return { score, hands: moves.flatMap(m => m.t === "punch" ? [m.hand] : []) };
}

for (const profile of profiles) {
  test("Synthetisches Replay " + profile.platform + " " + profile.browser + " " + profile.hz + " Hz", () => {
    const { score, hands } = replay(JSON.parse(JSON.stringify(synthetic(profile))));
    assert.equal(score, 1);
    assert.deepEqual(hands, "LRLRL RLRLR RLRLR".replaceAll(" ", "").split("").map(h => h === "L" ? "left" : "right"));
  });
}

const folder = new URL("./fixtures/boxing-motion/", import.meta.url);
for (const file of readdirSync(folder).filter(name => name.endsWith(".json"))) {
  test("Handy-Aufnahme " + file, t => {
    const { score } = replay(JSON.parse(readFileSync(new URL(file, folder), "utf8")));
    t.diagnostic("Trefferquote " + (100 * score).toFixed(1) + " %");
  });
}
