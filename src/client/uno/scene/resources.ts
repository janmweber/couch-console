// UNO: lädt alle eigenen Bilder, Modelle und Figuren der Edition, bevor der Tisch entsteht (Spec 2.4). Gefragt wird nur nach
// URLs aus der Dateiliste des Servers, es gibt also keine 404. Jeder Platz fällt einzeln auf seinen Ersatz zurück.
import * as T from "three";
import { modelSlots, tableSlots, type AssetManifest, type UnoView } from "../../../shared/uno.ts";
import { canvasTexture, shrink } from "../../monopoly/scene/canvas.ts";
import { fitModel, free, loadModel, reason, type Fit, type Model } from "../../monopoly/scene/models.ts";
import { cutOut, type Cutout } from "../../monopoly/scene/standee.ts";
import { loadCardImage, type CardFiles } from "../cardImages.ts";
import { tableHeight, tableRadius } from "../layout.ts";
import type { ThemeContext } from "../themes/types.ts";

const patienceMs = 6_000;
export const tokenSize = { height: 1.9, width: 1.3 };

export type TokenAsset = { type: "glb"; root: T.Object3D } | { type: "standee"; cutout: Cutout; height: number };
export type Resources = {
  images: ThemeContext["images"];
  models: ThemeContext["models"];
  cards: CardFiles;
  tokens: Map<string, TokenAsset>;
  owned: Set<{ dispose(): void }>; // gibt nur dispose() frei, nie ein einzelner Szenenaufbau
  dispose(): void;
};

const fits: Record<(typeof modelSlots)[number], Fit> = {
  table: { height: Infinity, width: 2 * tableRadius }, // nur der Durchmesser zählt
  room: { height: Infinity, width: 24 },
  prop: { height: 1.6, width: 1.6 },
};

// Der höchste Punkt des Tischs liegt auf Tischhöhe, Karten und Ring schweben sonst oder verschwinden darin.
function level(table: T.Object3D) {
  const box = new T.Box3().setFromObject(table, true);
  table.position.y = tableHeight - box.max.y;
  return table;
}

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

// Der Fernseher bekommt die ganze Liste, die Typen lassen aber auch die kurze fürs Handy zu.
const isFull = (assets: UnoView["assets"]): assets is AssetManifest => !!assets && "table" in assets;

// `signal` bricht ab, wenn das Spiel verlassen wird. Was danach oder nach der Frist eintrifft, wird sofort freigegeben.
export async function loadResources({ assets, edition, seats }: UnoView, signal: AbortSignal): Promise<Resources> {
  const owned: Resources["owned"] = new Set();
  const out: Resources = {
    images: {},
    models: {},
    cards: assets?.cards ?? {},
    tokens: new Map(),
    owned,
    dispose() {
      free(owned);
      owned.clear();
    },
  };
  if (!isFull(assets)) return out;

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
          console.warn(`UNO: ${name} ${late ? "lädt zu langsam" : reason(error)}, es gilt der Ersatz`);
        }),
    );
  }
  const image = (url: string | undefined, keep: (image: HTMLImageElement) => void) => job(url, loadImage, keep);
  const model = (url: string | undefined, fit: Fit, keep: (root: T.Object3D) => void) =>
    job(
      url,
      loadModel,
      (found: Model) => {
        keep(fitModel(found.root, fit));
        for (const resource of found.owned) owned.add(resource);
      },
      (found) => void free(found.owned),
    );

  for (const slot of tableSlots)
    image(assets.table[slot], (picture) => {
      const map = canvasTexture(shrink(picture, slot === "felt" ? 2048 : 1024));
      owned.add(map);
      out.images[slot] = map;
    });
  for (const slot of modelSlots)
    model(assets.models[slot], fits[slot], (root) => void (out.models[slot] = slot === "table" ? level(root) : root));
  // Kartenbilder teilen sich HUD und Szene. Kommt eines zu spät, malt die Szene die Karte beim nächsten Mal damit.
  for (const url of Object.values(assets.cards)) jobs.push(loadCardImage(url));

  // Nur Figuren, die auch mitspielen
  for (const token of edition.tokens === "cast" ? [] : edition.tokens.list) {
    if (token.type === "cast" || !seats.some((s) => s.token === token.id)) continue;
    const url = assets.tokens[token.id];
    const height = tokenSize.height * (token.height ?? 1);
    if (token.type === "glb")
      model(url, { height, width: tokenSize.width, yaw: token.yaw }, (root) => void out.tokens.set(token.id, { type: "glb", root }));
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
