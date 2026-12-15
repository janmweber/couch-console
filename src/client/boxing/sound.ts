// Synthetische Boxkampf-Klänge (Web Audio). Freigeschaltet über unlock() beim Start-Klick des Hosts.
let ctx: AudioContext | undefined;
const live = new Set<AudioScheduledSourceNode>();

export function unlock() {
  if (!window.AudioContext) return;
  ctx ??= new AudioContext();
  void ctx.resume();
}

// Stoppt alle laufenden Klänge (beim Verlassen); der AudioContext bleibt bestehen.
export function silence() {
  for (const n of live) {
    try {
      n.stop();
    } catch {
      // bereits beendet
    }
    n.disconnect();
  }
  live.clear();
}

function track<N extends AudioScheduledSourceNode>(node: N) {
  live.add(node);
  node.onended = () => {
    live.delete(node);
    node.disconnect();
  };
  return node;
}

function noise(audio: AudioContext, seconds: number) {
  const length = Math.max(1, Math.floor(audio.sampleRate * seconds));
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = track(audio.createBufferSource());
  src.buffer = buffer;
  return src;
}

// Dumpfer Treffer: Rauschburst durch Tiefpass plus Sinus mit Pitch-Drop.
function hit(strength: number) {
  if (!ctx) return;
  const a = ctx,
    t = a.currentTime;
  const volume = Math.min(0.9, 0.25 + strength * 0.04);
  const burst = noise(a, 0.05);
  const lp = a.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 500;
  const g1 = a.createGain();
  g1.gain.setValueAtTime(volume, t);
  g1.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
  burst.connect(lp).connect(g1).connect(a.destination);
  burst.start(t);
  const osc = track(a.createOscillator());
  osc.frequency.setValueAtTime(90, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.15);
  const g2 = a.createGain();
  g2.gain.setValueAtTime(volume, t);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(g2).connect(a.destination);
  osc.start(t);
  osc.stop(t + 0.22);
}

// Leder-Klatsch beim Block.
function block() {
  if (!ctx) return;
  const a = ctx,
    t = a.currentTime;
  const src = noise(a, 0.03);
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1500;
  bp.Q.value = 1.4;
  const g = a.createGain();
  g.gain.setValueAtTime(0.5, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
  src.connect(bp).connect(g).connect(a.destination);
  src.start(t);
}

// Luftschlag beim Ausweichen.
function whoosh() {
  if (!ctx) return;
  const a = ctx,
    t = a.currentTime;
  const src = noise(a, 0.14);
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 2;
  bp.frequency.setValueAtTime(2000, t);
  bp.frequency.exponentialRampToValueAtTime(600, t + 0.12);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.25, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
  src.connect(bp).connect(g).connect(a.destination);
  src.start(t);
}

// Ringglocke: Teiltöne 830 Hz × {1; 2,76; 5,4}, exponentiell abklingend.
function bell(strikes: number) {
  if (!ctx) return;
  const a = ctx;
  for (let i = 0; i < strikes; i++) {
    const t = a.currentTime + i * 0.32;
    [1, 2.76, 5.4].forEach((ratio, j) => {
      const osc = track(a.createOscillator());
      osc.frequency.value = 830 * ratio;
      const g = a.createGain();
      g.gain.setValueAtTime(0.16 / (j + 1), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 1.4 / (j + 1));
      osc.connect(g).connect(a.destination);
      osc.start(t);
      osc.stop(t + 1.5);
    });
  }
}

export const sounds = { hit, block, whoosh, bell };
