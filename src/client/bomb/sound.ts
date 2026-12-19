import { output } from "../settings.ts";
// Web-Audio-Töne für den TV. Erst nach einem Klick des Gastgebers freigeschaltet.
let ctx: AudioContext | undefined;

export function unlock() {
  if (!window.AudioContext) return;
  ctx ??= new AudioContext();
  void ctx.resume().catch(() => undefined);
}

// Gemeinsamer AudioContext (z. B. für das Heist-Audio); nur nach unlock() vorhanden.
export function context() {
  return ctx;
}

// Context schließen und vergessen. Das nächste unlock() erzeugt einen frischen.
export function release() {
  const audio = ctx;
  ctx = undefined;
  void audio?.close().catch(() => undefined);
}

export function tone(
  notes: number[],
  length = 0.14,
  type: OscillatorType = "sine",
  volume = 0.12,
) {
  if (!ctx) return;
  const audio = ctx;
  notes.forEach((f, i) => {
    const osc = audio.createOscillator(),
      gain = audio.createGain(),
      t = audio.currentTime + i * length;
    osc.type = type;
    osc.frequency.value = f;
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length * 1.8);
    osc.connect(gain).connect(output(audio));
    osc.start(t);
    osc.stop(t + length * 2);
  });
}

export function boom() {
  if (!ctx) return;
  const audio = ctx;
  const length = audio.sampleRate * 1.2;
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++)
    data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  filter.type = "lowpass";
  filter.frequency.value = 700;
  gain.gain.value = 0.5;
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(output(audio));
  source.start();
}

export const sounds = {
  tick: (urgent: boolean) =>
    tone([urgent ? 1320 : 880], 0.05, "square", urgent ? 0.06 : 0.035),
  solved: () => tone([660, 990], 0.09, "triangle"),
  strike: () => tone([180, 120], 0.16, "sawtooth", 0.1),
  cleared: () => tone([523, 659, 784], 0.12, "triangle"),
  defused: () => tone([523, 659, 784, 1046, 1318], 0.13, "triangle"),
};
