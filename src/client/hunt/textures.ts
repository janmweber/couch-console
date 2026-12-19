// Lampionjagd: prozedurale Texturen für Böden, Mosaik, Hecken, Mauerwerk, Wegweiser und Figuren. Böden und Laub
// entstehen doppelt aus derselben Zeichnung: einmal in Farbe, einmal als Höhe für die Bump-Map.
import * as T from "three";
import { depth, width, zones, type Solid, type Zone } from "../../shared/hunt.ts";
import type { Floor, Look } from "./looks.ts";
import { texture } from "./models.ts";
import { marks } from "./marks.ts";

type Ctx = CanvasRenderingContext2D;

export function drawMark(c: Ctx, mark: string, x: number, y: number, size: number, color: string) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 24, size / 24);
  c.fillStyle = color;
  c.fill(new Path2D(marks[mark]));
  c.restore();
}

// Fester Zufall: gleiche Optik bei jedem Laden.
export function noise(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const S = 512;
// Kachelbare Textur; `relief` ist eine Höhenkarte und bleibt deshalb linear.
function repeating(draw: (c: Ctx) => void, relief = false) {
  const t = texture(S, draw);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  if (relief) t.colorSpace = T.NoColorSpace;
  return t;
}
// Farbe und Höhe aus derselben Zeichnung.
export type Painted = { map: T.Texture; bumpMap: T.Texture };
const painted = (draw: (c: Ctx, relief: boolean) => void): Painted => ({
  map: repeating((c) => draw(c, false)),
  bumpMap: repeating((c) => draw(c, true), true),
});

// Eine Fliese mit weicher Kante: Licht oben links, Schatten unten rechts. Als Höhe: zur Fuge hin abfallend.
function slab(c: Ctx, path: Path2D, color: string, relief: boolean, edge = 7) {
  c.save();
  c.fillStyle = relief ? "#d0d0d0" : color;
  c.fill(path);
  c.clip(path);
  c.lineJoin = "round";
  if (relief)
    for (const [w, v] of [[edge * 2.4, "#b0b0b0"], [edge * 1.5, "#808080"], [edge * 0.7, "#484848"]] as const) {
      c.strokeStyle = v;
      c.lineWidth = w;
      c.stroke(path);
    }
  else
    for (const [shift, v] of [[-edge / 3, "#0000002c"], [edge / 3, "#ffffff58"]] as const) {
      c.save();
      c.translate(shift, shift);
      c.strokeStyle = v;
      c.lineWidth = edge;
      c.stroke(path);
      c.restore();
    }
  c.restore();
}
function rounded(x: number, y: number, w: number, h: number, r: number) {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
}
const disc = (x: number, y: number, r: number) => {
  const p = new Path2D();
  p.arc(x, y, r, 0, Math.PI * 2);
  return p;
};
// Feine Sprenkel, damit große Flächen nicht nach Plastik aussehen.
function grain(c: Ctx, r: () => number, n: number, strength = "12") {
  for (let i = 0; i < n; i++) {
    c.fillStyle = (i % 2 ? "#ffffff" : "#000000") + strength;
    c.beginPath();
    c.ellipse(r() * S, r() * S, 1.5 + r() * 4, 1 + r() * 2.5, r() * 3, 0, 7);
    c.fill();
  }
}

// Sandsteinplatten im Läuferverband, 2 × 2 m. Eigene Funktion, weil das Mosaik sie ringsum fortsetzt.
function paving(c: Ctx, f: Floor, relief: boolean) {
  const r = noise(5);
  c.fillStyle = relief ? "#202020" : f.joint;
  c.fillRect(0, 0, S, S);
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 3; i++) {
      const w = S / 2,
        x = i * w - (row % 2 ? w / 2 : 0);
      // Die angeschnittene Platte links und rechts muss dieselbe Farbe haben.
      const tone = f.slabs[(row * 3 + (i % 2) * 2 + row) % f.slabs.length];
      slab(c, rounded(x + 4, row * 128 + 4, w - 8, 120, 16), tone, relief);
    }
  if (!relief) grain(c, r, 260, "0c");
}

// Böden je Zone, 2 × 2 m auf 512 Pixeln. Das Motiv folgt dem Zonensymbol, damit die Zone auch ohne Farbe lesbar ist.
export function floorTexture(zone: Zone, f: Floor): Painted {
  return painted((c, relief) => {
    if (zone === "mitte") return paving(c, f, relief);
    const r = noise(zone.length * 77);
    const tone = (n: number) => f.slabs[((n % f.slabs.length) + f.slabs.length) % f.slabs.length];
    c.fillStyle = relief ? "#202020" : f.joint;
    c.fillRect(0, 0, S, S);
    // Einlage: flach in der Fliese, mit eigener Kante.
    const inlay = (p: Path2D) => slab(c, p, f.ink, relief, 4);
    if (zone === "rot" || zone === "gruen")
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          slab(c, rounded(x * 128 + 4, y * 128 + 4, 120, 120, 24), tone(x * 3 + y * 5 + (x ^ y)), relief);
          if ((x + y) % 2) continue;
          const cx = x * 128 + 64,
            cy = y * 128 + 64;
          inlay(zone === "rot" ? disc(cx, cy, 27) : rounded(cx - 25, cy - 25, 50, 50, 12));
        }
    else if (zone === "gelb")
      // Dreiecke im Wechsel mit der Spitze nach oben und unten; kleine helle Dreiecke als Einlage.
      for (let y = 0; y < 4; y++)
        for (let x = -1; x < 9; x++) {
          const up = (x + y) % 2 === 0;
          const tri = (pad: number, round: number) => {
            const cx = x * 64 + 64,
              top = y * 128 + (up ? pad * 1.7 : pad),
              bottom = y * 128 + 128 - (up ? pad : pad * 1.7),
              half = 64 - pad * 1.5;
            const [tip, base] = up ? [top, bottom] : [bottom, top];
            const p = new Path2D();
            p.moveTo(cx, base);
            p.arcTo(cx + half, base, cx, tip, round);
            p.arcTo(cx, tip, cx - half, base, round);
            p.arcTo(cx - half, base, cx, base, round);
            p.closePath();
            return p;
          };
          const i = (x + 8) % 8;
          slab(c, tri(5, 12), tone(i * 3 + y), relief);
          if (up && i % 4 === (y % 2 ? 3 : 0)) inlay(tri(30, 5));
        }
    else {
      // Schuppen wie ruhige Wellen: Jede Reihe überdeckt den unteren Teil der vorigen.
      const R = S / 6,
        stride = S / 12;
      for (let row = -3; row < 14; row++)
        for (let i = -1; i < 4; i++) {
          const x = i * 2 * R + (((row % 2) + 2) % 2) * R + R / 2,
            y = row * stride + R * 0.6;
          const k = ((i + 3) % 3) * 2 + ((row + 12) % 12);
          c.fillStyle = relief ? "#202020" : f.joint;
          c.fill(disc(x, y, R));
          slab(c, disc(x, y, R - 4), tone(k * 3), relief);
          if (k % 2) continue;
          c.strokeStyle = relief ? "#f0f0f0" : f.ink;
          c.lineWidth = 7;
          c.beginPath();
          c.arc(x, y, R * 0.7, Math.PI * 1.12, Math.PI * 1.88);
          c.stroke();
        }
    }
    if (!relief) grain(c, r, 200, "0d");
  });
}

// Kompass- und Lampion-Mosaik im Zentralplatz, 6 × 6 m auf 1024 Pixeln. Die vier Zacken in Zonenfarbe zeigen auf
// ihre Zonen; die dunkle Scheibe in der Mitte lässt den goldenen Lampion-Stern leuchten.
export function mosaicTexture(f: Floor) {
  const size = 1024,
    m = size / 6; // Pixel je Meter
  const t = texture(size, (c) => {
    for (let y = 0; y < 3; y++)
      for (let x = 0; x < 3; x++) {
        c.save();
        c.translate(x * 2 * m, y * 2 * m);
        c.scale((2 * m) / S, (2 * m) / S);
        c.beginPath();
        c.rect(0, 0, S, S);
        c.clip();
        paving(c, f, false);
        c.restore();
      }
    c.translate(size / 2, size / 2);
    c.scale(m, m);
    const navy = "#2c3f7d",
      night = "#232c63",
      cream = "#fff2d6",
      sand = "#e9cf9f";
    const circle = (r: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(0, 0, r, 0, 7);
      c.fill();
    };
    // Zacke aus zwei Facetten: helle und dunkle Seite.
    const spike = (angle: number, r: number, half: number, light: string, dark: string) => {
      c.save();
      c.rotate(angle);
      for (const s of [-1, 1]) {
        c.fillStyle = s < 0 ? light : dark;
        c.strokeStyle = cream;
        c.lineWidth = 0.022;
        c.beginPath();
        c.moveTo(0, -r);
        c.lineTo(s * half, -1.15);
        c.lineTo(0, -0.9);
        c.closePath();
        c.fill();
        c.stroke();
      }
      c.restore();
    };
    circle(2.9, f.joint);
    circle(2.86, cream);
    circle(2.79, navy);
    circle(2.33, cream);
    circle(2.27, sand);
    // Mosaiksteine: Ringe und Speichen als helle Fugen.
    c.strokeStyle = "#cda873";
    c.lineWidth = 0.018;
    for (const r of [1.5, 1.78, 2.04]) {
      c.beginPath();
      c.arc(0, 0, r, 0, 7);
      c.stroke();
    }
    for (let i = 0; i < 48; i++) {
      const a = (i * Math.PI) / 24;
      c.beginPath();
      c.moveTo(Math.cos(a) * 1.2, Math.sin(a) * 1.2);
      c.lineTo(Math.cos(a) * 2.27, Math.sin(a) * 2.27);
      c.stroke();
    }
    const corner: [number, Zone, string][] = [
      [-45, "rot", "#ff8d7d"],
      [45, "gelb", "#fff48a"],
      [135, "blau", "#7fc0ff"],
      [-135, "gruen", "#7fe08c"],
    ];
    for (let i = 0; i < 4; i++) spike((i * Math.PI) / 2, 2.05, 0.3, "#7387c6", navy);
    for (const [deg, zone, light] of corner) spike((deg * Math.PI) / 180, 2.24, 0.42, light, zones[zone].color);
    // Laternenkranz im dunklen Band: in den Ecken Zonenfarben, sonst Creme.
    for (let i = 0; i < 16; i++) {
      const deg = i * 22.5;
      const zone = corner.find(([d]) => (d + 360) % 360 === deg)?.[1];
      c.save();
      c.rotate((deg * Math.PI) / 180);
      c.translate(0, -2.56);
      const big = zone ? 1.25 : i % 2 ? 0.62 : 0.95;
      c.scale(big, big);
      c.fillStyle = zone ? zones[zone].color : cream;
      c.beginPath();
      c.ellipse(0, 0, 0.12, 0.135, 0, 0, 7);
      c.fill();
      c.strokeStyle = "#00000030";
      c.lineWidth = 0.016;
      for (const y of [-0.05, 0.02, 0.09]) {
        c.beginPath();
        c.moveTo(-0.11, y);
        c.quadraticCurveTo(0, y + 0.035, 0.11, y);
        c.stroke();
      }
      c.fillStyle = cream;
      c.fillRect(-0.055, -0.165, 0.11, 0.035);
      c.fillRect(-0.055, 0.13, 0.11, 0.035);
      c.restore();
    }
    // Nachtblaue Scheibe mit cremefarbenem Stern als Standplatz des Lampion-Sterns.
    circle(1.2, cream);
    circle(1.13, night);
    c.strokeStyle = "#6d80c9";
    c.lineWidth = 0.03;
    c.beginPath();
    c.arc(0, 0, 0.98, 0, 7);
    c.stroke();
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) * Math.PI) / 5;
      c.fillStyle = cream;
      c.beginPath();
      c.arc(Math.cos(a) * 0.87, Math.sin(a) * 0.87, 0.026, 0, 7);
      c.fill();
    }
    drawMark(c, "★", 0, 0, 1.45, "#7387c6");
    drawMark(c, "★", 0, 0, 1.2, cream);
    // Leichte Politur von Nordwest.
    const g = c.createLinearGradient(-3, -3, 3, 3);
    g.addColorStop(0, "#ffffff22");
    g.addColorStop(0.5, "#ffffff00");
    g.addColorStop(1, "#1c235018");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 2.86, 0, 7);
    c.fill();
  });
  t.anisotropy = 8;
  return t;
}

// Gemalte Blattbüschel, 2 × 2 m, in beide Richtungen kachelbar. Vier Grüntöne von hinten dunkel nach vorn hell; jeder
// Büschel ist oben heller als unten, damit die Hecke auch aus 15 m noch weich und plastisch wirkt.
export function leafTexture(tones: Look["hedge"]["tones"]): Painted {
  return painted((c, relief) => {
    const r = noise(9);
    c.fillStyle = relief ? "#181818" : tones[0];
    c.fillRect(0, 0, S, S);
    const leaf = (x: number, y: number, a: number, long: number, wide: number, color: string, shine: string) => {
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(long * 0.5, 0, long * 0.62, wide, 0, 0, 7);
      c.fill();
      c.fillStyle = shine;
      c.beginPath();
      c.ellipse(long * 0.62, 0, long * 0.36, wide * 0.5, 0, 0, 7);
      c.fill();
      c.restore();
    };
    const cluster = (x: number, y: number, size: number, level: number, turn: number) => {
      const body = tones[level],
        light = tones[Math.min(3, level + 1)];
      // Schatten auf die Büschel dahinter.
      const g = c.createRadialGradient(x, y + size * 0.2, size * 0.5, x, y + size * 0.2, size * 1.22);
      g.addColorStop(0, relief ? "#000000a0" : "#0d3f2a8c");
      g.addColorStop(1, relief ? "#00000000" : "#0d3f2a00");
      c.fillStyle = g;
      c.fillRect(x - size * 1.3, y - size * 1.3, size * 2.6, size * 2.8);
      const height = (v: number) => "#" + Math.round(v).toString(16).padStart(2, "0").repeat(3);
      for (const [n, at, long, wide, step] of [[10, 0.5, 0.5, 0.27, 0], [7, 0.16, 0.5, 0.25, 1], [4, -0.02, 0.36, 0.2, 2]] as const)
        for (let i = 0; i < n; i++) {
          const a = turn + step * 0.4 + (i * Math.PI * 2) / n;
          const up = -Math.sin(a); // 1 = zeigt nach oben
          const h = 70 + level * 30 + step * 34 + up * 14;
          leaf(
            x + Math.cos(a) * size * at, y + Math.sin(a) * size * at, a, size * long, size * wide,
            relief ? height(h) : step === 2 || (step === 1 && up > -0.2) || up > 0.55 ? light : body,
            relief ? height(h + 16) : up > 0 ? "#f4ffb03a" : "#ffffff14",
          );
        }
    };
    for (const [level, n, size] of [[0, 6, 66], [1, 6, 58], [2, 5, 50]] as const)
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const x = ((i + (j % 2) * 0.5 + (r() - 0.5) * 0.55) * S) / n + level * 31,
            y = ((j + (r() - 0.5) * 0.55) * S) / n + level * 23,
            z = size * (0.85 + r() * 0.3),
            turn = r() * 7;
          for (const dx of [-S, 0, S])
            for (const dy of [-S, 0, S])
              if (x + dx > -90 && x + dx < S + 90 && y + dy > -90 && y + dy < S + 90) cluster(x + dx, y + dy, z, level, turn);
        }
  });
}

// Sockel im Aufriss: 1 m breit, 0,54 m hoch. Von unten: Quader mit gebackenem Bodenschatten, Kachel-Borte (weiß, die
// Zonenfarbe kommt aus den Eckpunkten), Abdeckstein mit Lichtkante.
export const plinth = { stone: 0.31, band: 0.45, top: 0.54 };
export function plinthTexture(stone: string) {
  return repeating((c) => {
    const y = (m: number) => S * (1 - m / plinth.top);
    const r = noise(31);
    c.fillStyle = "#a08e78";
    c.fillRect(0, 0, S, S);
    for (const i of [0, 1]) {
      slab(c, rounded(i * 256 + 4, y(plinth.stone) + 2, 248, S - y(plinth.stone) + 30, 20), stone, false, 12);
      c.fillStyle = i ? "#d9b98a24" : "#ffffff20";
      c.fillRect(i * 256, y(plinth.stone), 256, S);
    }
    grain(c, r, 240, "0e");
    // Bodenkontakt: zum Boden hin weich dunkler, unter der Borte ein schmaler Schatten.
    let g = c.createLinearGradient(0, y(plinth.stone), 0, S);
    g.addColorStop(0, "#2b1f3c50");
    g.addColorStop(0.16, "#2b1f3c00");
    g.addColorStop(0.4, "#2b1f3c00");
    g.addColorStop(0.78, "#2b1f3c5c");
    g.addColorStop(1, "#2b1f3ccc");
    c.fillStyle = g;
    c.fillRect(0, y(plinth.stone), S, S);
    // Borte: glasierte Kacheln in heller Fuge.
    const b0 = y(plinth.band),
      bh = y(plinth.stone) - b0;
    c.fillStyle = "#c9c2b6";
    c.fillRect(0, b0, S, bh);
    for (let i = 0; i < 6; i++) {
      const w = S / 6;
      slab(c, rounded(i * w + 4, b0 + 8, w - 8, bh - 16, 18), i % 2 ? "#ffffff" : "#e6e6e6", false, 12);
      c.fillStyle = "#ffffff90";
      c.beginPath();
      c.ellipse((i + 0.36) * w, b0 + bh * 0.32, w * 0.16, bh * 0.09, -0.2, 0, 7);
      c.fill();
    }
    // Abdeckstein.
    g = c.createLinearGradient(0, 0, 0, b0);
    g.addColorStop(0, "#fffdf4");
    g.addColorStop(0.45, stone);
    g.addColorStop(1, "#b7a488");
    c.fillStyle = g;
    c.fillRect(0, 0, S, b0);
  });
}

// Quadermauerwerk für Pfeiler und Wahrzeichen-Sockel, 1 × 1 m.
export function ashlarTexture(stone: string) {
  return repeating((c) => {
    const r = noise(47);
    c.fillStyle = "#b3a089";
    c.fillRect(0, 0, S, S);
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 3; i++) {
        slab(c, rounded(i * 256 - (row % 2 ? 128 : 0) + 3, row * 128 + 3, 250, 122, 18), stone, false, 9);
        if ((row + (i % 2)) % 3) continue;
        c.fillStyle = "#d9b98a30";
        c.fillRect(i * 256 - (row % 2 ? 128 : 0) + 3, row * 128 + 3, 250, 122);
      }
    grain(c, r, 240, "0e");
  });
}

// Wiese vor den Mauern: weiche Flecken, 10 × 10 m.
export function meadowTexture(color: string) {
  return repeating((c) => {
    const r = noise(63);
    c.fillStyle = color;
    c.fillRect(0, 0, S, S);
    for (let i = 0; i < 46; i++) {
      const x = r() * S,
        y = r() * S,
        z = 30 + r() * 60;
      for (const dx of [-S, 0, S])
        for (const dy of [-S, 0, S]) {
          const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, z);
          g.addColorStop(0, i % 2 ? "#d9f58a1e" : "#2f8f4a1c");
          g.addColorStop(1, i % 2 ? "#d9f58a00" : "#2f8f4a00");
          c.fillStyle = g;
          c.fillRect(x + dx - z, y + dy - z, z * 2, z * 2);
        }
    }
  });
}

// Gebackene Bodenschatten für die ganze Arena: dunkler Saum an jeder Wand (Umgebungsverdeckung) plus kurzer, weicher
// Schattenwurf von der Sonne weg. `pad` = Streifen außerhalb der Arena in Metern. Deckkraft im Alphakanal.
export const contactPad = 2;
export function contactTexture(solid: Solid, sun: readonly [number, number, number]) {
  const w = width + 2 * contactPad,
    h = depth + 2 * contactPad;
  const block = new Uint8Array((w + 2) * (h + 2));
  for (let row = 0; row < depth; row++)
    for (let col = 0; col < width; col++)
      if (solid(col, row)) block[(row + contactPad + 1) * (w + 2) + col + contactPad + 1] = 1;
  const hit = (x: number, z: number) => block[(Math.floor(z) + 1) * (w + 2) + Math.floor(x) + 1] === 1;
  const l = Math.hypot(sun[0], sun[2]),
    sx = sun[0] / l,
    sz = sun[2] / l;
  const reach = 0.62,
    cast = 1.25;
  let a = new Float32Array(S * S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const x = ((i + 0.5) / S) * w,
        z = ((j + 0.5) / S) * h;
      const col = Math.floor(x),
        row = Math.floor(z);
      let d = reach;
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!hit(col + dc + 0.5, row + dr + 0.5)) continue;
          d = Math.min(d, Math.hypot(Math.max(col + dc - x, 0, x - col - dc - 1), Math.max(row + dr - z, 0, z - row - dr - 1)));
        }
      const near = 1 - d / reach;
      let shade = 0;
      for (let t = 0.06; t < cast && !shade; t += 0.08) {
        const px = x + sx * t,
          pz = z + sz * t;
        if (px > 0 && pz > 0 && px < w && pz < h && hit(px, pz)) shade = 0.4 * Math.min(1, (1 - t / cast) * 2.2);
      }
      a[j * S + i] = 1 - (1 - 0.66 * near * near * near) * (1 - shade);
    }
  // Zweimal weichzeichnen: nimmt dem Schattenwurf die harte Kante.
  for (const step of [1, S]) {
    const b = new Float32Array(a);
    for (let i = 3 * step; i < a.length - 3 * step; i++)
      b[i] = (a[i - 2 * step] + 2 * a[i - step] + 3 * a[i] + 2 * a[i + step] + a[i + 2 * step]) / 9;
    a = b;
  }
  const t = texture(S, (c) => {
    const image = c.createImageData(S, S);
    for (let i = 0; i < a.length; i++) {
      image.data[i * 4] = image.data[i * 4 + 1] = image.data[i * 4 + 2] = 255;
      image.data[i * 4 + 3] = Math.round(a[i] * 255);
    }
    c.putImageData(image, 0, 0);
  });
  t.anisotropy = 4;
  return t;
}

// Alle fünf Namensschilder untereinander: lackiertes Holz in Zonenfarbe mit Name, Symbol und Pfeil.
export const signOrder: Zone[] = ["rot", "gelb", "gruen", "blau", "mitte"];
export const signCell = { width: 1024, height: 204 };
export function signTexture() {
  const t = texture(1024, (c) => {
    const { width: w, height: h } = signCell;
    signOrder.forEach((zone, i) => {
      const { color, name, mark } = zones[zone];
      const y = i * h;
      const light = zone === "gelb" || zone === "mitte";
      c.fillStyle = "#7c4627";
      c.fillRect(0, y, w, h);
      c.fillStyle = "#fff2d6";
      c.fill(rounded(12, y + 12, w - 24, h - 24, 40));
      c.fillStyle = color;
      c.fill(rounded(24, y + 24, w - 48, h - 48, 30));
      const g = c.createLinearGradient(0, y + 24, 0, y + h - 24);
      g.addColorStop(0, "#ffffff3c");
      g.addColorStop(0.5, "#ffffff00");
      g.addColorStop(1, "#00000024");
      c.fillStyle = g;
      c.fill(rounded(24, y + 24, w - 48, h - 48, 30));
      const ink = light ? "#2b1d1a" : "#ffffff";
      drawMark(c, mark, 124, y + h / 2, 112, ink);
      c.fillStyle = ink;
      c.font = "900 124px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(name, 512, y + h / 2 + 8);
      c.beginPath();
      c.moveTo(900, y + 46);
      c.lineTo(954, y + 104);
      c.lineTo(918, y + 104);
      c.lineTo(918, y + 156);
      c.lineTo(882, y + 156);
      c.lineTo(882, y + 104);
      c.lineTo(846, y + 104);
      c.fill();
    });
  });
  t.anisotropy = 8;
  return t;
}

// Runde Wappen der vier Außenzonen (2 × 2 Felder) für die Sockel der Wahrzeichen.
export const crestOrder: Zone[] = ["rot", "gelb", "gruen", "blau"];
export function crestTexture() {
  return texture(S, (c) => {
    crestOrder.forEach((zone, i) => {
      const x = (i % 2) * 256 + 128,
        y = Math.floor(i / 2) * 256 + 128;
      for (const [r, color] of [[124, "#8a7358"], [116, "#fff6e2"], [98, zones[zone].color]] as const) {
        c.fillStyle = color;
        c.fill(disc(x, y, r));
      }
      c.fillStyle = "#ffffff30";
      c.beginPath();
      c.arc(x, y, 98, Math.PI * 1.05, Math.PI * 1.95);
      c.fill();
      drawMark(c, zones[zone].mark, x, y, 118, zone === "gelb" ? "#2b1d1a" : "#ffffff");
    });
  });
}

// Plakette mit Symbol auf Fängerfarbe, dunkler Rand: auf Rücken und Kappe.
export function badgeTexture(mark: string, color: string) {
  return texture(128, (c) => {
    c.fillStyle = "#1d1231";
    c.beginPath();
    c.arc(64, 64, 63, 0, 7);
    c.fill();
    drawMark(c, mark, 64, 64, 82, color);
  });
}

// Bodenfläche einer Figur: weicher radialer Kontaktschatten, darum der Farbring (Fänger) bzw. darunter ein warmer
// Lichtfleck (Läufer). Ring und Schatten berühren sich nicht; ein dunkler Saum hält den Ring auf hellen Fliesen lesbar.
export function groundTexture(color: string, glow: boolean) {
  const t = texture(256, (c) => {
    const soft = (radius: number, stops: [number, string][]) => {
      const g = c.createRadialGradient(128, 128, 0, 128, 128, radius);
      for (const [at, value] of stops) g.addColorStop(at, value);
      c.fillStyle = g;
      c.fillRect(0, 0, 256, 256);
    };
    if (glow) soft(128, [[0, color + "e0"], [0.5, color + "90"], [0.78, color + "38"], [1, color + "00"]]);
    const ink = "#17123a";
    soft(glow ? 58 : 88, [[0, ink + "b8"], [0.35, ink + "9a"], [0.7, ink + "42"], [1, ink + "00"]]);
    if (glow) return;
    for (const [w, v] of [[25, ink + "55"], [17, color]] as const) {
      c.strokeStyle = v;
      c.lineWidth = w;
      c.beginPath();
      c.arc(128, 128, 110, 0, 7);
      c.stroke();
    }
  });
  t.anisotropy = 4;
  return t;
}

// Weicher Lichthof des Lampions.
export function haloTexture() {
  return texture(64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#ffd08acc");
    g.addColorStop(0.35, "#ff9d1e66");
    g.addColorStop(1, "#ff9d1e00");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}

// Weicher weißer Punkt für Funken und Staub; die Farbe kommt aus den Eckpunkten.
export function dotTexture() {
  return texture(64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.4, "#ffffffb0");
    g.addColorStop(1, "#ffffff00");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}

// Lichtsäule über dem Stern: am Boden durchlässig für das Mosaik, auf Sternhöhe satt, nach oben auslaufend. Wird normal überblendet, nicht addiert, sonst würde sie
// vor dem hellen Himmel ausbrennen.
export function beamTexture() {
  return texture(64, (c) => {
    const g = c.createLinearGradient(0, 64, 0, 0);
    g.addColorStop(0, "#ffc94f30");
    g.addColorStop(0.16, "#ffcf6270");
    g.addColorStop(0.4, "#ffd06a4c");
    g.addColorStop(1, "#ffdf9a00");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}
