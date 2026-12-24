// Augen auf!: Markierungen der Auflösung als HTML über der Bühne, für 3D und 2D gleich: Nummern, Ringe, Lichtkegel,
// Beschriftungen und die Überschrift „Vorher“ / „Nachher“.
import { place } from "../three/anchors.ts";
import type { Mark } from "./reveal.ts";

export type Placed = Pick<Mark, "id" | "kind" | "text" | "spot"> & { x: number; y: number; w: number; h: number }; // CSS-Pixel
export type Caption = "Vorher" | "Nachher";
type Live = { el: HTMLElement; tag: HTMLElement; half: number };

const edge = 14; // Abstand der Beschriftung zum Bildrand

const put = (el: HTMLElement, name: string, value: string) => {
  if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
};
const px = (v: number) => Math.round(v) + "px";

export function markLayer(layer: HTMLElement) {
  const live = new Map<string, Live>();
  const beat = document.createElement("strong");
  beat.className = "ey-beat";
  const spot = document.createElement("div");
  spot.className = "ey-spot";

  function create(id: string): Live {
    const el = document.createElement("div");
    const tag = document.createElement("strong");
    el.className = "ey-mark";
    tag.className = "ey-tag";
    el.append(tag);
    layer.append(el);
    const entry = { el, tag, half: 0 };
    live.set(id, entry);
    return entry;
  }

  return {
    show(marks: readonly Placed[], width: number, height: number, caption?: Caption) {
      for (const [id, { el }] of live)
        if (!marks.some((m) => m.id === id)) {
          el.remove();
          live.delete(id);
        }
      for (const m of marks) {
        const entry = live.get(m.id) ?? create(m.id);
        const { el, tag } = entry;
        if (el.dataset.kind !== m.kind) el.dataset.kind = m.kind;
        const text = m.text ?? "";
        if (tag.textContent !== text) {
          tag.textContent = text;
          tag.hidden = !text;
          entry.half = tag.offsetWidth / 2; // nur bei neuem Text messen, nicht in jedem Bild
        }
        place(el, { x: m.x, y: m.y, visible: m.x >= 0 && m.x <= width && m.y >= 0 && m.y <= height });
        if (m.kind === "number") continue;
        put(el, "--w", px(m.w));
        put(el, "--h", px(m.h));
        // Die Beschriftung bleibt im Bild: zur Seite gerückt oder, wenn unten kein Platz ist, über dem Ring.
        const min = entry.half + edge;
        put(tag, "--shift", px(Math.max(min, Math.min(width - min, m.x)) - m.x));
        el.toggleAttribute("data-up", m.y + m.h / 2 > height * 0.88);
      }
      const lit = marks.find((m) => m.spot);
      if (lit) {
        if (!spot.isConnected) layer.prepend(spot);
        place(spot, { x: lit.x, y: lit.y, visible: true });
        put(spot, "--r", px(Math.max(lit.w, lit.h) * 0.62));
      } else spot.remove();
      if (!caption) return beat.remove();
      if (beat.textContent !== caption) {
        beat.textContent = caption;
        beat.toggleAttribute("data-after", caption === "Nachher");
      }
      if (!beat.isConnected) layer.append(beat);
    },
    clear() {
      for (const { el } of live.values()) el.remove();
      live.clear();
      spot.remove();
      beat.remove();
    },
  };
}
