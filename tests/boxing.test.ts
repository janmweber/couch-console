import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { Boxing } from "../src/server/boxing.ts";
import {
  defaultOptions,
  isMove,
  isOptions,
  type BoxingOptions,
  type BoxMove,
  type Hand,
  type PunchKind,
  type Zone,
} from "../src/shared/boxing.ts";
import { seeded } from "./seeded.ts";

const clocks = new WeakMap<TestContext, { now: number; game?: Boxing }>();

// Zwei Menschen (Sitz 1 und 2), Host 0. Simulierte Uhr in 10-ms-Schritten.
function setup(
  t: TestContext,
  options: Partial<BoxingOptions> = {},
  players = [
    { seat: 1, name: "Ada", character: 0 },
    { seat: 2, name: "Ben", character: 1 },
  ],
) {
  // Eine simulierte Uhr pro Test; ein neues Spiel im selben Test stoppt das vorige.
  let clock = clocks.get(t);
  if (!clock) {
    const c = { now: 1000, game: undefined as Boxing | undefined };
    clock = c;
    clocks.set(t, c);
    t.mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
    t.mock.method(performance, "now", () => c.now);
  }
  clock.game?.stop();
  const shared = clock;
  const offline = new Set<number>();
  let updates = 0;
  const game = new Boxing(
    players,
    () => updates++,
    (seat) => !offline.has(seat),
    { ...defaultOptions, ...options },
    seeded(7),
  );
  shared.game = game;
  t.after(() => game.stop());
  function wait(ms: number) {
    for (let i = 0; i < ms; i += 10) {
      shared.now += 10;
      t.mock.timers.tick(10);
    }
  }
  const act = (seat: number, move: BoxMove) => game.act(seat, game.id, 1, move);
  const punch = (seat: number, kind: PunchKind, zone: Zone = "head", hand: Hand = "left") =>
    act(seat, { t: "punch", kind, zone, hand });
  const v = () => game.view(0);
  const corner = (i: 0 | 1) => v().corners[i];
  // Direkt in den Kampf: beide bereit, Intro abwarten.
  function fight() {
    for (const p of players) act(p.seat, { t: "ready" });
    assert.equal(v().phase, "intro");
    wait(4000);
    assert.equal(v().phase, "fight");
  }
  return { game, wait, act, punch, v, corner, fight, offline, updates: () => updates, skew: (ms: number) => (shared.now += ms) };
}

test("Ablauf: brief → intro → fight, Host-Start und 30-s-Frist", (t) => {
  const a = setup(t);
  assert.equal(a.v().phase, "brief");
  assert.equal(a.v().mode, "duel");
  a.act(1, { t: "ready" });
  assert.equal(a.v().phase, "brief", "Ein Kämpfer allein reicht nicht");
  assert.equal(a.game.view(1).you?.ready, true);
  a.game.command("begin");
  assert.equal(a.v().phase, "intro");
  a.wait(3900);
  assert.equal(a.v().phase, "intro");
  a.wait(200);
  assert.equal(a.v().phase, "fight");
  assert.equal(a.v().endsAt! - a.v().now, 90000 - 100);

  const b = setup(t);
  b.wait(29900);
  assert.equal(b.v().phase, "brief");
  b.wait(200);
  assert.equal(b.v().phase, "intro", "Nach 30 s geht es auch ohne Bereit los");
});

test("Timing-Tabelle: Ausholen, Erholung, Kosten und erschöpfte Schläge", (t) => {
  const { punch, corner, fight, wait, act } = setup(t);
  fight();
  for (const [kind, windup, recovery, cost] of [
    ["jab", 160, 220, 6],
    ["hook", 260, 320, 10],
    ["upper", 380, 420, 16],
  ] as const) {
    const before = corner(0).stamina;
    punch(1, kind);
    const a = corner(0).action!;
    assert.equal(a.kind, kind);
    assert.equal(a.impact - a.start, windup, kind + " Ausholen");
    assert.equal(a.end - a.impact, recovery, kind + " Erholung");
    assert.equal(before - corner(0).stamina, cost, kind + " Kosten");
    wait(2000);
  }
  // Erschöpft (< 25): Ausholen × 1,35, Erholung × 1,3, Schaden × 0,6.
  act(2, { t: "guard", on: false });
  while (corner(0).stamina >= 25) {
    punch(1, "jab", "body", corner(0).stats.thrown % 2 ? "left" : "right");
    wait(400);
  }
  const hpBefore = corner(1).hp;
  punch(1, "jab", "head");
  const a = corner(0).action!;
  assert.equal(corner(0).tired || corner(0).stamina < 25, true);
  assert.equal(a.impact - a.start, Math.round(160 * 1.35));
  assert.equal(a.end - a.impact, Math.round(220 * 1.3));
  wait(300);
  assert.equal(hpBefore - corner(1).hp, 3, "5 × 0,6 = 3");
});

test("Treffer: Kopf taumelt, Körper kostet Ausdauer", (t) => {
  const { punch, corner, fight, wait, v } = setup(t);
  fight();
  punch(1, "hook", "head");
  wait(260);
  assert.equal(corner(1).hp, 91);
  assert(corner(1).stun > 0, "Haken an den Kopf lässt taumeln");
  const hit = v().events.at(-1)!;
  assert.equal(hit.kind, "hit");
  assert.equal(hit.corner, 1);
  assert.equal(hit.damage, 9);
  wait(1000);
  const stamina = corner(1).stamina;
  punch(1, "upper", "body", "right");
  wait(380);
  assert.equal(corner(1).hp, 91 - Math.round(14 * 0.6));
  assert.equal(stamina - corner(1).stamina, 16);
  assert.equal(corner(1).stun, 0, "Körpertreffer taumeln nicht");
  assert.equal(corner(0).stats.landed, 2);
  assert.equal(corner(0).stats.damage, 9 + 8);
});

test("Block-Matrix gegen wirksame Deckung", (t) => {
  const cases: [PunchKind, Zone, number, number, boolean][] = [
    // Schlag, Zone, Schaden, Deckungsverlust, zählt als Treffer
    ["jab", "head", 1, 10, false],
    ["jab", "body", Math.round(5 * 0.6 * 0.4), 25, false],
    ["hook", "head", Math.round(9 * 0.7), 15, true],
    ["hook", "body", Math.round(9 * 0.6 * 0.4), 35, false],
    ["upper", "head", Math.round(14 * 1.2), 50, true],
    ["upper", "body", Math.round(14 * 0.6 * 0.6), 50, false],
  ];
  for (const [kind, zone, damage, meter, through] of cases) {
    const { punch, corner, fight, wait, act, v } = setup(t);
    fight();
    act(2, { t: "guard", on: true });
    wait(100);
    punch(1, kind, zone);
    const end = corner(0).action!.end;
    wait({ jab: 170, hook: 270, upper: 390 }[kind]);
    const label = kind + "/" + zone;
    assert.equal(100 - corner(1).hp, Math.max(1, damage), label + " Schaden");
    assert.equal(Math.round(100 - corner(1).guardMeter), meter, label + " Deckung");
    const e = v().events.filter((x) => x.kind === "hit" || x.kind === "block").at(-1)!;
    assert.equal(e.kind, through ? "hit" : "block", label);
    if (kind === "jab" && zone === "head")
      assert.equal(corner(0).action!.end, end + 100, "Rückprall 100 ms");
  }
});

test("Deckung wirkt erst nach 80 ms, Schläge senken die Deckung", (t) => {
  const { punch, corner, fight, wait, act } = setup(t);
  fight();
  punch(1, "jab");
  wait(90); // Deckung 70 ms vor dem Impact: zu spät
  act(2, { t: "guard", on: true });
  wait(200);
  assert.equal(corner(1).hp, 95);
  wait(500);
  punch(1, "hook", "head"); // Impact in 260 ms
  wait(100);
  punch(2, "jab", "head"); // eigener Schlag läuft während des Impacts
  wait(300);
  assert.equal(corner(1).hp, 95 - 9, "Wer schlägt, deckt nicht");
});

test("Ausweichen: Kopf verfehlt, Körper streift, zu spät zählt nicht", (t) => {
  const { punch, corner, fight, wait, act, v } = setup(t);
  fight();
  act(2, { t: "lean", dir: -1 });
  wait(100);
  punch(1, "upper", "head");
  wait(400);
  assert.equal(corner(1).hp, 100);
  assert.equal(v().events.at(-1)!.kind, "dodge");
  wait(600);
  punch(1, "upper", "body", "right");
  wait(400);
  assert.equal(corner(1).hp, 100 - Math.round(14 * 0.6 * 0.5), "Körper streift: 50 %");
  assert.equal(v().events.at(-1)!.graze, true);
  act(2, { t: "lean", dir: 0 });
  wait(600);
  // Lean 80 ms vor dem Impact: wirkt noch nicht (90 ms nötig).
  punch(1, "jab", "head");
  wait(80);
  act(2, { t: "lean", dir: 1 });
  wait(200);
  assert.equal(corner(1).hp, 96 - 5);
  // Gleichzeitig Deckung und Lean: Lean gewinnt.
  act(2, { t: "guard", on: true });
  wait(1000);
  const hp = corner(1).hp;
  punch(1, "hook", "head", "right");
  wait(300);
  assert.equal(corner(1).hp, hp);
});

test("Eingangsreihenfolge: Eingaben nach dem Impact zählen nicht", (t) => {
  const { punch, corner, fight, wait, act, skew } = setup(t);
  fight();
  act(2, { t: "lean", dir: 1 });
  wait(200);
  punch(1, "jab");
  // Der Impact-Timer hat noch nicht gefeuert, die Eingabe trifft aber nach T ein.
  skew(170);
  act(2, { t: "lean", dir: 0 });
  wait(100);
  assert.equal(corner(1).hp, 100, "Zum Zeitpunkt T war er ausgewichen");
  wait(600);
  act(2, { t: "lean", dir: 1 });
  wait(200);
  punch(1, "jab");
  skew(150); // vor T losgelassen → Treffer
  act(2, { t: "lean", dir: 0 });
  wait(100);
  assert.equal(corner(1).hp, 95);
});

test("Kombo, Eingabepuffer und Sperren", (t) => {
  const { punch, corner, fight, wait } = setup(t);
  fight();
  punch(1, "jab", "head", "left"); // Impact 160
  const s0 = corner(0).action!.start;
  wait(100);
  punch(1, "jab", "head", "right"); // zu früh und außerhalb des Puffers (frühestens 220)
  assert.equal(corner(0).stats.thrown, 1);
  wait(20); // t = 120: 100 ms vor dem frühesten Start → gepuffert
  punch(1, "jab", "head", "right");
  assert.equal(corner(0).stats.thrown, 1);
  wait(110); // t = 230
  const a = corner(0).action!;
  assert.equal(corner(0).stats.thrown, 2, "gepufferter Schlag startet");
  assert.equal(a.hand, "right");
  assert.equal(a.start, s0 + 220, "andere Hand ab Impact + 60 ms");
  wait(500);
  // Dieselbe Hand erst nach dem Ende.
  punch(1, "hook", "head", "left"); // 260 + 320 = 580
  wait(300);
  punch(1, "jab", "head", "left");
  assert.equal(corner(0).stats.thrown, 3);
  wait(300); // t = 600 > 580
  punch(1, "jab", "head", "left");
  assert.equal(corner(0).stats.thrown, 4);
});

test("Ausdauer: Regeneration, Ausgepumpt und Spam-Bremse", (t) => {
  const { punch, corner, fight, wait, act, v } = setup(t);
  fight();
  punch(1, "upper");
  assert.equal(corner(0).stamina, 84);
  wait(390);
  assert.equal(corner(0).stamina, 84, "keine Regeneration während des Schlags");
  wait(1000);
  assert(corner(0).stamina > 84 + 10 && corner(0).stamina <= 84 + 22);
  wait(5000);
  assert.equal(corner(0).stamina, 100);
  act(1, { t: "guard", on: true });
  // Spam: sieben Eingaben in einer Sekunde, die siebte kostet 4 Ausdauer.
  for (let i = 0; i < 6; i++) {
    punch(2, "jab", "body", i % 2 ? "right" : "left");
    wait(10);
  }
  const before = corner(1).stamina;
  const thrown = corner(1).stats.thrown;
  punch(2, "jab", "body", "left");
  assert.equal(corner(1).stats.thrown, thrown);
  assert.equal(before - corner(1).stamina, 4);
  wait(2000);
  // Ausgepumpt: Schlag, der die Ausdauer unter 0 brächte.
  while (corner(1).stamina >= 16) {
    punch(2, "upper", "body", corner(1).stats.thrown % 2 ? "left" : "right");
    wait(400);
    wait(400);
  }
  punch(2, "upper", "body");
  wait(10);
  assert.equal(v().events.at(-1)!.kind, "gassed");
  assert(corner(1).stun > v().now + 700, "800 ms wehrlos");
});

test("Rundenwertung, Erholung zwischen den Runden und Entscheidung", (t) => {
  const { punch, corner, fight, wait, v } = setup(t, { rounds: 2, seconds: 60 });
  fight();
  punch(1, "hook");
  wait(60000);
  assert.equal(v().phase, "roundEnd");
  assert.deepEqual(v().cards, [0]);
  assert.equal(corner(0).rounds, 1);
  assert.equal(corner(1).hp, 100, "+15 HP in der Pause (max. 100)");
  assert.equal(corner(0).stamina, 100);
  wait(8000);
  assert.equal(v().phase, "fight");
  assert.equal(v().round, 2);
  punch(2, "jab");
  wait(60000);
  assert.equal(v().phase, "decision");
  assert.deepEqual(v().cards, [0, 1]);
  wait(4000);
  assert.equal(v().phase, "result");
  // 1:1 Runden → Gesamtschaden entscheidet.
  assert.deepEqual(v().outcome, { winner: 0, method: "points" });
  assert.equal(v().standings.find((s) => s.seat === 1)!.wins, 1);
  wait(5000);
  assert.equal(v().phase, "finished");
});

test("Gleichstand: geteilte Runde und Unentschieden", (t) => {
  const { fight, wait, v } = setup(t, { rounds: 1, seconds: 60 });
  fight();
  wait(60000);
  assert.deepEqual(v().cards, [-1]);
  wait(4000);
  assert.deepEqual(v().outcome, { method: "draw" });
});

test("KO bei 0 HP beendet den Kampf sofort", (t) => {
  const { punch, corner, fight, wait, v } = setup(t);
  fight();
  for (let i = 0; i < 20 && v().phase === "fight"; i++) {
    punch(1, "upper", "head", i % 2 ? "left" : "right");
    wait(850);
  }
  assert.equal(v().phase, "result");
  assert.equal(corner(1).hp, 0);
  assert.deepEqual(v().outcome, { winner: 0, method: "ko" });
  assert.equal(v().events.at(-1)!.kind, "ko");
  wait(5000);
  assert.equal(v().phase, "finished");
});

test("Validierung: falsche ID, Kampfnummer, Phase, Sitz und Payload", (t) => {
  const { game, punch, corner, fight, wait, act } = setup(t, {}, [
    { seat: 1, name: "Ada", character: 0 },
    { seat: 2, name: "Ben", character: 1 },
    { seat: 3, name: "Cem", character: 2 },
  ]);
  punch(1, "jab");
  assert.equal(corner(0).stats.thrown, 0, "nicht im brief");
  fight();
  game.act(1, "falsch", 1, { t: "punch", kind: "jab", zone: "head", hand: "left" });
  game.act(1, game.id, 2, { t: "punch", kind: "jab", zone: "head", hand: "left" });
  game.act(1, game.id, 1, { t: "punch", kind: "kick", zone: "head", hand: "left" });
  game.act(1, game.id, 1, { t: "punch", kind: "jab", zone: "head", hand: "left", seat: 2 });
  game.act(3, game.id, 1, { t: "punch", kind: "jab", zone: "head", hand: "left" });
  game.act(0, game.id, 1, { t: "guard", on: true });
  game.act(1, game.id, 1, null);
  wait(500);
  assert.equal(corner(0).stats.thrown + corner(1).stats.thrown, 0);
  assert.equal(game.view(3).you?.role, "spectator");
  assert.equal(game.view(4).you?.role, "waiting");
  assert.equal(game.view(0).you, undefined);
  act(1, { t: "punch", kind: "jab", zone: "head", hand: "left" });
  assert.equal(corner(0).stats.thrown, 1);
  assert(isMove({ t: "lean", dir: -1 }) && !isMove({ t: "lean", dir: 2 }));
  assert(!isMove({ t: "guard", on: "ja" }) && !isMove([]));
  assert(isOptions(defaultOptions));
  assert(!isOptions({ ...defaultOptions, seconds: 30 }));
  assert(!isOptions({ ...defaultOptions, extra: 1 }));
});

test("Pause bei Offline verschiebt alle Fristen, Fortsetzung nach 3 s", (t) => {
  const { punch, corner, fight, wait, v, offline, game } = setup(t);
  fight();
  wait(1000);
  const left = v().endsAt! - v().now;
  game.act(2, game.id, 1, { t: "guard", on: true });
  punch(1, "upper"); // läuft beim Verbindungsabbruch
  wait(100);
  offline.add(2);
  wait(100);
  assert.equal(v().paused?.reason, "offline");
  assert.equal(v().paused?.seat, 2);
  assert.equal(corner(1).guard, false, "Deckung wird gelöst");
  wait(10000);
  assert.equal(v().endsAt! - v().now, left - 200);
  assert.equal(corner(1).hp, 100, "laufender Schlag abgebrochen");
  punch(1, "jab");
  assert.equal(corner(0).stats.thrown, 1, "Eingaben in der Pause zählen nicht");
  offline.delete(2);
  wait(1500);
  assert.equal(v().paused?.resumeIn, 2);
  wait(1600);
  assert.equal(v().paused, undefined);
  wait(500);
  assert.equal(v().endsAt! - v().now, left - 700);
  // Host offline: ebenfalls Pause, ohne Aufgabefrist.
  offline.add(0);
  wait(100);
  assert.equal(v().paused?.seat, 0);
  assert.equal(v().paused?.forfeitIn, undefined);
  offline.delete(0);
  // Host-Pause hält, bis der Host fortsetzt.
  game.command("pause");
  wait(5000);
  assert.equal(v().paused?.reason, "host");
  game.command("resume");
  wait(3100);
  assert.equal(v().paused, undefined);
});

test("Aufgabe nach 45 s offline, KI-Kampf wird nicht gewertet", (t) => {
  const a = setup(t);
  a.fight();
  a.offline.add(1);
  a.wait(44200);
  assert.equal(a.v().phase, "fight");
  assert.equal(a.v().paused?.forfeitIn, 1);
  a.wait(1000);
  assert.equal(a.v().phase, "result");
  assert.deepEqual(a.v().outcome, { winner: 1, method: "forfeit" });
  a.wait(5000);
  assert.equal(a.v().phase, "finished", "der Ausgang steht, kein Warten mehr");

  const b = setup(t, {}, [{ seat: 1, name: "Ada", character: 0 }]);
  assert.equal(b.v().mode, "ai");
  assert.equal(b.v().corners[1].seat, -1);
  b.act(1, { t: "ready" });
  b.wait(4000);
  b.offline.add(1);
  b.wait(60000);
  assert.equal(b.v().phase, "fight");
  assert(b.v().paused);
  b.game.command("forfeit");
  assert.equal(b.v().phase, "finished");
  assert.deepEqual(b.v().outcome, { method: "aborted" });
});

test("KI kämpft über dieselben Eingaben und bleibt in den Grenzen", (t) => {
  for (const ai of ["easy", "normal", "hard"] as const) {
    const { act, wait, v, corner } = setup(t, { ai, rounds: 1, seconds: 60 }, [
      { seat: 1, name: "Ada", character: 3 },
    ]);
    act(1, { t: "ready" });
    assert.equal(v().phase, "intro", "KI ist sofort bereit");
    wait(4000);
    wait(20000);
    assert(corner(1).stats.thrown > 5, ai + " schlägt");
    assert(corner(0).hp < 100, ai + " trifft");
    assert.equal(corner(1).name, "KI · " + { easy: "Leicht", normal: "Normal", hard: "Schwer" }[ai]);
    assert.equal(JSON.stringify(v()).includes("reaction"), false, "keine KI-Interna in der View");
  }
});
