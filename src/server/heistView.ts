// Anti-Cheat-State-Projection. Diese Datei ist die einzige Stelle, an der Views entstehen.
// projectPublic baut eine Whitelist aus öffentlichem Zustand und bekommt den geheimen Zustand gar nicht.
import type {
  Cell,
  HeistPublic,
  HeistThief,
} from "../shared/heist.ts";
import { lockTicks, tps } from "../shared/heist.ts";
import type { Heist } from "./heist.ts";

export type Secret = {
  x: number;
  z: number;
  yaw: number;
  sprint: boolean;
  crack: number;
  blocked: boolean;
  entry?: number;
  path: Cell[];
  wp: { cell: Cell; vitrine?: number }[];
  decoys: number;
  jams: number;
  ownDecoys: number[];
};

const round3 = (n: number) => Math.round(n * 1000) / 1000;

type Public = Omit<HeistPublic, "role">;
function facts(game: Heist): Public {
  return {
    id: game.id,
    map: game.map,
    phase: game.phase,
    round: game.round,
    rounds: game.rounds,
    tick: game.tick,
    seconds: Math.ceil(game.left / tps),
    paused: game.paused,
    waited: game.paused === "dieb" ? Math.floor(game.away / tps) : undefined,
    target: game.setup.target,
    loot: [...game.loot],
    exitOpen: game.exitOpen,
    charges: game.charges,
    maxCharges: game.maxCharges,
    lock: game.exposed ? game.lockT / lockTicks : 0,
    duck: game.duck > 0,
    doors: game.doors.map((d) => ({ state: d.state, ticks: d.ticks })),
    lights: game.lights.map((l) => ({
      id: l.id,
      angle: round3(l.angle),
      target: round3(l.target),
    })),
    cams: game.cams.map((c) => ({
      id: c.id,
      angle: round3(c.angle),
      target: round3(c.target),
      down: c.down,
      focus: c.focus,
      cool: c.cool,
    })),
    lasers: {
      pattern: game.laser.pattern,
      live: game.laser.live,
      next: game.laser.next,
      cool: game.laser.cool,
      jammed: [...game.laser.jammed],
    },
    guards: game.guards.map((w) => ({
      id: w.id,
      x: round3(w.x),
      z: round3(w.z),
      col: w.cell.col,
      row: w.cell.row,
      yaw: round3(w.yaw),
      stunned: w.stun > 0,
      goal: w.mode === "go" ? { ...w.goal } : undefined,
    })),
    alarm: game.alarm > 0 ? { text: game.alarmText(), ticks: game.alarm } : undefined,
    pings: game.pings.map((p) => ({ ...p })),
    exposed: game.exposed && {
      x: round3(game.exposed.x),
      z: round3(game.exposed.z),
      yaw: round3(game.exposed.yaw),
    },
    ticker: game.ticker && { ...game.ticker },
    members: game.members.map((m) => ({
      seat: m.seat,
      name: m.name,
      character: m.character,
      thief: m.seat === game.thief,
      stations: [...(game.assignment.get(m.seat) ?? [])],
      points: m.points,
    })),
    watchers: game.watchers,
    setup: { ...game.setup },
    board: game.board(),
    ready: game.ready,
    timeLeft: game.endLeft,
    next: game.preview(),
    outcome: game.outcome,
    reveal: game.trail()?.map((c) => ({ ...c })),
  };
}

export function projectPublic(
  game: Heist,
  role: HeistPublic["role"],
): HeistPublic {
  return { ...facts(game), role };
}

export function projectThief(game: Heist, secret?: Secret): HeistThief {
  const base = facts(game);
  if (!secret)
    return { ...base, role: "thief", route: [], waypoints: [], decoys: 0, jams: 0, ownDecoys: [] };
  const live = game.phase === "heist" || game.phase === "result" || game.phase === "finished";
  return {
    ...base,
    role: "thief",
    self: live
      ? {
          x: round3(secret.x),
          z: round3(secret.z),
          yaw: round3(secret.yaw),
          sprint: secret.sprint,
          crack: secret.crack,
          blocked: secret.blocked,
        }
      : undefined,
    route: secret.path.map((c) => ({ ...c })),
    waypoints: secret.wp.map((w) => ({ ...w.cell })),
    entry: secret.entry,
    decoys: secret.decoys,
    jams: secret.jams,
    ownDecoys: [...secret.ownDecoys],
  };
}
