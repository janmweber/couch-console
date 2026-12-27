import { release, track } from "../three/dispose.ts";
import type { SceneLooks } from "../mii/appearance.ts";
import * as T from "three";
import { kit } from "../hunt/models.ts";
import { candidate, presenter } from "./Cast.ts";
import { buildSet } from "./Set.ts";
import type { CastMember } from "./QuizStudio.tsx";

export function mount(canvas: HTMLCanvasElement, cast: () => CastMember[], avatars: SceneLooks) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(20, 1, 0.1, 45);
  const report = track("studio", { signal: avatars.signal, renderer, root: scene });
  scene.background = new T.Color("#090832");
  scene.add(new T.HemisphereLight("#fff4ff", "#e1a8ff", 1.58));
  function sun(
    color: string,
    intensity: number,
    x: number,
    y: number,
    z: number,
  ) {
    const lamp = new T.DirectionalLight(color, intensity);
    lamp.position.set(x, y, z);
    scene.add(lamp);
  }
  sun("#ffe4c1", 2.57, -4, 7, 5);
  sun("#84cfff", 3.9, 3, 4, -5);
  sun("#ff8bd4", 1.83, -5, 2, -3);
  const k = kit(true, avatars);
  const scenery = kit();
  const { floor, shadow, spots } = buildSet(scene, scenery);
  // With a fixed camera only the static set and chair bases are reflected.
  // Capture them once per viewport size, sparing a second render on every frame.
  const reflect = floor.onBeforeRender;
  const skip = () => {};
  const owl = presenter(k);
  owl.root.position.z = -0.6;
  scene.add(owl.root);
  const people = cast();
  const scale = [0, 0.98, 0.94, 0.87, 0.76][Math.ceil(people.length / 2)];
  const toys = people.map(({ seat, character, x }) => {
    const toy = candidate(
      k,
      character,
      -Math.sign(x) * (people.length > 4 ? 0.56 : 1.04),
      false,
      { seat },
    );
    toy.root.scale.setScalar(scale);
    toy.root.position.x = x;
    scene.add(toy.root);
    shadow(x, 0, scale);
    return toy;
  });
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    last = -Infinity;
  let previous: CastMember[] | undefined;
  let quality = 1;
  let slowFrames = 0;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (now - last < 32) return;
    if (now - last <= 80 || motion.matches || document.hidden) slowFrames = 0;
    else if (++slowFrames >= 6) {
      quality = Math.max(0.78, quality - 0.15);
      slowFrames = 0;
    }
    last = now;
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const resolution = Math.min(devicePixelRatio, 1920 / w) * quality;
    if (
      canvas.width !== Math.round(w * resolution) ||
      canvas.height !== Math.round(h * resolution)
    ) {
      renderer.setSize(
        Math.round(w * resolution),
        Math.round(h * resolution),
        false,
      );
      camera.aspect = w / h;
      floor.onBeforeRender = reflect;
      const height = 11.6 / camera.aspect;
      camera.position.set(0, 3.54, 12);
      camera.lookAt(0, 1.65, 0);
      camera.fov =
        (2 * Math.atan(height / (2 * Math.hypot(12, 1.89))) * 180) / Math.PI;
      camera.updateProjectionMatrix();
    }
    if (motion.matches && previous === cast() && floor.onBeforeRender === skip)
      return;
    previous = cast();
    const time = motion.matches ? 0 : now * 0.001;
    owl.pose(time);
    spots.forEach(
      ({ spot, angle }, i) =>
        (spot.rotation.z = angle + 0.082 * Math.sin(time * 0.66 + i)),
    );
    cast().forEach(({ win, answered }, i) =>
      toys[i].pose(time + i * 0.84, win, answered),
    );
    renderer.render(scene, camera);
    floor.onBeforeRender = skip;
  }
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    floor.getRenderTarget().dispose();
    release(renderer, scene, [scenery, k], report);
  };
}
