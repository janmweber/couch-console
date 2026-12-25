import type { Side } from "../../../shared/flags.ts";
import { ink, mix, type C } from "../../pinpoint/stage/craft.ts";
import { flagColors } from "../FlagArt.tsx";

// Flagge mit dem Fuß der Stange im Ursprung. open: 0 eingerollt bis 1 entfaltet. wave: Phase des Flatterns.
export function drawFlag(c: C, side: Side, high: number, open = 1, wave = 0) {
  const dir = side === "left" ? -1 : 1;
  const wide = high * 0.78 * mix(0.2, 1, open);
  const deep = high * 0.54;
  const top = -high;
  const sway = Math.sin(wave) * high * 0.035 * open;
  c.lineJoin = c.lineCap = "round";
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(0, top - high * 0.04);
  c.lineWidth = high * 0.075;
  c.strokeStyle = ink;
  c.stroke();
  c.lineWidth = high * 0.04;
  c.strokeStyle = "#f3d9a4";
  c.stroke();

  c.beginPath();
  c.moveTo(0, top);
  if (side === "left") {
    c.quadraticCurveTo(dir * wide * 0.5, top + deep * 0.16 + sway, dir * wide, top + deep / 2);
    c.quadraticCurveTo(dir * wide * 0.5, top + deep * 0.84 + sway, 0, top + deep);
  } else {
    c.quadraticCurveTo(dir * wide * 0.5, top + sway * 2, dir * wide, top - sway);
    c.lineTo(dir * wide, top + deep - sway);
    c.quadraticCurveTo(dir * wide * 0.5, top + deep + sway * 2, 0, top + deep);
  }
  c.closePath();
  c.fillStyle = flagColors[side];
  c.fill();
  c.lineWidth = high * 0.035;
  c.strokeStyle = ink;
  c.stroke();
  if (open < 0.6) return;

  // Pfeil zur Seite
  const at = dir * wide * (side === "left" ? 0.34 : 0.5);
  const r = deep * 0.24;
  c.beginPath();
  c.moveTo(at + dir * r, top + deep / 2);
  c.lineTo(at - dir * r * 0.8, top + deep / 2 - r);
  c.lineTo(at - dir * r * 0.8, top + deep / 2 + r);
  c.closePath();
  c.fillStyle = "#fffaf0";
  c.fill();
}
