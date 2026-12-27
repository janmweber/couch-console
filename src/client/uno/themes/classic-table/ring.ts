// classic-table: Richtungsring. Zwölf Pfeile laufen in Spielrichtung, beim Wechsel kippen sie um und laufen zurück.
import * as T from "three";
import type { ThemeContext, ThemePart } from "../types.ts";

const count = 12;
const flipS = 0.35;
const speed = 0.32; // rad je Sekunde

export function directionRing({ layout, palette }: ThemeContext): ThemePart {
  const { ring, tableHeight, around } = layout;
  const root = new T.Group();
  root.position.y = tableHeight + 0.012;

  const glow = new T.MeshBasicMaterial({ color: palette.accent, transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false });
  const band = new T.Mesh(new T.RingGeometry(ring.inner, ring.outer, 96).rotateX(-Math.PI / 2), glow);
  // Pfeil in Richtung +x, liegt flach
  const shape = new T.Shape();
  const [w, h] = [0.16, 0.13];
  shape.moveTo(-w, h);
  shape.lineTo(0, h);
  shape.lineTo(w, 0);
  shape.lineTo(0, -h);
  shape.lineTo(-w, -h);
  shape.lineTo(-w * 0.1, 0);
  const paint = new T.MeshBasicMaterial({ color: "#ffffff", side: T.DoubleSide, toneMapped: false });
  const arrows = new T.InstancedMesh(new T.ShapeGeometry(shape).rotateX(-Math.PI / 2), paint, count);
  arrows.position.y = 0.006;
  arrows.frustumCulled = false;
  root.add(band, arrows);

  const dummy = new T.Object3D();
  const target = new T.Color();
  const white = new T.Color("#ffffff");
  let turn = 0;
  let sense: number | undefined; // −1 … 1, kippt beim Wechsel durch die Null
  return {
    root,
    update(dt, { direction, color, flash, moving }) {
      sense ??= direction;
      const most = moving ? (2 / flipS) * dt : 2;
      sense += Math.max(-most, Math.min(most, direction - sense));
      if (moving) turn += sense * speed * (1 + 3 * flash) * dt;
      target.set(color?.hex ?? palette.accent);
      glow.color.lerp(target, moving ? 1 - Math.exp(-dt * 10) : 1);
      glow.opacity = 0.5 + 0.45 * flash;
      paint.color.copy(glow.color).lerp(white, 0.55 + 0.45 * flash);
      for (let i = 0; i < count; i++) {
        const angle = turn + (i / count) * 2 * Math.PI;
        const { x, z } = around(angle, (ring.inner + ring.outer) / 2);
        dummy.position.set(x, 0, z);
        dummy.rotation.y = -angle;
        dummy.scale.set(Math.abs(sense) < 0.02 ? 0.02 : sense, 1, 1);
        dummy.updateMatrix();
        arrows.setMatrixAt(i, dummy.matrix);
      }
      arrows.instanceMatrix.needsUpdate = true;
    },
  };
}
