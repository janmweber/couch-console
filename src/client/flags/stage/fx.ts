// Shy Guy Says: Effekte über der Kulisse. Alles folgt aus Alter und Impuls, ohne Gedächtnis. Bei weniger Bewegung
// ruft die Bühne nur `dusk` auf (Spec 3.4).
import { glow, ink, paper, stageH, stroke, type C } from "../../pinpoint/stage/craft.ts";
import { confetti, emit, puff, spray } from "../../pinpoint/stage/fx.ts";
import { discY, dropMs, floorY, headY, hostX } from "../motion.ts";
import { bulbs } from "./backdrop.ts";

// Takt-Impuls: Scheibe und Lichterkette leuchten mit den Ticks auf. k: 0 bis 1.
export function beatGlow(c: C, k: number, left: number, right: number) {
  if (k < 0.02) return;
  glow(c, hostX, discY, 340, "#fff0b8", 0.4 * k);
  c.beginPath();
  c.arc(hostX, discY, 266 + 8 * k, 0, 7);
  c.lineWidth = 9 * k;
  c.strokeStyle = "#ffe9a8";
  c.stroke();
  for (const { x, y } of bulbs(left, right)) glow(c, x, y, 44, "#ffe08a", 0.8 * k);
}

// Stechen: Der Platz wird dunkel, nur der Ansager steht im Licht. k: 0 bis 1.
export function dusk(c: C, k: number, left: number, right: number, top: number, bottom: number) {
  if (k < 0.02) return;
  c.fillStyle = `rgb(16 9 46 / ${(0.5 * k).toFixed(3)})`;
  c.fillRect(left, Math.min(0, top), right - left, Math.max(stageH, bottom) - Math.min(0, top));
  glow(c, hostX, discY, 400, "#ffe9a8", 0.75 * k);
}

// Rudernde Arme hinter dem fallenden Kopf, dazu Schweiß und Staub.
export function flail(c: C, x: number, half: number, color: string, age: number, { y, alpha }: { y: number; alpha: number }, seed: number) {
  if (age < 0 || age >= dropMs) return;
  for (const dir of [-1, 1]) puff(c, x + dir * half * 0.6, floorY + 12, age, 420, 36);
  spray(c, { x, y: headY + y - 34, age, seed, tints: ["#bfe9ff", paper], n: 9, life: 620, spread: 1.3, speed: 260, size: 5 });
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, headY + y);
  for (const dir of [-1, 1]) {
    const a = 1.15 * Math.sin(age / 36 + dir) - 0.35;
    const from = [dir * 28, 16] as const;
    const hand = [dir * (28 + 50 * Math.cos(a)), 16 + 50 * Math.sin(a)] as const;
    stroke(c, [from, hand], ink, 17);
    stroke(c, [from, hand], color, 10);
    c.beginPath();
    c.arc(hand[0], hand[1], 10, 0, 7);
    c.fillStyle = paper;
    c.fill();
    c.lineWidth = 3.5;
    c.strokeStyle = ink;
    c.stroke();
  }
  c.restore();
}

// Konfetti über den Rundensiegern. age: ms seit der Entscheidung.
export function cheer(c: C, x: number, age: number, seed: number) {
  emit(age, { from: 300, to: 1_200, every: 300, life: 1_500 }, (since, k) => confetti(c, x, floorY - 110, since, seed * 7 + k));
}
