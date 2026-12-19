import { output } from "../settings.ts";
// Spukvilla: prozedurales Spuk-Audio (Web Audio) für den TV (Spec 3.4). Handys spielen keine Töne.
// Alle Auslöser sind öffentliche Daten (Ereignisse, `ghost`, Zustände, Restzeit). Der Herzschlag folgt dem Spielstand
// (ohnmächtige Jäger, Restzeit) und nie der Nähe des Geists – sie ist am TV gar nicht bekannt.
// Freigeschaltet über unlock() nach einem Klick; beim Verlassen wird alles gestoppt und der Context geschlossen.
import { useEffect, useRef, useState } from "react";
import { tvBpm, type MansionEvent, type MansionPublic } from "../../shared/mansion.ts";
import { context, release, unlock } from "../bomb/sound.ts";

export type Mixer = {
  update(game: MansionPublic): void;
  setMuted(muted: boolean): void;
  dispose(): void;
};

export const muteKey = "couch:mansion:mute";

export function createMixer(): Mixer | undefined {
  const ctx = context();
  if (!ctx) return;
  const audio: AudioContext = ctx;
  const master = audio.createGain();
  master.gain.value = 0.9;
  master.connect(output(audio));
  const stoppable: { stop(): void }[] = [];
  const timers = new Set<number>();
  let muted = false;
  let alive = true;

  // --- Rauschquellen -----------------------------------------------------------------------
  const white = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const w = white.getChannelData(0);
  for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
  const brown = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
  const b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < b.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    b[i] = last * 3.5;
  }
  const noise = (buffer: AudioBuffer, t: number, length?: number) => {
    const src = audio.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start(t);
    if (length !== undefined) src.stop(t + length);
    return src;
  };

  // --- Einzelklänge --------------------------------------------------------------------------
  const blip = (
    freq: number,
    t: number,
    length: number,
    type: OscillatorType,
    volume: number,
    to?: number,
    out: AudioNode = master,
  ) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    osc.connect(gain).connect(out);
    osc.start(t);
    osc.stop(t + length + 0.02);
  };
  const thump = (freq: number, t: number, volume: number) => {
    const osc = audio.createOscillator();
    const low = audio.createBiquadFilter();
    const gain = audio.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    low.type = "lowpass";
    low.frequency.value = 140;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(low).connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.25);
  };
  // Rauschburst mit Filter-Sweep und Hüllkurve.
  const burst = (
    t: number,
    length: number,
    type: BiquadFilterType,
    from: number,
    to: number,
    volume: number,
    q = 1,
    buffer = white,
  ) => {
    const src = noise(buffer, t, length + 0.05);
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.05, length / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter).connect(gain).connect(master);
  };

  const click = () => {
    const t = audio.currentTime;
    blip(2000, t, 0.008, "square", 0.05);
    burst(t, 0.012, "highpass", 3000, 6000, 0.04);
  };
  const creak = () => burst(audio.currentTime, 0.4, "bandpass", 180, 90, 0.07, 9);
  const thunder = () => {
    const t = audio.currentTime;
    burst(t, 2.5, "lowpass", 900, 60, 0.6, 0.8, brown);
    burst(t, 0.25, "lowpass", 2400, 300, 0.25);
  };
  // Kichern: drei Dreieck-Blips 600→900 Hz mit 7-Hz-Vibrato.
  const giggle = () => {
    const t0 = audio.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = t0 + i * 0.15;
      const osc = audio.createOscillator();
      const vib = audio.createOscillator();
      const depth = audio.createGain();
      const gain = audio.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(600, t);
      osc.frequency.exponentialRampToValueAtTime(900, t + 0.12);
      vib.frequency.value = 7;
      depth.gain.value = 24;
      vib.connect(depth).connect(osc.frequency);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      osc.connect(gain).connect(master);
      osc.start(t);
      vib.start(t);
      osc.stop(t + 0.15);
      vib.stop(t + 0.15);
    }
  };
  // Schock-Akkord: Sägezahn-Cluster, harter Einsatz.
  const shock = () => {
    const t = audio.currentTime;
    const low = audio.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 1400;
    low.connect(master);
    for (const f of [233, 277, 330, 466]) blip(f, t, 0.7, "sawtooth", 0.05, undefined, low);
  };
  const helpCall = () => {
    const t = audio.currentTime;
    blip(880, t, 0.22, "square", 0.04);
    blip(660, t + 0.24, 0.3, "square", 0.04);
  };
  const revive = () => {
    const t = audio.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => blip(f, t + i * 0.1, 0.35, "triangle", 0.09));
  };
  const battery = () => {
    const t = audio.currentTime;
    blip(1320, t, 0.12, "sine", 0.08);
    blip(1760, t + 0.09, 0.18, "sine", 0.08);
  };
  const glass = () => {
    const t = audio.currentTime;
    [2400, 2800, 3200].forEach((f, i) => blip(f, t + i * 0.05, 0.2, "triangle", 0.05));
  };
  const crackle = () => {
    const t = audio.currentTime;
    burst(t, 0.6, "bandpass", 4000, 800, 0.1, 2);
    for (let i = 0; i < 6; i++) blip(1800 + i * 300, t + i * 0.08, 0.04, "square", 0.03);
  };
  const fanfare = () => {
    const t = audio.currentTime;
    [784, 988, 1175, 1568].forEach((f, i) => {
      blip(f, t + i * 0.16, 0.9, "triangle", 0.09);
      blip(f * 2, t + i * 0.16, 0.6, "sine", 0.03);
    });
  };
  const organ = () => {
    const t = audio.currentTime;
    const low = audio.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 700;
    low.connect(master);
    for (const f of [110, 130.8, 164.8]) blip(f, t, 2.2, "sawtooth", 0.07, undefined, low);
  };

  // --- Dauerklänge ---------------------------------------------------------------------------
  // Atmosphäre: braunes Rauschen, Tiefpass 300 Hz, Wind-LFO 0,1 Hz.
  const wind = noise(brown, audio.currentTime);
  const windLow = audio.createBiquadFilter();
  windLow.type = "lowpass";
  windLow.frequency.value = 300;
  const windGain = audio.createGain();
  windGain.gain.value = 0;
  const windLfo = audio.createOscillator();
  const windDepth = audio.createGain();
  windLfo.frequency.value = 0.1;
  windDepth.gain.value = 0.025;
  windLfo.connect(windDepth).connect(windGain.gain);
  wind.connect(windLow).connect(windGain).connect(master);
  windLfo.start();
  // Brutzeln: Hochpass-Rauschen mit schneller Amplitudenmodulation, Lautstärke nach Zahl der Kegel.
  const fry = noise(white, audio.currentTime);
  const fryHigh = audio.createBiquadFilter();
  fryHigh.type = "highpass";
  fryHigh.frequency.value = 3200;
  const fryAm = audio.createGain();
  fryAm.gain.value = 0.5;
  const fryLfo = audio.createOscillator();
  const fryDepth = audio.createGain();
  fryLfo.type = "square";
  fryLfo.frequency.value = 37;
  fryDepth.gain.value = 0.5;
  fryLfo.connect(fryDepth).connect(fryAm.gain);
  const fryGain = audio.createGain();
  fryGain.gain.value = 0;
  fry.connect(fryHigh).connect(fryAm).connect(fryGain).connect(master);
  fryLfo.start();
  stoppable.push(wind, windLfo, fry, fryLfo);

  // Herzschlag: Terminplaner mit kleinem Vorlauf; Tempo aus dem Spielstand.
  let bpm = 60;
  let beating = false;
  let nextBeat = audio.currentTime + 0.5;
  const scheduler = window.setInterval(() => {
    if (!beating) {
      nextBeat = Math.max(nextBeat, audio.currentTime + 0.3);
      return;
    }
    while (nextBeat < audio.currentTime + 0.25) {
      thump(55, nextBeat, 0.3);
      thump(48, nextBeat + 0.17, 0.22);
      nextBeat += 60 / bpm;
    }
  }, 100);
  // Dielenknarren: zufällig alle 4–9 s, ortlos (Client-Zufall).
  let creaking = false;
  const scheduleCreak = () => {
    const id = window.setTimeout(
      () => {
        timers.delete(id);
        if (!alive) return;
        if (creaking) creak();
        scheduleCreak();
      },
      4000 + Math.random() * 5000,
    );
    timers.add(id);
  };
  scheduleCreak();

  // --- Zustandsabgleich -----------------------------------------------------------------------
  let prev: MansionPublic | undefined;
  let lastEvent = 0;
  let outcomeKey = "";
  let clickedAt = 0;
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (alive) fn();
    }, ms);
    timers.add(id);
  };
  const play = (e: MansionEvent) => {
    if (e.kind === "blitz") later(thunder, 600 + Math.random() * 600); // Donner 0,6–1,2 s später
    else if (e.kind === "schreck") giggle();
    else if (e.kind === "ohnmacht") shock();
    else if (e.kind === "hilfe") helpCall();
    else if (e.kind === "belebt") revive();
    else if (e.kind === "aufgesammelt") battery();
    else if (e.kind === "spiegel") glass();
    else if (e.kind === "flackern") crackle();
  };
  const lampOn = (g: MansionPublic) => g.hunters.map((h) => h.lamp === "on" || h.lamp === "flicker");

  function update(game: MansionPublic) {
    const hunting = game.phase === "hunt" && !game.paused;
    const now = audio.currentTime;
    windGain.gain.setTargetAtTime(hunting ? 0.05 : 0, now, 0.4);
    creaking = hunting;
    const fainted = game.hunters.filter((h) => h.online && h.state === "fainted").length;
    bpm = tvBpm(fainted, game.seconds);
    beating = hunting;
    // Brutzeln nur, solange der Geist im Licht steht.
    const frying = hunting && game.ghost?.why === "licht";
    fryGain.gain.setTargetAtTime(frying ? Math.min(0.12, 0.04 * (game.ghost?.beams ?? 1)) : 0, now, 0.03);

    if (!prev || prev.id !== game.id) {
      // Erste Ansicht: nur Basiswerte merken, nichts abspielen.
      lastEvent = Math.max(0, ...game.events.map((e) => e.id));
      prev = game;
      outcomeKey = game.outcome ? game.id + game.round + game.outcome : "";
      return;
    }
    for (const e of game.events) {
      if (e.id <= lastEvent) continue;
      lastEvent = e.id;
      play(e);
    }
    // Lampenklick beim Ein- und Ausschalten, höchstens 8 pro Sekunde.
    const was = lampOn(prev),
      is = lampOn(game);
    if (is.some((on, i) => on !== was[i]) && game.phase === "hunt" && performance.now() - clickedAt > 125) {
      clickedAt = performance.now();
      click();
    }
    if (game.outcome && outcomeKey !== game.id + game.round + game.outcome) {
      outcomeKey = game.id + game.round + game.outcome;
      if (game.outcome === "gebannt") fanfare();
      else if (game.outcome !== "aborted") organ();
    }
    prev = game;
  }

  return {
    update,
    setMuted(value) {
      muted = value;
      master.gain.setTargetAtTime(muted ? 0 : 0.9, audio.currentTime, 0.05);
    },
    dispose() {
      alive = false;
      window.clearInterval(scheduler);
      for (const id of timers) window.clearTimeout(id);
      timers.clear();
      for (const s of stoppable) {
        try {
          s.stop();
        } catch {
          // Quelle war schon gestoppt.
        }
      }
      for (const n of [wind, windLow, windGain, windLfo, windDepth, fry, fryHigh, fryAm, fryLfo, fryDepth, fryGain, master])
        try {
          n.disconnect();
        } catch {
          // Knoten war schon getrennt.
        }
    },
  };
}

// Verbindet den Mixer mit dem TV. Der AudioContext entsteht erst nach einer Nutzer-Interaktion (Klick des
// Gastgebers), pausiert bei verborgenem Tab und wird beim Verlassen des Spiels rückstandsfrei geschlossen.
export function useMansionAudio(game: MansionPublic) {
  const mixer = useRef<Mixer | undefined>(undefined);
  const latest = useRef(game);
  latest.current = game;
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem(muteKey) === "1";
    } catch {
      return false;
    }
  });
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const [locked, setLocked] = useState(() => !context());
  useEffect(() => {
    const ensure = () => {
      if (!mixer.current) {
        mixer.current = createMixer();
        mixer.current?.setMuted(mutedRef.current);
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
      if (!audio) return;
      if (document.hidden) void audio.suspend().catch(() => undefined);
      else void audio.resume().catch(() => undefined);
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
  useEffect(() => {
    mixer.current?.update(game);
  }, [game]);
  useEffect(() => {
    mixer.current?.setMuted(muted);
  }, [muted]);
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
