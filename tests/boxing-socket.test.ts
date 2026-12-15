import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import { defaultOptions } from "../src/shared/boxing.ts";
import type {
  Action,
  ClientEvents,
  ServerEvents,
  View,
  Reply,
} from "../src/shared/protocol.ts";

test(
  "Boxkampf über Socket.IO: KI ab einem Spieler, 1v1, Validierung und Wiederverbindung",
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
    // Nach dieser Antwort hat der Server alle vorher gesendeten Events dieser Verbindung verarbeitet.
    const roster = () => {
      const v = host.view();
      assert.equal(v.role, "host");
      return v.players;
    };
    const flush = (s: Socket<ServerEvents, ClientEvents>) =>
      s.timeout(1000).emitWithAck("enter", { type: "create" });

    const host = await enter({ type: "create" });
    const code = host.view().code;
    const ada = await enter({ type: "join", code, name: "Ada", character: 2 });

    // Ein Spieler reicht für den Boxkampf: Gegner ist die KI.
    host.socket.emit("start", null, "boxing", undefined, undefined, {
      ...defaultOptions,
      seconds: 120,
      ai: "easy",
    });
    await t.waitFor(() => assert.equal(ada.view().boxing?.phase, "brief"));
    const solo = host.view().boxing!;
    assert.equal(solo.mode, "ai");
    assert.equal(solo.corners[0].seat, 1);
    assert.equal(solo.corners[0].character, 2);
    assert.equal(solo.corners[1].seat, -1);
    assert.equal(solo.options.seconds, 120);
    assert.equal(ada.view().boxing!.you?.role, "fighter");
    assert.equal(ada.view().boxing!.you?.corner, 0);
    assert.equal(host.view().boxing!.you, undefined);
    // Nicht beendet → kein neuer Start, keine Figurwahl.
    host.socket.emit("start", solo.id, "boxing");
    ada.socket.emit("character", 5);
    await flush(host.socket);
    await flush(ada.socket);
    assert.equal(host.view().boxing!.id, solo.id);
    assert.equal(roster()[0].character, 2);
    // Nur der Host bricht ab.
    ada.socket.emit("boxing", solo.id, "forfeit");
    await flush(ada.socket);
    assert.equal(host.view().boxing!.phase, "brief");
    host.socket.emit("boxing", solo.id, "forfeit");
    await t.waitFor(() => assert.equal(host.view().boxing?.phase, "finished"));
    assert.deepEqual(host.view().boxing!.outcome, { method: "aborted" });

    // Ungültige Optionen werden ignoriert.
    const ben = await enter({ type: "join", code, name: "Ben" });
    host.socket.emit("start", solo.id, "boxing", undefined, undefined, {
      ...defaultOptions,
      rounds: 9,
    } as never);
    await flush(host.socket);
    assert.equal(host.view().boxing!.id, solo.id);

    // Zwei Spieler: 1v1, Revanche ist eine neue Instanz.
    host.socket.emit("start", solo.id, "boxing");
    await t.waitFor(() => assert.notEqual(host.view().boxing?.id, solo.id));
    const duel = host.view().boxing!;
    assert.equal(duel.mode, "duel");
    assert.deepEqual(
      duel.corners.map((c) => c.seat),
      [1, 2],
    );
    assert.equal(ben.view().boxing!.you?.corner, 1);
    const late = await enter({ type: "join", code, name: "Cem" });
    assert.equal(late.view().boxing!.you?.role, "waiting");

    ada.socket.emit("box", duel.id, 1, { t: "ready" });
    ben.socket.emit("box", duel.id, 1, { t: "ready" });
    await t.waitFor(() => assert.equal(host.view().boxing?.phase, "intro"));
    host.socket.emit("boxing", duel.id, "skip");
    await t.waitFor(() => assert.equal(host.view().boxing?.phase, "fight"));

    // Falsche ID, Kampfnummer, fremder/später Sitz oder Payload ändern nichts.
    const jab = { t: "punch", kind: "jab", zone: "head", hand: "left" } as const;
    ada.socket.emit("box", "falsch", 1, jab);
    ada.socket.emit("box", duel.id, 2, jab);
    ada.socket.emit("box", duel.id, 1, { ...jab, kind: "kick" } as never);
    late.socket.emit("box", duel.id, 1, jab);
    host.socket.emit("box", duel.id, 1, jab);
    await Promise.all([ada, late, host].map((p) => flush(p.socket)));
    const thrown = () =>
      host.view().boxing!.corners.map((c) => c.stats.thrown).join(",");
    assert.equal(thrown(), "0,0");

    // Identität nur aus der Sitzung: Ben schlägt für Ecke 1, egal was im Payload steht.
    ben.socket.emit("box", duel.id, 1, { ...jab, seat: 1, corner: 0 } as never);
    ben.socket.emit("box", duel.id, 1, jab);
    await t.waitFor(() => assert.equal(thrown(), "0,1"));
    ben.socket.emit("box", duel.id, 1, { t: "guard", on: true });
    await t.waitFor(() => assert.equal(host.view().boxing!.corners[1].guard, true));

    // Größe einer View im Kampf (Ziel < 1,5 KB).
    const size = JSON.stringify(host.view().boxing).length;
    assert(size < 1500, "View zu groß: " + size);

    // Wiederverbindung: gleiche Ecke, kein doppelter Eintrag, Deckung gelöst.
    ben.socket.disconnect();
    await t.waitFor(() => assert.equal(host.view().boxing!.paused?.reason, "offline"));
    assert.equal(host.view().boxing!.corners[1].guard, false);
    assert.equal(host.view().boxing!.paused?.seat, 2);
    const back = await enter({ type: "resume", token: ben.token });
    assert.equal(back.view().boxing!.you?.corner, 1);
    assert.equal(roster().length, 3);
    assert.equal(roster().filter((p) => p.name === "Ben").length, 1);
    await t.waitFor(() => assert.equal(host.view().boxing!.paused?.resumeIn !== undefined, true));
    await t.waitFor(() => assert.equal(host.view().boxing!.paused, undefined), {
      timeout: 4500,
    });
    back.socket.emit("box", duel.id, 1, { ...jab, hand: "right" });
    await t.waitFor(() => assert.equal(thrown(), "0,2"));
  },
);
