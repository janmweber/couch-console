import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby, publicBase } from "../src/server/lobby.ts";
import type {
  Action,
  ClientEvents,
  ServerEvents,
  View,
} from "../src/shared/protocol.ts";

test(
  "Lobby mit zwei Controllern, Wiederverbindung, Raumtrennung und Platzlimit",
  { timeout: 10000 },
  async (t) => {
    const server = createServer();
    const base = publicBase(3000, "https://party.example/");
    const lobby = attachLobby(server, base);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert(address && typeof address !== "string");
    const url = "http://127.0.0.1:" + address.port;
    const clients: Socket<ServerEvents, ClientEvents>[] = [];
    t.after(async () => {
      for (const socket of clients) socket.disconnect();
      await lobby.close();
    });
    function client() {
      const socket: Socket<ServerEvents, ClientEvents> = io(url, {
        forceNew: true,
        reconnection: false,
      });
      clients.push(socket);
      return socket;
    }
    async function enter(
      action: Action,
      socket = client(),
    ): Promise<{ token: string; view: View }> {
      const result = await socket.timeout(3000).emitWithAck("enter", action);
      if ("error" in result) throw Error(result.error);
      return result;
    }
    const host = client();
    const views: View[] = [];
    host.on("view", (v) => views.push(v));
    const room = await enter({ type: "create" }, host);
    const { code } = room.view;
    assert(room.view.role === "host");
    assert.equal(room.view.link, base + "/join/" + code);
    const other = await enter({ type: "create" });
    assert.notEqual(other.view.code, code);
    const first = client();
    const ada = await enter(
      { type: "join", code, name: "Ada", character: 5 },
      first,
    );
    const second = client();
    const ben = await enter({ type: "join", code, name: "Ben" }, second);
    async function checkList(online: boolean[]) {
      await t.waitFor(() => {
        const v = views.at(-1);
        assert(v?.role === "host");
        assert.deepEqual(
          v.players.map((p) => p.online),
          online,
        );
      });
      const v = views.at(-1);
      assert(v?.role === "host");
      assert.deepEqual(
        v.players.map((p) => p.name),
        ["Ada", "Ben"],
      );
    }
    await checkList([true, true]);
    first.disconnect();
    await checkList([false, true]);
    const resume = (token: string) => enter({ type: "resume", token });
    assert.deepEqual((await resume(ada.token)).view, { ...ada.view, count: 2 });
    await checkList([true, true]);
    const disconnected = new Promise<void>((resolve) =>
      second.once("disconnect", () => resolve()),
    );
    assert.deepEqual((await resume(ben.token)).view, ben.view);
    await disconnected;
    await enter({ type: "join", code: other.view.code, name: "Chris" });
    assert(!JSON.stringify(views).includes("Chris"));
    for (const session of [room, ada, ben])
      assert(!JSON.stringify(views).includes(session.token));
    const controller = client();
    await enter({ type: "resume", token: ada.token }, controller);
    controller.emit("start", null);
    // An acknowledgement on the same connection fences the unauthorized start.
    await assert.rejects(enter({ type: "create" }, controller), /verbunden/);
    const screen = client();
    const restored = await enter({ type: "resume", token: room.token }, screen);
    assert.equal(restored.view.duel, undefined);
    assert(restored.view.role === "host");
    assert.deepEqual(restored.view.players, [
      { name: "Ada", character: 5, seat: 1, online: true },
      { name: "Ben", character: 1, seat: 2, online: true },
    ]);
    await assert.rejects(
      enter({ type: "join", code: "!", name: "X" }),
      /nicht gefunden/,
    );
    await assert.rejects(resume("invalid"), /abgelaufen/);
    screen.emit("start", null);
    await assert.rejects(enter({ type: "create" }, screen), /verbunden/);
    const late = client();
    const guest = await enter({ type: "join", code, name: "Gast 3" }, late);
    const game = guest.view.duel;
    assert(game);
    assert.deepEqual(
      game.scores.map((p) => p.seat),
      [1, 2, 3],
    );
    // Erst der Fernseher beginnt; der Gast kam in der Vorphase dazu und spielt schon mit.
    assert.equal(game.phase, "setup");
    controller.emit("duel", game.id, { type: "begin" });
    await assert.rejects(enter({ type: "create" }, controller), /verbunden/);
    screen.emit("duel", game.id, { type: "begin" });
    await assert.rejects(enter({ type: "create" }, screen), /verbunden/);
    controller.emit("press", game.id, 1);
    await assert.rejects(enter({ type: "create" }, controller), /verbunden/);
    const rejoined = await resume(ada.token);
    assert.equal(rejoined.view.duel?.id, game.id);
    assert.deepEqual(
      rejoined.view.duel?.scores.map((p) => p.early),
      [true, false, false],
    );
    for (let i = 4; i <= 8; i++)
      await enter({ type: "join", code, name: "Gast " + i });
    await assert.rejects(enter({ type: "join", code, name: "Extra" }), /voll/);
    assert.equal((await resume(ada.token)).view.role, "player");
  },
);

test("WLAN-Wechsel aktualisiert den Beitrittslink im offenen Raum", async (t) => {
  const server = createServer();
  let bases = ["http://192.168.1.3:3000"];
  const lobby = attachLobby(server, () => bases);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const host = io("http://127.0.0.1:" + address.port);
  t.after(async () => {
    host.disconnect();
    await lobby.close();
  });
  const { view } = await host
    .timeout(2000)
    .emitWithAck("enter", { type: "create" });
  assert.equal(view.link, bases[0] + "/join/" + view.code);
  bases = ["http://10.0.0.8:3000", "http://192.168.5.2:3000"];
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error("Link unverändert")), 5000);
    host.on("view", (v: View) => {
      if (v.role !== "host" || v.link === view.link) return;
      clearTimeout(timeout);
      assert.deepEqual(
        [v.link, ...(v.alternatives ?? [])],
        bases.map((b) => b + "/join/" + view.code),
      );
      resolve();
    });
  });
});
