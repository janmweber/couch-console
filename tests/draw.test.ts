import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { io, type Socket } from "socket.io-client";
import {
  bluffMs,
  cleanTitle,
  display,
  maxPoints,
  maxStrokePoints,
  maxStrokes,
  maxTitle,
  readStroke,
  titleKey,
  tooClose,
  voteMs,
  type DrawAction,
  type DrawSetup,
  type DrawStroke,
  type DrawView,
} from "../src/shared/draw.ts";
import { Draw, graceMs, minOptions, overrunMs, type DrawCarry } from "../src/server/draw/draw.ts";
import { loadCustom, packProblems, packs, type Pack } from "../src/server/draw/prompts.ts";
import { attachLobby } from "../src/server/lobby.ts";
import type { ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";

const names = ["Ada", "Ben", "Cem", "Dana", "Eli"];
const base: DrawSetup = { lang: "de", rounds: 1, seconds: 60, packs: ["skurril"], laughs: true };
const line = (n = 0): DrawStroke => ({ c: 1, w: 0, p: [n, 10, n + 5, 20] });
const spectator = 8;

// Tisch mit gemockter Uhr. `offline` enthält getrennte Plätze, 0 ist der Fernseher.
function table(t: TestContext, count = 3, patch: Partial<DrawSetup> = {}, previous?: DrawCarry) {
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["setInterval"] });
  const offline = new Set<number>();
  const seats = Array.from({ length: count }, (_, i) => i + 1);
  let notified = 0;
  const game = new Draw(
    seats.map((seat) => ({ seat, name: names[seat - 1], character: seat - 1 })),
    () => notified++,
    (seat) => !offline.has(seat),
    previous,
  );
  t.after(() => game.dispose());
  const view = (seat = 0) => game.view(seat);
  const act = (seat: number, action: DrawAction) => game.act(seat, view().step, action);
  const raw = (seat: number, action: unknown) => game.act(seat, view().step, action);
  const wait = (ms: number) => t.mock.timers.tick(ms);
  const sketch = (seat: number, ...strokes: DrawStroke[]) =>
    act(seat, { type: "strokes", from: view(seat).me!.strokes!.length, strokes });
  const draw = (...who: number[]) => {
    for (const seat of who) {
      sketch(seat, line(seat));
      act(seat, { type: "done" });
    }
  };
  const artist = () => seats.find((seat) => view(seat).me?.role === "artist")!;
  const guessers = () => seats.filter((seat) => seat !== artist());
  const lie = (seat: number, text: string) => act(seat, { type: "lie", text });
  const lies = () => {
    for (const seat of guessers()) lie(seat, "Quatsch Nummer " + "xyzuvw"[seat].repeat(6));
  };
  const own = (seat: number) => view(seat).me!.own!;
  const until = (phase: DrawView["phase"]) => {
    for (let i = 0; view().phase !== phase; i++) {
      assert(i < 60, phase + " wird nicht erreicht");
      act(0, { type: view().phase === "reveal" ? "next" : "close" });
    }
  };
  if (!previous) act(0, { type: "setup", setup: { ...base, ...patch } });
  return {
    game, offline, seats, view, act, raw, wait, sketch, draw, artist, guessers, lie, lies, own, until,
    begin: () => act(0, { type: "begin" }),
    notified: () => notified,
  };
}

// Tisch, an dem gerade ein Bild hängt.
function hung(t: TestContext, count = 3, patch: Partial<DrawSetup> = {}) {
  const game = table(t, count, patch);
  game.begin();
  game.draw(...game.seats);
  assert.equal(game.view().phase, "bluff");
  return game;
}

// ---------- 1. Prompt-Packs ----------

test("Packs: Schema, Umfang, eindeutige IDs und Texte, je zwei Haus-Lügen", () => {
  const sizes = Object.fromEntries(packs.map((p) => [p.id, p.prompts.length]));
  assert.deepEqual(sizes, { skurril: 60, "en-quirky": 60, bissig: 40, "en-biting": 40 });
  const ids = packs.flatMap((p) => p.prompts.map((q) => q.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const pack of packs) {
    assert.deepEqual(packProblems(pack), [], pack.id);
    for (const { id, text, decoys } of pack.prompts) {
      assert.equal(decoys?.length, 2, id);
      for (const title of [text, ...decoys!])
        assert(title.length >= 1 && [...title].length <= maxTitle && cleanTitle(title) === title, id);
    }
  }
  for (const lang of ["de", "en"]) {
    const texts = packs
      .filter((p) => p.lang === lang)
      .flatMap((p) => p.prompts.flatMap((q) => [q.text, ...q.decoys!]))
      .map(titleKey);
    const doubled = texts.filter((text, i) => texts.indexOf(text) !== i);
    assert.deepEqual(doubled, [], lang + ": doppelt über Packs hinweg");
  }
});

test("Packs: Fehler werden erkannt, ein kaputtes eigenes Pack wird mit Warnung ausgelassen", (t) => {
  const pack = (...prompts: unknown[]) =>
    ({ id: "custom", title: "Test", note: "", prompts }) as unknown as Pack;
  const good = { id: "custom-1", text: "Hamster im Stau", decoys: ["Nager auf der A7"] };
  assert.deepEqual(packProblems(pack(good)), []);
  for (const [why, bad] of Object.entries({
    prefix: { ...good, id: "fremd-1" },
    leer: { ...good, text: " " },
    lang: { ...good, text: "x".repeat(maxTitle + 1) },
    punkt: { ...good, text: "Hamster im Stau." },
    artikel: { ...good, text: "Ein Hamster im Stau" },
    nah: { ...good, decoys: ["Hamster im Staub"] },
    viele: { ...good, decoys: ["Eins", "Zwei", "Drei"] },
  }))
    assert.notDeepEqual(packProblems(pack(bad)), [], why);
  assert.notDeepEqual(packProblems(pack(good, good)), [], "doppelt");
  assert.notDeepEqual(packProblems(pack()), [], "ohne Prompts");

  // Eigener Ordner: Eine echte custom.local.json im Projekt bleibt unberührt.
  const folder = mkdtempSync(join(tmpdir(), "draw-"));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const warn = t.mock.method(console, "warn", () => {});
  const load = (content: string) => {
    const file = join(folder, "custom.local.json");
    writeFileSync(file, content);
    return loadCustom(pathToFileURL(file));
  };
  assert.equal(loadCustom(pathToFileURL(join(folder, "fehlt.json"))), undefined);
  assert.equal(warn.mock.callCount(), 0);
  assert.equal(load(JSON.stringify(pack(good)))?.prompts.length, 1);
  const broken = ["{ kaputt", "null", '{"id":"custom"}', '{"id":"custom","prompts":[null]}'];
  for (const content of [...broken, JSON.stringify({ ...pack(good), id: "anders" })])
    assert.equal(load(content), undefined, content);
  assert.equal(warn.mock.callCount(), broken.length + 1);
});

// ---------- 2. Striche ----------

test("Striche: gültige werden sauber übernommen, ungültige und zu viele verworfen", (t) => {
  assert.deepEqual(readStroke({ ...line(), name: "Ada" }), line());
  assert.deepEqual(readStroke({ c: 3, w: 1, p: [0, 1000] }), { c: 3, w: 1, p: [0, 1000] });
  const invalid: unknown[] = [
    null, "x", {}, { ...line(), c: 4 }, { ...line(), c: "1" }, { ...line(), w: 2 }, { ...line(), w: -1 },
    { ...line(), p: [] }, { ...line(), p: [1, 2, 3] }, { ...line(), p: [1.5, 2] }, { ...line(), p: [-1, 2] },
    { ...line(), p: [1, 1001] }, { ...line(), p: ["1", 2] }, { ...line(), p: [NaN, 2] }, { ...line(), p: "12" },
    { ...line(), p: Array(maxStrokePoints * 2 + 2).fill(1) },
  ];
  for (const stroke of invalid) assert.equal(readStroke(stroke), undefined, JSON.stringify(stroke));

  const { view, raw, act, sketch, begin } = table(t);
  begin();
  const mine = () => view(1).me!.strokes!;
  for (const stroke of invalid) raw(1, { type: "strokes", from: 0, strokes: [line(), stroke] });
  for (const from of [-1, 0.5, 1, "0", undefined]) raw(1, { type: "strokes", from, strokes: [line()] });
  raw(1, { type: "strokes", from: 0, strokes: "viele" });
  raw(1, null);
  assert.deepEqual(mine(), []);
  act(1, { type: "done" });
  assert.equal(view(1).me!.done, false, "ohne Strich kein „Fertig“");

  // `from` überspringt Bekanntes und ignoriert Lücken.
  sketch(1, line(1), line(2));
  act(1, { type: "strokes", from: 1, strokes: [line(2), line(3)] });
  act(1, { type: "strokes", from: 4, strokes: [line(9)] });
  assert.deepEqual(mine(), [line(1), line(2), line(3)]);

  // „Zurück“ gilt einmal pro Bild.
  act(1, { type: "undo" });
  act(1, { type: "undo" });
  assert.deepEqual([mine().length, view(1).me!.undo], [2, false]);

  // Grenzen je Bild: Striche und Punkte. Was darüber liegt, wird ganz verworfen.
  const dot: DrawStroke = { c: 0, w: 0, p: [1, 1] };
  sketch(1, ...Array(maxStrokes - 1).fill(dot));
  assert.equal(mine().length, 2);
  sketch(1, ...Array(maxStrokes - 2).fill(dot));
  sketch(1, dot);
  assert.equal(mine().length, maxStrokes);
  const long: DrawStroke = { c: 0, w: 1, p: Array(maxStrokePoints * 2).fill(7) };
  const fitting = Math.floor(maxPoints / maxStrokePoints);
  sketch(2, ...Array(fitting + 1).fill(long));
  assert.equal(view(2).me!.strokes!.length, 0);
  sketch(2, ...Array(fitting).fill(long));
  assert.equal(view(2).me!.strokes!.length, fitting);

  act(1, { type: "done" });
  act(1, { type: "strokes", from: 0, strokes: [] });
  act(1, { type: "undo" });
  assert.deepEqual([mine().length, view(1).me!.done], [maxStrokes, true], "nach „Fertig“ steht das Bild");
});

// ---------- 3. Lügen, Wertung und Optionen ----------

test("Titel: Vergleich und einheitliche Anzeige", () => {
  for (const same of ["krake beim händeschütteln!", "Die Krake beim Haendeschuetteln", "Krake beim Händeschüttelnn"])
    assert(tooClose(same, "Krake beim Händeschütteln"), same);
  assert(!tooClose("Krake beim Zahnarzt", "Krake beim Händeschütteln"));
  assert(!tooClose("Hund", "Mund"), "kurze Titel ohne Toleranz");
  assert.equal(display("„Ein trauriger Steuerberater.“", "de"), "TRAURIGER STEUERBERATER");
  assert.equal(display("An der Bar", "de"), "AN DER BAR");
});

test("Lügen: Original und Doppeltes kommen zurück, das Haus füllt auf vier Titel auf", (t) => {
  const { view, act, raw, lie, artist, guessers, own } = hung(t);
  const [a, b] = guessers();
  const original = view(artist()).me!.prompt!;
  lie(a, original.toUpperCase() + "!");
  assert.deepEqual(view(a).me!.rejected, { n: 1, reason: "original" });
  lie(a, "Der " + original.slice(0, 5) + original.slice(6)); // ein Buchstabe fehlt
  assert.deepEqual(view(a).me!.rejected, { n: 2, reason: "original" });
  assert.equal(view(a).me!.lie, undefined);
  assert.equal(view(b).me!.rejected, undefined);
  for (const text of ["", "  ", "x".repeat(maxTitle + 1), 7]) raw(a, { type: "lie", text });
  lie(artist(), "Vom Künstler");
  lie(spectator, "Vom Sofa");
  assert.equal(view().progress!.done, 0);

  lie(a, "Wal im Fahrstuhl");
  lie(a, "Zweiter Versuch");
  lie(b, "ein WAL im Fahrstuhl!");
  assert.deepEqual([view(a).me!.lie, view(b).me!.rejected?.reason], ["Wal im Fahrstuhl", "taken"]);
  lie(b, "Wal im Treppenhaus");

  const { phase, options = [] } = view();
  assert.equal(phase, "vote");
  assert.equal(options.length, minOptions);
  assert.equal(new Set(options.map((o) => titleKey(o.text))).size, minOptions);
  assert(options.some((o) => titleKey(o.text) === titleKey(original)));

  // Weder Stimme noch Lacher für die eigene Lüge; der Künstler und Zuschauer stimmen nicht ab.
  act(a, { type: "vote", option: own(a) });
  act(a, { type: "vote", option: own(b), laugh: own(a) });
  act(a, { type: "vote", option: "unbekannt" });
  act(artist(), { type: "vote", option: own(a) });
  act(spectator, { type: "vote", option: own(a) });
  assert.equal(view().progress!.done, 0);
});

test("Wertung: Treffer, Fallen, Künstler, Lacher und Award; ohne Lüge springt das Haus ein", (t) => {
  const { view, act, wait, lie, artist, guessers, own, until } = hung(t, 5);
  const [a, b, c, d] = guessers();
  const painter = artist();
  const original = titleKey(view(painter).me!.prompt!);
  // `d` schweigt: Nach Ablauf der Uhr geht es trotzdem weiter.
  lie(a, "Wal im Fahrstuhl");
  lie(b, "Ampel mit Liebeskummer");
  lie(c, "Zahnarzt im Schlauchboot");
  wait(bluffMs + overrunMs);
  assert.equal(view().phase, "vote");
  const real = view().options!.find((o) => titleKey(o.text) === original)!.id;
  act(a, { type: "vote", option: real, laugh: own(b) });
  act(b, { type: "vote", option: real, laugh: real });
  act(c, { type: "vote", option: own(b), laugh: own(b) });
  act(d, { type: "vote", option: own(b), laugh: own(a) });

  // Falle, Original, Lacher, Punkte: Der Stand ändert sich erst mit dem letzten Takt.
  const beats: string[] = [];
  while (view().phase === "reveal" && view().picture!.index === 1) {
    const { reveal, seats } = view();
    beats.push(reveal!.beat);
    if (reveal!.beat === "scores") {
      const points = Object.fromEntries(seats.map((p) => [p.seat, p.points]));
      assert.deepEqual(points, { [a]: 1100, [b]: 2200, [c]: 0, [d]: 0, [painter]: 1000 });
      assert.deepEqual(Object.fromEntries(reveal!.gains!.map((g) => [g.seat, g.points])), {
        [a]: 1100, [b]: 2200, [painter]: 1000,
      });
    } else assert(seats.every((p) => p.points === 0) && !reveal!.gains);
    act(0, { type: "next" });
  }
  assert.deepEqual(beats, ["trap", "truth", "laughs", "scores"]);

  until("finished");
  assert.deepEqual(view().champions, [b]);
  assert.deepEqual(view().jokers, { seats: [b], laughs: 2 }, "Lacher auf das Original zählen für niemanden");
  assert.equal(view().gallery!.length, 5);
});

test("Optionen: Sprachwechsel, ohne Lacher, zwei Bilder und Revanche", (t) => {
  const first = table(t, 4);
  first.act(0, { type: "setup", setup: { ...base, lang: "en", packs: ["skurril"] } });
  assert.deepEqual([first.view().setup!.lang, first.view().setup!.packs], ["en", ["en-quirky"]]);
  const wish: DrawSetup = { lang: "en", rounds: 2, seconds: 45, packs: ["en-quirky", "en-biting"], laughs: false };
  first.act(0, { type: "setup", setup: wish });
  for (const bad of [{ packs: [] }, { packs: ["bissig"] }, { seconds: 50 }, { rounds: 3 }, { lang: "fr" }, { laughs: 1 }])
    first.raw(0, { type: "setup", setup: { ...wish, ...bad } });
  first.act(1, { type: "setup", setup: base });
  const shown = ({ available: _a, problem: _p, ...setup }: NonNullable<DrawView["setup"]>) => setup;
  assert.deepEqual(shown(first.view().setup!), wish);

  first.begin();
  const english = new Set(packs.filter((p) => p.lang === "en").flatMap((p) => p.prompts.map((q) => q.text)));
  const titles = first.seats.map((seat) => first.view(seat).me!.prompt!);
  assert(titles.every((title) => english.has(title)));
  first.draw(...first.seats);
  first.lies();
  const [a, b] = first.guessers();
  first.act(a, { type: "vote", option: first.own(b), laugh: first.own(b) });
  assert.deepEqual([first.view(a).me!.voted, first.view(a).me!.laughed], [first.own(b), undefined]);
  first.until("draw");
  assert.equal(first.view().round, 2);
  titles.push(...first.seats.map((seat) => first.view(seat).me!.prompt!));
  first.until("finished");

  const carry = first.game.carry();
  assert.equal(carry.used.size, 8);
  const again = table(t, 4, {}, carry);
  assert.deepEqual(shown(again.view().setup!), wish);
  assert(again.view().seats.every((p) => p.points === 0));
  again.begin();
  for (const seat of again.seats) titles.push(again.view(seat).me!.prompt!);
  assert.equal(new Set(titles).size, 12, "keine Wiederholung in der Revanche");
});

// ---------- 4. Ausfälle und Uhren ----------

test("Schonfrist: ein getrenntes Handy hält draw, bluff und vote höchstens 15 s auf", (t) => {
  const { view, act, wait, offline, draw, sketch, seats, artist, guessers, lie, own } = table(t, 4);
  act(0, { type: "begin" });
  sketch(4, line());
  offline.add(4);
  draw(1, 2, 3);
  wait(graceMs - 250);
  assert.equal(view().phase, "draw");
  wait(250);
  assert.equal(view().phase, "bluff");
  assert.equal(view().picture!.count, 4, "ein unbestätigtes Bild zählt");
  offline.clear();
  wait(250);

  const [gone, ...rest] = guessers();
  offline.add(gone);
  for (const seat of rest) lie(seat, "Lüge " + "xyzuvw"[seat].repeat(8));
  wait(graceMs - 250);
  assert.equal(view().phase, "bluff");
  // Zurück und wieder weg: Die Frist beginnt neu.
  offline.clear();
  wait(250);
  offline.add(gone);
  wait(graceMs - 250);
  assert.equal(view().phase, "bluff");
  assert.equal(view().progress!.total, 3, "die Gesamtzahl verrät niemanden");
  wait(250);
  assert.equal(view().phase, "vote");

  // Wer rechtzeitig zurückkommt, wird sofort wieder erwartet, noch vor dem nächsten Takt.
  offline.delete(gone);
  act(rest[0], { type: "vote", option: own(rest[1]) });
  act(rest[1], { type: "vote", option: own(rest[0]) });
  assert.equal(view().phase, "vote");
  wait(250);
  offline.add(gone);
  wait(graceMs - 250);
  assert.equal(view().phase, "vote");
  wait(250);
  assert.equal(view().phase, "reveal");
  assert(seats.includes(artist()));
});

test("Uhren und Host-Knopf beenden jede Phase, niemand sonst", (t) => {
  const { view, act, wait, sketch, seats, begin } = table(t);
  begin();
  for (const seat of seats) sketch(seat, line());
  act(1, { type: "close" });
  assert.equal(view().phase, "draw");
  wait(60_000);
  assert.deepEqual([view().phase, view().clock!.left], ["draw", 0]);
  sketch(1, line(5)); // Nachlauf: der angefangene Strich kommt noch an
  assert.equal(view(1).me!.strokes!.length, 2);
  wait(overrunMs);
  assert.equal(view().phase, "bluff");
  wait(bluffMs + overrunMs);
  assert.equal(view().phase, "vote");
  wait(voteMs + overrunMs);
  assert.deepEqual([view().phase, view().reveal!.beat], ["reveal", "truth"], "ohne Stimmen direkt zum Original");
  wait(4000);
  assert.equal(view().reveal!.beat, "scores");
  wait(8000);
  assert.deepEqual([view().phase, view().picture!.index], ["bluff", 2]);

  const { step } = view();
  act(0, { type: "close" });
  assert.equal(view().phase, "vote");
  act(0, { type: "close" });
  assert.equal(view().phase, "reveal");
  assert.equal(view().step, step + 2);
});

test("Leere Bilder werden übersprungen, leere Runden beenden die Partie", (t) => {
  const some = table(t, 4);
  some.begin();
  some.offline.add(4); // weg, ohne einen Strich
  some.draw(1, 2, 3);
  some.wait(graceMs);
  assert.deepEqual([some.view().phase, some.view().picture!.count], ["bluff", 3]);
  some.until("finished");
  const artists = some.view().gallery!.map((p) => p.artist);
  assert.deepEqual(artists.sort(), [1, 2, 3]);

  const none = table(t, 3, { rounds: 2 });
  none.begin();
  none.wait(60_000 + overrunMs);
  assert.deepEqual([none.view().phase, none.view().round], ["draw", 2]);
  none.act(0, { type: "close" });
  assert.deepEqual([none.view().phase, none.view().gallery], ["finished", []]);
});

test("Fernseher getrennt: Uhr und Aktionen ruhen, nur Striche kommen noch an", (t) => {
  const { view, act, wait, offline, draw, sketch, begin, guessers, lie } = table(t);
  begin();
  wait(10_000);
  sketch(1, line(1));
  const { left } = view().clock!;
  offline.add(0);
  offline.add(3);
  wait(120_000);
  assert.deepEqual([view(1).paused, view(1).clock!.left], [true, left]);
  sketch(1, line(2));
  act(1, { type: "undo" });
  act(1, { type: "done" });
  act(0, { type: "close" });
  assert.deepEqual([view(1).me!.strokes!.length, view(1).me!.undo, view(1).me!.done], [2, true, false]);

  offline.delete(0);
  assert.deepEqual([view(1).paused, view(1).clock!.left], [false, left]);
  // Auch die Schonfrist ruhte.
  act(1, { type: "done" });
  draw(2);
  wait(graceMs - 250);
  assert.equal(view().phase, "draw");
  offline.delete(3);
  draw(3);

  const [a] = guessers();
  offline.add(0);
  lie(a, "Wal im Fahrstuhl");
  assert.equal(view().progress!.done, 0);
  offline.delete(0);
  lie(a, "Wal im Fahrstuhl");
  assert.equal(view().progress!.done, 1);
});

test("Ohne Mitspieler steht die Partie, der Host kommt trotzdem weiter", (t) => {
  const { view, act, wait, offline, seats } = hung(t);
  for (const seat of seats) offline.add(seat);
  const { left } = view().clock!;
  wait(120_000);
  assert.deepEqual([view().phase, view().waiting, view().clock!.left], ["bluff", true, left]);
  act(0, { type: "close" });
  act(0, { type: "close" });
  assert.deepEqual([view().phase, view().waiting], ["reveal", true]);
  offline.delete(1);
  wait(4000);
  assert.deepEqual([view().reveal!.beat, view().waiting], ["scores", true]);
  wait(60_000);
  assert.equal(view().picture!.index, 1, "kein neues Bild für eine Person");
  offline.delete(2);
  assert.equal(view().waiting, false);
  wait(8000);
  assert.equal(view().picture!.index, 2);
});

test("dispose() hält in jeder Phase den Takt an", (t) => {
  for (const phase of ["setup", "draw", "bluff", "vote", "reveal", "finished"] as const) {
    const { game, view, wait, begin, draw, seats, until, notified } = table(t);
    if (phase !== "setup") {
      begin();
      if (phase !== "draw") draw(...seats);
      until(phase);
    }
    const before = [notified(), view().step];
    game.dispose();
    wait(200_000);
    assert.deepEqual([notified(), view().step], before, phase);
  }
});

test("Socket: Handy und Fernseher kehren mit vollem Stand zurück, leave beendet sofort", { timeout: 20_000 }, async (t) => {
  const server = createServer();
  const lobby = attachLobby(server, "https://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const sockets: Socket<ServerEvents, ClientEvents>[] = [];
  t.after(async () => {
    for (const socket of sockets) socket.disconnect();
    await lobby.close();
  });
  async function enter(action: Parameters<ClientEvents["enter"]>[0]) {
    const socket: Socket<ServerEvents, ClientEvents> = io(url, { forceNew: true, reconnection: false });
    sockets.push(socket);
    const seen: { view?: View } = {};
    socket.on("view", (view) => (seen.view = view));
    const reply = await socket.timeout(3000).emitWithAck("enter", action);
    assert(!("error" in reply));
    const game = () => seen.view?.draw;
    const send = (a: DrawAction) => socket.emit("draw", game()!.id, game()!.step, a);
    return { socket, game, send, token: reply.token, first: reply.view };
  }
  let host = await enter({ type: "create" });
  const phones: Awaited<ReturnType<typeof enter>>[] = [];
  for (const name of names.slice(0, 3)) phones.push(await enter({ type: "join", code: host.first.code, name }));
  host.socket.emit("start", null, "draw");
  await t.waitFor(() => assert.equal(host.game()?.phase, "setup"));
  host.send({ type: "begin" });
  await t.waitFor(() => assert(phones.every((p) => p.game()?.phase === "draw")));

  // Zweite Verbindung derselben Sitzung: Das späte Trennen der alten meldet die neue nicht ab.
  const old = phones[0];
  const { prompt } = old.game()!.me!;
  old.send({ type: "strokes", from: 0, strokes: [line(1), line(2)] });
  old.send({ type: "undo" });
  await t.waitFor(() => assert.equal(old.game()!.me!.strokes!.length, 1));
  const gone = new Promise((resolve) => old.socket.once("disconnect", resolve));
  phones[0] = await enter({ type: "resume", token: old.token });
  await gone;
  await new Promise((resolve) => setTimeout(resolve, 100));
  const { me } = phones[0].first.draw!;
  assert.deepEqual([me!.prompt, me!.strokes, me!.undo, me!.done], [prompt, [line(1)], false, false]);
  assert(host.game()!.seats.every((p) => p.online));

  phones[0].send({ type: "done" });
  for (const phone of phones.slice(1)) {
    phone.send({ type: "strokes", from: 0, strokes: [line()] });
    phone.send({ type: "done" });
  }
  await t.waitFor(() => assert(phones.every((p) => p.game()?.phase === "bluff")));
  const back = async (i: number): Promise<DrawView> => {
    phones[i].socket.disconnect();
    await t.waitFor(() => assert.equal(host.game()!.seats[i].online, false));
    phones[i] = await enter({ type: "resume", token: phones[i].token });
    return phones[i].first.draw!;
  };
  const [a, b] = [0, 1, 2].filter((i) => phones[i].game()!.me!.role === "guesser");
  phones[a].send({ type: "lie", text: "Wal im Fahrstuhl" });
  await t.waitFor(() => assert.equal(host.game()!.progress!.done, 1));
  assert.equal((await back(a)).me!.lie, "Wal im Fahrstuhl");
  phones[b].send({ type: "lie", text: "Ampel mit Liebeskummer" });
  await t.waitFor(() => assert(phones.every((p) => p.game()?.phase === "vote")));
  const option = phones[b].game()!.me!.own!;
  phones[a].send({ type: "vote", option, laugh: option });
  await t.waitFor(() => assert.equal(host.game()!.progress!.done, 1));
  const voted = await back(a);
  assert.deepEqual([voted.phase, voted.me!.voted, voted.me!.laughed], ["vote", option, option]);
  assert(voted.seats.every((p: DrawView["seats"][number]) => p.points === 0));

  host.socket.disconnect();
  await t.waitFor(() => assert(phones.every((p) => p.game()!.paused)));
  host = await enter({ type: "resume", token: host.token });
  await t.waitFor(() => assert(phones.every((p) => !p.game()!.paused)));
  assert.equal(host.first.draw!.picture!.strokes!.length, 1);
  host.socket.emit("leave", host.first.draw!.id);
  await t.waitFor(() => assert(phones.every((p) => !p.game())));
});

// ---------- 5. Zero-Leak ----------

test("Zero-Leak: keine Ansicht verrät Prompt, Striche, Künstler oder Autoren zu früh", (t) => {
  const { view, act, sketch, seats, begin, artist, guessers, lie, own, until } = table(t, 4);
  begin();
  const everyone = [0, ...seats, spectator];
  const prompts = new Map(seats.map((seat) => [seat, view(seat).me!.prompt!]));
  for (const seat of seats) sketch(seat, { c: 2, w: 1, p: [900 + seat, 777] });
  const mentions = (json: string, seat: number) =>
    json.includes(JSON.stringify(prompts.get(seat))) || json.includes(`[${900 + seat},777]`);
  for (const seat of everyone) {
    const json = JSON.stringify(view(seat));
    for (const other of seats)
      assert.equal(mentions(json, other), other === seat, `draw: Platz ${seat} über ${other}`);
    if (seat !== 0 && seat !== spectator) continue;
    assert.equal(view(seat).me, undefined);
    assert(!json.includes("strokes"));
  }
  assert.deepEqual(view(spectator).exhibited, []);
  for (const seat of seats) act(seat, { type: "done" });

  const secret = ["artist", "isReal", "authors", "voters"];
  // JSON.stringify lässt undefinierte Felder weg, genau wie die Leitung.
  const sealed = () => {
    for (const seat of everyone) {
      const { me, ...open } = JSON.parse(JSON.stringify(view(seat))) as DrawView;
      const json = JSON.stringify(open);
      for (const key of secret) assert(!json.includes(`"${key}"`), `${open.phase}: ${key} an Platz ${seat}`);
      assert.equal("strokes" in open.picture!, seat === 0, "das Bild geht nur an den Fernseher");
      assert.equal(me?.role, seat === 0 || seat === spectator ? undefined : seat === artist() ? "artist" : "guesser");
      assert.equal(me?.prompt, seat === artist() ? prompts.get(seat) : undefined);
      for (const other of seats) if (other !== artist()) assert(!json.includes(prompts.get(other)!));
    }
    assert.deepEqual(view(spectator).exhibited, [], "das laufende Bild fehlt noch");
  };
  const painter = artist();
  const [a, b, c] = guessers();
  sealed();
  lie(a, "Wal im Fahrstuhl");
  sealed();
  for (const seat of everyone)
    assert.equal(JSON.stringify(view(seat)).includes("Wal im Fahrstuhl"), seat === a);
  lie(b, "Ampel mit Liebeskummer");
  lie(c, "Zahnarzt im Schlauchboot");
  assert.equal(view().phase, "vote");
  sealed();
  for (const seat of everyone)
    for (const option of view(seat).options!) assert.deepEqual(Object.keys(option).sort(), ["id", "text"]);
  act(b, { type: "vote", option: own(a) });
  sealed();
  for (const seat of everyone.filter((s) => s !== b)) assert.equal(view(seat).me?.voted, undefined);
  act(a, { type: "vote", option: own(c) });
  act(c, { type: "vote", option: own(a) });

  // Erste Falle: nur dieser Titel ist offen, weder Original noch Künstler.
  assert.equal(view().reveal!.beat, "trap");
  for (const seat of everyone) {
    const { options, reveal, picture } = view(seat);
    const known = options!.filter((o) => Object.keys(o).length > 2);
    assert.deepEqual(known.map((o) => [o.id, o.isReal]), [[reveal!.option, false]]);
    assert.equal(picture!.artist, undefined);
  }
  assert.deepEqual(view(spectator).exhibited, []);
  act(0, { type: "next" });
  act(0, { type: "next" });
  assert.equal(view().reveal!.beat, "truth");
  assert.equal(view().picture!.artist, painter);
  const shown = { title: prompts.get(painter)!, artist: painter };
  assert.deepEqual(view(spectator).exhibited, [shown]);
  act(0, { type: "next" });
  act(0, { type: "next" });
  assert.deepEqual([view().phase, view(spectator).exhibited], ["bluff", [shown]]);

  until("finished");
  assert.equal(view(spectator).exhibited!.length, 4);
  for (const seat of [...seats, spectator]) assert(!JSON.stringify(view(seat)).includes("strokes"));
});
