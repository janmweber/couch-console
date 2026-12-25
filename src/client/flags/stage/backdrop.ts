import { glow, shade, stageH, type C } from "../../pinpoint/stage/craft.ts";
import { discY, hostX, hostY } from "../motion.ts";

const line = (x: number) => 84 + 30 * Math.abs(Math.sin((x - hostX) / 122));

// Birnen der Lichterkette, über dem Ansager bleibt sie frei.
export function bulbs(left: number, right: number) {
  const spots: { x: number; y: number }[] = [];
  for (let i = -30; i <= 30; i++) {
    const x = hostX + i * 64;
    if (x > left - 20 && x < right + 20 && Math.abs(x - hostX) >= 270) spots.push({ x, y: line(x) + 9 });
  }
  return spots;
}

// Kulisse: Festplatz am Abend mit Lichterkette, heller Scheibe und Podest. Unbewegt, deshalb nur einmal gemalt.
export function paintBackdrop(c: C, left: number, right: number, top: number, bottom: number) {
  c.fillStyle = shade(c, 0, stageH, ["#12384a", "#1f6a6c", "#5fae8c"]);
  c.fillRect(left, top, right - left, bottom - top);
  // Strahlen hinter dem Ansager
  c.fillStyle = "#ffffff0d";
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * 2 * Math.PI;
    c.beginPath();
    c.moveTo(hostX, 230);
    c.lineTo(hostX + Math.cos(a) * 1600, 230 + Math.sin(a) * 1600);
    c.lineTo(hostX + Math.cos(a + 0.17) * 1600, 230 + Math.sin(a + 0.17) * 1600);
    c.fill();
  }
  glow(c, hostX, discY, 460, "#fff0b8", 0.5);
  c.beginPath();
  c.arc(hostX, discY, 262, 0, 7);
  c.fillStyle = shade(c, 0, 480, ["#fff6d8", "#f7dca0"]);
  c.fill();
  // Boden
  c.beginPath();
  c.ellipse(hostX, 800, 1500, 372, 0, 0, 7);
  c.fillStyle = shade(c, 428, stageH, ["#3f8f5f", "#1d5a48"]);
  c.fill();
  // Podest
  c.beginPath();
  c.roundRect(hostX - 176, hostY - 2, 352, 30, 10);
  c.fillStyle = shade(c, hostY, hostY + 30, ["#ffce4a", "#c98a1f"]);
  c.fill();
  c.beginPath();
  c.ellipse(hostX, hostY, 176, 20, 0, 0, 7);
  c.fillStyle = "#ffe4a0";
  c.fill();
  // Lichterkette
  c.beginPath();
  for (let x = left; x <= right + 8; x += 8) c.lineTo(x, line(x));
  c.lineWidth = 3;
  c.strokeStyle = "#0b2733";
  c.stroke();
  for (const { x, y } of bulbs(left, right)) {
    glow(c, x, y, 26, "#ffd98a", 0.55);
    c.beginPath();
    c.arc(x, y, 7, 0, 7);
    c.fillStyle = "#fff2c4";
    c.fill();
  }
}
