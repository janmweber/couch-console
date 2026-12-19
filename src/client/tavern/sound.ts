import { output } from "../settings.ts";
// Prozedurale Kneipenklänge (Web Audio), nur am Fernseher. Erst nach einem Klick des Gastgebers.
let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let ambience: AudioBufferSourceNode | undefined;
let muted = false;

export function unlock() {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(output(ctx));
  }
  void ctx.resume();
  startAmbience();
}

export function setMuted(value: boolean) {
  muted = value;
  if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 0.9, ctx.currentTime, 0.05);
}
export const isMuted = () => muted;

function noiseBuffer(seconds: number, brown = false) {
  const audio = ctx!;
  const length = Math.floor(audio.sampleRate * seconds);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = brown ? (last + 0.02 * white) / 1.02 : white;
    data[i] = brown ? last * 3.5 : white;
  }
  return buffer;
}

// Rauschburst durch einen Filter, mit kurzer Hüllkurve.
function burst(
  at: number,
  length: number,
  type: BiquadFilterType,
  freq: number,
  volume: number,
  q = 1,
) {
  if (!ctx || !master) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(length);
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const gain = ctx.createGain();
  const t = ctx.currentTime + at;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
  src.stop(t + length + 0.05);
}

function tone(
  at: number,
  freq: number,
  length: number,
  type: OscillatorType,
  volume: number,
  glide?: number,
) {
  if (!ctx || !master) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t = ctx.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glide) osc.frequency.exponentialRampToValueAtTime(glide, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

function startAmbience() {
  if (!ctx || !master || ambience) return;
  // Raumton: leises braunes Rauschen und ein tiefes Brummen.
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(4, true);
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  src.connect(filter).connect(gain).connect(master);
  src.start();
  const hum = ctx.createOscillator();
  const humGain = ctx.createGain();
  hum.frequency.value = 50;
  humGain.gain.value = 0.012;
  hum.connect(humGain).connect(master);
  hum.start();
  ambience = src;
}

export const sounds = {
  rustle(cards = 4) {
    for (let i = 0; i < cards; i++)
      burst(i * 0.07 + Math.random() * 0.03, 0.09, "bandpass", 2600 + Math.random() * 1600, 0.12, 0.8);
  },
  flip() {
    burst(0, 0.06, "highpass", 3200, 0.16);
    tone(0.01, 1400, 0.04, "square", 0.02);
  },
  accuse() {
    tone(0, 70, 0.6, "sine", 0.5, 45);
    for (const f of [233, 277, 311]) tone(0.02, f, 0.7, "sawtooth", 0.05, f * 0.96);
  },
  truth() {
    for (const [i, f] of [196, 247, 294].entries()) tone(i * 0.08, f, 0.5, "triangle", 0.08);
  },
  lie() {
    for (const [i, f] of [311, 220, 147].entries()) tone(i * 0.1, f, 0.45, "sawtooth", 0.06);
  },
  spin(ms = 1500) {
    // Ratschen mit abnehmender Frequenz.
    let at = 0,
      step = 1 / 14;
    while (at < ms / 1000 - 0.05) {
      burst(at, 0.025, "highpass", 2200, 0.12);
      tone(at, 2600, 0.02, "square", 0.012);
      at += step;
      step *= 1.12;
    }
  },
  heartbeat(speed = 1) {
    tone(0, 58, 0.16, "sine", 0.6, 40);
    tone(0.28 / speed, 48, 0.18, "sine", 0.45, 34);
  },
  click() {
    tone(0, 1900, 0.03, "square", 0.08);
    tone(0.005, 620, 0.25, "triangle", 0.05, 600);
    burst(0, 0.04, "highpass", 4000, 0.12);
  },
  bang() {
    if (!ctx || !master) return;
    burst(0, 1.1, "lowpass", 900, 0.9);
    burst(0, 0.18, "highpass", 1500, 0.6);
    tone(0, 90, 0.5, "sine", 0.7, 30);
  },
  // Teufel: tiefes Dröhnen mit schwebender, verstimmter Quinte.
  devil() {
    tone(0, 55, 2.2, "sawtooth", 0.12, 41);
    tone(0, 58.3, 2.2, "sawtooth", 0.1, 43);
    for (const [i, f] of [311, 330, 466].entries()) tone(0.15 + i * 0.12, f, 1.6, "triangle", 0.04, f * 0.94);
    burst(0, 1.8, "lowpass", 300, 0.25);
  },
  // Chaos: hektisches, zufälliges Durcheinander.
  chaos() {
    for (let i = 0; i < 14; i++) {
      const f = 180 + Math.random() * 900;
      tone(i * 0.08, f, 0.14, "square", 0.025, f * (0.6 + Math.random() * 0.8));
    }
    burst(0, 0.6, "bandpass", 1200, 0.2, 0.6);
  },
  // Hahn spannen, wenn sich jemand zum Ziel dreht.
  cock() {
    burst(0, 0.05, "highpass", 2500, 0.22);
    tone(0.07, 900, 0.05, "square", 0.05);
    burst(0.12, 0.04, "highpass", 3400, 0.18);
  },
  // Würfelbluff: Becher schütteln – Klackern, dann dumpfer Schlag auf den Tisch.
  roll(ms = 1800) {
    const end = ms / 1000 - 0.35;
    for (let at = 0; at < end; at += 0.045 + Math.random() * 0.05)
      burst(at, 0.03, "bandpass", 1800 + Math.random() * 2400, 0.09 + Math.random() * 0.06, 2);
    tone(end + 0.05, 110, 0.25, "sine", 0.55, 60);
    burst(end + 0.05, 0.12, "lowpass", 600, 0.35);
  },
  knock() {
    tone(0, 180, 0.12, "sine", 0.35, 120);
    burst(0, 0.05, "lowpass", 900, 0.2);
  },
  lift() {
    burst(0, 0.45, "bandpass", 900, 0.12, 0.5);
    tone(0.35, 140, 0.18, "sine", 0.2, 90);
  },
  // Zählen: Tick, mit jedem Treffer etwas höher.
  tick(n = 1) {
    tone(0, 520 + n * 45, 0.08, "triangle", 0.12);
  },
  // Gift: Gluckern als Sinusglissando mit 6-Hz-Amplitudenmodulation.
  drink(ms = 2000) {
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    const len = ms / 1000 - 0.3;
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + len);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 6;
    const depth = ctx.createGain();
    depth.gain.value = 0.08;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.1, t + 0.1);
    gain.gain.setValueAtTime(0.1, t + len - 0.2);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
    lfo.connect(depth).connect(gain.gain);
    osc.connect(gain).connect(master);
    osc.start(t);
    lfo.start(t);
    osc.stop(t + len + 0.05);
    lfo.stop(t + len + 0.05);
  },
  survive() {
    for (const [i, f] of [262, 330].entries()) tone(i * 0.12, f, 0.35, "triangle", 0.07);
  },
  poisoned() {
    tone(0, 220, 1.6, "sawtooth", 0.07, 55);
    tone(0.1, 233, 1.5, "sawtooth", 0.05, 58);
    burst(0.2, 0.9, "lowpass", 400, 0.25);
  },
  bell() {
    for (const [i, f] of [523, 1047, 1394, 1760].entries()) tone(0, f, 2.4 - i * 0.4, "sine", 0.06 / (i + 1));
  },
};
