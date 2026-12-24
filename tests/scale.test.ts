// Augenmaß (Spec: docs/scale-guess-spec.md): Mathematik, Katalog und Planer, Zero-Leak, Ablauf und Ausfälle.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { art } from "../src/client/scale/art/index.ts";
import { bounds } from "../src/client/scale/art/draw.ts";
import { ScaleGuess, type Person } from "../src/server/scale.ts";
import { scaleSizes } from "../src/server/scaleData.ts";
import { makeWindow, planGame, ratioOf } from "../src/server/scalePairs.ts";
import { projectFinale } from "../src/server/scaleView.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import {
  basePoints,
  box,
  bullseyeError,
  deviation,
  deviationText,
  errorOf,
  factor,
  fit,
  graceMs,
  guessMs,
  introMs,
  kindOf,
  lateMs,
  positionOf,
  roundOptions,
  span,
  type ScaleAction,
  type ScaleView,
} from "../src/shared/scale.ts";
import { objectOf, scaleObjects, type ScaleId } from "../src/shared/scaleCatalog.ts";

const close = (actual: number, expected: number, tolerance = 1e-9) =>
  assert(Math.abs(actual - expected) <= tolerance, `${actual} statt ${expected}`);

// Partie mit `count` Personen auf den Plätzen 1…n. `on` sind die verbundenen Plätze, 0 ist der Fernseher.
function table(t: TestContext, count: number, seed = 1) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const people: Person[] = [];
  const on = new Set([0]);
  const join = (seat: number) => {
    people.push({ seat, name: "P" + seat, character: seat - 1 });
    on.add(seat);
  };
  for (let seat = 1; seat <= count; seat++) join(seat);
  let notes = 0;
  const game = new ScaleGuess(() => people, () => notes++, (seat) => on.has(seat), undefined, seeded(seed));
  t.after(() => game.dispose());
  const pass = (ms: number) => {
    for (let i = 0; i < ms; i += 100) t.mock.timers.tick(100);
  };
  const act = (seat: number, action: ScaleAction, step = game.step) => game.act(seat, step, action);
  const view = (seat = 0) => game.view(seat);
  const truth = () => ratioOf(view().pair!);
  // Reglerstellung, mit der der Tipp um den Faktor `off` neben der Wahrheit liegt.
  const aim = (seat: number, off = 1) => positionOf(truth() * off, view(seat).me!.window!);
  const lock = (seat: number, off = 1) => act(seat, { type: "lock", s: aim(seat, off) });
  const start = (rounds: 1 | 5 | 8 = 5) => {
    act(0, { type: "setup", rounds });
    act(0, { type: "begin" });
    pass(introMs);
  };
  // Von der Auflösung bis zur nächsten Tipprunde oder zum Endstand.
  const next = () => {
    pass(view().beat!.total);
    if (view().phase === "intro") pass(introMs);
  };
  return { game, on, join, pass, act, view, truth, aim, lock, start, next, notes: () => notes };
}

test("Skala, Fehler und Punkte sind logarithmisch und symmetrisch", () => {
  const window = { fMin: 0.2, fMax: 0.2 * span };
  for (const s of [0, 0.25, 0.5, 1]) close(positionOf(factor(s, window), window), s);
  const double = Math.log(2) / Math.log(span); // gleicher Weg am Regler, gleicher Faktor
  for (const s of [0, 0.3, 0.7]) close(factor(s + double, window) / factor(s, window), 2);

  close(errorOf(8, 4), errorOf(2, 4));
  assert.deepEqual(
    [1.03, 1.1, 1.25, 1.5, 2, 3].map((off) => basePoints(errorOf(off, 1))),
    [997, 969, 840, 562, 186, 15],
  );
  assert.equal(basePoints(errorOf(0.5, 1)), basePoints(errorOf(2, 1)));
  assert.equal(basePoints(0), 1000);
  assert(errorOf(1.029, 1) < bullseyeError && errorOf(1 / 1.029, 1) < bullseyeError);
  assert(errorOf(1.031, 1) > bullseyeError && errorOf(1 / 1.031, 1) > bullseyeError);

  // Angezeigt wird die Abweichung in Prozent des wahren Maßes.
  assert.equal(deviationText(1.34, 1), "34 % zu groß");
  assert.equal(deviationText(0.78, 1), "22 % zu klein");
  assert.equal(deviationText(14, 1), "1.300 % zu groß");
  assert.equal(deviationText(1.001, 1), "0 % · Punktlandung!");
  assert.deepEqual([deviation(8, 4), deviation(2, 4)], [100, 50]);
});

test("Fenster: die Wahrheit liegt zufällig, aber immer zwischen 0,18 und 0,82", () => {
  for (const ratio of [1 / 12, 1 / 5, 1 / 1.1, 1.1, 5, 12]) {
    // Beide Enden des Zufallsbereichs
    const [low, high] = [0, 1].map((u) => {
      const { window, start } = makeWindow(ratio, { int: (max) => u * (max - 1) });
      close(window.fMax / window.fMin, span, 0.01);
      assert(window.fMin >= (1 / 60) * 0.999 && window.fMax <= 60 * 1.001);
      assert(start >= 0.1 && start <= 0.9);
      return positionOf(ratio, window);
    });
    assert(low >= 0.179 && high <= 0.821, `sTrue ${low}…${high} bei ${ratio}`);
    assert(high - low > 0.3);
  }

  // `fit` hält beide Objekte in der Bühne, auch an den Grenzen der Darstellung.
  const stage = { w: 358, h: 400 };
  const pairs: [ScaleId, ScaleId][] = [["pizza", "weinflasche"], ["golfball", "baguette"], ["mensch", "fernsehturm"]];
  for (const [ref, target] of pairs)
    for (const f of [1 / 60, 0.5, 1, 7, 60]) {
      const a = box(objectOf(ref));
      const b = box(objectOf(target));
      const unit = fit(stage, 20, a, b, f);
      assert(unit > 0);
      assert(unit * (a.w + f * b.w) <= stage.w - 20 + 1e-6);
      assert(unit * Math.max(a.h, f * b.h) <= stage.h + 1e-6);
    }
});

test("Katalog: 100 Objekte, Client und Server deckungsgleich, keine Maße im Browser-Code", () => {
  const ids: string[] = scaleObjects.map((o) => o.id);
  assert.equal(ids.length, 100);
  assert.equal(new Set(ids).size, 100);
  assert.deepEqual(ids, [...ids].sort(), "alphabetisch, nie nach Größe");
  assert.deepEqual(Object.keys(scaleSizes).sort(), ids);
  assert.deepEqual(Object.keys(art).sort(), ids);
  for (const { id, name, aspectRatio } of scaleObjects) {
    const { sizeMm, source } = scaleSizes[id];
    assert(Number.isFinite(sizeMm) && sizeMm > 0 && source, id);
    assert.doesNotMatch(name, /\d\s*(mm|cm|m|km|Zoll|Fuß)(?![a-zäöü])/i, id);
    // Die längere Seite misst immer 1000, der Umriss liegt randlos in der Box.
    const { width, height, silhouette } = art[id];
    close(Math.max(width, height), 1000);
    close(width / height, aspectRatio, 1e-9);
    const edge = bounds(silhouette);
    close(edge.left, 0, width * 0.005);
    close(edge.right, width, width * 0.005);
    close(edge.top, 0, height * 0.005);
    close(edge.bottom, height, height * 0.005);
  }

  const sources = ["../src/client/scale/", "../src/shared/"].flatMap((dir) => {
    const root = new URL(dir, import.meta.url);
    return readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file) && (dir.includes("client") || file.startsWith("scale")))
      .map((file) => new URL(file.replaceAll("\\", "/"), root));
  });
  assert(sources.length > 10);
  for (const file of sources) assert.doesNotMatch(readFileSync(file, "utf8"), /(from\s+|import\()["'][^"']*server\//, file.pathname);
});

test("Planer: 1, 5 und 8 Runden mit Klassik, Kette und Zoom-Schock ohne Wiederholung", () => {
  const chains = { 1: [] as number[], 5: [3], 8: [4, 7] };
  for (const rounds of roundOptions) {
    let recent = new Set<ScaleId>();
    for (const seed of [1, 2, 3]) {
      const plan = planGame(rounds, seeded(seed), recent);
      assert.equal(plan.length, rounds);
      const used: ScaleId[] = [];
      plan.forEach((pair, i) => {
        const kind = kindOf(i + 1, rounds);
        assert.equal(kind, rounds > 1 && i + 1 === rounds ? "zoom" : chains[rounds].includes(i + 1) ? "chain" : "classic");
        if (kind === "chain") assert.equal(pair.ref, plan[i - 1].target);
        else used.push(pair.ref);
        used.push(pair.target);
        const size = Math.max(ratioOf(pair), 1 / ratioOf(pair));
        const [min, max] = kind === "zoom" ? [3, 12] : [1.1, 5];
        assert(size >= min - 1e-9 && size <= max + 1e-9, `${pair.ref}/${pair.target}: ${size} in ${kind}`);
      });
      assert.equal(new Set(used).size, used.length, "kein Objekt doppelt");
      assert(!used.some((id) => recent.has(id)), "nichts aus der letzten Partie");
      const larger = plan.filter((p) => ratioOf(p) > 1).length;
      if (rounds > 1) assert(Math.min(larger, rounds - larger) >= Math.ceil(rounds / 3));
      recent = new Set(used);
    }
  }
});

// Alle Zahlen irgendwo in einer Ansicht.
const numbers = (value: unknown): number[] =>
  typeof value === "number" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(numbers) : [];
const keys = (value: object) => Object.keys(value).sort().join(" ");
const wire = (view: ScaleView): ScaleView => JSON.parse(JSON.stringify(view));

test("Zero-Leak: keine Maße, Lösung oder fremden Tipps vor der Auflösung, Handys erst ab dem Einrasten", (t) => {
  const g = table(t, 3);
  g.act(0, { type: "setup", rounds: 5 });
  g.act(0, { type: "begin" });
  g.join(4); // Nachzügler schaut zu
  const drafts = [0.1357, 0.4321, 0.8642];

  // Whitelist je Rolle: Was hier nicht steht, verlässt den Server nicht.
  const audit = (me: Record<number, string>) => {
    const pair = g.view().pair!;
    const window = g.view(2).me!.window;
    const secrets = [scaleSizes[pair.ref].sizeMm, scaleSizes[pair.target].sizeMm, ratioOf(pair)];
    if (window) secrets.push(positionOf(ratioOf(pair), window));
    const top = "id kind pair phase round rounds seats step" + (g.view().phase === "guess" ? " clock" : "");
    for (const seat of [0, 1, 2, 3, 4]) {
      const view = wire(g.view(seat));
      assert.equal(keys(view), (top + (seat ? " me" : "")).split(" ").sort().join(" "), "Platz " + seat);
      assert.equal(keys(view.pair!), "ref target");
      for (const s of view.seats) assert.equal(keys(s), "character locked name online points seat");
      if (seat) assert.equal(keys(view.me!), me[seat] ?? "seat spectator", "me von Platz " + seat);
      if (view.me?.window) assert.equal(keys(view.me.window), "fMax fMin");
      for (const value of numbers(view))
        assert(!secrets.some((secret) => Math.abs(value - secret) < 1e-9), `Lösung an Platz ${seat}: ${value}`);
      drafts.forEach((draft, i) => {
        if (seat !== i + 1) assert(!numbers(view).includes(draft), `Tipp von ${i + 1} an Platz ${seat}`);
      });
    }
  };

  assert.equal(g.view().phase, "intro");
  audit({});
  g.pass(introMs);
  const open = "seat spectator start window";
  audit({ 1: open, 2: open, 3: open });
  drafts.forEach((s, i) => g.act(i + 1, { type: "draft", s }));
  const drafted = "draft " + open;
  audit({ 1: drafted, 2: drafted, 3: drafted });
  // Nach dem Einloggen kommt auch dem eigenen Handy nichts zurück.
  g.act(1, { type: "lock", s: drafts[0] });
  audit({ 2: drafted, 3: drafted });
  assert.equal(g.view(4).me!.spectator, true);

  g.act(2, { type: "lock", s: drafts[1] });
  g.act(3, { type: "lock", s: drafts[2] });
  const tv = g.view();
  assert.equal(tv.phase, "reveal");
  assert.equal(keys(tv.reveal!), "ratio refApprox refMm targetApprox targetMm tips");
  for (const tip of tv.reveal!.tips) assert.equal(keys(tip), "bonus bullseye error factor points seat");
  const hidden = () => {
    for (const seat of [1, 2, 3, 4]) assert.equal(g.view(seat).reveal, undefined, "Platz " + seat);
    assert(g.view().seats.every((s) => s.points === 0), "Die Rangliste darf nichts verraten");
  };
  hidden();
  g.pass(tv.beat!.snapAt - 100);
  hidden();
  g.pass(100);
  for (const seat of [1, 2, 3, 4]) assert.deepEqual(g.view(seat).reveal, g.view().reveal);
  assert(g.view().seats.some((s) => s.points > 0));

  g.pass(g.view().beat!.total);
  assert.equal(g.view().round, 2);
  for (const seat of [0, 1, 4]) assert.equal(g.view(seat).reveal, undefined);
});

test("Eine Runde ist Standard: klassisch, einfache Punkte, danach direkt der Endstand", (t) => {
  const g = table(t, 2);
  assert.equal(g.view().rounds, 1);
  g.act(0, { type: "begin" });
  g.pass(introMs);
  assert.equal(g.view().kind, "classic");
  g.lock(1);
  g.lock(2, 1.5);
  g.next();
  assert.equal(g.view().phase, "finished");
  assert.deepEqual(g.view().winners, [1]);
  assert.equal(g.view().seats[0].points, 1100);
});

test("Ablauf: Einloggen ist endgültig, der Zoom-Schock zählt doppelt, der knappste Tipp bekommt 100", (t) => {
  const g = table(t, 2);
  g.act(1, { type: "setup", rounds: 8 }); // nur der Gastgeber
  g.act(0, { type: "setup", rounds: 7 as 5 });
  assert.equal(g.view().rounds, 1);
  g.act(0, { type: "setup", rounds: 5 });
  g.on.delete(1);
  g.on.delete(2);
  g.act(0, { type: "begin" });
  assert.equal(g.view().phase, "setup", "ohne Handys kein Start");
  g.on.add(1).add(2);
  g.act(0, { type: "begin" });
  assert.equal(g.view().phase, "intro");
  g.pass(introMs - 100);
  assert.equal(g.view().phase, "intro");
  g.pass(100);
  assert.equal(g.view().phase, "guess");

  for (const s of [NaN, -0.1, 1.1, "0.5" as unknown as number]) g.act(1, { type: "lock", s });
  g.act(1, { type: "lock", s: 0.5 }, g.game.step - 1); // alter Schritt
  g.act(0, { type: "lock", s: 0.5 });
  g.act(9, { type: "lock", s: 0.5 });
  assert(g.view().seats.every((s) => !s.locked));

  for (let round = 1; round <= 5; round++) {
    assert.equal(g.view().round, round);
    const times = round === 5 ? 2 : 1;
    const exact = g.aim(1);
    g.act(1, { type: "lock", s: exact });
    g.act(1, { type: "lock", s: 0 }); // endgültig
    g.act(1, { type: "draft", s: 1 });
    g.lock(2, 1.5);
    const reveal = g.view().reveal!;
    assert.deepEqual(reveal.tips.map((x) => x.seat), [2, 1], "größte Abweichung zuerst");
    const [off, hit] = reveal.tips;
    assert.deepEqual([hit.points, hit.bonus, hit.bullseye], [times * 1000 + 100, true, true]);
    assert.deepEqual([off.points, off.bonus, off.bullseye], [times * basePoints(off.error), false, false]);
    close(off.error, Math.log(1.5), 1e-3);
    g.next();
  }

  const end = g.view();
  assert.equal(end.phase, "finished");
  assert.deepEqual(end.winners, [1]);
  assert.equal(end.seats[0].points, 4 * 1100 + 2100);
  assert.equal(end.average, undefined, "nur im Solo");
  assert.deepEqual(end.awards!.map((a) => [a.kind, a.seat]), [["laser", 1], ["mega", 2]]);
  const notes = g.notes();
  g.pass(60_000);
  assert.equal(g.notes(), notes, "kein Takt mehr nach dem Endstand");
});

test("Zeitablauf: der letzte Entwurf zählt, ohne Entwurf gibt es keinen Tipp", (t) => {
  const g = table(t, 2);
  g.start();
  const notes = g.notes();
  g.act(1, { type: "draft", s: 0.2 });
  assert.equal(g.notes(), notes, "Entwürfe bleiben still");
  g.pass(guessMs);
  assert.equal(g.view().phase, "guess", "Nachlauf nach Anzeige 0");
  g.act(1, { type: "draft", s: 0.6 });
  const window = g.view(1).me!.window!;
  g.pass(lateMs);
  assert.equal(g.view().phase, "reveal");
  const { tips } = g.view().reveal!;
  assert.deepEqual(tips.map((x) => [x.seat, x.bonus]), [[1, false]], "ein Tipp allein bekommt keinen Bonus");
  close(tips[0].factor, factor(0.6, window));
});

test("Solo ohne Bonus, Auszeichnungen und Revanche", (t) => {
  const g = table(t, 1);
  g.start();
  const used: ScaleId[] = [];
  for (let round = 1; round <= 5; round++) {
    used.push(g.view().pair!.ref, g.view().pair!.target);
    g.lock(1);
    g.next();
  }
  const end = g.view();
  assert.equal(end.phase, "finished");
  assert.equal(end.seats[0].points, 6000);
  assert.equal(end.average, 0);
  assert.deepEqual(end.awards!.map((a) => a.kind), ["laser"]);

  const rematch = new ScaleGuess(() => [{ seat: 1, name: "P1", character: 0 }], () => {}, () => true, g.game.carry(), seeded(2));
  t.after(() => rematch.dispose());
  assert.notEqual(rematch.id, g.game.id);
  assert.equal(rematch.view(0).rounds, 5);
  rematch.act(0, rematch.step, { type: "begin" });
  assert.equal(rematch.view(0).seats[0].points, 0);
  assert(![rematch.view(0).pair!.ref, rematch.view(0).pair!.target].some((id) => used.includes(id)));

  // Gleichstand: früherer Tipp, dann kleinerer Platz. Unter Faktor 1,1 gibt es weder „zu groß“ noch „zu klein“.
  const tip = (seat: number, round: number, off: number) => ({ seat, round, target: "pizza" as const, factor: off, ratio: 1 });
  const { awards } = projectFinale([tip(1, 1, 1.5), tip(2, 1, 1.5), tip(1, 2, 0.5), tip(2, 2, 1.05)], false);
  assert.deepEqual(awards!.map((a) => [a.kind, a.seat, a.round]), [["laser", 2, 2], ["mega", 1, 1], ["mini", 1, 2]]);
  assert.deepEqual(projectFinale([tip(1, 1, 1.05)], false).awards!.map((a) => a.kind), ["laser"]);
  assert.equal(projectFinale([tip(1, 1, 1.5), tip(1, 2, 0.5)], true).average, 50);
});

test("Getrennte Handys halten höchstens 3 s auf und landen nach dem Verbinden im aktuellen Stand", (t) => {
  const g = table(t, 3);
  g.start(8);
  g.join(4); // Nachzügler: zählt nirgends mit
  g.act(4, { type: "lock", s: 0.5 });
  assert.deepEqual(g.view().seats.map((s) => s.seat), [1, 2, 3]);

  g.act(3, { type: "draft", s: 0.5 });
  g.on.delete(3);
  g.lock(1);
  g.lock(2);
  g.pass(graceMs - 100);
  assert.equal(g.view().phase, "guess");
  assert.equal(g.view().seats[2].online, false);
  g.pass(100);
  assert.equal(g.view().phase, "reveal");
  assert(g.view().reveal!.tips.some((x) => x.seat === 3), "der letzte Entwurf zählt");
  g.next();

  // Nach der Schonfrist wartet niemand mehr.
  g.lock(1);
  g.lock(2);
  assert.equal(g.view().phase, "reveal");
  g.next();

  // Zurück und sofort loggen die anderen ein, noch vor dem nächsten Takt: Die Runde bleibt trotzdem offen.
  g.on.add(3);
  const back = g.view(3);
  assert.equal(back.phase, "guess");
  assert(back.me!.window && back.me!.start !== undefined && !back.me!.spectator);
  assert(back.seats[2].points > 0, "Punkte bleiben");
  g.lock(1);
  g.lock(2);
  assert.equal(g.view().phase, "guess");

  // Wer eingeloggt neu verbindet, bekommt die Sperre statt der Bühne.
  g.on.delete(1);
  g.pass(100);
  g.on.add(1);
  assert.deepEqual(wire(g.view(1)).me, { seat: 1, spectator: false });
  assert.equal(g.view(1).seats[0].locked, true);
  g.lock(3);
  assert.equal(g.view().phase, "reveal");

  // Rückkehr mitten in der Auflösung: Zustand der Phase, die Lösung weiter erst ab dem Einrasten.
  g.pass(200);
  g.on.delete(2);
  g.pass(100);
  g.on.add(2);
  assert.equal(g.view(2).beat!.elapsed, 300);
  assert.equal(g.view(2).reveal, undefined);
});

test("Pause ohne Fernseher oder ohne Handys, dispose stoppt den Takt", (t) => {
  const g = table(t, 2);
  g.start();
  g.pass(5_000);
  const left = g.view().clock!.left;
  for (const gone of [[0], [1, 2]]) {
    for (const seat of gone) g.on.delete(seat);
    g.pass(60_000);
    assert.equal(g.view().paused, gone[0] === 0 ? "tv" : "players");
    assert.equal(g.view().phase, "guess");
    assert.equal(g.view().clock!.left, left, "die Restzeit steht");
    g.act(1, { type: "lock", s: 0.5 });
    assert.equal(g.view().seats[0].locked, false, "in der Pause zählt nichts");
    for (const seat of gone) g.on.add(seat);
  }
  g.pass(100);
  assert.equal(g.view().paused, undefined);
  assert.equal(g.view().clock!.left, left - 100);

  g.game.dispose();
  const notes = g.notes();
  g.pass(120_000);
  assert.equal(g.notes(), notes);
  assert.equal(g.view().phase, "guess");
});
