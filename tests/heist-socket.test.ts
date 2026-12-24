import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import type {
  Action,
  ClientEvents,
  ServerEvents,
  View,
  Reply,
} from "../src/shared/protocol.ts";

test(
  "Museums-Einbruch über Socket.IO: Setup, Rollen, Zuschauer und Zero-Leak in allen Frames",
  { timeout: 8000 },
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
    const frames: { who: string; view: View }[] = [];
    async function enter(action: Action, who: string) {
      const socket: Socket<ServerEvents, ClientEvents> = io(
        "http://127.0.0.1:" + port,
        { forceNew: true, reconnection: false },
      );
      clients.push(socket);
      let latest: View | undefined;
      socket.on("view", (v) => {
        latest = v;
        frames.push({ who, view: v });
      });
      const result: Reply = await socket
        .timeout(1500)
        .emitWithAck("enter", action);
      if ("error" in result) throw Error(result.error);
      return { socket, token: result.token, view: () => latest ?? result.view };
    }
    const host = await enter({ type: "create" }, "host");
    const code = host.view().code;
    const ps: Awaited<ReturnType<typeof enter>>[] = [];
    for (let i = 0; i < 7; i++)
      ps.push(await enter({ type: "join", code, name: "P" + i }, "p" + i));
    host.socket.emit("start", null, "heist");
    await t.waitFor(() => assert.equal(ps[0].view().heist?.phase, "setup"));
    const game = () => host.view().heist!;
    const id = game().id;
    // Sieben online: sechs spielen, einer schaut zu.
    assert.equal(game().members.length, 6);
    assert.deepEqual(game().watchers, [7]);
    assert.equal(ps[6].view().heist?.role, "spectator");
    // Spieler dürfen nichts einstellen; Host schon.
    ps[0].socket.emit("heist", id, 1, { type: "thief", seat: 3 });
    ps[0].socket.emit("heist", id, 1, { type: "begin" });
    await ps[0].socket.timeout(1000).emitWithAck("enter", { type: "create" });
    assert.equal(game().phase, "setup");
    host.socket.emit("heist", id, 1, { type: "thief", seat: 3 });
    host.socket.emit("heist", id, 1, { type: "seconds", seconds: 150 });
    await t.waitFor(() => assert.equal(game().setup.thief, 3));
    assert.equal(game().setup.seconds, 150);
    host.socket.emit("heist", id, 1, { type: "begin" });
    await t.waitFor(() => assert.equal(game().phase, "brief"));
    assert.equal(game().maxCharges, 4);
    const thief = ps[2];
    assert.equal(thief.view().heist?.role, "thief");
    assert.equal(ps[0].view().heist?.role, "security");
    thief.socket.emit("heist", id, 1, { type: "entry", entry: 1 });
    await t.waitFor(() => {
      const v = thief.view().heist!;
      assert(v.role === "thief" && v.entry === 1);
    });
    // Wiederverbinden des Diebs behält die geheime Rolle.
    const again = await enter({ type: "resume", token: thief.token }, "thief2");
    assert.equal(again.view().heist?.role, "thief");
    const late = await enter({ type: "join", code, name: "Spät" }, "late");
    assert.equal(late.view().heist?.role, "spectator");
    for (const f of frames) {
      // Im Setup ist der vorgeschlagene Dieb noch umwählbar; geprüft wird jede Nicht-Dieb-Sicht.
      if (!f.view.heist || f.view.heist.role === "thief") continue;
      assert(f.who !== "p2" && f.who !== "thief2" || f.view.heist.phase === "setup");
      const json = JSON.stringify(f.view.heist);
      for (const key of ['"self"', '"route"', '"waypoints"', '"entry"', '"entries"', '"ownDecoys"', '"decoys"', '"jams"'])
        assert(!json.includes(key), f.who + " erhielt " + key);
    }
  },
);

test(
  "Museums-Einbruch über Socket.IO: Kartenwahl, Rotation und Zuschauer-Frames ohne Geheimnisse",
  { timeout: 10000 },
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
    const frames: { who: string; view: View }[] = [];
    async function enter(action: Action, who: string) {
      const socket: Socket<ServerEvents, ClientEvents> = io("http://127.0.0.1:" + port, { forceNew: true, reconnection: false });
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
    host.socket.emit("start", null, "heist");
    await t.waitFor(() => assert.equal(ps[0].view().heist?.phase, "setup"));
    const game = () => host.view().heist!;
    const id = game().id;
    assert.equal(game().setup.rotation, false, "Standard ist eine einzelne Runde");
    assert.equal(game().rounds, 1);
    host.socket.emit("heist", id, 1, { type: "rotation", on: true });
    await t.waitFor(() => assert.equal(game().setup.rotation, true));
    assert.equal(game().map, "galerie");
    // Spieler dürfen die Karte nicht wählen, der Host schon.
    ps[0].socket.emit("heist", id, 1, { type: "map", map: "tresor" });
    host.socket.emit("heist", id, 1, { type: "map", map: "unbekannt" as "galerie" });
    host.socket.emit("heist", id, 1, { type: "thief", seat: 1 });
    await t.waitFor(() => assert.equal(game().setup.thief, 1));
    assert.equal(game().map, "galerie");
    host.socket.emit("heist", id, 1, { type: "map", map: "tresor" });
    await t.waitFor(() => assert.equal(game().map, "tresor"));
    assert.equal(ps[1].view().heist?.map, "tresor");
    // Nachzügler ist im Setup Spielerin oder Zuschauer, nie ein Geheimnisträger.
    const late = await enter({ type: "join", code, name: "Spät" }, "late");
    await t.waitFor(() => assert.equal(late.view().heist?.phase, "setup"));
    host.socket.emit("heist", id, 1, { type: "begin" });
    await t.waitFor(() => assert.equal(game().phase, "brief"));
    assert.equal(game().board.length, 4);
    assert(game().board.every((b) => b.points === 0));
    assert.equal(game().board.filter((b) => b.role === "thief").length, 1);
    for (const f of frames) {
      if (!f.view.heist || f.view.heist.role === "thief") continue;
      if (f.who === "p0") continue; // Im Setup ist der Dieb noch umwählbar.
      const json = JSON.stringify(f.view.heist);
      for (const key of ['"self"', '"route"', '"waypoints"', '"ownDecoys"', '"decoys"', '"jams"'])
        assert(!json.includes(key), f.who + " erhielt " + key);
    }
  },
);
