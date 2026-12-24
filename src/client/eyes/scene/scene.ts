// Augen auf!: 3D-Bühne am TV (Spec 4.2 und 4.3). Wird per import() geladen, nie auf Handys. Renderer und Baukasten leben
// für die ganze Partie. Inhalt und Kulisse wechseln nur hinter dem geschlossenen Vorhang und werden dabei freigegeben.
// Hält keinen Spielzustand.
import * as T from "three";
import type { EyesPlan, EyesSet, EyesTarget } from "../../../shared/eyes.ts";
import { sets } from "../../../shared/eyesSets.ts";
import { kit, texture } from "../../hunt/models.ts";
import { place, project } from "../../three/anchors.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import { itemOf, passOf, poseOf, replayTime, showsAfter } from "../timeline.ts";
import { buildActor, scale } from "./Actors.ts";
import { buildItem, buildVehicle } from "./Props.ts";
import { applyLook, sceneries } from "./Sets.ts";

export type Show = {
  key: string; // gleicher Schlüssel, gleicher Inhalt
  plan: EyesPlan;
  after?: EyesPlan; // Szene B, nur in der Auflösung eines Vergleichs
  target?: EyesTarget; // nur in der Auflösung
  elapsed(): number;
  hidden(): boolean; // Vorhang ganz zu
};

const ringLead = 500; // Vorhang auf, dann der Hinweis

// Blickrichtung eines Tiers, fest je Platz: So schauen nicht alle geradeaus, und Vorher und Nachher stimmen überein.
const facing = (at: number) => (((at * 37) % 11) / 10 - 0.5) * 1.7;

export function mount(
  canvas: HTMLCanvasElement,
  layer: HTMLElement,
  read: () => Show | undefined,
  built: (key: string) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap; // im Gegensatz zu PCFSoft mit einstellbarer Weichheit
  const report = track("eyes");
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 16 / 9, 0.5, 60);
  const k = kit(true);

  // Kulisse samt Licht. Bleibt stehen, solange die nächste Szene am selben Ort spielt.
  let stage: { set: EyesSet; parts: T.Object3D[]; lights: T.Light[] } | undefined;
  function strike() {
    if (!stage) return;
    for (const part of stage.parts) drop(part);
    for (const light of stage.lights) {
      scene.remove(light);
      light.dispose();
    }
    stage = undefined;
  }
  function setStage(set: EyesSet) {
    if (stage?.set === set) return;
    strike();
    const { look, build } = sceneries[set];
    stage = { set, parts: build(k), lights: applyLook(renderer, scene, look) };
    for (const part of stage.parts) light(part, part.userData.casts === true);
    scene.add(...stage.parts);
  }
  // Alles empfängt Schatten, Wände und Hintergrund werfen aber keinen, sonst läge die Straße dahinter im Dunkeln.
  function light(root: T.Object3D, casts: boolean) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o.geometry === shadeShape) return;
      o.receiveShadow = true;
      o.castShadow = casts;
    });
  }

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

  type Content = ReturnType<typeof build>;
  let contents: Content[] = []; // eine Szene, in der Auflösung eines Vergleichs Vorher und Nachher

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
    light(root, true);
    // Fahrzeuge werfen Schatten, empfangen aber keine: Sonst lägen Ballonschatten quer über dem Bus. Im Freien werfen
    // Ballons deshalb gar keinen.
    for (const { vehicle } of passes) vehicle.root.traverse((o) => (o.receiveShadow = false));
    for (const { slot, g } of items) if (slot.on === "air" && plan.set !== "party") g.traverse((o) => (o.castShadow = false));
    return { plan, root, items, actors, passes };
  }

  // Nur eigene Geometrien: Der Baukasten teilt sich Formen und Materialien über alle Runden.
  function drop(root: T.Object3D) {
    scene.remove(root);
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || o.geometry === shadeShape) return;
      o.geometry.dispose();
      if (o.material.vertexColors) return;
      o.material.map?.dispose();
      o.material.dispose();
    });
  }
  function clear() {
    for (const { root } of contents) drop(root);
    contents = [];
  }

  // „Vorher“ und „Nachher“ in der Auflösung eines Vergleichs
  const caption = document.createElement("strong");
  caption.className = "ey-beat";
  function label(text: string) {
    if (caption.textContent !== text) caption.textContent = text;
    if (text && !caption.isConnected) layer.append(caption);
    else if (!text) caption.remove();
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
    // Bei einer Änderung zeigt der Ring in beiden Bildern auf denselben Platz, bei einer Figur auf deren jeweiligen Ort.
    if (target.type === "change" && target.who === undefined) {
      const changed = contents.flatMap((x) => x.items).find(({ item }) => item.id === target.a);
      return changed ? [at.set(changed.slot.x, changed.slot.y + changed.slot.h * 0.5, changed.slot.z)] : [];
    }
    const who = target.type === "act" ? c.plan.acts[target.index].who : target.who;
    const found = c.actors.find((a) => a.actor.who === who);
    return found ? [found.figure.root.localToWorld(at.clone().set(0, 1.05, 0))] : [];
  }

  let current: Show | undefined;
  let last = 0; // zuletzt gezeigte Zeit
  let idle = 0;
  function draw({ dt, width, height, moving }: Frame) {
    const next = read();
    if (!next) return;
    let fresh = next.key !== current?.key;
    // Solange sich der Vorhang noch schließt, bleibt das alte Bild stehen. Sonst sähe man die neue Szene schon jetzt.
    const closing = fresh && !!current && !next.hidden();
    if (closing) fresh = false;
    else if (fresh) {
      clear();
      setStage(next.plan.set);
      contents = [next.plan, ...(next.after ? [next.after] : [])].map(build);
      for (const { root } of contents) scene.add(root);
    }
    if (!closing) current = next;
    if (!current || (!fresh && !closing && current.hidden())) return;
    idle += dt;
    const { target } = current;
    const elapsed = closing ? last : current.elapsed();
    last = elapsed;
    const after = contents.length > 1 && showsAfter(elapsed, moving);
    contents.forEach(({ root }, i) => (root.visible = i === Number(after)));
    const content = contents[Number(after)];
    const { plan } = content;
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
    for (const { pass, vehicle } of content.passes) {
      const at = passOf(plan, pass, t);
      vehicle.root.visible = !!at;
      if (at) vehicle.move(at.x, lane.y, at.z, pass.dir, at.rolled);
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
    label(contents.length > 1 ? (after ? "Nachher" : "Vorher") : "");
    mark(points.length);
    points.forEach((p, i) => place(rings[i], project(p, camera, width, height)));
    if (fresh) built(current.key);
  }

  const stop = startLoop(renderer, draw, { maxFps: 60, minQuality: 0.6 });
  return () => {
    stop();
    mark(0);
    label("");
    clear();
    strike();
    release(renderer, scene, [k, shade, shadeMaterial, shadeShape], report);
  };
}
