import type { WebGLRenderer } from "three";

// Gemeinsame Renderschleife der TV-Szenen: höchstens ~30 fps, Pause bei verborgenem Tab,
// dynamische Auflösung nach langsamen Frames, begrenztes Pixelverhältnis, Reduced Motion.
export type Frame = {
  now: number; // ms, performance.now()
  dt: number; // s seit dem letzten gezeichneten Frame, höchstens 0,1
  width: number; // CSS-Pixel der Canvas
  height: number;
  resized: boolean;
  moving: boolean; // false bei prefers-reduced-motion
};
export type LoopOptions = {
  maxFps?: number;
  minQuality?: number;
  maxPixelRatio?: number;
  // Bei Reduced Motion wird nur gezeichnet, wenn sich dieser Schlüssel ändert (z. B. die View).
  key?: () => unknown;
};

export function startLoop(
  renderer: WebGLRenderer,
  draw: (frame: Frame) => void,
  { maxFps = 30, minQuality = 0.78, maxPixelRatio = 1.5, key }: LoopOptions = {},
) {
  const canvas = renderer.domElement;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const gap = 1000 / maxFps - 1.5;
  let id = 0;
  let last = -Infinity;
  let quality = 1;
  let slow = 0;
  let shownKey: unknown = Symbol();
  function tick(now: number) {
    id = requestAnimationFrame(tick);
    if (now - last < gap || document.hidden) return;
    if (now - last <= 80 || motion.matches) slow = 0;
    else if (++slow >= 6) {
      quality = Math.max(minQuality, quality - 0.11);
      slow = 0;
    }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, maxPixelRatio, 1920 / width) * quality;
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    const resized = canvas.width !== w || canvas.height !== h;
    if (resized) renderer.setSize(w, h, false);
    const moving = !motion.matches;
    if (!moving && !resized && key) {
      const k = key();
      if (k === shownKey) return;
      shownKey = k;
    }
    draw({ now, dt, width, height, resized, moving });
  }
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}
