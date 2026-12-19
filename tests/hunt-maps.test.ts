// Lampionjagd: Kartenvalidierung (Spec 1.12, Regeln 1–9) für alle drei Arenen: Lampion-Garten, Moor- & Brückenpark, Winter-Hafen.
import test from "node:test";
import assert from "node:assert/strict";
import {
  body,
  chaserStarts,
  clearLine,
  depth,
  grid,
  ground,
  groundOf,
  mapKeys,
  paceAt,
  opaque,
  solidFor,
  tile,
  width,
  zoneOf,
  type Cell,
  type Zone,
} from "../src/shared/hunt.ts";
import { move } from "../src/server/mansionPhysics.ts";
import { catchAngle } from "../src/client/hunt/cameras.ts";
import { findPortals, postsOf } from "../src/client/hunt/portals.ts";
import { tallOf } from "../src/client/hunt/Portals3d.ts";

const steps = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
// Symmetrien je Arena: alle müssen den Grundriss auf sich selbst abbilden. Bei Drehungen drehen die Pfeile der Rutschen mit.
const turned = (t: string) => ({ ">": "<", "<": ">", "^": "v", v: "^" })[t] ?? t;
type Mirror = { at: (c: number, r: number) => number[]; flip: (t: string) => string };
const same = (t: string) => t;
const mirrors: Record<string, Mirror[]> = {
  garten: [
    { at: (c, r) => [width - 1 - c, r], flip: same },
    { at: (c, r) => [c, depth - 1 - r], flip: same },
  ],
  moor: [{ at: (c, r) => [width - 1 - c, depth - 1 - r], flip: turned }],
  hafen: [{ at: (c, r) => [width - 1 - c, depth - 1 - r], flip: turned }],
};
const outer: Zone[] = ["rot", "gelb", "gruen", "blau"];

for (const key of mapKeys) {
  const g = grid(key);
  const solid = solidFor(g, true);
  const cells: Cell[] = [];
  for (let row = 0; row < depth; row++) for (let col = 0; col < width; col++) if (!solid(col, row)) cells.push({ col, row });
  const id = (c: number, r: number) => r * width + c;
  // Größte zusammenhängende Fläche ohne die gesperrten Kacheln.
  function largest(blocked: (c: number, r: number) => boolean) {
    const seen = new Set<number>();
    let best = 0;
    for (const start of cells) {
      if (seen.has(id(start.col, start.row)) || blocked(start.col, start.row)) continue;
      const queue = [start];
      seen.add(id(start.col, start.row));
      for (let i = 0; i < queue.length; i++)
        for (const [dc, dr] of steps) {
          const c = queue[i].col + dc,
            r = queue[i].row + dr;
          if (solid(c, r) || blocked(c, r) || seen.has(id(c, r))) continue;
          seen.add(id(c, r));
          queue.push({ col: c, row: r });
        }
      best = Math.max(best, queue.length);
    }
    return best;
  }

  test(key + " 1: Form, Rand und Markierungen", () => {
    assert.equal(g.def.rows.length, depth);
    for (const row of g.def.rows) assert.match(row, /^[#oGLF.w=<>^v]{32}$/);
    for (let c = 0; c < width; c++) assert(tile(g, c, 0) === "#" && tile(g, c, depth - 1) === "#");
    for (let r = 0; r < depth; r++) assert(tile(g, 0, r) === "#" && tile(g, width - 1, r) === "#");
    const count = (ch: string) => g.tiles.filter((t) => t === ch).length;
    assert.deepEqual([count("L"), count("F"), count("G")], [4, 8, 16]);
    assert.deepEqual(g.starts.map((s) => zoneOf(s.col, s.row)).sort(), [...outer].sort());
    for (const s of g.starts) {
      const d = Math.hypot(s.col + 0.5 - 16, s.row + 0.5 - 11);
      assert(d >= 15 && d <= 16, "Startabstand " + d);
    }
    for (const s of chaserStarts) assert.equal(tile(g, Math.floor(s.x), Math.floor(s.z)), "F");
    // Wahrzeichen: je eines pro Außenzone, genau auf seinen vier o-Kacheln; neutrale Bauwerke stehen daneben.
    assert.deepEqual(g.def.landmarks.map((l) => zoneOf(l.col, l.row)).sort(), [...outer].sort());
    const towers = [...g.def.landmarks, ...(g.def.extras ?? [])];
    for (const l of towers)
      for (const [c, r] of [[0, 0], [1, 0], [0, 1], [1, 1]]) assert.equal(tile(g, l.col + c, l.row + r), "o");
    assert.equal(count("o"), towers.length * 4, "jede o-Kachel gehört zu einem Bauwerk");
  });

  test(key + " 2: Symmetrie", () => {
    const norm = (t: string) => ("LF".includes(t) ? "." : t);
    for (const { at, flip } of mirrors[key])
      for (let r = 0; r < depth; r++)
        for (let c = 0; c < width; c++) {
          const [mc, mr] = at(c, r);
          assert.equal(norm(flip(tile(g, c, r))), norm(tile(g, mc, mr)), `(${c},${r})`);
        }
  });

  test(key + " 3: eine zusammenhängende Fläche", () => {
    assert.equal(largest(() => false), cells.length);
  });

  test(key + " 4: kein einzelner Fänger kann jemanden einsperren", () => {
    for (const { col, row } of cells) {
      const near = (c: number, r: number) => Math.abs(c - col) <= 1 && Math.abs(r - row) <= 1;
      const rest = cells.filter((c) => !near(c.col, c.row)).length;
      const cut = rest - largest(near);
      assert(cut <= 4, `(${col},${row}) schneidet ${cut} Kacheln ab`);
    }
  });

  test(key + " 5: Wege sind mindestens zwei Kacheln breit", { skip: key !== "garten" }, () => {
    for (const { col, row } of cells) {
      const block = [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([dc, dr]) =>
        [[0, 0], [1, 0], [0, 1], [1, 1]].every(([c, r]) => !solid(col + dc + c, row + dr + r)),
      );
      assert(block, `(${col},${row}) ist eine Engstelle`);
    }
  });

  test(key + " 6: Rutschen haben feste Seiten, freie Enden und Länge 3", () => {
    const along: Record<string, readonly [number, number]> = { ">": [1, 0], "<": [-1, 0], "^": [0, -1], v: [0, 1] };
    let slides = 0;
    for (let r = 0; r < depth; r++)
      for (let c = 0; c < width; c++) {
        const t = tile(g, c, r);
        if (!along[t]) continue;
        slides++;
        const [dc, dr] = along[t];
        assert(solid(c + dr, r + dc) && solid(c - dr, r - dc), `Seite offen (${c},${r})`);
        if (tile(g, c - dc, r - dr) === t) continue;
        for (let i = 0; i < 3; i++) assert.equal(tile(g, c + dc * i, r + dr * i), t);
        for (const i of [-1, 3]) assert(!solid(c + dc * i, r + dr * i));
      }
    // Der Garten und das Moor haben keine Rutschen, der Hafen vier (je eine pro Zone).
    assert.equal(g.slides.length, key === "hafen" ? 4 : 0);
    assert.equal(slides, g.slides.length * 3);
    assert.deepEqual(g.slides.map((s) => zoneOf(s.cells[0].col, s.cells[0].row)).sort(), key === "hafen" ? [...outer].sort() : []);
  });

  test(key + " 6b: Rutschen sind nur von vorn zu betreten, wer rutscht, sieht seine Rutsche frei", () => {
    for (const s of g.slides) {
      const start = s.cells[0];
      assert(!solid(start.col, start.row), "Anfang ist begehbar");
      for (const c of s.cells.slice(1)) {
        assert(solid(c.col, c.row), "Rest ist fest für Nicht-Rutscher");
        assert(!solidFor(g, true, s)(c.col, c.row), "frei für den Rutscher");
      }
      // Eine andere Rutsche bleibt auch für ihn fest.
      for (const o of g.slides) if (o !== s) assert(solidFor(g, true, s)(o.cells[1].col, o.cells[1].row));
    }
  });

  test(key + " 6c: Wasser und Turbo liegen offen und frei im Weg, nie auf Start oder Pavillon", () => {
    const special = g.tiles.map((t, i) => ({ t, col: i % width, row: Math.floor(i / width) })).filter((c) => "w=".includes(c.t));
    assert.equal(special.length > 0, key === "moor", "Moor hat Wasser und Turbo, die anderen Arenen nicht");
    for (const c of special) {
      assert(!solid(c.col, c.row));
      assert.notEqual(groundOf(g, c.col + 0.5, c.row + 0.5), "floor");
      assert(!(c.col >= 13 && c.col <= 18 && c.row >= 9 && c.row <= 12), "nicht im Pavillon");
    }
    for (const s of g.starts) assert.equal(groundOf(g, s.col + 0.5, s.row + 0.5), "floor");
    assert.equal(paceAt(g, special.find((c) => c.t === "w")?.col ?? 1, special.find((c) => c.t === "w")?.row ?? 1) , key === "moor" ? ground.water : 1);
  });

  test(key + " 7: Sicht im Mittel höchstens 25 %, nirgends mehr als 45 %", () => {
    const dark = opaque(g, true);
    let sum = 0,
      max = 0;
    for (const a of cells) {
      const seen = cells.filter((b) => clearLine(a.col + 0.5, a.row + 0.5, b.col + 0.5, b.row + 0.5, dark)).length;
      sum += seen / cells.length;
      max = Math.max(max, seen / cells.length);
    }
    assert(sum / cells.length <= 0.25, "Mittel " + sum / cells.length);
    assert(max <= 0.45, "Maximum " + max);
  });

  test(key + " 8: Zonen sind gleich groß und gut verbunden", () => {
    const size = outer.map((z) => cells.filter((c) => zoneOf(c.col, c.row) === z).length);
    assert(Math.max(...size) <= Math.min(...size) * 1.05, size.join());
    const links = (a: Zone, b: Zone) =>
      cells.filter(
        (c) =>
          zoneOf(c.col, c.row) === a &&
          steps.some(([dc, dr]) => !solid(c.col + dc, c.row + dr) && zoneOf(c.col + dc, c.row + dr) === b),
      ).length;
    for (const [a, b] of [["rot", "gelb"], ["rot", "gruen"], ["gelb", "blau"], ["gruen", "blau"]] as const) {
      assert(links(a, b) >= 2, a + "–" + b);
      assert(links(b, a) >= 2, b + "–" + a);
    }
    for (const z of outer) assert(links(z, "mitte") >= 6, z + "–mitte " + links(z, "mitte"));
  });

  test(key + " 9: Figur erreicht mit 6,5 m/s von jedem Start jede Zone, ohne Wände zu durchdringen", () => {
    const v = 6.5 / 20;
    for (const start of g.starts) {
      // Wege per Breitensuche, abgelaufen mit echter Kollision.
      const prev = new Map<number, number>([[id(start.col, start.row), -1]]);
      const queue = [start];
      for (let i = 0; i < queue.length; i++)
        for (const [dc, dr] of steps) {
          const c = queue[i].col + dc,
            r = queue[i].row + dr;
          if (solid(c, r) || prev.has(id(c, r))) continue;
          prev.set(id(c, r), id(queue[i].col, queue[i].row));
          queue.push({ col: c, row: r });
        }
      for (const zone of [...outer, "mitte"] as Zone[]) {
        const goal = queue.filter((c) => zoneOf(c.col, c.row) === zone).at(-1)!;
        const path: number[] = [];
        for (let at = id(goal.col, goal.row); at >= 0; at = prev.get(at)!) path.unshift(at);
        let x = start.col + 0.5,
          z = start.row + 0.5;
        for (const at of path) {
          const tx = (at % width) + 0.5,
            tz = Math.floor(at / width) + 0.5;
          for (let n = 0; n < 12 && Math.hypot(tx - x, tz - z) > 0.05; n++) {
            const d = Math.hypot(tx - x, tz - z),
              s = Math.min(v, d) / d;
            ({ x, z } = move(x, z, (tx - x) * s, (tz - z) * s, body, solid));
            assert(!solid(Math.floor(x), Math.floor(z)), "in der Wand");
          }
        }
        assert(Math.hypot(goal.col + 0.5 - x, goal.row + 0.5 - z) < 0.1, `${zone} von (${start.col},${start.row})`);
      }
    }
    // Kein Durchtunneln: von jeder Bodenkachel in acht Richtungen gegen die Wand.
    for (const c of cells)
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const p = move(c.col + 0.5, c.row + 0.5, Math.cos(a) * v, Math.sin(a) * v, body, solid);
        assert(!solid(Math.floor(p.x), Math.floor(p.z)));
        assert(clearLine(c.col + 0.5, c.row + 0.5, p.x, p.z, solid), `durch die Wand bei (${c.col},${c.row})`);
      }
  });
  test(`${key}: Torbögen stehen an Wänden, frei begehbar, und führen in eine andere Zone`, () => {
    const thick = 0.28,
      proud = 0.08;
    const portals = findPortals(solid);
    assert(portals.length >= 8, `nur ${portals.length} Torbögen`);
    for (const p of portals) {
      const name = `Torbogen (${p.x}, ${p.z})`;
      for (const sign of p.signs) assert.notEqual(sign.ahead, sign.back, name);
      // Der Weg selbst bleibt frei: beide Kacheln vor und hinter dem Bogen über die ganze lichte Weite.
      for (let s = -p.span / 2 + 0.5; s < p.span / 2; s++)
        for (const d of [-0.5, 0.5])
          assert(!solid(Math.floor(p.x + p.dx * d + p.dz * s), Math.floor(p.z + p.dz * d + p.dx * s)), `${name}: Wand im Weg`);
      for (const post of postsOf(p, thick, proud)) {
        // Auf allen vier Seiten höchstens 8 cm Überstand: Der um 8 cm geschrumpfte Pfosten steckt ganz in der Wand.
        const r = thick / 2 - proud - 1e-6;
        for (const [x, z] of [[-r, -r], [r, -r], [-r, r], [r, r]])
          assert(solid(Math.floor(post.x + x), Math.floor(post.z + z)), `${name}: Pfosten ragt in den Weg`);
      }
    }
    // Jede äußere Zone ist von außen über mindestens ein Schild angekündigt.
    const told = new Set(portals.flatMap((p) => p.signs.flatMap((s) => [s.ahead, s.back])));
    for (const zone of outer) assert(told.has(zone), `kein Schild für ${zone}`);
  });
  test(`${key}: Die Fang-Zeitlupe findet überall einen Blick ohne Hecke und Torbogen davor`, () => {
    const tall = findPortals(solid).flatMap(tallOf);
    for (const c of cells)
      for (let yaw = 0; yaw < 6; yaw += Math.PI / 2) {
        const x = c.col + 0.5,
          z = c.row + 0.5;
        const angle = catchAngle(x, z, yaw, [{ x, z, weight: 3 }], solid, tall);
        // Kamera 3,6 m entfernt auf 4 m Höhe, Ziel ist die Brust auf 0,75 m; bis 2,65 m Höhe reichen die Hecken.
        const at = (y: number) => {
          const d = (3.6 * (y - 0.75)) / 3.25;
          return [x + Math.cos(angle) * d, z + Math.sin(angle) * d] as const;
        };
        assert(clearLine(x, z, ...at(2.65), solid), `Hecke vor (${c.col},${c.row})`);
        for (let y = 0.75; y <= 4; y += 0.05) {
          const [px, pz] = at(y);
          for (const o of tall)
            assert(y < o.from || y > o.to || Math.hypot(px - o.x, pz - o.z) > o.r, `Torbogen vor (${c.col},${c.row})`);
        }
      }
  });
}
