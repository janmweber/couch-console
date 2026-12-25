// Monopoly: vollständiges Aufräumen von Szenen- und .glb-Bäumen (Spec 3.5). Das gemeinsame `three/dispose.ts` kennt nur
// sechs Texturarten; .glb-Materialien haben mehr (normalMap, roughnessMap, metalnessMap …).
import type { InstancedMesh, Material, Object3D, Skeleton, Texture } from "three";

const isTexture = (value: unknown): value is Texture => !!(value as Texture | null | undefined)?.isTexture;

// Gibt Geometrien, Materialien, alle Texturen, Skelette und ImageBitmaps frei, jede Ressource genau einmal.
export function disposeModel(root: Object3D, seen = new Set<unknown>()) {
  const first = (resource: unknown) => !seen.has(resource) && !!seen.add(resource);
  function texture(value: unknown) {
    if (!isTexture(value) || !first(value)) return;
    value.dispose();
    const image: unknown = value.source?.data;
    if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap && first(image)) image.close();
  }
  function material(m: Material) {
    if (!first(m)) return;
    for (const value of Object.values(m)) texture(value);
    const { uniforms } = m as Material & { uniforms?: Record<string, { value: unknown }> };
    for (const uniform of Object.values(uniforms ?? {})) texture(uniform?.value);
    m.dispose();
  }
  root.traverse((o) => {
    const mesh = o as Object3D & {
      geometry?: { dispose(): void };
      material?: Material | Material[];
      skeleton?: Skeleton;
    };
    if (mesh.geometry && first(mesh.geometry)) mesh.geometry.dispose();
    if (mesh.material) for (const m of [mesh.material].flat()) material(m);
    if (mesh.skeleton && first(mesh.skeleton)) mesh.skeleton.dispose();
    if ((o as InstancedMesh).isInstancedMesh) (o as InstancedMesh).dispose();
  });
  return seen;
}
