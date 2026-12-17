import * as T from "three";
import type { DeckRank, Suit } from "../../../shared/tavern/deck.ts";
import { rankLetters, rankNames, suitSymbols } from "../../../shared/tavern/text.ts";
import { cardColors, suitColor } from "../Cards.tsx";

// Alle Texturen entstehen zur Laufzeit auf Canvas – keine Bilddateien.
function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Kleiner Seed-Zufall, damit die Maserung bei jedem Laden gleich aussieht.
function rand(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export function tableWood() {
  return canvasTexture(1024, 1024, (c) => {
    const r = rand(7);
    const g = c.createRadialGradient(512, 512, 40, 512, 512, 520);
    g.addColorStop(0, "#6b4425");
    g.addColorStop(0.7, "#5a361c");
    g.addColorStop(1, "#3a2210");
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 1024);
    // Bretter mit Maserung
    for (let x = 0; x < 1024; x += 128) {
      c.fillStyle = "rgba(0,0,0," + (0.08 + r() * 0.1) + ")";
      c.fillRect(x, 0, 3, 1024);
      for (let i = 0; i < 26; i++) {
        c.strokeStyle = "rgba(" + (r() > 0.5 ? "30,15,5" : "140,95,55") + "," + (0.12 + r() * 0.18) + ")";
        c.lineWidth = 1 + r() * 2.5;
        c.beginPath();
        const y0 = r() * 1024;
        c.moveTo(x + 4 + r() * 120, y0);
        for (let y = y0; y < y0 + 400; y += 40) c.lineTo(x + 4 + r() * 120, y);
        c.stroke();
      }
    }
    // Kerben
    for (let i = 0; i < 40; i++) {
      c.strokeStyle = "rgba(20,10,4," + (0.3 + r() * 0.4) + ")";
      c.lineWidth = 1 + r() * 2;
      const x = 120 + r() * 784,
        y = 120 + r() * 784,
        a = r() * Math.PI;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * (10 + r() * 50), y + Math.sin(a) * (10 + r() * 50));
      c.stroke();
    }
    // Glasränder und Brandflecke
    for (let i = 0; i < 7; i++) {
      c.strokeStyle = "rgba(25,12,4,0.35)";
      c.lineWidth = 3 + r() * 4;
      c.beginPath();
      c.arc(150 + r() * 724, 150 + r() * 724, 26 + r() * 18, 0, Math.PI * (1.4 + r() * 0.6));
      c.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const x = 200 + r() * 624,
        y = 200 + r() * 624;
      const b = c.createRadialGradient(x, y, 2, x, y, 30);
      b.addColorStop(0, "rgba(10,4,0,0.8)");
      b.addColorStop(1, "rgba(10,4,0,0)");
      c.fillStyle = b;
      c.fillRect(x - 30, y - 30, 60, 60);
    }
    // Abgegriffener Rand
    const e = c.createRadialGradient(512, 512, 430, 512, 512, 512);
    e.addColorStop(0, "rgba(0,0,0,0)");
    e.addColorStop(1, "rgba(0,0,0,0.55)");
    c.fillStyle = e;
    c.fillRect(0, 0, 1024, 1024);
  });
}

export function floorPlanks() {
  const t = canvasTexture(512, 512, (c) => {
    const r = rand(3);
    c.fillStyle = "#24160d";
    c.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      c.fillStyle = "rgba(" + (40 + r() * 20) + "," + (24 + r() * 10) + ",12,1)";
      c.fillRect(0, y + 2, 512, 60);
      c.fillStyle = "#0c0704";
      c.fillRect(0, y, 512, 3);
      c.fillRect(r() * 512, y, 3, 64);
      for (let i = 0; i < 8; i++) {
        c.fillStyle = "rgba(0,0,0,0.12)";
        c.fillRect(0, y + 4 + r() * 56, 512, 1);
      }
    }
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(8, 8);
  return t;
}

export function cardBack() {
  return canvasTexture(256, 360, (c) => {
    c.fillStyle = "#2a0c0e";
    c.fillRect(0, 0, 256, 360);
    c.fillStyle = "#5b1518";
    c.fillRect(16, 16, 224, 328);
    c.strokeStyle = "rgba(200,150,63,0.55)";
    c.lineWidth = 2;
    for (let i = -400; i < 400; i += 22) {
      c.beginPath();
      c.moveTo(16 + i, 16);
      c.lineTo(16 + i + 328, 344);
      c.moveTo(240 - i, 16);
      c.lineTo(240 - i - 328, 344);
      c.stroke();
    }
    c.strokeStyle = "#c8963f";
    c.lineWidth = 6;
    c.strokeRect(10, 10, 236, 340);
    c.fillStyle = "#2a0c0e";
    c.beginPath();
    c.arc(128, 180, 40, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = "#c8963f";
    c.font = "bold 54px Georgia";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("★", 128, 183);
  });
}

// Echtes Deck: Wert und Farbsymbol in zwei Ecken, großes Symbol in der Mitte – Spelunken-Papier wie Klassisch.
function suitFront(rank: DeckRank, suit: Suit) {
  return canvasTexture(256, 360, (c) => {
    const color = suitColor(suit);
    const letter = rankLetters[rank];
    const sym = suitSymbols[suit];
    c.fillStyle = "#f4ead2";
    c.fillRect(0, 0, 256, 360);
    c.strokeStyle = color;
    c.lineWidth = 4;
    c.strokeRect(14, 14, 228, 332);
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const corner = () => {
      c.font = "900 " + (letter.length > 1 ? 38 : 44) + "px Georgia";
      c.fillText(letter, 40, 46);
      c.font = "900 38px Georgia";
      c.fillText(sym, 40, 88);
    };
    corner();
    c.save();
    c.translate(256, 360);
    c.rotate(Math.PI);
    corner();
    c.restore();
    c.font = "900 " + (letter.length > 1 ? 104 : 120) + "px Georgia";
    c.fillText(letter, 132, 150);
    c.font = "900 100px Georgia";
    c.fillText(sym, 132, 252);
  });
}

export function cardFront(rank: DeckRank, suit?: Suit | null) {
  if (suit) return suitFront(rank, suit);
  return canvasTexture(256, 360, (c) => {
    const color = cardColors[rank];
    c.fillStyle = "#f4ead2";
    c.fillRect(0, 0, 256, 360);
    c.strokeStyle = color;
    c.lineWidth = 4;
    c.strokeRect(14, 14, 228, 332);
    c.fillStyle = color;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 170px Georgia";
    c.fillText(rankLetters[rank], 128, 168);
    c.font = "900 42px Georgia";
    c.fillText(rankLetters[rank], 38, 44);
    c.fillStyle = "#3b2a1a";
    c.font = "700 30px system-ui";
    c.fillText(rankNames[rank].toUpperCase(), 128, 300);
  });
}

export function glow(inner: string, outer: string) {
  return canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

// Senkrechter Verlauf für den sichtbaren Lichtkegel.
export function beam() {
  return canvasTexture(16, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "rgba(255,190,110,0.55)");
    g.addColorStop(1, "rgba(255,190,110,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 16, 256);
  });
}
// Würfelseite: cremefarben mit Augen, die Eins rot – wie das SVG am Handy.
const pips: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};
export function dieFace(value: number) {
  return canvasTexture(128, 128, (c) => {
    c.fillStyle = "#f3ead8";
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "#c9b994";
    c.lineWidth = 6;
    c.strokeRect(3, 3, 122, 122);
    c.fillStyle = value === 1 ? "#b8322a" : "#231c16";
    for (const [x, y] of pips[value]) {
      c.beginPath();
      c.arc((x / 100) * 128, (y / 100) * 128, value === 1 ? 17 : 12, 0, Math.PI * 2);
      c.fill();
    }
  });
}

// Etikett der Giftflasche: Totenkopf auf altem Papier.
export function poisonLabel() {
  return canvasTexture(64, 64, (c) => {
    c.fillStyle = "#efe2c0";
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#2b1d12";
    c.beginPath();
    c.arc(32, 26, 13, 0, Math.PI * 2);
    c.fill();
    c.fillRect(25, 34, 14, 9);
    c.fillStyle = "#efe2c0";
    c.beginPath();
    c.arc(27, 25, 4, 0, Math.PI * 2);
    c.arc(37, 25, 4, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#2b1d12";
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(14, 46);
    c.lineTo(50, 58);
    c.moveTo(50, 46);
    c.lineTo(14, 58);
    c.stroke();
  });
}
