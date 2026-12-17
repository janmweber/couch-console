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
  "Sprungwerk über Socket.IO, Solo-Grenze, Rechte und Resume",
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
    const flush = async (client: typeof host) => {
      await client.socket.timeout(1000).emitWithAck("enter", { type: "create" });
    };
    first.socket.emit("start", null, "platformer");
    await flush(first);
    host.socket.emit("start", null, "duel");
    await flush(host);
    assert(!host.view().platformer && !host.view().duel);
    host.socket.emit("start", null, "platformer");
    await t.waitFor(() => assert.equal(first.view().platformer?.phase, "brief"));
    const id = first.view().platformer!.id;
    first.socket.emit("platformer", id, "begin");
    await flush(first);
    assert.equal(first.view().platformer?.phase, "brief");
    host.socket.emit("platformer", id, "back");
    await t.waitFor(() => assert(!first.view().platformer));
    const extra = await enter({ type: "join", code, name: "B" });
    host.socket.emit("start", null, "platformer");
    await flush(host);
    assert(!host.view().platformer);
    extra.socket.disconnect();
    await t.waitFor(() => assert(host.view().role === "host" &&
      !(host.view() as Extract<View, {role: "host"}>).players[1].online));
    host.socket.emit("start", null, "platformer");
    await t.waitFor(() => assert(first.view().platformer));
    const game = first.view().platformer!;
    assert.notEqual(game.id, id);
    host.socket.emit("platformer", game.id, "begin");
    await t.waitFor(() => assert.equal(first.view().platformer?.phase, "running"));
    const guest = await enter({ type: "join", code, name: "C" });
    assert.equal(guest.view().platformer?.runner, undefined);
    first.socket.emit("platformerInput", game.id, game.attemptId, 18);
    await t.waitFor(() => assert(host.view().platformer!.runner!.x > 50));
    first.socket.disconnect();
    await t.waitFor(() => assert(host.view().platformer?.paused));
    const resumed = await enter({ type: "resume", token: first.token });
    assert.equal(resumed.view().platformer?.id, game.id);
    assert.equal(resumed.view().platformer?.lives, 5);
    assert.equal(resumed.view().platformer?.paused, false);
    await t.waitFor(() => assert.equal(host.view().platformer!.runner!.vx, 0));
  },
);
