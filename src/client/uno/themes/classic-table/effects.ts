// classic-table: Lichtwelle bei besonderen Karten, vom Auslöser oder zum Ziel. Eigene Effekte je Karte folgen in M3.
import * as T from "three";
import type { EffectContext, EffectKind, ThemePart } from "../types.ts";

const seconds = 0.9;

export function effectOf(kind: EffectKind, ctx: EffectContext): (ThemePart & { seconds: number }) | void {
  if (!ctx.moving) return;
  const { from, to, color, amount = 1, palette, layout } = ctx;
  const spot = kind === "plus2" || kind === "plus4" || kind === "skip" || kind === "caught" ? (to ?? from) : from;
  const root = new T.Group();
  root.position.set(spot.x, Math.max(spot.y, layout.tableHeight) + 0.03, spot.z);
  const waves = Math.min(3, 1 + Math.floor(amount / 3));
  const shape = new T.RingGeometry(0.82, 1, 64).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: waves }, () => {
    const material = new T.MeshBasicMaterial({
      color: color ?? palette.accent,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: T.DoubleSide,
      toneMapped: false,
    });
    const mesh = new T.Mesh(shape, material);
    root.add(mesh);
    return { mesh, material };
  });
  const reach = kind === "win" || kind === "wild" || kind === "uno" || kind === "rotate" ? 2.6 : 1.5;
  let age = 0;
  return {
    root,
    seconds,
    update(dt) {
      age += dt;
      rings.forEach(({ mesh, material }, i) => {
        const p = Math.max(0, Math.min(1, (age - i * 0.14) / (seconds - 0.3)));
        mesh.scale.setScalar(0.3 + reach * (1 - (1 - p) ** 2));
        material.opacity = p ? 0.85 * (1 - p) : 0;
      });
    },
  };
}
