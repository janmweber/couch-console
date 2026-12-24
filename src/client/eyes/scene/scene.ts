// Augen auf!: 3D-Bühne am TV (Spec 4.2 und 4.3). Wird per import() geladen, nie auf Handys. Renderer und Baukasten leben
// für die ganze Partie, je Runde wechselt nur der Inhalt. Hält keinen Spielzustand.
import * as T from "three";
import type { EyesPlan, EyesTarget } from "../../../shared/eyes.ts";
import { sets } from "../../../shared/eyesSets.ts";
import { kit, texture } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import { itemOf, passOf, poseOf, replayTime } from "../timeline.ts";
import { buildActor, scale } from "./Actors.ts";
import { buildItem, buildVehicle } from "./Props.ts";
import { applyLook, sceneries } from "./Sets.ts";

export type Show = {
  key: string; // gleicher Schlüssel, gleicher Inhalt
  plan: EyesPlan;
  target?: EyesTarget; // nur in der Auflösung
  elapsed(): number;
  hidden(): boolean; // Vorhang ganz zu
};

const ringLead = 500; // Vorhang auf, dann der Hinweis

export function mount(
  canvas: HTMLCanvasElement,
  layer: HTMLElement,
  read: () => Show | undefined,
  built: (key: string) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  const report = track("eyes");
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 16 / 9, 0.5, 60);
  const k = kit(true);
  applyLook(renderer, scene, sceneries.party.look);
  const scenery = sceneries.party.build(k);
  scene.add(...scenery);

  // Weicher Schatten als Decal, für alle Objekte dieselbe Textur.
  const shade = texture(128, (c) => {
    const g = c.createRadialGradient(64, 64, 6, 64, 64, 62);
    g.addColorStop(0, "#3a1d12");
    g.addColorStop(1, "#3a1d1200");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  const shadeMaterial = new T.MeshBasicMaterial({ map: shade, transparent: true, opacity: 0.5, depthWrite: false });
  const shadeShape = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const shadow = (w: number) => {
    const mesh = new T.Mesh(shadeShape, shadeMaterial);
    mesh.scale.set(w, 1, w * 0.75);
    return mesh;
  };

  type Content = ReturnType<typeof build>;
  let content: Content | undefined;

  function build(plan: EyesPlan) {
    const set = sets[plan.set];
    const root = new T.Group();
    const items = plan.items.map((item) => {
      const slot = set.slots[item.at];
      const body = buildItem(k, item);
      const g = new T.Group();
      g.position.set(slot.x, slot.y, slot.z);
      g.add(body);
      const ground = slot.on === "wall" || slot.on === "air" ? undefined : shadow(slot.w * 1.25);
      if (ground) {
        ground.position.y = slot.y ? 0.012 : 0.045;
        g.add(ground);
      }
      root.add(g);
      return { item, slot, body, g, ground };
    });
    const actors = plan.actors.map((actor) => {
      const figure = buildActor(k, actor, plan.acts.some((a) => a.kind === "drop" && a.who === actor.who));
      const ground = shadow(1.5);
      root.add(figure.root, ground);
      return { actor, figure, ground };
    });
    const passes = plan.passes.map((pass) => {
      const vehicle = buildVehicle(k, pass);
      root.add(vehicle.root);
      return { pass, vehicle };
    });
    return { root, items, actors, passes };
  }

  // Nur eigene Geometrien: Der Baukasten teilt sich Formen und Materialien über alle Runden.
  function clear() {
    if (!content) return;
    scene.remove(content.root);
    content.root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o.geometry === shadeShape) return;
      o.geometry.dispose();
      if (o.material instanceof T.MeshLambertMaterial && !o.material.vertexColors) o.material.dispose();
    });
    content = undefined;
  }

  const rings: HTMLElement[] = [];
  function mark(count: number) {
    while (rings.length > count) rings.pop()!.remove();
    while (rings.length < count) {
      const el = document.createElement("div");
      el.className = "ey-ring";
      layer.append(el);
      rings.push(el);
    }
  }
  // Weltpunkte der Lösung.
  function spots(target: EyesTarget, c: Content): T.Vector3[] {
    const at = new T.Vector3();
    if (target.type === "items")
      return c.items.filter(({ item }) => target.ids.includes(item.id)).map(({ body, slot }) => body.localToWorld(at.clone().set(0, slot.h * 0.5, 0)));
    if (target.type === "pass") {
      const { vehicle } = c.passes[target.index];
      return vehicle.root.visible ? [vehicle.root.localToWorld(at.clone().set(0, 0.8, 0))] : [];
    }
    const who = target.type === "actor" ? target.who : read()?.plan.acts[target.index].who;
    const found = c.actors.find((a) => a.actor.who === who);
    return found ? [found.figure.root.localToWorld(at.clone().set(0, 1.05, 0))] : [];
  }

  let key = "";
  let idle = 0;
  function draw({ dt, width, height, moving }: Frame) {
    const show = read();
    if (!show) return;
    const fresh = show.key !== key;
    if (fresh) {
      clear();
      key = show.key;
      content = build(show.plan);
      scene.add(content.root);
    }
    if (!content || (!fresh && show.hidden())) return;
    idle += dt;
    const { plan, target } = show;
    const elapsed = show.elapsed();
    const t = target ? replayTime(plan, target, elapsed) : elapsed;
    const { shot, lane } = sets[plan.set];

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
      body.rotation.z = -state.tilt;
      body.position.y = state.tilt ? 0.16 * Math.sin(Math.min(state.tilt, Math.PI / 2)) : 0;
      if (moving && slot.on === "air") {
        body.position.y = 0.05 * Math.sin(idle * 1.3 + item.at);
        body.rotation.z = 0.05 * Math.sin(idle + item.at * 2);
      } else if (moving && slot.on === "pet") {
        body.rotation.y = 0.35 * Math.sin(idle * 0.8 + item.at * 1.9);
        body.position.y = 0.05 * Math.max(0, Math.sin(idle * 3.1 + item.at * 2.3) - 0.4);
      }
    }
    for (const { pass, vehicle } of content.passes) {
      const at = passOf(plan, pass, t);
      vehicle.root.visible = !!at;
      if (at) vehicle.move(at.x, lane.y, lane.z, pass.dir, at.rolled);
    }

    // Ist das Bild schmaler als 16:9, wächst der Bildwinkel, damit am Rand nichts fehlt.
    const aspect = width / height;
    camera.aspect = aspect;
    const tan = Math.tan((shot.fov * Math.PI) / 360) * Math.max(1, 16 / 9 / aspect);
    camera.fov = (Math.atan(tan) * 360) / Math.PI;
    camera.position.set(...shot.from);
    camera.lookAt(...shot.to);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    renderer.render(scene, camera);

    const points = target && elapsed > ringLead ? spots(target, content) : [];
    mark(points.length);
    points.forEach((p, i) => place(rings[i], project(p, camera, width, height)));
    if (fresh) built(key);
  }

  const stop = startLoop(renderer, draw, { maxFps: 60, minQuality: 0.6 });
  return () => {
    stop();
    mark(0);
    release(renderer, scene, [k, shade, shadeMaterial, shadeShape], report);
  };
}
