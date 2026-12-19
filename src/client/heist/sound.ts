import { output } from "../settings.ts";
// Prozedurales Heist-Audio (Web Audio) für den TV. Nutzt ausschließlich öffentliche Daten
// (Spec 2.6.6): Herzschlag-Tempo aus Restzeit und Alarm, Lautstärke aus den Tarnladungen –
// nie aus der Nähe des verborgenen Diebs zu einem Licht. Handys spielen keine Töne.
import { useEffect, useRef, useState } from "react";
import { laserLive, tps, grid, type HeistPublic } from "../../shared/heist.ts";
import { context, release, unlock } from "../bomb/sound.ts";

export type Mixer = {
  update(game: HeistPublic): void;
  setMuted(muted: boolean): void;
  dispose(): void;
};

export function createMixer(): Mixer | undefined {
  const ctx = context();
  if (!ctx) return;
  const audio: AudioContext = ctx;
  const master = audio.createGain();
  master.gain.value = 0.9;
  master.connect(output(audio));
  const stoppable: { stop(): void }[] = [];
  let muted = false;

  // Rauschpuffer für Zischen und Hydraulik.
  const noiseBuffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = (t: number, length: number) => {
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;
    src.start(t);
    src.stop(t + length);
    return src;
  };

  // --- Einzelklänge -----------------------------------------------------------------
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
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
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
  const hiss = (
    t: number,
    length: number,
    type: BiquadFilterType,
    from: number,
    to: number,
    volume: number,
    q = 1,
  ) => {
    const src = noise(t, length + 0.05);
    const filter = audio.createBiquadFilter();
    const gain = audio.createGain();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + length);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(filter).connect(gain).connect(master);
    return gain;
  };

  // Sonar mit Feedback-Delay.
  const delay = audio.createDelay(1);
  delay.delayTime.value = 0.2;
  const feedback = audio.createGain();
  feedback.gain.value = 0.42;
  const wet = audio.createGain();
  wet.gain.value = 0.5;
  delay.connect(feedback).connect(delay);
  delay.connect(wet).connect(master);
  const sonar = () => {
    const t = audio.currentTime;
    blip(1200, t, 0.22, "sine", 0.1, undefined, master);
    blip(1200, t, 0.22, "sine", 0.1, undefined, delay);
  };
  const glass = () => {
    const t = audio.currentTime;
    [2400, 2800, 3200].forEach((f, i) => blip(f, t + i * 0.045, 0.16, "triangle", 0.07));
    hiss(t, 0.09, "highpass", 5000, 7000, 0.08);
  };
  const hydraulic = () => {
    const t = audio.currentTime;
    hiss(t, 0.6, "bandpass", 300, 1200, 0.1, 3);
    thump(80, t + 0.58, 0.45);
  };
  const emp = () => {
    const t = audio.currentTime;
    const g = hiss(t, 0.8, "bandpass", 5200, 380, 0.14, 2);
    for (let i = 1; i < 10; i++) g.gain.setValueAtTime(0.03 + Math.random() * 0.1, t + 0.05 * i);
    blip(3200, t, 0.5, "square", 0.025, 220);
  };
  const zap = () => blip(1400, audio.currentTime, 0.25, "sawtooth", 0.07, 160);
  const smack = () => {
    const t = audio.currentTime;
    thump(95, t, 0.5);
    blip(220, t, 0.12, "square", 0.05, 90);
  };
  const jingle = (notes: number[], type: OscillatorType, step: number, volume: number) => {
    const t = audio.currentTime;
    notes.forEach((f, i) => blip(f, t + i * step, step * 1.7, type, volume));
  };

  // --- Dauerklänge --------------------------------------------------------------------
  const hum = audio.createOscillator();
  const humLow = audio.createBiquadFilter();
  const humGain = audio.createGain();
  const lfo = audio.createOscillator();
  const lfoDepth = audio.createGain();
  hum.type = "sawtooth";
  hum.frequency.value = 110;
  humLow.type = "lowpass";
  humLow.frequency.value = 400;
  humGain.gain.value = 0;
  lfo.frequency.value = 5.5;
  lfoDepth.gain.value = 0.006;
  lfo.connect(lfoDepth).connect(humGain.gain);
  hum.connect(humLow).connect(humGain).connect(master);
  hum.start();
  lfo.start();
  stoppable.push({ stop: () => hum.stop() }, { stop: () => lfo.stop() });

  let siren: { stop(): void } | undefined;
  const startSiren = (seconds: number) => {
    siren?.stop();
    const t = audio.currentTime;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.06, t + 0.15);
    gain.gain.setValueAtTime(0.06, t + Math.max(0.2, seconds - 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    gain.connect(master);
    const oscs = [audio.createOscillator(), audio.createOscillator()];
    oscs.forEach((osc, k) => {
      osc.type = k ? "square" : "sawtooth";
      osc.detune.value = k ? -14 : 0;
      for (let i = 0; i * 0.4 < seconds; i++)
        osc.frequency.linearRampToValueAtTime(i % 2 ? 900 : 600, t + i * 0.4 + 0.3);
      osc.frequency.setValueAtTime(600, t);
      const level = audio.createGain();
      level.gain.value = k ? 0.35 : 1;
      osc.connect(level).connect(gain);
      osc.start(t);
      osc.stop(t + seconds + 0.05);
    });
    siren = {
      stop() {
        gain.gain.cancelScheduledValues(audio.currentTime);
        gain.gain.setTargetAtTime(0.0001, audio.currentTime, 0.03);
        for (const o of oscs) o.stop(audio.currentTime + 0.2);
      },
    };
  };

  // Herzschlag: Terminplaner mit kleinem Vorlauf.
  let bpm = 60;
  let beat = 0.32;
  let active = false;
  let nextBeat = audio.currentTime + 0.5;
  const scheduler = setInterval(() => {
    if (!active) {
      nextBeat = Math.max(nextBeat, audio.currentTime + 0.3);
      return;
    }
    while (nextBeat < audio.currentTime + 0.25) {
      thump(55, nextBeat, beat);
      thump(48, nextBeat + 0.17, beat * 0.75);
      nextBeat += 60 / bpm;
    }
  }, 100);
  stoppable.push({ stop: () => clearInterval(scheduler) });

  // --- Zustandsabgleich ---------------------------------------------------------------
  let prev: HeistPublic | undefined;
  let lastPing = 0;
  let outcomeKey = "";
  function update(game: HeistPublic) {
    const g = grid(game.map);
    const heist = game.phase === "heist" && !game.paused;
    const total = Math.max(1, game.setup.seconds);
    const rest = Math.max(0, Math.min(1, game.seconds / total));
    bpm = 60 + 60 * (1 - rest) + (game.alarm ? 20 : 0);
    // Weniger Tarnladungen = kräftigerer Puls.
    beat = 0.22 + 0.2 * (1 - game.charges / Math.max(1, game.maxCharges));
    active = heist;
    const liveLasers = g.def.lasers.filter((l, i) => laserLive(l, i, game.lasers)).length;
    humGain.gain.setTargetAtTime(heist ? 0.03 * liveLasers : 0, audio.currentTime, 0.15);

    if (!prev || prev.id !== game.id) {
      // Erste Ansicht: nur Basiswerte merken, nichts abspielen.
      lastPing = Math.max(0, ...game.pings.map((p) => p.id));
      prev = game;
      outcomeKey = game.outcome ? game.id + game.round + game.outcome : "";
      return;
    }
    for (const p of game.pings) {
      if (p.id <= lastPing) continue;
      lastPing = p.id;
      sonar();
      if (p.kind === "glas") glass();
      else if (p.kind === "laser") zap();
      else if (p.kind === "kontakt") smack();
      else if (p.kind === "sensor") blip(880, audio.currentTime, 0.12, "square", 0.04);
    }
    if (game.doors.some((d, i) => d.state === "closing" && prev!.doors[i]?.state !== "closing")) hydraulic();
    if (game.alarm && (!prev.alarm || game.alarm.ticks > prev.alarm.ticks)) startSiren(game.alarm.ticks / tps);
    else if (!game.alarm && prev.alarm) siren?.stop();
    const jamsNow = game.cams.filter((c) => c.down > 0).length + game.lasers.jammed.length;
    const jamsBefore = prev.cams.filter((c) => c.down > 0).length + prev.lasers.jammed.length;
    if (jamsNow > jamsBefore) emp();
    if (game.outcome && outcomeKey !== game.id + game.round + game.outcome) {
      outcomeKey = game.id + game.round + game.outcome;
      siren?.stop();
      if (game.outcome === "caught") jingle([440, 330, 247, 185], "square", 0.2, 0.08);
      else if (game.outcome === "escaped") jingle([523, 659, 784, 1046, 1318], "triangle", 0.14, 0.1);
      else if (game.outcome === "timeout") jingle([196, 147], "triangle", 0.3, 0.08);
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
      siren?.stop();
      for (const s of stoppable) {
        try {
          s.stop();
        } catch {
          // Quelle war schon gestoppt.
        }
      }
      for (const n of [hum, lfo, humLow, humGain, lfoDepth, delay, feedback, wet, master])
        try {
          n.disconnect();
        } catch {
          // Knoten war schon getrennt.
        }
    },
  };
}

// Verbindet das Mixer-Modul mit dem TV. Der AudioContext wird erst nach einer Nutzer-Interaktion
// aktiv (Klick des Gastgebers) und beim Verlassen rückstandsfrei geschlossen.
export function useHeistAudio(game: HeistPublic) {
  const mixer = useRef<Mixer | undefined>(undefined);
  const latest = useRef(game);
  latest.current = game;
  const [muted, setMuted] = useState(() => localStorage.getItem("couch:heist-mute") === "1");
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  useEffect(() => {
    const ensure = () => {
      if (!mixer.current) {
        mixer.current = createMixer();
        mixer.current?.setMuted(mutedRef.current);
        mixer.current?.update(latest.current);
      }
    };
    const gesture = () => {
      unlock();
      ensure();
    };
    ensure();
    window.addEventListener("pointerdown", gesture);
    window.addEventListener("keydown", gesture);
    return () => {
      window.removeEventListener("pointerdown", gesture);
      window.removeEventListener("keydown", gesture);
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
    toggle() {
      localStorage.setItem("couch:heist-mute", muted ? "0" : "1");
      setMuted(!muted);
    },
  };
}
