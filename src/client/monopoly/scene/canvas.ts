// Monopoly: gemalte Texturen und eingepasste Bilder.
import * as T from "three";

export function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void) {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [width, height];
  draw(canvas.getContext("2d")!, canvas);
  return canvas;
}

export function canvasTexture(canvas: HTMLCanvasElement) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8; // three begrenzt auf das, was die Grafikkarte kann
  return map;
}

// Bild in höchstens `max` Pixeln Kantenlänge, damit eine riesige Datei nicht den Grafikspeicher füllt.
export function shrink(image: HTMLImageElement, max: number) {
  const { naturalWidth: w, naturalHeight: h } = image;
  const scale = Math.min(1, max / Math.max(w, h));
  return paint(Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale)), (c, { width, height }) =>
    c.drawImage(image, 0, 0, width, height),
  );
}
