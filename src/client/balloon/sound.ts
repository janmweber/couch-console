// Balloon Burst: prozedurale Klänge, nur am Fernseher (Spec 5.5). Der Ausgang läuft über output(ctx), damit Lautstärke
// und Stummschaltung aus dem Einstellungsmenü wirken. Alles folgt aus Übergängen der Host-Ansicht: Vor der Auflösung
// steht darin nichts über Grenze oder Haltedauern, also ist davon auch nichts zu hören.
import { useEffect, useRef } from "react";
import { countdownMs, endsAt, lagMs, pctAt, revealTiming, runAt, windowOf, type BalloonTvView } from "../../shared/balloon.ts";
import { gestured, output } from "../settings.ts";

const settleMs = 1_000; // so lange bleibt es nach dem Wiederverbinden still
const creaks = 48; // so oft knarzt das Gummi in einem Lauf

type Sound = "tick" | "go" | "hiss" | "click" | "creak" | "plop" | "bang" | "fanfare" | "deflate";
type Cue = { sound: Sound; at: number; value?: number }; // at: ms, value: Länge in ms beim Zischen, Druck 0…1 beim Knarzen

// --- Was klingt wann? ------------------------------------------------------------------------------

// Alle Klänge, die mit Beginn der Phase schon feststehen, in ms ab Phasenbeginn.
function planOf({ phase, balloon, results = [] }: BalloonTvView): Cue[] {
  if (phase === "countdown") return [3, 2, 1].map((n) => ({ sound: "tick", at: countdownMs - n * 1_000 }));
  // Ein Zischen für alle zusammen, egal wer gerade pumpt.
  if (phase === "pump" && balloon)
    return [
      { sound: "go", at: 0 },
      { sound: "hiss", at: 0, value: windowOf(balloon) + 2 * lagMs },
    ];
  if (phase !== "reveal") return [];
  const pumped = results.filter((r) => r.outcome !== "none");
  if (!pumped.length) return [];
  const { runAt: from, run } = revealTiming;
  // Gleicher Prozentwert heißt gleicher Moment: Ein Plopp genügt.
  const stops = new Set(pumped.filter((r) => r.outcome === "safe").map((r) => endsAt(results, r.seat)));
  return [
    ...Array.from({ length: creaks }, (_, i): Cue => {
      const k = runAt(i / creaks);
      return { sound: "creak", at: from + run * k, value: pctAt(k) };
    }),
    ...[...stops].map((at): Cue => ({ sound: "plop", at })),
    ...pumped.filter((r) => r.outcome === "bust").map((r): Cue => ({ sound: "bang", at: endsAt(results, r.seat) })),
  ];
}

function cuesOf(last: BalloonTvView, now: BalloonTvView): Cue[] {
  const { clock } = now;
  if (now.paused || !clock) return [];
  const cues: Cue[] = [];
  // Neue Phase oder Ende einer Pause: planen, was noch kommt. Verpasstes wird nicht nachgeholt.
  if (last.id !== now.id || last.step !== now.step || last.paused) {
    const elapsed = clock.now - clock.phaseAt;
    for (const cue of planOf(now)) if (cue.at > elapsed - 150) cues.push({ ...cue, at: Math.max(0, cue.at - elapsed) });
  }
  if (last.id !== now.id) return cues;
  // Der letzte Stopp beendet das Pumpen und kommt deshalb erst mit der Auflösung an.
  if (last.phase === "pump" && now.seats.some((s) => s.done && !last.seats.find((l) => l.seat === s.seat)?.done))
    cues.push({ sound: "click", at: 0 });
  if (now.phase === "reveal" && now.settled && !last.settled)
    cues.push({ sound: now.results?.some((r) => r.winner) ? "fanfare" : "deflate", at: 0 });
  return cues;
}

// --- Klangerzeugung --------------------------------------------------------------------------------

let ctx: AudioContext | undefined;
let bus: GainNode | undefined; // Klänge der laufenden Phase
let noise: AudioBuffer | undefined;
let closing: number | undefined;

// Erst nach einem Klick hörbar; ohne Geste bleibt der Context einfach stumm.
export function unlock() {
  if (!window.AudioContext) return;
  ctx ??= new AudioContext();
  void ctx.resume().catch(() => undefined);
}

function dispose() {
  const audio = ctx;
  ctx = bus = noise = undefined;
  void audio?.close().catch(() => undefined);
}

// Neue Phase, Pause, Trennung oder Verlassen: Was noch läuft oder geplant ist, verklingt sofort.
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

// Zeiten in Sekunden. `steady` hält die Lautstärke bis kurz vor dem Ende, sonst klingt der Ton gleichmäßig aus.
type Shape = { at: number; length: number; from: number; to?: number; volume: number; attack?: number; steady?: boolean };

function envelope(t: number, { length, volume, attack = 0.006, steady }: Shape) {
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + Math.min(attack, length / 2));
  if (steady) gain.gain.setValueAtTime(volume, t + length - Math.min(0.15, length / 2));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(outlet());
  return gain;
}

// Gefiltertes Rauschen; `to` verschiebt das Filter bis zum Ende.
function air(shape: Shape & { q?: number; type?: BiquadFilterType }) {
  const audio = ctx!;
  if (!noise) {
    noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const { at, length, from, to, q = 1, type = "bandpass" } = shape;
  const t = audio.currentTime + at;
  const src = audio.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  if (to) filter.frequency.exponentialRampToValueAtTime(to, t + length);
  src.connect(filter).connect(envelope(t, shape));
  src.start(t, Math.random() * 0.9);
  src.stop(t + length + 0.02);
}

// Ton mit Hüllkurve; `to` gleitet die Frequenz bis zum Ende. `band` lässt ihn nasal wie Gummi klingen.
function tone(shape: Shape & { type?: OscillatorType; cutoff?: number; band?: number }) {
  const audio = ctx!;
  const { at, length, from, to, type = "sine", cutoff = 4_000, band } = shape;
  const t = audio.currentTime + at;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  const filter = audio.createBiquadFilter();
  filter.type = band ? "bandpass" : "lowpass";
  filter.frequency.value = band ?? cutoff;
  if (band) filter.Q.value = 3;
  osc.connect(filter).connect(envelope(t, shape));
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function brass(from: number, at: number, length: number, volume: number) {
  tone({ at, length, from, volume, type: "sawtooth", cutoff: 2_300, attack: 0.02 });
  tone({ at, length, from: from * 1.004, volume: volume * 0.6, type: "triangle", attack: 0.02 });
}

// Fanfare und entweichender Ballon müssen zwischen `settled` und dem Ende der Auflösung (1,6 s) Platz haben.
const sounds: Record<Sound, (at: number, value: number) => void> = {
  tick(at) {
    tone({ at, length: 0.18, from: 659, volume: 0.2, type: "triangle", attack: 0.003 });
  },
  go(at) {
    for (const from of [1_047, 1_319, 1_568]) tone({ at, length: 0.5, from, volume: 0.12, type: "triangle", attack: 0.003 });
  },
  hiss(at, value) {
    air({ at, length: value / 1_000, from: 3_400, volume: 0.07, attack: 0.25, q: 0.6, steady: true });
  },
  click(at) {
    tone({ at, length: 0.05, from: 1_900, to: 900, volume: 0.16, type: "square", attack: 0.002 });
    tone({ at: at + 0.045, length: 0.08, from: 420, to: 260, volume: 0.18, type: "triangle", attack: 0.002 });
  },
  creak(at, value) {
    const from = (130 + 430 * value) * (0.96 + Math.random() * 0.08);
    const length = 0.09 + 0.13 * value;
    tone({ at, length, from, to: from * 1.28, volume: 0.1 + 0.14 * value, type: "sawtooth", band: from * 3, attack: 0.02 });
  },
  plop(at) {
    tone({ at, length: 0.15, from: 210, to: 620, volume: 0.32, attack: 0.003 });
    air({ at, length: 0.05, from: 1_400, volume: 0.1, attack: 0.002 });
  },
  bang(at) {
    air({ at, length: 0.06, from: 2_600, volume: 0.42, attack: 0.001, type: "highpass" });
    air({ at, length: 0.32, from: 2_400, to: 220, volume: 0.5, attack: 0.001, q: 0.5, type: "lowpass" });
    tone({ at, length: 0.26, from: 190, to: 46, volume: 0.45, attack: 0.002 });
  },
  fanfare(at) {
    [523, 659, 784].forEach((from, i) => brass(from, at + i * 0.11, 0.15, 0.08));
    for (const from of [523, 659, 784, 1_047]) brass(from, at + 0.35, 1, 0.055);
  },
  // Er saust quietschend davon: flatternde Töne, die immer tiefer fallen.
  deflate(at) {
    const length = 1.35;
    air({ at, length, from: 2_800, to: 700, volume: 0.12, attack: 0.03, q: 0.8 });
    for (let t = 0; t < length - 0.1; t += 0.05) {
      const from = 760 * 0.25 ** (t / length) * (0.9 + Math.random() * 0.2);
      tone({ at: at + t, length: 0.07, from, to: from * 0.86, volume: 0.16, type: "sawtooth", band: from * 2.5 });
    }
  },
};

function play(cues: Cue[]) {
  if (!ctx && gestured()) unlock();
  const audio = ctx;
  if (!audio || audio.state === "closed") return;
  // Ohne Freigabe durch einen Klick wartet resume(). Dann verfällt der Klang, statt später nachzukommen.
  const asked = performance.now();
  void audio.resume().then(
    () => {
      if (ctx === audio && performance.now() - asked < 300)
        for (const { sound, at, value = 0 } of cues) sounds[sound](at / 1_000, value);
    },
    () => undefined,
  );
}

// Der letzte Stand überlebt den Wechsel zur nächsten Partie, sonst bliebe der Start nach „Revanche“ stumm.
let before: BalloonTvView | undefined;
let quietUntil = 0;

// Nur der Fernseher bindet diesen Hook ein, Handys bleiben stumm.
export function useBalloonSound(game: BalloonTvView, online: boolean) {
  const lost = useRef(false);
  useEffect(() => {
    if (!online) {
      before = undefined;
      lost.current = true;
      return hush();
    }
    if (lost.current) {
      lost.current = false;
      quietUntil = performance.now() + settleMs;
    }
    const last = before;
    before = game;
    if (!last) return;
    if (last.id !== game.id || last.step !== game.step || last.paused !== game.paused) hush();
    if (performance.now() < quietUntil) return;
    const cues = cuesOf(last, game);
    if (cues.length) play(cues);
  }, [game, online]);
  // Beim Verlassen sofort still, kurz darauf schließen. Die Frist überbrückt den Wechsel zur nächsten Partie.
  useEffect(() => {
    clearTimeout(closing);
    if (gestured()) unlock();
    return () => {
      hush();
      closing = window.setTimeout(() => {
        before = undefined;
        dispose();
      }, 200);
    };
  }, []);
}
