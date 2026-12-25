// Monopoly: eigene .glb-Modelle laden, auf Maß bringen, kopieren und Szenenbäume vollständig aufräumen (Spec 3.3, 3.5).
// Das gemeinsame `three/dispose.ts` kennt nur sechs Texturarten; .glb-Materialien haben mehr (normalMap, roughnessMap …).
import * as T from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";

type Resource = { dispose(): void };
const isTexture = (value: unknown): value is T.Texture => !!(value as T.Texture | null | undefined)?.isTexture;

// ---------- Aufräumen ----------

// Alles, was ein Baum im Grafikspeicher hält: Geometrien, Materialien samt aller Texturen, Skelette, Instanzdaten.
export function gather(root: T.Object3D, found = new Set<Resource>()): Set<Resource> {
  function material(m: T.Material) {
    if (found.has(m)) return;
    for (const value of Object.values(m)) if (isTexture(value)) found.add(value);
    const { uniforms } = m as T.Material & { uniforms?: Record<string, { value: unknown }> };
    for (const uniform of Object.values(uniforms ?? {})) if (isTexture(uniform?.value)) found.add(uniform.value);
    found.add(m);
  }
  root.traverse((o) => {
    const mesh = o as T.Object3D & { geometry?: T.BufferGeometry; material?: T.Material | T.Material[]; skeleton?: T.Skeleton };
    if (mesh.geometry) found.add(mesh.geometry);
    if (mesh.material) for (const m of [mesh.material].flat()) material(m);
    if (mesh.skeleton) found.add(mesh.skeleton);
    if ((o as T.InstancedMesh).isInstancedMesh) found.add(o as T.InstancedMesh);
  });
  return found;
}

// Gibt jede Ressource genau einmal frei. `seen`: was schon frei ist oder jemand anderem gehört.
export function free(resources: Iterable<Resource>, seen = new Set<unknown>()) {
  const first = (resource: unknown) => !seen.has(resource) && !!seen.add(resource);
  for (const resource of resources) {
    if (!first(resource)) continue;
    resource.dispose();
    if (!isTexture(resource)) continue;
    const image: unknown = resource.source?.data;
    if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap && first(image)) image.close();
  }
  return seen;
}

export const disposeModel = (root: T.Object3D, seen = new Set<unknown>()) => free(gather(root), seen);

// ---------- Laden ----------

export type Model = { root: T.Object3D; clips: T.AnimationClip[]; owned: Set<Resource> };

const maxMetal = 0.3; // ohne Umgebungskarte wäre Metall schwarz

// Schatten an, Metall gedämpft. Lichter aus der Datei bleiben aus, sonst kippt die Stimmung der ganzen Szene.
function dress(root: T.Object3D) {
  root.traverse((o) => {
    if ((o as T.Light).isLight) o.layers.disableAll(); // nur das Licht selbst, Kinder bleiben sichtbar
    const mesh = o as T.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = mesh.receiveShadow = true;
    if ((o as T.SkinnedMesh).isSkinnedMesh) mesh.frustumCulled = false; // die Pose verlässt die gemessene Hülle
    for (const m of [mesh.material].flat())
      if (m instanceof T.MeshStandardMaterial) m.metalness = Math.min(maxMetal, m.metalness);
  });
}

// Verständlicher Grund, warum eine Datei ausfällt.
export function reason(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const packed = /draco/i.test(text) ? "Draco" : /meshopt/i.test(text) ? "Meshopt" : /ktx2/i.test(text) ? "KTX2" : undefined;
  return packed ? `ist komprimiert (${packed}), bitte unkomprimiert exportieren` : text;
}

export async function loadModel(url: string, signal: AbortSignal): Promise<Model> {
  const reply = await fetch(url, { signal });
  if (!reply.ok) throw Error(`Antwort ${reply.status}`);
  const data = await reply.arrayBuffer();
  const gltf = await new GLTFLoader().parseAsync(data, url.slice(0, url.lastIndexOf("/") + 1));
  dress(gltf.scene);
  const owned = new Set<Resource>();
  for (const scene of gltf.scenes) gather(scene, owned);
  return { root: gltf.scene, clips: gltf.animations, owned };
}

// ---------- Auf Maß bringen ----------

export type Fit = { height: number; width: number; yaw?: number }; // width gilt für Breite und Tiefe, yaw in Grad

// Ein Faktor für alle Achsen, bodenbündig und mittig. Die Hülle gehört der Szene, sie darf sie frei bewegen.
export function fitModel(object: T.Object3D, { height, width, yaw = 0 }: Fit): T.Group {
  object.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(object, true);
  const size = box.getSize(new T.Vector3());
  const longest = Math.max(size.x, size.y, size.z);
  if (box.isEmpty() || !Number.isFinite(longest) || longest < 1e-6) throw Error("enthält keine sichtbare Form");
  const scale = Math.min(height / size.y, width / size.x, width / size.z);
  const center = box.getCenter(new T.Vector3());
  const inner = new T.Group();
  inner.scale.setScalar(scale);
  inner.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  inner.add(object);
  const turn = new T.Group();
  turn.rotation.y = (yaw * Math.PI) / 180;
  turn.add(inner);
  return new T.Group().add(turn);
}

// Kopien teilen Geometrie und Material, Skelette bekommt jede für sich.
export const copyModel = (root: T.Object3D) => clone(root);
