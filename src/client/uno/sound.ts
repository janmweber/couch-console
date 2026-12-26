// UNO: Klangwerk, nur am Fernseher. Der Ausgang läuft über output(ctx) und musicOutput(ctx), damit die Regler aus dem
// Einstellungsmenü wirken. Was wann klingt, entscheidet allein cues.ts. Eigene Dateien der Edition ersetzen einzelne Klänge
// und die Musik; geladen wird nur, was die Dateiliste des Servers nennt, und jeder Fehler fällt auf das Prozedurale zurück.
import { useEffect } from "react";
import type { AssetManifest, UnoView } from "../../shared/uno.ts";
import { takeover, type MusicState } from "../music.ts";
import { gestured, musicOutput, output } from "../settings.ts";
import { unoCues, type Cue, type Sound } from "./cues.ts";

type Files = AssetManifest["audio"];

const settleMs = 1_000; // so lange bleibt es nach dem Wiederverbinden still
const maxFileS = 10; // länger spielt kein eigener Effekt

let ctx: AudioContext | undefined;
let bus: GainNode | undefined;
let noise: AudioBuffer | undefined;
let closing: number | undefined;
const samples = new Map<string, AudioBuffer | null>(); // URL → Klang, null = lädt noch oder ist unbrauchbar

// Erst nach einem Klick im Fenster hörbar; ohne Geste bleibt der Context einfach stumm.
function unlock() {
  if (!window.AudioContext) return;
  ctx ??= new AudioContext();
  void ctx.resume().catch(() => undefined);
}

// Beim Verlassen des Spiels: Damit verstummt auch, was noch geplant war.
function dispose() {
  stopTune();
  const audio = ctx;
  ctx = bus = noise = undefined;
  samples.clear();
  void audio?.close().catch(() => undefined);
}

// Pause oder Trennung: Was noch läuft oder geplant ist, verklingt sofort.
function hush() {
  if (!ctx || !bus) return;
  const old = bus;
  bus = undefined;
  old.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
  setTimeout(() => old.disconnect(), 400);
}

function outlet() {
  const audio = ctx!;
  if (!bus) {
    bus = audio.createGain();
    bus.gain.value = 0.9;
    bus.connect(output(audio));
  }
  return bus;
}

// ---------- Eigene Effekte ----------

function preload(files: Files) {
  const audio = ctx;
  if (!audio) return;
  for (const [slot, url] of Object.entries(files)) {
    if (slot === "music" || !url || samples.has(url)) continue;
    samples.set(url, null);
    void fetch(url)
      .then((reply) => (reply.ok ? reply.arrayBuffer() : Promise.reject(Error(String(reply.status)))))
      .then((data) => audio.decodeAudioData(data))
      .then((buffer) => {
        if (ctx === audio) samples.set(url, buffer);
      })
      .catch((error: unknown) => {
        if (ctx === audio) console.warn(`UNO-Ton ${url} lässt sich nicht laden, es gilt der eingebaute Klang`, error);
      });
  }
}

function sample(buffer: AudioBuffer, at: number) {
  const source = ctx!.createBufferSource();
  source.buffer = buffer;
  source.connect(outlet());
  source.start(ctx!.currentTime + at, 0, maxFileS);
}

// ---------- Prozedurale Klänge ----------

// Zeiten in Sekunden, `to` gleitet bis zum Ende dorthin.
type Shape = { at?: number; length: number; from: number; to?: number; volume: number; attack?: number };

function envelope(t: number, { length, volume, attack = 0.004 }: Shape) {
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(attack, length / 2));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(outlet());
  return gain;
}

// Gefiltertes Rauschen
function hiss(shape: Shape & { q?: number }) {
  const audio = ctx!;
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const { at = 0, length, from, to, q = 1 } = shape;
  const t = audio.currentTime + at;
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
  source.connect(filter).connect(envelope(t, shape));
  source.start(t, Math.random() * 0.9);
  source.stop(t + length + 0.02);
}

function tone(shape: Shape & { type?: OscillatorType; cutoff?: number }) {
  const audio = ctx!;
  const { at = 0, length, from, to, type = "triangle", cutoff = 5_000 } = shape;
  const t = audio.currentTime + at;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  osc.connect(filter).connect(envelope(t, shape));
  osc.start(t);
  osc.stop(t + length + 0.02);
}

// Karte auf den Tisch: kurzes Schnalzen
function snap(at: number, volume: number) {
  hiss({ at, length: 0.045, from: 3_200, to: 1_500, volume, attack: 0.001, q: 1.6 });
  tone({ at, length: 0.07, from: 260, to: 120, volume: volume * 0.55, attack: 0.001 });
}

// Schlag der Ziehkarten: Je höher der Stapel, desto tiefer, länger und lauter.
function hit(at: number, level: number, notes: number) {
  const power = Math.min(1, level / 12);
  for (let i = 0; i < notes; i++)
    tone({ at: at + i * 0.09, length: 0.18, from: 330 * 1.26 ** i * (1 + power * 0.5), volume: 0.12 + power * 0.06, type: "square", cutoff: 2_400 });
  tone({ at, length: 0.3 + power * 0.4, from: 150 - power * 60, to: 45, volume: 0.22 + power * 0.14, type: "sine", attack: 0.002 });
  hiss({ at, length: 0.15 + power * 0.25, from: 500, to: 140, volume: 0.12 + power * 0.14, attack: 0.002 });
}

const sounds: Record<Sound, (at: number, level: number) => void> = {
  play: (at) => snap(at, 0.3),
  // Wischen vom Stapel
  draw(at) {
    hiss({ at, length: 0.11, from: 900, to: 3_400, volume: 0.13, attack: 0.04, q: 1.2 });
  },
  skip(at) {
    tone({ at, length: 0.16, from: 620, to: 310, volume: 0.14, type: "square", cutoff: 2_200 });
    tone({ at: at + 0.17, length: 0.24, from: 240, to: 160, volume: 0.15, type: "square", cutoff: 1_500 });
  },
  // Wirbel hin und zurück
  reverse(at) {
    hiss({ at, length: 0.24, from: 400, to: 3_000, volume: 0.15, attack: 0.1, q: 3 });
    hiss({ at: at + 0.24, length: 0.26, from: 3_000, to: 500, volume: 0.15, attack: 0.03, q: 3 });
    tone({ at, length: 0.24, from: 330, to: 700, volume: 0.07 });
    tone({ at: at + 0.24, length: 0.26, from: 700, to: 340, volume: 0.07 });
  },
  plus2: (at, level) => hit(at, level, 2),
  plus4: (at, level) => hit(at, level, 4),
  // Farbwahl: vier Töne für vier Farben
  wild(at) {
    [523, 659, 784, 1_047].forEach((from, i) => tone({ at: at + i * 0.085, length: 0.3, from, volume: 0.13, attack: 0.008 }));
  },
  // Zwei Hände kreuzen sich
  swap(at) {
    hiss({ at, length: 0.9, from: 300, to: 2_600, volume: 0.1, attack: 0.4, q: 1.4 });
    tone({ at, length: 0.55, from: 300, to: 760, volume: 0.08 });
    tone({ at: at + 0.3, length: 0.55, from: 760, to: 300, volume: 0.08 });
    for (let i = 0; i < 6; i++) snap(at + 0.85 + i * 0.05, 0.09);
  },
  // Dazwischen: harter Schlag und ein Ruf nach oben
  jump(at) {
    snap(at, 0.45);
    tone({ at: at + 0.02, length: 0.16, from: 420, to: 1_250, volume: 0.15, type: "square", cutoff: 3_000 });
  },
  uno(at) {
    [523, 784, 1_047].forEach((from, i) => {
      const length = i === 2 ? 0.55 : 0.13;
      tone({ at: at + i * 0.13, length, from, volume: 0.15, type: "sawtooth", cutoff: 2_600, attack: 0.012 });
      tone({ at: at + i * 0.13, length, from: from * 1.5, volume: 0.06 });
    });
  },
  // Hupe und Klaps
  catch(at) {
    for (const late of [0, 0.19]) tone({ at: at + late, length: 0.16, from: 196, volume: 0.18, type: "sawtooth", cutoff: 1_400 });
    snap(at + 0.38, 0.35);
  },
  shuffle(at) {
    for (let i = 0; i < 14; i++) snap(at + i * 0.035, 0.05 + (i % 3) * 0.02);
  },
  win(at) {
    [392, 523, 659, 784, 659, 1_047].forEach((from, i) => {
      const length = i === 5 ? 1.1 : 0.2;
      tone({ at: at + i * 0.14, length, from, volume: 0.13, type: "sawtooth", cutoff: 2_300, attack: 0.015 });
      tone({ at: at + i * 0.14, length: length + 0.1, from: from * 2, volume: 0.04 });
    });
    for (const from of [523, 659, 784]) tone({ at: at + 0.7, length: 1.4, from, volume: 0.09, attack: 0.02 });
  },
};

function play(cues: Cue[], files: Files) {
  unlock();
  const audio = ctx;
  if (!audio || audio.state === "closed") return;
  // Ohne Freigabe durch einen Klick wartet resume(). Dann verfällt der Klang, statt später nachzukommen.
  const asked = performance.now();
  void audio.resume().then(
    () => {
      if (ctx !== audio || performance.now() - asked > 300) return;
      for (const { sound, at, level = 0 } of cues) {
        const url = sound === "shuffle" ? undefined : files[sound];
        const own = url && samples.get(url);
        if (own) sample(own, at / 1000);
        else sounds[sound](at / 1000, level);
      }
    },
    () => undefined,
  );
}

// ---------- Eigene Musik ----------

const tuneLevel = { calm: 0.55, normal: 0.8, rush: 1 } as const;
type Tune = { url: string; element: HTMLAudioElement; gain: GainNode; owner: AudioContext; broken: boolean };
let tune: Tune | undefined;

function stopTune() {
  if (!tune) return;
  const { element, gain } = tune;
  tune = undefined;
  takeover(null);
  element.pause();
  element.removeAttribute("src");
  element.load(); // bricht einen laufenden Download ab
  gain.disconnect();
}

// Hält die Musikdatei passend zu Phase und Pause. Der eingebaute Loop schweigt erst, wenn sie wirklich läuft.
function runTune(url: string | undefined, mood: MusicState | null) {
  if (!url) return stopTune();
  if (tune && (tune.url !== url || tune.owner !== ctx)) stopTune();
  if (!tune) {
    if (!ctx || ctx.state === "closed") return;
    const element = new Audio(url); // gleicher Ursprung, deshalb ohne CORS
    element.loop = true;
    element.preload = "auto";
    const gain = ctx.createGain();
    ctx.createMediaElementSource(element).connect(gain).connect(musicOutput(ctx));
    const mine: Tune = { url, element, gain, owner: ctx, broken: false };
    tune = mine;
    element.addEventListener("playing", () => {
      if (tune === mine) takeover("uno");
    });
    element.addEventListener("error", () => {
      if (tune !== mine) return;
      mine.broken = true;
      takeover(null);
      console.warn(`UNO-Musik ${url} lässt sich nicht abspielen, es gilt der eingebaute Loop`);
    });
  }
  const { element, gain, owner, broken } = tune;
  if (broken) return;
  if (!mood?.active || document.hidden) return element.pause();
  gain.gain.setTargetAtTime(tuneLevel[mood.intensity], owner.currentTime, 0.3);
  // Scheitert das Abspielen mangels Klick, versucht es der nächste Klick noch einmal.
  if (element.paused && owner.state === "running") void element.play().catch(() => undefined);
}

// ---------- Anbindung ----------

const none: Files = {};
// Der letzte Stand überlebt den Wechsel zur nächsten Partie, sonst bliebe das Austeilen nach „Nochmal“ stumm.
let before: UnoView | undefined;
let lost = false;
let quietUntil = 0;

export function useUnoSound(game: UnoView, mood: MusicState | null, online: boolean) {
  // Die Host-Ansicht trägt die ganze Dateiliste, die Töne stehen nur dort.
  const files = (game.assets && "audio" in game.assets && game.assets.audio) || none;
  const listed = JSON.stringify(files); // jede Ansicht bringt ein neues Objekt mit demselben Inhalt

  useEffect(() => {
    if (!online) {
      // Getrennt: danach neu vergleichen, nicht mit dem veralteten Stand.
      before = undefined;
      lost = true;
      return hush();
    }
    if (lost) {
      lost = false;
      quietUntil = performance.now() + settleMs;
    }
    const last = before;
    before = game;
    if (!last || last === game) return;
    if (last.id !== game.id || last.paused !== game.paused) hush();
    if (performance.now() < quietUntil) return;
    const cues = unoCues(last, game);
    if (cues.length) play(cues, files);
  }, [game, online]);

  // Eigene Dateien: Sobald der Ton freigegeben ist, Effekte laden und die Musik nachführen.
  const active = !!mood?.active && online;
  const intensity = mood?.intensity ?? "calm";
  useEffect(() => {
    const wanted = JSON.parse(listed) as Files;
    let alive = true;
    const follow = () => {
      if (!alive || !ctx) return;
      preload(wanted);
      runTune(wanted.music, { track: "uno", intensity, active });
    };
    const start = () => {
      unlock();
      follow(); // legt Musik und Effekte an
      void ctx?.resume().then(follow, () => undefined);
    };
    if (ctx || gestured()) start();
    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);
    document.addEventListener("visibilitychange", follow);
    return () => {
      alive = false;
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      document.removeEventListener("visibilitychange", follow);
    };
  }, [listed, active, intensity]);

  // Beim Verlassen schließen. Die kurze Frist überbrückt den Wechsel zur nächsten Partie.
  useEffect(() => {
    clearTimeout(closing);
    return () => {
      closing = window.setTimeout(() => {
        before = undefined;
        dispose();
      }, 200);
    };
  }, []);
}
