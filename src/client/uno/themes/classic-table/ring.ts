// classic-table: Richtungsring. Zwölf Pfeile laufen in Spielrichtung, beim Wechsel überschlagen sie sich und laufen zurück.
import * as T from "three";
import { canvasTexture, paint } from "../../../monopoly/scene/canvas.ts";
import { softDisc } from "../../scene/shade.ts";
import type { ThemeContext, ThemePart } from "../types.ts";

const count = 12;
const flipS = 0.35;
const speed = 0.32; // rad je Sekunde
const soft = 0.2; // so weit läuft das Band innen und außen aus
const thick = 0.05; // Höhe der Pfeile samt Fase

// Band mit weichem Schein und feinen Linien an beiden Rändern, von oben gesehen. Die Farbe kommt aus dem Material.
function bandArt(inner: number, outer: number) {
  const px = 256 / (outer + soft);
  return paint(512, 512, (c) => {
    const fade = c.createRadialGradient(256, 256, 0, 256, 256, 256);
    const stops = [[inner - soft, 0], [inner, 0.4], [(inner + outer) / 2, 0.8], [outer, 0.4], [outer + soft, 0]];
    for (const [r, alpha] of stops) fade.addColorStop(Math.min(1, (r * px) / 256), `rgba(255,255,255,${alpha})`);
    c.fillStyle = fade;
    c.fillRect(0, 0, 512, 512);
    c.strokeStyle = "#ffffff";
    c.lineWidth = 2.5;
    for (const r of [inner, outer]) {
      c.beginPath();
      c.arc(256, 256, r * px, 0, 2 * Math.PI);
      c.stroke();
    }
  });
}

export function directionRing({ layout, palette, own }: ThemeContext): ThemePart {
  const { ring, tableHeight, around } = layout;
  const root = new T.Group();
  root.position.y = tableHeight + 0.012;

  const glow = new T.MeshBasicMaterial({
    map: own(canvasTexture(bandArt(ring.inner, ring.outer))),
    color: palette.accent,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const band = new T.Mesh(new T.RingGeometry(ring.inner - soft, ring.outer + soft, 96).rotateX(-Math.PI / 2), glow);
  band.renderOrder = -1; // unter dem Schein der Pfeile
  // Schlanker Winkel in Richtung +x mit runder Fase, liegt flach
  const shape = new T.Shape();
  const [w, h] = [0.15, 0.115];
  shape.moveTo(-w, h);
  shape.lineTo(-w * 0.15, h);
  shape.lineTo(w, 0);
  shape.lineTo(-w * 0.15, -h);
  shape.lineTo(-w, -h);
  shape.lineTo(w * 0.05, 0);
  const bevel = 0.014;
  const body = new T.ExtrudeGeometry(shape, { depth: thick - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 })
    .translate(0, 0, bevel - thick / 2)
    .rotateX(-Math.PI / 2);
  // Leuchtet zum größten Teil selbst, damit die Farbe in jeder Stimmung stimmt. Das Licht zeichnet nur die Kanten.
  const metal = new T.MeshLambertMaterial({ toneMapped: false });
  const arrows = new T.InstancedMesh(body, metal, count);
  const shine = new T.MeshBasicMaterial({ map: own(softDisc()), transparent: true, depthWrite: false, toneMapped: false });
  const halos = new T.InstancedMesh(new T.PlaneGeometry(0.62, 0.5).rotateX(-Math.PI / 2), shine, count);
  arrows.frustumCulled = halos.frustumCulled = false;
  root.add(band, halos, arrows);

  const dummy = new T.Object3D();
  const target = new T.Color();
  const white = new T.Color("#ffffff");
  let turn = 0;
  let sense: number | undefined; // −1 … 1, geht beim Wechsel durch die Null
  return {
    root,
    update(dt, { direction, color, flash, moving }) {
      sense ??= direction;
      const most = moving ? (2 / flipS) * dt : 2;
      sense += Math.max(-most, Math.min(most, direction - sense));
      if (moving) turn += sense * speed * (1 + 3 * flash) * dt;
      target.set(color?.hex ?? palette.accent);
      glow.color.lerp(target, moving ? 1 - Math.exp(-dt * 10) : 1);
      glow.opacity = 0.7 + 0.3 * flash;
      shine.color.copy(glow.color).lerp(white, 0.35 + 0.4 * flash);
      shine.opacity = 0.55 + 0.35 * flash;
      metal.emissive.copy(glow.color).lerp(white, 0.5 + 0.5 * flash);
      metal.color.copy(metal.emissive).multiplyScalar(0.3);
      metal.emissive.multiplyScalar(0.68);
      const over = ((1 - sense) * Math.PI) / 2; // halber Überschlag um die Achse zur Tischmitte
      const high = 0.004 + thick / 2 + w * Math.abs(Math.sin(over)); // ohne in den Filz zu tauchen
      for (let i = 0; i < count; i++) {
        const angle = turn + (i / count) * 2 * Math.PI;
        const { x, z } = around(angle, (ring.inner + ring.outer) / 2);
        dummy.position.set(x, 0.003, z);
        dummy.rotation.set(0, -angle, 0);
        dummy.updateMatrix();
        halos.setMatrixAt(i, dummy.matrix);
        dummy.position.y = high;
        dummy.rotation.z = over;
        dummy.updateMatrix();
        arrows.setMatrixAt(i, dummy.matrix);
      }
      arrows.instanceMatrix.needsUpdate = halos.instanceMatrix.needsUpdate = true;
    },
  };
}
