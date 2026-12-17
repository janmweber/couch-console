import type { Camera, Vector3 } from "three";

export type Point = { x: number; y: number; visible: boolean };

// Projiziert einen Weltpunkt in CSS-Pixel der Canvas. visible: vor der Kamera und im Bild.
// Achtung: verändert `v`.
export function project(v: Vector3, camera: Camera, width: number, height: number): Point {
  v.project(camera);
  const x = (v.x * 0.5 + 0.5) * width;
  const y = (-v.y * 0.5 + 0.5) * height;
  return { x, y, visible: v.z < 1 && x >= 0 && x <= width && y >= 0 && y <= height };
}

// Setzt --x/--y nur bei Änderung, damit React nicht pro Frame rendert und der Browser wenig layoutet.
export function place(el: HTMLElement, p: Point) {
  const x = p.x.toFixed(1) + "px";
  const y = p.y.toFixed(1) + "px";
  if (el.style.getPropertyValue("--x") !== x) el.style.setProperty("--x", x);
  if (el.style.getPropertyValue("--y") !== y) el.style.setProperty("--y", y);
  const opacity = p.visible ? "" : "0";
  if (el.style.opacity !== opacity) el.style.opacity = opacity;
}
