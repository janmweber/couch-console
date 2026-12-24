// Augen auf!: Inhalt einer Szene aus dem Bauplan und seine Haltung zu jeder Szenenzeit. Braucht kein WebGL: Die
// 3D-Bühne und der 2D-Ersatz (flat.ts) stellen damit dasselbe dar.
import * as T from "three";
import type { EyesPlan } from "../../../shared/eyes.ts";
import { sets } from "../../../shared/eyesSets.ts";
import { kit, texture } from "../../hunt/models.ts";
import { itemOf, passOf, poseOf } from "../timeline.ts";
import { buildActor, scale } from "./Actors.ts";
import { buildItem, buildVehicle } from "./Props.ts";

// Blickrichtung eines Tiers, fest je Platz: So schauen nicht alle geradeaus, und Vorher und Nachher stimmen überein.
const facing = (at: number) => (((at * 37) % 11) / 10 - 0.5) * 1.7;

export type Dress = {
  t: number; // Szenenzeit
  idle: number; // durchlaufende Uhr für Wippen und Blinzeln
  moving: boolean; // false: nur Ereignisse und Durchfahrten bewegen sich
  size?(id: number): number; // Vergrößerung einer Requisite
  only?: number; // nur diese Durchfahrt ist zu sehen
};

export function workshop() {
  const k = kit(true);
  // Dunkler Hauch an der Standfläche. Den eigentlichen Schatten wirft die Sonne.
  const shade = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "#3a1d12");
    g.addColorStop(1, "#3a1d1200");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const shadeMaterial = new T.MeshBasicMaterial({ map: shade, transparent: true, opacity: 0.34, depthWrite: false });
  const shadeShape = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadow = (w: number) => {
    const mesh = new T.Mesh(shadeShape, shadeMaterial);
    mesh.scale.set(w, 1, w * 0.75);
    return mesh;
  };

  function build(plan: EyesPlan) {
    const set = sets[plan.set];
    const root = new T.Group();
    const items = plan.items.map((item) => {
      const slot = set.slots[item.at];
      const body = buildItem(k, item);
      const g = new T.Group();
      g.position.set(slot.x, slot.y, slot.z);
      g.add(body);
      const ground = slot.on === "wall" || slot.on === "air" || slot.on === "water" ? undefined : shadow(slot.w * 1.05);
      if (ground) {
        ground.position.y = slot.y ? 0.012 : 0.045;
        g.add(ground);
      }
      root.add(g);
      return { item, slot, body, g, ground };
    });
    const actors = plan.actors.map((actor) => {
      const figure = buildActor(k, plan.set, actor, plan.acts.find((a) => a.who === actor.who)?.kind);
      const ground = shadow(1.15);
      root.add(figure.root, ground);
      return { actor, figure, ground };
    });
    const passes = plan.passes.map((pass) => {
      const vehicle = buildVehicle(k, pass);
      root.add(vehicle.root);
      return { pass, vehicle };
    });
    return { plan, root, items, actors, passes };
  }

  function dress(content: Content, { t, idle, moving, size, only }: Dress) {
    const { plan } = content;
    for (const { actor, figure, ground } of content.actors) {
      const pose = poseOf(plan, actor, t);
      figure.update(pose, idle, moving);
      ground.position.set(pose.x, 0.05, pose.z);
    }
    for (const { item, slot, body, g, ground } of content.items) {
      const state = itemOf(plan, item, t);
      const holder = content.actors.find((a) => a.actor.who === state.holder);
      if (ground) ground.visible = !holder;
      if (holder) {
        const { x, z } = holder.figure.root.position;
        const pose = poseOf(plan, holder.actor, t);
        // Über dem Kopf, höher als alle Hüte und Ohren.
        g.position.set(x, 3.35 * scale + pose.hop, z + 0.1);
      } else g.position.set(slot.x, slot.y, slot.z);
      body.scale.setScalar(size?.(item.id) ?? 1);
      body.rotation.z = -state.tilt;
      body.position.y = state.tilt ? (item.kind === "picknickkorb" ? 0.34 : 0.2) * Math.sin(Math.min(state.tilt, Math.PI / 2)) : 0;
      if (moving && slot.on === "air") {
        body.position.y = 0.05 * Math.sin(idle * 1.3 + item.at);
        body.rotation.z = 0.05 * Math.sin(idle + item.at * 2);
      } else if (moving && slot.on === "pet") {
        body.rotation.y = facing(item.at) + 0.3 * Math.sin(idle * 0.8 + item.at * 1.9);
        body.position.y = 0.05 * Math.max(0, Math.sin(idle * 3.1 + item.at * 2.3) - 0.4);
      } else if (moving && slot.on === "water") {
        body.position.y = 0.03 * Math.sin(idle * 1.6 + item.at);
        body.rotation.z = 0.035 * Math.sin(idle * 1.2 + item.at);
      } else if (slot.on === "pet") body.rotation.y = facing(item.at);
    }
    content.passes.forEach(({ pass, vehicle }, i) => {
      const at = only === undefined || only === i ? passOf(plan, pass, t) : undefined;
      vehicle.root.visible = !!at;
      if (at) vehicle.move(at.x, sets[plan.set].lane.y, at.z, pass.dir, at.rolled);
    });
  }

  // Nur eigene Geometrien: Der Baukasten teilt sich Formen und Materialien über alle Runden.
  function drop(root: T.Object3D) {
    root.removeFromParent();
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o.geometry === shadeShape) return;
      o.geometry.dispose();
      if (o.material.vertexColors) return;
      o.material.map?.dispose();
      o.material.dispose();
    });
  }

  return {
    k,
    build,
    dress,
    drop,
    isShade: (mesh: T.Mesh) => mesh.geometry === shadeShape,
    dispose() {
      k.dispose();
      shade.dispose();
      shadeMaterial.dispose();
      shadeShape.dispose();
    },
  };
}
export type Workshop = ReturnType<typeof workshop>;
export type Content = ReturnType<Workshop["build"]>;
