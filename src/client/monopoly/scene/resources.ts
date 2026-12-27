// Monopoly: lädt alle eigenen Bilder, Modelle und Figuren der Edition, bevor die Szene entsteht (Spec 3.2). Gefragt wird nur
// nach URLs aus der Dateiliste des Servers. Jeder Platz fällt einzeln auf seinen Ersatz zurück.
import * as T from "three";
import type { DeckId, MonopolyView, Token } from "../../../shared/monopoly.ts";
import type { ThemeContext } from "../themes/types.ts";
import { canvasTexture, shrink } from "./canvas.ts";
import { fitModel, free, loadModel, reason, type Fit, type Model } from "./models.ts";
import { cutOut, type Cutout } from "./standee.ts";

const patienceMs = 6_000;
export const figureUnit = 0.3; // Weltmaß einer Figureneinheit, siehe layout.figureScale

export type TokenAsset =
  | { type: "glb"; root: T.Object3D; base: boolean }
  | { type: "standee"; cutout: Cutout; height: number };
export type Resources = {
  images: ThemeContext["images"];
  tiles: Map<number, HTMLImageElement>;
  cards: Partial<Record<DeckId, HTMLImageElement>>;
  models: Partial<Record<"diorama" | "house" | "hotel" | "jail", { root: T.Object3D; clips: T.AnimationClip[] }>>;
  tokens: Map<string, TokenAsset>;
  owned: Set<{ dispose(): void }>; // gibt nur dispose() frei, nie ein einzelner Szenenaufbau
  dispose(): void;
};

// Zielmaße in Feldbreiten
const fits: Record<"diorama" | "house" | "hotel" | "jail", Fit> = {
  house: { height: 0.3, width: 0.2 },
  hotel: { height: 0.42, width: 0.5 },
  jail: { height: 0.9, width: 1.05 },
  diorama: { height: 3.2, width: 8.2 },
};
export const tokenSize = { height: 0.95 / figureUnit, width: 0.62 / figureUnit };

function loadImage(url: string, signal: AbortSignal): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const stop = () => {
      image.src = "";
      reject(Error("abgebrochen"));
    };
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    // Nach dem Laden darf ein späterer Abbruch das Bild nicht mehr leeren.
    const done = () => signal.removeEventListener("abort", stop);
    image.onload = () => {
      done();
      if (image.naturalWidth) resolve(image);
      else reject(Error("hat keine Größe"));
    };
    image.onerror = () => {
      done();
      reject(Error("ist kein lesbares Bild"));
    };
    image.src = url;
  });
}

// `signal` bricht ab, wenn das Spiel verlassen wird. Was danach oder nach der Frist eintrifft, wird sofort freigegeben.
export async function loadResources({ assets, edition, seats }: MonopolyView, signal: AbortSignal): Promise<Resources> {
  const owned: Resources["owned"] = new Set();
  const out: Resources = {
    images: {},
    tiles: new Map(),
    cards: {},
    models: {},
    tokens: new Map(),
    owned,
    dispose() {
      free(owned);
      owned.clear();
    },
  };
  if (!assets) return out;

  const gate = new AbortController();
  let late = false; // die Frist ist um
  let closed = false;
  const timer = setTimeout(() => {
    late = true;
    gate.abort();
  }, patienceMs);
  const leave = () => gate.abort();
  signal.addEventListener("abort", leave, { once: true });
  if (signal.aborted) leave();

  const jobs: Promise<void>[] = [];
  function job<V>(url: string | undefined, load: (url: string, signal: AbortSignal) => Promise<V>, keep: (value: V) => void, drop?: (value: V) => void) {
    if (!url) return;
    jobs.push(
      load(url, gate.signal)
        .then((value) => {
          if (closed) return drop?.(value);
          try {
            keep(value);
          } catch (error) {
            drop?.(value);
            throw error;
          }
        })
        .catch((error: unknown) => {
          if (signal.aborted) return;
          const name = decodeURIComponent(url.slice(url.lastIndexOf("/") + 1));
          console.warn(`Monopoly: ${name} ${late ? "lädt zu langsam" : reason(error)}, es gilt der Ersatz`);
        }),
    );
  }
  const image = (url: string | undefined, keep: (image: HTMLImageElement) => void) => job(url, loadImage, keep);
  const model = (url: string | undefined, fit: Fit, keep: (root: T.Object3D, clips: T.AnimationClip[]) => void) =>
    job(
      url,
      loadModel,
      (found: Model) => {
        keep(fitModel(found.root, fit), found.clips);
        for (const resource of found.owned) owned.add(resource);
      },
      (found) => void free(found.owned),
    );

  const { board, tiles, cards, models } = assets;
  for (const slot of ["center", "table", "frame", "logo"] as const)
    image(board[slot], (picture) => {
      const map = canvasTexture(shrink(picture, slot === "logo" ? 1024 : 2048));
      owned.add(map);
      out.images[slot] = map;
    });
  for (const [index, url] of Object.entries(tiles)) image(url, (picture) => void out.tiles.set(Number(index), picture));
  for (const deck of ["chance", "chest"] as const) image(cards[deck], (picture) => void (out.cards[deck] = picture));
  for (const slot of ["diorama", "house", "hotel", "jail"] as const)
    model(models[slot], fits[slot], (root, clips) => void (out.models[slot] = { root, clips }));

  // Nur Figuren, die auch mitspielen
  const list: Token[] = edition.tokens === "cast" ? [] : edition.tokens.list;
  for (const token of list) {
    if (token.type === "cast" || !seats.some((s) => s.token === token.id)) continue;
    const url = assets.tokens[token.id];
    const height = tokenSize.height * (token.height ?? 1);
    if (token.type === "glb")
      model(url, { height, width: tokenSize.width, yaw: token.yaw }, (root) =>
        void out.tokens.set(token.id, { type: "glb", root, base: token.base ?? true }),
      );
    else
      image(url, (picture) => {
        const cutout = cutOut(picture);
        owned.add(cutout.map);
        out.tokens.set(token.id, { type: "standee", cutout, height });
      });
  }

  await Promise.race([
    Promise.all(jobs),
    new Promise<void>((done) => {
      if (gate.signal.aborted) done();
      gate.signal.addEventListener("abort", () => done(), { once: true });
    }),
  ]);
  closed = true;
  clearTimeout(timer);
  signal.removeEventListener("abort", leave);
  return out;
}
