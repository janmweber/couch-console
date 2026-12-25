import { sides, type Side } from "../../../shared/flags.ts";
import { ink, mix, shade, shadow, type C } from "../../pinpoint/stage/craft.ts";
import { hostX, hostY } from "../motion.ts";
import { drawFlag } from "./flag.ts";

const coat = "#7a3f8f";
const gold = "#ffce4a";

function part(c: C, fill: string | CanvasGradient, path: () => void) {
  c.beginPath();
  path();
  c.fillStyle = fill;
  c.fill();
  c.lineWidth = 5;
  c.strokeStyle = ink;
  c.stroke();
}

// Der Ansager: ein schüchterner Tambourmajor, unter dem viel zu großen Hut sieht man nur die Augen.
type Pose = {
  up: Record<Side, number>; // Stellung der Arme, 0 unten bis 1 oben
  bob: number; // Wippen und Ausholen, 0 bis 1, für beide Arme gleich
  wave: number;
  look: number; // wohin er schaut, −1 bis 1
  giggle: number; // 0 bis 1, erst nach dem Urteil
  shake: number; // Ausschlag des Kicherns, −1 bis 1
};

export function drawHost(c: C, { up, bob, wave, look, giggle, shake }: Pose) {
  c.save();
  c.translate(hostX, hostY);
  shadow(c, 0, 2, 84, 13, 0.35);
  c.lineJoin = c.lineCap = "round";
  for (const x of [-22, 22]) part(c, "#fffaf0", () => c.roundRect(x - 13, -46, 26, 42, 6));
  for (const x of [-26, 26]) part(c, "#2b2340", () => c.roundRect(x - 20, -16, 40, 18, 9));

  // Beim Wippen geht er in die Knie, die Füße bleiben stehen.
  c.translate(shake * 4, bob * 9);
  part(c, shade(c, -140, -36, ["#9a57b0", coat]), () => c.roundRect(-52, -140, 104, 104, [40, 40, 26, 26]));
  c.lineWidth = 7;
  c.strokeStyle = gold;
  for (const y of [-112, -90, -68]) {
    c.beginPath();
    c.moveTo(-26, y);
    c.lineTo(26, y);
    c.stroke();
  }

  for (const side of sides) {
    const dir = side === "left" ? -1 : 1;
    const k = up[side] + 0.14 * bob * (1 - up[side]);
    const turn = mix(0.95, -0.95, k);
    const x = dir * (46 + 74 * Math.cos(turn));
    const y = -118 + 74 * Math.sin(turn);
    c.save();
    c.translate(x, y);
    c.rotate(dir * mix(2.35, 0.2, k));
    c.translate(0, 14);
    drawFlag(c, side, mix(104, 172, k), k, wave + dir);
    c.restore();
    c.beginPath();
    c.moveTo(dir * 44, -118);
    c.lineTo(x, y);
    c.lineWidth = 32;
    c.strokeStyle = ink;
    c.stroke();
    c.lineWidth = 23;
    c.strokeStyle = coat;
    c.stroke();
    part(c, "#fffaf0", () => c.arc(x, y, 14, 0, 7));
    part(c, gold, () => c.ellipse(dir * 48, -128, 21, 10, dir * 0.35, 0, 7));
  }

  // Kopf im Schatten der Krempe
  part(c, "#3a2a55", () => c.ellipse(0, -160, 43, 35, 0, 0, 7));
  for (const x of [-16, 16]) {
    if (giggle > 0.3) {
      // Zugekniffene Augen
      c.beginPath();
      c.arc(x, -147, 8, Math.PI * 1.1, Math.PI * 1.9);
      c.lineWidth = 6;
      c.strokeStyle = "#fffaf0";
      c.stroke();
      continue;
    }
    c.beginPath();
    c.ellipse(x + look * 4, -153, 9, 12, 0, 0, 7);
    c.fillStyle = "#fffaf0";
    c.fill();
    c.beginPath();
    c.arc(x + look * 8, -151, 5, 0, 7);
    c.fillStyle = ink;
    c.fill();
  }
  // Der Hut hüpft beim Wippen etwas nach und lüpft sich beim Kichern.
  c.translate(0, -5 * bob - 9 * giggle);
  c.rotate(0.05 * shake);
  part(c, shade(c, -282, -170, ["#4fb39b", "#23705f"]), () => {
    c.moveTo(-50, -176);
    c.lineTo(-60, -266);
    c.quadraticCurveTo(0, -288, 60, -266);
    c.lineTo(50, -176);
    c.closePath();
  });
  part(c, gold, () => c.roundRect(-53, -200, 106, 17, 6));
  part(c, "#2b2340", () => c.ellipse(0, -177, 66, 14, 0, 0, 7));
  part(c, gold, () => c.arc(0, -232, 15, 0, 7));
  part(c, "#fffaf0", () => c.ellipse(0, -292, 11, 21, 0, 0, 7));
  c.restore();
}
