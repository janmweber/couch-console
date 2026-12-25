// Monopoly: Häuser und Hotels auf den Straßen. Sie wachsen mit Überschwinger aus dem Boden und schrumpfen beim Verkauf.
// Das Muster ist ein eigenes Modell der Edition oder kommt vom Theme, alle Kopien teilen Geometrie und Material.
import * as T from "three";
import { hotelLevel, type Deeds } from "../../../shared/monopoly.ts";
import { tileDepth, tileHeight, tilePose, tileWidth } from "../layout.ts";
import { clamp, smooth } from "../motion.ts";
import type { MonopolyThemePlugin, ThemeContext } from "../themes/types.ts";
import { copyModel } from "./models.ts";
import type { Resources } from "./resources.ts";

const growS = 0.35;
const puffS = 0.5;
const strip = -tileDepth / 2 + tileDepth * 0.1; // Mitte der Farbleiste, an der Innenkante des Felds

// Über das Ziel hinaus und zurück
const pop = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

type Item = { root: T.Object3D; hotel: boolean; size: number; goal: 0 | 1; wait: number };

export function createBuildings(ctx: ThemeContext, theme: MonopolyThemePlugin, models: Resources["models"]) {
  const root = new T.Group();
  // Die Muster bleiben unsichtbar im Baum und werden mit ihm freigegeben, auch wenn nie jemand baut.
  const [house, hotel] = (["house", "hotel"] as const).map((kind) => {
    const own = models[kind];
    const pattern = own ? copyModel(own.root) : theme.buildBuilding(kind, ctx);
    if (!own) pattern.traverse((o) => (o.castShadow = o.receiveShadow = true));
    pattern.visible = false;
    root.add(pattern);
    return pattern;
  });
  const sites = new Map<number, { level: number; items: Item[] }>();

  const ring = ctx.own(new T.RingGeometry(0.16, 0.26, 20).rotateX(-Math.PI / 2));
  const puffs = Array.from({ length: 6 }, () => {
    const mesh = new T.Mesh(ring, new T.MeshBasicMaterial({ color: "#f3e6cc", transparent: true, depthWrite: false }));
    mesh.visible = false;
    root.add(mesh);
    return { mesh, age: puffS };
  });
  function puff(item: Item) {
    const free = puffs.reduce((oldest, one) => (one.age > oldest.age ? one : oldest));
    free.age = 0;
    item.root.getWorldPosition(free.mesh.position);
    free.mesh.position.y += 0.015;
  }

  function site(index: number) {
    let found = sites.get(index);
    if (found) return found;
    const { x, z, yaw } = tilePose(index);
    const group = new T.Group();
    group.position.set(x, tileHeight + 0.004, z);
    group.rotation.y = yaw;
    const items = Array.from({ length: hotelLevel }, (_, i): Item => {
      const big = i === hotelLevel - 1;
      const copy = copyModel(big ? hotel : house);
      copy.position.set(big ? 0 : (i - 1.5) * tileWidth * 0.225, 0, strip);
      copy.visible = false;
      group.add(copy);
      return { root: copy, hotel: big, size: 0, goal: 0, wait: 0 };
    });
    root.add(group);
    sites.set(index, (found = { level: 0, items }));
    return found;
  }

  let primed = false; // Beim ersten Bild stehen alle Gebäude schon da.
  return {
    root,
    update(deeds: Deeds, dt: number, moving: boolean) {
      const instant = !primed || !moving;
      primed = true;
      ctx.edition.tiles.forEach((tile, index) => {
        const level = tile.type === "street" ? (deeds[index]?.level ?? 0) : 0;
        if (!level && !sites.has(index)) return;
        const { items, ...state } = site(index);
        if (state.level === level) return;
        sites.get(index)!.level = level;
        const added = items.filter((item, i) => !item.goal && (level === hotelLevel ? item.hotel : i < level));
        items.forEach((item, i) => (item.goal = (level === hotelLevel ? item.hotel : i < level) ? 1 : 0));
        added.forEach((item, i) => (item.wait = i * 0.08));
        if (!instant) for (const item of added) puff(item);
      });
      for (const { items } of sites.values())
        for (const item of items) {
          if (item.wait > 0 && !instant) {
            item.wait -= dt;
            continue;
          }
          if (instant) item.size = item.goal;
          else item.size = clamp(item.size + (item.goal ? dt : -dt) / growS);
          item.root.visible = item.size > 0;
          if (!item.root.visible) continue;
          const scale = Math.max(0.001, item.goal ? pop(item.size) : smooth(item.size));
          item.root.scale.set(scale, Math.max(0.001, item.goal ? scale * (1 + 0.25 * Math.sin(Math.PI * item.size)) : scale), scale);
          // Das Hotel dreht sich in seinen Platz.
          item.root.rotation.y = item.hotel && item.goal ? (1 - smooth(item.size)) * 2 * Math.PI : 0;
        }
      for (const one of puffs) {
        one.age += dt;
        const p = one.age / puffS;
        one.mesh.visible = moving && p < 1;
        if (!one.mesh.visible) continue;
        one.mesh.scale.setScalar(0.6 + 1.5 * p);
        one.mesh.material.opacity = 0.75 * (1 - p);
      }
    },
  };
}
