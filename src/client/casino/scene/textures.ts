import * as T from "three";
import { colorOf, spotName, spots, numberOf, wheel, type RouletteColor } from "../../../shared/casino/roulette.ts";
import { board, rectOf } from "../tables/rouletteBoard.ts";

export const palette = {
  felt: "#12734f",
  mahogany: "#5a2417",
  brass: "#d9b25f",
  ivory: "#f7efdc",
  red: "#c0272d",
  black: "#15110f",
};
const fills: Record<RouletteColor, string> = { green: "#0f8a57", red: palette.red, black: palette.black };

export function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  draw(el.getContext("2d")!);
  const map = new T.CanvasTexture(el);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

// Rautenteppich, kachelbar.
export function carpet() {
  const map = canvas(256, 256, (c) => {
    c.fillStyle = "#7a1f27";
    c.fillRect(0, 0, 256, 256);
    const diamond = (x: number, y: number, r: number, color: string) => {
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(x, y - r);
      c.lineTo(x + r, y);
      c.lineTo(x, y + r);
      c.lineTo(x - r, y);
      c.fill();
    };
    for (const [x, y] of [[128, 128], [0, 0], [256, 0], [0, 256], [256, 256]]) {
      diamond(x, y, 104, "#5e151d");
      diamond(x, y, 58, "#8f2a30");
      diamond(x, y, 20, "#d9a94f");
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

// Weicher runder Fleck als Schatten.
export function blob() {
  return canvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,.62)");
    g.addColorStop(0.55, "rgba(0,0,0,.34)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

// Lichthof um Lampen und Lichtfleck auf dem Teppich, additiv gezeichnet.
export function halo() {
  return canvas(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,226,160,.9)");
    g.addColorStop(0.3, "rgba(255,196,110,.34)");
    g.addColorStop(1, "rgba(255,170,80,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

// Drehscheibe von oben: innen die Fächer, außen der Zahlenkranz. Fach i liegt im Uhrzeigersinn bei i · 360° / 37.
export function rotorFace(inner: number, ring: number, outer: number) {
  const size = 2048;
  return canvas(size, size, (c) => {
    const px = size / 2 / outer;
    const step = (Math.PI * 2) / wheel.length;
    c.translate(size / 2, size / 2);
    wheel.forEach((n, i) => {
      const a = i * step;
      c.fillStyle = fills[colorOf(n)];
      c.beginPath();
      c.arc(0, 0, outer * px, a - step / 2, a + step / 2);
      c.arc(0, 0, inner * px, a + step / 2, a - step / 2, true);
      c.fill();
      c.save();
      c.rotate(a + Math.PI / 2);
      c.fillStyle = palette.ivory;
      c.font = "bold 82px Georgia, serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(String(n), 0, -((ring + outer) / 2) * px);
      c.restore();
    });
  });
}

// Filz mit aufgedruckten Feldern.
export function tableau() {
  const px = 2048 / board.w;
  return canvas(2048, Math.round(board.h * px), (c) => {
    c.fillStyle = palette.felt;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.lineWidth = 6;
    c.strokeStyle = palette.ivory;
    for (const spot of spots) {
      const r = rectOf(spot);
      const [x, y, w, h] = [r.x * px, r.y * px, r.w * px, r.h * px];
      const n = numberOf(spot);
      const color = n === undefined ? (spot === "red" || spot === "black" ? spot : undefined) : colorOf(n);
      if (color) {
        c.fillStyle = fills[color];
        c.fillRect(x, y, w, h);
      }
      c.strokeRect(x + 3, y + 3, w - 6, h - 6);
      c.fillStyle = palette.ivory;
      c.font = `bold ${n === undefined ? 74 : 96}px Georgia, serif`;
      c.fillText(n === undefined ? spotName(spot) : String(n), x + w / 2, y + h / 2 + 4, w - 28);
    }
  });
}
