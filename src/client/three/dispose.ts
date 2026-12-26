import type { Material, Object3D, Texture, WebGLRenderer } from "three";

// Was nach dem Aufräumen noch im Grafikspeicher lag – für die Browserprüfung (window.__couch3d).
type Release = { scene: string; geometries: number; textures: number };
declare global {
  interface Window {
    __couch3d?: { mounts: number; releases: Release[] };
  }
}
// Bei einem abgebrochenen mount() gibt es noch keine Rückgabefunktion für React.
type MountGuard = { signal: AbortSignal; renderer: WebGLRenderer; root: Object3D };
export function track(scene: string, guard?: MountGuard) {
  const stats = (window.__couch3d ??= { mounts: 0, releases: [] });
  stats.mounts++;
  function report(renderer: WebGLRenderer) {
    stats.releases.push({ scene, ...renderer.info.memory });
  }
  guard?.signal.addEventListener("abort", () => release(guard.renderer, guard.root, [], report), { once: true });
  return report;
}

const released = new WeakSet<WebGLRenderer>();
const isTexture = (value: unknown): value is Texture => !!(value as Texture | undefined)?.isTexture;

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
      for (const t of Object.values(m)) {
        if (isTexture(t) && !seen.has(t)) {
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
  if (released.has(renderer)) return;
  released.add(renderer);
  const seen = disposeTree(root);
  for (const e of extra) {
    if (seen.has(e)) continue;
    seen.add(e);
    e.dispose();
  }
  report?.(renderer);
  renderer.dispose();
  try {
    renderer.forceContextLoss();
  } catch {
    // Kontext war schon verloren.
  }
}
