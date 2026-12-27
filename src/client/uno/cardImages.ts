// UNO: eigene Kartenbilder für Handy, HUD und 3D-Tisch, ohne `three`. Gefragt wird nur nach URLs aus der Dateiliste des
// Servers. Solange ein Bild lädt oder wenn es defekt ist, gilt die gezeichnete Karte.
import { createContext, useContext, useEffect, useState } from "react";
import type { AssetManifest, PublicEdition } from "../../shared/uno.ts";
import type { CardArt, CardFace } from "./themes/types.ts";

export type CardFiles = AssetManifest["cards"];
type Picture = HTMLCanvasElement;

const maxPixels = 576; // längste Kante, mehr zeigt keine Ansicht
const ready = new Map<string, Picture | null>(); // null: unlesbar, nicht noch einmal versuchen
const loading = new Map<string, Promise<void>>();

function shrink(image: HTMLImageElement): Picture {
  const { naturalWidth: w, naturalHeight: h } = image;
  if (!w || !h) throw Error("hat keine Größe");
  const scale = Math.min(1, maxPixels / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export const cardImage = (url?: string): Picture | undefined => (url && ready.get(url)) || undefined;

// Löst immer auf, auch wenn das Bild nicht zu gebrauchen ist.
export function loadCardImage(url: string): Promise<void> {
  if (ready.has(url)) return Promise.resolve();
  let job = loading.get(url);
  if (!job) {
    const image = new Image();
    job = new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(Error("ist kein lesbares Bild"));
      image.src = url;
    })
      .then(() => void ready.set(url, shrink(image)))
      .catch((error: unknown) => {
        ready.set(url, null);
        console.warn(`UNO-Kartenbild ${url} fällt aus, es gilt die gezeichnete Karte`, error);
      })
      .finally(() => void loading.delete(url));
    loading.set(url, job);
  }
  return job;
}

// Beim Verlassen der Partie, damit am Handy kein Speicher liegen bleibt
export const forgetCardImages = () => ready.clear();

export const CardFilesContext = createContext<CardFiles>({});

// Dateien aus dem Kontext; zeichnet neu, sobald eines der Bilder da ist.
export function useCardImages(pick: (files: CardFiles) => (string | undefined)[]): CardFiles {
  const files = useContext(CardFilesContext);
  const urls = pick(files).filter((url) => url !== undefined);
  const [, redraw] = useState(0);
  useEffect(() => {
    let gone = false;
    const missing = urls.filter((url) => !ready.has(url));
    if (missing.length) void Promise.all(missing.map(loadCardImage)).then(() => !gone && redraw((n) => n + 1));
    return () => void (gone = true);
  }, [urls.join("\n")]);
  return files;
}

// ---------- Zeichnen ----------

// Welche Dateien zu einer Karte gehören (Spec 2.1): `full` ersetzt die Vorderseite, `motif` nur die Mitte.
export function filesOf(files: CardFiles, { id, color, def }: CardFace): { full?: string; motif?: string } {
  if (def.color === "wild") return { full: files[id] };
  return { full: color && files[`${color}_${id}`], motif: files[id] };
}

// Füllt die abgerundete Karte, Überstand wird abgeschnitten.
function cover(canvas: HTMLCanvasElement, picture: Picture) {
  const { width: w, height: h } = canvas;
  const c = canvas.getContext("2d")!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, w, h);
  const scale = Math.max(w / picture.width, h / picture.height);
  c.save();
  c.beginPath();
  c.roundRect(0, 0, w, h, w * 0.11);
  c.clip();
  c.drawImage(picture, (w - picture.width * scale) / 2, (h - picture.height * scale) / 2, picture.width * scale, picture.height * scale);
  c.restore();
  return c;
}

export function paintFace(art: CardArt, canvas: HTMLCanvasElement, card: CardFace, edition: PublicEdition, files: CardFiles) {
  const { full, motif } = filesOf(files, card);
  const picture = cardImage(full);
  if (!picture) return art.renderCardFace(canvas, { ...card, image: cardImage(motif) }, edition);
  const c = cover(canvas, picture);
  // Auch ein eigenes wild-Bild muss die gewählte Farbe zeigen.
  if (card.def.color !== "wild" || !card.color) return;
  const { width: w, height: h } = canvas;
  c.strokeStyle = edition.colors[card.color].hex;
  c.lineWidth = w * 0.08;
  c.beginPath();
  c.roundRect(w * 0.04, w * 0.04, w * 0.92, h - w * 0.08, w * 0.08);
  c.stroke();
}

export function paintBack(art: CardArt, canvas: HTMLCanvasElement, edition: PublicEdition, files: CardFiles) {
  const picture = cardImage(files.back);
  if (picture) cover(canvas, picture);
  else art.renderCardBack(canvas, edition);
}
