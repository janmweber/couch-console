// skribbl.io (Spec docs/scribble-spec.md): Packs, Striche, Maske, Wertung, Ausfälle und Geheimhaltung.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { maxPoints, maxStrokePoints, maxStrokes } from "../src/shared/draw.ts";
import {
  applyInk,
  drawerPoints,
  eraser,
  guessPoints,
  hintsAt,
  judge,
  letterSpots,
  maskOf,
  maxInk,
  pointsOf,
  readInk,
  type Ink,
  type ScribbleAction,
  type ScribbleStroke,
} from "../src/shared/scribble.ts";
import { Scribble } from "../src/server/scribble/scribble.ts";
import { keyOf, loadCustom, offer, packProblems, packs, packsFor } from "../src/server/scribble/words.ts";

const ink = (patch: Partial<Ink> = {}): Ink => ({ type: "ink", at: 0, from: 0, c: 0, w: 0, p: [1, 2, 30, 40], ...patch });

// Partie mit angehaltener Uhr. `off` = getrennte Plätze, `pushed` = gezielt beschickte Plätze.
function table(t: TestContext, count: number) {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const off = new Set<number>();
  const pushed: number[] = [];
  const calls = { notify: 0 };
  const people = Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "P" + (i + 1), character: i }));
  const make = (previous?: ReturnType<Scribble["carry"]>) =>
    new Scribble(people, () => calls.notify++, (seat) => !off.has(seat), (seat) => pushed.push(seat), previous);
  const game = make();
  t.after(() => game.dispose());
  const act = (seat: number, action: ScribbleAction) => game.act(seat, game.view(0).step, action);
  const drawer = () => game.view(0).drawer!;
  return {
    game,
    make,
    off,
    pushed,
    calls,
    act,
    drawer,
    raters: () => people.map((p) => p.seat).filter((seat) => seat !== drawer()),
    skip(ms: number) {
      for (let n = 0; n < ms; n += 250) t.mock.timers.tick(250);
    },
    // Beginnt zu zeichnen und liefert das Wort.
    paint() {
      if (game.phase === "setup") act(0, { type: "begin" });
      act(drawer(), { type: "choose", index: 0 });
      assert.equal(game.phase, "paint");
      return game.view(drawer()).me!.word!;
    },
    points: (seat: number) => game.view(0).seats.find((p) => p.seat === seat)!.points,
  };
}

test("Wort-Packs: mitgelieferte sind vollständig, fehlerhafte eigene werden ausgelassen", (t) => {
  for (const lang of ["de", "en"] as const) {
    const own = packsFor(packs, lang);
    const words = own.flatMap((p) => p.words);
    assert.equal(own.length, 2);
    assert(words.length >= 160 && words.length <= 200, lang + ": " + words.length);
    assert.equal(new Set(words.map(keyOf)).size, words.length);
  }
  const base = { id: "custom", title: "", note: "", words: ["Haus", "Baum"] };
  assert.deepEqual(packProblems(base), []);
  for (const words of [[], ["Haus", "haus"], ["Ei"], ["Das Haus"], ["Haus!"], ["Haus  Boot"], [7 as unknown as string]])
    assert(packProblems({ ...base, words }).length, JSON.stringify(words));

  const folder = mkdtempSync(join(tmpdir(), "scribble-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const warn = t.mock.method(console, "warn", () => {});
  const read = (content: string) => {
    const file = join(folder, "custom.local.json");
    writeFileSync(file, content);
    return loadCustom(pathToFileURL(file));
  };
  assert.equal(loadCustom(pathToFileURL(join(folder, "fehlt.json"))), undefined);
  assert.equal(read(JSON.stringify(base))?.title, "Eigenes Pack");
  assert.equal(read("{ kaputt"), undefined);
  assert.equal(read(JSON.stringify({ ...base, id: "klassik" })), undefined);
  assert.equal(warn.mock.callCount(), 2);

  // Reichen die frischen Wörter nicht, beginnt die Liste neu, ohne die der laufenden Partie.
  const list = ["Haus", "Baum", "Hund", "Katze"];
  const used = new Set(list.map(keyOf));
  assert.deepEqual(offer(list, used, new Set([keyOf("Hund")])).sort(), ["Baum", "Haus", "Katze"]);
  assert.deepEqual([...used], [keyOf("Hund")]);
});

test("Striche: Prüfung, Anhängen, Lücken, Grenzen, Undo und Clear", (t) => {
  assert.deepEqual(readInk({ ...ink(), fremd: 1 }), ink());
  for (const bad of [
    null, "x", ink({ c: eraser + 1 }), ink({ w: 3 as never }), ink({ p: [] }), ink({ p: [1] }), ink({ p: [1, 1001] }),
    ink({ p: [1.5, 2] }), ink({ p: [-1, 2] }), ink({ at: -1 }), ink({ from: 0.5 }), ink({ p: Array(maxInk * 2 + 2).fill(1) }),
    ink({ p: "12" as never }),
  ])
    assert.equal(readInk(bad), undefined, JSON.stringify(bad));

  const strokes: ScribbleStroke[] = [];
  assert(applyInk(strokes, ink()));
  assert(applyInk(strokes, ink({ from: 2, p: [50, 60] })));
  assert.deepEqual(strokes, [{ c: 0, w: 0, p: [1, 2, 30, 40, 50, 60] }]);
  for (const bad of [ink({ from: 2 }), ink({ from: 4 }), ink({ at: 2 }), ink({ at: 1, from: 1 }), ink({ from: 3, c: 1 })])
    assert.equal(applyInk(strokes, bad), false);
  assert.equal(strokes.length, 1);

  const long = [{ c: 0, w: 0 as const, p: Array<number>(maxStrokePoints * 2).fill(1) }];
  assert.equal(applyInk(long, ink({ from: maxStrokePoints })), false);
  const many = Array.from({ length: maxStrokes }, () => ({ c: 0, w: 0 as const, p: [1, 1] }));
  assert.equal(applyInk(many, ink({ at: maxStrokes })), false);
  const heavy = Array.from({ length: maxPoints / 200 }, () => ({ c: 0, w: 0 as const, p: Array<number>(400).fill(1) }));
  assert.equal(pointsOf(heavy), maxPoints);
  assert.equal(applyInk(heavy, ink({ at: heavy.length })), false);

  const tab = table(t, 3);
  tab.paint();
  const before = tab.calls.notify;
  tab.act(tab.raters()[0], ink()); // Rater dürfen nicht zeichnen
  assert.equal(tab.game.view(0).strokes!.length, 0);
  tab.act(tab.drawer(), ink());
  tab.act(tab.drawer(), ink({ at: 1, c: eraser }));
  assert.equal(tab.game.view(0).strokes!.length, 2);
  tab.act(tab.drawer(), { type: "undo" });
  assert.deepEqual(tab.game.view(0).strokes, [{ c: 0, w: 0, p: [1, 2, 30, 40] }]);
  tab.act(tab.drawer(), { type: "clear" });
  assert.deepEqual(tab.game.view(0).strokes, []);
  assert.deepEqual(tab.pushed, [0, 0, 0, 0]); // Striche gehen nur an den Fernseher
  assert.equal(tab.calls.notify, before);
});

test("Wortmaske und Hinweise: Trennzeichen offen, bei 40 s und 20 s, höchstens 40 Prozent", (t) => {
  assert.deepEqual(maskOf("tug-of war"), [null, null, null, "-", null, null, " ", null, null, null]);
  assert.deepEqual(maskOf("Käse", new Set([1])), [null, "ä", null, null]);
  const plan = (word: string) => [80, 40.25, 40, 20.25, 20, 1].map((s) => hintsAt(word, s * 1000, 80_000));
  assert.deepEqual(plan("Schlafwandler"), [0, 0, 3, 3, 5, 5]);
  assert.deepEqual(plan("ice cream"), [0, 0, 2, 2, 3, 3]);
  assert.deepEqual(plan("Eis"), [0, 0, 1, 1, 1, 1]);
  for (const word of packs.flatMap((p) => p.words))
    assert(hintsAt(word, 0, 80_000) <= letterSpots(word).length * 0.4, word);

  const tab = table(t, 2);
  const word = tab.paint();
  const shown = () => {
    const mask = tab.game.view(tab.raters()[0]).mask!;
    assert.deepEqual(mask, tab.game.view(0).mask);
    mask.forEach((char, i) => assert(char === null || char === [...word][i]));
    return letterSpots(word).filter((i) => mask[i] !== null).length;
  };
  tab.skip(39_750);
  assert.equal(shown(), 0);
  tab.skip(250);
  assert.equal(shown(), hintsAt(word, 40_000, 80_000));
  tab.skip(20_000);
  assert.equal(shown(), hintsAt(word, 20_000, 80_000));
});

test("Tipps und Punkte: Schreibweisen treffen, Tippfehler sind knapp daneben", (t) => {
  for (const [guess, word] of [
    ["känguru", "Känguru"], ["KAENGURU", "Känguru"], ["kanguru", "Känguru"], ["giesskanne!", "Gießkanne"],
    ["die Gießkanne", "Gießkanne"], ["tshirt", "T-Shirt"], ["icecream", "ice cream"], ["the tug of war", "tug-of-war"],
  ])
    assert.equal(judge(guess, word), "hit", guess);
  for (const [guess, word] of [
    ["Piza", "Pizza"], ["Achtabahn", "Achterbahn"], ["großer Hund", "Hund"], ["Hundehütte", "Hund"], ["rotes Eis", "Eis"],
  ])
    assert.equal(judge(guess, word), "near", guess);
  for (const [guess, word] of [["Hand", "Hund"], ["Piaa", "Pizza"], ["Reise", "Eis"], ["Katze", "Achterbahn"]])
    assert.equal(judge(guess, word), "miss", guess);

  assert.deepEqual([80, 40, 0].map((s) => guessPoints(s, 80)), [500, 300, 100]);
  assert.deepEqual([[0, 3], [1, 2], [2, 1], [3, 0]].map(([a, b]) => drawerPoints(a, b)), [0, 170, 330, 500]);

  const tab = table(t, 4);
  const word = tab.paint();
  const [a, b, c] = tab.raters();
  const drawer = tab.drawer();
  tab.act(drawer, { type: "guess", text: word });
  tab.act(a, { type: "guess", text: word });
  assert.equal(tab.game.view(a).me!.last!.points, 500);
  assert.equal(tab.points(a), 0, "Punkte erst mit der Auflösung");
  // Zu schnelle Tipps verfallen.
  tab.act(b, { type: "guess", text: "xyz" });
  tab.act(b, { type: "guess", text: word });
  assert.equal(tab.game.view(b).me!.last!.n, 1);
  tab.skip(40_000);
  tab.act(b, { type: "guess", text: word });
  assert.equal(tab.game.phase, "paint");
  tab.off.add(c); // offline und ohne Treffer: hält nicht auf und drückt die Quote nicht
  tab.skip(250);
  assert.equal(tab.game.phase, "reveal");
  assert.deepEqual([a, b, c, drawer].map(tab.points), [500, 300, 0, 500]);
});

test("Ablauf und Ausfälle: Fristen, Schonfrist, Pause, Überspringen, Reconnect und Revanche", (t) => {
  const tab = table(t, 3);
  const { game, off } = tab;
  const setup = { lang: "de", packs: ["klassik", "schwer"], rounds: 2 } as const;
  tab.act(1, { type: "setup", setup: { ...setup, packs: [...setup.packs] } }); // nur der Host
  assert.equal(game.view(0).setup!.rounds, 1);
  tab.act(0, { type: "setup", setup: { lang: "en", packs: ["klassik"], rounds: 1 } });
  assert.deepEqual(game.view(0).setup!.packs, ["en-classic"]);
  tab.act(0, { type: "setup", setup: { lang: "de", packs: [], rounds: 1 } });
  tab.act(0, { type: "setup", setup: { ...setup, packs: [...setup.packs] } });
  assert.equal(game.view(0).setup!.packs.length, 2);
  off.add(2).add(3);
  assert.equal(game.view(0).setup!.problem, "players");
  tab.act(0, { type: "begin" });
  assert.equal(game.phase, "setup");
  off.clear();
  tab.act(0, { type: "begin" });
  assert.equal(game.view(0).turns, 6);

  // Zug 1: Der Server wählt nach Ablauf, die Uhr beendet das Bild.
  tab.skip(10_000);
  assert.equal(game.phase, "paint");
  tab.act(tab.drawer(), ink());
  const stale = game.view(0).step - 1;
  game.act(0, stale, { type: "skip" });
  assert.equal(game.phase, "paint");

  // Fernseher weg: Uhr und Aktionen ruhen. Danach ist das ganze Bild wieder da, auch beim Zeichner.
  off.add(0);
  const { left } = game.view(1).clock!;
  tab.skip(5_000);
  tab.act(tab.drawer(), ink({ at: 1 }));
  assert.equal(game.view(1).paused, true);
  assert.equal(game.view(1).clock!.left, left);
  off.delete(0);
  assert.deepEqual(game.view(0).strokes, [{ c: 0, w: 0, p: [1, 2, 30, 40] }]);
  assert.deepEqual(game.view(tab.drawer()).me!.strokes, game.view(0).strokes);

  // Nur noch einer da: Die Uhr steht.
  for (const seat of tab.raters()) off.add(seat);
  tab.skip(5_000);
  assert.equal(game.view(0).waiting, true);
  assert.equal(game.view(0).clock!.left, left);
  off.clear();
  tab.skip(80_000);
  assert.equal(game.phase, "reveal");
  assert.deepEqual(game.view(0).reveal!.gains, []);
  tab.skip(4_000);
  assert.equal(game.view(0).turn, 2);

  // Zug 2: Der Zeichner fehlt beim Wählen, der Zug entfällt ohne Auflösung.
  off.add(tab.drawer());
  tab.skip(10_000);
  assert.deepEqual([game.phase, game.view(0).turn], ["choose", 3]);
  off.clear();

  // Zug 3: Kurz weg ist erlaubt, nach zehn Sekunden am Stück endet das Bild.
  tab.paint();
  off.add(tab.drawer());
  tab.skip(9_000);
  off.clear();
  tab.skip(250);
  off.add(tab.drawer());
  tab.skip(9_750);
  assert.equal(game.phase, "paint");
  tab.skip(250);
  assert.equal(game.phase, "reveal");
  off.clear();
  tab.act(0, { type: "skip" });

  // Überspringen geht in jeder Phase, auch wenn der Zeichner verbunden ist.
  assert.deepEqual([game.phase, game.view(0).turn], ["choose", 4]);
  tab.act(tab.raters()[0], { type: "skip" });
  assert.equal(game.view(0).turn, 4);
  tab.act(0, { type: "skip" });
  assert.equal(game.view(0).turn, 5);
  tab.paint();
  tab.act(0, { type: "skip" });
  assert.equal(game.phase, "reveal");
  tab.act(0, { type: "skip" });
  tab.act(0, { type: "skip" });
  assert.equal(game.phase, "finished");
  assert.equal(game.view(0).champions!.length, 3);
  const calls = tab.calls.notify;
  tab.skip(20_000);
  assert.equal(tab.calls.notify, calls, "Timer läuft nach dem Endstand weiter");

  const again = tab.make(game.carry());
  assert.notEqual(again.id, game.id);
  assert.equal(again.phase, "setup");
  assert.deepEqual(again.view(0).setup!.packs, ["klassik", "schwer"]);
  assert.equal(again.view(0).setup!.rounds, 2);
  assert.equal(again.carry().used.size, 3);
});

test("Zero-Leak: Wort und Auswahl kennt vor der Auflösung nur der Zeichner", (t) => {
  const tab = table(t, 3);
  const { game } = tab;
  tab.act(0, { type: "begin" });
  const drawer = tab.drawer();
  const [a, b] = tab.raters();
  const others = [0, a, b, 9]; // Platz 9 schaut zu
  const { options } = game.view(drawer).me!;
  assert.equal(new Set(options).size, 3);
  const closed = (secrets: readonly string[]) => {
    for (const seat of others) {
      const text = JSON.stringify(game.view(seat)).toLowerCase();
      for (const secret of secrets) assert(!text.includes(JSON.stringify(secret).slice(1, -1).toLowerCase()), seat + ": " + secret);
    }
  };
  closed(options!);
  const word = tab.paint();
  closed(options!);
  assert.equal(game.view(9).me, undefined);
  for (const seat of [a, b, 9]) assert.equal(game.view(seat).strokes ?? game.view(seat).ticker, undefined);

  // Knapp daneben: nur das eigene Handy bekommt überhaupt eine Nachricht.
  const near = "mein " + word;
  const calls = tab.calls.notify;
  tab.pushed.length = 0;
  tab.act(a, { type: "guess", text: near });
  assert.equal(game.view(a).me!.last!.result, "near");
  assert.deepEqual(tab.pushed, [a]);
  assert.equal(tab.calls.notify, calls);
  assert.deepEqual(game.view(0).ticker, []);
  for (const seat of [0, b, 9]) assert(!JSON.stringify(game.view(seat)).includes(near));

  // Falsch steht im Ticker, ein Treffer dort nur ohne Text.
  tab.act(b, { type: "guess", text: "Quatsch" });
  assert.deepEqual(tab.pushed, [a, 0, b]);
  tab.skip(1_000);
  tab.act(a, { type: "guess", text: word });
  assert.deepEqual(game.view(0).ticker, [{ n: 1, seat: b, text: "Quatsch" }, { n: 2, seat: a }]);
  for (const seat of [0, b, 9]) assert(!JSON.stringify(game.view(seat)).includes(JSON.stringify(word).slice(1, -1)));

  tab.act(0, { type: "skip" });
  assert.equal(game.view(9).reveal!.word, word);
  // Die übrigen beiden Wörter bleiben geheim.
  for (const seat of [...others, drawer])
    for (const other of options!.filter((o) => o !== word))
      assert(!JSON.stringify(game.view(seat)).includes(JSON.stringify(other)));
});
