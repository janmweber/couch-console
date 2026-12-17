// Geometrie von Werkbank und Bombenkoffer – reine Mathematik ohne Three.js.
// Koordinaten: Werkbankplatte bei y = 0, Kofferwanne mittig im Ursprung, Kamera auf +Z.

export const deg = Math.PI / 180;
export const bay = { w: 1.05, d: 0.82, gap: 0.12 };
export const tray = { pad: 0.24, height: 0.34, floor: 0.27 }; // floor: Höhe der Schachtplatten
export const lid = { height: 1.5, tilt: 18 * deg, thick: 0.12 };
export const camera = { tilt: 40 * deg, fov: 30 * deg };

// Schachtreihen von hinten nach vorn (Spec 5.4): 5 → 3 + 2, 7 → 4 + 3, 8 → 2 × 4.
const raster: Record<number, number[]> = {
  1: [1],
  2: [2],
  3: [3],
  4: [2, 2],
  5: [3, 2],
  6: [3, 3],
  7: [4, 3],
  8: [4, 4],
};
export function rows(count: number) {
  return raster[Math.max(1, Math.min(8, count))];
}

export type Box = { x: number; z: number; w: number; d: number };

// Mittelpunkte der Schächte in Lesereihenfolge (hinten links zuerst).
export function bays(count: number): Box[] {
  const r = rows(count);
  const out: Box[] = [];
  r.forEach((cols, row) => {
    const z = (row - (r.length - 1) / 2) * (bay.d + bay.gap);
    for (let c = 0; c < cols; c++)
      out.push({ x: (c - (cols - 1) / 2) * (bay.w + bay.gap), z, w: bay.w, d: bay.d });
  });
  return out.slice(0, count);
}

// Außenmaße der Wanne.
export function caseSize(count: number) {
  const r = rows(count);
  const cols = Math.max(...r);
  return {
    w: cols * bay.w + (cols - 1) * bay.gap + 2 * tray.pad,
    d: r.length * bay.d + (r.length - 1) * bay.gap + 2 * tray.pad,
  };
}

// Deckel: an der Hinterkante angeschlagen, leicht nach hinten gekippt.
export function lidFrame(count: number) {
  const { w, d } = caseSize(count);
  const hinge = { y: tray.height, z: -d / 2 };
  const top = {
    y: hinge.y + Math.cos(lid.tilt) * lid.height,
    z: hinge.z - Math.sin(lid.tilt) * lid.height,
  };
  return { w, hinge, top };
}

type V = [number, number, number];

// Punkte, die immer im Bild sein müssen: Wannenecken, Deckelecken samt Warnlicht.
export function framePoints(count: number): V[] {
  const { w, d } = caseSize(count);
  const { top } = lidFrame(count);
  const pts: V[] = [];
  for (const x of [-w / 2, w / 2]) {
    for (const z of [-d / 2, d / 2]) pts.push([x, 0, z], [x, tray.height, z]);
    pts.push([x, top.y, top.z]);
  }
  pts.push([0, top.y + 0.42, top.z]);
  return pts;
}

// Ankerpunkte für die HUD-Namensschilder: Vorderkante jedes Schachts.
export function bayAnchors(count: number): V[] {
  return bays(count).map((b) => [b.x, tray.floor + 0.02, b.z + b.d / 2 - 0.05]);
}

export type Region = { x: number; y: number; w: number; h: number };
export type Aim = {
  position: V;
  target: V;
  focal: number; // Brennweite in CSS-Pixeln
};

// Kamera so weit zurück, dass der Koffer mit Rand in die freie HUD-Fläche passt.
export function aim(count: number, region: Region, margin = 0.86): Aim {
  const { top } = lidFrame(count);
  const target: V = [0, (tray.height + top.y) * 0.32, -0.15];
  const focal = region.h / 2 / Math.tan(camera.fov / 2);
  const s = Math.sin(camera.tilt);
  const c = Math.cos(camera.tilt);
  const pts = framePoints(count);
  const fits = (dist: number) => {
    const p: V = [target[0], target[1] + dist * s, target[2] + dist * c];
    return pts.every(([x, y, z]) => {
      const dx = x - p[0];
      const dy = y - p[1];
      const dz = z - p[2];
      const depth = -(dy * s + dz * c); // Blickrichtung (0, −sin, −cos)
      const up = dy * c - dz * s; // Oben-Vektor (0, cos, −sin)
      if (depth <= 0.1) return false;
      return (
        Math.abs((focal * dx) / depth) <= (region.w / 2) * margin &&
        Math.abs((focal * up) / depth) <= (region.h / 2) * margin
      );
    });
  };
  let lo = 2;
  let hi = 80;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) hi = mid;
    else lo = mid;
  }
  return {
    position: [target[0], target[1] + hi * s, target[2] + hi * c],
    target,
    focal,
  };
}

// Verschiebt den Bildmittelpunkt in die Mitte der freien Fläche (für camera.setViewOffset).
export function viewOffset(width: number, height: number, region: Region) {
  const cx = region.x + region.w / 2;
  const cy = region.y + region.h / 2;
  const fullW = 2 * Math.max(cx, width - cx);
  const fullH = 2 * Math.max(cy, height - cy);
  return { fullW, fullH, x: fullW / 2 - cx, y: fullH / 2 - cy };
}
