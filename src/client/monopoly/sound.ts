// Monopoly: Klangwerk, nur am Fernseher. Der Ausgang läuft über output(ctx) und musicOutput(ctx), damit die Regler aus dem
// Einstellungsmenü wirken. Was wann klingt, entscheidet allein cues.ts. Eigene Dateien der Edition ersetzen einzelne Klänge
// und die Musik; geladen wird nur, was die Dateiliste des Servers nennt, und jeder Fehler fällt auf das Prozedurale zurück.
import { useEffect } from "react";
import type { AssetManifest, MonopolyView } from "../../shared/monopoly.ts";
import { takeover, type MusicState } from "../music.ts";
import { gestured, musicOutput, output } from "../settings.ts";
import { monopolyCues, type Cue, type Sound } from "./cues.ts";

type Files = AssetManifest["audio"];

const settleMs = 1_000; // so lange bleibt es nach dem Wiederverbinden still
const maxFileS = 10; // länger spielt kein eigener Effekt

let ctx: AudioContext | undefined;
let bus: GainNode | undefined;
let noise: AudioBuffer | undefined;
let closing: number | undefined;
const samples = new Map<string, AudioBuffer | null>(); // URL → Klang, null = lädt noch oder ist unbrauchbar

// Erst nach einem Klick im Fenster hörbar; ohne Geste bleibt der Context einfach stumm.
export function unlock() {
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
        if (ctx === audio) console.warn(`Monopoly-Ton ${url} lässt sich nicht laden, es gilt der eingebaute Klang`, error);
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
  const { at = 0, length, from, to, type = "sine", cutoff = 5_000 } = shape;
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

// Klopfen auf Holz
function knock(at: number, from: number, volume: number) {
  tone({ at, length: 0.09, from, to: from * 0.6, volume, type: "triangle", attack: 0.002 });
  hiss({ at, length: 0.035, from: from * 3.2, volume: volume * 0.7, attack: 0.001, q: 2 });
}
// Glocke: Grundton mit unreinen Obertönen
function bell(at: number, from: number, volume: number, length = 1.1) {
  [1, 2.76, 5.4].forEach((ratio, i) =>
    tone({ at, length: length / (1 + i), from: from * ratio, volume: volume / (1 + 1.6 * i), attack: 0.002, cutoff: 9_000 }),
  );
}
const clink = (at: number, from: number, volume: number) => {
  tone({ at, length: 0.16, from, volume, attack: 0.001, cutoff: 9_000 });
  tone({ at, length: 0.1, from: from * 1.51, volume: volume * 0.6, attack: 0.001, cutoff: 9_000 });
};
// Weicher Akkordton
const chime = (at: number, from: number, volume: number, length = 0.5) => {
  tone({ at, length, from, volume, type: "triangle", attack: 0.008 });
  tone({ at, length: length * 0.6, from: from * 2, volume: volume * 0.35 });
};

const sounds: Record<Sound, (at: number, step: number) => void> = {
  // Poltern im Becher, dann zwei Aufpralle passend zur Bahn in scene/dice.ts
  roll(at) {
    for (let i = 0; i < 7; i++) knock(at + i * 0.06 + (i % 2) * 0.012, 420 + ((i * 97) % 160), 0.08 + i * 0.008);
    for (const [late, volume] of [[0.58, 0.26], [0.63, 0.2], [1.01, 0.16], [1.06, 0.12], [1.3, 0.07]]) knock(at + late, 300, volume);
  },
  hop(at, step) {
    const from = 330 * 2 ** ((step % 12) / 12);
    tone({ at, length: 0.1, from, to: from * 1.12, volume: 0.13, type: "triangle", attack: 0.003 });
    hiss({ at, length: 0.03, from: 1_300, volume: 0.05, attack: 0.001 });
  },
  // Kasse: Schublade und Klingel
  buy(at) {
    hiss({ at, length: 0.09, from: 900, to: 2_600, volume: 0.16, attack: 0.02, q: 1.6 });
    knock(at + 0.09, 240, 0.2);
    bell(at + 0.12, 1_568, 0.12, 0.9);
    bell(at + 0.2, 2_093, 0.09, 0.8);
  },
  // Münzen fallen nacheinander, abwärts
  rent(at) {
    [2_489, 2_217, 1_976, 1_760].forEach((from, i) => clink(at + i * 0.075, from, 0.085));
  },
  coins(at) {
    [1_760, 1_976, 2_349, 2_637].forEach((from, i) => clink(at + i * 0.07, from, 0.085));
  },
  // Zwei Hammerschläge, je Stufe etwas heller
  build(at, step) {
    const from = 260 + step * 32;
    for (const late of [0, 0.17]) {
      knock(at + late, from, 0.28);
      tone({ at: at + late, length: 0.12, from: from * 7, volume: 0.03, attack: 0.001, cutoff: 9_000 });
    }
    chime(at + 0.32, 523 * 2 ** (step / 12), 0.12);
  },
  sell(at) {
    hiss({ at, length: 0.22, from: 1_600, to: 380, volume: 0.16, attack: 0.02 });
    [440, 349].forEach((from, i) => chime(at + 0.08 + i * 0.12, from, 0.11, 0.35));
  },
  card(at) {
    hiss({ at, length: 0.2, from: 700, to: 3_800, volume: 0.18, attack: 0.08, q: 1.4 });
    hiss({ at: at + 0.22, length: 0.05, from: 2_400, volume: 0.2, attack: 0.001, q: 1.8 });
    chime(at + 0.28, 784, 0.09);
  },
  // Pfiff, dann fallen die Gitter
  jail(at) {
    for (const late of [0, 0.22]) tone({ at: at + late, length: 0.17, from: 1_900, to: 2_250, volume: 0.07, type: "square", cutoff: 3_200, attack: 0.02 });
    for (const [late, from] of [[1.2, 190], [1.27, 236], [1.33, 158]]) {
      tone({ at: at + late, length: 0.5, from, to: from * 0.94, volume: 0.15, type: "square", cutoff: 1_500 });
      hiss({ at: at + late, length: 0.12, from: 3_100, volume: 0.11, attack: 0.001, q: 3 });
    }
  },
  auction(at) {
    for (const late of [0, 0.19, 0.38]) bell(at + late, 1_175, 0.14, 0.9);
  },
  bid(at) {
    knock(at, 520, 0.17);
    chime(at + 0.03, 880, 0.1, 0.25);
  },
  // Zuschlag
  gavel(at) {
    for (const late of [0, 0.21]) knock(at + late, 210, 0.34);
    bell(at + 0.42, 1_568, 0.13, 1.2);
  },
  trade(at) {
    [392, 494, 587].forEach((from, i) => chime(at + i * 0.09, from, 0.13));
    [587, 494, 784].forEach((from, i) => chime(at + 0.34 + i * 0.09, from, 0.12));
  },
  bankrupt(at) {
    [392, 370, 330, 262].forEach((from, i) => {
      const length = i === 3 ? 0.9 : 0.26;
      tone({ at: at + i * 0.24, length, from, to: from * 0.96, volume: 0.16, type: "sawtooth", cutoff: 1_100, attack: 0.02 });
    });
  },
  win(at) {
    [392, 494, 587, 784, 740, 784].forEach((from, i) => {
      const length = i === 5 ? 1.1 : 0.2;
      tone({ at: at + i * 0.15, length, from, volume: 0.13, type: "sawtooth", cutoff: 2_300, attack: 0.015 });
      chime(at + i * 0.15, from, 0.09, length + 0.1);
    });
    for (const from of [392, 494, 587]) chime(at + 0.75, from, 0.1, 1.4);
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
      for (const { sound, at, step = 0 } of cues) {
        const url = sound === "bid" || sound === "gavel" || sound === "coins" ? undefined : files[sound];
        const own = url && samples.get(url);
        if (own) sample(own, at / 1000);
        else sounds[sound](at / 1000, step);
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
      if (tune === mine) takeover("monopoly");
    });
    element.addEventListener("error", () => {
      if (tune !== mine) return;
      mine.broken = true;
      takeover(null);
      console.warn(`Monopoly-Musik ${url} lässt sich nicht abspielen, es gilt der eingebaute Loop`);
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
// Der letzte Stand überlebt den Wechsel zur nächsten Partie, sonst bliebe der Start nach „Revanche“ stumm.
let before: MonopolyView | undefined;
let lost = false;
let quietUntil = 0;

export function useMonopolySound(game: MonopolyView, mood: MusicState | null, tv: boolean, online: boolean) {
  const files = game.assets?.audio ?? none;
  const listed = JSON.stringify(files); // jede Ansicht bringt ein neues Objekt mit demselben Inhalt

  useEffect(() => {
    if (!tv) return;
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
    const cues = monopolyCues(last, game);
    if (cues.length) play(cues, files);
  }, [game, tv, online]);

  // Eigene Dateien: Sobald der Ton freigegeben ist, Effekte laden und die Musik nachführen.
  const active = !!mood?.active && online;
  const intensity = mood?.intensity ?? "calm";
  useEffect(() => {
    if (!tv) return;
    const wanted = JSON.parse(listed) as Files;
    let alive = true;
    const follow = () => {
      if (!alive || !ctx) return;
      preload(wanted);
      runTune(wanted.music, { track: "monopoly", intensity, active });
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
  }, [tv, listed, active, intensity]);

  // Beim Verlassen schließen. Die kurze Frist überbrückt den Wechsel zur nächsten Partie.
  useEffect(() => {
    if (!tv) return;
    clearTimeout(closing);
    return () => {
      closing = window.setTimeout(() => {
        before = undefined;
        dispose();
      }, 200);
    };
  }, [tv]);
}
