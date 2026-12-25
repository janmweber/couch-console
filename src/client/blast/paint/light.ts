import { floorY, stageH, type Point } from "../motion.ts";
import { type C } from "./craft.ts";

type Area = readonly [x: number, y: number, width: number, height: number];

// Saallicht aus, Kegel auf die Person am Zug. Liegt hinter Bombe und Zündern, damit beide gut lesbar bleiben.
export function drawSpot(c: C, area: Area, { x, y }: Point, power: number) {
  c.save();
  c.globalAlpha = 0.62 * power;
  c.fillStyle = "#090316";
  c.fillRect(...area);
  c.globalAlpha = power;
  c.globalCompositeOperation = "lighter";
  const base = Math.min(stageH, y + 34);
  const beam = c.createLinearGradient(0, area[1], 0, base);
  beam.addColorStop(0, "#ffe2a005");
  beam.addColorStop(floorY / stageH, "#ffe2a026");
  beam.addColorStop(1, "#ffe2a04d");
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(x - 22, area[1]);
  c.lineTo(x + 22, area[1]);
  c.lineTo(x + 98, base);
  c.ellipse(x, base, 98, 20, 0, 0, Math.PI);
  c.closePath();
  c.fill();
  c.restore();
}

// Restzeit als Ring um den Kopf. In den letzten drei Sekunden rot.
export function drawTimer(c: C, { x, y }: Point, radius: number, left: number, limit: number) {
  c.save();
  c.lineCap = "round";
  c.lineWidth = 15;
  c.strokeStyle = "#170f2bcc";
  c.beginPath();
  c.arc(x, y, radius, 0, 2 * Math.PI);
  c.stroke();
  const share = Math.min(1, Math.max(0, left / limit));
  if (share > 0) {
    c.lineWidth = 9;
    c.strokeStyle = left <= 3_000 ? "#ff5a36" : "#ffd23f";
    c.beginPath();
    c.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * share);
    c.stroke();
  }
  c.restore();
}

// Roter Bildrand im Takt des Herzschlags
export function drawEdge(c: C, area: Area, power: number) {
  const [x, y, w, h] = area;
  const edge = c.createRadialGradient(x + w / 2, y + h / 2, h * 0.42, x + w / 2, y + h / 2, w * 0.62);
  edge.addColorStop(0, "#ff1f2e00");
  edge.addColorStop(1, "#ff1f2e");
  c.save();
  c.globalAlpha = 0.5 * power;
  c.fillStyle = edge;
  c.fillRect(...area);
  c.restore();
}
