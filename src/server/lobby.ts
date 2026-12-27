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
import { Scribble } from "./scribble/scribble.ts";
import { Ice } from "./ice/ice.ts";
import { Eyes } from "./eyes/eyes.ts";
import { Potato } from "./potato/potato.ts";
import { Pinpoint } from "./pinpoint/pinpoint.ts";
import { Stopwatch } from "./stopwatch/stopwatch.ts";
import { Blast } from "./blast/blast.ts";
import { Slice } from "./slice/slice.ts";
import { Monopoly } from "./monopoly/monopoly.ts";
import { Uno } from "./uno/uno.ts";
import { Flags } from "./flags/flags.ts";
import { LookAway } from "./lookaway.ts";
import { Balloon } from "./balloon.ts";
import { Party } from "./party/party.ts";
import { randomBytes, randomInt } from "node:crypto";
import { networkInterfaces } from "node:os";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import type { BombView } from "../shared/bomb.ts";
import type {
  BotCommand,
  ClientEvents,
  HostOrder,
  ServerEvents,
  SoundLevels,
  View,
  Who,
} from "../shared/protocol.ts";
import { readMii, type MiiConfig } from "../shared/mii.ts";
import { publicMiiSeats } from "./miiSeats.ts";
import type { AvatarReply } from "../shared/protocol.ts";
import { characters, hostEvents } from "../shared/protocol.ts";
import { deskOf } from "./desk.ts";
import { cryptoRng } from "./tavern/rng.ts";
import { BotManager } from "./bots/manager.ts";
import { botName } from "./bots/names.ts";
import { gameEvents, type GameAction, type GameField } from "./bots/types.ts";

type Connection = Socket<ClientEvents, ServerEvents>;
type Session = {
  character: number;
  mii?: MiiConfig;
  avatarBudget?: { tokens: number; at: number };
  room: Room;
  seat: number;
  name: string;
  connection?: Connection;
  bot?: true; // vom Server gespielt: keine Verbindung, kein Token
};
type Room = {
  bomb?: Bomb;
  heist?: Heist;
  mansion?: Mansion;
  tavern?: Tavern;
  cah?: Cah;
  kniffel?: Kniffel;
  scale?: ScaleGuess;
  casino?: Casino;
  draw?: Draw;
  scribble?: Scribble;
  ice?: Ice;
  eyes?: Eyes;
  potato?: Potato;
  pinpoint?: Pinpoint;
  stopwatch?: Stopwatch;
  blast?: Blast;
  slice?: Slice;
  monopoly?: Monopoly;
  uno?: Uno;
  flags?: Flags;
  lookaway?: LookAway;
  balloon?: Balloon;
  party?: Party;
  hunt?: Hunt;
  quiz?: Quiz;
  duel?: Duel;
  code: string;
  members: Session[];
  bots?: BotManager; // ab dem ersten Bot
  deputy?: Session; // steuert den Raum vom Handy aus wie der Host
  sound?: SoundLevels; // zuletzt vom Fernseher gemeldet
};

const gameFields = [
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
] as const satisfies readonly GameField[];

// Das laufende Spiel. Der Endstand zählt dazu, bis der Host in die Lobby zurückkehrt.
function current(room: Room) {
  for (const field of gameFields) {
    const game = field === "duel" ? room.duel?.state : room[field];
    if (game) return { field, id: game.id, phase: game.phase };
  }
}

// „Online“ aus Sicht der Spiele: Bots sind es immer.
const present = (member?: Session) => !!member && (!!member.bot || !!member.connection);

function readSound(value: unknown): SoundLevels | undefined {
  if (!value || typeof value !== "object") return;
  const { volume, muted, musicVolume, musicMuted } = value as Record<string, unknown>;
  const level = (v: unknown): v is number => typeof v === "number" && v >= 0 && v <= 1;
  if (level(volume) && level(musicVolume) && typeof muted === "boolean" && typeof musicMuted === "boolean")
    return { volume, muted, musicVolume, musicMuted };
}

// Die Plakette eines Bots kann niemand vom Handy ablesen, sie steht deshalb offen am Fernseher.
function bombScreen(bomb: Bomb, bots: readonly number[]): BombView {
  const view = bomb.view(0);
  const open = [...(view.open ?? [])];
  for (const seat of bots) {
    const { badge } = bomb.view(seat);
    if (badge && !open.some((o) => o.seat === seat)) open.push({ seat, badge });
  }
  return { ...view, open };
}

// Ohne laufendes Spiel sitzen Menschen vor Bots, seat bleibt der Index. So verschiebt ein entfernter Bot nie
// einen Menschen. Während einer Partie bleiben die Plätze, wie sie sind, weil das Spiel sie sich gemerkt hat.
function arrange(room: Room) {
  if (current(room)) return;
  const [host, ...rest] = room.members;
  room.members = [host, ...rest.filter((m) => !m.bot), ...rest.filter((m) => m.bot)];
  room.members.forEach((member, seat) => (member.seat = seat));
}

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
  { bots: botsAllowed = true }: { bots?: boolean } = {},
) {
  let bases = typeof source === "string" ? [source] : source();
  const io = new Server<ClientEvents, ServerEvents>(server);
  const rooms = new Map<string, Room>();
  const sessions = new Map<string, Session>();
  server.once("close", () => {
    for (const room of rooms.values()) room.bots?.dispose();
  });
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
  type HostView = Extract<View, { role: "host" }>;
  // Alles, was der Host am Fernseher bedienen kann, für das Handy mit den Host-Rechten.
  function remoteOf(room: Room, screen = view(room.members[0]) as HostView) {
    return {
      tv: !!room.members[0].connection,
      players: screen.players,
      botPace: screen.botPace,
      sound: room.sound,
      desk: deskOf(screen),
    };
  }
  function view(session: Session, screen?: HostView): View {
    const { room, seat } = session;
    const players = room.members
      .slice(1)
      .map((member) => ({
        character: member.character,
        ...(member.mii && { mii: member.mii }),
        name: member.name,
        seat: member.seat,
        online: present(member),
        ...(member.bot && { bot: member.bot }),
        ...(member === room.deputy && { deputy: true as const }),
      }));
    const code = room.code;
    const botSeats = players.filter((p) => p.bot).map((p) => p.seat);
    const bots = botSeats.length ? botSeats : undefined;
    const projected: View = seat === 0
      ? {
          role: "host",
          bomb: room.bomb && bombScreen(room.bomb, botSeats),
          heist: room.heist?.view(seat),
          mansion: room.mansion?.view(seat),
          tavern: room.tavern?.view(seat),
          cah: room.cah?.view(seat),
          kniffel: room.kniffel?.view(seat),
          scale: room.scale?.view(seat),
          casino: room.casino?.view(seat),
          draw: room.draw?.view(seat),
          scribble: room.scribble?.view(seat),
          ice: room.ice?.view(seat),
          eyes: room.eyes?.view(seat),
          potato: room.potato?.view(seat),
          pinpoint: room.pinpoint?.view(seat),
          stopwatch: room.stopwatch?.view(seat),
          blast: room.blast?.view(seat),
          slice: room.slice?.view(seat),
          monopoly: room.monopoly?.view(seat),
          uno: room.uno?.view(seat),
          flags: room.flags?.view(seat),
          lookaway: room.lookaway?.view(seat),
          balloon: room.balloon?.view(seat),
          party: room.party?.view(seat),
          hunt: room.hunt?.view(seat),
          duel: room.duel?.view(),
          quiz: room.quiz?.view(seat),
          code,
          link: bases[0] + "/join/" + code,
          alternatives: bases.slice(1).map((base) => base + "/join/" + code),
          players,
          bots,
          botPace: botsAllowed ? (room.bots?.pace ?? "normal") : undefined,
        }
      : {
          role: "player",
          bomb: room.bomb?.view(seat),
          heist: room.heist?.view(seat),
          mansion: room.mansion?.view(seat),
          tavern: room.tavern?.view(seat),
          cah: room.cah?.view(seat),
          kniffel: room.kniffel?.view(seat),
          scale: room.scale?.view(seat),
          casino: room.casino?.view(seat),
          draw: room.draw?.view(seat),
          scribble: room.scribble?.view(seat),
          ice: room.ice?.view(seat),
          eyes: room.eyes?.view(seat),
          potato: room.potato?.view(seat),
          pinpoint: room.pinpoint?.view(seat),
          stopwatch: room.stopwatch?.view(seat),
          blast: room.blast?.view(seat),
          slice: room.slice?.view(seat),
          monopoly: room.monopoly?.view(seat),
          uno: room.uno?.view(seat),
          flags: room.flags?.view(seat),
          lookaway: room.lookaway?.view(seat),
          balloon: room.balloon?.view(seat),
          party: room.party?.view(seat),
          hunt: room.hunt?.view(seat),
          duel: room.duel?.view(),
          quiz: room.quiz?.view(seat),
          code,
          player: players[seat - 1],
          count: players.length,
          bots,
          ...(session === room.deputy && { remote: remoteOf(room, screen) }),
        };
    if (projected.role === "host") return projected;
    const miis = publicMiiSeats(projected, players);
    return miis ? { ...projected, miis } : projected;
  }
  function update(room: Room) {
    room.heist?.sync();
    room.mansion?.sync();
    room.hunt?.sync();
    // Das Fernsehbild braucht auch das Handy mit den Host-Rechten, gerechnet wird es nur einmal.
    const [host] = room.members;
    const screen = host.connection || room.deputy?.connection ? (view(host) as HostView) : undefined;
    for (const member of room.members)
      member.connection?.emit("view", member === host && screen ? screen : view(member, screen));
    room.bots?.sync();
  }
  // Vollständige Ansicht nur für einen Platz, wenn die Änderung sonst niemanden betrifft.
  function push(room: Room, seat: number) {
    const member = room.members[seat];
    member?.connection?.emit("view", view(member));
  }
  // Bots eines Raums sehen die Ansicht ihres eigenen Platzes, in fünf Spielen auch das Fernsehbild, und handeln
  // über denselben Weg wie ein Handy.
  function botManager(room: Room) {
    const member = (seat: number) => {
      const found = room.members[seat];
      if (!found?.bot) throw Error("Kein Bot auf Platz " + seat);
      return found;
    };
    return new BotManager({
      game: () => current(room),
      seats: () => room.members.filter((m) => m.bot).map((m) => m.seat),
      view: (seat) => view(member(seat)),
      screen: () => view(room.members[0]),
      spoken: () =>
        new Map(
          room.members.flatMap(({ seat }) => {
            const badge = seat ? room.bomb?.view(seat).badge : undefined;
            return badge ? [[seat, badge] as const] : [];
          }),
        ),
      act: (seat, action) => dispatch(member(seat), action),
      tv: () => !!room.members[0]?.connection,
    });
  }
  function manageBots(room: Room, cmd: BotCommand | null | undefined) {
    if (cmd?.type === "pace") {
      if (!room.bots || (cmd.pace !== "normal" && cmd.pace !== "fast")) return;
      room.bots.pace = cmd.pace;
    } else if (current(room)) return;
    else if (cmd?.type === "add") {
      if (room.members.length >= 9) return;
      room.bots ??= botManager(room);
      const players = room.members.slice(1);
      room.members.push({
        room,
        bot: true,
        seat: room.members.length,
        name: botName(players.map((p) => p.name), cryptoRng),
        character: Math.max(0, characters.findIndex((_, id) => !players.some((p) => p.character === id))),
      });
    } else if (cmd?.type === "remove") {
      const gone = room.members.filter((m) => m.bot && (cmd.name === undefined || m.name === cmd.name)).at(-1);
      if (!gone) return;
      room.members = room.members.filter((m) => m !== gone);
      arrange(room);
    } else return;
    update(room);
  }
  // Einziger Weg für Aktionen im Spiel, für Handys wie für Bots. `who` kommt immer aus der Sitzung.
  function dispatch(who: Session, action: GameAction) {
    const { room, seat } = who;
    switch (action[0]) {
      case "hunt": {
        const [, id, round, cmd] = action;
        return room.hunt?.command(seat, id, round, cmd);
      }
      case "huntStick": {
        const [, id, round, x, y] = action;
        if (seat) room.hunt?.stick(seat, id, round, x, y);
        return;
      }
      case "answer": {
        const [, id, round, choice] = action;
        return room.quiz?.answer(seat, id, round, choice);
      }
      case "heist": {
        const [, id, round, cmd] = action;
        const game = room.heist;
        if (!game) return;
        if (
          seat === 0 &&
          game.id === id &&
          game.phase === "setup" &&
          (cmd as { type?: unknown } | undefined)?.type === "back"
        ) {
          delete room.heist;
          arrange(room);
          return update(room);
        }
        return game.command(seat, id, round, cmd);
      }
      case "mansion": {
        const [, id, round, cmd] = action;
        return room.mansion?.command(seat, id, round, cmd);
      }
      case "mansionStick": {
        const [, id, round, x, y] = action;
        if (seat) room.mansion?.stick(seat, id, round, x, y);
        return;
      }
      case "defuse": {
        const [, id, stage, move] = action;
        if (seat) room.bomb?.move(seat, id, stage, move);
        return;
      }
      case "tavern": {
        const [, id, turn, move] = action;
        const game = room.tavern;
        if (!game || game.id !== id) return;
        if (
          seat === 0 &&
          game.phase === "setup" &&
          (move as { type?: unknown } | null)?.type === "back"
        ) {
          delete room.tavern;
          arrange(room);
          return update(room);
        }
        return game.act(seat, turn, move);
      }
      case "cah": {
        const [, id, step, move] = action;
        if (room.cah?.id === id) room.cah.act(seat, step, move);
        return;
      }
      case "kniffel": {
        const [, id, step, move] = action;
        if (room.kniffel?.id === id) room.kniffel.act(seat, step, move, who);
        return;
      }
      case "scale": {
        const [, id, step, move] = action;
        if (room.scale?.id === id) room.scale.act(seat, step, move);
        return;
      }
      case "casino": {
        const [, id, step, move] = action;
        if (room.casino?.id === id) room.casino.act(seat, step, move);
        return;
      }
      case "draw": {
        const [, id, step, move] = action;
        if (room.draw?.id === id) room.draw.act(seat, step, move);
        return;
      }
      case "scribble": {
        const [, id, step, move] = action;
        if (room.scribble?.id === id) room.scribble.act(seat, step, move);
        return;
      }
      case "ice": {
        const [, id, round, cmd] = action;
        return room.ice?.command(seat, id, round, cmd);
      }
      case "eyes": {
        const [, id, step, move] = action;
        if (room.eyes?.id === id) room.eyes.act(seat, step, move);
        return;
      }
      case "potato": {
        const [, id, step, move] = action;
        if (room.potato?.id === id) room.potato.act(seat, step, move);
        return;
      }
      case "pinpoint": {
        const [, id, step, move] = action;
        if (room.pinpoint?.id === id) room.pinpoint.act(seat, step, move);
        return;
      }
      case "stopwatch": {
        const [, id, step, move] = action;
        if (room.stopwatch?.id === id) room.stopwatch.act(seat, step, move);
        return;
      }
      case "blast": {
        const [, id, step, move] = action;
        if (room.blast?.id === id) room.blast.act(seat, step, move);
        return;
      }
      case "slice": {
        const [, id, step, move] = action;
        if (room.slice?.id === id) room.slice.act(seat, step, move);
        return;
      }
      case "monopoly": {
        const [, id, step, move] = action;
        if (room.monopoly?.id === id) room.monopoly.act(seat, step, move);
        return;
      }
      case "uno": {
        const [, id, step, move] = action;
        if (room.uno?.id === id) room.uno.act(seat, step, move);
        return;
      }
      case "flags": {
        const [, id, step, move] = action;
        if (room.flags?.id === id) room.flags.act(seat, step, move);
        return;
      }
      case "lookaway": {
        const [, id, step, move] = action;
        if (room.lookaway?.id === id) room.lookaway.act(seat, step, move);
        return;
      }
      case "balloon": {
        const [, id, step, move] = action;
        if (room.balloon?.id === id) room.balloon.act(seat, step, move);
        return;
      }
      case "party": {
        const [, id, step, move] = action;
        if (room.party?.id === id) room.party.act(seat, step, move);
        return;
      }
      case "iceStick": {
        const [, id, round, x, y] = action;
        if (seat) room.ice?.stick(seat, id, round, x, y);
        return;
      }
      case "press": {
        const [, id, round] = action;
        return room.duel?.press(seat, id, round);
      }
    }
  }
  function start(
    room: Room,
    previousId: Parameters<ClientEvents["start"]>[0],
    kind: Parameters<ClientEvents["start"]>[1] = "duel",
  ) {
    const previous = current(room);
    if (
      (previous?.id ?? null) !== previousId ||
      (previous &&
        previous.phase !== "finished" &&
        // Mitten in einer Rotationsserie darf der Host nach der Auflösung zurück in die Auswahl.
        !(previous.field === "heist" && room.heist?.leavable()) &&
        // Spukvilla und Lampionjagd: auch aus dem Setup heraus zurück zur Auswahl.
        !(previous.field === "mansion" && room.mansion?.leavable()) &&
        !(previous.field === "hunt" && room.hunt?.leavable()) &&
        !(previous.field === "casino" && room.casino?.leavable()))
    )
      return;
    if (kind === "lobby") {
      room.monopoly?.dispose();
      delete room.monopoly;
      room.uno?.dispose();
      delete room.uno;
      room.party?.dispose();
      delete room.party;
      room.blast?.dispose();
      delete room.blast;
      room.lookaway?.dispose();
      delete room.lookaway;
      room.potato?.dispose();
      delete room.potato;
      room.pinpoint?.dispose();
      delete room.pinpoint;
      room.stopwatch?.dispose();
      delete room.stopwatch;
      room.slice?.dispose();
      delete room.slice;
      room.flags?.dispose();
      delete room.flags;
      room.balloon?.dispose();
      delete room.balloon;
      room.eyes?.dispose();
      delete room.eyes;
      room.ice?.dispose();
      delete room.ice;
      room.draw?.dispose();
      delete room.draw;
      room.scribble?.dispose();
      delete room.scribble;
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
      arrange(room);
      update(room);
      return;
    }
    if (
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
      kind !== "scribble" &&
      kind !== "ice" &&
      kind !== "eyes" &&
      kind !== "potato" &&
      kind !== "pinpoint" &&
      kind !== "stopwatch" &&
      kind !== "blast" &&
      kind !== "slice" &&
      kind !== "flags" &&
      kind !== "lookaway" &&
      kind !== "balloon" &&
      kind !== "party" &&
      kind !== "monopoly" &&
      kind !== "uno"
    )
      return;
    const players = room.members.slice(1).filter(present);
    if (players.length < (kind === "cah" ? cahMin : kind === "draw" ? drawMin : kind === "scale-guess" ? scaleMin : kind === "casino" ? 1 : 2)) return;
    // Ab hier ist die Anfrage gültig; erst jetzt werden die alten Spiele abgeräumt.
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
    const previousScribble = room.scribble;
    previousScribble?.dispose();
    delete room.scribble;
    const previousIce = room.ice;
    previousIce?.dispose();
    delete room.ice;
    const previousEyes = room.eyes;
    previousEyes?.dispose();
    delete room.eyes;
    const previousPotato = room.potato;
    previousPotato?.dispose();
    delete room.potato;
    const previousPinpoint = room.pinpoint;
    previousPinpoint?.dispose();
    delete room.pinpoint;
    const previousBalloon = room.balloon;
    previousBalloon?.dispose();
    delete room.balloon;
    const previousStopwatch = room.stopwatch;
    previousStopwatch?.dispose();
    delete room.stopwatch;
    const previousBlast = room.blast;
    previousBlast?.dispose();
    delete room.blast;
    const previousSlice = room.slice;
    previousSlice?.dispose();
    delete room.slice;
    const previousMonopoly = room.monopoly;
    previousMonopoly?.dispose();
    delete room.monopoly;
    const previousUno = room.uno;
    previousUno?.dispose();
    delete room.uno;
    const previousParty = room.party;
    previousParty?.dispose();
    delete room.party;
    if (kind === "monopoly") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      // Flaggen und Look Away werden erst weiter unten abgeräumt.
      room.flags?.dispose();
      delete room.flags;
      room.lookaway?.dispose();
      delete room.lookaway;
      room.monopoly = new Monopoly(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character, bot }) => ({ seat, name, character, bot })),
        () => update(room),
        (seat) => present(room.members[seat]),
        previousMonopoly?.carry(),
      );
      // Die Revanche geht ohne Umweg über das Setup weiter.
      if (previousMonopoly) room.monopoly.act(0, room.monopoly.step, { type: "begin" });
      update(room);
      return;
    }
    if (kind === "uno") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      // Flaggen und Look Away werden erst weiter unten abgeräumt.
      room.flags?.dispose();
      delete room.flags;
      room.lookaway?.dispose();
      delete room.lookaway;
      room.uno = new Uno(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character, bot }) => ({ seat, name, character, bot })),
        () => update(room),
        (seat) => present(room.members[seat]),
        (seat) => push(room, seat),
        previousUno?.carry(),
      );
      // „Nochmal“ geht ohne Umweg über das Setup weiter.
      if (previousUno) room.uno.act(0, room.uno.step, { type: "begin" });
      update(room);
      return;
    }
    if (kind === "party") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      // Flaggen und Look Away werden erst weiter unten abgeräumt.
      room.flags?.dispose();
      delete room.flags;
      room.lookaway?.dispose();
      delete room.lookaway;
      const carry = previousParty?.carry();
      room.party = new Party(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character, bot }) => ({ seat, name, character, bot })),
        () => update(room),
        (seat) => present(room.members[seat]),
        carry,
        cryptoRng,
        (seat) => push(room, seat),
      );
      // „Nochmal“ geht mit denselben Leuten ohne Umweg über das Setup weiter.
      if (carry) room.party.again(carry);
      update(room);
      return;
    }
    if (kind === "blast") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.blast = new Blast(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        previousBlast?.rounds,
      );
      // Die Revanche geht ohne Umweg über das Setup weiter.
      if (previousBlast) room.blast.act(0, room.blast.step, { type: "begin" });
      update(room);
      return;
    }
    if (kind === "slice") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.slice = new Slice(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        previousSlice?.carry(),
      );
      // Die Revanche geht ohne Umweg über das Setup weiter.
      if (previousSlice) room.slice.act(0, room.slice.step, { type: "begin" });
      update(room);
      return;
    }
    const previousFlags = room.flags;
    previousFlags?.dispose();
    delete room.flags;
    if (kind === "flags") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.flags = new Flags(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        (seat) => push(room, seat),
        previousFlags?.carry(),
      );
      // Die Revanche geht ohne Umweg über das Setup weiter.
      if (previousFlags) room.flags.act(0, room.flags.step, { type: "begin" });
      update(room);
      return;
    }
    const previousLook = room.lookaway;
    previousLook?.dispose();
    delete room.lookaway;
    if (kind === "lookaway") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.lookaway = new LookAway(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        previousLook?.carry(),
      );
      // Die Revanche geht ohne Umweg über das Setup weiter.
      if (previousLook) room.lookaway.act(0, room.lookaway.step, { type: "begin" });
      update(room);
      return;
    }
    if (kind === "potato") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.potato = new Potato(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        previousPotato?.mode,
      );
      // „Nochmal“ geht ohne Umweg über das Setup weiter.
      if (previousPotato) room.potato.act(0, room.potato.step, { type: "begin" });
      update(room);
      return;
    }
    if (kind === "pinpoint") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.pinpoint = new Pinpoint(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        (seat) => push(room, seat),
        previousPinpoint?.carry(),
      );
      // Die Revanche geht ohne Umweg über das Setup weiter.
      if (previousPinpoint) room.pinpoint.act(0, room.pinpoint.step, { type: "begin" });
      update(room);
      return;
    }
    if (kind === "stopwatch") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.stopwatch = new Stopwatch(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        previousStopwatch?.carry(),
      );
      // Die Revanche geht ohne Umweg über das Setup weiter.
      if (previousStopwatch) room.stopwatch.act(0, room.stopwatch.step, { type: "begin" });
      update(room);
      return;
    }
    if (kind === "balloon") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.balloon = new Balloon(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        (seat) => push(room, seat),
        previousBalloon?.carry(),
      );
      // Die Revanche geht ohne Umweg über das Setup weiter.
      if (previousBalloon) room.balloon.act(0, room.balloon.step, { type: "begin" });
      update(room);
      return;
    }
    if (kind === "eyes") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.eyes = new Eyes(
        () =>
          room.members
            .slice(1)
            .map(({ seat, name, character }) => ({ seat, name, character })),
        () => update(room),
        (seat) => present(room.members[seat]),
        previousEyes?.carry(),
      );
      // „Nochmal“ geht ohne Umweg über das Setup weiter.
      if (previousEyes) room.eyes.act(0, room.eyes.step, { type: "begin" });
      update(room);
      return;
    }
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
        (seat) => present(room.members[seat]),
        previousIce?.carry(),
      );
      // „Nochmal“ nach einer einzelnen Runde geht ohne Umweg über die Einstellungen weiter.
      if (previousIce?.carry().rounds === 1)
        room.ice.command(0, room.ice.id, 0, { type: "begin" });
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
        (seat) => present(room.members[seat]),
        previousDraw?.carry(),
      );
      update(room);
      return;
    }
    if (kind === "scribble") {
      delete room.tavern;
      delete room.bomb;
      delete room.quiz;
      delete room.duel;
      room.scribble = new Scribble(
        players,
        () => update(room),
        (seat) => present(room.members[seat]),
        (seat) => push(room, seat),
        previousScribble?.carry(),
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
        (seat) => present(room.members[seat]),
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
        (seat) => present(room.members[seat]),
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
        (seat) => present(room.members[seat]),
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
        (seat) => present(room.members[seat]),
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
        (seat) => present(room.members[seat]),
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
        (seat) => present(room.members[seat]),
        {
          ghost: next.seat,
          map: previousMansion?.map,
          seconds: settings?.seconds,
          manual: settings?.manual,
          rotation: settings?.rotation,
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
        (seat) => present(room.members[seat]),
        {
          thief: next.seat,
          // Einstellungen der letzten Partie bleiben bei der Revanche erhalten; Standard ist eine Runde.
          map: previousHeist?.map,
          seconds: settings?.seconds,
          target: settings?.target,
          rotation: settings?.rotation,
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
      const previousBomb = room.bomb;
      room.bomb = new Bomb(
        () => room.members.slice(1).map(({ seat, name }) => ({ seat, name })),
        () => update(room),
        (seat) => present(room.members[seat]),
        previousBomb?.hard,
      );
      // „Neue Bombe“ geht mit denselben Regeln sofort weiter.
      if (previousBomb) room.bomb.begin();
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
        (seat) => present(room.members[seat]),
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
    const previousDuel = room.duel;
    delete room.duel;
    delete room.quiz;
    const roster = () => room.members.slice(1).map(({ seat, name }) => ({ seat, name }));
    const online = (seat: number) => present(room.members[seat]);
    if (kind === "duel") room.duel = new Duel(roster, () => update(room), online);
    else room.quiz = new Quiz(roster, () => update(room), online, kind, previousQuiz);
    // Revanche und „Nochmal“ gehen ohne Umweg über die Einstellungen weiter.
    if (previousDuel && kind === "duel") room.duel!.begin();
    if (previousQuiz && kind !== "duel") room.quiz!.begin();
    update(room);
  }
  // Einstellungsmenü: Der Host beendet das laufende Spiel jederzeit und kehrt zur Spielauswahl zurück.
  function leave(room: Room, id: string) {
    if (typeof id !== "string" || current(room)?.id !== id) return;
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
    room.scribble?.dispose();
    room.ice?.dispose();
    room.party?.dispose();
    delete room.party;
    room.blast?.dispose();
    delete room.blast;
    room.lookaway?.dispose();
    delete room.lookaway;
    room.balloon?.dispose();
    delete room.balloon;
    room.pinpoint?.dispose();
    delete room.pinpoint;
    room.stopwatch?.dispose();
    delete room.stopwatch;
    room.slice?.dispose();
    delete room.slice;
    room.monopoly?.dispose();
    delete room.monopoly;
    room.uno?.dispose();
    delete room.uno;
    room.flags?.dispose();
    delete room.flags;
    room.eyes?.dispose();
    delete room.eyes;
    room.potato?.dispose();
    delete room.potato;
    delete room.ice;
    delete room.draw;
    delete room.scribble;
    delete room.casino;
    delete room.scale;
    delete room.kniffel;
    delete room.cah;
    delete room.duel;
    delete room.quiz;
    delete room.hunt;
    delete room.bomb;
    delete room.tavern;
    delete room.heist;
    delete room.mansion;
    arrange(room);
    update(room);
  }
  // Der gemeinte Mensch auf diesem Platz oder nichts, wenn dort inzwischen jemand anderes sitzt.
  function human(room: Room, who: Who | null | undefined) {
    return room.members.slice(1).find((m) => !m.bot && m.seat === who?.seat && m.name === who?.name);
  }
  // Ohne laufendes Spiel, weil sich die Spiele ihre Plätze merken. Wer entfernt ist, kann neu beitreten.
  function kick(by: Session, who: Who) {
    const { room } = by;
    const gone = human(room, who);
    if (!gone || gone === by || current(room)) return;
    for (const [token, session] of sessions) if (session === gone) sessions.delete(token);
    if (room.deputy === gone) room.deputy = undefined;
    room.members = room.members.filter((m) => m !== gone);
    arrange(room);
    // Die Verbindung bleibt offen, damit das Handy gleich wieder beitreten kann.
    gone.connection?.emit("kicked");
    gone.connection = undefined;
    update(room);
  }
  function appoint(room: Room, who: Who | null) {
    const next = who === null ? undefined : human(room, who);
    if (who !== null && !next) return;
    room.deputy = next;
    update(room);
  }
  // Einziger Weg für Befehle des Hosts. `by` hat die Rechte bereits nachgewiesen, die Nutzdaten sind ungeprüft.
  function command(by: Session, order: HostOrder) {
    const { room } = by;
    const [host] = room.members;
    switch (order[0]) {
      case "start":
        return start(room, order[1], order[2]);
      case "leave":
        return leave(room, order[1]);
      case "bot":
        return botsAllowed ? manageBots(room, order[1]) : undefined;
      case "kick":
        return kick(by, order[1]);
      case "deputy":
        return appoint(room, order[1]);
      case "sound": {
        const sound = readSound(order[1]);
        if (sound) host.connection?.emit("sound", sound);
        return;
      }
      // Einstellungen und Start in der Vorphase
      case "quiz":
        return room.quiz?.command(0, order[1], order[2]);
      case "duel":
        return room.duel?.command(0, order[1], order[2]);
      case "bomb":
        return room.bomb?.command(0, order[1], order[2]);
      default:
        if ((gameEvents as readonly unknown[]).includes(order[0])) dispatch(host, order);
    }
  }
  io.on("connection", (socket) => {
    let active: Session | undefined;
    socket.on("enter", (action, reply) => {
      if (typeof reply !== "function") return;
      if (active?.connection === socket) return reply({ error: "Bereits verbunden." });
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
        let mii: MiiConfig | undefined;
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
          if (action.mii !== undefined) {
            mii = readMii(action.mii);
            if (!mii) return reply({ error: "Diese Mii-Auswahl ist ungültig." });
          }
          room = found;
        } else return reply({ error: "Ungültige Anfrage." });
        token = randomBytes(32).toString("hex");
        session = {
          room,
          name,
          seat: room.members.length,
          ...(mii && { mii }),
          character:
            action.type === "join" && isCharacter(action.character)
              ? action.character
              : Math.max(0, room.members.length - 1),
        };
        room.members.push(session);
        sessions.set(token, session);
        arrange(room);
      }
      active = session;
      const previous = session.connection;
      session.connection = socket;
      previous?.disconnect(true);
      reply({ token, view: view(session) });
      update(session.room);
    });
    function changeAvatar(kind: "character" | "mii", value: unknown, reply?: (result: AvatarReply) => void) {
      const confirm = typeof reply === "function" ? reply : () => {};
      if (active?.connection !== socket || !active.seat || active.bot) {
        return confirm({ error: "Verbinde dich als Spieler, um deine Figur zu ändern." });
      }
      const { room } = active;
      if (current(room)) return confirm({ error: "Deine Figur lässt sich in der Lobby ändern." });

      const now = performance.now();
      const budget = active.avatarBudget ?? { tokens: 2, at: now };
      budget.tokens = Math.min(2, budget.tokens + (now - budget.at) / 200);
      budget.at = now;
      active.avatarBudget = budget;
      if (budget.tokens < 1) {
        return confirm({
          error: "Die Figur wird gleich aktualisiert.",
          retryAfterMs: Math.ceil((1 - budget.tokens) * 200),
        });
      }
      budget.tokens -= 1;

      if (kind === "character") {
        if (!isCharacter(value)) return confirm({ error: "Diese Tierfigur ist ungültig." });
        if (value === active.character && !active.mii) return confirm({ ok: true });
        active.character = value;
        delete active.mii;
      } else {
        const mii = readMii(value);
        if (!mii) return confirm({ error: "Diese Mii-Auswahl ist ungültig." });
        if (JSON.stringify(mii) === JSON.stringify(active.mii)) return confirm({ ok: true });
        active.mii = mii;
      }
      update(room);
      confirm({ ok: true });
    }
    socket.on("character", (value, reply) => changeAvatar("character", value, reply));
    socket.on("mii", (value, reply) => changeAvatar("mii", value, reply));
    // Befehle des Hosts, vom Fernseher selbst oder vom Handy mit den Host-Rechten.
    for (const event of hostEvents)
      socket.on(event, (...args: unknown[]) => {
        if (active?.connection === socket && active.seat === 0) command(active, [event, ...args] as HostOrder);
      });
    socket.on("remote", (order) => {
      if (active?.connection === socket && active.room.deputy === active && Array.isArray(order)) command(active, order);
    });
    socket.on("sound", (value) => {
      const sound = readSound(value);
      if (active?.connection !== socket || active.seat !== 0 || !sound) return;
      const { room } = active;
      room.sound = sound;
      if (room.deputy) push(room, room.deputy.seat);
    });
    socket.on("pinpointSync", (id, reply) => {
      if (active?.connection !== socket || typeof reply !== "function") return;
      const game = active.room.pinpoint;
      if (game?.id === id) reply(game.now());
    });
    socket.on("stopwatchSync", (id, reply) => {
      if (active?.connection !== socket || typeof reply !== "function") return;
      const { stopwatch, party } = active.room;
      // Auch die Blinde Stoppuhr als Minispiel in Ebbe & Flut
      const now = stopwatch?.id === id ? stopwatch.now() : party?.clockOf(id);
      if (now !== undefined) reply(now);
    });
    // Die Nutzdaten sind ungeprüft, die Spiele weisen alles Unpassende selbst ab.
    for (const event of gameEvents)
      socket.on(event, (...args: unknown[]) => {
        if (active?.connection === socket) dispatch(active, [event, ...args] as GameAction);
      });
    socket.on("disconnect", () => {
      if (active?.connection !== socket) return;
      active.connection = undefined;
      update(active.room);
    });
  });
  return io;
}
