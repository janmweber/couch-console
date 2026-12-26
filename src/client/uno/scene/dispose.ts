// UNO: räumt den Tisch vollständig ab (Spec 2.6). `three/dispose.ts` kennt nur sechs Texturarten; Materialien aus .glb-Dateien
// haben mehr (normalMap, roughnessMap …), deshalb sammelt `gather` alles ein und `free` gibt jede Ressource genau einmal frei.
import type { DirectionalLight, Object3D, Scene, WebGLRenderer } from "three";
import type { Kit } from "../../hunt/models.ts";
import { free, gather } from "../../monopoly/scene/models.ts";
import { release } from "../../three/dispose.ts";
import type { UnoThemePlugin } from "../themes/types.ts";

type Resource = { dispose(): void };
export type TableParts = {
  theme: UnoThemePlugin;
  scene: Scene; // samt laufender Effekte
  owned: Resource[]; // über ctx.own angemeldet
  // Eigene Bilder und Modelle der Edition. Sie überleben den Abbau: Scheitert ein Theme, braucht sie der nächste Versuch.
  kept: ReadonlySet<Resource>;
  cards?: Resource; // Kartentexturen, auch die gerade nicht sichtbaren
  kit: Kit;
  sun?: DirectionalLight; // ihre Schattenkarte hängt an keinem Material
};

// Die Schleife muss schon stehen. Der Renderer bleibt, damit nach einem Fehler das nächste Theme bauen kann.
export function disposeTable({ theme, scene, owned, kept, cards, kit, sun }: TableParts) {
  try {
    theme.dispose();
  } catch (error) {
    console.warn("UNO-Theme ließ sich nicht sauber abbauen", error);
  }
  const seen = free(gather(scene), new Set<unknown>(kept));
  free(owned, seen);
  cards?.dispose();
  kit.dispose();
  sun?.dispose();
  scene.clear();
}

// Nimmt einen abgelaufenen Effekt aus der Szene. Was er sich mit dem Rest teilt (Baukasten, ctx.own), bleibt bestehen.
export function dropPart({ scene, owned, kept }: TableParts, root: Object3D) {
  scene.remove(root);
  const shared = gather(scene);
  free(gather(root), new Set<unknown>([...shared, ...owned, ...kept]));
}

// Zum Schluss der Kontext selbst. `report` hält fest, was dann noch im Grafikspeicher lag.
export const disposeRenderer = (renderer: WebGLRenderer, scene: Scene, report: (renderer: WebGLRenderer) => void) =>
  release(renderer, scene, [], report);
