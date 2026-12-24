// Augen auf!: 3D-Bühne am TV (Spec 4.2 und 4.3). Wird per import() geladen, nie auf Handys. Renderer und Baukasten leben
// für die ganze Partie. Inhalt und Kulisse wechseln nur hinter dem geschlossenen Vorhang und werden dabei freigegeben.
// Hält keinen Spielzustand.
import * as T from "three";
import type { EyesSet } from "../../../shared/eyes.ts";
import { sets } from "../../../shared/eyesSets.ts";
import { release, track } from "../../three/dispose.ts";
import { startLoop, type Frame } from "../../three/loop.ts";
import { markLayer } from "../marks.ts";
import { counted, cropOf, fading, locate, margins, marksOf, swell } from "../reveal.ts";
import { follow, type MountShow } from "../show.ts";
import { replayTime, showsAfter } from "../timeline.ts";
import { workshop, type Content } from "./content.ts";
import { applyLook, sceneries } from "./Sets.ts";

export const mount: MountShow = (canvas, layer, read, built) => {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap; // im Gegensatz zu PCFSoft mit einstellbarer Weichheit
  const report = track("eyes");
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 16 / 9, 0.5, 60);
  const shop = workshop();
  const marks = markLayer(layer);
  const following = follow(read);

  // Kulisse samt Licht. Bleibt stehen, solange die nächste Szene am selben Ort spielt.
  let stage: { set: EyesSet; parts: T.Object3D[]; lights: T.Light[] } | undefined;
  function strike() {
    if (!stage) return;
    for (const part of stage.parts) shop.drop(part);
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
    stage = { set, parts: build(shop.k), lights: applyLook(renderer, scene, look) };
    for (const part of stage.parts) light(part, part.userData.casts === true);
    scene.add(...stage.parts);
  }
  // Alles empfängt Schatten, Wände und Hintergrund werfen aber keinen, sonst läge die Straße dahinter im Dunkeln.
  function light(root: T.Object3D, casts: boolean) {
    root.traverse((o) => {
      if (!(o instanceof T.Mesh) || shop.isShade(o)) return;
      o.receiveShadow = true;
      o.castShadow = casts;
    });
  }

  let contents: Content[] = []; // eine Szene, in der Auflösung eines Vergleichs Vorher und Nachher
  function build(plan: Content["plan"]) {
    const content = shop.build(plan);
    light(content.root, true);
    // Fahrzeuge werfen Schatten, empfangen aber keine: Sonst lägen Ballonschatten quer über dem Bus. Im Freien werfen
    // Ballons deshalb gar keinen.
    for (const { vehicle } of content.passes) vehicle.root.traverse((o) => (o.receiveShadow = false));
    for (const { slot, g } of content.items)
      if (slot.on === "air" && plan.set !== "party") g.traverse((o) => (o.castShadow = false));
    return content;
  }
  function clear() {
    unfade();
    for (const { root } of contents) shop.drop(root);
    contents = [];
  }

  // Beim Zählen verblasst alles Übrige: Es bekommt so lange ein gemeinsames blasses Material.
  const pale = new T.MeshLambertMaterial({ vertexColors: true });
  const [plain, washed, glow] = [new T.Color("#ffffff"), new T.Color("#8c8784"), new T.Color("#a89f9b")];
  let faded: { mesh: T.Mesh; material: T.Material | T.Material[] }[] = [];
  function unfade() {
    for (const { mesh, material } of faded) mesh.material = material;
    faded = [];
  }
  function fade(content: Content, keep: readonly number[], amount: number) {
    if (!keep.length || amount <= 0) return unfade();
    pale.color.lerpColors(plain, washed, amount);
    pale.emissive.copy(glow).multiplyScalar(amount);
    if (faded.length) return;
    const others = [
      ...content.items.filter(({ item }) => !keep.includes(item.id)).map(({ body }) => body),
      ...content.actors.map(({ figure }) => figure.root),
    ];
    for (const root of others)
      root.traverse((o) => {
        if (!(o instanceof T.Mesh) || !o.material.vertexColors) return;
        faded.push({ mesh: o, material: o.material });
        o.material = pale;
      });
  }

  let idle = 0;
  function draw({ dt, width, height, moving }: Frame) {
    const now = following();
    if (!now) return;
    const { show, fresh, elapsed } = now;
    if (fresh) {
      clear();
      setStage(show.plan.set);
      contents = [show.plan, ...(show.after ? [show.after] : [])].map(build);
      for (const { root } of contents) scene.add(root);
    }
    idle += dt;
    const { target } = show;
    const solution = target && { ...show, target };
    const after = contents.length > 1 && showsAfter(elapsed, moving);
    contents.forEach(({ root }, i) => (root.visible = i === Number(after)));
    const content = contents[Number(after)];
    const { plan } = content;
    const { shot } = sets[plan.set];
    const order = counted(plan, target);
    shop.dress(content, {
      t: target ? replayTime(plan, target, elapsed) : elapsed,
      idle,
      moving,
      size: moving && order.length ? (id) => (order.includes(id) ? swell(order.indexOf(id), order.length, elapsed) : 1) : undefined,
      only: target?.type === "pass" ? target.index : undefined,
    });
    fade(content, order, fading(elapsed));

    // Ist das Bild schmaler als 16:9, wächst der Bildwinkel, damit am Rand nichts fehlt.
    const edge = margins(width, height);
    camera.fov = (Math.atan(Math.tan((shot.fov * Math.PI) / 360) / edge.y) * 360) / Math.PI;
    camera.position.set(...shot.from);
    camera.lookAt(...shot.to);
    // Die Auflösung zeigt einen Ausschnitt desselben Bildes. Die Kamera bleibt stehen und schaut nie hinter die Kulisse.
    const crop = solution ? cropOf(solution, elapsed, moving) : { x: 0, y: 0, half: 1 };
    const left = (crop.x * edge.x + 1 - crop.half) / 2;
    const top = (1 - crop.y * edge.y - crop.half) / 2;
    camera.setViewOffset(width, height, left * width, top * height, crop.half * width, crop.half * height);
    camera.updateMatrixWorld();
    renderer.render(scene, camera);

    const found = solution ? marksOf(solution, elapsed, after) : [];
    marks.show(
      found.map((m) => ({ ...m, ...locate(shot, m, crop, width, height) })),
      width,
      height,
      contents.length > 1 ? (after ? "Nachher" : "Vorher") : undefined,
    );
    if (fresh) built(show.key);
  }

  const stop = startLoop(renderer, draw, { maxFps: 60, minQuality: 0.6 });
  return () => {
    stop();
    marks.clear();
    clear();
    strike();
    release(renderer, scene, [shop, pale], report);
  };
};
