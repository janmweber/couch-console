import { release, track } from "../three/dispose.ts";
import type { SceneLooks } from "../mii/appearance.ts";
import * as T from "three";
import { kit, texture } from "../hunt/models.ts";
import { candidate } from "../studio/Cast.ts";
import type { Station } from "./Booths.tsx";

export function mount(canvas: HTMLCanvasElement, read: () => Station[], avatars: SceneLooks) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene();
  const report = track("duel", { signal: avatars.signal, renderer, root: scene });
  // The cabinet panels align with their accessible labels at every resolution.
  const camera = new T.OrthographicCamera(-6, 6, 3.9, -0.6, 0.1, 80);
  camera.position.set(0, 3.35, 20);
  camera.lookAt(0, 0, 0);
  const k = kit(true, avatars);
  const { ball, tube, box, batch } = k;
  scene.add(new T.HemisphereLight("#fffbff", "#f6c1dc", 1.82));
  for (const [x, y, z, power, color] of [
    [-5, 7, 5, 2.1, "#fff4d6"],
    [4, 5, -4, 3.4, "#ffe7f9"],
    [5, 2, 4, 0.64, "#c6ebff"],
  ] as const) {
    const light = new T.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const players = read();
  const ink = "#2f0a1a",
    chrome = "#f9f7ff",
    warm = "#ffd23f";
  // Die Pulte stehen auf 12 Einheiten, die Bühne reicht darüber hinaus bis an die Ränder breiter Fenster.
  const wide = 30;
  const floor = texture(2048, (c) => {
    c.scale(2048 / wide, 2048 / 12);
    c.translate(wide / 2, 6);
    // Durchsichtig, damit der Boden mit dem Hintergrund von Rot auf Grün wechselt.
    c.fillStyle = "#1a040c66";
    c.fillRect(-wide / 2, -6, wide, 12);
    for (const { x, span, color } of players) {
      c.fillStyle = color + "66";
      c.fillRect(x - span * 0.43, 0.5, span * 0.86, 5.5);
      c.save();
      c.translate(x, 0.84);
      c.scale(span * 0.74, 1.14);
      const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      shade.addColorStop(0, "#1a040cd9");
      shade.addColorStop(0.59, "#1a040caa");
      shade.addColorStop(1, "#1a040c00");
      c.fillStyle = shade;
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
  });
  const deck = new T.Mesh(
    new T.PlaneGeometry(wide, 12),
    new T.MeshBasicMaterial({ map: floor, transparent: true }),
  );
  deck.rotation.x = -Math.PI / 2;
  scene.add(deck);
  const props = new T.Group();
  box(props, ink, 0, 0.125, -5.7, wide, 0.25, 0.25);
  box(props, chrome, 0, 0.24, -5.7, wide, 0.09, 0.28);
  for (let i = -40; i <= 40; i++)
    ball(props, warm, i * 0.37, 0.34, -5.7, 0.075);
  scene.add(batch(props));
  const toys = players.map(({ seat, character, x, span, color }) => {
    // Die rechte Hand schlägt auf den Buzzer, ein Gegenstand wechselt in die linke.
    const actor = candidate(k, character, 0, true, { seat, taken: ["rightHand"], hipsHidden: true });
    const scale = Math.min(1.075, span * 0.515);
    actor.root.scale.setScalar(scale);
    actor.root.position.set(x, 1.53 * (1 - scale), 0);
    const booth = new T.Group();
    const w = span * 0.956;
    box(booth, ink, 0, 0.098, 0.8, w * 0.9, 0.2, 0.96, true);
    box(booth, color, 0, 0.635, 0.76, w, 1.055, 1.05, true);
    box(booth, ink, 0, 1.134, 0.76, w * 0.96, 0.137, 0.99, true);
    box(booth, color, 0, 1.199, 0.76, w * 0.914, 0.08, 0.936, true);
    box(booth, chrome, 0, 0.647, 1.283, w * 0.868, 0.758, 0.095, true);
    box(booth, ink, 0, 0.649, 1.336, w * 0.834, 0.68, 0.054, true);
    for (const s of [-1, 1]) {
      box(
        booth,
        chrome,
        s * w * 0.448,
        1.126,
        0.795,
        w * 0.088,
        0.22,
        0.85,
        true,
      );
      for (const y of [0.36, 0.93])
        ball(booth, warm, s * w * 0.458, y, 1.274, 0.035);
    }
    for (let i = -4; i <= 4; i++)
      box(
        booth,
        chrome,
        i * w * 0.088,
        0.139,
        1.286,
        w * 0.043,
        0.055,
        0.022,
        true,
      );
    const bx = -0.405 * scale;
    tube(booth, chrome, bx, 1.261, 0.727, 0.339, 0.067, 0.325, 32);
    tube(booth, ink, bx, 1.306, 0.727, 0.295, 0.062, 0.293, 32);
    const cap = new T.Group();
    tube(cap, "#c41744", 0, 0.038, 0, 0.266, 0.124, 0.262, 32);
    ball(cap, "#ff2856", 0, 0.099, 0, 0.264, 0.098, 0.264);
    ball(cap, "#ffdbd9", -0.101, 0.177, 0.066, 0.059, 0.009, 0.039);
    cap.position.set(bx, 1.31, 0.727);
    batch(booth);
    batch(cap);
    booth.add(cap);
    const lamp = new T.Mesh(
      new T.SphereGeometry(0.078, 12, 8),
      new T.MeshBasicMaterial(),
    );
    lamp.position.set(w * 0.32, 1.265, 0.82);
    booth.add(lamp);
    booth.position.x = x;
    scene.add(actor.root, booth);
    return { actor, cap, lamp, hit: false, when: 0 };
  });
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    last = -Infinity,
    previous: Station[] | undefined;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const state = read();
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    // Höchstens 720 Zeilen, das sind 1920 Punkte über die Breite der Pulte.
    const ratio = Math.min(devicePixelRatio, 720 / clientHeight);
    const w = Math.round(clientWidth * ratio),
      h = Math.round(clientHeight * ratio);
    if (w !== canvas.width || h !== canvas.height || !previous) {
      renderer.setSize(w, h, false);
      // Die Höhe ist fest, in die Breite zeigt die Kamera so viel Bühne, wie das Fenster hergibt.
      camera.right = (2.25 * clientWidth) / clientHeight;
      camera.left = -camera.right;
      camera.updateProjectionMatrix();
    } else if (previous === state && (reduced.matches || now - last < 32)) return;
    previous = state;
    last = now;
    toys.forEach((toy, i) => {
      const { won, early, go, hit: pressed } = state[i];
      const hit = won || early || pressed;
      if (hit && !toy.hit) toy.when = now;
      toy.hit = hit;
      const age = now - toy.when;
      const press = early
        ? 1
        : hit && !reduced.matches
          ? Math.max(0, 1 - Math.max(0, age - 180) / 240)
          : 0;
      toy.cap.position.y = 1.31 - press * 0.112;
      toy.actor.buzz(
        (reduced.matches ? 0 : now / 1000) + i * 0.76,
        press,
        early,
        won,
      );
      toy.lamp.material.color.set(
        early ? "#ff073a" : won ? "#fff193" : go ? "#69ff9d" : "#fff7e2",
      );
    });
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    release(renderer, scene, [k], report);
  };
}
