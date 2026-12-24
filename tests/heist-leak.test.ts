// Anti-Cheat-Beweis (Spec 4.2, M4): Nichtinterferenz, Wertsuche, Schema, Socket-Frames und Frequenz.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { io, type Socket } from "socket.io-client";
import {
  depth,
  width,
  type HeistMap,
  type HeistPublic,
  type HeistThief,
} from "../src/shared/heist.ts";
import { mapKeys } from "../src/shared/heistMaps.ts";
import { Heist } from "../src/server/heist.ts";
import { attachLobby } from "../src/server/lobby.ts";
import type { Action, ClientEvents, Reply, ServerEvents, View } from "../src/shared/protocol.ts";

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const players = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));

// --- Schema: Whitelist der öffentlichen Felder -------------------------------------------------
// Ein neues Feld in projectPublic muss hier bewusst eingetragen werden.
const publicKeys = new Set([
  "role", "id", "map", "phase", "round", "rounds", "tick", "seconds", "paused", "waited", "target",
  "loot", "exitOpen", "charges", "maxCharges", "lock", "duck", "doors", "lights", "cams", "lasers",
  "guards", "alarm", "pings", "exposed", "ticker", "members", "watchers", "setup", "board", "ready",
  "timeLeft", "next", "outcome", "reveal",
]);
const secretKeys = ["self", "route", "waypoints", "entry", "entries", "ownDecoys", "decoys", "jams"];

// Alle Fundstellen der Schlüssel "col"/"row" außerhalb von Pings, Wachen und Auflösung.
function positions(value: unknown, path = ""): string[] {
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => {
    if (!path && (key === "pings" || key === "guards" || key === "reveal")) return [];
    if (key === "col" || key === "row") return [path + "." + key];
    return positions(child, path + "." + key);
  });
}
function keysDeep(value: unknown, out = new Set<string>()) {
  if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value)) {
      out.add(key);
      keysDeep(child, out);
    }
  return out;
}

function checkPublic(v: HeistPublic, where: string, self?: { x: number; z: number }) {
  assert.notEqual(v.role as string, "thief", where);
  for (const key of Object.keys(v)) assert(publicKeys.has(key), where + ": unbekanntes Feld " + key);
  const found = keysDeep(v);
  for (const key of secretKeys) assert(!found.has(key), where + ": geheimes Feld " + key);
  assert.deepEqual(positions(v), [], where);
  const revealed = v.phase === "result" || v.phase === "finished";
  if (!revealed) {
    assert.equal(v.reveal, undefined, where);
    assert.equal(v.next, undefined, where);
  }
  for (const p of v.pings)
    assert(Number.isInteger(p.col) && Number.isInteger(p.row), where + ": Ping nicht auf Kachel");
  // Exakte Koordinaten: nur in Takten, in denen ein Kegel den Dieb trifft.
  if (!self || v.exposed || revealed) return;
  // Scheinwerfer, Kameras und Wachen hängen nachweislich nicht am Dieb (Nichtinterferenz);
  // ihre Winkel und Kachelmitten würden nur zufällig kollidieren.
  const json = JSON.stringify({ ...v, lights: 0, cams: 0, guards: 0 });
  for (const c of [self.x, self.z]) {
    if (Number.isInteger(c * 2)) continue;
    assert(!new RegExp("[:,\\[]" + String(c).replace(".", "\\.") + "[,}\\]]").test(json), where + ": Koordinate " + c);
  }
}

// --- 1. Nichtinterferenz ------------------------------------------------------------------------
test("Nichtinterferenz: zufällige verborgene Wege ändern kein Byte und keinen Takt der öffentlichen Sicht", () => {
  let compared = 0,
    resets = 0,
    diverged = 0;
  for (const map of mapKeys as HeistMap[])
    for (let seed = 1; seed <= 60; seed++) {
      const shared = random(seed * 31);
      const size = 2 + Math.floor(shared() * 5);
      const watchers = size === 6 ? [7, 8] : [];
      const worlds = [random(seed * 101), random(seed * 977)].map((own) => {
        let frames = 0;
        const h = new Heist(
          players(size),
          () => frames++,
          () => true,
          { thief: 1, manual: true, map, target: 4, seconds: 240 },
          watchers,
        );
        h.command(0, h.id, 1, { type: "begin" });
        return { h, own, frames: () => frames };
      });
      const [a, b] = worlds;
      const seats = [0, ...a.h.security().map((m) => m.seat), ...watchers, 99];
      const me = (h: Heist) => h.view(1) as HeistThief;
      // Ereignisse, die öffentlich sein dürfen: ab dann dürfen sich die Welten unterscheiden.
      const event = (h: Heist) => {
        const v = me(h);
        return !!v.exposed || v.pings.length > 0 || v.loot.some(Boolean) || v.charges < v.maxCharges ||
          (h.phase !== "brief" && h.phase !== "heist");
      };
      const thiefMoves = () => {
        for (const w of worlds) {
          if (w.h.phase === "brief" && w.own() < 0.05)
            w.h.command(1, w.h.id, 1, { type: "entry", entry: Math.floor(w.own() * w.h.g.entries.length) });
          if (w.own() < 0.1)
            w.h.command(1, w.h.id, 1, {
              type: "route",
              to: [[Math.floor(w.own() * width), Math.floor(w.own() * depth)]],
            });
          if (w.own() < 0.01) w.h.command(1, w.h.id, 1, { type: "stop" });
        }
      };
      for (let n = 0; n < 600; n++) {
        const commands: [number, unknown][] = [];
        for (const m of a.h.security()) {
          const owned = a.h.assignment.get(m.seat) ?? [];
          if (owned.includes("S1") && shared() < 0.01)
            commands.push([m.seat, { type: "aim", light: "S1", angle: shared() * 6.3 }]);
          if (owned.includes("T") && shared() < 0.1) {
            // Gern die Tür, in der der Dieb von Welt A steht: Für B und das Publikum ändert das nichts.
            const self = me(a.h).self;
            const standing = self
              ? a.h.g.doors.findIndex((d) => d.col === Math.floor(self.x) && d.row === Math.floor(self.z))
              : -1;
            commands.push([m.seat, { type: "lock", door: standing >= 0 ? standing : Math.floor(shared() * 6) }]);
          }
          if (owned.includes("K") && shared() < 0.03)
            commands.push([m.seat, { type: "focus", camera: a.h.cams[0].id, angle: shared() * 6.3 - 3.15 }]);
          if (owned.includes("L") && shared() < 0.02)
            commands.push([m.seat, { type: "laser", pattern: ["A", "B", "Takt"][Math.floor(shared() * 3)] }]);
          if (owned.includes("W") && shared() < 0.03)
            commands.push([
              m.seat,
              { type: "send", guard: Math.floor(shared() * a.h.guards.length), to: [Math.floor(shared() * width), Math.floor(shared() * depth)] },
            ]);
        }
        const before = me(a.h).self;
        thiefMoves();
        for (const w of worlds) {
          for (const [seat, cmd] of commands) w.h.command(seat, w.h.id, 1, cmd);
          w.h.step();
        }
        if (event(a.h) || event(b.h)) {
          diverged++;
          break;
        }
        const after = me(a.h).self;
        if (before && after && Math.hypot(after.x - before.x, after.z - before.z) > 0.5) resets++;
        for (const seat of seats) {
          const [x, y] = worlds.map((w) => JSON.stringify(w.h.view(seat)).replaceAll(w.h.id, "ID"));
          assert.equal(x, y, map + " seed " + seed + " tick " + n + " seat " + seat);
        }
        assert.equal(a.frames(), b.frames(), "Takt verrät den Dieb");
        compared++;
      }
    }
  assert(compared > 10000, "nur " + compared + " Takte verglichen");
  assert(resets > 0, "nie in einer Tür zurückgesetzt");
  assert(diverged > 0);
});

// --- 2./3. Wertsuche und Schema über eine ganze Rotationsserie ------------------------------------
test("Wertsuche und Schema: ganze Serie mit Rotation und Zuschauern auf beiden Karten", () => {
  const seen = { exposed: 0, rounds: 0, decoys: 0, phases: new Set<string>() };
  for (const map of mapKeys as HeistMap[]) {
    const rnd = random(map.length * 1234);
    const pick = (n: number) => Math.floor(rnd() * n);
    const h = new Heist(players(6), () => {}, () => true, { thief: 1, manual: true, map, rotation: true, target: 2 }, [7, 8]);
    h.command(0, h.id, 1, { type: "begin" });
    const seats = () => [0, 2, 3, 4, 5, 6, 7, 8, 1, 99].filter((s) => s !== h.thief);
    for (let n = 0; n < 40000 && h.phase !== "finished"; n++) {
      if (h.phase === "result" && h.ready) h.command(0, h.id, h.round, { type: "next" });
      const thief = h.thief;
      const send = (seat: number, cmd: unknown) => h.command(seat, h.id, h.round, cmd);
      if (h.phase === "brief" && rnd() < 0.05) send(thief, { type: "entry", entry: pick(h.g.entries.length) });
      if (h.phase === "heist") {
        if (rnd() < 0.05) {
          const vitrine = h.g.vitrines[pick(5)];
          send(thief, { type: "route", to: [rnd() < 0.5 ? [vitrine.col, vitrine.row] : [pick(width), pick(depth)]] });
        }
        if (rnd() < 0.02) send(thief, { type: "sprint", on: rnd() < 0.5 });
        if (rnd() < 0.003) send(thief, { type: "decoy", room: h.g.def.rooms[pick(h.g.def.rooms.length)].name });
        if (rnd() < 0.003) send(thief, { type: "jam", target: h.g.def.cameras[0].id });
      }
      for (const m of h.security()) {
        if (rnd() < 0.01) send(m.seat, { type: "aim", light: rnd() < 0.5 ? "S1" : "S2", angle: rnd() * 6.3 });
        if (rnd() < 0.01) send(m.seat, { type: "lock", door: pick(6) });
      }
      h.step();
      const self = (h.view(h.thief) as HeistThief).self;
      seen.phases.add(h.phase);
      for (const seat of seats()) {
        const v = h.view(seat) as HeistPublic;
        checkPublic(v, map + " Runde " + h.round + " tick " + n + " seat " + seat, self);
        if (v.exposed) seen.exposed++;
      }
      seen.rounds = Math.max(seen.rounds, h.round);
    }
    assert.equal(h.phase, "finished", "Serie kommt zum Ende");
    assert.equal(h.thieves.length, 8, "jeder genau einmal Dieb");
    assert.equal(new Set(h.thieves).size, 8);
  }
  assert(seen.exposed > 0, "Szenario enthält Erfassungen");
  assert(seen.rounds === 8);
  for (const phase of ["brief", "heist", "result", "finished"]) assert(seen.phases.has(phase), phase);
});

// --- 4./5. Echte Sockets: alle Frames einer Runde, Wiederverbinden und Frequenz --------------------
test(
  "Socket.IO: ganze Runde mit Wiederverbinden – kein Frame verrät den Dieb, Dieb-Befehle erzeugen keinen",
  { timeout: 30000 },
  async (t) => {
    // Nur der Spieltakt wird gesteuert; Socket.IO arbeitet mit echten Zeitgebern weiter.
    t.mock.timers.enable({ apis: ["setInterval"] });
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
      const result: Reply = await socket.timeout(5000).emitWithAck("enter", action);
      if ("error" in result) throw Error(result.error);
      return { who, socket, token: result.token, view: () => latest ?? result.view };
    }
    type Client = Awaited<ReturnType<typeof enter>>;
    const host = await enter({ type: "create" }, "host");
    const code = host.view().code;
    const ps: Client[] = [];
    for (let i = 0; i < 7; i++) ps.push(await enter({ type: "join", code, name: "P" + i }, "p" + i));
    const everyone = () => [host, ...ps].filter((c) => c.socket.connected);
    // Rundreise je Socket: Alle zuvor gesendeten Frames sind danach angekommen, alle Befehle verarbeitet.
    const settle = () =>
      Promise.all(everyone().map((c) => c.socket.timeout(5000).emitWithAck("enter", { type: "create" })));

    host.socket.emit("start", null, "heist");
    await settle();
    const game = () => host.view().heist!;
    const id = game().id;
    const send = (c: Client, cmd: object) => c.socket.emit("heist", id, game().round, cmd as never);
    send(host, { type: "thief", seat: 1 });
    send(host, { type: "target", target: 2 });
    send(host, { type: "rotation", on: true });
    send(host, { type: "begin" });
    await settle();
    assert.equal(game().phase, "brief");
    let thief = ps[0];
    async function ticks(n: number) {
      for (let i = 0; i < n; i++) {
        t.mock.timers.tick(100);
        if (i % 10 === 9) await settle();
      }
      await settle();
    }

    // Frequenz: Befehle des Diebs erzeugen bei keiner Verbindung einen Frame.
    async function silently(commands: object[]) {
      await settle();
      const before = frames.length;
      for (const cmd of commands) send(thief, cmd);
      await settle();
      await settle();
      assert.equal(frames.length, before, "Dieb-Befehl hat einen Frame erzeugt");
    }
    await silently([{ type: "entry", entry: 0 }, { type: "entry", entry: 1 }, { type: "entry", entry: 0 }]);
    await ticks(120);
    assert.equal(game().phase, "heist");
    await silently([
      { type: "route", to: [[11, 2]] },
      { type: "sprint", on: true },
      { type: "sprint", on: false },
      { type: "stop" },
      { type: "route", to: [[11, 2]] },
    ]);
    await ticks(80);

    // Dieb verliert die Verbindung und kommt mit seinem Token zurück.
    thief.socket.disconnect();
    for (let i = 0; i < 500 && ps[1].view().heist?.members.length === undefined; i++) await settle();
    await settle();
    await ticks(30);
    assert.equal(game().paused, "dieb");
    thief = await enter({ type: "resume", token: thief.token }, "p0");
    ps[0] = thief;
    assert.equal(thief.view().heist?.role, "thief");
    await ticks(10);
    assert.equal(game().paused, undefined);
    await silently([{ type: "route", to: [[11, 11]] }, { type: "decoy", room: game().map === "galerie" ? "Kronsaal" : "" }]);
    await ticks(150);
    await silently([{ type: "route", to: [[3, 3]] }]);
    await ticks(100);
    if (game().phase === "heist") send(host, { type: "abort" });
    await ticks(80);
    assert.equal(game().ready, true);
    send(host, { type: "next" });
    await settle();
    assert.equal(game().phase, "brief");
    assert.equal(game().reveal, undefined, "die alte Spur verschwindet in der neuen Runde");
    await ticks(5);

    // Alle Frames: Koordinaten des Diebs je Takt aus seinen eigenen Frames, verglichen mit allen anderen.
    const self = new Map<string, { x: number; z: number }>();
    for (const f of frames) {
      const v = f.view.heist;
      if (v?.role === "thief" && v.self) self.set(v.round + ":" + v.tick, v.self);
    }
    assert(self.size > 100);
    const counted = { host: 0, security: 0, spectator: 0 };
    for (const f of frames) {
      const v = f.view.heist;
      // Im Setup ist der Dieb noch umwählbar; die Rolle steht erst ab dem Einstieg fest.
      if (!v || v.role === "thief" || v.phase === "setup") continue;
      counted[v.role]++;
      checkPublic(v, f.who + " tick " + v.tick, self.get(v.round + ":" + v.tick));
    }
    assert(counted.host > 300 && counted.security > 1000 && counted.spectator > 300, JSON.stringify(counted));
  },
);
