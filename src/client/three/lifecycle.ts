// Gemeinsame Helfer für Three.js-Szenen: vollständiges Aufräumen, adaptive Qualität, Kontextverlust.
// Bisher nur vom Boxkampf genutzt; bestehende Spiele bleiben bei ihrem eigenen Muster.
import * as T from "three";

const slots = ["map", "alphaMap", "emissiveMap", "envMap", "lightMap", "aoMap"] as const;

function disposeMaterial(m: T.Material, seen: Set<object>) {
  if (seen.has(m)) return;
  seen.add(m);
  const record = m as unknown as Record<string, unknown>;
  for (const slot of slots) {
    const tex = record[slot];
    if (tex instanceof T.Texture && !seen.has(tex)) {
      seen.add(tex);
      tex.dispose();
    }
  }
  m.dispose();
}

// Gibt Geometrien, Materialien (auch Arrays) und deren Texturen eines Teilbaums frei.
export function disposeTree(root: T.Object3D) {
  const seen = new Set<object>();
  root.traverse((o) => {
    if (
      o instanceof T.Mesh ||
      o instanceof T.Points ||
      o instanceof T.Line ||
      o instanceof T.Sprite
    ) {
      if (!seen.has(o.geometry)) {
        seen.add(o.geometry);
        o.geometry.dispose();
      }
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) disposeMaterial(m, seen);
    }
    if (o instanceof T.InstancedMesh) o.dispose();
  });
}

// Passt die interne Auflösung an die Bildrate an (Muster aus hunt/TV.tsx): DPR ≤ 1,4, Faktor 0,65–1.
export function adaptiveQuality(start = performance.now()) {
  let quality = 1,
    avg = 0.017,
    next = start + 2200;
  return {
    get value() {
      return quality;
    },
    update(dt: number, now: number) {
      avg += 0.04 * (dt - avg);
      if (now > next) {
        if (avg > 0.032) quality = Math.max(0.65, quality - 0.14);
        if (avg < 0.019) quality = Math.min(1, quality + 0.08);
        next = now + 2000;
      }
      return quality;
    },
    scale(width: number) {
      return Math.min(1.4, devicePixelRatio, 1600 / Math.max(1, width)) * quality;
    },
  };
}

// Meldet einen WebGL-Kontextverlust; liefert eine Funktion zum Abmelden.
export function onContextLost(canvas: HTMLCanvasElement, cb: () => void) {
  const handle = (e: Event) => {
    e.preventDefault();
    cb();
  };
  canvas.addEventListener("webglcontextlost", handle);
  return () => canvas.removeEventListener("webglcontextlost", handle);
}
