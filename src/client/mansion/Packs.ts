// Spukvilla: Batterie-Packs als kleine Laternen mit grünem Glühen (Spec 3.1). Entstehen und verschwinden nur
// aus der öffentlichen Packliste; die Lichtkarte bekommt die Pfütze separat (LightMap.update).
import * as T from "three";
import { glowTexture } from "../heist/Museum.ts";

export function createPacks(scene: T.Scene) {
  const glowTex = glowTexture("rgba(110,255,150,0.9)");
  const frameMat = new T.MeshLambertMaterial({ color: "#2b2a35" });
  const glassMat = new T.MeshBasicMaterial({ color: "#7dff9a" });
  const bodyGeo = new T.CylinderGeometry(0.1, 0.1, 0.26, 10);
  const capGeo = new T.CylinderGeometry(0.06, 0.12, 0.07, 10);
  const ringGeo = new T.TorusGeometry(0.05, 0.012, 6, 12);
  const glowGeo = new T.PlaneGeometry(1.6, 1.6);
  const glowMat = new T.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    color: "#6bff95",
    opacity: 0.8,
  });
  const lanterns = new Map<number, { group: T.Group; phase: number }>();
  function make() {
    const g = new T.Group();
    const body = new T.Mesh(bodyGeo, glassMat);
    body.position.y = 0.3;
    const cap = new T.Mesh(capGeo, frameMat);
    cap.position.y = 0.46;
    const base = new T.Mesh(capGeo, frameMat);
    base.position.y = 0.14;
    base.rotation.x = Math.PI;
    const handle = new T.Mesh(ringGeo, frameMat);
    handle.position.y = 0.53;
    const glow = new T.Mesh(glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.06;
    g.add(body, cap, base, handle, glow);
    return g;
  }
  return {
    update(packs: { id: number; col: number; row: number }[], t: number) {
      const live = new Set(packs.map((p) => p.id));
      for (const [id, l] of lanterns)
        if (!live.has(id)) {
          scene.remove(l.group);
          lanterns.delete(id);
        }
      for (const p of packs) {
        let l = lanterns.get(p.id);
        if (!l) {
          l = { group: make(), phase: p.id * 1.7 };
          l.group.position.set(p.col + 0.5, 0, p.row + 0.5);
          scene.add(l.group);
          lanterns.set(p.id, l);
        }
        // Leichtes Schweben und Pulsieren des Glühens.
        l.group.children[0].position.y = 0.3 + 0.03 * Math.sin(t * 2 + l.phase);
        glowMat.opacity = 0.65 + 0.2 * Math.sin(t * 3);
      }
    },
    dispose() {
      glowTex.dispose();
      for (const g of [bodyGeo, capGeo, ringGeo, glowGeo]) g.dispose();
      for (const m of [frameMat, glassMat, glowMat]) m.dispose();
    },
  };
}
export type Packs = ReturnType<typeof createPacks>;
