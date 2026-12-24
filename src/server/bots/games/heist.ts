import {
  angleDiff,
  camera,
  grid,
  spot as spotRules,
  tps,
  type Cell,
  type HeistCommand,
  type HeistPublic,
  type HeistThief,
  type HeistView,
  type Station,
} from "../../../shared/heist.ts";
import { shuffle, type Rng } from "../../tavern/rng.ts";
import { gap, heading, spread, type Spot } from "../nav.ts";
import type { GameAction, LiveAdapter } from "../types.ts";

type Memory = { round: number; stuck: number };

const center = (c: Cell): Spot => ({ x: c.col + 0.5, z: c.row + 0.5 });

function steal(game: HeistThief, memory: Memory, rng: Rng): HeistCommand[] {
  const map = grid(game.map);
  if (game.phase === "brief") return game.entry === undefined ? [{ type: "entry", entry: rng.int(map.entries.length) }] : [];
  const me = game.self;
  if (!me) return [];
  const out: HeistCommand[] = [];
  const seen = !!game.exposed;
  if (me.sprint !== seen) out.push({ type: "sprint", on: seen }); // im Licht rennen, sonst schleichen
  memory.stuck = me.blocked ? memory.stuck + 1 : 0;

  // Neues Ziel: am Ende eines Weges, vor einer Tür, die zubleibt, oder wenn das Licht ihn an der Vitrine festhält.
  const dodge = memory.stuck > 3 || (game.lock > 0.3 && me.crack > 0);
  if (!game.waypoints.length || dodge) {
    memory.stuck = 0;
    const goals = game.exitOpen ? map.exits : map.vitrines.filter((_, i) => !game.loot[i]);
    const near = [...goals].sort((a, b) => gap(me, center(a)) - gap(me, center(b)));
    // Meist das nächste, manchmal das zweitnächste. Beim Ausweichen nie das nächste.
    const pick = near.length < 2 ? 0 : dodge ? 1 + rng.int(near.length - 1) : rng.int(4) ? 0 : 1;
    const goal = near[pick];
    if (goal) out.push({ type: "route", to: [[goal.col, goal.row]] });
  }
  if (game.decoys > 0 && rng.int(25) === 0) out.push({ type: "decoy", room: map.def.rooms[rng.int(map.def.rooms.length)].name });
  if (game.jams > 0 && rng.int(30) === 0) out.push({ type: "jam", target: map.def.cameras[rng.int(map.def.cameras.length)].id });
  return out;
}

function operate(game: HeistPublic, station: Station, focus: Spot | undefined, rng: Rng): HeistCommand | undefined {
  const { def, doors, vitrines } = grid(game.map);
  switch (station) {
    case "S1":
    case "S2": {
      const lamp = def.spotlights.find((l) => l.id === station);
      const state = game.lights.find((l) => l.id === station);
      if (!lamp || !state) return;
      if (focus && gap(lamp, focus) < spotRules.range + 1)
        return { type: "aim", light: station, angle: heading(lamp, focus) + spread(rng, 0.12) };
      // Sonst schwenken, sobald der letzte Schwenk fertig ist.
      if (Math.abs(angleDiff(state.angle, state.target)) > 0.05) return;
      return { type: "aim", light: station, angle: lamp.angle + spread(rng, Math.PI / 2) };
    }
    case "K": {
      if (!focus) return;
      const cam = def.cameras.find((c) => {
        const state = game.cams.find((s) => s.id === c.id);
        if (!state || state.cool || state.focus || state.down || gap(c, focus) > camera.range) return false;
        return Math.abs(angleDiff(heading(c, focus), c.base)) < camera.focusReach;
      });
      return cam && { type: "focus", camera: cam.id, angle: heading(cam, focus) };
    }
    case "T": {
      if (!focus || rng.int(4)) return;
      const open = doors.flatMap((d, i) => (game.doors[i]?.state === "open" ? [i] : []));
      const door = open.sort((a, b) => gap(center(doors[a]), focus) - gap(center(doors[b]), focus))[0];
      return door === undefined ? undefined : { type: "lock", door };
    }
    case "L": {
      if (game.lasers.cool || rng.int(10)) return;
      const others = (["A", "B", "Takt"] as const).filter((p) => p !== game.lasers.pattern);
      return { type: "laser", pattern: others[rng.int(others.length)] };
    }
    case "W": {
      const free = game.guards.filter((g) => !g.stunned);
      if (!free.length) return;
      if (!focus) {
        // Ruhige Lage: ab und zu eine volle Vitrine abgehen.
        const full = vitrines.filter((_, i) => !game.loot[i]);
        const guard = free[rng.int(free.length)];
        if (guard.goal || !full.length || rng.int(6)) return;
        const at = full[rng.int(full.length)];
        return { type: "send", guard: game.guards.indexOf(guard), to: [at.col, at.row] };
      }
      const guard = free.reduce((a, b) => (gap(b, focus) < gap(a, focus) ? b : a));
      if (guard.goal && gap(center(guard.goal), focus) < 2) return;
      return { type: "send", guard: game.guards.indexOf(guard), to: [Math.floor(focus.x), Math.floor(focus.z)] };
    }
  }
}

function watch(game: HeistPublic, seat: number, rng: Rng): HeistCommand[] {
  const own = game.members.find((m) => m.seat === seat)?.stations ?? [];
  const ping = game.pings.filter((p) => game.tick - p.tick < 4 * tps).at(-1);
  const focus = game.exposed ?? (ping && center(ping));
  // Ein Mensch hat auch nur zwei Hände: je Takt höchstens eine Station.
  for (const station of shuffle(rng, own)) {
    const cmd = operate(game, station, focus, rng);
    if (cmd) return [cmd];
  }
  return [];
}

// Museums-Einbruch: Den Weg des Diebs sucht der Server, die Sicherheit kennt nur den öffentlichen Stand.
export const heist: LiveAdapter<HeistView, Memory> = {
  every: 900,
  memory: () => ({ round: 0, stuck: 0 }),
  act({ game, seat, memory, rng }) {
    if (game.paused || (game.phase !== "brief" && game.phase !== "heist")) return [];
    if (memory.round !== game.round) {
      memory.round = game.round;
      memory.stuck = 0;
    }
    const commands = game.role === "thief" ? steal(game, memory, rng) : game.role === "security" ? watch(game, seat, rng) : [];
    return commands.map((cmd): GameAction => ["heist", game.id, game.round, cmd]);
  },
};
