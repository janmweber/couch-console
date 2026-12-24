import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby } from "../src/server/lobby.ts";
import { accepts, answer, moves } from "../src/server/bombGen.ts";
import type { Badge } from "../src/shared/bomb.ts";
import type {
  Action,
  ClientEvents,
  ServerEvents,
  View,
  Reply,
} from "../src/shared/protocol.ts";

test(
  "Bombenentschärfung über Socket.IO: Gastrechte, getrennte Infos, Beitritt und Wiederverbindung",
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
    const ada = await enter({ type: "join", code, name: "Ada" });
    const ben = await enter({ type: "join", code, name: "Ben" });
    ada.socket.emit("start", null, "bomb");
    // Gleiche geordnete Verbindung: Nach dieser Antwort ist der Start verarbeitet.
    await ada.socket.timeout(1000).emitWithAck("enter", { type: "create" });
    assert.equal(host.view().bomb, undefined, "Nur der Gastgeber startet");
    host.socket.emit("start", null, "bomb");
    await t.waitFor(() => assert.equal(ada.view().bomb?.phase, "setup"));
    const { id } = ada.view().bomb!;
    ada.socket.emit("bomb", id, { type: "begin" });
    await ada.socket.timeout(1000).emitWithAck("enter", { type: "create" });
    assert.equal(host.view().bomb?.phase, "setup", "Nur der Gastgeber macht scharf");
    host.socket.emit("bomb", id, { type: "begin" });
    await t.waitFor(() => assert.equal(ben.view().bomb?.phase, "intro"));
    const tv = host.view().bomb!;
    assert.equal(tv.hard, false);
    assert.equal(tv.rules?.length, 2);
    assert.equal(tv.module, undefined);
    assert.equal(tv.badge, undefined);
    for (const pad of [ada, ben]) {
      const v = pad.view().bomb!;
      assert(v.module && v.badge);
      assert.equal(v.rules, undefined, "Regeln nur am Fernseher");
      assert.equal(v.open, undefined);
      assert.equal(v.solutions, undefined);
    }
    assert.notDeepEqual(ada.view().bomb!.badge, ben.view().bomb!.badge);
    const late = await enter({ type: "join", code, name: "Cem" });
    assert(late.view().bomb && !late.view().bomb!.module);
    const resumed = await enter({ type: "resume", token: ada.token });
    assert.deepEqual(resumed.view().bomb!.module, ada.view().bomb!.module);
    await t.waitFor(
      () => assert.equal(resumed.view().bomb?.phase, "armed"),
      { timeout: 5000 },
    );
    const badges = new Map<number, Badge>([
      [1, resumed.view().bomb!.badge!],
      [2, ben.view().bomb!.badge!],
    ]);
    const rule = host.view().bomb!.rules!.find((r) => r.seat === 1)!.rule;
    const move = answer(
      { seat: 1, rule, module: resumed.view().bomb!.module! },
      badges,
    );
    assert(move, "TV-Regel und Handy-Infos reichen zur Lösung");
    const game = resumed.view().bomb!;
    resumed.socket.emit("defuse", game.id, game.stage, move);
    await t.waitFor(() =>
      assert.equal(host.view().bomb?.team.find((m) => m.seat === 1)?.solved, true),
    );
    assert.equal(host.view().bomb?.strikes, 0);
  },
);

test(
  "Bombenentschärfung mit acht Handys: jeder ein Modul, TV ohne Geheimnisse",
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
      const result: Reply = await socket.timeout(1500).emitWithAck("enter", action);
      if ("error" in result) throw Error(result.error);
      return { socket, token: result.token, view: () => latest ?? result.view };
    }
    const host = await enter({ type: "create" });
    const code = host.view().code;
    const pads: Awaited<ReturnType<typeof enter>>[] = [];
    for (const name of ["Ada", "Ben", "Cem", "Dana", "Eli", "Finn", "Gül", "Hannelore-Sophie"])
      pads.push(await enter({ type: "join", code, name }));
    host.socket.emit("start", null, "bomb");
    await t.waitFor(() => assert.equal(host.view().bomb?.phase, "setup"));
    const { id } = host.view().bomb!;
    host.socket.emit("bomb", id, { type: "setup", hard: true });
    host.socket.emit("bomb", id, { type: "begin" });
    await t.waitFor(() => assert(pads.every((p) => p.view().bomb?.module)));
    const tv = host.view().bomb!;
    assert.equal(tv.hard, true);
    assert.equal(tv.team.length, 8);
    assert.equal(tv.rules?.length, 8);
    assert.equal(tv.module, undefined);
    assert.equal(tv.badge, undefined);
    assert.deepEqual(tv.open, []);
    const json = JSON.stringify(tv.team);
    for (const secret of ['"tag"', '"symbol"', '"number"', '"digits"', '"keys"', '"badge"'])
      assert(!json.includes(secret), secret);
    for (const m of tv.team) if (m.kind === "wires" || m.kind === "switches") assert(m.shape.tones?.length);
    const badges = pads.map((p) => p.view().bomb!.badge!);
    assert.equal(new Set(badges.map((b) => b.symbol)).size, 8);
    assert.equal(new Set(badges.map((b) => b.number)).size, 8);
    for (const p of pads) {
      const v = p.view().bomb!;
      assert.equal(v.rules, undefined);
      assert.equal(v.open, undefined);
    }
    // Der Host kann nicht entschärfen, nur Teilnehmer.
    await t.waitFor(() => assert.equal(host.view().bomb?.phase, "armed"), { timeout: 5000 });
    const ada = pads[0].view().bomb!;
    const rule = host.view().bomb!.rules!.find((r) => r.seat === 1)!.rule;
    const all = new Map<number, Badge>(pads.map((p, i) => [i + 1, badges[i]]));
    const move = answer({ seat: 1, rule, module: ada.module! }, all)!;
    host.socket.emit("defuse", ada.id, ada.stage, move);
    await host.socket.timeout(1000).emitWithAck("enter", { type: "resume", token: host.token });
    assert.equal(host.view().bomb!.team[0].solved, false);
    // Ein getrenntes Handy: seine Plakette erscheint sofort am TV.
    pads[7].socket.disconnect();
    await t.waitFor(() =>
      assert.deepEqual(host.view().bomb?.open, [{ seat: 8, badge: badges[7] }]),
    );
    pads[0].socket.emit("defuse", ada.id, ada.stage, move);
    await t.waitFor(() => assert.equal(host.view().bomb?.team[0].solved, true));
    assert.equal(host.view().bomb?.flash?.move, move.kind);
    // Drei Fehler, dann „Neue Bombe“: sofort weiter, mit denselben Regeln.
    for (const seat of [2, 3, 4]) {
      const { module } = pads[seat - 1].view().bomb!;
      const task = { seat, rule: host.view().bomb!.rules!.find((r) => r.seat === seat)!.rule, module: module! };
      pads[seat - 1].socket.emit("defuse", id, 1, moves(module!).find((m) => !accepts(task, all, m))!);
    }
    await t.waitFor(() => assert.equal(host.view().bomb?.outcome, "exploded"));
    host.socket.emit("start", id, "bomb");
    await t.waitFor(() => assert.notEqual(host.view().bomb?.id, id));
    const next = host.view().bomb!;
    assert.deepEqual([next.phase, next.hard, next.team.length], ["intro", true, 7]);
  },
);
