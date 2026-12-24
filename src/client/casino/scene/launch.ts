import * as T from "three";
import { billows, block, cloud, concrete, dome, gradient, grain, join, mottle, orb, planks, rand, ridge, spark, strut, tile, tinted, type P3 } from "./craft.ts";
import { noise } from "./stage.ts";
import { canvas, halo, palette } from "./textures.ts";

// Bauteile der Crash-Rakete: Rakete, Startplatz und Luftraum. Bewegt werden sie allein in Crash.ts.

const steel = (color: string, roughness = 0.42) => new T.MeshStandardMaterial({ color, metalness: 0.75, roughness });
const brassy = () => new T.MeshStandardMaterial({ color: palette.brass, metalness: 1, roughness: 0.26 });

/* Rakete: Boden bei y = 0, Spitze bei y = 3,5, Vorderseite +z */

const [tail, tip] = [0.36, 3.5];
const outline: [y: number, r: number][] = [
  [tail, 0.35], [0.6, 0.465], [0.95, 0.56], [1.35, 0.6], [1.8, 0.585], [2.2, 0.52],
  [2.55, 0.43], [2.9, 0.295], [3.2, 0.155], [3.4, 0.055], [tip, 0.004],
];
// Radius des Rumpfs in einer Höhe, weich durch die Stützpunkte.
function hullAt(y: number) {
  const i = Math.max(0, Math.min(outline.length - 2, outline.filter(([at]) => at <= y).length - 1));
  const slope = (n: number) => {
    const [a, b] = [outline[Math.max(0, n - 1)], outline[Math.min(outline.length - 1, n + 1)]];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const [[y0, r0], [y1, r1]] = [outline[i], outline[i + 1]];
  const h = y1 - y0;
  const s = Math.max(0, Math.min(1, (y - y0) / h));
  const [s2, s3] = [s * s, s * s * s];
  return Math.max(
    0.004,
    (2 * s3 - 3 * s2 + 1) * r0 + (s3 - 2 * s2 + s) * h * slope(i) + (3 * s2 - 2 * s3) * r1 + (s3 - s2) * h * slope(i + 1),
  );
}

// Abwicklung des Rumpfs, die Mitte liegt vorn: Creme mit Blechfugen und Nieten, roter Zierring, Goldstreifen, rote Nase.
function skin() {
  const [w, h] = [512, 768];
  return canvas(w, h, (c) => {
    const at = (y: number) => (1 - (y - tail) / (tip - tail)) * h;
    const band = (from: number, to: number, color: string) => {
      c.fillStyle = color;
      c.fillRect(0, at(to), w, at(from) - at(to));
    };
    c.fillStyle = "#f0e6d0";
    c.fillRect(0, 0, w, h);
    const r = rand(31);
    // Bleche in leicht verschiedenen Tönen
    for (let row = 0; row < 12; row++)
      for (let i = 0; i < 9; i++) {
        const x = ((i + (row % 2) / 2) / 8) * w;
        const [top, low] = [at(tail + (row + 1) * 0.262), at(tail + row * 0.262)];
        c.fillStyle = r() > 0.5 ? `rgba(255,252,240,${r() * 0.3})` : `rgba(150,146,150,${r() * 0.24})`;
        c.fillRect(x - w / 8, top, w / 8, low - top);
      }
    band(1, 1.24, palette.red);
    const nose = c.createLinearGradient(0, at(tip), 0, at(2.56));
    nose.addColorStop(0, "#7c141c");
    nose.addColorStop(1, "#cf2f33");
    c.fillStyle = nose;
    c.fillRect(0, 0, w, at(2.56));
    for (const y of [0.955, 1.245, 1.955, 2.42, 3.2]) band(y, y + 0.032, "#d9a94a");
    // Rautenband der Bank
    for (let i = 0; i < 24; i++) {
      const [x, y] = [((i + 0.5) / 24) * w, at(2.5)];
      c.fillStyle = i % 2 ? palette.red : "#d9a94a";
      c.beginPath();
      c.moveTo(x, y - 7);
      c.lineTo(x + 7, y);
      c.lineTo(x, y + 7);
      c.lineTo(x - 7, y);
      c.fill();
    }
    // Fugen und Nieten
    for (let row = 1; row < 12; row++) {
      const y = at(tail + row * 0.262);
      c.fillStyle = "rgba(70,56,52,.42)";
      c.fillRect(0, y, w, 1.6);
      c.fillStyle = "rgba(255,255,255,.4)";
      c.fillRect(0, y + 1.6, w, 1.2);
      for (let x = 6; x < w; x += 12.8) {
        c.fillStyle = "rgba(60,48,46,.5)";
        c.fillRect(x, y + 6, 2.4, 2.4);
        c.fillStyle = "rgba(255,255,255,.55)";
        c.fillRect(x, y + 5, 1.4, 1.4);
      }
    }
    c.fillStyle = "rgba(70,56,52,.36)";
    for (let row = 0; row < 12; row++)
      for (let i = 0; i < 8; i++)
        c.fillRect(((i + (row % 2) / 2) / 8) * w, at(tail + (row + 1) * 0.262), 1.5, 0.262 * (h / (tip - tail)));
    // Ruß am Heck
    const soot = c.createLinearGradient(0, at(0.8), 0, h);
    soot.addColorStop(0, "rgba(40,28,24,0)");
    soot.addColorStop(1, "rgba(40,28,24,.62)");
    c.fillStyle = soot;
    c.fillRect(0, at(0.8), w, h);
    grain(c, 0.07);
  });
}

export function buildRocket() {
  const group = new T.Group();
  const brass = brassy();
  const add = (g: T.BufferGeometry, m: T.Material, parent: T.Object3D = group) => {
    const mesh = new T.Mesh(g, m);
    parent.add(mesh);
    return mesh;
  };
  const profile = Array.from({ length: 49 }, (_, i) => {
    const y = tail + ((tip - tail) * i) / 48;
    return new T.Vector2(hullAt(y), y);
  });
  // Naht hinten, die Mitte der Textur zeigt nach vorn.
  add(new T.LatheGeometry(profile, 44, Math.PI), new T.MeshStandardMaterial({ map: skin(), metalness: 0.28, roughness: 0.36 }));

  // Triebwerksglocke mit Kühlrippen
  const bell = [[0.37, 0.02], [0.35, 0.06], [0.3, 0.16], [0.235, 0.27], [0.19, 0.36], [0.24, 0.42]].map(([r, y]) => new T.Vector2(r, y));
  const ribs = [0.07, 0.15, 0.23].map((y, i) => new T.TorusGeometry(0.352 - i * 0.046, 0.014, 6, 32).rotateX(Math.PI / 2).translate(0, y, 0));
  const dark = steel("#5d5654", 0.38);
  dark.side = T.DoubleSide;
  add(join([new T.LatheGeometry(bell, 32), ...ribs]), dark);

  // Vier nach hinten gezogene Flossen, vorn bleibt der Balkon frei.
  const shape = new T.Shape();
  shape.moveTo(0.4, 1.2);
  shape.bezierCurveTo(0.72, 1.12, 1.2, 0.86, 1.42, 0.3);
  shape.quadraticCurveTo(1.51, 0.1, 1.54, 0);
  shape.lineTo(1.38, 0);
  shape.bezierCurveTo(1.26, 0.24, 0.92, 0.38, 0.3, 0.46);
  const fins = [0, Math.PI, 1.32 * Math.PI, 1.68 * Math.PI].map((w) =>
    new T.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.022,
      bevelSegments: 2,
      curveSegments: 14,
    })
      .translate(0, 0.01, -0.022)
      .rotateY(-w),
  );
  const lacquer = tile(256, [1, 1], (c) => {
    c.fillStyle = "#c42a30";
    c.fillRect(0, 0, 256, 256);
    mottle(c, ["#8f1a22", "#e2514c"], 22, 24, 80, 0.3);
    c.fillStyle = "rgba(60,8,12,.5)";
    for (let y = 40; y < 256; y += 86) c.fillRect(0, y, 256, 2);
    for (let x = 8; x < 256; x += 16) for (let y = 47; y < 256; y += 86) c.fillRect(x, y, 3, 3);
    c.fillStyle = "#d9a94a";
    c.fillRect(0, 74, 256, 7);
    grain(c, 0.08);
  });
  add(join(fins), new T.MeshStandardMaterial({ map: lacquer, metalness: 0.3, roughness: 0.32 }));

  // Zwei Balkone für die Mitreisenden: Holzdeck auf Messingkonsole, Geländer mit Pfosten
  const trim: T.BufferGeometry[] = [];
  const decks: T.BufferGeometry[] = [];
  for (const y of [0.32, 1.3]) {
    decks.push(new T.CylinderGeometry(1.1, 1.08, 0.06, 48).translate(0, y, 0));
    trim.push(
      new T.TorusGeometry(1.1, 0.034, 8, 56).rotateX(Math.PI / 2).translate(0, y, 0),
      new T.TorusGeometry(1.1, 0.022, 6, 56).rotateX(Math.PI / 2).translate(0, y + 0.3, 0),
      new T.TorusGeometry(1.1, 0.01, 5, 56).rotateX(Math.PI / 2).translate(0, y + 0.17, 0),
    );
    for (let i = 0; i < 16; i++) {
      const [x, z] = [Math.sin((i / 8) * Math.PI) * 1.1, Math.cos((i / 8) * Math.PI) * 1.1];
      trim.push(strut([x, y, z], [x, y + 0.3, z], 0.013, 0.013, 5), orb(x, y + 0.325, z, 0.026, 0.026, 0.026, 6));
      if (y > 1) trim.push(strut([x * 0.52, y - 0.24, z * 0.52], [x * 0.94, y - 0.02, z * 0.94], 0.018, 0.012, 5));
    }
  }
  add(join(decks), new T.MeshLambertMaterial({ map: planks("#7a3a22", "#3c170c", "#a55a35", [2, 2], 6) }));

  // Übergangsring zur Nase und Bullaugen: Das Glas liegt hinter dem Messingrahmen.
  trim.push(new T.TorusGeometry(hullAt(2.56) + 0.004, 0.03, 8, 48).rotateX(Math.PI / 2).translate(0, 2.56, 0));
  const glass: T.BufferGeometry[] = [];
  for (const [turn, y, size] of [[0, 2.19, 0.18], [1.05, 2.21, 0.11], [-1.05, 2.21, 0.11]]) {
    const r = hullAt(y);
    const lean = -Math.atan((hullAt(y - 0.1) - hullAt(y + 0.1)) / 0.2);
    const seat = (g: T.BufferGeometry, out: number) => g.rotateX(lean).translate(0, y, r + out).rotateY(turn);
    trim.push(seat(new T.TorusGeometry(size, size * 0.24, 10, 36), 0.012), seat(new T.TorusGeometry(size * 1.32, size * 0.08, 6, 36), -0.004));
    for (let i = 0; i < 8; i++) {
      const w = (i / 4) * Math.PI;
      trim.push(seat(orb(Math.cos(w) * size, Math.sin(w) * size, size * 0.24, size * 0.075, size * 0.075, size * 0.075, 6), 0.012));
    }
    glass.push(seat(new T.CircleGeometry(size * 0.96, 32), 0.008));
  }
  add(join(trim), brass);
  const pane = canvas(128, 128, (c) => {
    const g = c.createRadialGradient(46, 42, 4, 64, 64, 72);
    g.addColorStop(0, "#eafcff");
    g.addColorStop(0.3, "#8fdcff");
    g.addColorStop(0.75, "#2b76b8");
    g.addColorStop(1, "#0d2c55");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "rgba(255,255,255,.5)";
    c.lineWidth = 7;
    c.beginPath();
    c.arc(64, 64, 42, -2.7, -1.7);
    c.stroke();
  });
  const window = new T.MeshStandardMaterial({ map: pane, emissiveMap: pane, emissive: "#ffffff", metalness: 0.1, roughness: 0.06 });
  add(join(glass), window);

  // Strahl in drei Stufen: weißer Kern, orangener Kegel, blauer Saum an der Düse
  const jet = new T.Group();
  jet.position.y = 0.1;
  group.add(jet);
  const plume = (r: number, length: number, stops: [number, string][]) => {
    const points = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      return new T.Vector2(r * (t < 0.18 ? 0.72 + 1.55 * t : Math.max(0.02, 1 - ((t - 0.18) / 0.82) ** 1.5)), -t * length);
    });
    return add(
      new T.LatheGeometry(points, 24),
      new T.MeshBasicMaterial({
        map: gradient(stops, 128),
        blending: T.AdditiveBlending,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
      jet,
    );
  };
  // Oben im Bild liegt die Spitze der Flamme.
  const shroud = plume(0.34, 0.9, [[0, "#000000"], [0.45, "#122a66"], [1, "#4a7cff"]]);
  const cone = plume(0.27, 1.75, [[0, "#000000"], [0.35, "#8a2408"], [0.75, "#ff8a24"], [1, "#ffb650"]]);
  const core = plume(0.15, 1, [[0, "#000000"], [0.4, "#e8a83a"], [0.8, "#fff2b4"], [1, "#ffffff"]]);
  return { group, jet, shroud, cone, core, window };
}

/* Startplatz: Plattform bei y = 0,08, Boden bei y = −0,5 */

const groundY = -0.5;
const eight = (r: number) => Array.from({ length: 8 }, (_, i) => [Math.cos(((i + 0.5) / 4) * Math.PI) * r, Math.sin(((i + 0.5) / 4) * Math.PI) * r] as const);

// Achteckige Platte mit rundem Schacht in der Mitte. Die Deckfläche behält xz-Koordinaten als Texturmaß.
function slab(r: number, top: number, depth: number, hole: number) {
  const shape = new T.Shape(eight(r).map(([x, y]) => new T.Vector2(x, y)));
  shape.holes.push(new T.Path().absarc(0, 0, hole, 0, Math.PI * 2, true));
  return new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 28 })
    .rotateX(-Math.PI / 2)
    .translate(0, top - depth, 0);
}

function padFace(span: number) {
  const map = canvas(512, 512, (c) => {
    const px = 512 / span;
    const trace = (r: number) => eight(r).forEach(([x, y], i) => (i ? c.lineTo(x * px, y * px) : c.moveTo(x * px, y * px)));
    c.fillStyle = "#a89e92";
    c.fillRect(0, 0, 512, 512);
    mottle(c, ["#7f766d", "#cdc3b5", "#8f857b"], 60, 20, 80, 0.3);
    c.save();
    c.translate(256, 256);
    // Dehnfugen
    c.strokeStyle = "rgba(58,48,42,.55)";
    c.lineWidth = 2.5;
    for (let i = 0; i < 8; i++) {
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(Math.cos((i / 4) * Math.PI) * 260, Math.sin((i / 4) * Math.PI) * 260);
      c.stroke();
    }
    c.beginPath();
    trace(2);
    c.closePath();
    c.stroke();
    // Zielkreis aus Messing
    c.strokeStyle = "#d9b25f";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(0, 0, 1.72 * px, 0, Math.PI * 2);
    c.stroke();
    // Warnstreifen am Rand
    c.beginPath();
    trace(2.98);
    c.closePath();
    trace(2.62);
    c.closePath();
    c.clip("evenodd");
    c.fillStyle = "#f2b91f";
    c.fillRect(-256, -256, 512, 512);
    c.fillStyle = "#1c1917";
    for (let x = -780; x < 780; x += 44) {
      c.beginPath();
      c.moveTo(x, -256);
      c.lineTo(x + 22, -256);
      c.lineTo(x + 278, 256);
      c.lineTo(x + 256, 256);
      c.fill();
    }
    c.restore();
    // Brandspuren rund um den Schacht
    const burn = c.createRadialGradient(256, 256, 0.7 * px, 256, 256, 2.5 * px);
    burn.addColorStop(0, "rgba(22,16,14,.86)");
    burn.addColorStop(0.4, "rgba(34,24,20,.4)");
    burn.addColorStop(1, "rgba(34,24,20,0)");
    c.fillStyle = burn;
    c.fillRect(0, 0, 512, 512);
    grain(c, 0.16);
  });
  map.repeat.set(1 / span, 1 / span);
  map.offset.set(0.5, 0.5);
  return map;
}

export function buildPad() {
  const root = new T.Group();
  const brass = brassy();
  const add = <M extends T.Object3D>(o: M, parent: T.Object3D = root) => {
    parent.add(o);
    return o;
  };
  const rough = new T.MeshLambertMaterial({ map: concrete([0.5, 0.5]) });
  add(new T.Mesh(slab(3.05, 0.08, 0.34, 0.8), [new T.MeshLambertMaterial({ map: padFace(6.4) }), rough]));
  add(new T.Mesh(slab(3.7, -0.24, 0.4, 0.8), rough));

  // Feuerschacht mit Abgasdeflektor
  const scorched = tile(256, [3, 1], (c) => {
    c.fillStyle = "#4a3d38";
    c.fillRect(0, 0, 256, 256);
    mottle(c, ["#1d1614", "#7a4a34"], 40, 14, 60, 0.4);
    grain(c, 0.3);
  });
  add(new T.Mesh(new T.CylinderGeometry(0.8, 0.8, 0.56, 28, 1, true).translate(0, -0.2, 0), new T.MeshLambertMaterial({ map: scorched, side: T.BackSide })));
  add(new T.Mesh(new T.ConeGeometry(0.5, 0.32, 24).translate(0, -0.31, 0), steel("#6d5f58", 0.5)));
  const pit = new T.MeshBasicMaterial({ color: "#1a0f0b", fog: false, toneMapped: false });
  add(new T.Mesh(new T.CircleGeometry(0.76, 28).rotateX(-Math.PI / 2).translate(0, -0.47, 0), pit));

  // Messing: Schachtkranz, Poller mit Lämpchen, Fußplatten der Flossen
  const trim: T.BufferGeometry[] = [new T.TorusGeometry(0.84, 0.05, 8, 48).rotateX(Math.PI / 2).translate(0, 0.09, 0)];
  const bulbs: T.BufferGeometry[] = [];
  for (const [x, z] of eight(2.86)) {
    trim.push(strut([x, 0.06, z], [x, 0.32, z], 0.07, 0.05, 10), new T.CylinderGeometry(0.09, 0.09, 0.03, 12).translate(x, 0.33, z));
    bulbs.push(orb(x, 0.39, z, 0.062, 0.062, 0.062, 8));
  }
  for (const w of [0, Math.PI, 1.32 * Math.PI, 1.68 * Math.PI])
    trim.push(new T.CylinderGeometry(0.16, 0.19, 0.03, 16).translate(Math.cos(w) * 1.44, 0.085, Math.sin(w) * 1.44));
  add(new T.Mesh(join(trim), brass));

  // Vier geneigte Flutlichtmasten
  const frames: T.BufferGeometry[] = [];
  const heads: T.BufferGeometry[] = [];
  const beam = new T.MeshBasicMaterial({
    map: gradient([[0, "#000000"], [0.55, "#0c0805"], [1, "#3a2814"]], 128),
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const glow = billows(24, { glow: true });
  const spots: P3[] = [[-4.7, 3, -2.6], [3.9, 3, -2.8], [-5.4, 2.7, 1.6], [4.5, 2.7, 1.2]];
  const aim = new T.Object3D();
  for (const [x, y, z] of spots) {
    const [bx, bz] = [x * 1.16, z * 1.16];
    frames.push(
      strut([bx, groundY, bz], [x, y, z], 0.085, 0.05, 8),
      strut([bx * 0.9, groundY, bz], [x, y * 0.62, z], 0.035, 0.025),
      strut([bx, groundY, bz * 0.72], [x, y * 0.62, z], 0.035, 0.025),
      block(0.5, 0.16, 0.5, bx, groundY + 0.08, bz),
    );
    aim.position.set(x, y, z);
    aim.lookAt(0, 1.7, 0);
    aim.updateMatrix();
    const housing = [block(0.86, 0.5, 0.1, 0, 0, -0.03), block(0.94, 0.05, 0.2, 0, 0.27, 0.02)];
    frames.push(...housing.map((g) => g.applyMatrix4(aim.matrix)));
    for (let i = 0; i < 6; i++)
      heads.push(new T.CircleGeometry(0.105, 16).translate((i % 3) * 0.27 - 0.27, i > 2 ? 0.12 : -0.12, 0.035).applyMatrix4(aim.matrix));
    const reach = Math.hypot(x, y - 1.7, z);
    const cone = new T.CylinderGeometry(1.15, 0.34, reach, 24, 1, true).rotateX(Math.PI / 2).translate(0, 0, reach / 2 + 0.05);
    add(new T.Mesh(cone.applyMatrix4(aim.matrix), beam));
    glow.add(x, y, z + 0.12, 0.95, 0.8, 0, "#ffc878", 0.5);
  }
  for (const [x, z] of eight(2.86)) glow.add(x, 0.39, z, 0.3, 0.3, 0, "#ffb85a", 0.6);
  add(new T.Mesh(join(frames), steel("#4d5568")));
  add(new T.Mesh(join([...heads, ...bulbs]), new T.MeshBasicMaterial({ color: "#fff1c9", fog: false, toneMapped: false })));

  // Kugeltanks mit Leitungen rechts hinter der Rampe
  const tanks: T.BufferGeometry[] = [];
  const pipes: T.BufferGeometry[] = [];
  for (const [x, z, r] of [[5.6, -6.4, 0.95], [7.8, -7.6, 1.15]]) {
    tanks.push(new T.SphereGeometry(r, 28, 18).translate(x, groundY + r * 1.5, z));
    for (let i = 0; i < 6; i++) {
      const [px, pz] = [x + Math.cos((i / 3) * Math.PI) * r * 0.9, z + Math.sin((i / 3) * Math.PI) * r * 0.9];
      pipes.push(strut([px, groundY, pz], [px, groundY + r * 1.4, pz], 0.05));
    }
    pipes.push(new T.TorusGeometry(r * 1.01, 0.04, 6, 36).rotateX(Math.PI / 2).translate(x, groundY + r * 1.5, z));
    pipes.push(strut([x, groundY + 0.3, z], [2.6, groundY + 0.12, -2], 0.06));
  }
  const plates = tile(256, [4, 2], (c) => {
    c.fillStyle = "#e6dfd0";
    c.fillRect(0, 0, 256, 256);
    mottle(c, ["#b9b2a8", "#fffaf0"], 26, 20, 70, 0.3);
    c.fillStyle = "rgba(80,68,62,.5)";
    c.fillRect(0, 0, 256, 3);
    c.fillRect(0, 0, 3, 256);
    grain(c, 0.08);
  });
  add(new T.Mesh(join(tanks), new T.MeshStandardMaterial({ map: plates, metalness: 0.3, roughness: 0.45 })));

  // Startturm aus Gitterwerk
  const [tx, tz, half, high] = [-2.5, -0.25, 0.27, 3.05];
  const truss: T.BufferGeometry[] = [];
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [tx + x * half, tz + z * half] as const);
  const floors = 7;
  corners.forEach(([x, z], i) => {
    truss.push(strut([x, groundY, z], [x, high, z], 0.034, 0.03));
    const [nx, nz] = corners[(i + 1) % 4];
    for (let f = 0; f <= floors; f++) {
      const y = groundY + 0.25 + (f / floors) * (high - groundY - 0.25);
      const next = groundY + 0.25 + ((f + 1) / floors) * (high - groundY - 0.25);
      truss.push(strut([x, y, z], [nx, y, nz], 0.018, 0.018, 5));
      if (f < floors) truss.push(strut(f % 2 ? [x, y, z] : [nx, y, nz], f % 2 ? [nx, next, nz] : [x, next, z], 0.014, 0.014, 5));
    }
  });
  truss.push(
    block(0.78, 0.05, 0.78, tx, high, tz),
    block(0.4, 0.06, 0.3, tx - 0.1, high + 0.05, tz),
    strut([tx, high, tz], [tx, high + 0.5, tz], 0.022, 0.014),
    ...pipes,
  );
  const iron = steel("#8d95a6", 0.4);
  add(new T.Mesh(join(truss), iron));
  // Versorgungsarme, Drehpunkt am Turm
  const arms = [[1.76, 2.2], [1.1, 1.33]].map(([length, y]) => {
    const arm = add(new T.Group());
    arm.position.set(tx + half, y, tz);
    const bars: T.BufferGeometry[] = [];
    for (const z of [-0.09, 0.09]) {
      bars.push(strut([0, 0, z], [length, 0, z], 0.018, 0.018, 5), strut([0, 0.2, z], [length, 0.08, z], 0.018, 0.018, 5));
      const n = Math.round(length / 0.24);
      for (let i = 0; i < n; i++)
        bars.push(strut([(i / n) * length, i % 2 ? 0 : 0.2 - (0.12 * i) / n, z], [((i + 1) / n) * length, i % 2 ? 0.2 - (0.12 * (i + 1)) / n : 0, z], 0.011, 0.011, 4));
    }
    bars.push(block(length, 0.02, 0.2, length / 2, 0, 0), block(0.08, 0.2, 0.26, length, 0.04, 0));
    add(new T.Mesh(join(bars), iron), arm);
    return arm;
  });
  const beacon = new T.MeshBasicMaterial({ color: "#ff3b2c", fog: false, toneMapped: false });
  add(new T.Mesh(orb(tx, high + 0.55, tz, 0.085, 0.1, 0.085, 12), beacon));
  const warning = billows(1, { glow: true });
  warning.add(tx, high + 0.55, tz + 0.1, 0.85, 0.85, 0, "#ff4a36", 1);
  warning.commit();
  glow.commit();
  add(glow.mesh);
  add(warning.mesh);
  return { root, arms, pit, beacon, warning: warning.material };
}

/* Landschaft, Himmel und Mond */

export const haze = "#efb48a"; // Dunst am Horizont, zugleich Farbe des Nebels

export function buildLand() {
  const root = new T.Group();
  const add = (o: T.Object3D) => root.add(o);
  const soil = tile(512, [16, 16], (c) => {
    c.fillStyle = "#9a7c58";
    c.fillRect(0, 0, 512, 512);
    mottle(c, ["#6f6a40", "#c09a68", "#7d5a40", "#878048"], 90, 20, 90, 0.34);
    const r = rand(41);
    for (let i = 0; i < 1300; i++) {
      c.fillStyle = ["#5f6236", "#b9a566", "#6d4d36"][i % 3];
      c.globalAlpha = 0.5;
      c.fillRect(r() * 512, r() * 512, 1.5, 3 + r() * 5);
    }
    c.globalAlpha = 1;
    grain(c, 0.2);
  });
  const ground = new T.Mesh(new T.CircleGeometry(70, 56).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: soil }));
  ground.position.y = groundY;
  add(ground);
  const rock = tile(256, [1, 1], (c) => {
    c.fillStyle = "#cfc6c2";
    c.fillRect(0, 0, 256, 256);
    mottle(c, ["#8f8590", "#fff4ea", "#a3948f"], 50, 12, 54, 0.36);
    const r = rand(53);
    c.strokeStyle = "rgba(80,66,78,.3)";
    for (let i = 0; i < 26; i++) {
      const [x, y] = [r() * 256, r() * 256];
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + r() * 60 - 30, y + 40 + r() * 50);
      c.stroke();
    }
    grain(c, 0.16);
  });
  add(
    new T.Mesh(
      join([
        ridge({ x: 4, z: -30, width: 100, height: 2.9, depth: 9, foot: groundY, low: "#6a5a3e", high: "#a9775a", seed: 3 }),
        ridge({ x: 2, z: -44, width: 124, height: 4.9, depth: 12, foot: groundY, low: "#5d4a58", high: "#d08c78", seed: 71 }),
        ridge({ x: 0, z: -58, width: 140, height: 7.6, depth: 12, foot: groundY, low: "#5a4c72", high: "#ffe2d0", seed: 139 }),
      ]),
      new T.MeshLambertMaterial({ map: rock, vertexColors: true, flatShading: true }),
    ),
  );
  // Nebelbänke zwischen den Zügen
  const mist = billows(60);
  [[-18, -0.3, 1.5, 0.5], [-29, 1.2, 2, 0.4], [-43, 2, 2.9, 0.42]].forEach(([z, y, h, alpha], row) => {
    for (let i = 0; i < 20; i++)
      mist.add((i / 19 - 0.5) * (62 + row * 26) + 2, y + noise(i + row * 30) * 0.8, z + i * 0.03, 6.5 + row * 2, h, 0, row ? "#f6c3a0" : "#e9b592", alpha);
  });
  mist.commit();
  add(mist.mesh);
  // Tief stehende Sonne hinter den Bergen
  const sun = billows(3, { glow: true });
  sun.add(15, 7, -72, 34, 20, 0, "#ff9a4a", 0.55);
  sun.add(15, 8.5, -71.9, 9, 9, 0, "#ffe0a0", 1);
  sun.commit();
  add(sun.mesh);
  return root;
}

export function buildHeaven() {
  const root = new T.Group();
  // Beim Steigen wandert der Verlauf über `offset` nach unten: aus Gold wird Dämmerungsblau.
  const evening = dome([
    [0, "#141c52"], [0.2, "#2a3a86"], [0.33, "#5a5aa6"], [0.41, "#9c74ac"], [0.452, "#dc8e8c"],
    [0.478, "#ffb67e"], [0.497, "#ffdba6"], [0.52, haze], [0.6, "#cf8f7e"], [1, "#6a4a62"],
  ]);
  const night = dome([[0, "#04051a"], [0.4, "#090d34"], [0.52, "#141a52"], [0.62, "#2a2560"], [0.8, "#1a1644"], [1, "#0a0a24"]], true);
  root.add(evening, night);

  // Die Kamera schaut immer nach −z, dort liegen alle Sterne und die Nebel.
  const starry = ([[520, 1.7, 0], [130, 3.4, 900]] as const).map(([count, size, seed]) => {
    const points: number[] = [];
    for (let i = 0; i < count; i++) {
      const w = (noise(i + seed) - 0.5) * 2;
      const h = noise(i + seed + 2000) * 1.05 - 0.68;
      points.push(Math.sin(w) * Math.cos(h) * 76, Math.sin(h) * 76, -Math.cos(w) * Math.cos(h) * 76);
    }
    const stars = new T.Points(
      new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(points, 3)),
      new T.PointsMaterial({
        color: seed ? "#ffe9c0" : "#dfe6ff",
        alphaMap: spark(),
        size: 2 * size * Math.min(2, devicePixelRatio),
        sizeAttenuation: false,
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    stars.renderOrder = -1;
    root.add(stars);
    return stars;
  });
  const nebula = billows(26);
  for (let i = 0; i < 26; i++) {
    const at = i / 25;
    nebula.add(
      -34 + at * 68,
      6 - at * 24 + (noise(i + 7) - 0.5) * 11,
      -68 + noise(i) * 3,
      9 + noise(i + 90) * 9,
      5 + noise(i + 130) * 6,
      noise(i + 60) * 6,
      ["#6a4ad0", "#b04aa8", "#2f7fc8", "#e08a9a"][i % 4],
      0.2,
    );
  }
  nebula.commit();
  nebula.mesh.renderOrder = -1;
  root.add(nebula.mesh);
  return { root, evening: evening.material, night, starry, nebula };
}

export function buildClouds(xAt: (s: number) => number, yAt: (s: number) => number) {
  const count = 19;
  const batch = billows(count * 9);
  for (let i = 0; i < count; i++) {
    const s = 0.3 + (i / count) * 2.5;
    const z = -9 - noise(i + 260) * 13;
    const y = Math.max(4.7 + noise(i + 20) * 2.2, yAt(s) + 0.8 + (noise(i + 230) - 0.4) * 8);
    cloud(batch, xAt(s) + (noise(i + 200) - 0.4) * 22, y, z, 1.7 + noise(i + 300) * 1.5, i * 11, "#fff0e0", "#e2a3a4", 0.42);
  }
  batch.commit();
  return batch;
}

export function buildMoon(radius: number) {
  const root = new T.Group();
  const face = canvas(1024, 512, (c) => {
    c.fillStyle = "#d9d3c2";
    c.fillRect(0, 0, 1024, 512);
    mottle(c, ["#a49d90", "#f4eedd", "#8f8a86"], 90, 24, 110, 0.36);
    const r = rand(67);
    for (let i = 0; i < 190; i++) {
      const q = 3 + r() ** 4 * 38;
      const [x, y] = [r() * 1024, 50 + r() * 412];
      const g = c.createRadialGradient(x + q * 0.2, y + q * 0.2, q * 0.1, x, y, q);
      g.addColorStop(0, "rgba(150,142,130,.75)");
      g.addColorStop(0.72, "rgba(112,104,98,.75)");
      g.addColorStop(0.84, "rgba(255,250,234,.8)");
      g.addColorStop(1, "rgba(255,250,234,0)");
      c.fillStyle = g;
      c.fillRect(x - q, y - q, q * 2, q * 2);
    }
    grain(c, 0.1);
  });
  root.add(
    new T.Mesh(
      new T.SphereGeometry(radius, 64, 40).rotateY(-Math.PI / 2), // Naht nach hinten
      new T.MeshLambertMaterial({ map: face, bumpMap: face, bumpScale: 1.2, fog: false }),
    ),
  );
  const aura = billows(1, { glow: true });
  aura.add(0, 0, -radius * 0.6, radius * 2.7, radius * 2.7, 0, "#cfd6ff", 0.8);
  aura.commit();
  root.add(aura.mesh);
  return root;
}

export const pool = () => {
  // Warmer Lichtfleck der Fluter auf dem Boden
  const mesh = new T.Mesh(
    new T.PlaneGeometry(15, 15).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: halo(), transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  mesh.position.y = groundY + 0.02;
  return mesh;
};
