import * as T from "three";
import { texture } from "../../hunt/models.ts";

// Kleiner deterministischer Zufall, damit die Wand bei jedem Laden gleich aussieht.
function noise(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

// Betonwand: Schalungsfugen, Flecken, Schablonenschrift.
export function concrete() {
  const t = texture(512, (c) => {
    const r = noise(7);
    c.fillStyle = "#3a3f46";
    c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      const g = 50 + Math.floor(r() * 30);
      c.fillStyle = `rgba(${g},${g + 4},${g + 10},${0.15 + r() * 0.25})`;
      c.fillRect(r() * 512, r() * 512, 2 + r() * 5, 2 + r() * 5);
    }
    for (let i = 0; i < 9; i++) {
      const grad = c.createRadialGradient(r() * 512, r() * 512, 4, r() * 512, r() * 512, 60 + r() * 90);
      grad.addColorStop(0, "rgba(20,22,26,0.35)");
      grad.addColorStop(1, "rgba(20,22,26,0)");
      c.fillStyle = grad;
      c.fillRect(0, 0, 512, 512);
    }
    c.strokeStyle = "rgba(15,17,20,0.75)";
    c.lineWidth = 3;
    for (const y of [0, 256]) c.strokeRect(0, y, 512, 256);
    c.fillStyle = "rgba(15,17,20,0.6)";
    for (const [x, y] of [
      [40, 40],
      [472, 40],
      [40, 216],
      [472, 216],
      [40, 296],
      [472, 296],
      [40, 472],
      [472, 472],
    ]) {
      c.beginPath();
      c.arc(x, y, 6, 0, Math.PI * 2);
      c.fill();
    }
    c.font = "bold 92px monospace";
    c.fillStyle = "rgba(214,170,58,0.55)";
    c.fillText("B-7", 300, 160);
    c.fillStyle = "rgba(214,170,58,0.35)";
    c.fillRect(296, 176, 190, 12);
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}

// Weicher Kontaktschatten statt Shadow-Maps.
export function softShadow() {
  return texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,0.75)");
    g.addColorStop(0.6, "rgba(0,0,0,0.35)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

// Holzmaserung der Werkbank.
export function benchWood() {
  return texture(256, (c) => {
    const r = noise(11);
    c.fillStyle = "#6b4a2e";
    c.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 2) {
      c.fillStyle = `rgba(40,24,12,${0.05 + r() * 0.12})`;
      c.fillRect(0, y + Math.sin(y * 0.2) * 2, 256, 1 + r() * 2);
    }
    for (let i = 0; i < 14; i++) {
      c.fillStyle = `rgba(25,15,8,${0.2 + r() * 0.2})`;
      c.fillRect(r() * 256, r() * 256, 10 + r() * 50, 1.5);
    }
    c.strokeStyle = "rgba(20,12,6,0.6)";
    c.lineWidth = 2;
    for (const x of [64, 128, 192]) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, 256);
      c.stroke();
    }
  });
}
