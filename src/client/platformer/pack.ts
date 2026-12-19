import { output } from "../settings.ts";
type Frame = {
  sheet: string; sx: number; sy: number; sw: number; sh: number; flipX?: boolean;
};
type Sound = "jump" | "fall" | "goal";
type Manifest = {
  sheets: Record<string, { file: string; colorKey?: string }>;
  frames: Record<string, Frame>;
  sounds: Partial<Record<Sound, string>>;
};

const root = "/assets/custom-pack/";
const frames = new Map<string, Frame & { image: HTMLCanvasElement }>();
const sounds = new Map<Sound, AudioBuffer>();
let manifest: Promise<Manifest | undefined> | undefined;

async function read(path: string) {
  if (typeof path !== "string" || !/^[\w./-]+$/.test(path) || path.includes(".."))
    throw Error("Ungültiger Pack-Pfad");
  const response = await fetch(root + path);
  if (!response.ok) throw Error("Fehlendes Asset");
  return response;
}

export function validFrame(f: Frame, width: number, height: number) {
  return [f.sx, f.sy, f.sw, f.sh].every(Number.isInteger) &&
    f.sx >= 0 && f.sy >= 0 && f.sw > 0 && f.sh > 0 &&
    f.sx + f.sw <= width && f.sy + f.sh <= height;
}

export function removeKey(data: Uint8ClampedArray, key: string) {
  if (!/^#[a-f0-9]{6}$/i.test(key)) throw Error("Ungültiger Farbschlüssel");
  const rgb = parseInt(key.slice(1), 16);
  for (let i = 0; i < data.length; i += 4) {
    if ((data[i] << 16 | data[i + 1] << 8 | data[i + 2]) === rgb) data[i + 3] = 0;
  }
}

async function sheet(pack: Manifest, id: string) {
  const { file, colorKey } = pack.sheets[id];
  const bitmap = await createImageBitmap(await (await read(file)).blob());
  const image = document.createElement("canvas");
  image.width = bitmap.width;
  image.height = bitmap.height;
  const c = image.getContext("2d")!;
  c.drawImage(bitmap, 0, 0);
  bitmap.close();
  if (colorKey) {
    const pixels = c.getImageData(0, 0, image.width, image.height);
    removeKey(pixels.data, colorKey);
    c.putImageData(pixels, 0, 0);
  }
  for (const [name, f] of Object.entries(pack.frames)) {
    if (f?.sheet === id && validFrame(f, image.width, image.height))
      frames.set(name, { ...f, image });
  }
}

export function loadPack() {
  return manifest ??= read("manifest.json").then(async response => {
    const pack: Manifest = await response.json();
    void Promise.allSettled(Object.keys(pack.sheets ?? {}).map(id => sheet(pack, id)));
    return pack;
  }).catch(() => undefined);
}

export async function loadSounds(ctx: AudioContext) {
  const pack = await loadPack();
  if (!pack?.sounds) return;
  await Promise.allSettled((["jump", "fall", "goal"] as const).map(async id => {
    const file = pack.sounds[id];
    if (!file || sounds.has(id)) return;
    const bytes = await (await read(file)).arrayBuffer();
    sounds.set(id, await ctx.decodeAudioData(bytes));
  }));
}

export function play(ctx: AudioContext, name: Sound) {
  const buffer = sounds.get(name);
  if (!buffer) return false;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(output(ctx));
  source.start();
  return true;
}

// Bezugspunkt ist immer die untere Mitte, auch bei gespiegelten Frames.
export function draw(c: CanvasRenderingContext2D, id: string, x: number, y: number, left = false) {
  const frame = frames.get(id);
  if (!frame) return false;
  const { image, sx, sy, sw, sh, flipX } = frame;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  if (left !== !!flipX) c.scale(-1, 1);
  c.drawImage(image, sx, sy, sw, sh, -Math.floor(sw / 2), -sh, sw, sh);
  c.restore();
  return true;
}

export function hasFrame(id: string) {
  return frames.has(id);
}
