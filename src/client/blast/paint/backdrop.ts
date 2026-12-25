import { bomb, floorY, stageH } from "../motion.ts";
import { type C } from "./craft.ts";

// Showbühne: Vorhang, Dielen und Lichtkegel. Alles unbewegt, wird je Größe einmal gemalt und danach kopiert.
function paint(c: C, left: number, right: number, top: number, bottom: number) {
  const wall = c.createLinearGradient(0, top, 0, floorY);
  wall.addColorStop(0, "#2a1450");
  wall.addColorStop(1, "#5b2478");
  c.fillStyle = wall;
  c.fillRect(left, top, right - left, floorY - top);
  const fold = 64;
  for (let x = Math.floor(left / fold) * fold; x < right; x += fold) {
    const g = c.createLinearGradient(x, 0, x + fold, 0);
    g.addColorStop(0, "#0d052455");
    g.addColorStop(0.45, "#ff8ad81f");
    g.addColorStop(1, "#0d052455");
    c.fillStyle = g;
    c.fillRect(x, top, fold, floorY - top);
  }
  const floor = c.createLinearGradient(0, floorY, 0, bottom);
  floor.addColorStop(0, "#8a4a35");
  floor.addColorStop(0.35, "#6b3230");
  floor.addColorStop(1, "#2c1430");
  c.fillStyle = floor;
  c.fillRect(left, floorY, right - left, bottom - floorY);
  // Fugen laufen auf einen Punkt hinter der Bühne zu.
  c.strokeStyle = "#1e0c2466";
  c.lineWidth = 2;
  c.beginPath();
  for (let i = -16; i <= 16; i++) {
    c.moveTo(640 + i * 62, floorY);
    c.lineTo(640 + i * 150, Math.max(stageH, bottom));
  }
  c.stroke();
  c.fillStyle = "#ffc46b";
  c.fillRect(left, floorY - 5, right - left, 5);
  // Licht auf der Bombe
  const glow = c.createRadialGradient(bomb.x, bomb.y, 40, bomb.x, bomb.y, 430);
  glow.addColorStop(0, "#ffd9a066");
  glow.addColorStop(1, "#ffd9a000");
  c.fillStyle = glow;
  c.fillRect(left, top, right - left, bottom - top);
  // Podest unter der Bombe
  const [topY, footY] = [bomb.y + bomb.r - 6, floorY + 16];
  const side = c.createLinearGradient(bomb.x - 120, 0, bomb.x + 120, 0);
  side.addColorStop(0, "#4a2180");
  side.addColorStop(0.4, "#a552c4");
  side.addColorStop(1, "#371466");
  c.fillStyle = "#0b041a55";
  c.beginPath();
  c.ellipse(bomb.x, footY + 4, 168, 26, 0, 0, 2 * Math.PI);
  c.fill();
  c.fillStyle = side;
  c.beginPath();
  c.moveTo(bomb.x - 92, topY);
  c.lineTo(bomb.x - 122, footY);
  c.ellipse(bomb.x, footY, 122, 18, 0, Math.PI, 0, true);
  c.lineTo(bomb.x + 92, topY);
  c.closePath();
  c.fill();
  c.lineWidth = 6;
  c.strokeStyle = "#ffc46b";
  c.beginPath();
  c.ellipse(bomb.x, footY, 122, 18, 0, 0, Math.PI);
  c.stroke();
  c.fillStyle = "#c678dc";
  c.beginPath();
  c.ellipse(bomb.x, topY, 92, 14, 0, 0, 2 * Math.PI);
  c.fill();
}

export function createBackdrop() {
  const sheet = document.createElement("canvas");
  let key = "";
  // `unit` ist die Pixelzahl je Bühneneinheit, ox und oy der Rand um die Bühne in Einheiten.
  return (c: C, width: number, height: number, unit: number, ox: number, oy: number) => {
    const wanted = [width, height, unit].join();
    if (key !== wanted) {
      key = wanted;
      sheet.width = width;
      sheet.height = height;
      const s = sheet.getContext("2d")!;
      s.setTransform(unit, 0, 0, unit, ox * unit, oy * unit);
      paint(s, -ox, width / unit - ox, -oy, height / unit - oy);
    }
    c.drawImage(sheet, 0, 0);
  };
}
