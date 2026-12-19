// Lampionjagd: prozedurale Texturen für Böden, Hecken, Wegweiser und Figuren.
import * as T from "three";
import { zones, type Zone } from "../../shared/hunt.ts";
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

// Gedeckte Bodenfarben: [Grund, Muster]. Die Wände tragen die kräftige Zonenfarbe.
const floors: Record<Exclude<Zone, "mitte">, [string, string]> = {
  rot: ["#8f4f4b", "#b4655d"],
  gelb: ["#938644", "#bcae58"],
  gruen: ["#3f7355", "#57926d"],
  blau: ["#44618f", "#5f80b4"],
};

// Muster aus Spec 1.4 auf 4 × 4 m: Punkte, Zickzack, Karos, Wellen.
export function floorTexture(zone: Exclude<Zone, "mitte">) {
  const [base, ink] = floors[zone];
  const t = texture(256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    const r = noise(zone.length * 77);
    for (let i = 0; i < 500; i++) {
      c.fillStyle = i % 2 ? "#ffffff0b" : "#0000000f";
      c.fillRect(r() * 256, r() * 256, 4 + r() * 8, 3 + r() * 5);
    }
    c.fillStyle = c.strokeStyle = ink;
    c.lineWidth = 9;
    if (zone === "rot")
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 4; x++) {
          c.beginPath();
          c.arc(x * 64 + (y % 2 ? 48 : 16), y * 64 + 32, 13, 0, 7);
          c.fill();
        }
    else if (zone === "gelb")
      for (let y = 0; y < 4; y++) {
        c.beginPath();
        for (let x = -1; x <= 9; x++) c.lineTo(x * 32, y * 64 + (x % 2 ? 14 : 46));
        c.stroke();
      }
    else if (zone === "gruen")
      for (let y = 0; y < 8; y++) for (let x = y % 2; x < 8; x += 2) c.fillRect(x * 32, y * 32, 32, 32);
    else
      for (let y = 0; y < 4; y++) {
        c.beginPath();
        for (let x = -8; x <= 264; x += 8) c.lineTo(x, y * 64 + 32 + 12 * Math.sin((x / 64) * Math.PI));
        c.stroke();
      }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Zentralplatz 10 × 8 m: heller Sandstein mit Ringmosaik und Stern.
export function plazaTexture() {
  const t = texture(512, (c) => {
    const sx = 512 / 10,
      sz = 512 / 8;
    c.fillStyle = "#cdbf9f";
    c.fillRect(0, 0, 512, 512);
    const r = noise(5);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 20; x++) {
        c.fillStyle = ["#d6c9ab", "#c9bb9b", "#d0c2a2"][Math.floor(r() * 3)];
        c.fillRect(x * sx * 0.5 + 1, y * sz * 0.5 + 1, sx / 2 - 2, sz / 2 - 2);
      }
    c.translate(256, 256);
    c.scale(sx, sz);
    const ring = (radius: number, w: number, color: string) => {
      c.strokeStyle = color;
      c.lineWidth = w;
      c.beginPath();
      c.arc(0, 0, radius, 0, 7);
      c.stroke();
    };
    ring(3.4, 0.22, "#a3906c");
    ring(2.9, 0.1, "#f1e8d2");
    ring(1.5, 0.16, "#a3906c");
    drawMark(c, "★", 0, 0, 2.2, "#f3ead6");
  });
  t.anisotropy = 4;
  return t;
}

export function leafTexture() {
  const t = texture(128, (c) => {
    c.fillStyle = "#d9d9d9";
    c.fillRect(0, 0, 128, 128);
    const r = noise(9);
    for (let i = 0; i < 620; i++) {
      const v = Math.floor(150 + r() * 105);
      c.fillStyle = `rgb(${v},${v},${v})`;
      c.beginPath();
      c.ellipse(r() * 128, r() * 128, 3 + r() * 4, 2 + r() * 2, r() * 3.2, 0, 7);
      c.fill();
    }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

// Alle fünf Wegweiser untereinander: Farbe, Name, Symbol und Pfeil.
export const signOrder: Zone[] = ["rot", "gelb", "gruen", "blau", "mitte"];
export function signTexture() {
  return texture(512, (c) => {
    signOrder.forEach((zone, i) => {
      const { color, name, mark } = zones[zone];
      const y = i * 100;
      const light = zone === "gelb" || zone === "mitte";
      c.fillStyle = "#2b1d1a";
      c.fillRect(0, y, 512, 100);
      c.fillStyle = color;
      c.fillRect(8, y + 8, 496, 84);
      const ink = light ? "#2b1d1a" : "#ffffff";
      drawMark(c, mark, 62, y + 50, 58, ink);
      c.fillStyle = ink;
      c.font = "900 58px system-ui, sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(name, 262, y + 53);
      c.fillRect(438, y + 40, 16, 36);
      c.beginPath();
      c.moveTo(446, y + 18);
      c.lineTo(474, y + 46);
      c.lineTo(418, y + 46);
      c.fill();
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

// Bodenfläche einer Figur: weicher Schatten plus Farbring (Fänger) bzw. warmer Lichtfleck (Läufer).
export function groundTexture(color: string, glow: boolean) {
  return texture(128, (c) => {
    const soft = (radius: number, stops: [number, string][]) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, radius);
      for (const [at, value] of stops) g.addColorStop(at, value);
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    };
    if (glow) soft(64, [[0, color + "d0"], [0.55, color + "70"], [1, color + "00"]]);
    soft(glow ? 30 : 46, [[0, "#1a0f1ea0"], [0.6, "#1a0f1e70"], [1, "#1a0f1e00"]]);
    if (glow) return;
    c.strokeStyle = color;
    c.lineWidth = 13;
    c.beginPath();
    c.arc(64, 64, 54, 0, 7);
    c.stroke();
  });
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

// Lichtsäule über dem Stern: unten hell, nach oben auslaufend.
export function beamTexture() {
  return texture(64, (c) => {
    const g = c.createLinearGradient(0, 64, 0, 0);
    g.addColorStop(0, "#ffbf5a6b");
    g.addColorStop(0.35, "#ffb04a38");
    g.addColorStop(1, "#ffb04a00");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
}
