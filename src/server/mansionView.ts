// Spukvilla: einzige Stelle, an der Views entstehen (Spec 2.6).
// facts() baut das öffentliche Objekt Feld für Feld (Whitelist statt Spread). projectPublic und projectHunter
// bekommen den geheimen Geist-Zustand gar nicht; nur projectGhost erhält ihn als Parameter.
import {
  round3,
  tps,
  type Hunter,
  type MansionGhostView,
  type MansionHunterView,
  type MansionPublic,
} from "../shared/mansion.ts";
import type { Mansion } from "./mansion.ts";

export type Secret = {
  x: number;
  z: number;
  yaw: number;
  corner?: number; // gewählte Startecke (Index in grid.corners)
  slow: number; // Licht-Faktor aus dem Vortick
  storm: number; // Ticks bis zum nächsten Blitz
  trail: { x: number; z: number }[]; // Weg der Runde, erst in result öffentlich
  stick: { x: number; y: number; at: number };
};

type Public = Omit<MansionPublic, "role">;

function hunterFacts(game: Mansion, h: Mansion["hunters"][number]): Hunter {
  return {
    seat: h.seat,
    x: round3(h.x),
    z: round3(h.z),
    yaw: round3(h.yaw),
    lamp: h.lamp ? "on" : "off",
    battery: Math.round(h.battery),
    state: "active",
    online: game.isOnline(h.seat),
    revive: 0,
    shield: game.shielded(),
    help: false,
  };
}

function facts(game: Mansion): Public {
  const seen = game.seen;
  return {
    id: game.id,
    map: game.map,
    phase: game.phase,
    round: game.round,
    rounds: game.rounds,
    tick: game.tick,
    seconds: game.phase === "setup" ? game.setup.seconds : Math.ceil(game.left / tps),
    paused: game.paused,
    waited: game.paused === "geist" ? Math.floor(game.away / tps) : undefined,
    hp: round3(game.hp),
    maxHp: game.maxHp,
    hunters: game.hunters.map((h) => hunterFacts(game, h)),
    packs: [],
    flash: game.flash,
    flicker: 0,
    ghost: seen && {
      x: round3(seen.x),
      z: round3(seen.z),
      yaw: round3(seen.yaw),
      why: seen.why,
      beams: seen.beams,
    },
    scare: undefined,
    events: game.events.map((e) => ({ ...e })),
    banner: game.banner && { text: game.banner.text, ticks: game.banner.ticks },
    members: game.members.map((m) => ({
      seat: m.seat,
      name: m.name,
      character: m.character,
      ghost: m.seat === game.ghostSeat(),
      points: m.points,
    })),
    watchers: game.watchers,
    setup: {
      ghost: game.setup.random && game.phase === "setup" ? undefined : game.setup.ghost,
      random: game.setup.random,
      rotation: game.setup.rotation,
      seconds: game.setup.seconds,
      manual: game.setup.manual,
    },
    board: game.board(),
    ready: game.ready,
    timeLeft: game.endLeft ?? 0,
    next: undefined,
    outcome: game.outcome,
    reveal: game.reveal()?.map((p) => ({ x: round3(p.x), z: round3(p.z) })),
  };
}

export function projectPublic(game: Mansion, role: MansionPublic["role"]): MansionPublic {
  return { ...facts(game), role };
}

// Jäger-Handys: schlanke Teilmenge – nie Karte mit anderen Jägern, nie den Geist (Spec 2.6.10).
export function projectHunter(game: Mansion, seat: number): MansionHunterView | undefined {
  const h = game.hunters.find((x) => x.seat === seat);
  if (!h) return undefined;
  return {
    id: game.id,
    role: "hunter",
    map: game.map,
    phase: game.phase,
    round: game.round,
    rounds: game.rounds,
    seconds: game.phase === "setup" ? game.setup.seconds : Math.ceil(game.left / tps),
    paused: game.paused,
    hp: round3(game.hp),
    maxHp: game.maxHp,
    flash: game.flash,
    flicker: 0,
    self: {
      ...hunterFacts(game, h),
      proximity: 0, // Herzschlag folgt mit Meilenstein 2
      hitting: game.hitting.has(seat),
      targeted: false,
      color: (seat - 1) % 8,
    },
    members: game.members.map((m) => ({
      seat: m.seat,
      name: m.name,
      character: m.character,
      ghost: m.seat === game.ghostSeat(),
      points: m.points,
    })),
    outcome: game.outcome,
    next: undefined,
  };
}

export function projectGhost(game: Mansion, secret?: Secret): MansionGhostView {
  const base = facts(game);
  const live = game.phase === "hunt" || game.phase === "result" || game.phase === "finished";
  return {
    ...base,
    role: "ghost",
    self:
      secret && live
        ? {
            x: round3(secret.x),
            z: round3(secret.z),
            yaw: round3(secret.yaw),
            visible: !!game.seen,
            slow: secret.slow,
            gliding: false,
          }
        : undefined,
    corners: game.phase === "brief" ? game.grid.corners.map((c, id) => ({ id, col: c.col, row: c.row })) : undefined,
    corner: secret?.corner,
    sprint: { left: 0, cool: 0 },
    scareCool: 0,
    canScare: [],
    mirrorCool: 0,
    flickers: 0,
    flickerCool: 0,
    nextFlash: secret && game.phase === "hunt" ? secret.storm : 0,
  };
}
