import {
  angleDiff,
  clearLine,
  depth,
  grid,
  scale,
  solidFor,
  star,
  tps,
  width,
  zoneOf,
  type HuntArena,
  type HuntChaserView,
  type HuntHostView,
  type HuntRunnerView,
  type HuntView,
} from "../../../shared/hunt.ts";
import { toward } from "../../huntSteer.ts";
import type { Rng } from "../../tavern/rng.ts";
import { far, gap, heading, Nav, navs, push, spread, type Spot } from "../nav.ts";
import type { GameAction, LiveAdapter } from "../types.ts";

type Memory = {
  round: number;
  goal?: number; // Zielkachel
  until: number; // Takt, in dem das Ziel verfällt
  seen?: Spot & { yaw: number; speed: number; tick: number };
  hint?: number; // zuletzt beachteter Zonen-Hinweis
};

const navOf = navs<HuntArena>((arena) => new Nav(width, depth, solidFor(grid(arena), true)));

// Läufer: zu der Kachel, die er mit dem größten Vorsprung vor allen Fängern erreicht.
function flee(game: HuntRunnerView, memory: Memory, rng: Rng): GameAction[] {
  const me = game.self;
  if (!me || (game.phase !== "brief" && game.phase !== "chase")) return [];
  const nav = navOf(game.arena);
  const here = nav.cell(me);
  const mine = nav.field(here);
  if (memory.goal === here) memory.goal = undefined;
  if (memory.goal === undefined || game.tick >= memory.until) {
    const pace = scale(game.chasers.length, game.arena);
    const threats = game.chasers.filter((h) => h.online).map((h) => ({ yaw: h.yaw, at: h, field: nav.field(nav.cell(h)) }));
    let best = -Infinity,
      goal: number | undefined;
    for (const cell of nav.cells) {
      // Wer stehen bleibt, wird gefunden: Neue Ziele liegen mindestens sechs Kacheln entfernt.
      if (mine[cell] === far || (mine[cell] < 6 && cell !== memory.goal)) continue;
      const spot = nav.center(cell);
      const arrive = mine[cell] / pace.runner;
      const caught = Math.min(
        14,
        ...threats.map((t) => t.field[cell] / pace.chaser + Math.abs(angleDiff(heading(t.at, spot), t.yaw)) * 0.17),
      );
      const lead = caught - arrive;
      let score = Math.min(lead, 3.5) * 1.2 + caught * 0.45 - arrive * 0.04 + rng.int(1500) / 1000;
      if (lead < 0.6) score -= 8 + (0.6 - lead) * 6;
      if (game.star.state === "on" && gap(spot, star) < 1) score += lead > 1.4 ? 6 : -2;
      if (cell === memory.goal) score += 0.8; // Trägheit
      if (score > best) (best = score), (goal = cell);
    }
    memory.goal = goal;
    memory.until = game.tick + 8;
  }
  if (memory.goal === undefined) return [];
  const { x, y } = push(me, nav.toward(me, memory.goal, 4));
  return [["huntStick", game.id, game.round, x, y]];
}

// Kein Sichtkontakt: eine Kachel in der gemeldeten Zone, sonst eine, die zur eigenen Meterzahl passt.
function search(tv: HuntHostView, me: Spot, seat: number, meters: number | undefined, memory: Memory, rng: Rng) {
  const nav = navOf(tv.arena);
  const here = nav.cell(me);
  const hint = tv.events.filter((e) => (e.kind === "zone" || e.kind === "hier") && e.seat !== seat).at(-1);
  const fresh = hint?.zone && hint.id !== memory.hint ? hint : undefined;
  if (fresh) memory.hint = fresh.id;
  if (fresh || memory.goal === undefined || memory.goal === here || tv.tick >= memory.until) {
    const steps = nav.field(here);
    const cells = nav.cells.filter((c) => {
      const spot = nav.center(c);
      return steps[c] !== far && (!fresh || zoneOf(spot.x, spot.z) === fresh.zone);
    });
    let best = Infinity;
    for (let n = 0; n < 16 && cells.length; n++) {
      const cell = cells[rng.int(cells.length)];
      const off = Math.abs(gap(me, nav.center(cell)) - (meters ?? 10)) + rng.int(3);
      if (off < best) (best = off), (memory.goal = cell);
    }
    memory.until = tv.tick + 5 * tps;
  }
  return memory.goal;
}

function chase(game: HuntChaserView, tv: HuntHostView, seat: number, memory: Memory, rng: Rng): GameAction[] {
  const me = tv.chasers.find((c) => c.seat === seat);
  if (!me || game.phase !== "chase") return [];
  const nav = navOf(tv.arena);
  const actions: GameAction[] = [];
  // Der Fernseher zeigt den Läufer allen. Ab und zu übersieht ihn der Bot trotzdem.
  const visible = rng.int(8) ? tv.runner : undefined;
  if (visible) memory.seen = { x: visible.x, z: visible.z, yaw: visible.yaw, speed: visible.speed, tick: tv.tick };

  let target: Spot | undefined;
  const seen = memory.seen;
  if (seen) {
    const age = (tv.tick - seen.tick) / tps;
    // Der Nächste hält direkt drauf, die anderen schneiden den Weg ab.
    const nearest = tv.chasers.every((c) => !c.online || gap(c, seen) >= gap(me, seen));
    const ahead = seen.speed * Math.min(2, age + (nearest ? 0.25 : 1.2));
    target = { x: seen.x + Math.cos(seen.yaw) * ahead, z: seen.z + Math.sin(seen.yaw) * ahead };
    if (!nav.free(target)) target = seen;
    if (age > 4 || (age > 0.5 && gap(me, target) < 1.5)) memory.seen = target = undefined;
  }
  if (!target) {
    const goal = search(tv, me, seat, game.self.meters, memory, rng);
    if (goal === undefined) return [];
    target = nav.center(goal);
  }
  const direct = clearLine(me.x, me.z, target.x, target.z, nav.solid);
  const next = direct ? target : nav.toward(me, nav.cell(target), 4);
  const theta = angleDiff(heading(me, next) + spread(rng, 0.08), me.yaw);
  const stick = toward(theta);
  actions.push(["huntStick", game.id, game.round, stick.x, stick.y]);
  if (visible && direct && gap(me, visible) < 2.2 && Math.abs(theta) < 0.25 && game.self.pose === "run" && rng.int(3))
    actions.push(["hunt", game.id, game.round, { type: "leap" }]);
  if (visible?.by.includes(seat) && game.self.hereCool <= 0 && rng.int(20) === 0)
    actions.push(["hunt", game.id, game.round, { type: "here" }]);
  return actions;
}

// Lampionjagd: Der Läufer sieht auf dem eigenen Handy alle Fänger, die Fänger sehen sich selbst nur am Fernseher.
export const hunt: LiveAdapter<HuntView, Memory> = {
  every: 150,
  memory: () => ({ round: 0, until: 0 }),
  act({ game, seat, memory, rng, screen }) {
    if (game.paused || (game.phase !== "brief" && game.phase !== "chase")) return [];
    if (memory.round !== game.round) {
      memory.round = game.round;
      memory.until = 0;
      memory.goal = memory.seen = memory.hint = undefined;
    }
    if (game.role === "runner") return flee(game, memory, rng);
    if (game.role === "chaser" && screen?.role === "host") return chase(game, screen, seat, memory, rng);
    return [];
  },
};
