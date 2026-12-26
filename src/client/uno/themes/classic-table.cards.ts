// classic-table: Vorderseite und Rücken der Karten, nur Canvas 2D. Handy, HUD und 3D-Tisch zeichnen damit gleich.
// Eigene Gestaltung mit Kreis in der Mitte und Farbsymbol in den Ecken, damit niemand die Farbe erraten muss.
import { colorIds, effect, type PublicEdition } from "../../../shared/uno.ts";
import { paletteOf, type CardFace } from "./types.ts";

const cream = "#fffaf0";
const dark = "#241b3a";
const font = (size: number) => `900 ${size}px system-ui, "Segoe UI", sans-serif`;

// Maße in 200 × 300, das Canvas darf jede Größe haben.
function begin(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d")!;
  c.setTransform(canvas.width / 200, 0, 0, canvas.height / 300, 0, 0);
  c.clearRect(0, 0, 200, 300);
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.lineJoin = c.lineCap = "round";
  return c;
}
function panel(c: CanvasRenderingContext2D, inset: number, radius: number, fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(inset, inset, 200 - 2 * inset, 300 - 2 * inset, radius);
  c.fill();
}
function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, room: number, fill: string, edge?: string) {
  c.font = font(size);
  const wide = c.measureText(text).width;
  if (wide > room) c.font = font((size * room) / wide);
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = size * 0.16;
    c.strokeText(text, x, y);
  }
  c.fillStyle = fill;
  c.fillText(text, x, y);
}

type Icon = "skip" | "reverse" | "swap" | "rotate" | "discard" | "wild";
function iconOf({ def }: CardFace): Icon {
  if (effect(def, "skip")) return "skip";
  if (effect(def, "reverse")) return "reverse";
  if (effect(def, "swapHand")) return "swap";
  if (effect(def, "rotateHands")) return "rotate";
  if (effect(def, "discardColor")) return "discard";
  return "wild";
}

function arrow(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, size: number) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.moveTo(x2 + size * Math.cos(a + 2.4), y2 + size * Math.sin(a + 2.4));
  c.lineTo(x2, y2);
  c.lineTo(x2 + size * Math.cos(a - 2.4), y2 + size * Math.sin(a - 2.4));
  c.stroke();
}

// Zeichen mit Radius r um (x, y)
function drawIcon(c: CanvasRenderingContext2D, icon: Icon, x: number, y: number, r: number, color: string, edition: PublicEdition) {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color;
  c.lineWidth = r * 0.24;
  if (icon === "wild") quarters(c, 0, 0, r, edition);
  else if (icon === "skip") {
    c.beginPath();
    c.arc(0, 0, r * 0.82, 0, 2 * Math.PI);
    c.moveTo(-r * 0.56, r * 0.56);
    c.lineTo(r * 0.56, -r * 0.56);
    c.stroke();
  } else if (icon === "discard") {
    for (const s of [-1, 0, 1]) arrow(c, s * r * 0.6, -r * 0.6, s * r * 0.6, r * 0.6, r * 0.32);
  } else if (icon === "rotate") {
    for (const s of [0, Math.PI]) {
      c.rotate(s);
      c.beginPath();
      c.arc(0, 0, r * 0.74, 0.3, Math.PI - 0.5);
      c.stroke();
      arrow(c, -r * 0.6, r * 0.45, -r * 0.76, r * 0.12, r * 0.34);
    }
  } else {
    // Zwei Pfeile gegeneinander, beim Handtausch waagerecht
    c.rotate(icon === "reverse" ? -Math.PI / 4 : 0);
    arrow(c, -r * 0.75, -r * 0.34, r * 0.75, -r * 0.34, r * 0.42);
    arrow(c, r * 0.75, r * 0.34, -r * 0.75, r * 0.34, r * 0.42);
  }
  c.restore();
}

function quarters(c: CanvasRenderingContext2D, x: number, y: number, r: number, { colors }: PublicEdition) {
  colorIds.forEach((id, i) => {
    c.fillStyle = colors[id].hex;
    c.beginPath();
    c.moveTo(x, y);
    c.arc(x, y, r, ((i - 1) * Math.PI) / 2, (i * Math.PI) / 2);
    c.fill();
  });
}

// Eigenes Bild im hellen Kreis, vollständig zu sehen
function motif(c: CanvasRenderingContext2D, image: HTMLCanvasElement) {
  const scale = 136 / Math.max(image.width, image.height);
  const [w, h] = [image.width * scale, image.height * scale];
  c.save();
  c.beginPath();
  c.arc(100, 150, 68, 0, 2 * Math.PI);
  c.clip();
  c.drawImage(image, 100 - w / 2, 150 - h / 2, w, h);
  c.restore();
}

export function renderCardFace(canvas: HTMLCanvasElement, card: CardFace, edition: PublicEdition) {
  const { def, color } = card;
  const c = begin(canvas);
  const wild = def.color === "wild";
  const hue = color && edition.colors[color].hex;
  panel(c, 0, 22, cream);
  panel(c, 9, 15, wild ? dark : (hue ?? dark));

  // Helles Band quer über die Karte
  c.save();
  c.beginPath();
  c.roundRect(9, 9, 182, 282, 15);
  c.clip();
  c.fillStyle = "#ffffff1f";
  c.beginPath();
  c.moveTo(9, 205);
  c.lineTo(191, 45);
  c.lineTo(191, 125);
  c.lineTo(9, 285);
  c.fill();
  c.restore();
  // Bei wild zeigt ein breiter Rahmen die gewählte Farbe.
  if (wild && hue) {
    c.strokeStyle = hue;
    c.lineWidth = 16;
    c.beginPath();
    c.roundRect(17, 17, 166, 266, 11);
    c.stroke();
  }

  const center = wild ? dark : (hue ?? dark);
  if (wild) {
    quarters(c, 100, 150, 66, edition);
    c.strokeStyle = cream;
    c.lineWidth = 7;
    c.beginPath();
    c.arc(100, 150, 66, 0, 2 * Math.PI);
    c.stroke();
  } else {
    c.fillStyle = cream;
    c.beginPath();
    c.arc(100, 150, 68, 0, 2 * Math.PI);
    c.fill();
  }
  const icon = iconOf(card);
  const own = !wild && card.image;
  if (own) motif(c, own);
  else if (def.symbol) label(c, def.symbol, 100, 156, wild ? 84 : 108, 112, wild ? cream : center, wild ? dark : undefined);
  else if (icon !== "wild") drawIcon(c, icon, 100, 150, 46, wild ? cream : center, edition);
  // 6 und 9 bekommen einen Strich, weil Karten am Tisch verdreht liegen.
  if (!own && (def.symbol === "6" || def.symbol === "9")) {
    c.fillStyle = center;
    c.fillRect(72, 200, 56, 7);
  }

  // Ecken: Wert und Farbsymbol, oben links und gedreht unten rechts
  for (const turn of [0, Math.PI]) {
    c.save();
    c.translate(100, 150);
    c.rotate(turn);
    c.translate(-100, -150);
    if (def.symbol) label(c, def.symbol, 41, 42, 44, 48, cream, dark);
    else drawIcon(c, icon, 41, 42, 19, cream, edition);
    if (color) label(c, edition.colors[color].symbol, 160, 42, 32, 34, cream, dark);
    c.restore();
  }
}

export function renderCardBack(canvas: HTMLCanvasElement, edition: PublicEdition) {
  const { cardBack, accent } = paletteOf(edition);
  const c = begin(canvas);
  panel(c, 0, 22, cream);
  panel(c, 9, 15, cardBack);
  c.save();
  c.beginPath();
  c.roundRect(9, 9, 182, 282, 15);
  c.clip();
  c.strokeStyle = "#ffffff1c";
  c.lineWidth = 6;
  for (let i = -300; i < 300; i += 26) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i + 300, 300);
    c.moveTo(i + 300, 0);
    c.lineTo(i, 300);
    c.stroke();
  }
  c.restore();
  // Vier kleine Karten im Kreis
  colorIds.forEach((id, i) => {
    c.save();
    c.translate(100, 150);
    c.rotate((i * Math.PI) / 2 + Math.PI / 4);
    c.fillStyle = edition.colors[id].hex;
    c.strokeStyle = cream;
    c.lineWidth = 5;
    c.beginPath();
    c.roundRect(-19, -70, 38, 54, 8);
    c.fill();
    c.stroke();
    c.restore();
  });
  c.fillStyle = accent;
  c.beginPath();
  c.arc(100, 150, 15, 0, 2 * Math.PI);
  c.fill();
}
