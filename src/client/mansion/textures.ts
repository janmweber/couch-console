// Spukvilla: prozedurale CanvasTextures (keine externen Assets). Nur am TV geladen.
import * as T from "three";
import { texture } from "../hunt/models.ts";

// Fischgrät-Parkett: Dielen im 45°-Versatz, leicht unterschiedlich getönt.
export function parquet(base = "#5b3b26") {
  const t = texture(256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    const tones = ["#6b4630", "#563621", "#62402a", "#4e301d", "#704b33"];
    const w = 16,
      l = 64;
    let n = 0;
    for (let y = -l; y < 256 + l; y += w)
      for (let x = -l; x < 256 + l; x += 2 * w) {
        for (const flip of [0, 1]) {
          c.save();
          c.translate(x + flip * w, y);
          c.rotate(flip ? -Math.PI / 4 : Math.PI / 4);
          c.fillStyle = tones[n++ % tones.length];
          c.fillRect(0, 0, l * 0.7, w * 0.62);
          c.strokeStyle = "rgba(20,10,4,0.55)";
          c.lineWidth = 1.2;
          c.strokeRect(0, 0, l * 0.7, w * 0.62);
          c.restore();
        }
      }
    c.fillStyle = "rgba(0,0,0,0.12)";
    for (let i = 0; i < 400; i++) c.fillRect((i * 97) % 256, (i * 53) % 256, 1, 3);
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Schachbrett-Marmor mit feinen Adern.
export function marble(a = "#cfc8d6", b = "#2c2638") {
  const t = texture(256, (c) => {
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < 2; x++) {
        c.fillStyle = (x + y) % 2 ? b : a;
        c.fillRect(x * 128, y * 128, 128, 128);
      }
    c.lineWidth = 1;
    for (let i = 0; i < 18; i++) {
      c.strokeStyle = i % 2 ? "rgba(255,255,255,0.18)" : "rgba(40,30,60,0.22)";
      c.beginPath();
      let x = (i * 61) % 256,
        y = (i * 37) % 256;
      c.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += 18 + ((i * s) % 13);
        y += ((s * 7 + i * 3) % 21) - 10;
        c.lineTo(x % 256, y % 256);
      }
      c.stroke();
    }
    c.strokeStyle = "rgba(10,8,20,0.5)";
    c.lineWidth = 2;
    c.strokeRect(0, 0, 128, 128);
    c.strokeRect(128, 128, 128, 128);
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Ornamentaler Teppich: Bordüre, Rauten und Mittelmedaillon in einer gedeckten Grundfarbe.
export function carpet(color: string) {
  return texture(256, (c) => {
    const base = new T.Color(color);
    const light = base.clone().lerp(new T.Color("#e8c98a"), 0.45).getStyle();
    const dark = base.clone().multiplyScalar(0.55).getStyle();
    c.fillStyle = color;
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = light;
    c.lineWidth = 6;
    c.strokeRect(10, 10, 236, 236);
    c.lineWidth = 2;
    c.strokeRect(24, 24, 208, 208);
    c.fillStyle = dark;
    for (let i = 0; i < 8; i++) {
      c.save();
      c.translate(128, 128);
      c.rotate((i * Math.PI) / 4);
      c.beginPath();
      c.ellipse(0, -52, 12, 34, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    c.fillStyle = light;
    c.beginPath();
    c.arc(128, 128, 18, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = light;
    for (let x = 36; x < 230; x += 22) {
      c.beginPath();
      c.moveTo(x, 17);
      c.lineTo(x + 7, 10);
      c.lineTo(x + 14, 17);
      c.stroke();
      c.beginPath();
      c.moveTo(x, 239);
      c.lineTo(x + 7, 246);
      c.lineTo(x + 14, 239);
      c.stroke();
    }
  });
}

// Mondfenster: Sprossenfenster mit kaltem Verlauf.
export function windowPane() {
  return texture(64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#c9d2ff");
    g.addColorStop(1, "#5c6bc8");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    c.fillStyle = "#1a1328";
    c.fillRect(30, 0, 4, 64);
    c.fillRect(0, 30, 64, 4);
    c.strokeStyle = "#1a1328";
    c.lineWidth = 6;
    c.strokeRect(0, 0, 64, 64);
  });
}
