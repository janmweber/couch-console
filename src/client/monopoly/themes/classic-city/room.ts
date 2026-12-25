// classic-city: Holztisch, Licht, Brettsockel und die gemalte Fläche der Brettmitte.
import * as T from "three";
import { baseHeight, centerSize, edge, keepOut } from "../../layout.ts";
import type { ThemeContext, ThemePart } from "../types.ts";

function painted(ctx: ThemeContext, size: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!);
  const map = ctx.own(new T.CanvasTexture(canvas));
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  return map;
}

function planks(color: string) {
  return (c: CanvasRenderingContext2D) => {
    const base = new T.Color(color);
    const tone = new T.Color();
    for (let i = 0; i < 6; i++) {
      const y = (i * 1024) / 6;
      c.fillStyle = "#" + tone.copy(base).multiplyScalar(0.88 + 0.05 * ((i * 5) % 4)).getHexString();
      c.fillRect(0, y, 1024, 1024 / 6 + 1);
      c.strokeStyle = "#0000001c";
      c.lineWidth = 3;
      for (let g = 0; g < 6; g++) {
        const gy = y + 18 + g * 25;
        c.beginPath();
        c.moveTo(0, gy);
        // Eine ganze Welle je Kachel, damit die Wiederholung nahtlos bleibt
        for (let x = 0; x <= 1024; x += 32) c.lineTo(x, gy + 7 * Math.sin((x / 1024) * 2 * Math.PI + i * 2 + g));
        c.stroke();
      }
      c.fillStyle = "#00000040";
      c.fillRect(0, y, 1024, 5);
      c.fillRect((i * 389) % 1024, y, 5, 1024 / 6);
    }
  };
}

export function environment(ctx: ThemeContext): ThemePart & { sun: T.DirectionalLight } {
  const { renderer, scene, palette } = ctx;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  scene.background = new T.Color(palette.table).multiplyScalar(0.55);

  const root = new T.Group();
  const sun = new T.DirectionalLight("#ffedcc", 2.3);
  sun.position.set(-7, 13, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 3;
  sun.shadow.normalBias = 0.04;
  Object.assign(sun.shadow.camera, { left: -9.5, right: 9.5, top: 9.5, bottom: -9.5, near: 1, far: 34 });
  const rim = new T.DirectionalLight("#a9c8ff", 0.7);
  rim.position.set(7, 8, -9);
  root.add(new T.HemisphereLight("#fff4e2", "#c79a72", 1.15), sun, rim);

  const wood = ctx.images.table ?? painted(ctx, 1024, planks(palette.table));
  wood.wrapS = wood.wrapT = T.RepeatWrapping;
  wood.repeat.set(5, 5);
  const table = new T.Mesh(new T.PlaneGeometry(70, 70).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ map: wood }));
  table.position.y = -baseHeight;
  table.receiveShadow = true;
  root.add(table);
  return { root, sun };
}

export function boardFrame(ctx: ThemeContext): ThemePart {
  const { kit: k, palette } = ctx;
  const root = new T.Group();
  const body = new T.Group();
  const rim = 0.5;
  const outer = edge + 2 * rim;
  k.box(body, palette.frame, 0, -baseHeight / 2 - 0.005, 0, outer, baseHeight - 0.01, outer);
  const middle = (edge + rim) / 2 + 0.02;
  for (const s of [-1, 1]) {
    k.box(body, palette.frame, 0, 0.02, s * middle, outer, 0.24, rim, true);
    k.box(body, palette.frame, s * middle, 0.02, 0, rim, 0.24, outer, true);
    k.box(body, palette.accent, 0, 0.142, s * middle, outer - 0.8, 0.012, 0.07);
    k.box(body, palette.accent, s * middle, 0.142, 0, 0.07, 0.012, outer - 0.8);
    for (const t of [-1, 1]) k.tube(body, palette.accent, s * middle, 0.1, t * middle, 0.21, 0.16, 0.16, 24);
  }
  k.batch(body);
  body.traverse((o) => (o.castShadow = o.receiveShadow = true));
  root.add(body);

  // Park, Ringstraße und Würfelplatz von oben, 1 Einheit = 1 Feldbreite
  const ground =
    ctx.images.center ??
    painted(ctx, 2048, (c) => {
      c.scale(2048 / centerSize, 2048 / centerSize);
      c.translate(centerSize / 2, centerSize / 2);
      c.fillStyle = palette.board;
      c.fillRect(-centerSize / 2, -centerSize / 2, centerSize, centerSize);
      // Gemähte Bahnen
      c.fillStyle = "#ffffff12";
      for (let i = 0; i < 9; i += 2) c.fillRect(-centerSize / 2 + i, -centerSize / 2, 1, centerSize);
      const path = (width: number, color: string, dash: number[] = []) => {
        c.strokeStyle = color;
        c.lineWidth = width;
        c.setLineDash(dash);
        c.beginPath();
        c.roundRect(-2.45, -2.3, 4.9, 3.25, 0.5);
        c.stroke();
        c.setLineDash([]);
      };
      path(0.74, "#efe3c8");
      path(0.54, "#5d6270");
      path(0.035, "#fff6dc", [0.2, 0.16]);
      // Zebrastreifen vor dem Park
      c.fillStyle = "#fff6dc";
      for (let i = -3; i <= 3; i++) c.fillRect(i * 0.13 - 0.035, 0.72, 0.07, 0.46);
      // Platz um den Brunnen
      c.fillStyle = "#efe3c8";
      c.beginPath();
      c.arc(0, -0.55, 0.78, 0, 2 * Math.PI);
      c.fill();
      c.fillRect(-0.3, -0.2, 0.6, 0.9);

      const { dice } = keepOut;
      for (const [r, color] of [
        [dice.r, palette.accent],
        [dice.r - 0.07, "#fff3d6"],
        [dice.r - 0.16, "#2f7a5b"],
      ] as const) {
        c.fillStyle = color;
        c.beginPath();
        c.arc(dice.x, dice.z, r, 0, 2 * Math.PI);
        c.fill();
      }
      c.fillStyle = "#00000014";
      for (const { x, z, w, d } of [keepOut.chance, keepOut.chest]) {
        c.beginPath();
        c.roundRect(x - w / 2, z - d / 2, w, d, 0.3);
        c.fill();
      }
    });
  const center = new T.Mesh(
    new T.PlaneGeometry(centerSize, centerSize).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ map: ground, toneMapped: false }),
  );
  center.position.y = 0.012;
  center.receiveShadow = true;
  root.add(center);
  return { root };
}
