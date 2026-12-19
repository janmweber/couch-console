// Lampionjagd: Wände als Garten-Architektur (Spec 3.3). Von unten: Steinsockel mit Kachel-Borte in Zonenfarbe, darüber
// eine Zierhecke mit runder Oberkante, an Ecken und in langen Fluchten helle Pfeiler. Der Körper füllt jede Kachel
// bis an den Rand, damit Optik, Kollision und Sichtlinie übereinstimmen; vorstehen darf alles höchstens 8 cm.
import * as T from "three";
import { depth, tile, width, zoneOf, zones, type HuntGrid, type Solid, type Zone } from "../../shared/hunt.ts";
import { smooth, surface, type Surface, type V3 } from "./geometry.ts";
import type { Look } from "./looks.ts";
import type { Kit } from "./models.ts";
import type { Tall } from "./cameras.ts";
import { paperLantern } from "./Lanterns.ts";
import {
  ashlarTexture,
  contactPad,
  contactTexture,
  crestOrder,
  crestTexture,
  leafTexture,
  noise,
  plinth,
  plinthTexture,
} from "./textures.ts";

export const wallHeight = 2.6;
const shoulder = 2.2; // hier geht die Hecke von der Seite in die Rundung über
const rim = 0.375; // Radius der Rundung
const marks = [0, rim, 1 - rim, 1]; // Unterteilung je Kachel, überall gleich, damit Nachbarn lückenlos anschließen
const bend = [0.03, 0.125, 0.25, rim]; // Stufen der Rundung, gemessen von der Kante nach innen
export const proud = 0.08; // größter Überstand vor die Kachelkante
const sides = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

// Rundliche Laubpolster: je Zelle ein versetzter Mittelpunkt, 0 in den Falten … 1 auf der Kuppe.
function hash(a: number, b: number) {
  let h = Math.imul(a, 374761393) + Math.imul(b, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function tufts(u: number, v: number, cell = 0.5) {
  const a = u / cell,
    b = v / cell;
  let best = 0;
  for (let j = Math.floor(b) - 1; j <= Math.floor(b) + 1; j++)
    for (let i = Math.floor(a) - 1; i <= Math.floor(a) + 1; i++) {
      const du = a - i - 0.5 - (hash(i, j) - 0.5) * 0.6,
        dv = b - j - 0.5 - (hash(j + 9, i) - 0.5) * 0.6;
      best = Math.max(best, 1 - (du * du + dv * dv) / 0.95);
    }
  return best;
}

export type Post = { x: number; z: number }; // Mittelpunkte der Portalpfosten: dort entfällt der Steinpfeiler

export function buildWalls(k: Kit, g: HuntGrid, look: Look, solid: Solid, posts: Post[]) {
  const root = new T.Group();
  const lit = new T.Group(),
    glow = new T.Group();
  const random = noise(21);
  // Außerhalb der Karte ist offenes Feld, damit auch die Außenhecke rund abschließt.
  const full: Solid = (col, row) => col >= 0 && row >= 0 && col < width && row < depth && solid(col, row);
  const rock: Solid = (col, row) => tile(g, col, row) === "o" && full(col, row);
  const front = (col: number, row: number): Zone | undefined =>
    col >= 0 && row >= 0 && col < width && row < depth ? zoneOf(col, row) : undefined;

  const hedge = surface(),
    base = surface(),
    stone = surface(),
    crests = surface();
  const white = new T.Color("#ffffff");
  const low = new T.Color(look.hedge.low),
    high = new T.Color(look.hedge.high);
  const bandOf = (zone?: Zone) => new T.Color(zone ? zones[zone].color : "#fff2d6");
  const tint = new T.Color();

  // --- Hecke: Höhe über der Kachel aus dem Abstand zur nächsten offenen Kachel ---
  const openings = new Map<number, number[]>(); // je Wandkachel die offenen Nachbarn als Liste col, row
  const inset = (x: number, z: number, col: number, row: number) => {
    const id = row * width + col;
    let list = openings.get(id);
    if (!list) {
      list = [];
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (!full(col + dc, row + dr)) list.push(col + dc, row + dr);
      openings.set(id, list);
    }
    let d = 1;
    for (let i = 0; i < list.length; i += 2) {
      const dx = Math.max(list[i] - x, 0, x - list[i] - 1),
        dz = Math.max(list[i + 1] - z, 0, z - list[i + 1] - 1);
      d = Math.min(d, Math.sqrt(dx * dx + dz * dz));
    }
    return d;
  };
  const crown = (x: number, z: number, col: number, row: number) => {
    const d = inset(x, z, col, row);
    const round = Math.sqrt(1 - (1 - Math.min(1, d / rim)) ** 2);
    return shoulder + (wallHeight - 0.04 - shoulder) * round + 0.1 * (tufts(x, z) - 0.55) * smooth(0, 0.25, d);
  };
  // Ein Punkt der Krone. Falten zwischen den Polstern sind dunkler, Kuppen liegen in der Sonne.
  function cap(x: number, z: number, col: number, row: number, uv: readonly [number, number], y?: number) {
    const e = 0.04;
    const at = (px: number, pz: number) => crown(px, pz, col, row);
    const n = new T.Vector3((at(x - e, z) - at(x + e, z)) / (2 * e), 1, (at(x, z - e) - at(x, z + e)) / (2 * e)).normalize();
    tint.copy(high).multiplyScalar(0.92 + (0.26 * tufts(x, z) - 0.12) * smooth(0, 0.3, inset(x, z, col, row)));
    return hedge.point([x, y ?? at(x, z), z], [n.x, n.y, n.z], tint, uv);
  }
  // Mittelstück der Krone; den gerundeten Rand an offenen Seiten zeichnet face() als Fortsetzung der Seitenfläche.
  function top(col: number, row: number) {
    const patch = (xs: number[], zs: number[], height?: (i: number, j: number) => number | undefined) =>
      hedge.grid(xs.length - 1, zs.length - 1, (i, j) => {
        const x = col + xs[i],
          z = row + zs[j];
        return cap(x, z, col, row, [x / 2, -z / 2], height?.(i, j));
      });
    const west = full(col - 1, row),
      east = full(col + 1, row),
      north = full(col, row - 1),
      south = full(col, row + 1);
    const xs = marks.slice(west ? 0 : 1, east ? 4 : 3),
      zs = marks.slice(north ? 0 : 1, south ? 4 : 3).reverse();
    // Ecken, an denen nur die Kachel schräg gegenüber offen ist: Dort biegt die Rundung um die Ecke und braucht mehr Punkte.
    const bent = (x: number, z: number) => {
      const dc = x === 0 ? -1 : x === marks[2] ? 1 : 0,
        dr = z === 0 ? -1 : z === marks[2] ? 1 : 0;
      return dc !== 0 && dr !== 0 && !full(col + dc, row + dr);
    };
    const pieces = xs.slice(1).flatMap((x, i) => zs.slice(1).map((z, j) => ({ x: xs[i], x1: x, z, z1: zs[j] })));
    if (!pieces.some((p) => bent(p.x, p.z))) return patch(xs, zs);
    for (const p of pieces) {
      if (!bent(p.x, p.z)) {
        patch([p.x, p.x1], [p.z1, p.z]);
        continue;
      }
      const fine = [0, ...bend];
      const left = p.x === 0,
        back = p.z === 0;
      const px = left ? fine : fine.map((v) => 1 - v).reverse(),
        pz = back ? [...fine].reverse() : fine.map((v) => 1 - v);
      // Die Innenkanten grenzen an gröbere Stücke: Höhen dort geradlinig, damit keine Ritzen entstehen.
      const far = left ? 4 : 0,
        deep = back ? 0 : 4;
      const line = (a: number, b: number, t: number) => a + (b - a) * t;
      const h = (x: number, z: number) => crown(col + x, row + z, col, row);
      patch(px, pz, (i, j) =>
        i === far ? line(h(px[i], pz[0]), h(px[i], pz[4]), (pz[j] - pz[0]) / (pz[4] - pz[0]))
        : j === deep ? line(h(px[0], pz[j]), h(px[4], pz[j]), (px[i] - px[0]) / (px[4] - px[0]))
        : undefined);
    }
  }

  // --- Seitenflächen: je Wandkachel und offener Seite ---
  function face(col: number, row: number, dc: number, dr: number) {
    const zone = front(col + dc, row + dr);
    // a links, b rechts, von vorn gesehen.
    const cx = col + 0.5 + dc * 0.5,
      cz = row + 0.5 + dr * 0.5;
    const tx = dr,
      tz = -dc; // a → b
    const along = (s: number) => cx * tx + cz * tz + s; // fortlaufend über Kachelgrenzen
    const at = (s: number, y: number, out: number): V3 => [cx + tx * s + dc * out, y, cz + tz * s + dr * out];
    const n: V3 = [dc, 0, dr];
    // Innenecken: Dort steht eine zweite Wand im rechten Winkel, also dunkler.
    const inner = (s: number) => full(col + dc + tx * s, row + dr + tz * s);
    const left = inner(-1),
      right = inner(1);
    const nook = (s: number) =>
      1 - (left ? 0.4 * Math.exp(-(s + 0.5) / 0.22) : 0) - (right ? 0.4 * Math.exp(-(0.5 - s) / 0.22) : 0);

    const strip = (y0: number, y1: number, o0: number, o1: number, c: T.Color, normal = n) => {
      const cut = [-0.5, ...(left ? [-0.25] : []), ...(right ? [0.25] : []), 0.5];
      for (let i = 0; i < cut.length - 1; i++) {
        const [s0, s1] = [cut[i], cut[i + 1]];
        const a = c.clone().multiplyScalar(nook(s0)),
          b = c.clone().multiplyScalar(nook(s1));
        const u0 = along(s0),
          u1 = along(s1);
        base.add(
          [at(s0, y0, o0), at(s1, y0, o0), at(s1, y1, o1), at(s0, y1, o1)], normal, [a, b, b, a],
          [[u0, y0 / plinth.top], [u1, y0 / plinth.top], [u1, y1 / plinth.top], [u0, y1 / plinth.top]],
        );
      }
    };
    const warm = new T.Color().setScalar(0.96 + random() * 0.08);
    strip(0, plinth.stone, 0.06, 0.05, warm);
    strip(plinth.stone, plinth.band, 0.055, 0.055, bandOf(zone));
    strip(plinth.band, plinth.top - 0.02, 0.068, 0.068, warm);
    // Oberseite des Abdecksteins, leicht abgeschrägt.
    strip(plinth.top - 0.02, plinth.top, 0.068, 0, warm, [dc * 0.35, 0.94, dr * 0.35]);

    if (rock(col, row)) {
      // Sockel der Wahrzeichen: Quaderwand mit Gesims, die Zonenfarbe als schmales Band darunter.
      const wall = (y0: number, y1: number, o: number, c: T.Color) => {
        const a = c.clone().multiplyScalar(nook(-0.5)),
          b = c.clone().multiplyScalar(nook(0.5));
        stone.add([at(-0.5, y0, o), at(0.5, y0, o), at(0.5, y1, o), at(-0.5, y1, o)], n, [a, b, b, a], [
          [along(-0.5), y0], [along(0.5), y0], [along(0.5), y1], [along(-0.5), y1],
        ]);
      };
      wall(plinth.top - 0.02, 2.32, 0, white);
      wall(2.32, 2.46, 0.045, bandOf(zone));
      wall(2.46, wallHeight, proud, white);
      return;
    }
    // Abstand zum Wandende (Außenecke), dort laufen Bauch und Rundung aus.
    const endLeft = !left && !full(col - tx, row - tz),
      endRight = !right && !full(col + tx, row + tz);
    const toEnd = (s: number) => Math.min(endLeft ? s + 0.5 : 1, endRight ? 0.5 - s : 1);
    const puff = (s: number, y: number) => {
      const belly = smooth(plinth.top - 0.05, 0.85, y) * (1 - smooth(1.7, shoulder, y)) * smooth(0.05, 0.35, toEnd(s));
      return belly * (0.012 + 0.04 * (tufts(along(s) + (dc + dr) * 7, y) - 0.3));
    };
    const e = 0.04;
    const levels = [plinth.top - 0.02, 0.8, 1.15, 1.6, shoulder];
    // An Außenecken ein Zwischenpunkt mehr, damit auch die Gehrung rund bleibt.
    const spots = [0, ...(endLeft ? [rim / 2] : []), marks[1], marks[2], ...(endRight ? [1 - rim / 2] : []), 1];
    hedge.grid(spots.length - 1, levels.length + bend.length - 1, (i, j) => {
      const s = spots[i] - 0.5;
      if (j >= levels.length) {
        // Rundung nach innen, an Außenecken auf Gehrung. Die Textur folgt der Bogenlänge, nichts wird verzerrt.
        const d = Math.min(bend[j - levels.length], toEnd(s));
        const [x, , z] = at(s, 0, -d);
        return cap(x, z, col, row, [along(s) / 2, (shoulder + rim * Math.acos(1 - d / rim)) / 2]);
      }
      const y = levels[j];
      const ds = (puff(s + e, y) - puff(s - e, y)) / (2 * e),
        dy = (puff(s, y + e) - puff(s, y - e)) / (2 * e);
      const v = new T.Vector3(dc - tx * ds, -dy + 0.25 * smooth(1.6, shoulder, y), dr - tz * ds).normalize();
      // Verlauf: schattig über dem Sockel, sonnig an der Schulter.
      const t = smooth(plinth.top, 2.1, y);
      tint.copy(low).lerp(high, t).multiplyScalar((0.6 + 0.32 * t) * nook(s));
      return hedge.point(at(s, y, puff(s, y)), [v.x, v.y, v.z], tint, [along(s) / 2, y / 2]);
    });
  }

  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      if (!solid(col, row)) continue;
      for (const [dc, dr] of sides) if (!full(col + dc, row + dr)) face(col, row, dc, dr);
      if (!rock(col, row)) top(col, row);
      else {
        const o = proud;
        const x0 = col - (rock(col - 1, row) ? 0 : o),
          x1 = col + 1 + (rock(col + 1, row) ? 0 : o),
          z0 = row - (rock(col, row - 1) ? 0 : o),
          z1 = row + 1 + (rock(col, row + 1) ? 0 : o);
        stone.add([[x0, wallHeight, z1], [x1, wallHeight, z1], [x1, wallHeight, z0], [x0, wallHeight, z0]], [0, 1, 0], white, [
          [x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0],
        ]);
      }
    }

  // --- Wappen auf den vier Seiten der Wahrzeichen-Sockel ---
  for (const l of g.def.landmarks) {
    const i = crestOrder.indexOf(zoneOf(l.col, l.row));
    if (i < 0) continue;
    const u = (i % 2) / 2,
      v = 1 - Math.floor(i / 2) / 2;
    for (const [dc, dr] of sides) {
      const x = l.col + 1 + dc * 1.03,
        z = l.row + 1 + dr * 1.03,
        r = 0.5;
      const p = (s: number, y: number): V3 => [x + dr * s, y, z - dc * s];
      crests.add([p(-r, 1.4 - r), p(r, 1.4 - r), p(r, 1.4 + r), p(-r, 1.4 + r)], [dc, 0, dr], white, [
        [u, v - 0.5], [u + 0.5, v - 0.5], [u + 0.5, v], [u, v],
      ]);
    }
  }

  // --- Pfeiler an allen Außenecken und als Rhythmus in langen Fluchten ---
  const pillars: { x: number; z: number; zones: (Zone | undefined)[]; lantern: boolean }[] = [];
  // Wie weit der Mittelpunkt hinter der Kachelkante liegt: halbe Breite minus erlaubter Überstand.
  const half = 0.16,
    back = half - proud + 0.015;
  const place = (x: number, z: number, around: (Zone | undefined)[], lantern: boolean) => {
    if (posts.some((p) => Math.hypot(p.x - x, p.z - z) < 0.35)) return;
    pillars.push({ x, z, zones: around, lantern });
  };
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++) {
      if (!solid(col, row)) continue;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          if (full(col + sx, row) || full(col, row + sz)) continue;
          const x = col + (sx + 1) / 2 - sx * back,
            z = row + (sz + 1) / 2 - sz * back;
          // Reihenfolge wie `sides`: +x, −x, +z, −z.
          const ex = front(col + sx, row),
            ez = front(col, row + sz);
          const inside = ex !== undefined && ez !== undefined;
          place(x, z, sx > 0 ? [ex, ez, ...(sz > 0 ? [ez, ex] : [ex, ez])] : [ez, ex, ...(sz > 0 ? [ez, ex] : [ex, ez])],
            inside && !rock(col, row) && hash(col * 2 + sx, row * 2 + sz) < 0.42);
        }
    }
  for (const [dc, dr] of sides) {
    const lines = dc ? width : depth,
      length = dc ? depth : width;
    for (let line = 0; line < lines; line++) {
      let from = 0;
      for (let i = 0; i <= length; i++) {
        const col = dc ? line : i,
          row = dc ? i : line;
        const open = i < length && full(col, row) && !full(col + dc, row + dr) && front(col + dc, row + dr) !== undefined;
        if (open) continue;
        const run = i - from;
        const n = run >= 5 ? Math.round(run / 3) : 1;
        for (let j = 1; j < n; j++) {
          const s = from + Math.round((run * j) / n);
          const x = dc ? line + (dc + 1) / 2 - dc * back : s,
            z = dc ? s : line + (dr + 1) / 2 - dr * back;
          const zone = dc ? front(line + dc, s) : front(s, line + dr);
          place(x, z, [zone, zone, zone, zone], j % 2 === 1);
        }
        from = i + 1;
      }
    }
  }
  const column = (q: Surface, x: number, z: number, r: number, cut: number, y0: number, y1: number, c: (side: number) => T.Color, lid = false) => {
    // Achteck: vier breite Seiten und vier schmale Fasen; die Normalen an den Fasen mitteln zwischen den Seiten.
    const ring: [number, number][] = [];
    for (const [sx, sz] of [[1, -1], [1, 1], [-1, 1], [-1, -1]] as const) {
      const p: [number, number] = [sx * (r - cut), sz * r],
        o: [number, number] = [sx * r, sz * (r - cut)];
      ring.push(...(sx * sz < 0 ? [p, o] : [o, p]));
    }
    for (let i = 0; i < 8; i++) {
      const a = ring[i],
        b = ring[(i + 1) % 8];
      // i = 1 blickt nach +x, 3 nach +z, 5 nach −x, 7 nach −z.
      const side = i % 2 ? [0, 2, 1, 3][(i - 1) / 2] : -1;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = (b[1] - a[1]) / l,
        nz = -(b[0] - a[0]) / l;
      const color = c(side < 0 ? [3, 0, 2, 1][i / 2] : side);
      const shade = y0 === 0 ? color.clone().multiplyScalar(0.5) : color;
      q.add(
        [[x + b[0], y0, z + b[1]], [x + a[0], y0, z + a[1]], [x + a[0], y1, z + a[1]], [x + b[0], y1, z + b[1]]],
        [nx, 0, nz],
        [shade, shade, color, color],
        [[0.36 + l / 2, y0], [0.36 - l / 2, y0], [0.36 - l / 2, y1], [0.36 + l / 2, y1]],
      );
    }
    if (!lid) return;
    // Deckel aus drei Vierecken, damit auch er die Fasen hat.
    for (const [a, b, d, e] of [[0, 7, 2, 1], [7, 6, 3, 2], [6, 5, 4, 3]])
      q.add([a, b, d, e].map((i) => [x + ring[i][0], y1, z + ring[i][1]] as V3), [0, 1, 0], white, [[0.1, 0.02], [0.2, 0.02], [0.2, 0.1], [0.1, 0.1]]);
  };
  for (const p of pillars) {
    const pale = () => white;
    const color = p.zones.map(bandOf);
    column(stone, p.x, p.z, half + 0.015, 0.05, 0, plinth.stone, pale);
    column(stone, p.x, p.z, half, 0.05, plinth.stone, plinth.band, (s) => color[s]);
    column(stone, p.x, p.z, half + 0.015, 0.05, plinth.band, plinth.top, pale, true);
    column(stone, p.x, p.z, half - 0.005, 0.045, plinth.top, 2.46, pale);
    // Kapitell in Zonenfarbe unter der Deckplatte.
    column(stone, p.x, p.z, half + 0.01, 0.05, 2.32, 2.46, (s) => color[s]);
    column(stone, p.x, p.z, half + 0.06, 0.06, 2.46, 2.615, pale, true);
    if (p.lantern) {
      k.tube(lit, look.wood.dark, p.x, 2.64, p.z, 0.1, 0.08, 0.1, 8);
      paperLantern(k, lit, glow, look, p.x, 2.84, p.z, 0.16, 0.3, "#fff0cf");
    } else k.ball(lit, look.stone, p.x, 2.72, p.z, 0.17, 0.15, 0.17);
  }

  const leaf = leafTexture(look.hedge.tones);
  root.add(
    hedge.build(new T.MeshStandardMaterial({ ...leaf, bumpScale: 1.6, vertexColors: true, roughness: 0.85, metalness: 0 })),
    base.build(new T.MeshStandardMaterial({ map: plinthTexture(look.stone), vertexColors: true, roughness: 0.7, metalness: 0 })),
    stone.build(new T.MeshStandardMaterial({ map: ashlarTexture(look.stone), vertexColors: true, roughness: 0.8, metalness: 0 })),
    crests.build(new T.MeshLambertMaterial({ map: crestTexture(), alphaTest: 0.5, toneMapped: false })),
  );

  // --- Gebackene Schatten als eine durchscheinende Fläche knapp über dem Boden, vor allen Figurenringen gezeichnet ---
  const size = [width + 2 * contactPad, depth + 2 * contactPad] as const;
  const contact = new T.Mesh(
    new T.PlaneGeometry(...size),
    new T.MeshBasicMaterial({
      map: contactTexture(solid, look.sun.from), color: look.shadow, transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(width / 2, 0.008, depth / 2);
  contact.renderOrder = -1;
  root.add(contact);
  // Pfeilerköpfe ragen über die Hecken; die Fang-Zeitlupe weicht ihnen aus.
  const tall: Tall[] = pillars.map((p) => ({ x: p.x, z: p.z, r: 0.2, from: 0, to: p.lantern ? 3.05 : 2.9 }));
  return { root, lit, glow, tall };
}
