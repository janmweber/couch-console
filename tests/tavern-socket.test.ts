import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import type { Action, ClientEvents, ServerEvents, View, Reply } from "../src/shared/protocol.ts";
import type { TavernSetup } from "../src/shared/tavern/types.ts";

test(
  "Zur letzten Kugel über Socket.IO: Rechte, Vorphase, Projektion je Rolle, Wiederverbindung",
  { timeout: 15000 },
  async (t) => {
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
    async function enter(action: Action) {
      const socket: Socket<ServerEvents, ClientEvents> = io("http://127.0.0.1:" + port, {
        forceNew: true,
        reconnection: false,
      });
      clients.push(socket);
      let latest: View | undefined;
      socket.on("view", (v) => (latest = v));
      const result: Reply = await socket.timeout(1500).emitWithAck("enter", action);
      if ("error" in result) throw Error(result.error);
      return { socket, token: result.token, view: () => latest ?? result.view };
    }
    // Gleiche geordnete Verbindung: Nach dieser Antwort ist alles davor verarbeitet.
    const flush = (s: Socket<ServerEvents, ClientEvents>) =>
      s.timeout(1000).emitWithAck("enter", { type: "create" });

    const host = await enter({ type: "create" });
    const code = host.view().code;
    const pads = [];
    for (const name of ["Ada", "Ben", "Cem", "Dana", "Eli"])
      pads.push(await enter({ type: "join", code, name }));
    const [ada, ben, cem, , eli] = pads;

    ada.socket.emit("start", null, "tavern");
    await flush(ada.socket);
    assert.equal(host.view().tavern, undefined, "Nur der Gastgeber startet");
    host.socket.emit("start", null, "tavern");
    await t.waitFor(() => assert.equal(eli.view().tavern?.phase, "setup"));
    const setup = host.view().tavern!;
    assert.deepEqual(setup.setup?.seats, [1, 2, 3, 4], "Standard: vier am Tisch");
    assert.equal(setup.setup?.candidates.length, 5);
    assert.equal(eli.view().tavern?.me?.spectator, true);

    const config: TavernSetup = { mode: "deck", variant: "basic", seats: [1, 2, 3], clock: 30 };
    ada.socket.emit("tavern", setup.id, 0, { type: "setup", setup: { ...config, seats: [1, 2] } });
    ada.socket.emit("tavern", setup.id, 0, { type: "begin" });
    await flush(ada.socket);
    assert.equal(host.view().tavern?.setup?.seats.length, 4, "Spieler stellen nichts ein");
    host.socket.emit("start", setup.id, "duel");
    await flush(host.socket);
    assert(host.view().tavern && !host.view().duel, "Vorphase blockiert andere Starts");
    host.socket.emit("tavern", setup.id, 0, { type: "setup", setup: config });
    host.socket.emit("tavern", setup.id, 0, { type: "begin" });
    await t.waitFor(() => assert.equal(host.view().tavern?.phase, "turn"), { timeout: 5000 });

    const tv = host.view().tavern!;
    const tvJson = JSON.stringify(host.view());
    assert.equal(tv.me, undefined);
    assert(!tvJson.includes('"hand"') && !tvJson.includes("chambers"), "TV ohne Geheimnisse");
    assert.deepEqual(tv.seats.map((s) => s.seat), [1, 2, 3]);
    const seated = [ada, ben, cem];
    const hands = seated.map((p) => p.view().tavern!.me!.hand!.map((c) => c.id));
    for (const [i, pad] of seated.entries()) {
      const json = JSON.stringify(pad.view());
      assert.equal(hands[i].length, 5);
      assert(!json.includes("chambers"));
      for (const [j, ids] of hands.entries())
        if (j !== i) for (const id of ids) assert(!json.includes('"' + id + '"'), "fremde Karte sichtbar");
    }
    const spectator = eli.view().tavern!;
    assert.equal(spectator.me?.spectator, true);
    assert.equal(spectator.me?.hand, undefined);
    assert.deepEqual(spectator.me?.legal, {});

    // Wiederverbindung: gleiche Hand, kein doppelter Platz, alte Verbindung meldet nicht ab.
    const resumed = await enter({ type: "resume", token: ada.token });
    assert.deepEqual(resumed.view().tavern!.me!.hand!.map((c) => c.id), hands[0]);
    await t.waitFor(() => {
      const h = host.view();
      assert.equal(h.role === "host" && h.players.length, 5);
    });
    await t.waitFor(() => assert(!ada.socket.connected));
    await flush(host.socket);
    const v = host.view();
    assert(v.role === "host" && v.players[0].online, "Ada bleibt online");

    // Ein Zug über die Oberfläche des Servers.
    const pads3 = [resumed, ben, cem];
    const actor = tv.actors[0];
    const pad = pads3[actor - 1];
    const card = pad.view().tavern!.me!.hand![0].id;
    pad.socket.emit("tavern", tv.id, tv.turn - 1, { type: "play", cards: [card] });
    await flush(pad.socket);
    assert.equal(host.view().tavern?.deck?.pile, 0, "veralteter Zugzähler wird ignoriert");
    pad.socket.emit("tavern", tv.id, tv.turn, { type: "play", cards: [card] });
    await t.waitFor(() => assert.equal(host.view().tavern?.deck?.pile, 1));
    assert.deepEqual(host.view().tavern?.deck?.last, { seat: actor, count: 1 });
    assert.equal(pad.view().tavern!.me!.hand!.length, 4);
    assert.equal(host.view().tavern?.beat?.kind, "play");
  },
);

test("Vorphase: Zurück führt zur Spielauswahl", { timeout: 10000 }, async (t) => {
  const server = createServer();
  const lobby = attachLobby(server, "http://localhost");
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const port = address.port;
  const sockets: Socket<ServerEvents, ClientEvents>[] = [];
  t.after(async () => {
    for (const s of sockets) s.disconnect();
    await lobby.close();
  });
  async function enter(action: Action) {
    const socket: Socket<ServerEvents, ClientEvents> = io("http://127.0.0.1:" + port, {
      forceNew: true,
      reconnection: false,
    });
    sockets.push(socket);
    let latest: View | undefined;
    socket.on("view", (v) => (latest = v));
    const result: Reply = await socket.timeout(1500).emitWithAck("enter", action);
    if ("error" in result) throw Error(result.error);
    return { socket, view: () => latest ?? result.view };
  }
  const host = await enter({ type: "create" });
  const code = host.view().code;
  const ada = await enter({ type: "join", code, name: "Ada" });
  await enter({ type: "join", code, name: "Ben" });
  host.socket.emit("start", null, "tavern");
  await t.waitFor(() => assert(host.view().tavern));
  const id = host.view().tavern!.id;
  ada.socket.emit("tavern", id, 0, { type: "back" });
  host.socket.emit("character", 3);
  await t.waitFor(() => assert(ada.view().tavern));
  assert(host.view().tavern, "Spieler können nicht zurück");
  host.socket.emit("tavern", id, 0, { type: "back" });
  await t.waitFor(() => assert.equal(host.view().tavern, undefined));
  host.socket.emit("start", null, "duel");
  await t.waitFor(() => assert(host.view().duel));
});
