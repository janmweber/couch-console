import { output } from "../settings.ts";
// Lampionjagd: prozedurales Audio für den TV (Web Audio, Spec 3.7). Handys spielen keine Töne. Alle Auslöser kommen aus
// cues.ts und damit allein aus der Host-Ansicht. Freigeschaltet über unlock() nach einem Klick; beim Verlassen wird
// alles gestoppt und der Context geschlossen.
import { useEffect, useRef, useState } from "react";
import type { HuntHostView, Zone } from "../../shared/hunt.ts";
import { context, release, unlock } from "../bomb/sound.ts";
import { slowMotion } from "./replay.ts";
import { cues, mood, type Cue } from "./cues.ts";

export const muteKey = "couch:hunt:mute";
const level = 0.8;

// Pentatonik auf C. Marimba-Läufe je Takt (Achtel), dazu ein Bass.
const scale = [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880];
const riffs = [
  [0, 2, 4, 2, 5, 4, 2, 1],
  [3, 4, 5, 7, 5, 4, 3, 2],
  [0, 2, 4, 5, 4, 2, 3, 1],
  [5, 4, 3, 4, 2, 3, 1, 0],
];
const bass = [130.81, 110, 98, 110];
const starRiff = [5, 7, 8, 9, 8, 7, 9, 8];
const bells: Record<Zone, number[]> = {
  rot: [523.25, 392],
  gelb: [659.25, 783.99],
  gruen: [440, 587.33],
  blau: [349.23, 261.63],
  mitte: [880, 880],
};

export type Mixer = ReturnType<typeof createMixer>;
export function createMixer() {
  const ctx = context();
  if (!ctx) return;
  const audio: AudioContext = ctx;
  const master = audio.createGain();
  master.gain.value = level;
  master.connect(output(audio));
  // Die Musik hat einen eigenen Regler: Sie endet sofort mit der Jagd, auch wenn schon Noten vorgeplant sind.
  const music = audio.createGain();
  music.gain.value = 0;
  music.connect(master);
  const toms = audio.createGain();
  toms.gain.value = 0;
  toms.connect(music);

  const white = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const w = white.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;

  // Laufende Quellen, damit beim Verlassen nichts nachklingt.
  const live = new Set<AudioScheduledSourceNode>();
  const timers = new Set<number>();
  const start = (src: AudioScheduledSourceNode, t: number, end: number) => {
    live.add(src);
    src.onended = () => live.delete(src);
    src.start(t);
    src.stop(end);
  };
  const envelope = (t: number, length: number, volume: number, attack: number) => {
    const g = audio.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    return g;
  };
  const note = (
    freq: number,
    t: number,
    length: number,
    type: OscillatorType,
    volume: number,
    { to, vibrato, out = master }: { to?: number; vibrato?: [number, number]; out?: AudioNode } = {},
  ) => {
    const osc = audio.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
    if (vibrato) {
      const lfo = audio.createOscillator(),
        depth = audio.createGain();
      lfo.frequency.value = vibrato[0];
      depth.gain.value = vibrato[1];
      lfo.connect(depth).connect(osc.frequency);
      start(lfo, t, t + length);
    }
    osc.connect(envelope(t, length, volume, 0.008)).connect(out);
    start(osc, t, t + length + 0.02);
  };
  const burst = (t: number, length: number, type: BiquadFilterType, from: number, to: number, volume: number, q = 1, out: AudioNode = master) => {
    const src = audio.createBufferSource(),
      filter = audio.createBiquadFilter();
    src.buffer = white;
    src.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    src.connect(filter).connect(envelope(t, length, volume, Math.min(0.03, length / 4))).connect(out);
    start(src, t, t + length + 0.02);
  };

  // --- Musik: Terminplaner mit kleinem Vorlauf --------------------------------------------------
  let state = { playing: false, star: false, bpm: 112, toms: 0 };
  let next = 0,
    beat = 0; // Achtel seit Beginn der Jagd
  function eighth(t: number, i: number) {
    const step = i % 8,
      bar = Math.floor(i / 8) % riffs.length;
    if (state.star) {
      // 6 s schnelle Melodie: doppeltes Tempo in hoher Lage.
      const half = 30 / state.bpm / 2;
      for (const k of [0, 1]) note(scale[starRiff[(i * 2 + k) % 8]] * 2, t + k * half, 0.14, "square", 0.028, { out: music });
    } else {
      const f = scale[riffs[bar][step]];
      note(f, t, 0.26, "triangle", 0.13, { out: music });
      note(f * 4, t, 0.05, "sine", 0.03, { out: music }); // Anschlag des Schlägels
    }
    if (step % 4 === 0) note(bass[bar], t, 0.34, "triangle", 0.16, { out: music });
    burst(t, 0.04, "highpass", 6000, 8000, step % 2 ? 0.035 : 0.018, 1, music);
    // Trommelschicht: Lautstärke folgt der kleinsten Meterzahl am Fernseher.
    if ([0, 3, 4, 6].includes(step)) note(step === 4 ? 150 : 110, t, 0.22, "sine", 0.5, { to: 55, out: toms });
  }
  const scheduler = window.setInterval(() => {
    if (!state.playing || audio.state !== "running") {
      next = 0;
      return;
    }
    next = Math.max(next, audio.currentTime + 0.05);
    while (next < audio.currentTime + 0.25) {
      eighth(next, beat++);
      next += 30 / state.bpm;
    }
  }, 80);

  // --- Einzelklänge -------------------------------------------------------------------------------
  const run = (freqs: number[], gap: number, length: number, type: OscillatorType, volume: number) => {
    const t = audio.currentTime;
    freqs.forEach((f, i) => note(f, t + i * gap, length, type, volume));
  };
  const giggle = () => {
    const t = audio.currentTime;
    [660, 780, 700, 880, 760, 990].forEach((f, i) => note(f, t + i * 0.12, 0.11, "triangle", 0.12, { to: f * 1.3, vibrato: [9, 25] }));
  };
  const fanfare = () => {
    const t = audio.currentTime;
    [523.25, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      const at = t + [0, 0.14, 0.28, 0.42, 0.62][i];
      note(f, at, i === 4 ? 1.1 : 0.22, "sawtooth", 0.05);
      note(f / 2, at, i === 4 ? 1.1 : 0.22, "triangle", 0.11);
    });
  };
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };
  function play(c: Cue, game: HuntHostView) {
    const t = audio.currentTime;
    switch (c.kind) {
      case "schlag": // Holzblock
        note(c.last ? 1150 : 860, t, 0.07, "square", 0.07);
        note(c.last ? 1725 : 1290, t, 0.05, "sine", 0.08);
        break;
      case "los": // Kettenrasseln und Gong
        for (let i = 0; i < 9; i++) burst(t + i * 0.055, 0.05, "bandpass", 2600 + (i % 3) * 700, 1800, 0.12, 5);
        for (const [f, v] of [[98, 0.3], [147, 0.16], [233, 0.1], [311, 0.06]]) note(f, t + 0.05, 1.8, "sine", v);
        break;
      case "sprung":
        burst(t, 0.3, "bandpass", 500, 2400, 0.22, 1.2);
        break;
      case "fehlsprung": // Bauchplatscher
        note(150, t, 0.16, "sine", 0.35, { to: 55 });
        burst(t, 0.18, "lowpass", 1600, 250, 0.3);
        break;
      case "wand":
        for (const [f, v] of [[196, 0.22], [294, 0.13], [466, 0.07]]) note(f, t, 0.9, "sine", v, { vibrato: [11, f * 0.03] });
        burst(t, 0.08, "lowpass", 2200, 400, 0.3);
        break;
      case "boing": // Feder
        note(170, t, 0.5, "triangle", 0.26, { to: 520, vibrato: [17, 45] });
        break;
      case "stern":
        run([783.99, 987.77, 1174.66, 1567.98, 1975.53, 2349.32], 0.07, 0.35, "sine", 0.09);
        break;
      case "sternfang":
        run([523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98], 0.05, 0.3, "square", 0.04);
        break;
      case "sternende":
        run([1046.5, 783.99, 587.33, 392], 0.11, 0.35, "triangle", 0.1);
        break;
      case "endspurt":
        run([392, 523.25, 659.25, 783.99], 0.08, 0.25, "sawtooth", 0.05);
        break;
      case "zone": // Glocke, je Zone zwei eigene Töne
        bells[c.zone].forEach((f, i) => {
          note(f, t + i * 0.22, 1.1, "sine", 0.22);
          note(f * 2.76, t + i * 0.22, 0.5, "sine", 0.06);
        });
        break;
      case "hier": // Pfiff, je Fänger eine Tonhöhe
        note([1250, 1480, 1750, 2050][c.slot], t, 0.3, "sine", 0.17, { to: [1250, 1480, 1750, 2050][c.slot] * 1.5, vibrato: [24, 30] });
        break;
      case "schritt":
        burst(t, 0.06, "lowpass", 420 + c.slot * 60, 160, 0.1);
        break;
      case "laeuferschritt": // heller Doppelklick mit Papierrascheln
        for (const k of [0, 0.055]) note(1900, t + k, 0.02, "triangle", 0.05);
        burst(t, 0.09, "highpass", 4200, 7000, 0.025);
        break;
      case "gefangen": {
        // Am Ende der Zeitlupe, also genau beim Treffer.
        const hit = () => {
          note(160, audio.currentTime, 0.3, "sine", 0.4, { to: 50 });
          fanfare();
        };
        const wait = slowMotion(game);
        if (wait > 0) {
          burst(t, wait, "bandpass", 1800, 220, 0.12, 2);
          later(hit, wait * 1000);
        } else hit();
        break;
      }
      case "entkommen":
        giggle();
    }
  }

  let prev: HuntHostView | undefined;
  return {
    update(game: HuntHostView) {
      const now = mood(game);
      if (now.playing && !state.playing && prev?.phase !== "chase") beat = 0;
      state = now;
      const t = audio.currentTime;
      music.gain.setTargetAtTime(now.playing ? 1 : 0, t, 0.04);
      toms.gain.setTargetAtTime(now.toms * 0.8, t, 0.15);
      if (game === prev) return;
      // Ohne laufenden Context (noch keine Geste, verborgener Tab) würden sich Klänge aufstauen.
      const list = cues(prev, game);
      prev = game;
      if (audio.state === "running") for (const c of list) play(c, game);
    },
    setMuted(muted: boolean) {
      master.gain.setTargetAtTime(muted ? 0 : level, audio.currentTime, 0.03);
    },
    dispose() {
      window.clearInterval(scheduler);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      for (const src of live) {
        src.onended = null;
        try {
          src.stop();
        } catch {
          // Quelle war schon gestoppt.
        }
        src.disconnect();
      }
      live.clear();
      for (const n of [toms, music, master]) n.disconnect();
    },
  };
}

// Verbindet den Mixer mit dem TV: Context erst nach einer Geste des Gastgebers, Pause bei verborgenem Tab, beim
// Verlassen des Spiels wird er geschlossen.
export function useHuntAudio(game: HuntHostView) {
  const mixer = useRef<Mixer>(undefined);
  const latest = useRef(game);
  latest.current = game;
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(muteKey) === "1";
    } catch {
      return false;
    }
  });
  const quiet = useRef(muted);
  quiet.current = muted;
  const [locked, setLocked] = useState(() => !context());
  useEffect(() => {
    const ensure = () => {
      if (!mixer.current) {
        mixer.current = createMixer();
        mixer.current?.setMuted(quiet.current);
        mixer.current?.update(latest.current);
      }
      setLocked(!mixer.current);
    };
    const gesture = () => {
      unlock();
      ensure();
    };
    const visibility = () => {
      const audio = context();
      if (document.hidden) void audio?.suspend().catch(() => undefined);
      else void audio?.resume().catch(() => undefined);
    };
    ensure();
    window.addEventListener("pointerdown", gesture);
    window.addEventListener("keydown", gesture);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("pointerdown", gesture);
      window.removeEventListener("keydown", gesture);
      document.removeEventListener("visibilitychange", visibility);
      mixer.current?.dispose();
      mixer.current = undefined;
      release();
    };
  }, []);
  useEffect(() => mixer.current?.update(game), [game]);
  useEffect(() => mixer.current?.setMuted(muted), [muted]);
  return {
    muted,
    locked,
    toggle() {
      try {
        localStorage.setItem(muteKey, muted ? "0" : "1");
      } catch {
        // Privater Modus: gilt nur für diese Sitzung.
      }
      setMuted(!muted);
    },
  };
}
