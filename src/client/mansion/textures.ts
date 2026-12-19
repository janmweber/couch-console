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
export function windowPane(top = "#c9d2ff", bottom = "#5c6bc8") {
  return texture(64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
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

// Gerade Dielen in dunklem Nussbaum (Spiegel-Bibliothek): bewusst anders als das Fischgrät der Villa.
export function boards(base = "#5a4028") {
  const t = texture(256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    const tones = ["#6a4b30", "#5a4028", "#745236", "#4e3622", "#654630"];
    for (let i = 0; i < 8; i++) {
      c.fillStyle = tones[i % tones.length];
      c.fillRect(0, i * 32, 256, 31);
      // versetzte Stöße
      c.fillStyle = "rgba(10,6,3,0.7)";
      c.fillRect(((i * 83) % 200) + 20, i * 32, 2, 31);
      c.fillStyle = "rgba(255,230,190,0.06)";
      for (let g = 0; g < 4; g++) c.fillRect(0, i * 32 + 5 + g * 6, 256, 1);
    }
    c.fillStyle = "rgba(0,0,0,0.6)";
    for (let i = 0; i < 8; i++) c.fillRect(0, i * 32 + 31, 256, 1);
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// Kompassrose als Bodenmedaillon der Rotunde.
export function medallion() {
  return texture(256, (c) => {
    c.clearRect(0, 0, 256, 256);
    const g = c.createRadialGradient(128, 128, 10, 128, 128, 126);
    g.addColorStop(0, "#1f3a3c");
    g.addColorStop(0.7, "#17302f");
    g.addColorStop(1, "#0f2222");
    c.fillStyle = g;
    c.beginPath();
    c.arc(128, 128, 124, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "#d6b36a";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(128, 128, 118, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 2;
    c.beginPath();
    c.arc(128, 128, 100, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = "#d6b36a";
    for (let i = 0; i < 8; i++) {
      c.save();
      c.translate(128, 128);
      c.rotate((i * Math.PI) / 4);
      const len = i % 2 ? 62 : 96;
      c.beginPath();
      c.moveTo(0, -len);
      c.lineTo(11, -12);
      c.lineTo(0, 0);
      c.lineTo(-11, -12);
      c.closePath();
      c.globalAlpha = i % 2 ? 0.55 : 0.95;
      c.fill();
      c.restore();
    }
    c.globalAlpha = 1;
    c.fillStyle = "#f2e2b0";
    c.beginPath();
    c.arc(128, 128, 9, 0, Math.PI * 2);
    c.fill();
  });
}

// Spiegelglas: kalter Verlauf mit diagonalen Glanzstreifen (keine echte Spiegelung).
export function mirrorGlass() {
  return texture(128, (c) => {
    const g = c.createLinearGradient(0, 0, 128, 128);
    g.addColorStop(0, "#6c8a9e");
    g.addColorStop(0.5, "#a9c4d4");
    g.addColorStop(1, "#5a7488");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
    c.fillStyle = "rgba(255,255,255,0.22)";
    for (const x of [18, 54, 86]) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + 12, 0);
      c.lineTo(x - 28, 128);
      c.lineTo(x - 40, 128);
      c.closePath();
      c.fill();
    }
    for (let i = 0; i < 160; i++) {
      c.fillStyle = `rgba(${i % 2 ? "255,255,255" : "30,50,70"},${0.03 + (i % 5) * 0.012})`;
      c.fillRect((i * 37) % 128, (i * 91) % 128, 2, 2);
    }
  });
}
