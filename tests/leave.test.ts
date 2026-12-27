import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import { attachLobby, publicBase } from "../src/server/lobby.ts";
import type {
  ClientEvents,
  ServerEvents,
  View,
} from "../src/shared/protocol.ts";

type Kind = NonNullable<Parameters<ClientEvents["start"]>[1]>;
const fields = [
  "duel",
  "quiz",
  "hunt",
  "bomb",
  "tavern",
  "heist",
  "mansion",
  "cah",
  "kniffel",
  "scale",
  "casino",
  "draw",
  "scribble",
  "ice",
  "eyes",
  "potato",
  "pinpoint",
  "stopwatch",
  "blast",
  "slice",
  "monopoly",
  "uno",
  "flags",
  "lookaway",
  "balloon",
  "party",
] as const;
const running = (view?: View) => fields.find((f) => view?.[f]);

// Einstellungsmenü: Der Host beendet jedes Spiel vorzeitig, sonst niemand.
test(
  "Host beendet jedes laufende Spiel vorzeitig und kehrt zur Spielauswahl zurück",
  { timeout: 30000 },
  async (t) => {
    const server = createServer();
    const lobby = attachLobby(server, publicBase(3000, "https://party.example/"));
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
    async function join(count: number) {
      const open = () => {
        const socket: Socket<ServerEvents, ClientEvents> = io(url, {
          forceNew: true,
          reconnection: false,
        });
        clients.push(socket);
        return socket;
      };
      const host = open();
      const seen: { view?: View } = {};
      host.on("view", (v) => (seen.view = v));
      const made = await host.timeout(3000).emitWithAck("enter", { type: "create" });
      assert(!("error" in made));
      const players = [];
      for (let i = 0; i < count; i++) {
        const socket = open();
        const joined = await socket
          .timeout(3000)
          .emitWithAck("enter", { type: "join", code: made.view.code, name: "P" + i });
        assert(!("error" in joined));
        players.push(socket);
      }
      return { host, players, seen };
    }

    const kinds: [Kind, number][] = [
      ["duel", 2],
      ["quiz", 2],
      ["estimate", 2],
      ["bomb", 2],
      ["tavern", 2],
      ["hunt", 2],
      ["heist", 2],
      ["ghost-mansion", 2],
      ["cah", 3],
      ["kniffel", 2],
      ["scale-guess", 1],
      ["casino", 1],
      ["draw", 3],
      ["scribble", 2],
      ["ice", 2],
      ["eyes", 2],
      ["potato", 2],
      ["pinpoint", 2],
      ["stopwatch", 2],
      ["blast", 2],
      ["slice", 2],
      ["monopoly", 2],
      ["uno", 2],
      ["flags", 2],
      ["lookaway", 2],
      ["balloon", 2],
      ["party", 2],
    ];
    for (const [kind, count] of kinds) {
      await t.test(kind, async () => {
        const { host, players, seen } = await join(count);
        await t.waitFor(() => assert.equal(seen.view?.role, "host"));
        host.emit("start", null, kind);
        await t.waitFor(() => assert(running(seen.view), kind + " läuft nicht"));
        const field = running(seen.view)!;
        const id = seen.view![field]!.id;

        // Spieler dürfen nicht beenden; falsche IDs und Nicht-Strings werden ignoriert.
        for (const socket of players) socket.emit("leave", id);
        host.emit("leave", "falsch");
        host.emit("leave", 42 as unknown as string);
        host.emit("leave", id.toUpperCase() + "x");
        await new Promise((resolve) => setTimeout(resolve, 150));
        assert.equal(seen.view![field]?.id, id, kind + " wurde zu Unrecht beendet");

        host.emit("leave", id);
        await t.waitFor(() => assert.equal(running(seen.view), undefined));
        // Danach kann der Host sofort ein neues Spiel starten (neue ID).
        host.emit("start", null, kind);
        await t.waitFor(() => assert(running(seen.view)));
        assert.notEqual(seen.view![running(seen.view)!]!.id, id);
      });
    }
  },
);
