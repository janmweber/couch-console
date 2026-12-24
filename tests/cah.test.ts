import test from "node:test";
import assert from "node:assert/strict";
import { capital, cleanText, fill, handSize, maxText, type CahSetup } from "../src/shared/cah.ts";
import { Cah, graceMs, resultMs } from "../src/server/cah/cah.ts";
import { deckProblems, decks } from "../src/server/cah/decks.ts";

const people = ["Ada", "Ben", "Cem", "Dana"].map((name, i) => ({
  seat: i + 1,
  name,
  character: i,
}));

const base: CahSetup = {
  lang: "de",
  mode: "czar",
  target: 5,
  clock: 0,
  decks: ["bissig"],
  blanks: 1,
  rando: false,
  pairs: true,
  mulligan: false,
  insider: false,
};

function table(count = people.length) {
  const offline = new Set<number>();
  const crowd = people.slice(0, count);
  const game = new Cah(crowd, () => {}, (seat) => !offline.has(seat));
  const act = (seat: number, action: unknown) => game.act(seat, game.view(0).step, action);
  const submit = (seat: number) => {
    const view = game.view(seat);
    const cards = view.me!.hand.slice(0, view.black!.pick).map((c) => ({ card: c.id }));
    act(seat, { type: "submit", cards });
  };
  const others = () => crowd.map((p) => p.seat).filter((s) => s !== game.view(0).czar);
  const setup = (patch: Partial<CahSetup> = {}) =>
    act(0, { type: "setup", setup: { ...base, ...patch } });
  return { game, offline, act, submit, others, setup };
}

// Beginnt so lange neue Partien, bis die erste schwarze Karte `pick` Lücken hat.
function begun(patch: Partial<CahSetup> = {}, pick?: 1 | 2, count?: number) {
  for (let i = 0; i < 1000; i++) {
    const next = table(count);
    next.setup(patch);
    next.act(0, { type: "begin" });
    if (!pick || next.game.view(0).black?.pick === pick) return next;
    next.game.dispose();
  }
  throw Error("keine passende Karte");
}

// Zugriff auf Internes nur für Beweise, die sich von außen nicht führen lassen.
const secret = (game: Cah) =>
  game as unknown as {
    submissions: { id: string; author: unknown }[];
    cards: () => { black: { id: string; pick: number }[]; white: { id: string; text: string }[] };
  };

// Keine fremde Hand und vor der Enthüllung kein Autor, in keiner Ansicht.
function audit(game: Cah) {
  const views = [0, 1, 2, 3, 4].map((seat) => game.view(seat));
  assert.equal(views[0].me, undefined);
  for (const [seat, view] of views.entries()) {
    const json = JSON.stringify(view);
    for (const [other, { me }] of views.entries())
      if (other && other !== seat)
        for (const card of me?.hand ?? []) assert(!json.includes(card.id), "fremde Handkarte sichtbar");
    if (view.phase !== "result" && view.phase !== "finished")
      assert(
        view.submissions.every((s) => s.author === undefined && s.votes === undefined),
        "Autor oder Stimmen zu früh sichtbar",
      );
  }
}

test("Decks sind gültig und Lücken werden sauber gefüllt", () => {
  for (const deck of decks) assert.deepEqual(deckProblems(deck), [], deck.id);
  const bissig = decks.find((d) => d.id === "bissig")!;
  assert(bissig.black.length >= 30);
  assert(bissig.black.filter((c) => c.pick === 2).length >= 6);
  assert(bissig.white.length >= 80);
  const bad = { ...bissig, black: [{ id: "bissig-x", pick: 2 as const, text: "Nur ___ hier." }] };
  assert.equal(deckProblems(bad).length, 2);

  const text = (black: string, answers: string[]) =>
    fill(black, answers)
      .map((p) => p.text)
      .join("");
  assert.equal(
    text("Was? ___. Dann ___.", ["die Urne", "das Kind"]),
    "Was? Die Urne. Dann das Kind.",
  );
  assert.equal(capital("„ärger“"), "„Ärger“");
});

test("Runde mit zwei Lücken: Abgabe, Reveal, Kür, Punkt, Nachziehen, Zar-Wechsel", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const found = begun({}, 2);
  const { game, act, submit, others } = found;
  t.after(() => game.dispose());
  let view = game.view(0);
  const czar = view.czar!;
  const [first, ...rest] = others();
  const hand = game.view(first).me!.hand;
  const foreign = game.view(rest[0]).me!.hand[0].id;
  const c = (card: string) => ({ card });
  for (const cards of [
    [c(hand[0].id)],
    [c(hand[0].id), c(hand[0].id)],
    [c(hand[0].id), c(foreign)],
    [hand[0].id, hand[1].id],
    "x",
    [c(hand[0].id), {}],
  ])
    act(first, { type: "submit", cards });
  submit(czar);
  assert(game.view(0).seats.every((p) => !p.done), "ungültige Abgaben zählen nicht");

  const texts = hand.slice(0, 2).map((c) => c.text);
  submit(first);
  submit(first);
  audit(game);
  assert.deepEqual(game.view(first).me!.submitted, texts, "Reihenfolge bleibt, erste Abgabe gilt");
  for (const seat of rest) submit(seat);
  assert.equal(game.phase, "reveal");

  act(first, { type: "reveal" });
  act(0, { type: "reveal" });
  const { step } = game.view(0);
  game.act(czar, step, { type: "reveal" });
  game.act(czar, step, { type: "reveal" }); // Doppelklick
  view = game.view(0);
  assert.deepEqual(view.submissions.map((s) => !!s.texts), [true, false, false]);
  assert.deepEqual(view.submissions[1], {});
  audit(game);
  act(czar, { type: "pick", submission: view.submissions[0].id });
  assert.equal(game.phase, "reveal", "Kür erst nach vollständigem Reveal");
  act(czar, { type: "reveal" });
  act(czar, { type: "reveal" });
  assert.equal(game.phase, "reveal", "auch die letzte Antwort bleibt zum Vorlesen stehen");
  assert(game.view(0).submissions.every((s) => s.texts));
  act(czar, { type: "reveal" });
  assert.equal(game.phase, "judge");
  audit(game);

  const target = game.view(0).submissions.find((s) => s.texts![0] === texts[0])!.id;
  act(first, { type: "pick", submission: target });
  assert.equal(game.phase, "judge", "nur der Zar kürt");
  act(czar, { type: "pick", submission: target });
  view = game.view(0);
  assert.equal(view.submissions.find((s) => s.id === view.winners![0])!.author, first);
  assert.equal(view.seats.find((p) => p.seat === first)!.points, 1);
  audit(game);

  t.mock.timers.tick(resultMs);
  view = game.view(0);
  assert.equal(view.phase, "select");
  assert.equal(view.czar, (czar % 4) + 1);
  for (const { seat } of people) assert.equal(game.view(seat).me!.hand.length, handSize);
});

test("Partie endet beim Ziel, Stapel reichen durch Neumischen", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game, act, submit, others, setup } = table();
  t.after(() => game.dispose());
  setup({ target: 10 });
  act(0, { type: "begin" });
  for (let i = 0; game.phase !== "finished"; i++) {
    assert(i < 60);
    const czar = game.view(0).czar!;
    for (const seat of others()) submit(seat);
    for (let j = 0; j < 4; j++) act(czar, { type: "reveal" });
    act(czar, { type: "pick", submission: game.view(0).submissions[0].id });
    act(0, { type: "next" });
    const ids = people.flatMap((p) => game.view(p.seat).me!.hand.map((c) => c.id));
    assert.equal(new Set(ids).size, ids.length, "keine Karte doppelt im Umlauf");
  }
  const { champions, seats } = game.view(0);
  assert.equal(champions!.length, 1);
  assert.equal(seats.find((p) => p.seat === champions![0])!.points, 10);
});

test("Ausfälle: Schonfrist, Fernseher offline, Zar offline, zu wenige online", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game, offline, act, submit, others } = table();
  t.after(() => game.dispose());
  act(0, { type: "begin" });
  const czar = game.view(0).czar!;
  const [gone, ...rest] = others();
  offline.add(gone);
  for (const seat of rest) submit(seat);
  assert.equal(game.phase, "select", "gesperrtes Handy hat Schonfrist");
  offline.add(0);
  t.mock.timers.tick(graceMs * 2);
  assert.equal(game.phase, "select", "ohne Fernseher ruht die Partie");
  assert.equal(game.view(1).paused, true);
  offline.delete(0);
  t.mock.timers.tick(graceMs);
  assert.equal(game.phase, "reveal");

  act(0, { type: "reveal" });
  assert(game.view(0).submissions.every((s) => !s.texts), "Zar ist online, der Host deckt nicht auf");
  offline.add(czar);
  act(0, { type: "reveal" });
  act(0, { type: "reveal" });
  act(0, { type: "reveal" });
  assert.equal(game.phase, "judge");
  offline.delete(czar);
  act(0, { type: "skip" });
  assert.equal(game.phase, "judge", "Überspringen nur ohne Zar");
  offline.add(czar);
  act(0, { type: "skip" });
  assert.equal(game.phase, "result");
  assert.deepEqual(game.view(0).winners, []);
  assert(game.view(0).seats.every((p) => p.points === 0));

  offline.add(rest[0]);
  t.mock.timers.tick(resultMs * 2);
  assert.equal(game.phase, "result");
  assert.equal(game.view(0).waiting, true);
  offline.delete(gone);
  t.mock.timers.tick(resultMs);
  assert.equal(game.phase, "select");
  assert(!offline.has(game.view(0).czar!), "der neue Zar ist online");
  assert.equal(game.view(gone).me!.hand.length, handSize, "Hand bleibt nach dem Wiederkommen");
});

test("Freitext wird sauber normalisiert und begrenzt", () => {
  assert.equal(cleanText("  Hallo\u200B \n\t Welt\u202E  "), "Hallo Welt");
  assert.equal(cleanText("<b>Ben & Jerry</b>"), "<b>Ben & Jerry</b>", "kein Escaping am Server");
  assert.equal(cleanText("e\u0301"), "\u00e9", "NFC");
  for (const bad of ["", "   \u200B ", "Ein ___ hier", "x".repeat(maxText + 1), 7, null, {}])
    assert.equal(cleanText(bad), undefined, String(bad));
  assert.equal(cleanText("x".repeat(maxText))?.length, maxText);
});

test("Blanko-Joker: bereinigt, begrenzt, mit Karte kombinierbar, bleibt anonym, wird erstattet", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game, offline, act, submit, others } = begun({ blanks: 1 }, 2);
  t.after(() => game.dispose());
  const czar = game.view(0).czar!;
  const [first, ...rest] = others();
  const hand = game.view(first).me!.hand;
  assert.equal(game.view(first).me!.blanks, 1);
  for (const blank of ["", "  ", "x".repeat(maxText + 1), "Lücke ___", 5])
    act(first, { type: "submit", cards: [{ blank }, { card: hand[0].id }] });
  act(first, { type: "submit", cards: [{ blank: "eins" }, { blank: "zwei" }] });
  assert(game.view(0).seats.every((p) => !p.done), "ungültige Joker zählen nicht");
  assert.equal(game.view(first).me!.blanks, 1);

  act(first, { type: "submit", cards: [{ card: hand[0].id }, { blank: "  <i>Tante\u200B   Erna</i> " }] });
  assert.deepEqual(game.view(first).me!.submitted, [hand[0].text, "<i>Tante Erna</i>"], "Reihenfolge, getrimmt");
  assert.equal(game.view(first).me!.blanks, 0, "Joker verbraucht");
  assert.equal(game.view(first).me!.hand.length, handSize - 1, "nur die Handkarte verlässt die Hand");
  for (const seat of rest) submit(seat);
  assert.equal(game.phase, "reveal");
  audit(game);
  assert(!/blank-|"blank"/.test(JSON.stringify(game.view(czar))), "Herkunft bleibt unsichtbar");

  // Zar fällt aus, Host überspringt: der Joker kommt zurück.
  offline.add(czar);
  act(0, { type: "reveal" });
  act(0, { type: "reveal" });
  act(0, { type: "reveal" });
  act(0, { type: "reveal" });
  assert.equal(game.phase, "judge");
  act(0, { type: "skip" });
  assert.equal(game.phase, "result");
  assert.equal(game.view(first).me!.blanks, 1, "nicht gewertete Runde erstattet den Joker");
});

test("Rando-Bot: Standard bei drei Spielern, anonym im Reveal, punktet und kann gewinnen", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  assert.equal(table(3).game.view(0).setup!.rando, true);
  assert.equal(table(4).game.view(0).setup!.rando, false);
  // Auch die Revanche richtet sich nach der aktuellen Runde.
  const four = [1, 2, 3, 4].map((seat) => ({ seat, name: "P" + seat, character: 0 }));
  assert.equal(new Cah(four, () => {}, () => true, table(3).game.carry()).view(0).setup!.rando, false);
  const { game, act, submit, others, setup } = table(3);
  t.after(() => game.dispose());
  setup({ rando: true, target: 5 });
  act(0, { type: "begin" });
  assert.equal(game.view(0).rando?.points, 0);
  let sawBot = 0;
  for (let i = 0; game.phase !== "finished"; i++) {
    assert(i < 60);
    const czar = game.view(0).czar!;
    assert(people.slice(0, 3).some((p) => p.seat === czar), "der Bot wird nie Zar");
    for (const seat of others()) submit(seat);
    assert.equal(game.view(0).seats.length, 3, "Rando ist kein Platz");
    assert(game.view(0).seats.every((p) => !p.done || p.seat !== czar));
    for (let j = 0; j < 4; j++) act(czar, { type: "reveal" });
    audit(game);
    const entries = secret(game).submissions;
    assert.equal(entries.length, 3, "zwei Menschen und Rando");
    const bot = entries.find((s) => s.author === "rando")!;
    // Der Bot soll gewinnen: Wer die Partie beendet, beweist, dass er punkten kann.
    act(czar, { type: "pick", submission: bot.id });
    const view = game.view(0);
    assert.deepEqual(view.winners, [bot.id]);
    assert.equal(view.submissions.find((s) => s.id === bot.id)!.author, "rando");
    assert.equal(view.rando!.points, i + 1);
    sawBot++;
    act(0, { type: "next" });
  }
  assert.equal(sawBot, 5);
  assert.deepEqual(game.view(0).champions, ["rando"]);
  assert(game.view(0).seats.every((p) => p.points === 0), "kein Mensch hat gepunktet");
});

test("Rando ohne menschliche Einreichung spielt nicht allein", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game } = begun({ rando: true, clock: 45 }, 1, 3);
  t.after(() => game.dispose());
  t.mock.timers.tick(45_000);
  assert.equal(game.phase, "result");
  assert.deepEqual(game.view(0).winners, []);
  assert.equal(game.view(0).rando!.points, 0);
});

test("Timer: läuft herunter, schließt die Auswahl, lässt Nachzügler aussetzen, wartet ohne Spieler", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game, offline, submit, others } = begun({ clock: 45 });
  t.after(() => game.dispose());
  assert.deepEqual(game.view(0).clock, { left: 45, total: 45 });
  t.mock.timers.tick(1000);
  assert.equal(game.view(0).clock!.left, 44);
  const [first, second] = others();
  for (const { seat } of people) offline.add(seat);
  const frozen = game.view(0).clock!.left;
  t.mock.timers.tick(120_000);
  assert.equal(game.phase, "select", "ohne Spieler keine Leerrunde");
  assert.equal(game.view(0).clock!.left, frozen, "die Uhr wartet");
  for (const { seat } of people) offline.delete(seat);
  t.mock.timers.tick(500); // der Takt merkt, dass alle wieder da sind

  submit(first);
  t.mock.timers.tick(10_000);
  assert.equal(game.phase, "select");
  const left = game.view(0).clock!.left;
  assert.equal(left, frozen - 10);

  t.mock.timers.tick(left * 1000);
  assert.equal(game.phase, "reveal", "Zeit um: es zählt, was auf dem Tisch liegt");
  assert.equal(game.view(0).clock, undefined);
  assert.equal(game.view(0).submissions.length, 1);
  assert.equal(game.view(second).me!.hand.length, handSize, "Nachzügler setzen aus");

  // Eine Runde ohne Einreichung endet ohne Punkt und ohne Hänger.
  const again = begun({ clock: 60 });
  t.after(() => again.game.dispose());
  t.mock.timers.tick(60_000);
  assert.equal(again.game.phase, "result");
  assert.deepEqual(again.game.view(0).winners, []);
  t.mock.timers.tick(resultMs);
  assert.equal(again.game.phase, "select");
  assert.equal(again.game.view(0).round, 2);
});

test("Demokratie: alle reichen ein, Host deckt auf, anonym abstimmen, keine Selbstwahl, Gleichstand", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game, act, submit } = begun({ mode: "vote" });
  t.after(() => game.dispose());
  assert.equal(game.view(0).czar, undefined);
  for (const seat of [1, 2, 3]) submit(seat);
  assert.equal(game.phase, "select", "alle vier spielen mit");
  act(0, { type: "close" });
  assert.equal(game.phase, "reveal");

  act(1, { type: "reveal" });
  assert(game.view(0).submissions.every((s) => !s.texts), "nur der Host blättert auf");
  for (let i = 0; i < 4; i++) act(0, { type: "reveal" });
  assert.equal(game.phase, "judge");
  audit(game);
  const own = Object.fromEntries([1, 2, 3].map((seat) => [seat, game.view(seat).me!.own!]));
  assert(Object.values(own).every(Boolean));

  act(1, { type: "pick", submission: own[1] });
  assert.equal(game.view(1).me!.voted, undefined, "keine Selbstwahl");
  act(0, { type: "pick", submission: own[2] });
  act(1, { type: "pick", submission: "unbekannt" });
  assert.equal(game.view(0).seats.filter((p) => p.done).length, 0);
  act(1, { type: "pick", submission: own[2] });
  act(1, { type: "pick", submission: own[3] });
  assert.equal(game.view(1).me!.voted, own[2], "Stimme ist endgültig");
  act(2, { type: "pick", submission: own[1] });
  act(3, { type: "pick", submission: own[1] });
  assert.equal(game.phase, "judge", "Seat 4 hat nichts eingereicht, stimmt aber mit");
  assert.equal(game.view(0).seats.filter((p) => p.done).length, 3);
  audit(game);
  act(4, { type: "pick", submission: own[2] });

  const view = game.view(0);
  assert.equal(view.phase, "result");
  assert.deepEqual(
    view.submissions.filter((s) => view.winners!.includes(s.id!)).map((s) => [s.author, s.votes]).sort(),
    [[1, 2], [2, 2]],
    "Gleichstand: beide punkten",
  );
  assert.deepEqual(view.seats.map((p) => p.points), [1, 1, 0, 0]);
  audit(game);
  t.mock.timers.tick(resultMs);
  assert.equal(game.view(0).czar, undefined);
  assert.equal(game.phase, "select");
});

test("Demokratie: Host schließt die Abstimmung, Zeit ohne Stimmen gibt keinen Punkt", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game, act, submit } = begun({ mode: "vote", clock: 45 });
  t.after(() => game.dispose());
  for (const { seat } of people) submit(seat);
  for (let i = 0; i < 5; i++) act(0, { type: "reveal" });
  assert.equal(game.phase, "judge");
  assert.equal(game.view(0).clock!.total, 45);
  act(0, { type: "close" });
  assert.equal(game.phase, "judge", "ohne Stimme nichts zu schließen");
  const mine = game.view(1).me!.own!;
  act(2, { type: "pick", submission: mine });
  act(0, { type: "close" });
  assert.equal(game.phase, "result");
  assert.deepEqual(game.view(0).seats.map((p) => p.points), [1, 0, 0, 0]);

  t.mock.timers.tick(resultMs);
  for (const { seat } of people) submit(seat);
  for (let i = 0; i < 5; i++) act(0, { type: "reveal" });
  t.mock.timers.tick(45_000);
  assert.equal(game.phase, "result");
  assert.deepEqual(game.view(0).winners, []);
  assert(game.view(0).seats.every((p, i) => p.points === (i === 0 ? 1 : 0)));
});

test("Hand-Reset: einmal je Spieler, nur vor der Abgabe, ohne doppelte Karten", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const off = begun({ mulligan: false });
  t.after(() => off.game.dispose());
  const before = off.game.view(1).me!.hand.map((c) => c.id);
  off.act(1, { type: "mulligan" });
  assert.deepEqual(off.game.view(1).me!.hand.map((c) => c.id), before, "Option aus");

  const { game, act, submit, others } = begun({ mulligan: true });
  t.after(() => game.dispose());
  const czar = game.view(0).czar!;
  const [first, second] = others();
  const old = game.view(first).me!.hand.map((c) => c.id);
  assert.equal(game.view(first).me!.mulligan, true);
  assert.equal(game.view(czar).me!.mulligan, false, "nicht für den Zar");
  act(czar, { type: "mulligan" });
  act(first, { type: "mulligan" });
  const fresh = game.view(first).me!.hand.map((c) => c.id);
  assert.equal(fresh.length, handSize);
  assert(fresh.every((id) => !old.includes(id)), "neue Hand");
  assert.equal(game.view(first).me!.mulligan, false);
  act(first, { type: "mulligan" });
  assert.deepEqual(game.view(first).me!.hand.map((c) => c.id), fresh, "nur einmal");
  const ids = people.flatMap((p) => game.view(p.seat).me!.hand.map((c) => c.id));
  assert.equal(new Set(ids).size, ids.length, "keine aktive Karte doppelt");

  submit(second);
  act(second, { type: "mulligan" });
  assert.equal(game.view(second).me!.hand.length, handSize - game.view(0).black!.pick, "nach der Abgabe nicht mehr");
});

test("Insider-Karten: anonym, nur bei aktiver Option, im Stapel und bei der Revanche erhalten", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game, act, setup } = table();
  t.after(() => game.dispose());
  act(1, { type: "insider", texts: ["nicht erlaubt"] });
  assert.equal(game.view(1).me!.insider, undefined, "Option aus");
  setup({ insider: true });
  act(0, { type: "insider", texts: ["Host spielt nicht mit"] });
  act(1, { type: "insider", texts: ["a", "b", "c", "d"] });
  act(1, { type: "insider", texts: ["Lücke ___"] });
  act(1, { type: "insider", texts: [""] });
  act(1, { type: "insider", texts: ["x".repeat(maxText + 1)] });
  assert.equal(game.view(0).setup!.insiderCount, 0, "ungültiges wird ignoriert");
  act(1, { type: "insider", texts: ["  Geheime   Tante ", "geheime tante", "Zweite Karte"] });
  act(2, { type: "insider", texts: ["Dritte Karte"] });
  assert.deepEqual(game.view(1).me!.insider, ["Geheime Tante", "Zweite Karte"]);
  assert.equal(game.view(0).setup!.insiderCount, 3);
  const json = JSON.stringify([game.view(0), game.view(2), game.view(3)]);
  assert(!json.includes("Tante") && !json.includes("Zweite"), "Texte nur auf dem eigenen Handy");
  act(2, { type: "insider", texts: [] });
  assert.equal(game.view(0).setup!.insiderCount, 2);

  act(0, { type: "begin" });
  assert.equal(secret(game).cards().white.filter((c) => c.id.startsWith("insider-")).length, 2);

  // Revanche: Optionen und Karten bleiben, Punkte beginnen neu.
  const again = new Cah(people, () => {}, () => true, game.carry());
  assert.deepEqual(again.view(0).setup!.insider, true);
  assert.deepEqual(again.view(1).me!.insider, ["Geheime Tante", "Zweite Karte"]);
  assert.equal(again.view(0).setup!.insiderCount, 2);
  assert.equal(again.view(0).phase, "setup");

  const off = table();
  off.setup({ insider: true });
  off.act(1, { type: "insider", texts: ["bleibt draußen"] });
  off.setup({ insider: false });
  assert.equal(secret(off.game).cards().white.some((c) => c.id.startsWith("insider-")), false);
});

test("Reaktionen: nur ab Aufdecken, Cooldown am Server, nur der Host sieht sie", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { game, act, submit, others } = begun();
  t.after(() => game.dispose());
  act(1, { type: "react", kind: "autsch" });
  assert.deepEqual(game.view(0).reactions, [], "nicht in der Auswahl");
  for (const seat of others()) submit(seat);
  const czar = game.view(0).czar!;
  act(czar, { type: "reveal" });
  act(1, { type: "react", kind: "gibtsnicht" });
  act(1, { type: "react", kind: "autsch" });
  act(1, { type: "react", kind: "hahaha" });
  assert.deepEqual(game.view(0).reactions!.map((r) => r.kind), ["autsch"], "Cooldown");
  t.mock.timers.tick(2000);
  act(1, { type: "react", kind: "hahaha" });
  act(2, { type: "react", kind: "bodenlos" });
  assert.deepEqual(game.view(0).reactions!.map((r) => r.kind), ["autsch", "hahaha", "bodenlos"]);
  assert.equal(game.view(1).reactions, undefined);
  assert(!JSON.stringify(game.view(0).reactions).includes("seat"), "ohne Namen");
  for (let i = 0; i < 12; i++) {
    t.mock.timers.tick(2000);
    act(3, { type: "react", kind: "autsch" });
  }
  assert.equal(game.view(0).reactions!.length, 8, "nur die letzten acht");
});

test("Alle Packs (DE & EN): Mindestumfang und keine Duplikate über Packs hinweg", () => {
  const dePacks = decks.filter((d) => d.lang === "de");
  const enPacks = decks.filter((d) => d.lang === "en");
  assert.deepEqual(dePacks.map((d) => d.id).sort(), ["bissig", "eskalation", "sarkasmus-light"]);
  assert.deepEqual(enPacks.map((d) => d.id).sort(), ["en-biting", "en-sarcasm-light", "en-unhinged"]);
  for (const group of [dePacks, enPacks]) {
    const black = group.flatMap((d) => d.black);
    const white = group.flatMap((d) => d.white);
    assert(black.length >= 80 && white.length >= 220, "Mindestumfang pro Sprache");
    for (const d of group) {
      assert(d.black.length >= 20 && d.white.length >= 60, d.id);
      assert(d.black.some((c) => c.pick === 2), d.id + " braucht 2-Lücken-Karten");
    }
  }
  const all = decks.flatMap((d) => [...d.black, ...d.white]);
  const keys = all.map((c) => c.text.toLowerCase());
  assert.equal(new Set(keys).size, keys.length, "Text doppelt");
  const ids = all.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length, "ID doppelt");
  const white = decks.flatMap((d) => d.white);
  assert(white.every((c) => c.text.length <= 60));
});

test("Deck-Auswahl: mehrere Packs kombinieren, nie ohne Deck, Revanche behält die Wahl", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const all = ["bissig", "eskalation", "sarkasmus-light"];
  const { game, act, setup } = table();
  t.after(() => game.dispose());
  const setupView = () => game.view(0).setup!;
  assert.deepEqual(setupView().packs.map((p) => p.id), all);
  assert.deepEqual(setupView().decks, ["bissig", "eskalation"]);
  // Ohne Deck oder mit unbekanntem Pack bleibt die letzte gültige Wahl.
  setup({ decks: [] });
  assert.deepEqual(setupView().decks, ["bissig", "eskalation"]);
  setup({ decks: ["gibtsnicht"] });
  assert.deepEqual(setupView().decks, ["bissig", "eskalation"]);
  setup({ decks: ["en-biting"] });
  assert.deepEqual(setupView().decks, ["bissig", "eskalation"], "fremdsprachiges Pack nicht im DE-Modus");
  setup({ decks: ["sarkasmus-light"] });
  assert.deepEqual(setupView().decks, ["sarkasmus-light"]);
  assert.equal(setupView().problem, undefined);

  // Alle drei deutschen Packs zusammen: jede Packgruppe ist im Stapel, Lückenfilter wirkt.
  setup({ decks: all });
  const pool = secret(game).cards();
  const expectedBlack = decks.filter((d) => d.lang === "de").reduce((n, d) => n + d.black.length, 0);
  const expectedSingle = decks
    .filter((d) => d.lang === "de")
    .reduce((n, d) => n + d.black.filter((c) => c.pick === 1).length, 0);
  const expectedWhite = decks.filter((d) => d.lang === "de").reduce((n, d) => n + d.white.length, 0);
  assert.equal(pool.black.length, expectedBlack);
  assert.equal(pool.white.length, expectedWhite);
  assert.deepEqual([...new Set(pool.white.map((c) => c.id.split("-w")[0]))].sort(), all);
  setup({ decks: all, pairs: false });
  assert.equal(secret(game).cards().black.length, expectedSingle);

  // Jedes Pack trägt allein vier Spieler (10·n + 2 weiße, 10 schwarze).
  for (const id of all) {
    setup({ decks: [id], pairs: true });
    assert.equal(setupView().problem, undefined, id);
  }
  setup({ decks: all, pairs: true, target: 7 });
  act(0, { type: "begin" });
  assert.equal(game.phase, "select");
  game.dispose();

  // Die Wahl überlebt eine Revanche.
  const next = new Cah(people, () => {}, () => true, game.carry());
  t.after(() => next.dispose());
  assert.deepEqual(next.view(0).setup!.decks, all);
});

test("Englischer Modus: Sprachwechsel tauscht Packs, Fehlermeldung und Revanche bleiben englisch", (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const enAll = ["en-biting", "en-sarcasm-light", "en-unhinged"];
  const { game, offline, act, setup } = table();
  t.after(() => game.dispose());
  const setupView = () => game.view(0).setup!;

  // Umschalten auf Englisch wählt automatisch die englischen Standard-Decks.
  setup({ lang: "en" });
  assert.equal(game.view(0).lang, "en");
  assert.equal(setupView().lang, "en");
  assert.deepEqual(setupView().packs.map((p) => p.id), enAll);
  assert.deepEqual(setupView().decks, ["en-biting", "en-unhinged"]);
  assert.equal(setupView().problem, undefined);

  // Deutsches Pack im englischen Modus wird abgelehnt.
  setup({ lang: "en", decks: ["bissig"] });
  assert.deepEqual(setupView().decks, ["en-biting", "en-unhinged"]);

  // Zu wenige Spieler liefern englische Meldung.
  offline.add(3);
  offline.add(4);
  assert.match(setupView().problem ?? "", /At least three phones/);
  offline.delete(3);
  offline.delete(4);

  // Alle drei englischen Packs spielbar; gezogene Karten kommen aus den EN-Decks.
  setup({ lang: "en", decks: enAll });
  act(0, { type: "begin" });
  assert.equal(game.phase, "select");
  assert.equal(game.view(1).lang, "en");
  assert(game.view(1).me!.hand.every((c) => c.id.startsWith("en-")));
  game.dispose();

  // Revanche behält Sprache und englische Deck-Auswahl.
  const next = new Cah(people, () => {}, () => true, game.carry());
  t.after(() => next.dispose());
  assert.equal(next.view(0).lang, "en");
  assert.deepEqual(next.view(0).setup!.decks, enAll);
});
