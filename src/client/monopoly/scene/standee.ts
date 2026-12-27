// Monopoly: Bild-Aufsteller (Spec 3.4). Vorder- und Rückseite tragen das Bild, acht dunklere Lagen dazwischen ergeben eine
// plastische Kante in der Form der Figur.
import * as T from "three";
import { canvasTexture, paint, shrink } from "./canvas.ts";

const maxPixels = 512;
const layers = 8;

export type Cutout = { map: T.CanvasTexture; aspect: number }; // Breite durch Höhe

// Verkleinert das Bild und schneidet den durchsichtigen Rand ab, sonst schwebt die Figur über ihrem Sockel.
export function cutOut(image: HTMLImageElement): Cutout {
  const canvas = shrink(image, maxPixels);
  const { width: w, height: h } = canvas;
  const { data } = canvas.getContext("2d")!.getImageData(0, 0, w, h);
  let [left, top, right, bottom] = [w, h, -1, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < 100) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  if (right < left) throw Error("ist vollständig durchsichtig");
  const [cw, ch] = [right - left + 1, bottom - top + 1];
  // Ein Pixel Rand, damit die Kante beim Verkleinern nicht ausfranst
  const cut = paint(cw + 2, ch + 2, (c) => c.drawImage(canvas, left, top, cw, ch, 1, 1, cw, ch));
  return { map: canvasTexture(cut), aspect: cut.width / cut.height };
}

export function createStandee({ map, aspect }: Cutout, height: number, width: number, depth: number): T.Group {
  const h = Math.min(height, width / aspect);
  const root = new T.Group();
  const sheet = new T.PlaneGeometry(h * aspect, h).translate(0, h / 2, 0);
  // Etwas Eigenlicht: Das Bild soll auch bei Nacht zu erkennen sein.
  const look = { map, alphaTest: 0.4, toneMapped: false, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.3 };
  for (const side of [T.FrontSide, T.BackSide]) {
    // Die Rückseite zeigt dieselbe Fläche von hinten, also gespiegelt: Der Umriss passt.
    const face = new T.Mesh(sheet, new T.MeshLambertMaterial({ ...look, side }));
    face.position.z = side === T.FrontSide ? depth / 2 : -depth / 2;
    face.castShadow = face.receiveShadow = true;
    root.add(face);
  }
  const edge = new T.InstancedMesh(
    sheet,
    new T.MeshLambertMaterial({ map, alphaTest: 0.4, color: "#5b5462", side: T.DoubleSide }),
    layers,
  );
  const at = new T.Matrix4();
  for (let i = 0; i < layers; i++) edge.setMatrixAt(i, at.makeTranslation(0, 0, depth * ((i + 0.5) / layers - 0.5)));
  root.add(edge);
  return root;
}
