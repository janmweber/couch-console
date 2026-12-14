import type { Material, Object3D, Texture, WebGLRenderer } from "three";

// Was nach dem Aufräumen noch im Grafikspeicher lag – für die Browserprüfung (window.__couch3d).
type Release = { scene: string; geometries: number; textures: number };
declare global {
  interface Window {
    __couch3d?: { mounts: number; releases: Release[] };
  }
}
export function track(scene: string) {
  const stats = (window.__couch3d ??= { mounts: 0, releases: [] });
  stats.mounts++;
  return (renderer: WebGLRenderer) =>
    stats.releases.push({ scene, ...renderer.info.memory });
}

const slots = ["map", "emissiveMap", "alphaMap", "aoMap", "lightMap", "bumpMap"] as const;

// Gibt Geometrien, Materialien und deren Texturen eines Teilbaums frei (jede genau einmal).
export function disposeTree(root: Object3D, seen = new Set<unknown>()) {
  root.traverse((o) => {
    const mesh = o as Object3D & {
      geometry?: { dispose(): void };
      material?: Material | Material[];
    };
    if (mesh.geometry && !seen.has(mesh.geometry)) {
      seen.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const materials = mesh.material
      ? Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      : [];
    for (const m of materials) {
      if (seen.has(m)) continue;
      seen.add(m);
      for (const slot of slots) {
        const t = (m as unknown as Record<string, Texture | null | undefined>)[slot];
        if (t && !seen.has(t)) {
          seen.add(t);
          t.dispose();
        }
      }
      m.dispose();
    }
  });
  return seen;
}

// Szene freigeben, Renderer entsorgen und den WebGL-Kontext sofort zurückgeben.
// Vorher muss der webglcontextlost-Listener entfernt sein, sonst springt der Fallback an.
export function release(
  renderer: WebGLRenderer,
  root: Object3D,
  extra: { dispose(): void }[] = [],
  report?: (renderer: WebGLRenderer) => void,
) {
  disposeTree(root);
  for (const e of extra) e.dispose();
  report?.(renderer);
  renderer.dispose();
  try {
    renderer.forceContextLoss();
  } catch {
    // Kontext war schon verloren.
  }
}
