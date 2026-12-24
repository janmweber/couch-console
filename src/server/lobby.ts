import { categories } from "../shared/protocol.ts";
import { Platformer } from "./platformer.ts";
import { Hunt } from "./hunt.ts";
import { isCharacter } from "../shared/protocol.ts";
import { Quiz } from "./quiz.ts";
import { Duel } from "./duel.ts";
import { Bomb } from "./bomb.ts";
import { Heist } from "./heist.ts";
import { Mansion } from "./mansion.ts";
import { maxPlayers as mansionMax } from "../shared/mansion.ts";
import { maxPlayers as huntMax } from "../shared/hunt.ts";
import { maxPlayers } from "../shared/heist.ts";
import { Cah } from "./cah/cah.ts";
import { minPlayers as cahMin } from "../shared/cah.ts";
import { Tavern } from "./tavern/tavern.ts";
import { Kniffel } from "./kniffel.ts";
import { ScaleGuess } from "./scale.ts";
import { minPlayers as scaleMin } from "../shared/scale.ts";
import { Casino } from "./casino/casino.ts";
import { Draw } from "./draw/draw.ts";
import { minPlayers as drawMin } from "../shared/draw.ts";
import { Ice } from "./ice/ice.ts";
import { randomBytes, randomInt } from "node:crypto";
import { networkInterfaces } from "node:os";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import type { ClientEvents, ServerEvents, View } from "../shared/protocol.ts";

type Connection = Socket<ClientEvents, ServerEvents>;
type Session = {
  character: number;
  room: Room;
  seat: number;
  name: string;
  connection?: Connection;
};
type Room = {
  platformer?: Platformer;
  bomb?: Bomb;
  heist?: Heist;
  mansion?: Mansion;
  tavern?: Tavern;
  cah?: Cah;
  kniffel?: Kniffel;
  scale?: ScaleGuess;
  casino?: Casino;
  draw?: Draw;
  ice?: Ice;
  hunt?: Hunt;
  quiz?: Quiz;
  duel?: Duel;
  code: string;
  members: Session[];
};

export function publicBases(port: number, override?: string) {
  if (override) {
    const url = new URL(override);
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    )
      throw Error("PUBLIC_BASE_URL muss eine HTTP(S)-Adresse ohne Pfad sein.");
    return [url.origin];
  }
  const addresses = Object.entries(networkInterfaces()).flatMap(
    ([name, list]) =>
      (list ?? [])
        .filter(
          (i) =>
            i.family === "IPv4" &&
            !i.internal &&
            !i.address.startsWith("169.254."),
        )
        .map((i) => ({ name, address: i.address })),
  );
  function rank({ name, address }: (typeof addresses)[number]) {
    if (/^(wl|wi-fi|wlan|en0$)/i.test(name)) return 0;
    if (/^(docker|br-|veth|tun|tap|wg|tailscale|utun|vmnet)/i.test(name))
      return 3;
    return /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address) ? 1 : 2;
  }
  const urls = addresses
    .sort((a, b) => rank(a) - rank(b))
    .map(({ address }) => "http://" + address + ":" + port);
  return urls.length ? [...new Set(urls)] : ["http://localhost:" + port];
}

export function publicBase(port: number, override?: string) {
  return publicBases(port, override)[0];
}

export function attachLobby(
  server: HttpServer,
  source: string | (() => string[]),
) {
  let bases = typeof source === "string" ? [source] : source();
  const io = new Server<ClientEvents, ServerEvents>(server);
  const rooms = new Map<string, Room>();
  const sessions = new Map<string, Session>();
  if (typeof source === "function") {
    const refresh = setInterval(() => {
      const next = source();
      if (next.join() === bases.join()) return;
      bases = next;
      console.log("Beitritt", bases[0]);
      for (const room of rooms.values()) {
        const host = room.members[0];
        host?.connection?.emit("view", view(host));
      }
    }, 3000);
    refresh.unref();
    server.once("close", () => clearInterval(refresh));
  }
  function create() {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    let code = "";
    do {
      code = Array.from(
        { length: 5 },
        () => letters[randomInt(letters.length)],
      ).join("");
    } while (rooms.has(code));
    const room: Room = { code, members: [] };
    rooms.set(code, room);
    return room;
  }
  function view({ room, seat }: Session): View {
    const players = room.members
      .slice(1)
      .map(({ name, seat, connection, character }) => ({
        character,
        name,
        seat,
        online: !!connection,
      }));
    const code = room.code;
    return seat === 0
      ? {
          role: "host",
          platformer: room.platformer?.view(seat),
          bomb: room.bomb?.view(seat),
          heist: room.heist?.view(seat),
          mansion: room.mansion?.view(seat),
          tavern: room.tavern?.view(seat),
          cah: room.cah?.view(seat),
          kniffel: room.kniffel?.view(seat),
          scale: room.scale?.view(seat),
          casino: room.casino?.view(seat),
          draw: room.draw?.view(seat),
          ice: room.ice?.view(seat),
          hunt: room.hunt?.view(seat),
          duel: room.duel?.view(),
          quiz: room.quiz?.view(seat),
          code,
          link: bases[0] + "/join/" + code,
          alternatives: bases.slice(1).map((base) => base + "/join/" + code),
          players,
        }
      : {
          role: "player",
          platformer: room.platformer?.view(seat),
          bomb: room.bomb?.view(seat),
          heist: room.heist?.view(seat),
          mansion: room.mansion?.view(seat),
          tavern: room.tavern?.view(seat),
          cah: room.cah?.view(seat),
          kniffel: room.kniffel?.view(seat),
          scale: room.scale?.view(seat),
          casino: room.casino?.view(seat),
          draw: room.draw?.view(seat),
          ice: room.ice?.view(seat),
          hunt: room.hunt?.view(seat),
          duel: room.duel?.view(),
          quiz: room.quiz?.view(seat),
          code,
          player: players[seat - 1],
          count: players.length,
        };
  }
  function update(room: Room) {
    room.heist?.sync();
    room.mansion?.sync();
    room.hunt?.sync();
    for (const member of room.members)
      member.connection?.emit("view", view(member));
  }
  io.on("connection", (socket) => {
    let active: Session | undefined;
    socket.on("enter", (action, reply) => {
      if (typeof reply !== "function") return;
      if (active) return reply({ error: "Bereits verbunden." });
      let token: string;
      let session: Session;
      if (action?.type === "resume") {
        const existing = sessions.get(action.token);
        if (!existing)
          return reply({
            error: "Sitzung abgelaufen. Bitte erneut beitreten.",
          });
        token = action.token;
        session = existing;
      } else {
        let room: Room;
        let name = "";
        if (action?.type === "create") room = create();
        else if (action?.type === "join") {
          const found =
            typeof action.code === "string" &&
            rooms.get(action.code.trim().toUpperCase());
          if (!found)
            return reply({ error: "Raum nicht gefunden. Prüfe den Raumcode." });
          if (found.members.length >= 9)
            return reply({
              error: "Dieser Raum ist voll. Alle acht Plätze sind belegt.",
            });
          name = typeof action.name === "string" ? action.name.trim() : "";
          if (!name || name.length > 20)
            return reply({
              error: "Gib einen Namen mit 1 bis 20 Zeichen ein.",
            });
          room = found;
        } else return reply({ error: "Ungültige Anfrage." });
        token = randomBytes(32).toString("hex");
        session = {
          room,
          name,
          seat: room.members.length,
          character:
            action.type === "join" && isCharacter(action.character)
              ? action.character
              : Math.max(0, room.members.length - 1),
        };
        room.members.push(session);
        sessions.set(token, session);
      }
      active = session;
      const previous = session.connection;
      session.connection = socket;
      previous?.disconnect(true);
      session.room.platformer?.connectionChanged(session.seat);
      reply({ token, view: view(session) });
      update(session.room);
    });
    socket.on("character", (value) => {
      if (active?.connection !== socket || !active.seat || !isCharacter(value))
        return;
      const room = active.room;
      if (room.platformer || room.quiz || room.duel || room.hunt || room.bomb || room.tavern || room.heist || room.mansion || room.cah || room.kniffel || room.scale || room.casino || room.draw || room.ice) return;
      active.character = value;
      update(room);
    });
    socket.on("start", (previousId, kind = "duel", topics, hard) => {
      if (active?.connection !== socket || active.seat !== 0) return;
      const room = active.room;
      const previous =
        room.platformer ?? room.duel?.state ?? room.quiz ?? room.hunt ?? room.bomb ?? room.tavern ?? room.heist ?? room.mansion ?? room.cah ?? room.kniffel ?? room.scale ?? room.casino ?? room.draw ?? room.ice;
      if (
        (previous?.id ?? null) !== previousId ||
        (previous &&
          previous.phase !== "finished" &&
          // Mitten in einer Rotationsserie darf der Host nach der Auflösung zurück in die Auswahl.
          !(previous === room.heist && room.heist.leavable()) &&
          // Spukvilla und Lampionjagd: auch aus dem Setup heraus zurück zur Auswahl.
          !(previous === room.mansion && room.mansion.leavable()) &&
          !(previous === room.hunt && room.hunt.leavable()) &&
          !(previous === room.casino && room.casino.leavable()))
      )
        return;
      if (kind === "lobby") {
        room.ice?.dispose();
        delete room.ice;
        room.draw?.dispose();
        delete room.draw;
        room.casino?.dispose();
        delete room.casino;
        room.scale?.dispose();
        delete room.scale;
        room.kniffel?.dispose();
        delete room.kniffel;
        room.cah?.dispose();
        delete room.cah;
        room.heist?.dispose();
        delete room.heist;
        room.mansion?.dispose();
        delete room.mansion;
        room.hunt?.dispose();
        delete room.hunt;
        delete room.platformer;
        delete room.tavern;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        update(room);
        return;
      }
      if (
        kind !== "platformer" &&
        kind !== "hunt" &&
        kind !== "quiz" &&
        kind !== "estimate" &&
        kind !== "duel" &&
        kind !== "bomb" &&
        kind !== "tavern" &&
        kind !== "heist" &&
        kind !== "ghost-mansion" &&
        kind !== "cah" &&
        kind !== "kniffel" &&
        kind !== "scale-guess" &&
        kind !== "casino" &&
        kind !== "draw" &&
        kind !== "ice"
      )
        return;
      const players = room.members.slice(1).filter((p) => p.connection);
      if (kind === "platformer") {
        if (players.length !== 1) return;
        room.ice?.dispose();
        delete room.ice;
        room.draw?.dispose();
        delete room.draw;
        room.casino?.dispose();
        delete room.casino;
        room.scale?.dispose();
        delete room.scale;
        room.kniffel?.dispose();
        delete room.kniffel;
        room.cah?.dispose();
        delete room.cah;
        room.heist?.dispose();
        delete room.heist;
        room.mansion?.dispose();
        delete room.mansion;
        room.hunt?.dispose();
        delete room.hunt;
        delete room.tavern;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        room.platformer = new Platformer(
          players[0].seat,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
        );
        update(room);
        return;
      }
      if (players.length < (kind === "cah" ? cahMin : kind === "draw" ? drawMin : kind === "scale-guess" ? scaleMin : kind === "casino" ? 1 : 2)) return;
      if (
        (kind === "quiz" || kind === "estimate" || kind === "duel") &&
        topics !== undefined &&
        (!Array.isArray(topics) ||
          topics.length > categories.length ||
          new Set(topics).size !== topics.length ||
          !topics.every((t) => categories.includes(t)))
      )
        return;
      // Ab hier ist die Anfrage gültig; erst jetzt werden die alten Spiele abgeräumt.
      delete room.platformer;
      const previousHeist = room.heist;
      previousHeist?.dispose();
      delete room.heist;
      const previousMansion = room.mansion;
      previousMansion?.dispose();
      delete room.mansion;
      const previousHunt = room.hunt;
      previousHunt?.dispose();
      delete room.hunt;
      const previousCah = room.cah;
      previousCah?.dispose();
      delete room.cah;
      const previousKniffel = room.kniffel;
      previousKniffel?.dispose();
      delete room.kniffel;
      const previousScale = room.scale;
      previousScale?.dispose();
      delete room.scale;
      const previousCasino = room.casino;
      previousCasino?.dispose();
      delete room.casino;
      const previousDraw = room.draw;
      previousDraw?.dispose();
      delete room.draw;
      const previousIce = room.ice;
      previousIce?.dispose();
      delete room.ice;
      if (kind === "ice") {
        delete room.tavern;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        room.ice = new Ice(
          () =>
            room.members
              .slice(1)
              .map(({ seat, name, character }) => ({ seat, name, character })),
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          previousIce?.carry(),
        );
        update(room);
        return;
      }
      if (kind === "draw") {
        delete room.tavern;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        room.draw = new Draw(
          players,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          previousDraw?.carry(),
        );
        update(room);
        return;
      }
      if (kind === "casino") {
        delete room.tavern;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        room.casino = new Casino(
          () =>
            room.members
              .slice(1)
              .map(({ seat, name, character }) => ({ seat, name, character })),
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          previousCasino?.carry(),
        );
        update(room);
        return;
      }
      if (kind === "scale-guess") {
        delete room.tavern;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        room.scale = new ScaleGuess(
          () =>
            room.members
              .slice(1)
              .map(({ seat, name, character }) => ({ seat, name, character })),
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          previousScale?.carry(),
        );
        update(room);
        return;
      }
      if (kind === "kniffel") {
        delete room.tavern;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        room.kniffel = new Kniffel(
          players,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          previousKniffel?.setup,
        );
        update(room);
        return;
      }
      if (kind === "cah") {
        delete room.tavern;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        room.cah = new Cah(
          players,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          previousCah?.carry(),
        );
        update(room);
        return;
      }
      if (kind === "tavern") {
        const previousSetup = room.tavern?.setup;
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        room.tavern = new Tavern(
          players,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          previousSetup,
        );
        update(room);
        return;
      }
      delete room.tavern;
      if (kind === "ghost-mansion") {
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        // Höchstens sechs spielen mit, die übrigen schauen zu. Revanche: nächster Geist nach Sitz,
        // Karte, Dauer und Rotation bleiben erhalten.
        const cast = players.slice(0, mansionMax);
        const last = previousMansion?.ghost ?? 0;
        const next = cast.find((p) => p.seat > last) ?? cast[0];
        const settings = previousMansion?.setup;
        room.mansion = new Mansion(
          cast,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          {
            ghost: next.seat,
            map: previousMansion?.map,
            seconds: settings?.seconds,
            manual: settings?.manual,
            rotation: settings?.rotation ?? true,
          },
          players.slice(mansionMax).map((p) => p.seat),
          () =>
            room.members
              .slice(1)
              .map(({ seat, name, character }) => ({ seat, name, character })),
        );
        update(room);
        return;
      }
      if (kind === "heist") {
        delete room.bomb;
        delete room.quiz;
        delete room.duel;
        // Höchstens sechs spielen mit, die übrigen schauen zu. Revanche: nächster Dieb nach Sitz.
        const cast = players.slice(0, maxPlayers);
        const last = previousHeist?.thief ?? 0;
        const next = cast.find((p) => p.seat > last) ?? cast[0];
        const settings = previousHeist?.setup;
        room.heist = new Heist(
          cast,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          {
            thief: next.seat,
            // Einstellungen der letzten Serie bleiben bei der Revanche erhalten; Rotation ist Standard.
            map: previousHeist?.map,
            seconds: settings?.seconds,
            target: settings?.target,
            rotation: settings?.rotation ?? true,
          },
          players.slice(maxPlayers).map((p) => p.seat),
          () =>
            room.members
              .slice(1)
              .map(({ seat, name, character }) => ({ seat, name, character })),
        );
        update(room);
        return;
      }
      if (kind === "bomb") {
        delete room.quiz;
        delete room.duel;
        room.bomb = new Bomb(
          players,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          hard === true,
        );
        update(room);
        return;
      }
      delete room.bomb;
      if (kind === "hunt") {
        delete room.duel;
        delete room.quiz;
        // Höchstens fünf spielen mit, die übrigen schauen zu. Revanche: nächster Läufer nach Sitz,
        // Arena, Dauer und Zonen-Hinweise bleiben erhalten.
        const cast = players.slice(0, huntMax);
        const last = previousHunt?.runner ?? 0;
        const next = cast.find((p) => p.seat > last) ?? cast[0];
        const settings = previousHunt?.setup;
        room.hunt = new Hunt(
          cast,
          () => update(room),
          (seat) => !!room.members[seat]?.connection,
          {
            runner: next.seat,
            arena: previousHunt?.arena,
            seconds: settings?.seconds,
            manual: settings?.manual,
            hints: settings?.hints,
            rotation: settings?.rotation,
          },
          players.slice(huntMax).map((p) => p.seat),
          () =>
            room.members
              .slice(1)
              .map(({ seat, name, character }) => ({ seat, name, character })),
        );
        update(room);
        return;
      }
      const previousQuiz = room.quiz;
      delete room.duel;
      delete room.quiz;
      if (kind !== "duel")
        room.quiz = new Quiz(
          players,
          () => update(room),
          kind,
          topics,
          previousQuiz,
        );
      else room.duel = new Duel(players, () => update(room));
      update(room);
    });
    // Einstellungsmenü: Der Host beendet das laufende Spiel jederzeit und kehrt zur Spielauswahl zurück.
    socket.on("leave", (id) => {
      if (active?.connection !== socket || active.seat !== 0) return;
      const room = active.room;
      const current =
        room.platformer ?? room.duel?.state ?? room.quiz ?? room.hunt ?? room.bomb ?? room.tavern ?? room.heist ?? room.mansion ?? room.cah ?? room.kniffel ?? room.scale ?? room.casino ?? room.draw ?? room.ice;
      if (!current || typeof id !== "string" || current.id !== id) return;
      room.platformer?.dispose();
      room.duel?.dispose();
      room.quiz?.dispose();
      room.hunt?.dispose();
      room.bomb?.dispose();
      room.tavern?.dispose();
      room.heist?.dispose();
      room.mansion?.dispose();
      room.cah?.dispose();
      room.kniffel?.dispose();
      room.scale?.dispose();
      room.casino?.dispose();
      room.draw?.dispose();
      room.ice?.dispose();
      delete room.ice;
      delete room.draw;
      delete room.casino;
      delete room.scale;
      delete room.kniffel;
      delete room.cah;
      delete room.platformer;
      delete room.duel;
      delete room.quiz;
      delete room.hunt;
      delete room.bomb;
      delete room.tavern;
      delete room.heist;
      delete room.mansion;
      update(room);
    });
    socket.on("platformer", (id, command) => {
      if (active?.connection !== socket || active.seat !== 0) return;
      const room = active.room;
      const game = room.platformer;
      if (!game || game.id !== id || game.phase !== "brief") return;
      if (command === "begin") game.begin();
      if (command === "back") {
        delete room.platformer;
        update(room);
      }
    });
    socket.on("platformerInput", (id, attempt, mask) => {
      if (active?.connection !== socket) return;
      active.room.platformer?.input(active.seat, id, attempt, mask);
    });
    socket.on("hunt", (id, round, cmd) => {
      if (active?.connection !== socket) return;
      active.room.hunt?.command(active.seat, id, round, cmd);
    });
    socket.on("huntStick", (id, round, x, y) => {
      if (active?.connection !== socket || !active.seat) return;
      active.room.hunt?.stick(active.seat, id, round, x, y);
    });
    socket.on("answer", (id, round, choice) => {
      if (active?.connection === socket)
        active.room.quiz?.answer(active.seat, id, round, choice);
    });
    socket.on("heist", (id, round, cmd) => {
      if (active?.connection !== socket) return;
      const room = active.room,
        game = room.heist;
      if (!game) return;
      if (
        active.seat === 0 &&
        game.id === id &&
        game.phase === "setup" &&
        (cmd as { type?: unknown } | undefined)?.type === "back"
      ) {
        delete room.heist;
        update(room);
        return;
      }
      game.command(active.seat, id, round, cmd);
    });
    socket.on("mansion", (id, round, cmd) => {
      if (active?.connection !== socket) return;
      active.room.mansion?.command(active.seat, id, round, cmd);
    });
    socket.on("mansionStick", (id, round, x, y) => {
      if (active?.connection !== socket || !active.seat) return;
      active.room.mansion?.stick(active.seat, id, round, x, y);
    });
    socket.on("defuse", (id, stage, move) => {
      if (active?.connection === socket && active.seat)
        active.room.bomb?.move(active.seat, id, stage, move);
    });
    socket.on("tavern", (id, turn, action) => {
      if (active?.connection !== socket) return;
      const room = active.room,
        game = room.tavern;
      if (!game || game.id !== id) return;
      if (
        active.seat === 0 &&
        game.phase === "setup" &&
        (action as { type?: unknown } | null)?.type === "back"
      ) {
        delete room.tavern;
        update(room);
        return;
      }
      game.act(active.seat, turn, action);
    });
    socket.on("cah", (id, step, action) => {
      if (active?.connection !== socket) return;
      const game = active.room.cah;
      if (game && game.id === id) game.act(active.seat, step, action);
    });
    socket.on("kniffel", (id, step, action) => {
      if (active?.connection !== socket) return;
      const game = active.room.kniffel;
      if (game && game.id === id) game.act(active.seat, step, action, active);
    });
    socket.on("scale", (id, step, action) => {
      if (active?.connection !== socket) return;
      const game = active.room.scale;
      if (game && game.id === id) game.act(active.seat, step, action);
    });
    socket.on("casino", (id, step, action) => {
      if (active?.connection !== socket) return;
      const game = active.room.casino;
      if (game && game.id === id) game.act(active.seat, step, action);
    });
    socket.on("draw", (id, step, action) => {
      if (active?.connection !== socket) return;
      const game = active.room.draw;
      if (game && game.id === id) game.act(active.seat, step, action);
    });
    socket.on("ice", (id, round, cmd) => {
      if (active?.connection !== socket) return;
      active.room.ice?.command(active.seat, id, round, cmd);
    });
    socket.on("iceStick", (id, round, x, y) => {
      if (active?.connection !== socket || !active.seat) return;
      active.room.ice?.stick(active.seat, id, round, x, y);
    });
    socket.on("press", (id, round) => {
      if (active?.connection === socket)
        active.room.duel?.press(active.seat, id, round);
    });
    socket.on("disconnect", () => {
      if (active?.connection !== socket) return;
      active.connection = undefined;
      active.room.platformer?.connectionChanged(active.seat);
      update(active.room);
    });
  });
  return io;
}
