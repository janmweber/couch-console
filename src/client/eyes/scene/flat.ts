// Augen auf!: 2D-Bühne für Fernseher ohne WebGL (Spec 4.4). Zeigt denselben Bauplan mit denselben Bauteilen wie die
// 3D-Bühne, gerechnet in raster.ts. Die Kulisse entsteht einmal je Szene, jedes Ding ist ein eigenes Bild und wird nur neu
// gerechnet, wenn es sich bewegt.
import * as T from "three";
import type { EyesSet } from "../../../shared/eyes.ts";
import { sets } from "../../../shared/eyesSets.ts";
import { markLayer } from "../marks.ts";
import { counted, cropOf, fading, locate, marksOf, swell } from "../reveal.ts";
import { follow, type MountShow } from "../show.ts";
import { replayTime, restTime, showsAfter } from "../timeline.ts";
import { workshop, type Content } from "./content.ts";
import { H, raster, visibleMeshes, W, type Sprite, type View } from "./raster.ts";
import { sceneries } from "./Sets.ts";

const gap = 1000 / 30 - 1.5; // höchstens 30 Bilder je Sekunde
type Thing = { roots: T.Object3D[]; at: T.Object3D; id?: number; state?: number; sprite?: Sprite };

// Ändert sich, sobald sich irgendein sichtbares Teil bewegt.
function stateOf(meshes: readonly T.Mesh[]) {
  let hash = meshes.length;
  for (const mesh of meshes) for (const v of mesh.matrixWorld.elements) hash = (Math.imul(hash, 31) + Math.round(v * 2000)) | 0;
  return hash;
}

export const mount: MountShow = (canvas, layer, read, built) => {
  const c = canvas.getContext("2d");
  if (!c) throw new Error("Keine 2D-Canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const shop = workshop();
  const marks = markLayer(layer);
  const following = follow(read);

  let stage: { set: EyesSet; view: View; sprite: Sprite } | undefined;
  function setStage(set: EyesSet) {
    if (stage?.set === set) return;
    stage = undefined;
    const { shot } = sets[set];
    const { look, build } = sceneries[set];
    const camera = new T.PerspectiveCamera(shot.fov, W / H, 0.5, 60);
    camera.position.set(...shot.from);
    camera.lookAt(...shot.to);
    camera.updateMatrixWorld();
    const view: View = {
      matrix: new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      sun: new T.Vector3(...look.sun.from).normalize(),
    };
    const parts = build(shop.k);
    for (const part of parts) part.updateMatrixWorld(true);
    const sprite = raster(parts.flatMap((part) => visibleMeshes(part)), view, { back: look.back });
    for (const part of parts) shop.drop(part);
    if (sprite) stage = { set, view, sprite };
  }

  let scenes: { content: Content; things: Thing[] }[] = [];
  function clear() {
    for (const { content } of scenes) shop.drop(content.root);
    scenes = [];
  }
  const collect = (content: Content): Thing[] => [
    ...content.passes.map(({ vehicle }) => ({ roots: [vehicle.root], at: vehicle.root })),
    ...content.items.map(({ item, g }) => ({ roots: [g], at: g, id: item.id })),
    ...content.actors.map(({ figure, ground }) => ({ roots: [ground, figure.root], at: figure.root })),
  ];

  // Rechnet neu, was sich bewegt hat. Meldet, ob es etwas gab.
  function refresh({ content, things }: (typeof scenes)[number]) {
    let changed = false;
    content.root.updateMatrixWorld(true);
    for (const thing of things) {
      const meshes = thing.roots.flatMap((root) => visibleMeshes(root));
      const state = stateOf(meshes);
      if (state === thing.state) continue;
      thing.state = state;
      thing.sprite = meshes.length ? raster(meshes, stage!.view, { behind: stage!.sprite.depth }) : undefined;
      changed = true;
    }
    return changed;
  }

  let painted = ""; // was auf der Canvas steht
  function draw() {
    const now = following();
    if (!now) return;
    const { show, fresh, elapsed } = now;
    const moving = !motion.matches;
    if (fresh) {
      clear();
      setStage(show.plan.set);
      scenes = [show.plan, ...(show.after ? [show.after] : [])].map((plan) => {
        const content = shop.build(plan);
        return { content, things: collect(content) };
      });
      painted = "";
      // „Nachher“ schon hinter dem Vorhang rechnen, sonst stockte der erste Wechsel.
      if (stage && scenes[1]) {
        shop.dress(scenes[1].content, { t: restTime, idle: 0, moving: false });
        refresh(scenes[1]);
      }
    }
    if (!stage) return;
    const { target } = show;
    const solution = target && { ...show, target };
    const after = scenes.length > 1 && showsAfter(elapsed, moving);
    const current = scenes[Number(after)];
    const { content, things } = current;
    const { plan } = content;
    const order = counted(plan, target);
    shop.dress(content, {
      t: target ? replayTime(plan, target, elapsed) : elapsed,
      idle: 0,
      moving: false, // Wippen und Blinzeln kosteten hier ein neues Bild je Figur
      size: moving && order.length ? (id) => (order.includes(id) ? swell(order.indexOf(id), order.length, elapsed) : 1) : undefined,
      only: target?.type === "pass" ? target.index : undefined,
    });
    const changed = refresh(current);

    const crop = solution ? cropOf(solution, elapsed, moving) : { x: 0, y: 0, half: 1 };
    const pale = order.length ? fading(elapsed) : 0;
    const key = [Number(after), crop.x.toFixed(4), crop.y.toFixed(4), crop.half.toFixed(4), pale.toFixed(2)].join();
    if (changed || key !== painted) {
      painted = key;
      const zoom = canvas.width / W / crop.half;
      c!.setTransform(zoom, 0, 0, zoom, (-(crop.x + 1 - crop.half) / 2) * W * zoom, (-(1 - crop.y - crop.half) / 2) * H * zoom);
      c!.globalAlpha = 1;
      c!.drawImage(stage.sprite.canvas, 0, 0);
      // Von hinten nach vorn
      const sorted = things.filter((x) => x.sprite).sort((a, b) => a.at.position.z - b.at.position.z);
      for (const { sprite, id } of sorted) {
        c!.globalAlpha = id !== undefined && order.includes(id) ? 1 : 1 - 0.68 * pale;
        c!.drawImage(sprite!.canvas, sprite!.x, sprite!.y);
      }
    }

    // Das Bild bleibt 16:9 und liegt mittig im Rahmen (`object-fit: contain`).
    const { clientWidth: width, clientHeight: height } = canvas;
    if (width && height) {
      const wide = Math.min(width, (height * 16) / 9);
      const high = (wide * 9) / 16;
      const found = solution ? marksOf(solution, elapsed, after) : [];
      marks.show(
        found.map((m) => {
          const at = locate(sets[plan.set].shot, m, crop, wide, high);
          return { ...m, ...at, x: at.x + (width - wide) / 2, y: at.y + (height - high) / 2 };
        }),
        width,
        height,
        scenes.length > 1 ? (after ? "Nachher" : "Vorher") : undefined,
      );
    }
    if (fresh) built(show.key);
  }

  let id = 0;
  let last = -Infinity;
  function tick(now: number) {
    id = requestAnimationFrame(tick);
    if (now - last < gap || document.hidden) return;
    last = now;
    draw();
  }
  id = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(id);
    marks.clear();
    clear();
    stage = undefined;
    shop.dispose();
    canvas.width = canvas.height = 0;
  };
};
