// Lampionjagd: einzige Stelle, an der Views entstehen (Spec 2.6). Objekte entstehen Feld für Feld (Whitelist).
// projectHost, projectWatch und projectChaser bekommen den geheimen Läufer-Zustand gar nicht. Hunt legt für sie nur
// die fertigen Werte `seen` (allein in Takten mit Sicht) und `meters` ab; nur projectRunner erhält das Secret.
import {
  round3,
  tps,
  zoneOf,
  type HuntBase,
  type HuntChaserView,
  type HuntHostView,
  type HuntPublic,
  type HuntReplay,
  type HuntRunnerView,
  type HuntWatchView,
  type Slide,
} from "../shared/hunt.ts";
import type { Hunt } from "./hunt.ts";

export type Secret = {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  px: number; // Position zu Beginn des Takts
  pz: number;
  wall: boolean; // hat in diesem Takt eine Wand berührt
  stick: { x: number; y: number; at: number };
  slide?: Slide; // gleitet gerade auf dieser Rutsche
  route: { x: number; z: number }[]; // Weg der Runde, erst ab "result" öffentlich
  trail: HuntReplay; // letzte 24 Takte aller Figuren für die Zeitlupe, erst ab "result" und nur am Host
};

function base(game: Hunt): HuntBase {
  return {
    id: game.id,
    arena: game.arena,
    phase: game.phase,
    round: game.round,
    rounds: game.rounds,
    tick: game.tick,
    seconds: game.phase === "setup" ? game.setup.seconds : Math.ceil(game.left / tps),
    paused: game.paused,
    waited: game.paused === "laeufer" ? Math.floor(game.away / tps) : undefined,
    members: game.members.map((m) => ({
      seat: m.seat,
      name: m.name,
      character: m.character,
      runner: m.seat === game.runnerSeat(),
      points: m.points,
    })),
    star: { state: game.star.state, left: game.star.left },
    outcome: game.outcome,
    caught: game.caught,
    next: game.preview(),
  };
}

function facts(game: Hunt): HuntPublic {
  return {
    ...base(game),
    chasers: game.chasers.map((h) => ({
      seat: h.seat,
      slot: h.slot,
      x: round3(h.x),
      z: round3(h.z),
      yaw: round3(h.yaw),
      speed: round3(h.speed),
      pose: h.pose,
      zone: zoneOf(h.x, h.z),
      online: game.isOnline(h.seat),
    })),
    events: game.events.map((e) => ({ id: e.id, tick: e.tick, kind: e.kind, seat: e.seat, zone: e.zone })),
    banner: game.banner && { text: game.banner.text, ticks: game.banner.ticks },
    watchers: game.watchers,
    setup: {
      runner: game.setup.random ? undefined : game.setup.runner,
      random: game.setup.random,
      seconds: game.setup.seconds,
      manual: game.setup.manual,
      rotation: game.setup.rotation,
      hints: game.setup.hints,
    },
    board: game.board(),
    ready: game.ready,
    reveal: game.reveal()?.map((p) => ({ x: round3(p.x), z: round3(p.z) })),
  };
}

export function projectHost(game: Hunt): HuntHostView {
  const chase = game.phase === "chase";
  // `by` nur aus verbundenen Fängern, auch wenn jemand zwischen zwei Takten verschwindet.
  const by = (chase && game.seen?.by.filter((seat) => game.isOnline(seat))) || [];
  const s = game.seen;
  const replay = game.replay();
  return {
    ...facts(game),
    role: "host",
    runner:
      s && by.length
        ? { x: round3(s.x), z: round3(s.z), yaw: round3(s.yaw), speed: round3(s.speed), pose: s.pose, by }
        : undefined,
    meters: chase
      ? game.chasers.flatMap((h) =>
          h.meters !== undefined && game.isOnline(h.seat) ? [{ seat: h.seat, m: h.meters }] : [],
        )
      : undefined,
    replay: replay && {
      runner: [...replay.runner],
      chasers: replay.chasers.map((c) => ({ seat: c.seat, at: [...c.at] })),
    },
  };
}

export function projectWatch(game: Hunt): HuntWatchView {
  return { ...facts(game), role: "watch" };
}

// Fänger-Handys: eigener Zustand ohne Koordinaten, nie ein Hinweis, ob der Läufer gerade im Bild ist.
export function projectChaser(game: Hunt, seat: number): HuntChaserView | undefined {
  const h = game.chasers.find((c) => c.seat === seat);
  if (!h) return undefined;
  const online = game.isOnline(seat);
  return {
    ...base(game),
    role: "chaser",
    self: {
      seat,
      slot: h.slot,
      zone: zoneOf(h.x, h.z),
      pose: h.pose,
      left: h.left,
      hereCool: h.cool,
      online,
      meters: game.phase === "chase" && online ? h.meters : undefined,
    },
  };
}

export function projectRunner(game: Hunt, secret?: Secret): HuntRunnerView {
  return {
    ...facts(game),
    role: "runner",
    self: secret && { x: round3(secret.x), z: round3(secret.z), yaw: round3(secret.yaw) },
  };
}
