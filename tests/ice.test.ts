import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { io, type Socket } from "socket.io-client";
import {
  bumper,
  crystal,
  dash,
  edgeTicks,
  emoteTicks,
  endTicks,
  floeAt,
  gust,
  introTicks,
  modKinds,
  plainIce,
  slickIce,
  startRadius,
  thawTicks,
  tps,
  type IceMod,
  type IcePadView,
  type IceSetup,
  type IceTvView,
} from "../src/shared/ice.ts";
import { Ice } from "../src/server/ice/ice.ts";
import { collide, rebound, slide, type Puck } from "../src/server/ice/physics.ts";
import { attachLobby } from "../src/server/lobby.ts";
import { seeded } from "../src/server/tavern/rng.ts";
import { createMotion } from "../src/client/ice/motion.ts";
import type { ClientEvents, ServerEvents, View } from "../src/shared/protocol.ts";

const names = ["Ada", "Ben", "Cem", "Dana", "Eli", "Fee"];
const near = (actual: number, expected: number, slack: number) =>
  assert(Math.abs(actual - expected) <= slack, `${actual} statt ${expected} ± ${slack}`);

// Partie ohne eigenen Takt. `offline` enthält getrennte Plätze, 0 ist der Fernseher.
function table(count = 2, setup: IceSetup = { rounds: 3, mods: [] }, seed = 1) {
  const offline = new Set<number>();
  const people = names.slice(0, count).map((name, i) => ({ seat: i + 1, name, character: i }));
  let notified = 0;
  const game = new Ice(
    () => people,
    () => notified++,
    (seat) => !offline.has(seat),
    setup,
    { rng: seeded(seed), timer: false },
  );
  const tv = () => game.view(0) as IceTvView;
  const pad = (seat: number) => game.view(seat) as IcePadView;
  const send = (seat: number, cmd: unknown) => game.command(seat, game.id, game.round, cmd);
  const stick = (seat: number, x: unknown, y: unknown) => game.stick(seat, game.id, game.round, x, y);
  const body = (seat: number) => game.bodies.find((b) => b.seat === seat)!;
  const run = (ticks: number) => {
    for (let n = 0; n < ticks; n++) game.step();
  };
  const until = (phase: string, limit = 2000) => {
    for (let n = 0; n < limit; n++) {
      if (game.phase === phase) return n;
      game.step();
    }
    return assert.fail(`${phase} nicht erreicht, noch ${game.phase}`);
  };
  const put = (seat: number, x: number, z: number) => Object.assign(body(seat), { x, z, vx: 0, vz: 0 });
  // Stürzt beim nächsten Tick.
  const sink = (...seats: number[]) => {
    for (const seat of seats) Object.assign(put(seat, 20 + 2 * seat, 0), { out: edgeTicks - 1 });
  };
  const points = () => game.members.map((m) => m.points);
  const start = () => {
    send(0, { type: "begin" });
    until("play");
  };
  // Beendet die laufende Runde; ohne Platz fallen alle zugleich.
  const settle = (winner?: number) => {
    until("play");
    sink(...game.bodies.map((b) => b.seat).filter((seat) => seat !== winner));
    game.step();
    assert.equal(game.phase, "roundEnd");
  };
  return {
    game, offline, people, tv, pad, send, stick, body, run, until, put, sink, points, start, settle,
    notified: () => notified,
  };
}

const puck = (x: number, vx = 0, extra: Partial<Puck> = {}): Puck => ({ x, z: 0, vx, vz: 0, yaw: 0, mass: 1, dash: 0, ...extra });

// --- Physik und Eingaben ---------------------------------------------------------------------------
test("Stick: Länge höchstens 1, Ungültiges und Fremdes bleibt wirkungslos", () => {
  const { game, stick, body, start } = table();
  start();
  stick(1, 3, 4);
  near(body(1).stick.x, 0.6, 1e-9);
  near(body(1).stick.z, 0.8, 1e-9);
  stick(1, 0.3, -0.2);
  assert.deepEqual([body(1).stick.x, body(1).stick.z], [0.3, -0.2]);
  for (const [x, y] of [[NaN, 0], [0, Infinity], ["1", 0], [undefined, null]]) stick(1, x, y);
  game.stick(1, "falsch", 1, 1, 0);
  game.stick(1, game.id, 2, 1, 0);
  stick(7, 1, 0);
  assert.deepEqual([body(1).stick.x, body(1).stick.z], [0.3, -0.2]);
  assert.deepEqual([body(2).stick.x, body(2).stick.z], [0, 0]);
});

test("Eis: Beschleunigung bis rund 4,9 m/s, danach Drift; Spiegelglatt rutscht viel weiter", () => {
  for (const [surface, afterHalf, coast] of [[plainIce, 2.9, 2.7], [slickIce, 1.95, 4.9]] as const) {
    const p = puck(0);
    const ticks = (n: number, x: number) => {
      for (let i = 0; i < n; i++) slide([p], () => ({ x, z: 0 }), { surface });
    };
    ticks(tps / 2, 1);
    near(p.vx, afterHalf, 0.15);
    ticks(10 * tps, 1);
    near(p.vx, 4.95, 0.1);
    const from = p.x;
    ticks(10 * tps, 0);
    near(p.x - from, coast, 0.15);
  }
});

test("Dash: 9 m/s in Stickrichtung, die Sperre von 2,5 s gilt auch bei Dauerdrücken", () => {
  const { game, tv, stick, send, body, run, put, start } = table(3);
  start();
  put(1, -3, 0);
  put(2, 0, 4);
  put(3, 0, -4);
  stick(1, 1, 0);
  send(1, { type: "dash" });
  run(1);
  near(body(1).vx, dash.speed, 1e-9);
  assert.equal(tv().bodies[0].dash, true);
  stick(1, 0, 1); // während des Dashs ist Lenken aus
  run(dash.ticks - 1);
  near(body(1).x, -3 + (dash.speed * dash.ticks) / tps, 1e-6);
  assert.equal(body(1).z, 0);
  near(body(1).vx, dash.speed * dash.exit, 1e-9);

  const begun: number[] = [];
  let seen = Math.max(...tv().events.map((e) => e.id));
  for (let n = dash.ticks; n < 2 * dash.cool + 5; n++) {
    for (const b of game.bodies) put(b.seat, b.x / 2, b.z);
    send(1, { type: "dash" });
    run(1);
    for (const e of tv().events)
      if (e.id > seen) {
        seen = e.id;
        if (e.kind === "dash") begun.push(n);
      }
  }
  assert.deepEqual(begun, [dash.cool, 2 * dash.cool]);

  // Ein Druck kurz vor Ablauf gilt noch, ein früher verfällt.
  Object.assign(body(2), { cool: 10 });
  send(2, { type: "dash" });
  run(12);
  assert.equal(body(2).cool, 0);
  Object.assign(body(2), { cool: 3 });
  send(2, { type: "dash" });
  run(3);
  assert.equal(body(2).cool, dash.cool);
});

test("Kollision: elastischer Impuls, Dash trifft 35 % härter, Schwergewicht weicht weniger", () => {
  const hit = (a: Partial<Puck> = {}, b: Partial<Puck> = {}) => {
    const pair = [puck(0, 4, a), puck(1, 0, b)];
    const contact = collide(pair[0], pair[1])!;
    near(contact.power, 4, 1e-9);
    near(pair[1].x - pair[0].x, 1.1, 1e-9);
    return pair;
  };
  const [a, b] = hit();
  near(b.vx, 0.95 * 4, 1e-9);
  near(a.vx + b.vx, 4, 1e-9);
  const [rammer, victim] = hit({ dash: 3 });
  near(victim.vx, 1.35 * 0.95 * 4, 1e-9);
  assert.equal(rammer.dash, 0);
  near(hit({}, { mass: 2 })[1].vx, (0.95 * 4 * 2) / 3, 1e-9);
  assert.equal(collide(puck(0), puck(1.2)), undefined);

  // Zwei Dashes frontal aufeinander: niemand tunnelt.
  const left = puck(-1.5, 0, { dash: dash.ticks }),
    right = puck(1.5, 0, { dash: dash.ticks, yaw: Math.PI });
  for (let n = 0; n < tps; n++) {
    slide([left, right], () => ({ x: 0, z: 0 }), { surface: plainIce });
    assert(right.x - left.x > 1.09);
  }
  assert(left.vx < 0 && right.vx > 0);
});

// --- Scholle, Kante, Wertung -------------------------------------------------------------------------
test("Scholle: Warnung nach 5,5 s, Bruch nach 8 s, Restscholle schmilzt ganz weg", () => {
  assert.deepEqual([startRadius(4), startRadius(5)], [6, 7.2]);
  const at = (s: number, start = 6) => floeAt(start, s * tps);
  assert.deepEqual(at(5.4), { start: 6, safe: 6 });
  assert.deepEqual(at(5.5), { start: 6, safe: 6, next: 4.8, crack: 0 });
  assert.deepEqual([8, 16, 24, 32].map((s) => at(s).safe), [4.8, 3.6, 2.4, 1.4]);
  assert.equal(at(35.4).next, undefined);
  assert.equal(at(35.5).next, 0);
  near(at(43).safe, 0.7, 1e-9);
  assert.equal(at(48).safe, 0);
  assert(at(55.9, 7.2).safe > 0);
  assert.equal(at(56, 7.2).safe, 0);

  // Ohne jede Eingabe endet die Runde von selbst, hier mit gleichzeitigem Sturz.
  const { game, tv, put, until, points, start } = table();
  start();
  put(1, -0.6, 0);
  put(2, 0.6, 0);
  const kinds = new Map<number, string>();
  const ticks = (() => {
    for (let n = 1; ; n++) {
      game.step();
      for (const e of tv().events) kinds.set(e.id, e.kind);
      if (game.phase !== "play") return n;
    }
  })();
  assert(ticks > 40 * tps && ticks <= 48 * tps, `${ticks} Ticks`);
  const count = (kind: string) => [...kinds.values()].filter((k) => k === kind).length;
  assert.deepEqual([count("crack"), count("break"), count("splash")], [5, 4, 2]);
  assert.deepEqual(points(), [1, 1]);
  assert.equal(until("roundIntro"), endTicks);
});

test("Kante: drei Ticks draußen und zurück ist eine Rettung, beim vierten fällt die Figur", () => {
  const { game, tv, body, run, put, start } = table(3);
  start();
  put(1, 6.2, 0);
  run(edgeTicks - 1);
  assert.equal(body(1).state, "edge");
  put(1, 5, 0);
  run(1);
  assert.equal(body(1).state, "in");
  assert.equal(game.members[0].saves, 1);
  assert(tv().events.some((e) => e.kind === "save"));
  put(1, 6.2, 0);
  run(edgeTicks);
  assert.equal(body(1).state, "out");
  assert.equal(tv().seats[0].alive, false);
  assert.equal(game.phase, "play");
});

test("KO: zählt bis 3 s nach der letzten Berührung, auch für Verursacher im Wasser", () => {
  const { game, tv, run, body, stick, send, sink, put, points, start } = table(6);
  start();
  const now = () => tv().tick;
  body(1).touch = { by: 2, at: now() + 1 - 60 };
  body(3).touch = { by: 2, at: now() + 1 - 61 };
  sink(1, 3);
  run(1);
  assert.deepEqual(points(), [0, 1, 0, 0, 0, 0]);
  assert.deepEqual(game.members.map((m) => m.flops), [0, 0, 1, 0, 0, 0]);
  // Platz 1 liegt schon im Wasser und bekommt den Punkt trotzdem.
  body(2).touch = { by: 1, at: now() };
  sink(2);
  run(1);
  assert.deepEqual(points(), [1, 1, 0, 0, 0, 0]);

  // Echter Rammstoß über die Kante
  put(4, 4, 0);
  put(5, 5.6, 0);
  put(6, 0, -3);
  stick(4, 1, 0);
  send(4, { type: "dash" });
  run(12);
  assert.equal(body(5).state, "out");
  assert.deepEqual(points(), [1, 1, 0, 1, 0, 0]);
  assert(tv().events.some((e) => e.kind === "splash" && e.seat === 5 && e.by === 4));
});

test("Rundenende: +3 für den Letzten, je +1 bei gleichzeitigem Sturz, geteilter Sieg", () => {
  const { game, tv, body, put, run, sink, until, points, start, settle } = table(3);
  start();
  sink(2, 3);
  put(1, 6.1, 0); // taumelt noch, während die anderen fallen
  run(1);
  assert.equal(game.phase, "roundEnd");
  assert.deepEqual(points(), [3, 0, 0]);
  assert.equal(body(1).state, "in");
  assert(Math.hypot(body(1).x, body(1).z) < tv().floe!.safe);
  assert.deepEqual(tv().gains, [{ seat: 1, points: 3, survived: true }]);
  settle(2);
  settle();
  assert.deepEqual(points(), [4, 4, 1]);
  until("finished");
  assert.deepEqual(tv().champions, [1, 2]);
  assert.deepEqual(tv().awards, [{ title: "platscher", seats: [3], value: 3 }]);
  assert.equal(tv().mod, undefined);
  run(100);
  assert.equal(game.phase, "finished");
});

// --- Setup und Modifikatoren ---------------------------------------------------------------------------
test("Setup: nur der Gastgeber stellt ein, Ungültiges wird ignoriert, Start ab zwei Handys", () => {
  const { game, offline, tv, send } = table();
  send(0, { type: "setup", setup: { rounds: 5, mods: ["wind", "bumper"] } });
  assert.deepEqual(game.carry(), { rounds: 5, mods: ["bumper", "wind"] });
  const setup = { rounds: 3, mods: [] };
  send(1, { type: "setup", setup });
  game.command(0, "falsch", 0, { type: "setup", setup });
  for (const bad of [null, { rounds: 4, mods: [] }, { rounds: 3 }, { rounds: 3, mods: ["feuer"] }])
    send(0, { type: "setup", setup: bad });
  assert.deepEqual(game.carry(), { rounds: 5, mods: ["bumper", "wind"] });
  send(1, { type: "begin" });
  offline.add(2);
  assert(tv().setup?.problem);
  send(0, { type: "begin" });
  assert.equal(game.phase, "setup");
  offline.clear();
  send(0, { type: "begin" });
  assert.equal(game.phase, "roundIntro");
});

test("Eine Runde ist Standard: Nach dem letzten Sturz folgt direkt der Endstand mit allen Rauswürfen", () => {
  const people = names.slice(0, 3).map((name, i) => ({ seat: i + 1, name, character: i }));
  assert.deepEqual(new Ice(() => people, () => {}, () => true).carry(), { rounds: 1, mods: [...modKinds] });
  const { game, tv, body, sink, points, start } = table(3, { rounds: 1, mods: [...modKinds] });
  start();
  body(2).touch = { by: 1, at: tv().tick };
  sink(2, 3);
  game.step();
  assert.equal(game.phase, "finished");
  assert.deepEqual(points(), [4, 0, 0]);
  assert.deepEqual(tv().champions, [1]);
  assert.deepEqual(tv().falls, [{ seat: 2, by: 1 }, { seat: 3, by: undefined }]);
});

test("Modifikatoren: Runde 1 blank, dann ohne Wiederholung, Schalter gelten", () => {
  const drawn = (mods: IceMod[], seed: number) => {
    const { game, tv, send, until, settle } = table(2, { rounds: 5, mods }, seed);
    send(0, { type: "begin" });
    const list: (IceMod | undefined)[] = [];
    for (let round = 1; round <= 5; round++) {
      until("roundIntro");
      assert.equal(game.round, round);
      list.push(tv().mod);
      settle(1);
    }
    return list;
  };
  for (const seed of [1, 2, 3]) {
    const list = drawn([...modKinds], seed);
    assert.equal(list[0], undefined);
    assert.deepEqual(list.slice(1).sort(), [...modKinds].sort());
    // Zwei Durchgänge: auch an der Grenze nie zweimal dasselbe.
    const pair = drawn(["wind", "bumper"], seed);
    for (let i = 2; i < 5; i++) assert.notEqual(pair[i], pair[i - 1]);
  }
  assert.deepEqual(drawn(["wind"], 1), [undefined, ...Array(4).fill("wind")]);
  assert.deepEqual(drawn([], 1), Array(5).fill(undefined));
});

test("Wirkung von Bumper, Spiegelglatt, Polarwind und Schwergewicht-Kristall", () => {
  const second = (mod: IceMod) => {
    const all = table(3, { rounds: 3, mods: [mod] });
    all.start();
    all.settle(1);
    all.until("play");
    assert.equal(all.tv().mod, mod);
    all.put(1, 0, 0);
    all.put(2, 0, 3);
    all.put(3, 0, -3);
    return all;
  };

  const soft = puck(-1, 2),
    hard = puck(-1, 8);
  near(rebound(soft, { x: 0, z: 0 }, 0)!.power, bumper.min, 1e-9);
  near(rebound(hard, { x: 0, z: 0 }, 0)!.power, bumper.gain * 8, 1e-9);
  assert(soft.vx < 0 && hard.vx < soft.vx);
  const ice = second("bumper");
  const [post] = ice.tv().bumpers!;
  near(Math.hypot(post.x, post.z), bumper.few, 0.01);
  ice.put(1, post.x * 0.65, post.z * 0.65);
  ice.run(1);
  assert.equal(ice.body(1).vx, 0, "bloße Berührung stößt niemanden weg");
  Object.assign(ice.body(1), { vx: post.x, vz: post.z });
  ice.run(1);
  assert(ice.body(1).vx * post.x + ice.body(1).vz * post.z < 0);
  assert(ice.tv().events.some((e) => e.kind === "bump" && e.seat === 1));

  const slick = second("glatt");
  slick.body(1).vx = 5;
  slick.run(tps);
  near(slick.body(1).vx, 5 * Math.exp(-slickIce.drag), 1e-6);

  const storm = second("wind");
  storm.run(gust.first + gust.warn);
  assert.equal(storm.tv().wind?.blowing, false);
  assert.equal(Math.hypot(storm.body(1).vx, storm.body(1).vz), 0);
  storm.run(tps);
  const wind = storm.tv().wind!;
  assert.equal(wind.blowing, true);
  const push = storm.body(1).vx * wind.x + storm.body(1).vz * wind.z;
  assert(push > 1 && push < gust.push, `${push} m/s`);

  const heavy = second("kristall");
  heavy.run(crystal.first + 1);
  const gem = heavy.tv().crystal!;
  assert(gem);
  heavy.put(1, gem.x, gem.z);
  heavy.put(2, 2, -2);
  heavy.put(3, -2, 2);
  heavy.run(1);
  assert.equal(heavy.body(1).mass, crystal.mass);
  assert.equal(heavy.pad(1).me?.heavy, crystal.ticks);
  assert.equal(heavy.tv().crystal, undefined);
  for (let n = 0; n < crystal.ticks; n++) {
    assert.equal(heavy.body(1).mass, crystal.mass);
    for (const seat of [1, 2, 3]) heavy.put(seat, seat - 2, seat % 2 ? 1 : -1);
    heavy.run(1);
  }
  assert.equal(heavy.body(1).mass, 1);
});

test("Reaktionen: nur im Wasser und als Zuschauer, höchstens eine je Sekunde", () => {
  const { people, tv, pad, send, sink, run, start } = table(3);
  start();
  people.push({ seat: 4, name: "Dana", character: 3 });
  const said = () => tv().events.filter((e) => e.kind === "emote").map((e) => e.seat);
  const emote = (seat: number, kind = "jubel") => send(seat, { type: "emote", emote: kind });
  sink(1);
  run(1);
  emote(2);
  emote(1, "quatsch");
  assert.deepEqual(said(), []);
  emote(1);
  emote(1);
  emote(4);
  assert.deepEqual(said(), [1, 4]);
  assert.deepEqual([pad(1).emote, pad(2).emote, pad(4).me], [{ ready: false }, undefined, undefined]);
  run(emoteTicks);
  assert.deepEqual(pad(1).emote, { ready: true });
  emote(1);
  assert.deepEqual(said(), [1]);
});

// --- Verbindungsabbrüche ---------------------------------------------------------------------------------
test("Handy getrennt: Figur rutscht neutral aus und steuert nach der Rückkehr sofort weiter", () => {
  const { offline, tv, body, stick, send, run, put, start } = table(3);
  start();
  put(1, -4, 0);
  put(2, 0, 4);
  put(3, 0, -4);
  for (let n = 0; n < 10; n++) {
    stick(1, 1, 0);
    run(1);
  }
  const speed = body(1).vx;
  assert(speed > 2);
  Object.assign(body(1), { cool: 2 });
  send(1, { type: "dash" }); // Wunsch, der mit der Verbindung verfällt
  offline.add(1);
  run(1);
  assert.deepEqual([body(1).stick.x, body(1).stick.z, body(1).wish], [0, 0, 0]);
  assert(body(1).x > -4 && body(1).vx > 0 && body(1).vx < speed);
  run(5);
  assert.equal(body(1).dash, 0);
  assert.equal(tv().seats[0].online, false);
  offline.delete(1);
  const coasting = body(1).vx;
  run(1);
  assert(body(1).vx < coasting, "kein alter Stick nach der Rückkehr");
  stick(1, -1, 0);
  run(1);
  near(body(1).stick.x, -1, 1e-9);

  // Auch ohne Trennung: 0,4 s ohne Meldung gelten als losgelassen.
  run(9);
  assert.equal(body(1).stick.x, 0);
});

test("Rückkehr ins Wasser oder nach verpasstem Start: Zuschauen, zur nächsten Runde wieder dabei", () => {
  const { game, offline, pad, body, stick, run, sink, until, points, start, settle } = table(3);
  start();
  offline.add(1);
  sink(1);
  run(1);
  offline.delete(1);
  assert.equal(pad(1).me?.state, "out");
  assert.deepEqual(pad(1).emote, { ready: true });
  stick(1, 1, 0);
  assert.equal(body(1).stick.x, 0);

  settle(2);
  offline.add(3); // fehlt beim Rundenbeginn
  until("roundIntro");
  assert.equal(body(1).state, "in");
  assert.deepEqual(game.bodies.map((b) => b.seat), [1, 2]);
  offline.delete(3);
  assert.equal(pad(3).me?.state, "absent");
  settle(1);
  assert.deepEqual(points(), [3, 3, 0]);
  until("roundIntro");
  assert.deepEqual(game.bodies.map((b) => b.seat), [1, 2, 3]);
});

test("Fast alle getrennt: Die Runde läuft zu Ende und wartet, bis zwei da sind oder der Host wertet", () => {
  const { game, offline, tv, pad, send, run, until, settle, notified } = table(3);
  send(0, { type: "begin" });
  offline.add(1).add(2).add(3); // schon im Countdown weg
  until("play");
  until("roundEnd");
  assert.equal(tv().waiting, false);
  send(0, { type: "finish" }); // zu früh
  run(endTicks - 1);
  const before = notified();
  run(1);
  assert.equal(notified(), before + 1, "der Hinweis erscheint sofort");
  assert.equal(tv().waiting, true);
  run(200);
  assert.equal(notified(), before + 1);
  assert.deepEqual([game.phase, game.round], ["roundEnd", 1]);
  offline.delete(1);
  run(5);
  assert.equal(pad(1).waiting, true);
  offline.delete(3);
  run(1);
  assert.equal(game.phase, "roundIntro");
  assert.deepEqual(game.bodies.map((b) => b.seat), [1, 3]);

  settle(3);
  offline.add(1);
  run(endTicks);
  assert.equal(tv().waiting, true);
  send(1, { type: "finish" });
  assert.equal(game.phase, "roundEnd");
  send(0, { type: "finish" });
  assert.equal(game.phase, "finished");
  assert.deepEqual(tv().champions, [3]);

  // Nach der letzten Runde wird auch ohne Handys gewertet.
  const last = table(2);
  last.start();
  last.settle(1);
  last.settle(1);
  last.settle(1);
  last.offline.add(1).add(2);
  last.run(endTicks);
  assert.equal(last.game.phase, "finished");
});

test("Fernseher getrennt: Uhren und Physik stehen, in der Runde folgt ein Vorlauf 3-2-1", () => {
  const { game, offline, tv, pad, body, stick, send, run, put, until, settle } = table(3);
  offline.add(0);
  assert.equal(tv().paused, false); // im Setup gibt es nichts anzuhalten
  offline.delete(0);

  send(0, { type: "begin" });
  run(10);
  offline.add(0);
  run(300);
  assert.equal(pad(1).paused, true);
  offline.delete(0);
  assert.equal(until("play"), introTicks - 10);

  put(1, -3, 0);
  put(2, 0, 4);
  put(3, 0, -4);
  stick(1, 1, 0);
  run(4);
  body(2).touch = { by: 3, at: tv().tick };
  const frozen = () => {
    const { tick, floe, bodies, events } = tv();
    return JSON.stringify({ tick, floe, bodies, events });
  };
  const still = frozen();
  offline.add(0);
  stick(1, 0, 1);
  send(1, { type: "dash" });
  run(500);
  assert.equal(frozen(), still);
  assert.equal(body(1).stick.x, 0);
  offline.delete(0);
  const counts: (number | undefined)[] = [];
  for (let n = 0; n < thawTicks; n++) {
    counts.push(tv().count);
    send(1, { type: "dash" }); // im Vorlauf noch gesperrt
    if (n > 20) stick(1, -1, 0); // der Stick darf schon liegen
    run(1);
  }
  assert.deepEqual([...new Set(counts)], [3, 2, 1]);
  assert.equal(frozen(), still);
  assert.equal(tv().count, undefined);
  const speed = body(1).vx;
  run(1);
  assert(body(1).vx < speed);
  assert.equal(body(1).dash, 0);

  settle(1);
  run(20);
  offline.add(0);
  run(300);
  assert.equal(game.phase, "roundEnd");
  offline.delete(0);
  assert.equal(until("roundIntro"), endTicks - 20);
  settle(1);
  settle(1);
  until("finished");
  offline.add(0);
  assert.equal(tv().paused, false);
});

test("Eigener Takt: holt höchstens fünf Ticks nach, dispose() beendet alles", (t: TestContext) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let clock = 0;
  t.mock.method(performance, "now", () => clock);
  let notified = 0;
  const people = [1, 2].map((seat) => ({ seat, name: names[seat], character: 0 }));
  const game = new Ice(() => people, () => notified++, () => true, { rounds: 3, mods: [] }, { rng: seeded(1) });
  const wait = (ticks: number) => {
    for (let n = 0; n < ticks; n++) {
      clock += 1000 / tps;
      t.mock.timers.tick(1000 / tps);
    }
  };
  const tick = () => (game.view(0) as IceTvView).tick;
  game.command(0, game.id, 0, { type: "begin" });
  wait(introTicks + 10);
  assert.equal(game.phase, "play");
  const [ticks, calls] = [tick(), notified];
  clock += 10_000; // Server stand still
  t.mock.timers.tick(1000 / tps);
  assert.equal(tick(), ticks + 5);
  assert.equal(notified, calls + 1);
  wait(1);
  assert.equal(tick(), ticks + 6);
  game.dispose();
  const [end, last] = [tick(), notified];
  wait(200);
  assert.deepEqual([tick(), notified], [end, last]);
});

test("Anzeige am TV: nach einem Ausfall wieder im Takt, kein Ereignis doppelt", () => {
  const motion = createMotion();
  let now = 0;
  const shown: number[] = [];
  const state = (tick: number, extra: Partial<IceTvView> = {}) =>
    ({
      phase: "play",
      round: 1,
      paused: false,
      tick,
      floe: { start: 6, safe: 6 },
      bodies: [{ seat: 1, x: tick, z: 0, yaw: 0, state: "in", dash: false, cool: 0 }],
      events: [],
      ...extra,
    }) as unknown as IceTvView;
  const wait = (ms: number) => {
    let x = 0;
    for (const end = now + ms; now < end; now += 10) {
      const frame = motion.sample(now);
      if (!frame) continue;
      x = frame.bodies[0].x;
      shown.push(...frame.events.map((e) => e.id));
    }
    return x;
  };
  const splash = (id: number, tick: number) => ({ id, tick, kind: "save", seat: 1 }) as const;
  for (let tick = 1; tick <= 30; tick++) {
    motion.push(state(tick, { events: tick >= 20 ? [splash(1, 20)] : [] }), now);
    wait(50);
  }
  near(wait(10_000), 31, 0.01); // höchstens einen Tick weiter, dann steht das Bild
  for (const count of [3, 2, 1]) {
    motion.push(state(30, { count, events: [splash(1, 20)] }), now);
    wait(500);
  }
  motion.push(state(30), now);
  wait(50);
  for (let tick = 31; tick <= 45; tick++) {
    motion.push(state(tick, { events: tick >= 40 ? [splash(2, 40)] : [] }), now);
    const x = wait(50);
    if (tick > 33) near(x, tick - 0.7, 0.05); // 1,5 Ticks zurück, 40 ms nach der Ankunft
  }
  assert.deepEqual(shown, [1, 2]);
});

// --- Ablauf über echte Verbindungen ------------------------------------------------------------------------
test("Socket-Ablauf: trennen, zurückkehren, Fernseher-Pause und vorzeitiges Ende", { timeout: 20_000 }, async (t) => {
  const server = createServer();
  const lobby = attachLobby(server, "https://party.example");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const url = "http://127.0.0.1:" + address.port;
  type Client = { socket: Socket<ServerEvents, ClientEvents>; token: string; view: View; views: number };
  const clients: Client[] = [];
  t.after(async () => {
    for (const { socket } of clients) socket.disconnect();
    await lobby.close();
  });
  async function enter(action: Parameters<ClientEvents["enter"]>[0]) {
    const socket: Client["socket"] = io(url, { forceNew: true, reconnection: false });
    const client = { socket, views: 0 } as Client;
    clients.push(client);
    socket.on("view", (view) => {
      client.view = view;
      client.views++;
    });
    const joined = await socket.timeout(3000).emitWithAck("enter", action);
    assert(!("error" in joined));
    return Object.assign(client, joined);
  }
  const wait = (check: () => void) => t.waitFor(check, { interval: 10, timeout: 5000 });
  const tv = (c: Client) => c.view.ice as IceTvView;
  const me = (c: Client) => (c.view.ice as IcePadView).me;

  let host = await enter({ type: "create" });
  const join = (name: string) => enter({ type: "join", code: host.view.code, name });
  let ada = await join("Ada");
  const ben = await join("Ben");
  host.socket.emit("start", null, "ice");
  await wait(() => assert.equal(tv(host)?.phase, "setup"));
  const { id } = tv(host);
  ada.socket.emit("ice", id, 0, { type: "begin" }); // darf nur der Gastgeber
  host.socket.emit("ice", id, 0, { type: "setup", setup: { rounds: 3, mods: [] } });
  await wait(() => assert.equal(tv(host).rounds, 3));
  assert.equal(tv(host).phase, "setup");
  host.socket.emit("ice", id, 0, { type: "begin" });
  await wait(() => assert.equal(tv(host).phase, "play"));

  ada.socket.emit("iceStick", id, 1, 1, 0);
  await wait(() => assert(tv(host).bodies.some((b) => b.yaw === 0)));
  ada.socket.disconnect();
  await wait(() => assert.equal(tv(host).seats[0].online, false));
  ada = await enter({ type: "resume", token: ada.token });
  assert.equal(me(ada)?.state, "in");
  ada.socket.emit("ice", id, 1, { type: "dash" });
  await wait(() => assert((me(ada)?.cool ?? 0) > 0));

  host.socket.disconnect();
  await wait(() => assert.equal(ada.view.ice?.paused, true));
  const held = tv(host).tick;
  await new Promise((resolve) => setTimeout(resolve, 300));
  host = await enter({ type: "resume", token: host.token });
  assert.equal(tv(host).count, 3);
  assert(tv(host).tick - held <= 2);
  await wait(() => assert(tv(host).count === undefined && tv(host).tick > held + 2));

  ben.socket.emit("leave", id);
  host.socket.emit("leave", id);
  await wait(() => assert(!host.view.ice && !ada.view.ice && !ben.view.ice));
  const { views } = host;
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(host.views, views, "nach dem Beenden kommt nichts mehr nach");

  // Standard ist eine Runde; „Nochmal“ startet die nächste ohne Umweg über die Einstellungen.
  host.socket.emit("start", null, "ice");
  await wait(() => assert.equal(tv(host)?.rounds, 1));
  const single = tv(host).id;
  host.socket.emit("ice", single, 0, { type: "begin" });
  await wait(() => assert.equal(tv(host).phase, "play"));
  const out = setInterval(() => {
    const at = tv(host)?.bodies.find((b) => b.seat === 1);
    if (at) ada.socket.emit("iceStick", single, 1, at.x, at.z);
  }, 50);
  t.after(() => clearInterval(out));
  await wait(() => assert.equal(tv(host).phase, "finished"));
  clearInterval(out);
  assert.deepEqual(tv(host).champions, [2]);
  const phases = new Set<string>();
  host.socket.on("view", (v: View) => {
    if (v.ice && v.ice.id !== single) phases.add(v.ice.phase);
  });
  host.socket.emit("start", single, "ice");
  await wait(() => assert.equal(tv(host).phase, "roundIntro"));
  assert.notEqual(tv(host).id, single);
  assert.deepEqual([...phases], ["roundIntro"]);
});
