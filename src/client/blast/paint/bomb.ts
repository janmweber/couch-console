import { bomb, chance, type Point } from "../motion.ts";
import { disc, ink, oval, type C } from "./craft.ts";

export type Mood = "grin" | "tense" | "sulk";

// Die Bombe: Körper mit Lunte, Augen folgen `look`. `heat` 0–1 lässt sie glühen und schwellen.
export function drawBomb(c: C, { mood, look, heat, size, shake, time, blink = 0 }: { mood: Mood; look: Point; heat: number; size: number; shake: number; time: number; blink?: number }) {
  if (size <= 0) return;
  const { r } = bomb;
  c.save();
  c.translate(bomb.x + shake, bomb.y);
  c.scale(size, size);
  c.lineJoin = c.lineCap = "round";
  // Lunte
  c.strokeStyle = ink;
  c.lineWidth = 17;
  const fuse = new Path2D(`M26 ${-r - 14}C34 ${-r - 52} 74 ${-r - 58} 84 ${-r - 26}`);
  c.stroke(fuse);
  c.strokeStyle = "#e2c08c";
  c.lineWidth = 9;
  c.stroke(fuse);
  const flicker = 1 + 0.12 * Math.sin(time / 70) + 0.08 * Math.sin(time / 41);
  const glow = c.createRadialGradient(84, -r - 26, 0, 84, -r - 26, 34 * flicker);
  glow.addColorStop(0, "#fff7c8");
  glow.addColorStop(0.3, "#ffc23f");
  glow.addColorStop(1, "#ff5a1f00");
  disc(c, 84, -r - 26, 34 * flicker, glow);
  // Funken an der Lunte, je Funke eine eigene Bahn im Kreislauf
  if (time)
    for (let i = 0; i < 5; i++) {
      const age = (time / 620 + i / 5) % 1;
      const turn = chance(i + Math.floor(time / 620 + i / 5) * 7, 1) * 2 * Math.PI;
      disc(c, 84 + Math.cos(turn) * 46 * age, -r - 26 + Math.sin(turn) * 38 * age + 26 * age * age, 4 * (1 - age), "#ffe07a");
    }
  // Stutzen
  c.save();
  c.rotate(0.2);
  c.fillStyle = "#6a6488";
  c.strokeStyle = ink;
  c.lineWidth = 6;
  c.beginPath();
  c.roundRect(-30, -r - 16, 60, 32, 7);
  c.fill();
  c.stroke();
  c.restore();
  // Körper
  const body = c.createRadialGradient(-44, -52, 8, 0, 0, r);
  body.addColorStop(0, "#7d78ad");
  body.addColorStop(0.35, "#3d3768");
  body.addColorStop(1, "#1c1638");
  disc(c, 0, 0, r, body);
  if (heat > 0) {
    c.globalAlpha = 0.75 * heat;
    const red = c.createRadialGradient(0, 20, 10, 0, 0, r);
    red.addColorStop(0, "#ff7a3a");
    red.addColorStop(1, "#d2152f");
    disc(c, 0, 0, r, red);
    c.globalAlpha = 1;
  }
  c.strokeStyle = ink;
  c.lineWidth = 7;
  c.beginPath();
  c.arc(0, 0, r, 0, 2 * Math.PI);
  c.stroke();
  c.save();
  c.rotate(-0.7);
  oval(c, 0, -r * 0.74, 34, 11, "#ffffff70");
  c.restore();
  // Augen
  const dx = look.x - bomb.x,
    dy = look.y - bomb.y;
  const far = Math.max(1, Math.hypot(dx, dy));
  const wide = mood === "tense" ? 1.14 : 1 - 0.92 * blink;
  for (const side of [-1, 1]) {
    c.fillStyle = "#fffdf4";
    c.lineWidth = 5;
    c.beginPath();
    c.ellipse(side * 40, -22, 25, 30 * wide, 0, 0, 2 * Math.PI);
    c.fill();
    c.stroke();
    if (blink < 0.5) {
      disc(c, side * 40 + (dx / far) * 10, -22 + (dy / far) * 13, mood === "tense" ? 8 : 11, ink);
      disc(c, side * 40 + (dx / far) * 10 - 3, -26 + (dy / far) * 13, 3.5, "#fff");
    }
    // Brauen: innen tief heißt gemein, innen hoch heißt beleidigt
    const inner = mood === "sulk" ? -66 : -44,
      outer = mood === "sulk" ? -52 : -66;
    c.lineWidth = 11;
    c.beginPath();
    c.moveTo(side * 16, inner);
    c.lineTo(side * 66, outer);
    c.stroke();
  }
  // Mund
  c.lineWidth = 5;
  c.beginPath();
  if (mood === "sulk") {
    c.moveTo(-34, 62);
    c.quadraticCurveTo(0, 34, 34, 62);
    c.lineWidth = 9;
    c.stroke();
  } else {
    if (mood === "grin") {
      c.moveTo(-62, 24);
      c.quadraticCurveTo(0, 50, 62, 24);
      c.quadraticCurveTo(48, 88, 0, 88);
      c.quadraticCurveTo(-48, 88, -62, 24);
    } else c.roundRect(-50, 32, 100, 38, 12);
    c.fillStyle = "#fffdf4";
    c.fill();
    c.stroke();
    c.save();
    c.clip();
    c.lineWidth = 4;
    c.beginPath();
    for (let x = -40; x <= 40; x += 20) {
      c.moveTo(x, 20);
      c.lineTo(x * 0.9, 92);
    }
    c.moveTo(-64, mood === "grin" ? 56 : 51);
    c.quadraticCurveTo(0, mood === "grin" ? 74 : 51, 64, mood === "grin" ? 56 : 51);
    c.stroke();
    c.restore();
  }
  c.restore();
}
