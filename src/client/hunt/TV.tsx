import * as T from "three";
import { useEffect, useRef, useState } from "react";
import {
  clear,
  delta,
  direction,
  sees,
  type HuntView,
  type Body,
} from "../../shared/fair.ts";
import { foxCover } from "./Cover.ts";
import { kit } from "./models.ts";
import { fair } from "./Fair.ts";
import { plush } from "./Plush.ts";

function stage(canvas: HTMLCanvasElement, get: () => HuntView) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: get().members.length <= 3,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene();
  const k = kit();
  const arena = get().arena;
  const rotate = fair(scene, k, arena);
  const camera = new T.PerspectiveCamera(61, 1, 0.065, 105);
  const dolls = get().members.map((m, i) => {
    const doll = plush(i, k);
    scene.add(doll.group);
    return {
      ...doll,
      seat: m.seat,
      pose: undefined as Body | undefined,
      boom: 3.85,
    };
  });
  const hunters = dolls.slice(1);
  const viewpoint = foxCover(dolls[0].group, arena);
  const columns = hunters.length > 1 ? 2 : 1,
    rows = hunters.length > 2 ? 2 : 1;
  const target = new T.Vector3();
  let last = performance.now(),
    frame = 0,
    quality = 1,
    avg = 0.017,
    next = last + 2200;
  renderer.setScissorTest(true);
  function draw(now: number) {
    const dt = Math.max(0.001, Math.min(0.1, (now - last) / 1000));
    last = now;
    avg += 0.04 * (dt - avg);
    if (now > next) {
      if (avg > 0.032)
        quality = Math.max(
          avg > 0.05 && hunters.length >= 3 ? 0.55 : 0.65,
          quality - 0.14,
        );
      if (avg < 0.019) quality = Math.min(1, quality + 0.08);
      next = now + 2000;
    }
    const scale =
      Math.min(1.4, devicePixelRatio, 1600 / canvas.clientWidth) * quality;
    const w = Math.max(2, Math.round((canvas.clientWidth * scale) / columns)),
      h = Math.max(2, Math.round((canvas.clientHeight * scale) / rows));
    if (canvas.width !== w * columns || canvas.height !== h * rows)
      renderer.setSize(w * columns, h * rows, false);
    camera.aspect = w / h;

    // Clear the unused tile too, to avoid stale compositor damage in a three-camera grid.
    if (hunters.length === 3) {
      renderer.setScissorTest(false);
      renderer.clear();
      renderer.setScissorTest(true);
    }
    const state = get();
    rotate(now / 1000, quality);
    for (const doll of dolls) {
      const b = state.bodies.find((p) => p.seat === doll.seat);
      doll.group.visible = !!b;
      if (!b) {
        doll.pose = undefined;
        continue;
      }
      const p = (doll.pose ??= { ...b });
      // Smooth ordinary packet spacing but never interpolate through a stall.
      const f = clear(p, b, 0, arena) ? 1 - Math.exp(-dt * 22) : 1;
      p.x += (b.x - p.x) * f;
      p.z += (b.z - p.z) * f;
      p.yaw += delta(b.yaw, p.yaw) * f;
      p.speed = b.speed;
      p.dive = b.dive;
      doll.animate(p, now / 1000, dt);
    }
    const fox = dolls[0],
      foxLive = state.bodies.find((b) => b.seat === fox.seat);
    hunters.forEach((doll, i) => {
      const p = doll.pose!;
      const forward = direction(p.yaw);
      const behind = (d: number) => ({
        x: p.x - forward.x * d,
        z: p.z - forward.z * d,
      });
      let range = 4.2;
      while (range > 0.2 && !clear(p, behind(range), 0.37, arena))
        range -= 0.14;
      doll.boom = Math.min(range, doll.boom + dt * 6);
      const eye = behind(doll.boom);
      // In tight quarters look down over the player's shoulder instead of
      // toggling the entire badger off when the boom crosses a threshold.
      const close = Math.max(0, 1 - doll.boom / 2.5);
      const focus = 2.2 + close * 0.48;
      camera.position.set(eye.x, 1.65 + doll.boom * 0.35 + close * 1.56, eye.z);
      target.set(
        p.x + forward.x * focus,
        1.22 - close,
        p.z + forward.z * focus,
      );
      camera.fov = (camera.aspect < 1.1 ? 74 : 61) + close * 17;
      camera.updateProjectionMatrix();
      camera.lookAt(target);
      viewpoint.set(p.x, p.z);
      const live = state.bodies.find((b) => b.seat === p.seat)!;
      fox.group.visible = !!foxLive && sees(live, foxLive, arena);
      const x = (i % columns) * w,
        y = (rows - 1 - Math.floor(i / columns)) * h;
      renderer.setScissor(x, y, w, h);
      renderer.setViewport(x, y, w, h);
      renderer.render(scene, camera);
    });
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) {
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      }
    });
    k.dispose();
    renderer.dispose();
  };
}
export default function TV({ game }: { game: HuntView }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const current = useRef(game);
  current.current = game;
  const [error, setError] = useState(false);
  useEffect(() => {
    try {
      return stage(ref.current!, () => current.current);
    } catch (e) {
      console.error(e);
      setError(true);
    }
  }, []);
  return error ? (
    <p>
      Die 3D-Ansicht braucht WebGL 2. Bitte Hardwarebeschleunigung aktivieren
      und neu laden.
    </p>
  ) : (
    <canvas ref={ref} />
  );
}
