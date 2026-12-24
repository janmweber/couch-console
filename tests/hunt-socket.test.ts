// Lampionjagd über Socket.IO: Rechte, Rollen, Reconnect, Zuschauer ab sechs Personen, Dauertakt und Aufräumen.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import type { HuntChaserView, HuntHostView, HuntRunnerView, HuntWatchView } from "../src/shared/hunt.ts";
import type { Action, ClientEvents, Reply, ServerEvents, View } from "../src/shared/protocol.ts";
import * as proof from "./hunt-proof.ts";

async function room(t: import("node:test").TestContext) {
  const server = createServer();
  const lobby = attachLobby(server, "http://localhost");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const { port } = address;
  const clients: Socket<ServerEvents, ClientEvents>[] = [];
  const frames: { who: string; view: View; at: number }[] = [];
  t.after(async () => {
    for (const socket of clients) socket.disconnect();
    await lobby.close();
  });
  async function enter(action: Action, who: string) {
    const socket: Socket<ServerEvents, ClientEvents> = io("http://127.0.0.1:" + port, {
      forceNew: true,
      reconnection: false,
    });
    clients.push(socket);
    let latest: View | undefined;
    socket.on("view", (view) => {
      latest = view;
      frames.push({ who, view, at: performance.now() });
    });
    const result: Reply = await socket.timeout(1500).emitWithAck("enter", action);
    if ("error" in result) throw Error(result.error);
    return { socket, token: result.token, view: () => latest ?? result.view };
  }
  return { enter, frames };
}

test("Lampionjagd über Socket.IO: Setup, Vorsprung, Jagd, Reconnect und geheime Position", { timeout: 25000 }, async (t) => {
  const { enter, frames } = await room(t);
  const host = await enter({ type: "create" }, "host");
  const code = host.view().code;
  const ps: Awaited<ReturnType<typeof enter>>[] = [];
  for (let i = 0; i < 3; i++) ps.push(await enter({ type: "join", code, name: "P" + (i + 1) }, "p" + (i + 1)));
  host.socket.emit("start", null, "hunt");
  await t.waitFor(() => assert.equal(ps[0].view().hunt?.phase, "setup"));
  const game = () => host.view().hunt as HuntHostView;
  const id = game().id;
  assert.equal(game().role, "host");
  assert.equal(game().seconds, 150);
  // Spieler dürfen nichts einstellen; derselbe geordnete Transport bestätigt, dass die Befehle verarbeitet sind.
  ps[0].socket.emit("hunt", id, 1, { type: "runner", seat: 3 });
  ps[0].socket.emit("hunt", id, 1, { type: "begin" });
  await ps[0].socket.timeout(1000).emitWithAck("enter", { type: "create" });
  assert.equal(game().phase, "setup");
  assert.equal(game().setup.runner, 1);
  host.socket.emit("hunt", id, 1, { type: "runner", seat: 2 });
  host.socket.emit("hunt", id, 1, { type: "seconds", seconds: 120 });
  host.socket.emit("hunt", id, 1, { type: "begin" });
  await t.waitFor(() => assert.equal(game().phase, "brief"));
  assert.deepEqual(ps.map((p) => p.view().hunt?.role), ["chaser", "runner", "chaser"]);
  const late = await enter({ type: "join", code, name: "Spät" }, "late");
  assert.equal(late.view().hunt?.role, "watch");
  // Während der Runde startet niemand etwas anderes.
  host.socket.emit("start", id, "lobby");
  host.socket.emit("start", id, "duel");
  // Reconnect des Läufers liefert sofort seine volle Ansicht samt eigener Position.
  const runner = await enter({ type: "resume", token: ps[1].token }, "p2");
  const self = () => (runner.view().hunt as HuntRunnerView).self!;
  assert.equal(runner.view().hunt?.role, "runner");
  const from = self();
  const push = setInterval(() => {
    runner.socket.volatile.emit("huntStick", id, 1, from.x < 16 ? 1 : -1, 0);
    ps[0].socket.volatile.emit("huntStick", id, 1, 0, -1);
    // Niemand steuert für andere, der Host gar nicht.
    host.socket.emit("huntStick", id, 1, 0, 1);
  }, 100);
  t.after(() => clearInterval(push));
  await t.waitFor(() => assert(Math.abs(self().x - from.x) > 3), { timeout: 4000, interval: 50 });
  await t.waitFor(() => assert.equal(game().phase, "chase"), { timeout: 10000, interval: 50 });
  const chaser = () => game().chasers.find((c) => c.seat === 1)!;
  const start = chaser();
  await t.waitFor(() => assert(Math.hypot(chaser().x - start.x, chaser().z - start.z) > 1.5), { timeout: 3000, interval: 50 });
  clearInterval(push);
  ps[0].socket.emit("hunt", id, 1, { type: "leap" });
  await t.waitFor(() => assert.notEqual((ps[0].view().hunt as HuntChaserView).self.pose, "run"), { timeout: 1500, interval: 20 });
  // Genau ein Frame je Takt, auch mit Eingaben.
  const ticks = frames
    .filter((f) => f.who === "host" && f.view.hunt?.phase === "chase")
    .map((f) => f.view.hunt!.tick);
  for (let i = 1; i < ticks.length; i++) assert.equal(ticks[i], ticks[i - 1] + 1);
  // Läufer getrennt: Pause mit Abbruch durch den Host.
  runner.socket.disconnect();
  await t.waitFor(() => assert.equal(game().paused, "laeufer"));
  ps[0].socket.emit("hunt", id, 1, { type: "abort" });
  host.socket.emit("hunt", id, 1, { type: "abort" });
  await t.waitFor(() => assert.equal(game().outcome, "aborted"));
  // Zero-Leak in allen aufgezeichneten Frames.
  let checked = 0;
  for (const { who, view } of frames) {
    const v = view.hunt;
    if (!v || v.role === "runner") continue;
    checked++;
    assert(v.role === "chaser" || !("self" in v), who);
    if (v.role === "chaser") {
      assert(!("x" in v.self) && !("chasers" in v) && !("events" in v), who);
      assert(!("reveal" in v), who);
      continue;
    }
    if (v.phase === "brief") assert(!("runner" in v) && !("meters" in v), who);
    if (v.role === "watch") assert(!("runner" in v) && !("meters" in v), who);
    if (v.phase === "brief" || v.phase === "chase") assert(!("reveal" in v), who);
  }
  assert(checked > 300, "geprüfte Frames: " + checked);
});

test("Lampionjagd: ab sechs Personen spielen fünf, Rückkehr aus dem Setup, Einstellungen überdauern nur die Revanche", { timeout: 8000 }, async (t) => {
  const { enter } = await room(t);
  const host = await enter({ type: "create" }, "host");
  const code = host.view().code;
  const ps: Awaited<ReturnType<typeof enter>>[] = [];
  for (let i = 0; i < 6; i++) ps.push(await enter({ type: "join", code, name: "P" + (i + 1) }, "p" + (i + 1)));
  host.socket.emit("start", null, "hunt");
  await t.waitFor(() => assert.equal((host.view().hunt as HuntHostView | undefined)?.members.length, 5));
  const first = host.view().hunt as HuntHostView;
  assert.deepEqual(first.watchers, [6]);
  assert.equal(ps[5].view().hunt?.role, "watch");
  // Aus dem Setup zurück zur Auswahl, dann direkt in ein anderes Spiel: Das alte ist weg.
  host.socket.emit("start", first.id, "lobby");
  await t.waitFor(() => assert.equal(host.view().hunt, undefined));
  host.socket.emit("start", null, "hunt");
  await t.waitFor(() => assert(host.view().hunt));
  assert.notEqual(host.view().hunt!.id, first.id);
  host.socket.emit("hunt", host.view().hunt!.id, 1, { type: "seconds", seconds: 120 });
  ps[0].socket.emit("hunt", host.view().hunt!.id, 1, { type: "runner", seat: 4 }); // nur der Host darf einstellen
  host.socket.emit("hunt", host.view().hunt!.id, 1, { type: "hints", on: false });
  // Revanche aus dem Setup heraus: nächster Läufer nach Sitz, Dauer bleibt.
  host.socket.emit("start", host.view().hunt!.id, "hunt");
  await t.waitFor(() => assert.equal((host.view().hunt as HuntHostView).setup.runner, 2));
  assert.equal((host.view().hunt as HuntHostView).setup.seconds, 120);
  assert.equal((host.view().hunt as HuntHostView).setup.hints, false);
  host.socket.emit("start", host.view().hunt!.id, "ghost-mansion");
  await t.waitFor(() => assert(host.view().mansion));
  assert.equal(host.view().hunt, undefined);
});

test("Lampionjagd: Standard ist eine Runde auch mit Zuschauern, Arena und Rotation überdauern die Revanche", { timeout: 8000 }, async (t) => {
  const { enter } = await room(t);
  const host = await enter({ type: "create" }, "host");
  const code = host.view().code;
  const ps: Awaited<ReturnType<typeof enter>>[] = [];
  for (let i = 0; i < 6; i++) ps.push(await enter({ type: "join", code, name: "P" + (i + 1) }, "p" + (i + 1)));
  host.socket.emit("start", null, "hunt");
  const game = () => host.view().hunt as HuntHostView;
  await t.waitFor(() => assert.equal(game()?.members.length, 5));
  assert.equal(game().setup.rotation, false);
  assert.equal(game().setup.seconds, 150);
  assert.equal(game().rounds, 1);
  // Rotation an: kürzere Runden, sechs Runden in der Serie.
  host.socket.emit("hunt", game().id, 1, { type: "rotation", on: true });
  await t.waitFor(() => assert.equal(game().setup.rotation, true));
  assert.equal(game().setup.seconds, 120);
  assert.equal(game().rounds, 6);
  assert.equal(game().arena, "garten");
  // Nur der Host wählt Arena und Rotation; eine unbekannte Arena wird ignoriert.
  ps[0].socket.emit("hunt", game().id, 1, { type: "arena", arena: "hafen" });
  host.socket.emit("hunt", game().id, 1, { type: "arena", arena: "wald" } as never);
  host.socket.emit("hunt", game().id, 1, { type: "arena", arena: "hafen" });
  await t.waitFor(() => assert.equal(game().arena, "hafen"));
  host.socket.emit("hunt", game().id, 1, { type: "rotation", on: false });
  await t.waitFor(() => assert.equal(game().setup.rotation, false));
  assert.equal(game().rounds, 1);
  assert.equal(game().setup.seconds, 150, "ohne Rotation gilt wieder die lange Standarddauer, solange nichts von Hand gewählt ist");
  // Revanche aus dem Setup: Arena und Rotation bleiben, die Karte gehört weiter dem Hafen.
  const before = game().id;
  host.socket.emit("start", before, "hunt");
  await t.waitFor(() => assert.notEqual(game().id, before));
  assert.equal(game().arena, "hafen");
  assert.equal(game().setup.rotation, false);
  // Zuschauer und Spieler sehen die Arena ohne weitere Angaben; die Vorschau gibt es erst nach einer Runde.
  assert.equal(ps[5].view().hunt?.role, "watch");
  assert.equal(ps[5].view().hunt?.arena, "hafen");
  assert.equal(game().next, undefined);
});

// Meilenstein 4: Ausfälle und Wiedereinstieg über echte Sockets, alle aufgezeichneten Frames durch die Whitelist- und
// Leak-Prüfung (tests/hunt-proof.ts), dazu der 20-Hz-Takt trotz Eingabeflut.
test("Lampionjagd über Socket.IO: Host, Läufer und Fänger fallen aus, späte Zuschauer, Takt und Zero-Leak in jedem Frame", { timeout: 60000 }, async (t) => {
  const { enter, frames } = await room(t);
  let tv = await enter({ type: "create" }, "host");
  const code = tv.view().code;
  const ps: Awaited<ReturnType<typeof enter>>[] = [];
  for (let i = 0; i < 3; i++) ps.push(await enter({ type: "join", code, name: "P" + (i + 1) }, "p" + (i + 1)));
  tv.socket.emit("start", null, "hunt");
  await t.waitFor(() => assert.equal(ps[0].view().hunt?.phase, "setup"));
  const game = () => tv.view().hunt as HuntHostView;
  const id = game().id;
  // Verbindungswechsel senden einen Frame an alle (wie jeder Beitritt); nur sie dürfen einen Takt doppelt zeigen.
  const marks: number[] = [];
  const mark = () => marks.push(performance.now());
  tv.socket.emit("hunt", id, 1, { type: "arena", arena: "moor" });
  tv.socket.emit("hunt", id, 1, { type: "runner", seat: 2 });
  tv.socket.emit("hunt", id, 1, { type: "begin" });
  await t.waitFor(() => assert.equal(game().phase, "brief"));
  assert.equal(game().arena, "moor");
  // Alle drei Handys steuern ununterbrochen, auch mit Müll dazwischen: Sticks im 8-ms-Takt, Sprünge, Rufe.
  const runner = () => ps[1];
  const me = () => (runner().view().hunt as HuntRunnerView).self;
  const push = setInterval(() => {
    const x = me()?.x ?? 0;
    runner().socket.volatile.emit("huntStick", id, 1, x < 16 ? 1 : -1, 0);
    for (const c of [ps[0], ps[2]]) {
      c.socket.volatile.emit("huntStick", id, 1, 0.3, -1);
      c.socket.volatile.emit("huntStick", id, 1, 9, 9);
    }
    runner().socket.emit("hunt", id, 1, { type: "leap" });
    tv.socket.emit("huntStick", id, 1, 1, 0);
  }, 8);
  const shout = setInterval(() => {
    for (const c of [ps[0], ps[2]]) c.socket.emit("hunt", id, 1, { type: Math.random() < 0.5 ? "leap" : "here" });
  }, 400);
  t.after(() => {
    clearInterval(push);
    clearInterval(shout);
  });
  // Fernseher offline schon im Vorsprung: Pause, nichts läuft, nach der Rückkehr geht es genau dort weiter.
  await t.waitFor(() => assert(game().seconds <= 6), { timeout: 4000, interval: 50 });
  const parked = frames.filter((f) => f.who === "p1").at(-1)!.view.hunt!;
  mark();
  tv.socket.disconnect();
  await t.waitFor(() => assert.equal(ps[0].view().hunt?.paused, "host"), { timeout: 2000, interval: 25 });
  const frozen = ps[0].view().hunt!.tick;
  await new Promise((done) => setTimeout(done, 400));
  assert.equal(ps[0].view().hunt!.tick, frozen, "ohne Fernseher läuft kein Takt");
  assert.equal(ps[1].view().hunt?.paused, "host", "auch der Läufer sieht die Pause");
  assert(ps[0].view().hunt!.tick >= parked.tick);
  mark();
  tv = await enter({ type: "resume", token: tv.token }, "host2");
  mark();
  assert.equal(game().role, "host", "der Wiedereinsteiger bekommt sofort die volle Ansicht");
  assert.equal(game().id, id);
  await t.waitFor(() => assert.equal(game().paused, undefined), { timeout: 2000, interval: 25 });
  await t.waitFor(() => assert.equal(game().phase, "chase"), { timeout: 10000, interval: 50 });
  await t.waitFor(() => assert(game().tick > 200), { timeout: 3000, interval: 50 });

  // Ein Fänger fällt aus: die Jagd läuft weiter, seine Figur steht grau, nach der Rückkehr ist er wieder online.
  mark();
  ps[2].socket.disconnect();
  await t.waitFor(() => assert.equal(game().chasers.find((c) => c.seat === 3)!.online, false), { timeout: 2000, interval: 25 });
  const standing = game().chasers.find((c) => c.seat === 3)!;
  const before = game().tick;
  await new Promise((done) => setTimeout(done, 500));
  assert(game().tick > before + 5 && !game().paused, "die Runde läuft ohne ihn weiter");
  const still = game().chasers.find((c) => c.seat === 3)!;
  assert.deepEqual([still.x, still.z, still.yaw], [standing.x, standing.z, standing.yaw]);
  mark();
  ps[2] = await enter({ type: "resume", token: ps[2].token }, "p3b");
  mark();
  assert.equal(ps[2].view().hunt?.role, "chaser");
  await t.waitFor(() => assert.equal(game().chasers.find((c) => c.seat === 3)!.online, true), { timeout: 2000, interval: 25 });

  // Der Läufer fällt aus: Pause, Wartezähler, „Weiter warten“, Rückkehr an derselben Stelle.
  const at = me()!;
  mark();
  runner().socket.disconnect();
  await t.waitFor(() => assert.equal(game().paused, "laeufer"), { timeout: 2000, interval: 25 });
  await t.waitFor(() => assert((game().waited ?? 0) >= 2), { timeout: 4000, interval: 50 });
  assert.equal(ps[0].view().hunt?.paused, "laeufer");
  tv.socket.emit("hunt", id, 1, { type: "wait" });
  await t.waitFor(() => assert((game().waited ?? 9) <= 1), { timeout: 1500, interval: 25 });
  ps[0].socket.emit("hunt", id, 1, { type: "wait" }); // nur der Host darf
  ps[0].socket.emit("hunt", id, 1, { type: "abort" });
  mark();
  ps[1] = await enter({ type: "resume", token: ps[1].token }, "p2b");
  mark();
  assert.equal(ps[1].view().hunt?.role, "runner");
  await t.waitFor(() => assert.equal(game().paused, undefined), { timeout: 2000, interval: 25 });
  assert.equal(game().phase, "chase", "die Runde lebt, der Abbruch eines Fängers gilt nicht");
  assert(Math.hypot(me()!.x - at.x, me()!.z - at.z) < 3, "weiter von derselben Stelle");

  // Alle Fänger fort: Team-Pause.
  mark();
  ps[0].socket.disconnect();
  ps[2].socket.disconnect();
  await t.waitFor(() => assert.equal(game().paused, "team"), { timeout: 3000, interval: 25 });
  assert.equal(ps[1].view().hunt?.paused, "team");
  mark();
  ps[0] = await enter({ type: "resume", token: ps[0].token }, "p1b");
  mark();
  await t.waitFor(() => assert.equal(game().paused, undefined), { timeout: 2000, interval: 25 });
  mark();
  ps[2] = await enter({ type: "resume", token: ps[2].token }, "p3c");
  mark();

  // Später Beitritt mitten in der Jagd: Zuschauer, ohne Läufer und Meter.
  mark();
  const late = await enter({ type: "join", code, name: "Spät" }, "late");
  mark();
  await t.waitFor(() => assert.equal(late.view().hunt?.role, "watch"));
  assert(!("runner" in late.view().hunt!) && !("meters" in late.view().hunt!));
  await t.waitFor(() => assert(game().watchers.includes(4)));
  await new Promise((done) => setTimeout(done, 600));
  clearInterval(push);
  clearInterval(shout);
  tv.socket.emit("hunt", id, 1, { type: "abort" });
  await t.waitFor(() => assert.equal(game().outcome, "aborted"));
  await t.waitFor(() => assert(game().reveal && game().reveal!.length >= 1));
  assert(!("reveal" in ps[0].view().hunt!), "Fänger-Handys erhalten nie den Weg");
  assert(ps[1].view().hunt && (ps[1].view().hunt as HuntRunnerView).reveal);
  assert((late.view().hunt as HuntWatchView).reveal);

  // --- Auswertung aller aufgezeichneten Frames ---
  const truth = new Map<number, { x: number; z: number }>();
  for (const { view } of frames) {
    const h = view.hunt;
    if (h?.role === "runner" && h.self && h.id === id && (h.phase === "brief" || h.phase === "chase")) truth.set(h.tick, h.self);
  }
  const seen = proof.tally();
  const roles = new Set<string>();
  for (const { who, view } of frames) {
    const h = view.hunt;
    if (!h) continue;
    roles.add(who + ":" + h.role);
    proof.audit(h, truth.get(h.tick), who + " Takt " + h.tick, seen);
    // Gleiche Rolle, gleiche Ansicht: Der Läufer-Ort steht nur im Läufer- und (bei Sicht) im Host-Frame.
    if (h.role === "chaser" || h.role === "watch") assert(!JSON.stringify(h).includes('"by"'), who);
  }
  assert(seen.payloads > 500 && seen.hidden > 100, JSON.stringify(seen));
  assert([...roles].some((r) => r.endsWith(":watch")) && [...roles].some((r) => r.endsWith(":chaser")), [...roles].join());

  // Takt: In jedem Strom des Hosts liegt zwischen zwei Frames ohne Pause genau ein Takt, und nie mehr als etwa 20 je Sekunde.
  let checked = 0;
  for (const who of ["host", "host2"]) {
    const live = frames.filter((f) => f.who === who && f.view.hunt && (f.view.hunt.phase === "brief" || f.view.hunt.phase === "chase") && !f.view.hunt.paused);
    for (let i = 1; i < live.length; i++) {
      const gap = live[i].view.hunt!.tick - live[i - 1].view.hunt!.tick;
      if (gap === 0) assert(marks.some((m) => live[i].at - m > -50 && live[i].at - m < 400), `${who}: Zusatz-Frame zu Takt ${live[i].view.hunt!.tick} ohne Verbindungswechsel`);
      else assert.equal(gap, 1, `${who}: Takt ${live[i - 1].view.hunt!.tick} → ${live[i].view.hunt!.tick}`);
      checked++;
    }
    for (let i = 0; i + 30 < live.length; i++) {
      const span = live[i + 30].at - live[i].at;
      assert(span > 500, `${who}: 30 Frames in ${span.toFixed(0)} ms – mehr als 20 Hz?`);
    }
  }
  assert(checked > 200, "geprüfte Takte: " + checked);
});
