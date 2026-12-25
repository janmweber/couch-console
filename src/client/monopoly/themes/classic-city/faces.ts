// classic-city: gemalte Feldseiten. Unten ist außen, oben liegt die Farbleiste an der Brettmitte.
import type { PublicEdition, PublicTile } from "../../../../shared/monopoly.ts";
import { cell, gap, tileDepth } from "../../layout.ts";
import { paletteOf, type TileExtra } from "../types.ts";

type Context = CanvasRenderingContext2D;
const family = "system-ui, sans-serif";
const icons: Partial<Record<PublicTile["type"], string>> = {
  tax: "💰",
  station: "🚉",
  utility: "💡",
  chest: "🎁",
  parking: "🌳",
  gotojail: "🚓",
};

// Text in höchstens zwei Zeilen; was zu breit ist, wird kleiner.
export function write(c: Context, text: string, x: number, y: number, width: number, size: number, weight = 800) {
  const font = (px: number) => (c.font = `${weight} ${px}px ${family}`);
  font(size);
  let lines = [text];
  if (c.measureText(text).width > width) {
    const parts = text.match(/[^\s-]+-?|\s+/g)?.filter((part) => part.trim()) ?? [text];
    let best = Infinity;
    for (let i = 1; i < parts.length; i++) {
      const pair = [parts.slice(0, i), parts.slice(i)].map((side) => side.join(" ").replaceAll("- ", "-"));
      const wide = Math.max(...pair.map((line) => c.measureText(line).width));
      if (wide < best) [best, lines] = [wide, pair];
    }
  }
  const widest = Math.max(...lines.map((line) => c.measureText(line).width));
  const px = Math.min(size, (size * width) / widest);
  font(px);
  c.textAlign = "center";
  c.textBaseline = "middle";
  lines.forEach((line, i) => c.fillText(line, x, y + (i - (lines.length - 1) / 2) * px * 1.1));
}

// Bild füllt das Rechteck, überstehende Ränder fallen weg.
export function cover(c: Context, image: CanvasImageSource, x: number, y: number, w: number, h: number) {
  const { naturalWidth, naturalHeight, width, height } = image as HTMLImageElement;
  const [iw, ih] = [naturalWidth || width, naturalHeight || height];
  const scale = Math.max(w / iw, h / ih);
  const [cw, ch] = [w / scale, h / scale];
  c.drawImage(image, (iw - cw) / 2, (ih - ch) / 2, cw, ch, x, y, w, h);
}

// Kleine Häuserzeile in der Gruppenfarbe
function skyline(c: Context, x: number, y: number, color: string, ink: string) {
  const houses = [
    [-96, 58, 62],
    [-34, 68, 104],
    [36, 60, 78],
  ];
  c.lineWidth = 5;
  c.lineJoin = "round";
  c.strokeStyle = ink;
  for (const [dx, w, h] of houses) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x + dx, y);
    c.lineTo(x + dx, y - h);
    c.lineTo(x + dx + w / 2, y - h - 30);
    c.lineTo(x + dx + w, y - h);
    c.lineTo(x + dx + w, y);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = "#fff6d8";
    for (let row = 0; row < Math.floor(h / 36); row++)
      for (const side of [0.28, 0.72]) c.fillRect(x + dx + w * side - 7, y - h + 8 + row * 32, 14, 18);
  }
}

function arrow(c: Context, x: number, y: number, size: number, color: string, ink: string) {
  c.beginPath();
  c.moveTo(x - size, y);
  c.lineTo(x - size * 0.35, y - size * 0.45);
  c.lineTo(x - size * 0.35, y - size * 0.18);
  c.lineTo(x + size, y - size * 0.18);
  c.lineTo(x + size, y + size * 0.18);
  c.lineTo(x - size * 0.35, y + size * 0.18);
  c.lineTo(x - size * 0.35, y + size * 0.45);
  c.closePath();
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 6;
  c.lineJoin = "round";
  c.strokeStyle = ink;
  c.stroke();
}

export function drawTile(canvas: HTMLCanvasElement, tile: PublicTile, edition: PublicEdition, extra: TileExtra) {
  const c = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  const { tile: paper, ink, accent } = paletteOf(edition);
  c.fillStyle = paper;
  c.fillRect(0, 0, w, h);

  const { image } = extra;
  // Zeichen in der Mitte
  const picture = (x: number, y: number, size: number) => {
    c.font = `${size * 0.8}px ${family}`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillStyle = ink;
    c.fillText(tile.icon ?? icons[tile.type] ?? "", x, y);
  };

  if (tile.type === "jail") {
    // Innen die Zelle, außen herum der Streifen für den Besuch
    const unit = w / (tileDepth - gap);
    const size = cell.size * unit;
    const middle = w / 2 + cell.u * unit;
    c.fillStyle = accent;
    c.fillRect(middle - size / 2, middle - size / 2, size, size);
    c.fillStyle = "#6d7687";
    if (image) cover(c, image, middle - size * 0.42, middle - size * 0.18, size * 0.84, size * 0.6);
    else c.fillRect(middle - size * 0.3, middle - size * 0.18, size * 0.6, size * 0.5);
    c.strokeStyle = ink;
    c.lineWidth = 9;
    for (let i = 0; !image && i < 5; i++) {
      const x = middle - size * 0.24 + i * size * 0.12;
      c.beginPath();
      c.moveTo(x, middle - size * 0.18);
      c.lineTo(x, middle + size * 0.32);
      c.stroke();
    }
    if (!image) c.strokeRect(middle - size * 0.3, middle - size * 0.18, size * 0.6, size * 0.5);
    c.fillStyle = "#2b2135";
    write(c, tile.name, middle, middle - size * 0.33, size * 0.9, 46);
    c.fillStyle = ink;
    write(c, edition.labels.visit, middle, h - (h - middle - size / 2) / 2, size * 0.95, 44);
  } else if (w === h && image) {
    // Eckfeld mit eigenem Bild: Name und Betrag stehen auf einem Band darunter
    const band = h * 0.24;
    cover(c, image, 0, 0, w, h - band);
    c.fillStyle = ink;
    write(c, extra.price ? `${tile.name} · +${extra.price}` : tile.name, w / 2, h - band / 2, w * 0.9, 58);
  } else if (tile.type === "go") {
    c.fillStyle = "#d9f0c9";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#2b2135";
    write(c, tile.name.toLocaleUpperCase("de"), w / 2, h * 0.32, w * 0.8, 170, 900);
    if (extra.price) write(c, "+" + extra.price, w / 2, h * 0.56, w * 0.8, 56);
    arrow(c, w / 2, h * 0.8, w * 0.36, "#e0473a", "#2b2135");
  } else if (w === h) {
    picture(w / 2, h * 0.42, w * 0.56);
    c.fillStyle = ink;
    write(c, tile.name, w / 2, h * 0.84, w * 0.88, 60);
  } else {
    let top = 0;
    if (extra.group) {
      top = h * 0.2;
      c.fillStyle = extra.group.color;
      c.fillRect(0, 0, w, top);
      c.fillStyle = ink;
      c.fillRect(0, top - 3, w, 6);
    }
    c.fillStyle = ink;
    write(c, tile.short, w / 2, top + 58, w * 0.9, 50);
    if (image) {
      // Bildfläche zwischen Name und Preis
      const from = top + 116;
      cover(c, image, 14, from, w - 28, (extra.price ? h * 0.83 : h - 14) - from);
    } else if (tile.type === "chance") {
      c.fillStyle = accent;
      c.font = `900 ${h * 0.44}px ${family}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("?", w / 2, h * 0.6);
      c.lineWidth = 7;
      c.strokeStyle = ink;
      c.strokeText("?", w / 2, h * 0.6);
    } else if (extra.group && !tile.icon) skyline(c, w / 2, h * 0.79, extra.group.color, ink);
    else picture(w / 2, h * (extra.group ? 0.6 : 0.5), w * 0.62);
    if (extra.price) {
      c.fillStyle = ink;
      write(c, extra.price, w / 2, h * 0.9, w * 0.86, 48);
    }
  }
  c.strokeStyle = ink;
  c.globalAlpha = 0.35;
  c.lineWidth = 6;
  c.strokeRect(3, 3, w - 6, h - 6);
  c.globalAlpha = 1;
}
