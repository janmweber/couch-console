// Spukvilla über Socket.IO: Setup, Rollen, Wiederverbinden, Zuschauer, Stick/Lampe und Zero-Leak in allen Frames.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import type { MansionGhostView, MansionHunterView, MansionPublic } from "../src/shared/mansion.ts";
import type { Action, ClientEvents, Reply, ServerEvents, View } from "../src/shared/protocol.ts";

const secret = ['"self"', '"corner"', '"corners"', '"nextFlash"', '"canScare"', '"sprint"', '"scareCool"', '"proximity"'];

test("Spukvilla über Socket.IO: Setup, Vorphase, Jagd und geheime Felder nur beim Geist", { timeout: 20000 }, async (t) => {
  const server = createServer();
  const lobby = attachLobby(server, "http://localhost");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const port = address.port;
  const clients: Socket<ServerEvents, ClientEvents>[] = [];
  t.after(async () => {
    for (const socket of clients) socket.disconnect();
    await lobby.close();
  });
  const frames: { who: string; view: View }[] = [];
  async function enter(action: Action, who: string) {
    const socket: Socket<ServerEvents, ClientEvents> = io("http://127.0.0.1:" + port, {
      forceNew: true,
      reconnection: false,
    });
    clients.push(socket);
    let latest: View | undefined;
    socket.on("view", (v) => {
      latest = v;
      frames.push({ who, view: v });
    });
    const result: Reply = await socket.timeout(1500).emitWithAck("enter", action);
    if ("error" in result) throw Error(result.error);
    return { socket, token: result.token, view: () => latest ?? result.view };
  }
  const host = await enter({ type: "create" }, "host");
  const code = host.view().code;
  const ps: Awaited<ReturnType<typeof enter>>[] = [];
  for (let i = 0; i < 3; i++) ps.push(await enter({ type: "join", code, name: "P" + i }, "p" + i));
  host.socket.emit("start", null, "ghost-mansion");
  await t.waitFor(() => assert.equal(ps[0].view().mansion?.phase, "setup"));
  const game = () => host.view().mansion as MansionPublic;
  const id = game().id;
  assert.equal(game().role, "host");
  assert.equal(game().members.length, 3);
  assert.equal(game().setup.seconds, 150);
  // Spieler dürfen nichts einstellen, der Host schon.
  ps[0].socket.emit("mansion", id, 1, { type: "ghost", seat: 3 });
  ps[0].socket.emit("mansion", id, 1, { type: "begin" });
  await ps[0].socket.timeout(1000).emitWithAck("enter", { type: "create" });
  assert.equal(game().phase, "setup");
  assert.equal(game().setup.ghost, 1);
  host.socket.emit("mansion", id, 1, { type: "ghost", seat: 2 });
  host.socket.emit("mansion", id, 1, { type: "rotation", on: false });
  await t.waitFor(() => assert.equal(game().setup.seconds, 210));
  assert.equal(game().setup.ghost, 2);
  // Andere Spiele bleiben gesperrt, solange die Spukvilla läuft; der Charakter ist fest.
  host.socket.emit("mansion", id, 1, { type: "begin" });
  await t.waitFor(() => assert.equal(game().phase, "brief"));
  const ghost = ps[1];
  assert.equal(ghost.view().mansion?.role, "ghost");
  assert.equal(ps[0].view().mansion?.role, "hunter");
  ghost.socket.emit("mansion", id, 1, { type: "corner", corner: 2 });
  await t.waitFor(() => assert.equal((ghost.view().mansion as MansionGhostView).corner, 2));
  // Wiederverbinden des Geists behält die geheime Rolle; Nachzügler schauen zu.
  const again = await enter({ type: "resume", token: ghost.token }, "ghost2");
  assert.equal(again.view().mansion?.role, "ghost");
  const late = await enter({ type: "join", code, name: "Spät" }, "late");
  assert.equal(late.view().mansion?.role, "spectator");
  // Ein Spieler kann während des Spiels kein anderes Spiel starten.
  ps[0].socket.emit("start", id, "lobby");
  host.socket.emit("start", null, "duel");
  // Vorphase 8 s, dann die Jagd.
  await t.waitFor(() => assert.equal(game().phase, "hunt"), { timeout: 10000, interval: 50 });
  assert.equal(host.view().duel, undefined);
  const g0 = (again.view().mansion as MansionGhostView).self!;
  assert.deepEqual([g0.x, g0.z], [1.5, 14.5]);
  // Jäger: Stick (volatile) und Lampe; Geist: Stick. Rückmeldung kommt im Takt.
  const hunter = ps[0];
  const start = (hunter.view().mansion as MansionHunterView).self;
  const push = setInterval(() => {
    hunter.socket.volatile.emit("mansionStick", id, 1, 1, 0);
    again.socket.volatile.emit("mansionStick", id, 1, 1, 0);
  }, 100);
  t.after(() => clearInterval(push));
  hunter.socket.emit("mansion", id, 1, { type: "lamp", on: true });
  await t.waitFor(() => {
    const me = (hunter.view().mansion as MansionHunterView).self;
    assert.equal(me.lamp, "on");
    assert(me.x > start.x + 0.5);
    assert((again.view().mansion as MansionGhostView).self!.x > 2.2);
  }, { timeout: 3000, interval: 50 });
  clearInterval(push);
  // M2: Sprint, Schreck, Hilfe und Lampe über den Socket; Rückmeldung nur im Takt, kein Zusatz-Frame.
  again.socket.emit("mansion", id, 1, { type: "sprint" });
  again.socket.emit("mansion", id, 1, { type: "scare" });
  hunter.socket.emit("mansion", id, 1, { type: "help" });
  await t.waitFor(() => assert((again.view().mansion as MansionGhostView).sprint.cool > 0));
  assert.equal((hunter.view().mansion as MansionHunterView).self.state, "active");
  // Fremde Stick-Werte und falsche IDs ändern nichts.
  host.socket.emit("mansionStick", id, 1, 1, 0);
  hunter.socket.emit("mansionStick", "falsch", 1, -1, 0);
  const huntFrames = frames.filter((f) => f.who === "host" && (f.view.mansion as MansionPublic | undefined)?.phase === "hunt");
  // Taktgleich: in der Jagd genau ein Frame je Tick (keine Zusatz-Frames durch Kommandos).
  const ticks = huntFrames.map((f) => (f.view.mansion as MansionPublic).tick);
  for (let i = 1; i < ticks.length; i++) assert.equal(ticks[i], ticks[i - 1] + 1, "Frame außerhalb des Takts");
  // Zero-Leak in allen Frames: geheime Felder nur beim Geist (im Setup war p1 noch nicht Geist).
  let checked = 0;
  for (const f of frames) {
    const v = f.view.mansion;
    if (!v) continue;
    // Auch der Geist bekommt nie einen Näherungswert, und nur der Eigentümer sieht seinen eigenen.
    if (v.role === "ghost") {
      assert(!JSON.stringify(v).includes("proximity"), f.who + " (Geist) erhielt proximity");
      continue;
    }
    const json = JSON.stringify(v);
    // Jäger haben ein eigenes self mit eigenem proximity-Wert; alles andere ist Geist-exklusiv.
    const own = v.role === "hunter" ? ['"self"', '"proximity"'] : [];
    for (const key of secret) assert(!json.includes(key) || own.includes(key), f.who + " erhielt " + key);
    if (v.role === "hunter") {
      assert(!json.includes('"hunters"') && !json.includes('"why"'), f.who + " sieht andere Jäger oder den Geist");
      assert(v.self.proximity >= 0 && v.self.proximity <= 1 && v.self.proximity * 8 === Math.round(v.self.proximity * 8));
      assert.equal(json.split('"proximity"').length - 1, 1);
    } else assert(!json.includes("proximity"), f.who + " erhielt proximity");
    if (v.role !== "hunter" && v.phase !== "hunt") assert.equal(v.ghost, undefined, f.who);
    checked++;
  }
  assert(checked > 100);
  // Zurück zur Auswahl erst nach dem Ende: der Abbruch führt in die Auflösung.
  host.socket.emit("mansion", id, 1, { type: "abort" });
  await t.waitFor(() => assert.equal(game().outcome, "aborted"));
  assert.equal(game().phase, "result");
});
