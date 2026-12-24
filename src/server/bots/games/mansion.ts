import {
  clearLine,
  depth,
  grid,
  lit,
  opaque,
  solidFor,
  tps,
  width,
  type MansionGhostView,
  type MansionHunterView,
  type MansionMap,
  type MansionPublic,
  type MansionView,
} from "../../../shared/mansion.ts";
import type { Rng } from "../../tavern/rng.ts";
import { far, gap, heading, Nav, navs, push, spread, type Spot } from "../nav.ts";
import type { GameAction, LiveAdapter } from "../types.ts";

type Memory = {
  round: number;
  until: number; // Takt, in dem das Ziel verfällt
  goal?: number; // Jäger: Zielkachel der Streife
  prey?: number; // Geist: Platz des ausgesuchten Jägers
  seen?: Spot & { first: number; last: number }; // Jäger: letzte Sichtung
};

const hunterNav = navs<MansionMap>((map) => new Nav(width, depth, solidFor(grid(map), "hunter")));
const ghostNav = navs<MansionMap>((map) => new Nav(width, depth, solidFor(grid(map), "ghost")));

function haunt(game: MansionGhostView, memory: Memory, rng: Rng): GameAction[] {
  if (game.phase === "brief")
    return game.corner === undefined && game.corners?.length
      ? [["mansion", game.id, game.round, { type: "corner", corner: game.corners[rng.int(game.corners.length)].id }]]
      : [];
  const me = game.self;
  const awake = game.hunters.filter((h) => h.online && h.state === "active");
  if (!me || !awake.length) return [];
  const nav = ghostNav(game.map);
  const light = opaque(grid(game.map));
  const actions: GameAction[] = [];

  // Beute: ein Jäger, der weit weg von den anderen, aber nah am Geist ist.
  const lonely = (h: (typeof awake)[number]) =>
    Math.min(12, ...game.hunters.filter((o) => o !== h && o.online).map((o) => gap(o, h))) - 0.6 * gap(me, h);
  if (game.tick >= memory.until || !awake.some((h) => h.seat === memory.prey)) {
    memory.prey = awake.reduce((a, b) => (lonely(b) > lonely(a) ? b : a)).seat;
    memory.until = game.tick + 5 * tps;
  }
  const prey = awake.find((h) => h.seat === memory.prey)!;
  if (game.canScare.length) {
    const target = game.canScare.includes(prey.seat) ? prey.seat : game.canScare[0];
    actions.push(["mansion", game.id, game.round, { type: "scare", target }]);
  }

  const lamps = awake.filter((h) => h.lamp === "on");
  const beams = (p: Spot) => lamps.filter((h) => lit(h, p.x, p.z, light)).length;
  // Jeder wache Jäger könnte gleich einschalten, auch dunkle Kegel zählen also als Gefahr.
  const risky = (p: Spot) => awake.some((h) => lit(h, p.x, p.z, light));
  const beside = (angle: number, d: number) => ({ x: me.x + Math.cos(angle) * d, z: me.z + Math.sin(angle) * d });
  const hits = beams(me);
  let angle: number | undefined;
  if (hits) {
    if (hits > 1 && game.flickers > 0 && game.flickerCool === 0)
      actions.push(["mansion", game.id, game.round, { type: "flicker" }]);
    let best = -Infinity;
    for (let n = 0; n < 16; n++) {
      const a = (n / 8) * Math.PI;
      const p = beside(a, 1.4);
      if (!nav.free(p)) continue;
      const score = lamps.reduce((sum, h) => sum + Math.min(6, gap(h, p)), -10 * beams(p));
      if (score > best) (best = score), (angle = a);
    }
  } else {
    const ahead = heading(me, nav.toward(me, nav.cell(prey)));
    const clear = (a: number) => !risky(beside(a, 0.9)) && !risky(beside(a, 1.8)) && nav.free(beside(a, 0.9));
    // Mal ungeduldig sein, sonst käme er an einem wachsamen Jäger nie vorbei.
    angle = rng.int(12) === 0 ? ahead : [ahead, ahead + Math.PI / 2, ahead - Math.PI / 2].find(clear);
  }
  if (angle !== undefined && game.sprint.cool === 0 && (hits || gap(me, prey) < 4))
    actions.push(["mansion", game.id, game.round, { type: "sprint" }]);
  const stick = angle === undefined ? { x: 0, y: 0 } : { x: Math.cos(angle), y: Math.sin(angle) };
  actions.push(["mansionStick", game.id, game.round, stick.x, stick.y]);
  return actions;
}

function patrol(game: MansionHunterView, tv: MansionPublic, memory: Memory, rng: Rng): GameAction[] {
  const me = game.self;
  if (me.state === "fainted")
    return me.helpCool === 0 && rng.int(10) === 0 ? [["mansion", game.id, game.round, { type: "help" }]] : [];
  if (me.state !== "active") return [];
  const nav = hunterNav(game.map);
  const now = tv.tick;
  if (tv.ghost) {
    const first = memory.seen && now - memory.seen.last < 2 * tps ? memory.seen.first : now;
    memory.seen = { x: tv.ghost.x, z: tv.ghost.z, first, last: now };
  }
  const { seen } = memory;
  const down = tv.hunters.find((h) => h.state === "fainted" && h.online && h.seat !== me.seat);
  let target: Spot;
  let light: boolean;
  let stop = 0; // aus dieser Nähe nur noch zielen, wenn keine Wand dazwischen ist
  if (seen && now - seen.last <= 1.5 * tps && now - seen.first >= 0.5 * tps) {
    target = seen;
    light = me.battery > 3;
    stop = 3.2;
  } else if (down) {
    target = down;
    light = me.battery > 25;
    stop = 3.4;
  } else {
    const steps = nav.field(nav.cell(me));
    const packs = tv.packs.map((p) => ({ x: p.col + 0.5, z: p.row + 0.5 })).filter((p) => steps[nav.cell(p)] !== far);
    if (me.battery < 50 && packs.length) {
      target = packs.reduce((a, b) => (steps[nav.cell(b)] < steps[nav.cell(a)] ? b : a));
      light = false;
    } else {
      if (memory.goal === undefined || now >= memory.until || memory.goal === nav.cell(me)) {
        const cells = nav.cells.filter((c) => steps[c] !== far && steps[c] > 4);
        memory.goal = cells.length ? cells[rng.int(cells.length)] : nav.cell(me);
        memory.until = now + 10 * tps;
      }
      target = nav.center(memory.goal);
      // Licht spart Akku, wenn es nur zeitweise brennt. Schlägt das Herz schnell, bleibt es an.
      light = me.battery > 35 && (me.proximity > 0.4 || (Math.floor(now / 40) + me.seat) % 2 === 0);
    }
  }
  const actions: GameAction[] = [];
  const on = me.lamp === "on" || me.lamp === "flicker";
  if (light !== on && !(light && me.lamp === "empty"))
    actions.push(["mansion", game.id, game.round, { type: "lamp", on: light }]);
  if (gap(me, target) < stop && clearLine(me.x, me.z, target.x, target.z, opaque(grid(game.map)))) {
    const angle = heading(me, target) + spread(rng, 0.35);
    actions.push(["mansionStick", game.id, game.round, Math.cos(angle) * 0.3, Math.sin(angle) * 0.3]);
  } else {
    const { x, y } = push(me, nav.toward(me, nav.cell(target)));
    actions.push(["mansionStick", game.id, game.round, x, y]);
  }
  return actions;
}

// Spukvilla: Der Geist kennt nur die eigene Ansicht. Jäger sehen Batterien, Mitjäger und den Geist im Licht am Fernseher.
export const mansion: LiveAdapter<MansionView, Memory> = {
  every: 150,
  memory: () => ({ round: 0, until: 0 }),
  act({ game, memory, rng, screen }) {
    if (game.paused || (game.phase !== "brief" && game.phase !== "hunt")) return [];
    if (memory.round !== game.round) {
      memory.round = game.round;
      memory.until = 0;
      memory.goal = memory.prey = memory.seen = undefined;
    }
    if (game.role === "ghost") return haunt(game, memory, rng);
    if (game.role === "hunter" && game.phase === "hunt" && screen?.role === "host") return patrol(game, screen, memory, rng);
    return [];
  },
};
