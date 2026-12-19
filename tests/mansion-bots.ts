// Spukvilla: einfache Bots für die Balance-Simulation (Spec 4, Meilenstein 3). Keine Testdatei (kein *.test.ts).
// Jäger: Packs holen, zu Hilferufen laufen, dem zuletzt gesehenen Geist folgen, sonst Streife mit wechselndem Licht.
// Geist: Kegeln ausweichen, Einzelgänger erschrecken, bei zwei Kegeln flackern.
// Bots lesen nur Ansichten, die auch echte Spieler bekommen (Host-Ansicht, eigene Geist-Ansicht).
import {
  briefTicks,
  depth,
  grid,
  lit,
  opaque,
  solidFor,
  width,
  type Cell,
  type MansionGhostView,
  type MansionGrid,
  type MansionMap,
  type MansionPublic,
  type Solid,
} from "../src/shared/mansion.ts";
import { Mansion, type MansionOptions } from "../src/server/mansion.ts";
import { seeded, type Rng } from "../src/server/tavern/rng.ts";

const steps = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

// Breitensuche vom Ziel aus: Entfernung in Kacheln für jede erreichbare Kachel.
const fields = new Map<string, Int16Array>();
function field(g: MansionGrid, role: "hunter" | "ghost", c: Cell) {
  const key = g.key + role + c.col + ":" + c.row;
  let f = fields.get(key);
  if (f) return f;
  const solid = solidFor(g, role);
  f = new Int16Array(width * depth).fill(-1);
  f[c.row * width + c.col] = 0;
  const queue = [c];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const [dc, dr] of steps) {
      const n = { col: cur.col + dc, row: cur.row + dr };
      if (n.col < 0 || n.row < 0 || n.col >= width || n.row >= depth || solid(n.col, n.row)) continue;
      if (f[n.row * width + n.col] >= 0) continue;
      f[n.row * width + n.col] = f[cur.row * width + cur.col] + 1;
      queue.push(n);
    }
  }
  fields.set(key, f);
  return f;
}
// Mittelpunkt der Nachbarkachel mit der kleinsten Entfernung zum Ziel.
function nextStep(g: MansionGrid, role: "hunter" | "ghost", x: number, z: number, goal: Cell) {
  const f = field(g, role, goal);
  const col = Math.floor(x),
    row = Math.floor(z);
  let best: Cell | undefined,
    bd = f[row * width + col] < 0 ? Infinity : f[row * width + col];
  for (const [dc, dr] of steps) {
    const n = { col: col + dc, row: row + dr };
    if (n.col < 0 || n.row < 0 || n.col >= width || n.row >= depth) continue;
    const d = f[n.row * width + n.col];
    if (d >= 0 && d < bd) (bd = d), (best = n);
  }
  return best;
}
const toward = (x: number, z: number, tx: number, tz: number) => {
  const d = Math.hypot(tx - x, tz - z) || 1;
  return { x: (tx - x) / d, y: (tz - z) / d };
};

export type Roster = { seat: number; name: string; character: number }[];
export const roster = (n: number): Roster => Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));

type Bot = {
  goal?: Cell;
  goalAt: number;
  lamp: boolean;
  seenAt: number;
  firstAt: number; // Beginn der aktuellen Sichtung (Reaktionszeit)
  seen?: { x: number; z: number };
  helpAt: number;
  wobble: number; // Zielfehler (rad), wechselt alle 1,5 s
};

// Eine komplette Runde. Gibt den Ausgang und Kennzahlen zurück.
export function playRound(n: number, seed: number, map: MansionMap, extra: MansionOptions = {}) {
  const rng: Rng = seeded(seed * 7919 + n);
  const bot = seeded(seed * 104729 + 17);
  const m = new Mansion(roster(n), () => undefined, () => true, { ghost: 1, map, timer: false, rng, rotation: false, ...extra });
  m.command(0, m.id, 1, { type: "begin" });
  m.command(1, m.id, 1, { type: "corner", corner: bot.int(4) });
  const g = grid(map);
  const light = opaque(g);
  const ghostSolid: Solid = solidFor(g, "ghost");
  const bots = new Map<number, Bot>();
  for (let s = 2; s <= n; s++) bots.set(s, { goalAt: -1e9, lamp: false, seenAt: -1e9, firstAt: -1e9, helpAt: -1e9, wobble: 0 });
  let ghostGoal: number | undefined;
  let ticks = 0;
  const limit = briefTicks + 220 * 20;
  while (m.phase !== "result" && m.phase !== "finished" && ticks++ < limit) {
    m.step();
    if (m.phase !== "hunt" || m.tick % 2) continue;
    const pub = m.view(0) as MansionPublic;
    // --- Jäger ---
    for (const [seat, b] of bots) {
      const me = pub.hunters.find((h) => h.seat === seat);
      if (!me || !m.hunters.some((h) => h.seat === seat)) continue;
      if (me.state === "fainted") {
        if (m.tick - b.helpAt > 70) {
          m.command(seat, m.id, 1, { type: "help" });
          b.helpAt = m.tick;
        }
        continue;
      }
      if (pub.ghost) {
        if (m.tick - b.seenAt > 40) b.firstAt = m.tick;
        (b.seenAt = m.tick), (b.seen = { x: pub.ghost.x, z: pub.ghost.z });
      }
      if (m.tick % 30 === 0) b.wobble = (bot.int(201) / 100 - 1) * 0.5;
      const down = pub.hunters.find((h) => h.state === "fainted" && h.online && h.seat !== seat);
      let goal: { x: number; z: number } | undefined;
      let want = false;
      let aim = false;
      if (b.seen && m.tick - b.seenAt <= 30 && m.tick - b.firstAt >= 12) {
        goal = b.seen;
        want = me.battery > 3;
        aim = Math.hypot(me.x - goal.x, me.z - goal.z) < 3.2;
      } else if (down) {
        goal = down;
        want = me.battery > 25;
        aim = Math.hypot(me.x - down.x, me.z - down.z) < 3.4;
      } else if (me.battery < 50 && pub.packs.length) {
        const p = pub.packs.reduce((a, c) =>
          Math.hypot(c.col + 0.5 - me.x, c.row + 0.5 - me.z) < Math.hypot(a.col + 0.5 - me.x, a.row + 0.5 - me.z) ? c : a,
        );
        goal = { x: p.col + 0.5, z: p.row + 0.5 };
      } else {
        if (!b.goal || m.tick - b.goalAt > 200 || Math.hypot(me.x - b.goal.col - 0.5, me.z - b.goal.row - 0.5) < 1) {
          const rooms = g.def.rooms;
          const r = rooms[bot.int(rooms.length)];
          b.goal = { col: r.c0 + bot.int(r.c1 - r.c0 + 1), row: r.r0 + bot.int(r.r1 - r.r0 + 1) };
          if (!g.tiles[b.goal.row * width + b.goal.col].match(/[.HGB]/)) b.goal = g.packs[bot.int(g.packs.length)];
          b.goalAt = m.tick;
        }
        goal = { x: b.goal.col + 0.5, z: b.goal.row + 0.5 };
        // Streife: ein Teil der Zeit mit Licht (spart Akku), die Lampe zeigt in Laufrichtung.
        want = me.battery > 35 && (Math.floor(m.tick / 40) + seat) % 2 === 0;
      }
      const on = me.lamp === "on" || me.lamp === "flicker";
      if (want !== on && !(want && me.lamp === "empty")) m.command(seat, m.id, 1, { type: "lamp", on: want });
      if (aim) {
        const v = toward(me.x, me.z, goal.x, goal.z);
        const a = Math.atan2(v.y, v.x) + b.wobble;
        m.stick(seat, m.id, 1, Math.cos(a) * 0.3, Math.sin(a) * 0.3);
      } else {
        const cell = { col: Math.floor(goal.x), row: Math.floor(goal.z) };
        const nx = nextStep(g, "hunter", me.x, me.z, cell);
        const v = nx ? toward(me.x, me.z, nx.col + 0.5, nx.row + 0.5) : { x: 0, y: 0 };
        m.stick(seat, m.id, 1, v.x, v.y);
      }
    }
    // --- Geist ---
    const gv = m.view(m.ghost) as MansionGhostView;
    const self = gv.self;
    if (!self) continue;
    const lamps = pub.hunters.filter((h) => h.online && h.lamp === "on");
    const litAt = (x: number, z: number) => lamps.filter((h) => lit(h, x, z, light)).length;
    // Vorsicht: Jeder wache Jäger könnte die Lampe einschalten, also zählen auch dunkle Kegel als Gefahrenzone.
    const danger = (x: number, z: number) =>
      pub.hunters.filter((h) => h.online && h.state === "active" && lit(h, x, z, light)).length;
    const active = pub.hunters.filter((h) => h.online && h.state === "active");
    if (!active.length) continue;
    // Ziel: der Einzelgänger (größter Abstand zu den anderen Jägern, nah am Geist).
    const score = (h: (typeof active)[number]) => {
      const others = pub.hunters.filter((o) => o !== h && o.online).map((o) => Math.hypot(o.x - h.x, o.z - h.z));
      return Math.min(...others, 12) - 0.6 * Math.hypot(h.x - self.x, h.z - self.z);
    };
    if (ghostGoal === undefined || !active.some((h) => h.seat === ghostGoal) || m.tick % 100 === 0)
      ghostGoal = active.reduce((a, c) => (score(c) > score(a) ? c : a)).seat;
    const target = active.find((h) => h.seat === ghostGoal)!;
    const near = litAt(self.x, self.z);
    if (near >= 2 && gv.flickers > 0 && gv.flickerCool === 0) m.command(m.ghost, m.id, 1, { type: "flicker" });
    if (gv.canScare.length) {
      m.command(m.ghost, m.id, 1, { type: "scare", target: gv.canScare.includes(target.seat) ? target.seat : gv.canScare[0] });
    }
    let dir = { x: 0, y: 0 };
    const cell = { col: Math.floor(target.x), row: Math.floor(target.z) };
    if (near > 0) {
      // Aus dem Licht: Richtung mit unbeleuchtetem Ziel, möglichst weit weg von den Lampen.
      let best = -1e9;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const x = self.x + Math.cos(a) * 1.4,
          z = self.z + Math.sin(a) * 1.4;
        if (ghostSolid(Math.floor(x), Math.floor(z))) continue;
        const sc = -litAt(x, z) * 10 + lamps.reduce((s, h) => s + Math.min(6, Math.hypot(h.x - x, h.z - z)), 0);
        if (sc > best) (best = sc), (dir = { x: Math.cos(a), y: Math.sin(a) });
      }
      if (gv.sprint.cool === 0) m.command(m.ghost, m.id, 1, { type: "sprint" });
    } else {
      const nx = nextStep(g, "ghost", self.x, self.z, cell);
      const v = nx ? toward(self.x, self.z, nx.col + 0.5, nx.row + 0.5) : { x: 0, y: 0 };
      // Nicht in einen Kegel hineinlaufen: Seitwärts ausweichen oder warten.
      const ahead = (vx: number, vy: number) =>
        danger(self.x + vx * 0.9, self.z + vy * 0.9) + danger(self.x + vx * 1.8, self.z + vy * 1.8);
      if (ahead(v.x, v.y) === 0) dir = v;
      else {
        const alt = [
          { x: -v.y, y: v.x },
          { x: v.y, y: -v.x },
        ].find((d) => ahead(d.x, d.y) === 0 && !ghostSolid(Math.floor(self.x + d.x * 0.9), Math.floor(self.z + d.y * 0.9)));
        if (alt) dir = alt; // sonst im Dunkeln warten, bis die Kegel weiterziehen
      }
      if (Math.hypot(target.x - self.x, target.z - self.z) < 5 && gv.sprint.cool === 0 && dir.x !== 0)
        m.command(m.ghost, m.id, 1, { type: "sprint" });
    }
    m.stick(m.ghost, m.id, 1, dir.x, dir.y);
  }
  return { outcome: m.outcome, hp: m.hp, maxHp: m.maxHp, ticks: m.elapsed, m };
}
