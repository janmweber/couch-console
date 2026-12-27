// Lobby-Bots (Spec docs/bots-spec.md, Kapitel 4): Raumverwaltung über Sockets, ein Durchlauf je Spiel mit angehaltener
// Uhr sowie Revanche, Pausen, Sicht und Fehlerfälle des Managers.
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import { Bomb } from "../src/server/bomb.ts";
import { Cah } from "../src/server/cah/cah.ts";
import { Casino } from "../src/server/casino/casino.ts";
import { Draw } from "../src/server/draw/draw.ts";
import { Duel } from "../src/server/duel.ts";
import { Eyes } from "../src/server/eyes/eyes.ts";
import { Flags } from "../src/server/flags/flags.ts";
import { Heist } from "../src/server/heist.ts";
import { Hunt } from "../src/server/hunt.ts";
import { Ice } from "../src/server/ice/ice.ts";
import { Blast } from "../src/server/blast/blast.ts";
import { Potato } from "../src/server/potato/potato.ts";
import { Kniffel } from "../src/server/kniffel.ts";
import { LookAway } from "../src/server/lookaway.ts";
import { Mansion } from "../src/server/mansion.ts";
import { Monopoly } from "../src/server/monopoly/monopoly.ts";
import { Pinpoint } from "../src/server/pinpoint/pinpoint.ts";
import { Balloon } from "../src/server/balloon.ts";
import { Party } from "../src/server/party/party.ts";
import { Quiz } from "../src/server/quiz.ts";
import { ScaleGuess } from "../src/server/scale.ts";
import { Slice } from "../src/server/slice/slice.ts";
import { Uno } from "../src/server/uno/uno.ts";
import { Scribble } from "../src/server/scribble/scribble.ts";
import { Stopwatch } from "../src/server/stopwatch/stopwatch.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { Tavern } from "../src/server/tavern/tavern.ts";
import { BotManager, type BotPort } from "../src/server/bots/manager.ts";
import { adapters, type BotAdapters } from "../src/server/bots/registry.ts";
import type { GameAction, GameField } from "../src/server/bots/types.ts";
import { miniKinds, type MiniInput } from "../src/shared/party.ts";
import type { Action, ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";
import { playable } from "../src/shared/tavern/types.ts";

// --- Raum über echte Verbindungen ----------------------------------------------------------------
type Client = Socket<ServerEvents, ClientEvents>;
type Host = Extract<View, { role: "host" }>;

async function lobby(t: TestContext, options?: { bots?: boolean }) {
  const server = createServer();
  const running = attachLobby(server, "https://party.example", options);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  const clients: Client[] = [];
  t.after(async () => {
    for (const socket of clients) socket.disconnect();
    await running.close();
  });
  async function enter(action: Action) {
    const socket: Client = io(url, { forceNew: true, reconnection: false });
    clients.push(socket);
    const seen: { view?: View } = {};
    socket.on("view", (view) => (seen.view = view));
    const reply = await socket.timeout(3000).emitWithAck("enter", action);
    if ("error" in reply) throw Error(reply.error);
    return { socket, seen, token: reply.token, code: reply.view.code };
  }
  const tv = await enter({ type: "create" });
  const view = () => {
    assert(tv.seen.view?.role === "host");
    return tv.seen.view as Host;
  };
  const wait = (check: (view: Host) => void) => t.waitFor(() => check(view()), { timeout: 5000 });
  const join = (name: string) => enter({ type: "join", code: tv.code, name });
  return { tv: tv.socket, token: tv.token, enter, join, view, wait };
}
const names = (view: Host) => view.players.map((p) => p.name);
const settle = () => new Promise((resolve) => setTimeout(resolve, 120));

test("Lobby: Bots kommen und gehen, Menschen behalten ihren Platz", { timeout: 20_000 }, async (t) => {
  const { tv, join, view, wait } = await lobby(t);
  tv.emit("bot", { type: "add" });
  tv.emit("bot", { type: "add" });
  await wait((v) => assert.equal(v.players.length, 2));
  const [first, second] = names(view());

  // Menschen rücken vor die Bots, die Plätze bleiben lückenlos.
  const ada = await join("Ada");
  await wait((v) => assert.deepEqual(names(v), ["Ada", first, second]));
  assert.deepEqual(view().players.map((p) => [p.seat, p.online, p.bot]), [[1, true, undefined], [2, true, true], [3, true, true]]);
  assert.deepEqual(view().bots, [2, 3]);

  // Handys verwalten keine Bots, und ein Mensch lässt sich so nicht entfernen.
  ada.socket.emit("bot", { type: "add" });
  tv.emit("bot", { type: "remove", name: "Ada" });
  for (const junk of [null, 7, {}, { type: "pace", pace: "turbo" }]) tv.emit("bot", junk as never);
  await settle();
  assert.equal(view().players.length, 3);
  assert.equal(view().botPace, "normal");

  tv.emit("bot", { type: "remove", name: first });
  await wait((v) => assert.deepEqual(names(v), ["Ada", second]));
  for (let n = 0; n < 9; n++) tv.emit("bot", { type: "add" });
  await wait((v) => assert.equal(v.players.length, 8));
  await settle();
  assert.equal(view().players.length, 8);
  assert.equal(new Set(names(view())).size, 8);
  assert(names(view()).every((name) => name.length <= 8));
  assert.deepEqual(view().players.map((p) => p.seat), [1, 2, 3, 4, 5, 6, 7, 8]);
  await assert.rejects(join("Ben"), /voll/);
  tv.emit("bot", { type: "remove" });
  await wait((v) => assert.equal(v.players.length, 7));
  assert(ada.seen.view?.role === "player" && ada.seen.view.player.seat === 1);
});

test("Lobby: Start mit und ohne Menschen, Beitritt und Ende mitten in der Partie", { timeout: 20_000 }, async (t) => {
  const { tv, join, view, wait } = await lobby(t);
  for (let n = 0; n < 3; n++) tv.emit("bot", { type: "add" });
  tv.emit("bot", { type: "pace", pace: "fast" });
  await wait((v) => assert.equal(v.botPace, "fast"));

  // Kein Handy im Raum: Die Bots spielen über den Dispatch der Lobby.
  tv.emit("start", null, "cah");
  await wait((v) => assert.equal(v.cah?.phase, "setup"));
  const { id, step } = view().cah!;
  tv.emit("cah", id, step, { type: "begin" });
  await wait((v) => assert(v.cah!.round >= 1 && v.cah!.phase !== "setup" && v.cah!.phase !== "select"));

  // Während der Partie bleiben die Plätze, danach sitzt der Mensch wieder vorn.
  tv.emit("bot", { type: "add" });
  tv.emit("bot", { type: "remove" });
  const ada = await join("Ada");
  await wait((v) => assert.equal(names(v)[3], "Ada"));
  assert.equal(view().players.length, 4);
  tv.emit("leave", id);
  await wait((v) => assert(!v.cah && names(v)[0] === "Ada"));

  // Zwei Bots weg: ein Mensch und ein Bot genügen für das Duell.
  tv.emit("bot", { type: "remove" });
  tv.emit("bot", { type: "remove" });
  await wait((v) => assert.equal(v.players.length, 2));
  tv.emit("start", null, "duel");
  await wait((v) => assert.deepEqual(v.duel?.scores.map((s) => s.seat), [1, 2]));
  assert(ada.seen.view?.role === "player" && ada.seen.view.player.seat === 1);
  tv.emit("leave", view().duel!.id);
  await wait((v) => assert(!v.duel));

  // Ohne Bot fehlt die zweite Person.
  tv.emit("bot", { type: "remove" });
  await wait((v) => assert.equal(v.bots, undefined));
  tv.emit("start", null, "duel");
  await settle();
  assert.equal(view().duel, undefined);
});

test("BOTS=off: Der Server ignoriert den Befehl", { timeout: 10_000 }, async (t) => {
  const { tv, join, view, wait } = await lobby(t, { bots: false });
  tv.emit("bot", { type: "add" });
  await join("Ada");
  await wait((v) => assert.deepEqual(names(v), ["Ada"]));
  assert.equal(view().botPace, undefined);
});

// --- Ein Tisch nur mit Bots, ohne Lobby und mit angehaltener Uhr ---------------------------------
type Engine = any; // Die Spiele haben absichtlich kein gemeinsames Interface.
type Table = ReturnType<typeof table>;

const people = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ seat: i + 1, name: "Robo-" + (i + 1), character: i }));

function freeze(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"] });
  t.mock.method(performance, "now", () => Date.now());
}

function table(field: GameField, count: number, seed = 1, registry: BotAdapters = adapters) {
  const bots = people(count).map((p) => p.seat);
  const actions: { seat: number; action: GameAction }[] = [];
  const state: { game?: Engine; tv: boolean } = { tv: true };
  const port: BotPort = {
    game: () => state.game && { field, id: state.game.id ?? state.game.state.id, phase: (state.game.state ?? state.game).phase },
    seats: () => bots,
    view(seat) {
      assert(bots.includes(seat), "Ansicht eines fremden Platzes " + seat);
      return { [field]: state.game.view(seat) } as unknown as View;
    },
    screen: () => ({ [field]: state.game.view(0) }) as unknown as View,
    spoken: () => new Map(bots.flatMap((s) => (state.game.view(s).badge ? [[s, state.game.view(s).badge]] : []))),
    act(seat, action) {
      actions.push({ seat, action });
      // Dieselbe Zuordnung wie `dispatch` in lobby.ts.
      const [event, ...args] = action as [string, ...unknown[]];
      const { game } = state;
      if (event === "press") game.press(seat, ...args);
      else if (event === "answer") game.answer(seat, ...args);
      else if (event === "defuse") game.move(seat, ...args);
      else if (event.endsWith("Stick")) game.stick(seat, ...args);
      else if (["hunt", "heist", "mansion", "ice"].includes(event)) game.command(seat, ...args);
      else if (args[0] === game.id) game.act(seat, ...args.slice(1), port);
    },
    tv: () => state.tv,
  };
  const manager = new BotManager(port, { rng: seeded(seed), adapters: registry });
  const notify = () => {
    if (["heist", "hunt", "mansion"].includes(field)) state.game?.sync();
    manager.sync();
  };
  return {
    actions,
    manager,
    notify,
    online: (seat: number) => (seat ? bots.includes(seat) : state.tv),
    get game() {
      return state.game;
    },
    set game(game: Engine) {
      state.game = game;
      manager.sync();
    },
    set tv(on: boolean) {
      state.tv = on;
      notify();
    },
  };
}

// In kleinen Schritten, sonst feuern Timer, die beim Vorspulen erst entstehen, zu spät.
function skip(t: TestContext, ms: number) {
  for (let n = 0; n < ms; n += 50) t.mock.timers.tick(50);
}

// Spult vor, bis `done` gilt. `host` steht für die Knöpfe am Fernseher.
function run(t: TestContext, minutes: number, done: () => boolean, host?: () => void) {
  for (let ms = 0; ms < minutes * 60_000; ms += 50) {
    if (done()) return;
    if (host && ms % 1000 === 0) host();
    t.mock.timers.tick(50);
  }
  assert(done(), "nach " + minutes + " simulierten Minuten nicht fertig");
}

type Case = {
  name: string;
  field: GameField;
  count: number;
  minutes: number;
  make: (tab: Table, count: number) => Engine;
  host?: (game: Engine) => void;
  check?: (game: Engine, tab: Table) => void;
};
const step = (action: object) => (game: Engine) => game.act(0, game.view(0).step, action);
const cmd = (game: Engine, action: object) => game.command(0, game.id, game.round, action);
// Rundenspiele mit Vorphase: ohne Rotation beginnen, damit der Endstand von selbst kommt.
const single = (game: Engine) => {
  if (game.phase !== "setup") return;
  cmd(game, { type: "rotation", on: false });
  cmd(game, { type: "begin" });
};
// Ebbe & Flut: je Minispiel die Partie-ID und der Stand, mit dem es in die Auszahlung ging
const minis = new Map<string, { id: string; phase: string; points: number[] }>();

const casinoTables = ["roulette", "blackjack", "crash", "derby"] as const;

const cases: Case[] = [
  {
    name: "Reaktionsduell",
    field: "duel",
    count: 3,
    minutes: 3,
    make: (tab, n) => new Duel(() => people(n), tab.notify, tab.online),
    host: (game) => game.command(0, game.state.id, { type: "begin" }),
    check: ({ state }) => assert(state.scores.some((s: { points: number }) => s.points > 0)),
  },
  ...(["quiz", "estimate"] as const).map(
    (mode): Case => ({ name: mode === "quiz" ? "Quizduell" : "Schätzspiel", field: "quiz", count: 3, minutes: 10, make: (tab, n) => new Quiz(() => people(n), tab.notify, tab.online, mode), host: (game) => game.command(0, game.id, { type: "begin" }) }),
  ),
  {
    name: "Augenmaß",
    field: "scale",
    count: 2,
    minutes: 15,
    make: (tab, n) => new ScaleGuess(() => people(n), tab.notify, tab.online),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
  },
  {
    name: "Kein Anstand",
    field: "cah",
    count: 4,
    minutes: 20,
    make: (tab, n) => new Cah(people(n), tab.notify, tab.online),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check(_, tab) {
      const czars = new Set(tab.actions.flatMap(({ seat, action }) => (action[0] === "cah" && action[3].type === "pick" ? [seat] : [])));
      assert(czars.size > 1, "Der Zar hat nie gewechselt");
    },
  },
  ...(["steal", "classic"] as const).map(
    (mode): Case => ({
      name: mode === "steal" ? "Klau-Kniffel" : "Kniffel Klassik",
      field: "kniffel",
      count: 2,
      minutes: 30,
      make: (tab, n) => new Kniffel(people(n), tab.notify, tab.online, { mode, clock: 45, length: "short", seats: [1, 2] }, seeded(3)),
      host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    }),
  ),
  ...playable.map(
    ({ mode, variant }): Case => ({
      name: "Kneipe " + mode + "/" + variant,
      field: "tavern",
      count: 3,
      minutes: 60,
      make: (tab, n) => new Tavern(people(n), tab.notify, tab.online, { mode, variant, clock: 30, seats: [1, 2, 3] } as never, seeded(5)),
      host: (game) => game.phase === "setup" && game.act(0, game.turn, { type: "begin" }),
    }),
  ),
  ...(["single", "ko"] as const).map(
    (mode): Case => ({
      name: "Heiße Kartoffel " + mode,
      field: "potato",
      count: 4,
      minutes: 4,
      make: (tab, n) => new Potato(() => people(n), tab.notify, tab.online, mode, { rng: seeded(3) }),
      host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
      check: (game) => assert(game.players.some((p: { throws: number }) => p.throws > 0)),
    }),
  ),
  {
    name: "Bowser's Big Blast",
    field: "blast",
    count: 5,
    minutes: 10,
    make: (tab, n) => new Blast(() => people(n), tab.notify, tab.online, 3, { rng: seeded(3) }),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check(game, tab) {
      const { round, seats } = game.view(0);
      assert.equal(round, 3);
      // Je Runde 0 + 1 + 2 + 3 + 4 Punkte, und jede Explosion hat ein Bot selbst ausgelöst.
      assert.equal(seats.reduce((sum: number, s: { points: number }) => sum + s.points, 0), 30);
      assert(tab.actions.length >= 12);
    },
  },
  {
    name: "Sofa-Casino",
    field: "casino",
    count: 2,
    minutes: 40,
    make: (tab, n) => new Casino(() => people(n), tab.notify, tab.online, undefined, seeded(7)),
    // Je Tisch zwei Runden, danach Kassensturz.
    host(game) {
      const { phase } = game;
      const at = (game.visits ??= { next: 0, rounds: 0, paid: false });
      if (phase === "setup") return step({ type: "open" })(game);
      if (phase === "lounge") {
        at.rounds = 0;
        const next = casinoTables[at.next++];
        return step(next ? { type: "table", table: next } : { type: "exit", to: "summary" })(game);
      }
      if (phase !== "table") return;
      const paid = game.view(0).table.stage === "payout";
      if (paid && !at.paid && ++at.rounds === 2) step({ type: "exit", to: "lounge" })(game);
      at.paid = paid;
    },
    check(_, tab) {
      const kinds = new Set(tab.actions.map(({ action }) => (action[0] === "casino" ? action[3].type : "")));
      assert(kinds.has("place") && kinds.has("play"), "Bots haben nicht gesetzt oder nicht gezogen");
    },
  },
  {
    name: "Kritzel-Bluff",
    field: "draw",
    count: 4,
    minutes: 30,
    make: (tab, n) => new Draw(people(n), tab.notify, tab.online),
    host: (game) => step({ type: game.phase === "setup" ? "begin" : "next" })(game),
    check: (_, tab) => assert(tab.actions.some(({ action }) => action[0] === "draw" && action[3].type === "strokes")),
  },
  {
    name: "skribbl.io",
    field: "scribble",
    count: 3,
    minutes: 8,
    make: (tab, n) => new Scribble(people(n), tab.notify, tab.online, () => {}),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check(_, tab) {
      const kinds = new Set(tab.actions.map(({ action }) => (action[0] === "scribble" ? action[3].type : "")));
      assert(kinds.has("choose") && kinds.has("ink") && kinds.has("guess"), "Bots haben nicht gewählt, gezeichnet oder geraten");
    },
  },
  {
    name: "Bombenentschärfung",
    field: "bomb",
    count: 4,
    minutes: 15,
    make: (tab, n) => new Bomb(() => people(n), tab.notify, tab.online, false, 11),
    host: (game) => game.command(0, game.id, { type: "begin" }),
    check: (_, tab) => assert(tab.actions.length > 0),
  },
  { name: "Lampionjagd", field: "hunt", count: 3, minutes: 6, make: (tab, n) => new Hunt(people(n), tab.notify, tab.online, { rng: seeded(9) }), host: single },
  { name: "Spukvilla", field: "mansion", count: 3, minutes: 8, make: (tab, n) => new Mansion(people(n), tab.notify, tab.online, { rng: seeded(9) }), host: single },
  { name: "Museums-Einbruch", field: "heist", count: 3, minutes: 8, make: (tab, n) => new Heist(people(n), tab.notify, tab.online), host: single },
  {
    name: "Eisschollen-Arena",
    field: "ice",
    count: 4,
    minutes: 8,
    make: (tab, n) => new Ice(() => people(n), tab.notify, tab.online, { rounds: 3, mods: ["bumper", "wind", "kristall"] }, { rng: seeded(9) }),
    host: (game) => game.phase === "setup" && cmd(game, { type: "begin" }),
  },
  {
    name: "Augen auf!",
    field: "eyes",
    count: 3,
    minutes: 5,
    make: (tab, n) => new Eyes(() => people(n), tab.notify, tab.online, { rounds: 5 }, seeded(9)),
    // `ready` meldet sonst der Fernseher, sobald seine Szene steht.
    host(game) {
      if (game.phase === "setup") step({ type: "begin" })(game);
      else if (game.phase === "intro") step({ type: "ready" })(game);
    },
    check: (game, tab) => assert.equal(tab.actions.length, 3 * game.rounds, "Jeder Bot antwortet je Runde genau einmal"),
  },
  {
    name: "Blinde Stoppuhr",
    field: "stopwatch",
    count: 4,
    minutes: 4,
    make: (tab, n) => new Stopwatch(() => people(n), tab.notify, tab.online, { rounds: 5 }, { rng: seeded(9) }),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check: (game, tab) => {
      assert.equal(tab.actions.length, 4 * 5, "jeder stoppt je Runde genau einmal");
      assert(game.view(0).seats.every((s: { points: number }) => s.points > 0));
    },
  },
  {
    name: "Look Away",
    field: "lookaway",
    count: 4,
    minutes: 8,
    make: (tab, n) => new LookAway(() => people(n), tab.notify, tab.online, { mode: "caller", rounds: 3 }, { rng: seeded(4) }),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check: (game) => assert(game.view(0).winners.length > 0),
  },
  {
    name: "Look Away: 1 vs. Alle",
    field: "lookaway",
    count: 4,
    minutes: 8,
    make: (tab, n) => new LookAway(() => people(n), tab.notify, tab.online, { mode: "catcher", rounds: 3 }, { rng: seeded(4) }),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check: (game) => assert(game.view(0).winners.length > 0),
  },
  {
    name: "Punktlandung",
    field: "pinpoint",
    count: 4,
    minutes: 4,
    make: (tab, n) => new Pinpoint(() => people(n), tab.notify, tab.online, tab.notify, { rounds: 5 }, { rng: seeded(9) }),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check: (game, tab) => {
      // Zweimal Tippen, dreimal Drücken und Loslassen.
      assert.equal(tab.actions.length, 4 * (2 + 3 * 2));
      assert(game.view(0).seats.every((s: { points: number }) => s.points > 0));
    },
  },
  {
    name: "Perfect Slice",
    field: "slice",
    count: 4,
    minutes: 3,
    make: (tab, n) => new Slice(() => people(n), tab.notify, tab.online, { rounds: 3, bag: [] }, seeded(9)),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check: (game, tab) => {
      assert.equal(tab.actions.length, 4 * 3, "Jeder Bot schneidet je Runde genau einmal");
      assert(game.view(0).results.every((r: { outcome: string }) => r.outcome === "cut"));
    },
  },
  {
    name: "Monopoly",
    field: "monopoly",
    count: 3,
    minutes: 60,
    make: (tab, n) => new Monopoly(() => people(n), tab.notify, tab.online, undefined, { rng: seeded(9) }),
    // Ab Runde 8 auswerten, damit der Durchlauf sicher endet.
    host(game) {
      if (game.phase === "setup") step({ type: "begin" })(game);
      else if (game.round >= 8) step({ type: "evaluate" })(game);
    },
    check(_, tab) {
      const kinds = new Set(tab.actions.map(({ action }) => (action[0] === "monopoly" ? action[3].type : "")));
      assert(kinds.has("roll") && kinds.has("buy") && kinds.has("end"), "Bots haben nicht gewürfelt, gekauft oder beendet");
    },
  },
  {
    name: "UNO",
    field: "uno",
    count: 4,
    minutes: 60,
    make: (tab, n) => new Uno(() => people(n), tab.notify, tab.online, tab.notify, undefined, { rng: seeded(9) }),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check(_, tab) {
      const kinds = new Set(tab.actions.map(({ action }) => (action[0] === "uno" ? action[3].type : "")));
      assert(kinds.has("play") && kinds.has("draw") && kinds.has("uno"), "Bots haben nicht gelegt, gezogen oder gerufen");
    },
  },
  {
    name: "Shy Guy Says",
    field: "flags",
    count: 4,
    minutes: 8,
    make: (tab, n) => new Flags(() => people(n), tab.notify, tab.online, tab.notify, { rounds: 3 }, { rng: seeded(9) }),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check(game, tab) {
      assert.equal(game.view(0).round, 3);
      assert(new Set(tab.actions.map(({ seat }) => seat)).size === 4, "Jeder Bot hebt Flaggen");
    },
  },
  {
    name: "Balloon Burst",
    field: "balloon",
    count: 4,
    minutes: 3,
    make: (tab, n) => new Balloon(() => people(n), tab.notify, tab.online, tab.notify, { rounds: 5 }, { rng: seeded(9) }),
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check: (game, tab) => {
      assert.equal(tab.actions.length, 4 * 5 * 2, "Jeder Bot pumpt je Runde genau einmal");
      assert(game.view(0).seats.some((s: { points: number }) => s.points > 0));
    },
  },
  {
    name: "Ebbe & Flut",
    field: "party",
    count: 4,
    minutes: 20,
    make: (tab, n) => {
      let party: Party | undefined;
      const notify = () => {
        const view = party?.view(0);
        if (view?.phase === "payout") {
          const { kind, view: mini } = view.bonus!.game;
          minis.set(kind, { id: mini!.id, phase: mini!.phase, points: view.bonus!.ranks!.map((r) => r.score) });
        }
        tab.notify();
      };
      return (party = new Party(() => people(n), notify, tab.online, { rounds: 10, seats: [1, 2, 3, 4] }, seeded(4)));
    },
    host: (game) => game.phase === "setup" && step({ type: "begin" })(game),
    check: (game, tab) => {
      const sent = tab.actions.map(({ action }) => action[3] as { type: string; input?: MiniInput });
      // Das Doppelfass würfelt selbst, deshalb zählt jede Aktion auf dem Brett, nicht nur `roll`.
      assert(sent.filter((a) => a.type !== "bonus").length >= 10 * 4, "Jeder Bot würfelt in jeder Runde");
      // Zehn Runden: Alle acht Minispiele kommen dran, die Bots spielen mit und jedes endet von selbst.
      assert.deepEqual([...minis.keys()].sort(), [...miniKinds].sort());
      for (const [kind, { id, phase, points }] of minis) {
        assert.equal(phase, "finished", kind);
        assert(sent.some((a) => a.input?.id === id), kind + ": keine Bot-Eingabe");
        assert(points.some((p) => p > 0), kind + ": niemand hat Punkte");
      }
    },
  },
];

test("Jedes Spiel läuft nur mit Bots bis zum Endstand", async (t) => {
  const crashes = t.mock.method(console, "error", () => {});
  for (const { name, field, count, minutes, make, host, check } of cases)
    await t.test(name, (t) => {
      freeze(t);
      const tab = table(field, count);
      const game = (tab.game = make(tab, count));
      const phase = () => (game.state ?? game).phase;
      // Das Casino endet mit dem Kassensturz, eine Phase `finished` hat es nicht.
      run(t, minutes, () => phase() === (field === "casino" ? "summary" : "finished"), host && (() => host(game)));
      assert.deepEqual(crashes.mock.calls.map((c) => c.arguments), []);
      assert.equal(tab.manager.timers, 0, "Timer nach dem Endstand");
      assert(tab.actions.length > 0);
      check?.(game, tab);
    });
  assert.deepEqual(new Set(cases.map((c) => c.field)), new Set(Object.keys(adapters)));
});

test("Revanche, Pause des Fernsehers und vorzeitiges Ende lassen keinen Timer zurück", (t) => {
  freeze(t);
  // Zug-Spiel: höchstens ein Timer je Bot, die Revanche beginnt mit leerem Gedächtnis.
  const duel = table("duel", 3);
  const done = () => duel.game.state.phase === "finished";
  duel.game = new Duel(() => people(3), duel.notify, duel.online);
  duel.game.begin();
  const first = duel.game.state.id;
  run(t, 3, done);
  duel.game = new Duel(() => people(3), duel.notify, duel.online);
  duel.game.begin();
  assert.notEqual(duel.game.state.id, first);
  duel.actions.length = 0;
  run(t, 3, done);
  assert(duel.actions.length > 0 && duel.actions.every(({ action }) => action[1] !== first));
  assert.equal(duel.manager.timers, 0);

  // Takt-Spiel: ein Intervall je Raum, egal wie viele Bots.
  const ice = table("ice", 4);
  ice.game = new Ice(() => people(4), ice.notify, ice.online, { rounds: 3, mods: [] });
  cmd(ice.game, { type: "begin" });
  run(t, 1, () => ice.game.phase === "play");
  skip(t, 1000);
  assert.equal(ice.manager.timers, 1);
  ice.tv = false;
  assert.equal(ice.manager.timers, 0);
  ice.actions.length = 0;
  skip(t, 2000);
  assert.equal(ice.actions.length, 0);
  ice.tv = true;
  skip(t, 1000);
  assert.equal(ice.manager.timers, 1);
  assert(ice.actions.length > 0);
  // Wie `leave` in der Lobby: Spiel weg, dann `sync()`.
  ice.game.dispose();
  ice.game = undefined;
  assert.equal(ice.manager.timers, 0);
  ice.actions.length = 0;
  skip(t, 2000);
  assert.equal(ice.actions.length, 0);
});

test("Jeder Adapter sieht nur seinen Platz, das Fernsehbild gibt es in sechs Spielen", (t) => {
  freeze(t);
  const withScreen: GameField[] = [];
  for (const field of Object.keys(adapters) as GameField[]) {
    const seen: number[] = [];
    // Der Adapter bekommt genau das Objekt aus `view(seat)`; das Fernsehbild ist an Platz 0 zu erkennen.
    const spy = {
      every: 100,
      memory: () => undefined,
      act({ game, seat, screen }: { game: { seat: number }; seat: number; screen?: { seat: number } }) {
        assert.equal(game.seat, seat);
        if (screen && seat === 1) {
          assert.equal(screen.seat, 0);
          withScreen.push(field);
        }
        seen.push(seat);
        return [];
      },
    };
    const tab = table(field, 3, 1, { [field]: spy } as unknown as BotAdapters);
    tab.game = { id: "x", phase: "play", sync() {}, view: (seat: number) => ({ seat }) };
    t.mock.timers.tick(100);
    assert.deepEqual(seen, [1, 2, 3], field);
    tab.manager.dispose();
    assert.equal(tab.manager.timers, 0);
  }
  assert.deepEqual(withScreen.sort(), ["bomb", "hunt", "ice", "mansion", "party", "pinpoint"]);
});

test("Unbekanntes Spiel und fehlerhafter Adapter bringen den Server nicht zu Fall", (t) => {
  freeze(t);
  const errors = t.mock.method(console, "error", () => {});
  const fake = (id: string) => ({ id, phase: "play", view: (seat: number) => ({ seat }) });

  const unknown = table("duel", 3, 1, {});
  unknown.game = fake("a");
  skip(t, 5000);
  assert.equal(unknown.actions.length + unknown.manager.timers + errors.mock.callCount(), 0);

  // Platz 2 wirft: Er ruht bis zur nächsten Partie und wird einmal gemeldet, die anderen spielen weiter.
  const calls: number[] = [];
  const faulty = {
    memory: () => undefined,
    cue: () => ({ key: "a", delay: "tap" }),
    act({ seat }: { seat: number }) {
      calls.push(seat);
      if (seat === 2) throw Error("kaputt");
    },
  };
  const tab = table("duel", 3, 1, { duel: faulty } as unknown as BotAdapters);
  tab.game = fake("a");
  skip(t, 5000);
  assert.equal(calls.filter((s) => s === 2).length, 1);
  assert(calls.filter((s) => s === 1).length > 3);
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(tab.manager.timers, 2);
  tab.game = fake("b");
  skip(t, 5000);
  assert.equal(calls.filter((s) => s === 2).length, 2);
});
