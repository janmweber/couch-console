// Lampionjagd, Meilenstein 4: Ausfälle, Pause und Wiedereinstieg (Spec 2.9), späte Beitritte und die Abweisung
// veralteter oder ungültiger Eingaben. Host, Läufer und Fänger fallen in jeder Phase aus; die Runde friert ein und
// setzt nahtlos fort, ohne Zusatz-Frames und ohne dass der Läufer etwas verrät.
import test from "node:test";
import assert from "node:assert/strict";
import {
  briefTicks,
  grid,
  leap,
  opaque,
  resultTicks,
  returnShield,
  runnerOfflineTicks,
  staleTicks,
  star,
  tps,
  type HuntChaserView,
  type HuntHostView,
  type HuntRunnerView,
  type HuntView,
} from "../src/shared/hunt.ts";
import { Hunt, type HuntOptions } from "../src/server/hunt.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i % 8 }));

// Sitz 1 läuft, 2..n jagen, weitere schauen zu. Der Takt läuft nur, wenn der Test ihn aufruft.
function setup(n = 3, options: HuntOptions = {}, extra = 0) {
  const offline = new Set<number>();
  const all = people(n + extra);
  let frames = 0;
  const game = new Hunt(
    all.slice(0, n),
    () => frames++,
    (s) => !offline.has(s),
    { runner: 1, timer: false, rng: seeded(1), rotation: false, ...options },
    all.slice(n).map((p) => p.seat),
    () => all,
  );
  const s = {
    game,
    all,
    offline,
    frames: () => frames,
    host: (cmd: unknown) => game.command(0, game.id, game.round, cmd),
    run: (ticks: number) => {
      for (let i = 0; i < ticks; i++) game.step();
    },
    toChase() {
      s.host({ type: "begin" });
      s.run(briefTicks);
      assert.equal(game.phase, "chase");
    },
    tv: () => game.view(0) as HuntHostView,
    me: () => (game.view(game.runner) as HuntRunnerView).self!,
    pad: (seat: number) => game.view(seat) as HuntChaserView,
    chaser: (seat: number) => game.chasers.find((c) => c.seat === seat)!,
    stick: (seat: number, x: number, y: number) => game.stick(seat, game.id, game.round, x, y),
    jump: (seat: number) => game.command(seat, game.id, game.round, { type: "leap" }),
    shout: (seat: number) => game.command(seat, game.id, game.round, { type: "here" }),
  };
  return s;
}
type Game = ReturnType<typeof setup>;

// Fänger neben den Läufer stellen: Der Fang folgt im nächsten Takt, sobald der Fänger fangen darf.
function beside(s: Game, seat: number, dx = 0.3, dz = 0) {
  const me = s.me();
  Object.assign(s.chaser(seat), { x: me.x + dx, z: me.z + dz, yaw: Math.atan2(-dz, -dx) });
}
const digest = (g: Hunt, seats: number[]) => seats.map((seat) => JSON.stringify(g.view(seat)).replaceAll(g.id, "ID")).join("|");

// Läufer zur Mitte schicken (Weg über das Raster, wie in hunt.test.ts), damit er den Stern nimmt.
function walkToCentre(s: Game) {
  const solid = opaque(grid(s.game.arena), true);
  const key = (c: number, r: number) => r * 32 + c;
  const next = new Map<number, [number, number]>([[key(16, 11), [16, 11]]]);
  for (const queue = [[16, 11]]; queue.length; ) {
    const [c, r] = queue.shift()!;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [c + dc, r + dr];
      if (solid(n[0], n[1]) || next.has(key(n[0], n[1]))) continue;
      next.set(key(n[0], n[1]), [c, r]);
      queue.push(n);
    }
  }
  let [c, r] = [Math.floor(s.me().x), Math.floor(s.me().z)];
  for (let i = 0; i < 600 && s.game.star.state !== "held"; i++) {
    const p = s.me();
    let dx = c + 0.5 - p.x,
      dz = r + 0.5 - p.z;
    if (Math.hypot(dx, dz) < 0.25 && !(c === 16 && r === 11)) {
      [c, r] = next.get(key(c, r))!;
      dx = c + 0.5 - p.x;
      dz = r + 0.5 - p.z;
    }
    const d = Math.hypot(dx, dz) || 1;
    s.stick(s.game.runner, dx / d, dz / d);
    s.game.step();
  }
  s.stick(s.game.runner, 0, 0);
}
// Fänger aus dem Weg: in eine Ecke, in der sie den Läufer nicht berühren.
const park = (s: Game) => {
  const me = s.me();
  for (const h of s.game.chasers) Object.assign(h, { x: me.x < 16 ? 29.5 : 2.5, z: (me.z < 11 ? 17.5 : 1.5) + h.slot * 1.5, yaw: 0 });
};

// --- Host (TV) ------------------------------------------------------------------------------------------------------

test("Host offline: Vorsprung und Jagd frieren ein und laufen bei der Rückkehr nahtlos weiter (Payloads wie ohne Ausfall)", () => {
  const play = (drops: [number, number][]) => {
    const s = setup(3, { arena: "moor", rng: seeded(5) }, 1);
    const seen = new Map<number, string>();
    const freezes: string[] = [];
    const due = new Map(drops);
    let rest = 0;
    s.host({ type: "begin" });
    for (let i = 0; i < 6000 && s.game.tick < 700; i++) {
      const tick = s.game.tick;
      if (rest === 0 && due.has(tick)) {
        rest = due.get(tick)!;
        due.delete(tick);
        s.offline.add(0);
      }
      // Eingaben hängen nur vom Takt ab; sie werden bis zum nächsten Takt immer wieder gesendet.
      const r = seeded(tick * 131 + 7);
      for (const seat of [1, 2, 3]) {
        // Jeder Takt sendet den Stick neu (wie das Handy alle 100 ms); eine Pause setzt ihn zurück.
        const a = r.int(628) / 100;
        s.stick(seat, Math.cos(a), Math.sin(a));
        if (r.int(25) === 0) s.jump(seat);
        if (r.int(40) === 0) s.shout(seat);
      }
      s.game.step();
      if (rest > 0) {
        assert.equal(s.game.tick, tick, "in der Pause läuft kein Takt");
        assert.equal(s.tv().paused, "host");
        assert.equal(s.pad(2).paused, "host", "alle Rollen sehen die Pause");
        assert.equal(s.game.view(4).paused, "host");
        freezes.push(digest(s.game, [0, 1, 2]));
        if (--rest === 0) s.offline.delete(0);
        continue;
      }
      seen.set(s.game.tick, digest(s.game, [0, 1, 2, 3, 4]));
    }
    return { seen, freezes };
  };
  const calm = play([]);
  const broken = play([[60, 40], [200, 90], [250, 1]]);
  assert(calm.seen.size >= 280 && broken.seen.size === calm.seen.size, `${calm.seen.size} Takte`);
  for (const [tick, d] of calm.seen) {
    const other = broken.seen.get(tick)!;
    if (other === d) continue;
    const at = [...d].findIndex((c, i) => c !== other[i]);
    assert.fail(`Takt ${tick}: ${d.slice(Math.max(0, at - 120), at + 80)} <> ${other.slice(Math.max(0, at - 120), at + 80)}`);
  }
  // Während derselben Pause bleibt alles unverändert (nur die Pausen-Kennung kommt dazu).
  assert.equal(broken.freezes.length, 131);
  for (const [from, to] of [[1, 40], [41, 130]]) for (const f of broken.freezes.slice(from, to)) assert.equal(f, broken.freezes[from], "innerhalb einer Pause ändert sich nichts");
});

test("Host offline in der Auflösung: der Zähler bis zur Host-Wahl steht, danach läuft er weiter", () => {
  const s = setup(3);
  s.toChase();
  s.host({ type: "abort" });
  s.run(10);
  assert.equal(s.game.phase, "result");
  s.offline.add(0);
  s.run(400);
  assert.equal(s.tv().paused, "host");
  assert.equal(s.game.ready, false, "Der Fernseher fehlt, nichts läuft ab");
  s.offline.delete(0);
  s.run(resultTicks - 12);
  assert.equal(s.game.ready, false);
  s.run(3);
  assert.equal(s.game.ready, true);
  assert.equal(s.game.phase, "finished");
});

// --- Läufer ---------------------------------------------------------------------------------------------------------

test("Läufer offline: Pause mit Warteanzeige, Rückkehr nach 89 s setzt an derselben Stelle fort, nach 90 s endet die Runde", () => {
  for (const phase of ["brief", "chase"] as const) {
    const s = setup(3);
    if (phase === "brief") s.host({ type: "begin" });
    else s.toChase();
    s.run(30);
    s.stick(1, 1, 0);
    s.run(5);
    const before = { at: s.me(), left: s.game.left, tick: s.game.tick };
    s.offline.add(1);
    const frames = s.frames();
    s.run(runnerOfflineTicks - 1);
    assert.equal(s.tv().paused, "laeufer");
    assert.equal(s.tv().waited, 89);
    assert.equal(s.pad(2).paused, "laeufer", "auch die Fänger-Handys sehen die Pause");
    assert.equal(s.game.left, before.left);
    assert.equal(s.game.tick, before.tick);
    assert.deepEqual(s.me(), before.at);
    assert.equal(s.frames() - frames, 1 + 89 - 1 + 1, "Wechsel und Sekundenzähler, sonst nichts");
    // Ein Stick aus der Zeit vor der Pause treibt den Heimkehrer nicht weiter.
    s.offline.delete(1);
    s.run(10);
    assert.equal(s.tv().paused, undefined);
    assert.equal(s.game.tick, before.tick + 10);
    assert.deepEqual(s.me(), before.at, "ohne neuen Stick steht er");
    s.stick(1, 1, 0);
    s.run(4);
    assert(s.me().x > before.at.x);
    assert.equal(s.game.phase, phase);

    // 90 s ohne den Läufer: die Runde endet ohne Punkte, Weg und Rotation bleiben sauber.
    s.offline.add(1);
    s.run(runnerOfflineTicks - 1);
    assert.equal(s.game.phase, phase);
    assert.equal(s.tv().waited, 89);
    const before90 = s.frames();
    s.run(1);
    assert.equal(s.frames(), before90 + 1, "genau ein Frame für den Abbruch");
    assert.equal(s.game.phase, "result");
    assert.equal(s.tv().outcome, "aborted");
    assert.equal(s.tv().paused, undefined);
    assert(s.tv().members.every((m) => m.points === 0));
    assert(s.tv().reveal && s.tv().reveal!.length >= 1);
    assert.equal(s.tv().banner, undefined);
    assert.equal(s.tv().replay, undefined, "ohne Fang keine Zeitlupe");
    s.run(resultTicks + 2);
    assert.equal(s.game.phase, "finished");
  }
});

test("Läufer offline: „Weiter warten“ startet die 90 s neu, nur der Host darf, nur in der Läufer-Pause, ohne eigenen Frame", () => {
  const s = setup(3);
  s.toChase();
  const wait = (seat = 0) => s.game.command(seat, s.game.id, s.game.round, { type: "wait" });
  wait();
  s.offline.add(1);
  s.run(30 * tps);
  assert.equal(s.tv().waited, 30);
  const frames = s.frames();
  wait(2); // ein Fänger darf nicht
  wait(1);
  wait(5);
  assert.equal(s.tv().waited, 30);
  wait();
  assert.equal(s.frames(), frames, "der Befehl sendet nichts");
  s.run(1);
  assert.equal(s.frames(), frames + 1, "der nächste Takt zeigt den neuen Zähler");
  assert.equal(s.tv().waited, 0);
  wait(); // gleicher Stand: kein weiterer Frame nötig
  s.run(1);
  assert.equal(s.frames(), frames + 1);
  s.run(runnerOfflineTicks - 3);
  assert.equal(s.game.phase, "chase", "die Frist begann bei „Weiter warten“ von vorn");
  assert.equal(s.tv().waited, 89);
  s.run(2);
  assert.equal(s.tv().outcome, "aborted");
  // Außerhalb der Pause und bei offenem Host-Befehl bleibt „Weiter warten“ folgenlos.
  const t = setup(3);
  t.toChase();
  const left = t.game.left;
  wait.call(null);
  t.game.command(0, t.game.id, t.game.round, { type: "wait" });
  t.run(1);
  assert.equal(t.game.left, left - 1);
  assert.equal(t.tv().waited, undefined);
});

test("Läufer offline: der Host kann sofort abbrechen; der Läufer zählt in der Rotation als gelaufen, auch wenn er zurückkehrt", () => {
  const s = setup(4, { rotation: true });
  s.host({ type: "begin" });
  assert.equal(s.tv().setup.rotation, true);
  s.run(briefTicks);
  s.offline.add(1);
  s.run(runnerOfflineTicks + 5);
  assert.equal(s.tv().outcome, "aborted", "automatischer Abbruch nach der Frist");
  assert.equal(s.game.round, 1);
  s.run(resultTicks);
  assert.equal(s.game.ready, true);
  const next = s.tv().next!;
  assert.equal(next.round, 2);
  assert(next.runner !== 1 && !next.cast.includes(1), "wer fehlt, wird nicht eingeteilt");
  s.offline.delete(1);
  const again = s.tv().next!;
  assert.notEqual(again.runner, 1, "seine Runde ist bereits gezählt");
  s.host({ type: "next" });
  assert.equal(s.game.round, 2);
  assert.notEqual(s.game.runner, 1);
  // Runde 2 bricht der Host selbst ab, während der neue Läufer fehlt.
  s.run(40);
  s.offline.add(s.game.runner);
  s.run(25);
  assert.equal(s.tv().paused, "laeufer");
  s.host({ type: "abort" });
  s.run(2);
  assert.equal(s.tv().outcome, "aborted");
  assert.equal(s.tv().paused, undefined);
  s.offline.clear();
  s.run(resultTicks);
  s.host({ type: "next" });
  s.run(10);
  s.host({ type: "abort" });
  s.run(resultTicks + 2);
  s.host({ type: "next" });
  s.run(10);
  s.host({ type: "abort" });
  s.run(resultTicks + 2);
  assert.equal(s.game.phase, "finished", "jeder war einmal Läufer, die Serie ist zu Ende");
  assert(s.tv().board.every((b) => b.points === 0), "abgebrochene Runden geben keine Punkte");
  assert.deepEqual([...s.game.runners].sort(), [1, 2, 3, 4]);
});

test("Läufer-Handy fällt aus und kehrt zurück: Sterns-Boost, Sprung der Fänger und Uhr stehen in der Pause", () => {
  const s = setup(3, { seconds: 120, manual: true });
  s.toChase();
  s.run(120 * 10 - 5 * 20 - s.game.elapsed);
  park(s);
  walkToCentre(s);
  assert.equal(s.game.star.state, "held", "der Läufer hat den Stern");
  s.run(30);
  Object.assign(s.chaser(2), { x: 16.5, z: 5.5, yaw: 0 }); // freie Bahn nach Osten (Garten, Zeile 5)
  s.jump(2);
  s.run(2);
  assert.equal(s.chaser(2).pose, "leap");
  const held = { ...s.game.star };
  const banner = s.tv().banner;
  const left = s.game.left;
  const jump = { pose: s.chaser(2).pose, left: s.chaser(2).left, x: s.chaser(2).x };
  s.offline.add(1);
  s.run(200);
  assert.equal(s.tv().paused, "laeufer");
  assert.deepEqual({ ...s.game.star }, held, "der Boost läuft in der Pause nicht ab");
  assert.deepEqual(s.tv().banner, banner);
  assert.equal(s.game.left, left);
  assert.deepEqual({ pose: s.chaser(2).pose, left: s.chaser(2).left, x: s.chaser(2).x }, jump, "der Sprung hängt");
  s.offline.delete(1);
  s.run(1);
  assert.equal(s.game.star.left, held.left - 1);
  assert.equal(s.tv().events.filter((e) => e.kind === "sternende").length, 0);
  s.run(held.left - 1);
  assert.equal(s.game.star.state, "gone");
  assert.equal(s.tv().events.filter((e) => e.kind === "sternende").length, 1, "genau 6 s Wirkung, die Pause zählt nicht mit");
});

// --- Fänger ---------------------------------------------------------------------------------------------------------

test("Ein Fänger offline: Figur steht, fängt nicht, blockiert nicht, hat keine Meterzahl, trägt nichts zu „by“ bei", () => {
  const s = setup(3);
  s.toChase();
  s.run(10);
  const frozen = { x: s.chaser(3).x, z: s.chaser(3).z, yaw: s.chaser(3).yaw };
  s.stick(3, 0, -1);
  s.offline.add(3);
  beside(s, 3, 0.3, 0);
  Object.assign(s.chaser(2), { x: s.me().x + 8, z: s.me().z, yaw: 0 });
  s.run(60);
  assert.equal(s.tv().phase, "chase", "ein Fänger auf dem Läufer fängt nicht, wenn er getrennt ist");
  assert.equal(s.tv().chasers.find((c) => c.seat === 3)!.online, false);
  assert.equal(s.tv().chasers.find((c) => c.seat === 3)!.speed, 0);
  assert.equal(s.pad(3).self.meters, undefined);
  assert.equal(s.tv().meters!.find((m) => m.seat === 3), undefined);
  assert.equal(s.tv().runner?.by.includes(3) ?? false, false);
  assert.notDeepEqual(frozen, { x: s.chaser(3).x, z: s.chaser(3).z, yaw: s.chaser(3).yaw }, "wurde vom Test neben den Läufer gestellt");
  // Er blockiert niemanden: Ein Mitspieler läuft durch ihn hindurch.
  Object.assign(s.chaser(3), { x: 16.5, z: 5.5 });
  const at = { x: s.chaser(3).x, z: s.chaser(3).z };
  Object.assign(s.chaser(2), { x: at.x - 1, z: at.z, yaw: 0 });
  s.stick(2, 0, -1);
  s.run(16);
  assert(s.chaser(2).x > at.x + 0.3, "Mitspieler läuft hindurch");
  // Der Rundenschluss hängt nicht an ihm: Zeit läuft ab, der Läufer entkommt.
  park(s);
  s.stick(2, 0, 0);
  s.game.left = 3;
  s.run(3);
  assert.equal(s.tv().outcome, "entkommen");
});

test("Ein Fänger offline: Der andere fängt weiter, nur der Online-Fänger erhält die Teampunkte", () => {
  const s = setup(4);
  s.toChase();
  s.offline.add(4);
  beside(s, 2, 0.3, 0);
  Object.assign(s.chaser(3), { x: s.me().x + 0.2, z: s.me().z + 0.2 });
  s.run(1);
  assert.equal(s.tv().outcome, "gefangen");
  const points = Object.fromEntries(s.tv().members.map((m) => [m.seat, m.points]));
  assert.equal(points[4], 0, "wer fehlt, bekommt nichts");
  assert(points[2] >= 3 && points[3] >= 3);
});

test("Fänger-Rückkehr: gleiche Stelle, 1 s ohne Fangwirkung, Sprung in der Luft endet in der Erholung", () => {
  const s = setup(3);
  s.toChase();
  park(s);
  Object.assign(s.chaser(2), { x: 14.5, z: 5.5, yaw: 0 }); // freie Bahn nach Osten (Garten, Zeile 5)
  s.jump(2);
  s.run(4);
  assert.equal(s.chaser(2).pose, "leap");
  assert(s.chaser(2).left > 0 && s.chaser(2).left < leap.ticks);
  s.offline.add(2);
  s.run(1);
  const at = { x: s.chaser(2).x, z: s.chaser(2).z, pose: s.chaser(2).pose, left: s.chaser(2).left };
  assert.equal(at.pose, "recover", "niemand schwebt eingefroren");
  assert.equal(at.left, leap.recover);
  assert.equal(s.tv().events.filter((e) => e.kind === "fehlsprung").length, 0);
  s.run(100);
  assert.deepEqual({ x: s.chaser(2).x, z: s.chaser(2).z, pose: s.chaser(2).pose, left: s.chaser(2).left }, at, "steht still");
  assert.equal(s.pad(2).self.online, false);
  s.offline.delete(2);
  beside(s, 2, 0.1, 0);
  s.chaser(2).pose = "run";
  s.run(returnShield - 1);
  assert.equal(s.tv().phase, "chase", "Rückkehrer fängt nicht sofort");
  s.run(2);
  assert.equal(s.tv().outcome, "gefangen");
});

test("Alle Fänger offline: Team-Pause (auch bei einem Fänger), Abbruch durch den Host, Rückkehr mit 1 s Schonfrist", () => {
  for (const n of [2, 3, 5]) {
    for (const phase of ["brief", "chase"] as const) {
      const s = setup(n);
      if (phase === "brief") s.host({ type: "begin" });
      else s.toChase();
      s.run(20);
      const frozen = { tick: s.game.tick, left: s.game.left, me: s.me() };
      const frames = s.frames();
      for (const h of s.game.chasers) s.offline.add(h.seat);
      s.run(60);
      assert.equal(s.tv().paused, "team", `n=${n} ${phase}`);
      assert.equal(s.pad(2).paused, "team");
      assert.equal(s.game.view(1).paused, "team");
      assert.equal(s.game.tick, frozen.tick);
      assert.equal(s.game.left, frozen.left);
      assert.equal(s.tv().waited, undefined, "keine Frist: Die Wartezeit zählt nur für den Läufer");
      assert.equal(s.frames() - frames, 1, "nur der Wechsel");
      // Läufer-Eingaben und Kommandos verpuffen.
      s.stick(1, 1, 0);
      s.jump(2);
      s.run(5);
      assert.deepEqual(s.me(), frozen.me);
      // Ein Fänger kehrt zurück: weiter, ohne dass jemand schon fangen darf.
      const back = s.game.chasers[0].seat;
      s.offline.delete(back);
      beside(s, back, 0.2, 0);
      s.run(1);
      assert.equal(s.tv().paused, undefined);
      s.run(returnShield - 2);
      assert.equal(s.tv().phase, phase, "in der Schonfrist wird niemand gefangen");
      if (phase === "chase") {
        s.run(3);
        assert.equal(s.tv().outcome, "gefangen");
      }
      // Dasselbe mit Abbruch.
      const t = setup(n);
      if (phase === "brief") t.host({ type: "begin" });
      else t.toChase();
      for (const h of t.game.chasers) t.offline.add(h.seat);
      t.run(5);
      assert.equal(t.tv().paused, "team");
      t.host({ type: "abort" });
      t.run(1);
      assert.equal(t.tv().outcome, "aborted");
      assert.equal(t.tv().paused, undefined);
      assert(t.tv().members.every((m) => m.points === 0));
    }
  }
});

test("Pausen haben eine Rangfolge: Host vor Läufer vor Team; nur die Läufer-Pause läuft in die Frist", () => {
  const s = setup(3);
  s.toChase();
  for (const seat of [1, 2, 3]) s.offline.add(seat);
  s.run(10);
  assert.equal(s.tv().paused, "laeufer");
  s.offline.add(0);
  s.run(3);
  assert.equal(s.tv().paused, "host");
  assert.equal(s.tv().waited, undefined, "ohne Fernseher zählt keine Frist");
  s.offline.delete(0);
  s.offline.delete(1);
  s.run(2);
  assert.equal(s.tv().paused, "team");
  s.offline.delete(2);
  s.run(1);
  assert.equal(s.tv().paused, undefined);
});

// --- Auflösung ------------------------------------------------------------------------------------------------------

test("Reconnect in der Fang-Auflösung: jeder bekommt sofort die volle Ansicht, die Auflösung läuft unbeirrt weiter", () => {
  const s = setup(3, {}, 1);
  s.toChase();
  beside(s, 2, 0.2, 0);
  s.run(1);
  assert.equal(s.tv().outcome, "gefangen");
  s.offline.add(1);
  s.offline.add(3);
  s.offline.add(4);
  s.run(40);
  assert.equal(s.tv().paused, undefined, "nur ein fehlender Fernseher hält die Auflösung an");
  s.offline.clear();
  const tv = s.tv();
  assert.equal(tv.phase, "result");
  assert(tv.replay && tv.reveal && tv.reveal.length > 1, "Zeitlupe und Weg für den Fernseher");
  assert.equal(tv.caught, 2);
  const runner = s.game.view(1) as HuntRunnerView;
  assert(runner.reveal && !("replay" in runner));
  assert(!("reveal" in s.pad(2)) && !("replay" in s.pad(2)) && s.pad(2).outcome === "gefangen");
  assert.equal(s.game.view(4).role, "watch");
  assert(!("replay" in s.game.view(4)));
  s.run(resultTicks - 41);
  assert.equal(s.game.ready, false);
  s.run(2);
  assert.equal(s.game.ready, true, "genau 9 s, egal wer zwischendurch fehlte");
});

test("Fang im selben Takt wie ein Verbindungsverlust: Wer getrennt ist, fängt nicht und bekommt nichts", () => {
  const s = setup(3);
  s.toChase();
  beside(s, 2, 0.2, 0);
  Object.assign(s.chaser(3), { x: s.me().x + 0.3, z: s.me().z });
  s.offline.add(2);
  s.run(1);
  assert.equal(s.tv().outcome, "gefangen");
  assert.equal(s.tv().caught, 3);
  const points = Object.fromEntries(s.tv().members.map((m) => [m.seat, m.points]));
  assert.equal(points[2], 0);
  assert.equal(points[3], 5);

  // Fällt dagegen der Läufer in diesem Takt aus, gibt es keinen Fang: Die Runde friert ein.
  const t = setup(3);
  t.toChase();
  beside(t, 2, 0.2, 0);
  t.offline.add(1);
  t.run(1);
  assert.equal(t.tv().paused, "laeufer");
  assert.equal(t.tv().outcome, undefined);
});

// --- Spätes Beitreten und Zuschauer ----------------------------------------------------------------------------------

test("Später Beitritt: Zuschauer in jeder Phase, ohne Läuferwissen, ohne Einfluss auf die Runde, mit Platz in der Serie", () => {
  const s = setup(4, { rotation: true });
  const seats = () => s.game.pool.size;
  assert.equal(s.tv().rounds, 4);
  s.host({ type: "begin" });
  const late: number[] = [];
  const join = (seat: number) => {
    s.all.push({ seat, name: "Spät" + seat, character: 2 });
    late.push(seat);
    s.game.sync();
  };
  for (const [ticks, seat] of [[20, 5], [briefTicks - 20, 6]] as const) {
    s.run(ticks);
    join(seat);
    const v = s.game.view(seat) as HuntView;
    assert.equal(v.role, "watch");
    assert(!("runner" in v) && !("meters" in v) && !("self" in v));
    assert.deepEqual(s.tv().watchers, late);
    assert.equal(s.game.members.length, 4, "die Besetzung bleibt");
  }
  s.run(30);
  assert.equal(s.tv().phase, "chase");
  const before = digest(s.game, [0, 1, 2, 3, 4]);
  // Zuschauer steuern nichts: weder Stick noch Befehle, weder Fang noch Ruf noch Abbruch.
  for (const seat of late) {
    s.stick(seat, 1, 0);
    for (const type of ["leap", "here", "abort", "wait", "begin", "next", "end"]) s.game.command(seat, s.game.id, s.game.round, { type });
  }
  assert.equal(digest(s.game, [0, 1, 2, 3, 4]), before);
  s.run(100);
  assert.equal(s.tv().phase, "chase");
  assert.equal(s.tv().chasers.length, 3);
  assert(late.every((seat) => (s.game.view(seat) as HuntView).role === "watch"));
  assert.equal(s.tv().rounds, 6, "beide gehören zur Serie");
  assert.equal(seats(), 6);
  // Auflösung und Vorschau: Wer hinzukam, rückt nach der Wartezeit nach.
  s.host({ type: "abort" });
  s.run(resultTicks + 2);
  const next = s.tv().next!;
  assert([5, 6].includes(next.runner), "wartende Zuschauer zuerst");
  for (const seat of late) assert.equal((s.game.view(seat) as HuntView).next?.round, 2);
  // Auch im Endstand und Revanche-Fall: kein Absturz, Rolle bleibt „watch“.
  s.host({ type: "end" });
  s.all.push({ seat: 7, name: "Ganz spät", character: 1 });
  s.game.sync();
  assert.equal(s.game.view(7).role, "watch");
  assert.equal(s.game.phase, "finished");
});

test("Beitritt im Setup: freier Platz in der Besetzung, bei fünf Spielern ein Zuschauer", () => {
  const s = setup(3);
  s.all.push({ seat: 4, name: "A", character: 1 }, { seat: 5, name: "B", character: 2 }, { seat: 6, name: "C", character: 3 });
  s.game.sync();
  assert.equal(s.game.members.length, 5);
  assert.deepEqual(s.tv().watchers, [6]);
  assert.equal(s.game.view(6).role, "watch");
});

// --- Veraltete und ungültige Eingaben --------------------------------------------------------------------------------

test("Veraltete oder ungültige Eingaben ändern nichts: gleiche Payloads wie ohne den Müll, in allen Phasen", () => {
  const run = (junk: boolean) => {
    const s = setup(4, { rotation: true, rng: seeded(9) }, 1);
    const out: string[] = [];
    const seats = [0, 1, 2, 3, 4, 5];
    const junkOnce = () => {
      const g = s.game;
      for (const seat of [0, 1, 2, 3, 4, 5, 6, 99, -1, 1.5]) {
        for (const cmd of [
          null, undefined, 5, "leap", [], {}, { type: 5 }, { type: "unbekannt" }, { type: "runner", seat: "2" },
          { type: "arena", arena: "wald" }, { type: "seconds", seconds: 90 }, { type: "rotation", on: "ja" }, { type: "watch", seat: 1.5, on: true },
        ])
          g.command(seat, g.id, g.round, cmd);
        g.command(seat, "falsch", g.round, { type: "leap" });
        g.command(seat, g.id, g.round - 1, { type: "here" });
        g.command(seat, g.id, g.round + 1, { type: "abort" });
        g.command(seat, g.id, String(g.round), { type: "abort" });
        for (const [x, y] of [[NaN, 0], [0, Infinity], ["1", 0], [null, 1], [0.8, 0.8], [2, 0], [-1.002, 0], [{}, []]] as [unknown, unknown][])
          g.stick(seat, g.id, g.round, x, y);
        g.stick(seat, "falsch", g.round, 1, 0);
        g.stick(seat, g.id, g.round + 1, 1, 0);
        g.stick(seat, g.id, g.round - 1, 1, 0);
      }
      // Nur Fänger dürfen springen und rufen, nur der Host darf abbrechen.
      g.command(1, g.id, g.round, { type: "leap" });
      g.command(1, g.id, g.round, { type: "here" });
      g.command(2, g.id, g.round, { type: "abort" });
      g.command(3, g.id, g.round, { type: "wait" });
    };
    s.host({ type: "begin" });
    for (let i = 0; i < 700; i++) {
      const r = seeded(i * 17 + 3);
      if (junk) junkOnce();
      for (const seat of [1, 2, 3, 4]) {
        if (r.int(3) > 0) s.stick(seat, Math.cos(r.int(628) / 100), Math.sin(r.int(628) / 100));
        if (r.int(30) === 0 && seat !== 1) s.jump(seat);
        if (r.int(50) === 0 && seat !== 1) s.shout(seat);
      }
      if (junk) junkOnce();
      s.game.step();
      out.push(digest(s.game, seats));
    }
    return out;
  };
  const [dirty, clean] = [run(true), run(false)];
  for (let i = 0; i < clean.length; i++) {
    if (dirty[i] === clean[i]) continue;
    const a = dirty[i].split("|"),
      b = clean[i].split("|");
    const seat = a.findIndex((x, k) => x !== b[k]);
    assert.fail(`Takt ${i}, Sitz ${seat}: \n${a[seat]}\n${b[seat]}`);
  }
});

test("Stick-Staleness: ohne neuen Stick steht jede Figur nach 8 Takten, auch nach Pause und Rückkehr", () => {
  const s = setup(3);
  s.toChase();
  s.stick(1, 1, 0);
  s.stick(2, 0, -1);
  const moving: number[] = [];
  let last = { r: s.me().x, c: s.chaser(2).x };
  for (let i = 0; i < 20; i++) {
    s.game.step();
    const now = { r: s.me().x, c: s.chaser(2).x };
    moving.push((now.r !== last.r ? 1 : 0) + (now.c !== last.c ? 2 : 0));
    last = now;
  }
  // Läufer und Fänger bewegen sich höchstens staleTicks Takte lang (der Läufer steht an einer Wand eventuell früher).
  assert(moving.slice(staleTicks + 1).every((m) => m === 0), moving.join());
  assert(moving.slice(0, 3).some((m) => m > 0));
  // Ein Stick vor der Pause gilt danach nicht mehr.
  s.stick(1, 1, 0);
  s.stick(2, 0, -1);
  s.offline.add(0);
  s.run(3);
  s.offline.delete(0);
  const at = { me: s.me(), chaser: { ...s.chaser(2) } };
  s.run(5);
  assert.deepEqual(s.me(), at.me);
  assert.equal(s.chaser(2).x, at.chaser.x);
  assert.equal(s.chaser(2).z, at.chaser.z);
});

test("Eingaben aus der Vorrunde oder fremder Runde gelten nicht: Rundenzähler und Spiel-ID sind Teil jedes Befehls", () => {
  const s = setup(3, { rotation: true });
  s.host({ type: "begin" });
  s.host({ type: "abort" });
  s.run(resultTicks + 2);
  const old = s.game.round;
  s.host({ type: "next" });
  assert.equal(s.game.round, old + 1);
  s.game.command(0, s.game.id, old, { type: "abort" }); // veralteter Abbruch der Vorrunde
  s.game.stick(2, s.game.id, old, 1, 0);
  s.run(10);
  assert.equal(s.game.phase, "brief", "der Abbruch der letzten Runde trifft die neue nicht");
  const other = setup(3);
  other.host({ type: "begin" });
  s.game.command(0, other.game.id, s.game.round, { type: "abort" }); // andere Partie
  s.run(1);
  assert.equal(s.game.phase, "brief");
  s.stick(1, -1, 0);
  other.run(1);
});

test("Reconnect mitten in der Runde ändert nichts am Läufer: dieselben Frames wie ohne Ausfall eines Fängers (außer dessen Anzeige)", () => {
  const play = (blip: boolean) => {
    const s = setup(3, { rng: seeded(4), arena: "hafen" });
    s.host({ type: "begin" });
    const out: string[] = [];
    for (let i = 0; i < 500; i++) {
      const r = seeded(i * 7 + 1);
      s.stick(1, Math.cos(r.int(628) / 100), Math.sin(r.int(628) / 100));
      s.stick(2, 0, -1);
      if (blip) s.offline[i >= 250 && i < 300 ? "add" : "delete"](3);
      s.game.step();
      // Alles über den Läufer (Sicht, by) hängt nur von den Online-Fängern ab, Läuferbewegung gar nicht vom Fänger 3.
      out.push(JSON.stringify((s.game.view(1) as HuntRunnerView).self));
    }
    return out;
  };
  assert.deepEqual(play(true), play(false), "der Läufer bewegt sich gleich, ob Fänger 3 fehlt oder nicht");
});

test("Die Läuferfrist hat Ticks, keine Uhr: 90 s sind 1800 Takte und stehen in der Spec", () => {
  assert.equal(runnerOfflineTicks, 1800);
  assert.equal(star.ticks, 120);
});
