// UNO: weiche Kontaktschatten und Lichthöfe aus gemalten Verläufen. Der Schattenwurf der Sonne kommt dazu, er allein lässt
// alles, was aufliegt, leicht schweben. Texturen meldet der Aufrufer über `ctx.own` an.
import * as T from "three";
import { canvasTexture, paint } from "../../monopoly/scene/canvas.ts";

type Own = <R extends { dispose(): void }>(resource: R) => R;
export type Spot = { x: number; z: number; w: number; d?: number }; // w und d: ganze Breite und Tiefe

const dark = "#1c0e08"; // warmes Dunkel statt Schwarz

// Weiße Scheibe, die nach außen verschwindet. Die Farbe kommt aus dem Material.
export const softDisc = () =>
  canvasTexture(
    paint(128, 128, (c) => {
      const fade = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      for (const [at, alpha] of [[0, 1], [0.35, 0.8], [0.6, 0.38], [0.82, 0.09], [1, 0]]) fade.addColorStop(at, `rgba(255,255,255,${alpha})`);
      c.fillStyle = fade;
      c.fillRect(0, 0, 128, 128);
    }),
  );

const shadow = (map: T.Texture, opacity: number) =>
  new T.MeshBasicMaterial({ map, color: dark, transparent: true, opacity, depthWrite: false });

// Alle runden Schatten einer Ebene in einem Zeichenaufruf.
export function contactShadows(own: Own, spots: Spot[], y: number, opacity: number) {
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadow(own(softDisc()), opacity), spots.length);
  const matrix = new T.Matrix4();
  spots.forEach(({ x, z, w, d = w }, i) => mesh.setMatrixAt(i, matrix.makeScale(w, 1, d).setPosition(x, y, z)));
  return mesh;
}

// Schatten unter einem Kartenstapel: ein weiches Rechteck, das ringsum etwas übersteht
export function cardShadow(own: Own, w: number, h: number) {
  const edge = 0.17;
  const size = { x: w + 2 * edge, y: h + 2 * edge };
  const px = 128 / size.x;
  const map = own(
    canvasTexture(
      paint(128, Math.round(size.y * px), (c, { width, height }) => {
        const inset = edge * px;
        c.fillStyle = c.shadowColor = "#ffffff";
        c.shadowBlur = inset;
        c.fillRect(inset, inset, width - 2 * inset, height - 2 * inset);
      }),
    ),
  );
  return new T.Mesh(new T.PlaneGeometry(size.x, size.y).rotateX(-Math.PI / 2), shadow(map, 0.5));
}
