// Lampionjagd über Socket.IO: Rechte, Rollen, Reconnect, Zuschauer ab sechs Personen, Dauertakt und Aufräumen.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import type { HuntChaserView, HuntHostView, HuntRunnerView } from "../src/shared/hunt.ts";
import type { Action, ClientEvents, Reply, ServerEvents, View } from "../src/shared/protocol.ts";

async function room(t: import("node:test").TestContext) {
  const server = createServer();
  const lobby = attachLobby(server, "http://localhost");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const { port } = address;
  const clients: Socket<ServerEvents, ClientEvents>[] = [];
  const frames: { who: string; view: View }[] = [];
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
      frames.push({ who, view });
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

test("Lampionjagd: Rotation ist ab sechs Personen Standard, Arena und Rotation überdauern die Revanche", { timeout: 8000 }, async (t) => {
  const { enter } = await room(t);
  const host = await enter({ type: "create" }, "host");
  const code = host.view().code;
  const ps: Awaited<ReturnType<typeof enter>>[] = [];
  for (let i = 0; i < 6; i++) ps.push(await enter({ type: "join", code, name: "P" + (i + 1) }, "p" + (i + 1)));
  host.socket.emit("start", null, "hunt");
  const game = () => host.view().hunt as HuntHostView;
  await t.waitFor(() => assert.equal(game()?.members.length, 5));
  // Mit Zuschauern: Rotation an, kürzere Runden, sechs Runden in der Serie.
  assert.equal(game().setup.rotation, true);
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
