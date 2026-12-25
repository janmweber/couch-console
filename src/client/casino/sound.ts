import { useEffect, useRef } from "react";
import { doubleMs, moonMs } from "../../shared/casino/crash.ts";
import { dropMs, spinMs } from "../../shared/casino/roulette.ts";
import type { CasinoView } from "../../shared/casino/types.ts";
import { gestured, output } from "../settings.ts";
import { viewOf } from "./util.ts";

// Sofa-Casino: alle Klänge per Web Audio, nur am Fernseher (Spec 4.7). Der Ausgang läuft über output(ctx), damit
// Lautstärke und Stummschaltung aus dem Einstellungsmenü wirken. Auslöser sind Übergänge der Host-Ansicht.
type Cue = "chips" | "flip" | "pling" | "win" | "boom" | "away" | "tick" | "lift" | "bell" | "photo" | "stamp" | "fanfare";

let ctx: AudioContext | undefined;
let master: GainNode | undefined;
let white: AudioBuffer | undefined;

// Erst nach einem Klick des Gastgebers hörbar; ohne Geste bleibt der Context einfach stumm.
export function unlock() {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(output(ctx));
  }
  void ctx.resume().catch(() => undefined);
}

// Beim Verlassen des Spiels: alles schließen und vergessen. Damit enden auch laufende Klänge.
function dispose() {
  const audio = ctx;
  ctx = master = white = undefined;
  void audio?.close().catch(() => undefined);
}

function noiseBuffer(audio: AudioContext) {
  if (!white) {
    white = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const data = white.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  return white;
}

function envelope(audio: AudioContext, t: number, length: number, volume: number, attack = 0.006) {
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(master!);
  return gain;
}

// Ton mit Hüllkurve; `to` gleitet die Frequenz bis zum Ende.
function note(at: number, length: number, from: number, volume: number, type: OscillatorType, to = from) {
  const audio = ctx!;
  const t = audio.currentTime + at;
  const osc = audio.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + length);
  osc.connect(envelope(audio, t, length, volume));
  osc.start(t);
  osc.stop(t + length + 0.02);
}

function burst(at: number, length: number, freq: number, volume: number, type: BiquadFilterType = "bandpass") {
  const audio = ctx!;
  const t = audio.currentTime + at;
  const src = audio.createBufferSource();
  src.buffer = noiseBuffer(audio);
  src.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  src.connect(filter).connect(envelope(audio, t, length, volume));
  src.start(t, Math.random() * 0.9);
  src.stop(t + length + 0.02);
}

const click = (at: number, pitch: number, volume: number) => {
  note(at, 0.05, pitch, volume, "triangle", pitch * 0.7);
  burst(at, 0.03, pitch * 1.6, volume * 0.9);
};

const cues: Record<Cue, () => void> = {
  // Keramik auf Keramik
  chips() {
    for (let i = 0; i < 4; i++) click(i * 0.055 + Math.random() * 0.02, 2300 + Math.random() * 900, 0.09);
  },
  flip() {
    burst(0, 0.09, 1500, 0.22, "highpass");
    burst(0.07, 0.04, 700, 0.3);
  },
  pling() {
    note(0, 0.5, 1318.51, 0.14, "sine");
    note(0.07, 0.7, 1975.53, 0.12, "sine");
  },
  win() {
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => note(i * 0.07, 0.45, f, 0.11, "triangle"));
    for (let i = 0; i < 6; i++) click(0.25 + i * 0.05, 2600 + Math.random() * 900, 0.05);
  },
  boom() {
    burst(0, 1.5, 420, 0.75, "lowpass");
    burst(0, 0.25, 2400, 0.3);
    note(0, 1.1, 130, 0.5, "sine", 30);
  },
  away() {
    burst(0, 1.1, 900, 0.12, "highpass");
    note(0, 0.9, 420, 0.08, "sine", 1500);
  },
  tick() {
    note(0, 0.12, 660, 0.12, "square", 640);
  },
  lift() {
    note(0, 0.35, 1320, 0.1, "square", 1300);
    burst(0, 1.4, 600, 0.35, "lowpass");
  },
  // Startglocke der Rennbahn
  bell() {
    for (let i = 0; i < 5; i++) {
      note(i * 0.11, 0.5, 1245, 0.09, "triangle");
      note(i * 0.11, 0.35, 2790, 0.05, "sine");
    }
  },
  photo() {
    burst(0, 0.05, 4200, 0.3);
    burst(0.09, 0.07, 2600, 0.24);
  },
  // Dumpfer Schlag und Kassenklingel
  stamp() {
    burst(0, 0.09, 260, 0.7, "lowpass");
    note(0, 0.16, 150, 0.4, "sine", 60);
    note(0.2, 0.5, 2093, 0.08, "sine");
  },
  fanfare() {
    [392, 523.25, 659.25].forEach((f, i) => note(i * 0.13, 0.18, f, 0.12, "square"));
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => note(0.42, 1, f, 0.075, "square"));
    note(0.42, 1, 130.81, 0.16, "triangle");
    for (let i = 0; i < 10; i++) click(0.6 + i * 0.06, 2300 + Math.random() * 1200, 0.05);
  },
};

function play(cue: Cue) {
  if (ctx?.state === "running") cues[cue]();
}

// ---------- Laufende Klänge: beginnen bei `ms` ihres Abschnitts und liefern ihr Ende ----------

type Loop = "wheel" | "flight" | "race";

const loops: Record<Loop, (ms: number) => () => void> = {
  // Kugel im Kessel: gleichmäßiges Rollen in `spin`, in `drop` langsamer, dazu Klicks der Sprünge.
  wheel(ms) {
    const audio = ctx!;
    const t = audio.currentTime;
    const total = (spinMs + dropMs - 600 - ms) / 1000;
    const slow = Math.max(0.05, (spinMs - ms) / 1000);
    if (total <= slow) return () => undefined;
    const src = audio.createBufferSource();
    src.buffer = noiseBuffer(audio);
    src.loop = true;
    src.playbackRate.setValueAtTime(1, t + slow);
    src.playbackRate.linearRampToValueAtTime(0.35, t + total);
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 2.5;
    filter.frequency.setValueAtTime(760, t + slow);
    filter.frequency.linearRampToValueAtTime(300, t + total);
    // Umlaufen der Kugel als leises An- und Abschwellen
    const wobble = audio.createOscillator();
    wobble.frequency.setValueAtTime(1.8, t + slow);
    wobble.frequency.linearRampToValueAtTime(0.5, t + total);
    const depth = audio.createGain();
    depth.gain.value = 0.07;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.2, t + slow);
    gain.gain.linearRampToValueAtTime(0.09, t + total);
    wobble.connect(depth).connect(gain.gain);
    const out = audio.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(1, t + 0.3);
    out.gain.setValueAtTime(1, t + Math.max(0.31, total - 0.15));
    out.gain.linearRampToValueAtTime(0, t + Math.max(0.32, total));
    src.connect(filter).connect(gain).connect(out).connect(master!);
    src.start(t);
    wobble.start(t);
    // Sprünge, die beim Einsetzen schon vorbei sind, werden nicht nachgeholt.
    const clicks = [1536, 1824, 2112, 2280, 2400].flatMap((at, i) => {
      const wait = spinMs + at - ms;
      return wait > 0 ? [setTimeout(() => ctx === audio && click(0, 1900 - i * 160, 0.2 - i * 0.025), wait)] : [];
    });
    return () => {
      clicks.forEach(clearTimeout);
      fade(audio, out, [src, wobble]);
    };
  },
  // Steigender Ton: die Höhe folgt dem Multiplikator, der sich alle sechs Sekunden verdoppelt.
  flight(ms) {
    const audio = ctx!;
    const t = audio.currentTime;
    const end = t + Math.max(0.1, (moonMs - ms) / 1000);
    const pitch = (at: number) => 95 * 2 ** ((at / doubleMs) * 0.75);
    const out = audio.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.13, t + 0.4);
    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(pitch(ms) * 5, t);
    filter.frequency.exponentialRampToValueAtTime(pitch(moonMs) * 4, end);
    const voices = [1, 1.006, 1.5].map((ratio, i) => {
      const osc = audio.createOscillator();
      osc.type = i < 2 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(pitch(ms) * ratio, t);
      osc.frequency.exponentialRampToValueAtTime(pitch(moonMs) * ratio, end);
      osc.connect(filter);
      osc.start(t);
      return osc;
    });
    filter.connect(out).connect(master!);
    const roar = audio.createBufferSource();
    roar.buffer = noiseBuffer(audio);
    roar.loop = true;
    const low = audio.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.value = 320;
    roar.connect(low).connect(out);
    roar.start(t);
    return () => fade(audio, out, [...voices, roar]);
  },
  // Hufgetrappel im Dreischlag, sechs Pferde leicht versetzt
  race() {
    const audio = ctx!;
    let beat = 0;
    const id = setInterval(() => {
      if (ctx !== audio || audio.state !== "running") return;
      if (beat++ % 4 === 3) return;
      for (let i = 0; i < 2; i++) {
        const at = Math.random() * 0.05;
        note(at, 0.06, 150 + Math.random() * 70, 0.12, "sine", 80);
        burst(at, 0.04, 500 + Math.random() * 300, 0.1);
      }
    }, 95);
    return () => clearInterval(id);
  },
};

// Blendet in wenigen Millisekunden aus, damit nichts knackt.
function fade(audio: AudioContext, out: GainNode, sources: AudioScheduledSourceNode[]) {
  if (audio.state === "closed") return;
  const t = audio.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setTargetAtTime(0, t, 0.02);
  for (const source of sources) source.stop(t + 0.15);
}

type Section = { key: string; loop: Loop; ms: number };

// Laufender Klang zum aktuellen Abschnitt. Kessel und Kugelfall teilen sich einen.
function sectionOf(game: CasinoView): Section | undefined {
  const table = game.table;
  if (!table) return;
  const beat = table.game.beat;
  const key = String(game.step); // bleibt während `play` gleich
  if (beat?.name === "spin") return { key, loop: "wheel", ms: beat.elapsed };
  if (beat?.name === "drop") return { key, loop: "wheel", ms: spinMs + beat.elapsed };
  if (beat?.name === "flight") return { key, loop: "flight", ms: beat.elapsed };
  if (beat?.name === "race") return { key, loop: "race", ms: beat.elapsed };
}

type Snapshot = {
  phase: string;
  table: string; // Tisch und Runde
  stage?: string;
  beat?: string;
  ready: number;
  cards: number;
  outs: number;
  credit: number;
};

function snapshot(game: CasinoView): Snapshot {
  const { table } = game;
  const cards = table && viewOf(table.game, "blackjack");
  return {
    phase: game.phase,
    table: table ? `${table.game.kind}:${table.round}` : "",
    stage: table?.stage,
    beat: table?.game.beat?.name,
    ready: table?.stage === "bet" ? table.ready.length : 0,
    cards: cards ? cards.dealer.filter(Boolean).length + cards.hands.reduce((sum, h) => sum + h.cards.length, 0) : 0,
    outs: (table && viewOf(table.game, "crash")?.outs.length) ?? 0,
    credit: game.credit?.n ?? 0,
  };
}

// Klänge zwischen zwei aufeinanderfolgenden Ständen.
function between(before: Snapshot, now: Snapshot, game: CasinoView): Cue[] {
  const list: Cue[] = [];
  if (now.credit > before.credit) list.push("stamp");
  if (now.phase === "summary" && before.phase !== "summary") list.push("fanfare");
  const { table } = game;
  if (!table) return list;
  const same = now.table === before.table;
  if (same && now.ready > before.ready) list.push("chips");
  if (now.stage === "play" && before.stage === "bet") list.push("chips");
  if (same && now.cards > before.cards) list.push("flip");
  if (now.beat !== before.beat) {
    if (now.beat === "flight") list.push("lift");
    if (now.beat === "race") list.push("bell");
    if (now.beat === "photo") list.push("photo");
    const end = viewOf(table.game, "crash")?.end;
    if (now.beat === "crashed" && end) list.push(end.how === "boom" ? "boom" : end.how === "moon" ? "fanfare" : "away");
  }
  if (same && now.outs > before.outs) list.push("pling");
  if (now.stage === "payout" && before.stage === "play" && table.results?.some((r) => r.payout > r.stake)) list.push("win");
  return list;
}

export function useCasinoSound(game: CasinoView, online: boolean) {
  const before = useRef<Snapshot>(undefined);
  const muted = useRef<string>(undefined); // Abschnitt, in den man hineingeraten ist: sein Dauerklang bleibt aus
  const ticked = useRef({ round: "", count: 0 }); // schon gespielte Countdown-Schläge
  const running = online && !game.paused;
  const section = running ? sectionOf(game) : undefined; // nach der Pause setzt der Dauerklang an seiner Stelle ein

  // Der erste Stand nach dem Laden oder Wiederverbinden dient nur als Vergleichsbasis.
  useEffect(() => {
    if (!online) {
      before.current = undefined;
      return;
    }
    const now = snapshot(game);
    const last = before.current;
    before.current = now;
    if (!last) muted.current = section?.key;
    else for (const cue of between(last, now, game)) play(cue);
  }, [game, online]);

  // Dauerklänge enden mit ihrem Abschnitt, beim Verlassen und bei Verbindungsabbruch.
  useEffect(() => {
    if (!section || section.key === muted.current || ctx?.state !== "running") return;
    return loops[section.loop](section.ms);
  }, [section?.key, section?.loop]);

  // Countdown der Rakete
  const countdown = running && game.table?.game.beat?.name === "countdown" ? game.table.game.beat : undefined;
  const countKey = countdown && `${game.table?.round}`;
  useEffect(() => {
    if (!countdown || !countKey) return;
    if (ticked.current.round !== countKey) ticked.current = { round: countKey, count: 0 };
    const timers = [0, 1, 2]
      .map((i) => ({ i, wait: i * 1000 - countdown.elapsed }))
      .filter(({ i, wait }) => i >= ticked.current.count && wait > -150)
      .map(({ i, wait }) =>
        setTimeout(() => {
          ticked.current.count = i + 1;
          play("tick");
        }, Math.max(0, wait)),
      );
    return () => timers.forEach(clearTimeout);
  }, [countKey]);

  useEffect(() => {
    if (gestured()) unlock();
    return dispose;
  }, []);
}
