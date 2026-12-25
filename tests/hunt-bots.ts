// Lampionjagd: Bots für die Balance-Simulation (Spec 4, M3). Sie nutzen nur, was ein Mensch in der Rolle hat:
// Der Läufer kennt Karte, Fänger (Ort, Blickrichtung) und Stern. Ein Fänger kennt seine Kachel, die eigene Meterzahl,
// den Läufer in Takten, in denen der Fernseher ihn zeigt (`seen.by`), die öffentlichen Zonen-Hinweise und ruft sich
// den Läufer mit 1,2 s Verzögerung als Zone zu. Dazu kommen menschliche Schwächen: Reaktionsverzögerung, Lenkfehler.
import { Hunt } from "../src/server/hunt.ts";
import { toward } from "../src/server/huntSteer.ts";
import {
  briefTicks,
  clearLine,
  depth,
  grid,
  layout,
  opaque,
  scale,
  solidFor,
  star,
  tps,
  width,
  zoneOf,
  type HuntArena,
  type HuntRunnerView,
  type Zone,
} from "../src/shared/hunt.ts";
import { seeded } from "../src/server/tavern/rng.ts";

const N = width * depth;
const idx = (col: number, row: number) => row * width + col;
const cellOf = (x: number, z: number) => idx(Math.floor(x), Math.floor(z));
const center = (i: number) => ({ x: (i % width) + 0.5, z: Math.floor(i / width) + 0.5 });

// Mulberry32 für Gleitkomma; die Bots haben ihre eigene Zufallsquelle, damit die Karte unberührt bleibt.
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Field = {
  walk: boolean[]; // begehbar zu Fuß (ohne Rutschen)
  dist: Uint16Array; // dist[to * N + from] in Kacheln, 65535 = nicht erreichbar
  open: boolean[];
};
const fields = new Map<HuntArena, Field>();
const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
function field(arena: HuntArena): Field {
  let f = fields.get(arena);
  if (f) return f;
  const solid = solidFor(grid(arena), true);
  const walk = Array.from({ length: N }, (_, i) => !solid(i % width, Math.floor(i / width)));
  const dist = new Uint16Array(N * N).fill(65535);
  for (let to = 0; to < N; to++) {
    if (!walk[to]) continue;
    const base = to * N;
    const queue = [to];
    dist[base + to] = 0;
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i];
      for (const [dc, dr] of steps) {
        const col = (c % width) + dc,
          row = Math.floor(c / width) + dr;
        if (col < 0 || row < 0 || col >= width || row >= depth) continue;
        const n = idx(col, row);
        if (!walk[n] || dist[base + n] !== 65535) continue;
        dist[base + n] = dist[base + c] + 1;
        queue.push(n);
      }
    }
  }
  // Wie frei ist eine Kachel? Anteil begehbarer Kacheln im 5 × 5-Umfeld.
  const open = walk.map((w, i) => {
    if (!w) return false;
    let n = 0;
    for (let dr = -2; dr <= 2; dr++)
      for (let dc = -2; dc <= 2; dc++) {
        const col = (i % width) + dc,
          row = Math.floor(i / width) + dr;
        if (col >= 0 && row >= 0 && col < width && row < depth && walk[idx(col, row)]) n++;
      }
    return n >= 14;
  });
  f = { walk, dist, open };
  fields.set(arena, f);
  return f;
}

// Nächster Wegpunkt auf dem kürzesten Weg: bis zu vier Kacheln voraus, solange die Sicht frei ist.
function waypoint(f: Field, solid: (c: number, r: number) => boolean, x: number, z: number, to: number) {
  let c = cellOf(x, z);
  let best = center(c);
  for (let k = 0; k < 4 && c !== to; k++) {
    let next = -1,
      d = f.dist[to * N + c];
    for (const [dc, dr] of steps) {
      const col = (c % width) + dc,
        row = Math.floor(c / width) + dr;
      if (col < 0 || row < 0 || col >= width || row >= depth) continue;
      const n = idx(col, row);
      if (f.dist[to * N + n] < d) {
        d = f.dist[to * N + n];
        next = n;
      }
    }
    if (next < 0) break;
    const p = center(next);
    if (!clearLine(x, z, p.x, p.z, solid) && k > 0) break;
    best = p;
    c = next;
  }
  return best;
}

const angle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export type Params = {
  delay: number; // Reaktionsverzögerung auf die Läuferposition in Takten
  wobble: number; // Lenkfehler der Fänger in rad
  hush: number; // Wahrscheinlichkeit je Entscheidung, dass ein Fänger den Läufer im Bild übersieht
};
export const human: Params = { delay: 4, wobble: 0.1, hush: 0.1 };

export type Round = { outcome: "gefangen" | "entkommen" | "aborted"; ticks: number };

export function playRound(arena: HuntArena, f: number, seed: number, options: { seconds?: number; params?: Params; trace?: (game: Hunt) => void } = {}): Round {
  const params = options.params ?? human;
  const rnd = random(seed * 7919 + 13);
  const people = Array.from({ length: f + 1 }, (_, i) => ({ seat: i + 1, name: "B" + (i + 1), character: i }));
  const game = new Hunt(
    people,
    () => {},
    () => true,
    { runner: 1, arena, timer: false, rng: seeded(seed), seconds: options.seconds, manual: options.seconds !== undefined, rotation: false },
    [],
    () => people,
  );
  game.command(0, game.id, 1, { type: "begin" });
  const fl = field(arena);
  const solid = solidFor(grid(arena), true);
  const light = opaque(grid(arena), true);
  const rs = scale(f);
  const pace = (rate: number) => rate; // Platzhalter, damit Tempo-Änderungen an einer Stelle stehen

  // --- Läufer ------------------------------------------------------------------------------
  let goal = -1,
    goalScore = -Infinity;
  const runnerStick = (): { x: number; y: number } => {
    const me = (game.view(1) as HuntRunnerView).self!;
    const meCell = cellOf(me.x, me.z);
    const state = game.star.state;
    if (game.tick % 8 === 1 || goal < 0) {
      let best = -1,
        top = -Infinity;
      for (let c = 0; c < N; c++) {
        if (!fl.walk[c] || fl.dist[c * N + meCell] === 65535) continue;
        // Wer sich nicht bewegt, wird gefunden: Ziele liegen mindestens sechs Kacheln entfernt.
        if (fl.dist[c * N + meCell] < 6 && c !== goal) continue;
        const tMe = fl.dist[c * N + meCell] / pace(rs.runner);
        let tCh = Infinity;
        const p = center(c);
        for (const h of game.chasers) {
          const hc = cellOf(h.x, h.z);
          // Wer abgewandt steht, verliert eine halbe Sekunde fürs Drehen.
          const turn = Math.abs(angle(Math.atan2(p.z - h.z, p.x - h.x) - h.yaw)) / (Math.PI * 1.1);
          const t = fl.dist[c * N + hc] / pace(rs.chaser) + turn * 0.6 - (h.pose === "leap" ? 0 : 0.2);
          if (t < tCh) tCh = t;
        }
        const margin = tCh - tMe;
        let score = Math.min(margin, 3.5) * 1.2 + Math.min(tCh, 14) * 0.45 - tMe * 0.04 + rnd() * 1.5;
        if (!fl.open[c]) score -= 1.2; // Sackgassen meiden
        if (margin < 0.6) score -= 8 + (0.6 - margin) * 6;
        // Stern: Wer ihn sicher erreicht, holt ihn sich.
        if (state === "on" && Math.hypot(p.x - star.x, p.z - star.z) < 1) score += margin > 1.4 ? 6 : -2;
        // Verdeckt: Wer außerhalb aller Sichtkegel liegt, wird nicht gemeldet.
        if (c === goal) score += 0.8; // Trägheit
        if (score > top) {
          top = score;
          best = c;
        }
      }
      if (best >= 0) {
        goal = best;
        goalScore = top;
      }
    }
    if (goal < 0 || goal === meCell) {
      // Angekommen: gleich ein neues Ziel suchen.
      goal = -1;
      return { x: 0, y: 0 };
    }
    const w = waypoint(fl, solid, me.x, me.z, goal);
    const dx = w.x - me.x,
      dz = w.z - me.z;
    const d = Math.hypot(dx, dz) || 1;
    void goalScore;
    return { x: dx / d, y: dz / d };
  };

  // --- Fänger ------------------------------------------------------------------------------
  type Mind = {
    belief: Float32Array;
    history: { x: number; z: number }[]; // Läufer in den letzten Takten, wie vom Fernseher gezeigt
    target: number;
    heading: number; // Lenkfehler
    seenAt: number;
  };
  const uniform = () => {
    const b = new Float32Array(N);
    for (let c = 0; c < N; c++) {
      const p = center(c);
      if (fl.walk[c] && Math.hypot(p.x - star.x, p.z - star.z) > 7) b[c] = 1;
    }
    return b;
  };
  const minds: Mind[] = game.chasers.map(() => ({ belief: uniform(), history: [], target: -1, heading: 0, seenAt: -1e9 }));
  // Zonenrufe: (Zone, Takt des Sehens). Ein Zuruf kommt mit 1,2 s Verzögerung an.
  const shouts: { zone: Zone; at: number }[] = [];
  let hint: { zone: Zone; at: number } | undefined;
  let lastHint = 0;
  // Sichtungen des Teams (Ort, Takt): Wer ihn sieht, ruft Ort und Richtung, die anderen hören es mit Verzögerung.
  const sightings: { x: number; z: number; at: number }[] = [];
  const shared = () => {
    const late = sightings.filter((s) => game.tick - s.at >= params.delay);
    const last = late.at(-1);
    if (!last || game.tick - last.at > 3 * tps) return undefined;
    const before = late.find((s) => last.at - s.at >= 6) ?? late[0];
    const span = Math.max(1, last.at - before.at);
    return { x: last.x, z: last.z, vx: ((last.x - before.x) / span) * tps, vz: ((last.z - before.z) / span) * tps };
  };

  const decide = (i: number) => {
    const h = game.chasers[i];
    const m = minds[i];
    const seat = h.seat;
    const b = m.belief;
    const me = { x: h.x, z: h.z };
    const sees = !!game.seen?.by.includes(seat) && rnd() >= params.hush;
    if (sees) {
      m.history.push({ x: game.seen!.x, z: game.seen!.z });
      if (m.history.length > 12) m.history.shift();
      m.seenAt = game.tick;
    } else if (game.tick - m.seenAt > params.delay) m.history.length = 0;
    // Diffusion: Der Läufer entfernt sich um etwa eine Kachel je 0,25 s.
    const next = new Float32Array(N);
    for (let c = 0; c < N; c++) {
      if (!fl.walk[c] || b[c] === 0) continue;
      let n = 0;
      const out: number[] = [];
      for (const [dc, dr] of steps) {
        const col = (c % width) + dc,
          row = Math.floor(c / width) + dr;
        if (col < 0 || row < 0 || col >= width || row >= depth) continue;
        const k = idx(col, row);
        if (fl.walk[k]) out.push(k);
        n++;
      }
      next[c] += b[c] * 0.5;
      for (const k of out) next[k] += (b[c] * 0.5) / out.length;
    }
    b.set(next);
    const known = m.history.length > params.delay ? m.history[m.history.length - 1 - params.delay] : undefined;
    if (known) {
      b.fill(0);
      b[cellOf(known.x, known.z)] = 1;
    } else {
      // Was ich selbst sehe und der Läufer nicht ist, scheidet aus.
      const half = layout(f).hfov / 2 + 0.1;
      for (let c = 0; c < N; c++) {
        if (b[c] === 0) continue;
        const p = center(c);
        const dx = p.x - me.x,
          dz = p.z - me.z;
        const d = Math.hypot(dx, dz);
        if (d > 16) continue;
        if (d > 0.5 && Math.abs(angle(Math.atan2(dz, dx) - h.yaw)) > half) continue;
        if (clearLine(me.x, me.z, p.x, p.z, light)) b[c] *= 0.02;
      }
      // Meterzahl: Der Läufer liegt auf einem Ring um mich.
      if (h.meters !== undefined) {
        for (let c = 0; c < N; c++) {
          if (b[c] === 0) continue;
          const p = center(c);
          const d = Math.hypot(p.x - me.x, p.z - me.z);
          if (d > h.meters - 1.5 && d <= h.meters + 0.4) continue;
          b[c] *= 0.05;
        }
      }
      // Zuruf: Der Läufer war vor kurzem in dieser Zone.
      const call = [...shouts].reverse().find((s) => game.tick - s.at >= 1.2 * tps && game.tick - s.at < 9 * tps);
      const note = hint && game.tick - hint.at < 5 * tps ? hint : undefined;
      for (const z of [call?.zone, note?.zone]) {
        if (!z) continue;
        for (let c = 0; c < N; c++) {
          const p = center(c);
          if (b[c] > 0 && zoneOf(p.x, p.z) === z) b[c] *= 2.5;
        }
      }
    }
    let sum = 0;
    for (let c = 0; c < N; c++) sum += b[c];
    if (sum < 1e-9) b.set(uniform());
    else for (let c = 0; c < N; c++) b[c] /= sum;
    // Ziel: wahrscheinlich und nah.
    const meCell = cellOf(me.x, me.z);
    // Abschneiden: Wer nicht der nächste ist, läuft dem Läufer voraus – an eine Stelle, die er vor ihm erreicht.
    const team = shared();
    if (team && f > 1) {
      const runnerCell = cellOf(team.x, team.z);
      const mine = fl.dist[runnerCell * N + meCell];
      const nearest = game.chasers.every((o) => o === h || fl.dist[runnerCell * N + cellOf(o.x, o.z)] >= mine);
      // Nah dran (unter fünf Kacheln und im Bild) greift jeder direkt an.
      if (!nearest && mine !== 65535 && !(sees && mine <= 5)) {
        const speed = Math.hypot(team.vx, team.vz) || 1;
        let pick = -1,
          best = Infinity;
        for (let c = 0; c < N; c++) {
          if (!fl.walk[c]) continue;
          const p = center(c);
          const ahead = ((p.x - team.x) * team.vx + (p.z - team.z) * team.vz) / speed;
          if (ahead < 3) continue; // vor ihm, nicht hinter ihm
          const tRunner = fl.dist[c * N + runnerCell] / pace(rs.runner);
          const tMe = fl.dist[c * N + meCell] / pace(rs.chaser);
          if (tMe > tRunner - 0.3) continue; // zu spät
          const score = tRunner - tMe * 0.5 + (ahead > 14 ? 3 : 0);
          if (score < best) {
            best = score;
            pick = c;
          }
        }
        if (pick >= 0) {
          m.target = pick;
          return { known: undefined, sees, cut: true };
        }
      }
    }
    let top = -1;
    for (let c = 0; c < N; c++) {
      if (b[c] < 1e-6) continue;
      const d = fl.dist[c * N + meCell];
      if (d === 65535) continue;
      const score = b[c] / (1 + 0.1 * d) + (c === m.target ? b[c] * 0.25 : 0);
      if (score > top) {
        top = score;
        m.target = c;
      }
    }
    return { known: nearestSees(known, h), sees, cut: false };
  };
  // Nur der Nächste jagt direkt; wer ihn zwar sieht, aber nicht der Nächste ist, verfolgt das Abschneide-Ziel.
  const nearestSees = (known: { x: number; z: number } | undefined, h: (typeof game.chasers)[number]) => known;

  const chaserStick = (i: number, info: { known?: { x: number; z: number }; sees: boolean; cut: boolean }) => {
    const h = game.chasers[i];
    const m = minds[i];
    let to = center(m.target >= 0 ? m.target : cellOf(h.x, h.z));
    let direct = false;
    if (info.known) {
      // Vorhalt: Der Läufer ist weiter, als ich ihn sehe.
      const hist = m.history;
      const old = hist[Math.max(0, hist.length - 1 - params.delay - 3)];
      const vx = (info.known.x - old.x) / 3,
        vz = (info.known.z - old.z) / 3;
      to = { x: info.known.x + vx * (params.delay + 2), z: info.known.z + vz * (params.delay + 2) };
      if (!clearLine(h.x, h.z, to.x, to.z, solid)) to = { x: info.known.x, z: info.known.z };
      direct = clearLine(h.x, h.z, to.x, to.z, solid);
    }
    const dist = Math.hypot(to.x - h.x, to.z - h.z);
    const wp = direct ? to : waypoint(fl, solid, h.x, h.z, cellOf(to.x, to.z));
    m.heading += (rnd() - 0.5) * params.wobble;
    m.heading *= 0.9;
    const want = Math.atan2(wp.z - h.z, wp.x - h.x) + m.heading;
    const theta = angle(want - h.yaw);
    // Hechtsprung: nah, voraus, frei – und nicht aus dem Bild des Läufers heraus.
    if (info.known && direct && dist < 2.2 && Math.abs(theta) < 0.22 && h.pose === "run")
      game.command(h.seat, game.id, 1, { type: "leap" });
    const stick = toward(theta);
    game.stick(h.seat, game.id, 1, stick.x, stick.y);
  };

  // --- Runde ----------------------------------------------------------------------------------
  let ticks = 0;
  while (game.phase === "brief" || game.phase === "chase") {
    if (game.tick % 2 === 0) {
      const r = runnerStick();
      game.stick(1, game.id, 1, r.x, r.y);
    }
    if (game.phase === "chase" && game.tick % 2 === 1) {
      const infos = game.chasers.map((_, i) => decide(i));
      infos.forEach((info, i) => chaserStick(i, info));
      // Rufen sich die Fänger die Läuferzone zu? Wer ihn sieht, sagt sie an.
      if (game.seen?.by.length) {
        shouts.push({ zone: zoneOf(game.seen.x, game.seen.z), at: game.tick });
        sightings.push({ x: game.seen.x, z: game.seen.z, at: game.tick });
        if (sightings.length > 80) sightings.splice(0, 40);
      }
      if (shouts.length > 40) shouts.splice(0, 20);
      const zone = [...game.events].reverse().find((e) => e.kind === "zone" && e.zone && e.id > lastHint);
      if (zone) {
        lastHint = zone.id;
        hint = { zone: zone.zone!, at: game.tick };
      }
    }
    game.step();
    options.trace?.(game);
    ticks++;
    if (ticks > (options.seconds ?? 150) * tps + briefTicks + 400) break;
  }
  game.dispose();
  return { outcome: game.outcome ?? "aborted", ticks: game.elapsed };
}
