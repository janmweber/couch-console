import { place, type Point } from "../../three/anchors.ts";
import type { Frame } from "../../three/loop.ts";

type Box = { x: number; y: number; w: number; h: number };
const gap = 4;
const recheckMs = 400;

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;

// Rückt die HUD-Schilder an ihre 3D-Punkte. Überlappende Schilder weichen einander und allen HUD-Flächen mit
// `data-solid` auf dem kürzesten Weg aus. Das Ausweichen gleitet, damit nichts springt.
export function labelLayout() {
  const sizes = new WeakMap<Element, { key: string; w: number; h: number }>();
  const shifts = new WeakMap<Element, { x: number; y: number }>();
  let solids: Box[] = [];
  let checked = -Infinity;

  // Größe nur messen, wenn sich Inhalt oder Bildgröße ändern.
  function measure(el: HTMLElement, width: number) {
    const key = width + "|" + el.textContent;
    let size = sizes.get(el);
    if (size?.key !== key) sizes.set(el, (size = { key, w: el.offsetWidth, h: el.offsetHeight }));
    return size;
  }

  function settle(box: Box, placed: readonly Box[], width: number, height: number) {
    box.x = Math.max(gap, Math.min(width - gap - box.w, box.x));
    box.y = Math.max(gap, Math.min(height - gap - box.h, box.y));
    const back = new Set<string>(); // nie dorthin zurück, woher das Schild gerade kam
    for (let n = 0; n < 10; n++) {
      const hit = placed.find((other) => overlap(box, other));
      if (!hit) return;
      const ways = [
        { to: "left", from: "right", x: hit.x - gap - box.w, y: box.y },
        { to: "right", from: "left", x: hit.x + hit.w + gap, y: box.y },
        { to: "up", from: "down", x: box.x, y: hit.y - gap - box.h },
        { to: "down", from: "up", x: box.x, y: hit.y + hit.h + gap },
      ].filter((w) => !back.has(w.to) && w.x >= 0 && w.y >= 0 && w.x + box.w <= width && w.y + box.h <= height);
      if (!ways.length) return;
      const cost = (w: { x: number; y: number }) => Math.abs(w.x - box.x) + Math.abs(w.y - box.y);
      const best = ways.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      back.add(best.from);
      box.x = best.x;
      box.y = best.y;
    }
  }

  return (root: HTMLElement | null, pointOf: (key: string) => Point | undefined, frame: Frame) => {
    if (!root) return;
    const { now, dt, width, height, moving } = frame;
    if (!moving || now - checked > recheckMs) {
      checked = now;
      solids = [...(root.parentElement?.querySelectorAll("[data-solid]") ?? [])].map((el) => {
        const { x, y, width: w, height: h } = el.getBoundingClientRect();
        return { x, y, w, h };
      });
    }
    const placed = [...solids];
    for (const el of root.children) {
      if (!(el instanceof HTMLElement)) continue;
      const point = el.dataset.anchor ? pointOf(el.dataset.anchor) : undefined;
      if (!point?.visible) {
        shifts.delete(el);
        place(el, { x: point?.x ?? 0, y: point?.y ?? 0, visible: false });
        continue;
      }
      // `data-mid`: Schild liegt mittig auf dem Punkt, sonst steht es darüber.
      const { w, h } = measure(el, width);
      const [left, top] = [point.x - w / 2, point.y - ("mid" in el.dataset ? h / 2 : h)];
      const box = { x: left, y: top, w, h };
      settle(box, placed, width, height);
      placed.push(box);
      const goal = { x: box.x - left, y: box.y - top };
      const shift = shifts.get(el);
      const k = shift && moving ? 1 - Math.exp(-dt * 9) : 1;
      const next = shift
        ? { x: shift.x + (goal.x - shift.x) * k, y: shift.y + (goal.y - shift.y) * k }
        : goal;
      shifts.set(el, next);
      place(el, { x: point.x + next.x, y: point.y + next.y, visible: true });
    }
  };
}
