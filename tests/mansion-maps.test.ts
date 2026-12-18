// Spukvilla: Kartenvalidierung (Spec 1.11). In Meilenstein 1 nur die Villa Mondschein.
import test from "node:test";
import assert from "node:assert/strict";
import { depth, grid, hunterRules, mapKeys, roomOf, solidFor, tile, width, type Cell } from "../src/shared/mansion.ts";
import { maps } from "../src/shared/mansionMaps.ts";
import { move } from "../src/server/mansionPhysics.ts";

const floor = (ch: string) => ".HGB".includes(ch);
const steps = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

for (const key of mapKeys) {
  const g = grid(key);
  const at = (c: number, r: number) => tile(g, c, r);

  test(key + ": Maße, Rand, Spiegelsymmetrie und Markierungen", () => {
    assert.equal(maps[key].rows.length, depth);
    for (const row of maps[key].rows) assert.equal(row.length, width);
    for (let c = 0; c < width; c++) assert(at(c, 0) === "#" && at(c, depth - 1) === "#");
    for (let r = 0; r < depth; r++) assert(at(0, r) === "#" && at(width - 1, r) === "#");
    const norm = (ch: string) => (floor(ch) ? "." : ch);
    for (let r = 0; r < depth; r++)
      for (let c = 0; c < width; c++)
        assert.equal(norm(at(c, r)), norm(at(width - 1 - c, r)), `Symmetrie (${c},${r})`);
    assert.equal(g.hunters.length, 6);
    assert.equal(g.corners.length, 4);
    assert.equal(g.packs.length, 6);
    for (const c of [...g.hunters, ...g.corners, ...g.packs]) assert(floor(at(c.col, c.row)));
    // Abstand jeder Geist-Ecke zu jedem Jäger-Start ≥ 8 m.
    for (const gc of g.corners)
      for (const h of g.hunters) assert(Math.hypot(gc.col - h.col, gc.row - h.row) >= 8, "Ecke zu nah am Start");
    // Kein Spiegel mit blockierter Zielkachel (die Villa hat keine Spiegel).
    for (const m of g.mirrors) {
      const vertical = floor(at(m.col - 1, m.row)) && floor(at(m.col + 1, m.row));
      const ends = vertical ? [at(m.col - 1, m.row), at(m.col + 1, m.row)] : [at(m.col, m.row - 1), at(m.col, m.row + 1)];
      assert(ends.every(floor));
    }
  });

  test(key + ": jede Bodenkachel ist von jedem Jäger-Start erreichbar", () => {
    for (const start of g.hunters) {
      const seen = new Set([start.row * width + start.col]);
      const queue: Cell[] = [start];
      while (queue.length) {
        const c = queue.shift()!;
        for (const [dc, dr] of steps) {
          const n = { col: c.col + dc, row: c.row + dr };
          const i = n.row * width + n.col;
          if (!seen.has(i) && floor(at(n.col, n.row))) {
            seen.add(i);
            queue.push(n);
          }
        }
      }
      for (let r = 0; r < depth; r++)
        for (let c = 0; c < width; c++) if (floor(at(c, r))) assert(seen.has(r * width + c), `(${c},${r}) unerreichbar`);
    }
  });

  test(key + ": Räume mit ≥ 2 Zugängen, Raumgraph ohne Brücke, Türen passierbar", () => {
    // Übergänge: zusammenhängende Bodenkacheln außerhalb aller Räume.
    const inRoom = (c: number, r: number) => roomOf(g, c, r)?.name;
    const done = new Set<number>();
    const links: { a: string; b: string; cells: Cell[] }[] = [];
    for (let r = 0; r < depth; r++)
      for (let c = 0; c < width; c++) {
        if (!floor(at(c, r)) || inRoom(c, r) || done.has(r * width + c)) continue;
        const cells: Cell[] = [];
        const touch = new Set<string>();
        const queue: Cell[] = [{ col: c, row: r }];
        done.add(r * width + c);
        while (queue.length) {
          const cell = queue.shift()!;
          cells.push(cell);
          for (const [dc, dr] of steps) {
            const n = { col: cell.col + dc, row: cell.row + dr };
            if (!floor(at(n.col, n.row))) continue;
            const room = inRoom(n.col, n.row);
            if (room) touch.add(room);
            else if (!done.has(n.row * width + n.col)) {
              done.add(n.row * width + n.col);
              queue.push(n);
            }
          }
        }
        assert.equal(touch.size, 2, `Übergang bei (${c},${r}) verbindet ${[...touch].join(", ")}`);
        const [a, b] = [...touch];
        links.push({ a, b, cells });
      }
    // Räume grenzen nur über Übergänge aneinander (keine offene Kante zwischen zwei Raum-Rechtecken).
    for (let r = 0; r < depth; r++)
      for (let c = 0; c < width; c++) {
        const here = floor(at(c, r)) && inRoom(c, r);
        if (!here) continue;
        for (const [dc, dr] of steps) {
          const there = floor(at(c + dc, r + dr)) && inRoom(c + dc, r + dr);
          assert(!there || there === here, `offene Kante (${c},${r})`);
        }
      }
    const rooms = g.def.rooms.map((r) => r.name);
    for (const room of rooms)
      assert(links.filter((l) => l.a === room || l.b === room).length >= 2, room + " hat weniger als 2 Zugänge");
    // Tarjan: Brücken im Multigraphen (jeder Übergang ist eine eigene Kante).
    const index = new Map<string, number>(),
      low = new Map<string, number>();
    let counter = 0;
    const bridges: number[] = [];
    function visit(u: string, via: number) {
      index.set(u, counter);
      low.set(u, counter++);
      links.forEach((l, e) => {
        if (e === via || (l.a !== u && l.b !== u)) return;
        const v = l.a === u ? l.b : l.a;
        if (!index.has(v)) {
          visit(v, e);
          low.set(u, Math.min(low.get(u)!, low.get(v)!));
          if (low.get(v)! > index.get(u)!) bridges.push(e);
        } else low.set(u, Math.min(low.get(u)!, index.get(v)!));
      });
    }
    visit(rooms[0], -1);
    assert.equal(index.size, rooms.length, "Raumgraph nicht zusammenhängend");
    assert.deepEqual(bridges, [], "Brücke im Raumgraphen");
    // Jede Türkachel ist für einen Jäger (Durchmesser 0,64 m) geradeaus passierbar.
    const solid = solidFor(g, "hunter");
    for (const l of links)
      for (const cell of l.cells) {
        const across = floor(at(cell.col - 1, cell.row)) && floor(at(cell.col + 1, cell.row)) && !floor(at(cell.col, cell.row - 1));
        const [dx, dz] = across ? [1, 0] : [0, 1];
        let x = cell.col + 0.5 - dx,
          z = cell.row + 0.5 - dz;
        for (let i = 0; i < 20; i++) ({ x, z } = move(x, z, dx * 0.1, dz * 0.1, hunterRules.radius, solid));
        assert(Math.abs(x - (cell.col + 0.5 + dx)) < 1e-9 && Math.abs(z - (cell.row + 0.5 + dz)) < 1e-9, `Tür (${cell.col},${cell.row}) blockiert`);
      }
  });
}
