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
  "Lampionjagd über Socket.IO: Rollenwahl, Gastrechte und Wiederverbindung mit privater Karte",
  { timeout: 6000 },
  async (t) => {
    const server = createServer();
    const lobby = attachLobby(server, "http://localhost");
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address !== "string");
    const clients: Socket<ServerEvents, ClientEvents>[] = [];
    t.after(async () => {
      for (const socket of clients) socket.disconnect();
      await lobby.close();
    });
    const port = address.port;
    async function enter(action: Action) {
      const socket: Socket<ServerEvents, ClientEvents> = io(
        "http://127.0.0.1:" + port,
        { forceNew: true, reconnection: false },
      );
      clients.push(socket);
      let latest: View | undefined;
      socket.on("view", (v) => (latest = v));
      const result: Reply = await socket
        .timeout(1500)
        .emitWithAck("enter", action);
      if ("error" in result) throw Error(result.error);
      return { socket, token: result.token, view: () => latest ?? result.view };
    }
    const host = await enter({ type: "create" });
    const code = host.view().code;
    const first = await enter({ type: "join", code, name: "A" });
    const second = await enter({ type: "join", code, name: "B" });
    host.socket.emit("start", null, "hunt");
    await t.waitFor(() => assert.equal(first.view().hunt?.phase, "brief"));
    const id = first.view().hunt!.id;
    first.socket.emit("hunt", id, "arena", "harbor");
    first.socket.emit("hunt", id, "begin");
    // Same ordered transport fences the unauthorized start.
    await first.socket.timeout(1000).emitWithAck("enter", { type: "create" });
    host.socket.emit("hunt", id, "select", 2);
    await t.waitFor(() => assert.equal(first.view().hunt?.members[0].seat, 2));
    assert.equal(first.view().hunt?.arena, "market");
    host.socket.emit("hunt", id, "arena", "harbor");
    await t.waitFor(() => assert.equal(second.view().hunt?.arena, "harbor"));
    host.socket.emit("hunt", id, "begin");
    host.socket.emit("hunt", id, "arena", "market");
    await t.waitFor(() => assert.equal(second.view().hunt?.phase, "lead"));
    assert.deepEqual(
      first.view().hunt?.bodies.map((b) => b.seat),
      [1],
    );
    assert.deepEqual(
      host.view().hunt?.bodies.map((b) => b.seat),
      [2, 1],
    );
    const later = await enter({ type: "join", code, name: "C" });
    assert.deepEqual(later.view().hunt?.bodies, []);
    const resumed = await enter({ type: "resume", token: second.token });
    assert.deepEqual(
      resumed.view().hunt?.bodies.map((b) => b.seat),
      [2, 1],
    );
    assert.equal(resumed.view().hunt?.arena, "harbor");
    resumed.socket.emit("steer", id, 1, 0, false);
    await t.waitFor(() => assert(resumed.view().hunt!.bodies[0].x > 0));
  },
);
