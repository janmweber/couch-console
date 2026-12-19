// Spukvilla: einzige Stelle, an der Views entstehen (Spec 2.6).
// facts() baut das öffentliche Objekt Feld für Feld (Whitelist statt Spread). projectPublic und projectHunter
// bekommen den geheimen Geist-Zustand gar nicht; nur projectGhost erhält ihn als Parameter.
// Einzige Verbindung vom Geist zu den Jägern ist `proximity` (Spec 1.9): Das Mansion berechnet sie je Jäger im
// Takt, und nur projectHunter liest sie – für den Eigentümer, nie für Host, Zuschauer oder andere Jäger.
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
  queue: Record<string, unknown>[]; // Geist-Aktionen (Sprint, Schreck), höchstens eine je Tick
  want?: { target?: number }; // Schreck-Wunsch dieses Ticks, wird in Schritt 10 ausgewertet
  sprintLeft: number; // verbleibende Sprint-Ticks
  sprintCool: number; // Abklingzeit des Sprints (ab Start)
  scareCool: number; // Abklingzeit des Erschreckens (ab Ende des Ausholens)
  windup?: { seat: number; left: number }; // laufendes Ausholen
  after: number; // Ticks, die der Geist nach dem Ausholen sichtbar bleibt
  scares: number; // erfolgreiche Schrecks (Punkte)
  canScare: number[]; // Jäger, die der Geist jetzt erschrecken könnte
  mirrorCool: number; // Abklingzeit des Spiegelgleitens (ab Start)
  glide?: { x0: number; z0: number; x1: number; z1: number; left: number }; // laufendes Spiegelgleiten
  flickers: number; // übrige Ladungen des Licht-Flackerns
  flickerCool: number;
};

type Public = Omit<MansionPublic, "role">;

function hunterFacts(game: Mansion, h: Mansion["hunters"][number]): Hunter {
  return {
    seat: h.seat,
    x: round3(h.x),
    z: round3(h.z),
    yaw: round3(h.yaw),
    lamp: game.lampState(h),
    battery: Math.round(h.battery),
    state: h.state,
    online: game.isOnline(h.seat),
    revive: round3(h.revive / 100),
    shield: game.shielded() || h.shield > 0,
    help: h.help > 0,
    hearts: game.solo ? h.hearts : undefined,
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
    packs: game.packs.map((p) => ({ id: p.id, col: p.col, row: p.row })),
    flash: game.flash,
    flicker: game.flicker,
    ghost: seen && {
      x: round3(seen.x),
      z: round3(seen.z),
      yaw: round3(seen.yaw),
      why: seen.why,
      beams: seen.beams,
    },
    scare: game.scare && { target: game.scare.target, ticks: game.scare.ticks },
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
    next: game.preview(),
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
    flicker: game.flicker,
    self: {
      ...hunterFacts(game, h),
      proximity: game.phase === "hunt" && game.isOnline(seat) ? h.near : 0,
      hitting: game.hitting.has(seat),
      targeted: game.scare?.target === seat,
      color: (seat - 1) % 8,
      stun: h.stun,
      helpCool: h.helpCool,
    },
    members: game.members.map((m) => ({
      seat: m.seat,
      name: m.name,
      character: m.character,
      ghost: m.seat === game.ghostSeat(),
      points: m.points,
    })),
    outcome: game.outcome,
    next: game.preview(),
  };
}

export function projectGhost(game: Mansion, secret?: Secret): MansionGhostView {
  const base = facts(game);
  const live = game.phase === "hunt" || game.phase === "result" || game.phase === "finished";
  const hunting = game.phase === "hunt";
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
            gliding: !!secret.glide,
          }
        : undefined,
    corners: game.phase === "brief" ? game.grid.corners.map((c, id) => ({ id, col: c.col, row: c.row })) : undefined,
    corner: secret?.corner,
    sprint: { left: secret && hunting ? secret.sprintLeft : 0, cool: secret && hunting ? secret.sprintCool : 0 },
    scareCool: secret && hunting ? secret.scareCool : 0,
    canScare: secret && hunting ? [...secret.canScare] : [],
    mirrorCool: secret && hunting ? secret.mirrorCool : 0,
    flickers: secret ? secret.flickers : 0,
    flickerCool: secret && hunting ? secret.flickerCool : 0,
    nextFlash: secret && hunting ? secret.storm : 0,
  };
}
