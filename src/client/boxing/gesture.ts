import type { BoxMove, Hand, Lean, PunchKind } from "../../shared/boxing.ts";

export type Vec = [number, number, number];
export type Sample = {
  t: number; // lokale, monotone Zeit in ms
  interval?: number;
  raw: Vec; // einschließlich Schwerkraft
  acceleration?: Vec;
  rotation?: Vec; // um X, Y, Z in Grad/s
  beta: number;
  gamma: number;
  hand?: Hand;
};
export type Detected = Extract<BoxMove, { t: "punch" | "lean" }>;
export type Sensitivity = "light" | "normal" | "strong";
export type Calibration = {
  g0: Vec;
  up: Vec;
  fwd: Vec;
  side: Vec;
  beta0: number;
  gamma0: number;
};

const dot = (a: Vec, b: Vec) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
const magnitude = (a: Vec) => Math.hypot(...a);
const unit = (a: Vec): Vec => {
  const m = magnitude(a);
  return [a[0]/m, a[1]/m, a[2]/m];
};
const mix = (a: Vec, b: Vec, k: number): Vec => [
  a[0] + k*(b[0]-a[0]), a[1] + k*(b[1]-a[1]), a[2] + k*(b[2]-a[2]),
];
const cross = (a: Vec, b: Vec): Vec => [
  a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0],
];

export const calibrationMs = 1500;
export function calibrate(samples: Sample[]): Calibration | undefined {
  if (samples.length < 2 || samples.at(-1)!.t - samples[0].t < calibrationMs) return;
  const mean = (read: (s: Sample) => number) => samples.reduce((sum, s) => sum + read(s), 0) / samples.length;
  const m = mean(s => magnitude(s.raw));
  if (mean(s => (magnitude(s.raw) - m) ** 2) >= 0.6) return;
  const g0: Vec = [mean(s => s.raw[0]), mean(s => s.raw[1]), mean(s => s.raw[2])];
  if (magnitude(g0) < 1) return;
  // Im Hochformat zeigt +Y nach oben. Einige Geräte liefern die
  // Beschleunigung (einschließlich g) mit umgekehrtem Vorzeichen.
  const up = unit(g0[1] < 0 ? [-g0[0], -g0[1], -g0[2]] : g0);
  // Rückseite des Handys auf die Ebene senkrecht zur Schwerkraft projizieren.
  const forward: Vec = [up[2]*up[0], up[2]*up[1], up[2]**2 - 1];
  if (magnitude(forward) < 0.01) return; // flach liegend, keine eindeutige Vorwärtsrichtung
  const fwd = unit(forward);
  return { g0, up, fwd, side: cross(up, fwd), beta0: mean(s => s.beta), gamma0: mean(s => s.gamma) };
}

type Frame = { sample: Sample; a: Vec; m: number };

export function createClassifier({ calibration: c, sensitivity = "normal" }: {
  calibration: Calibration;
  sensitivity?: Sensitivity;
}) {
  const scale = { light: 0.75, normal: 1, strong: 1.3 }[sensitivity];
  const frames: Frame[] = [];
  let gravity = c.g0, smooth: Vec = [0, 0, 0];
  let armed = true, quietSince: number | undefined, trigger: number | undefined;
  let lastPunch = -Infinity;
  let next: Hand = "left";
  let lean: Lean = 0, candidate: Lean = 0, since = 0;

  function classify({ sample, a }: Frame): Detected | undefined {
    const f = dot(a, c.fwd), s = dot(a, c.side), u = dot(a, c.up);
    const turn = sample.rotation ? dot(sample.rotation, c.up) : 0;
    let kind: PunchKind;
    if (f > 1.3 * Math.max(Math.abs(s), Math.abs(u))) kind = "jab";
    else if (Math.abs(s) > Math.max(Math.abs(f), Math.abs(u)) || Math.abs(turn) > 300 * scale) kind = "hook";
    else if (u > Math.max(Math.abs(f), Math.abs(s))) kind = "upper";
    else return;
    // up × fwd zeigt nach links. Ein Schwung nach links kommt von rechts.
    const hand = kind === "hook" ? ((s || turn) > 0 ? "right" : "left") : sample.hand ?? next;
    if (kind !== "hook" && !sample.hand) next = next === "left" ? "right" : "left";
    return { t: "punch", hand, kind, zone: sample.beta - c.beta0 < -20 ? "body" : "head" };
  }

  function push(sample: Sample): Detected[] {
    const { t, raw } = sample;
    if (frames.length && t <= frames.at(-1)!.sample.t) return [];
    gravity = mix(gravity, raw, 0.1);
    const linear: Vec = sample.acceleration ?? [raw[0]-gravity[0], raw[1]-gravity[1], raw[2]-gravity[2]];
    const [x, y, z] = linear;
    smooth = mix(smooth, c.g0[1] < 0 ? [-x, -y, -z] : linear, 0.5);
    const m = magnitude(smooth);
    frames.push({ sample, a: smooth, m });
    while (frames[0].sample.t < t - 120) frames.shift();

    if (quietSince !== undefined && t - quietSince >= 80 && t - lastPunch >= 250) armed = true;
    if (m < 5 * scale) quietSince ??= t;
    else quietSince = undefined;
    if (armed && m > 14 * scale) {
      trigger = t;
      armed = false;
    }
    if (trigger !== undefined) {
      candidate = lean;
      if (t - trigger < 60) return [];
      const start = trigger;
      trigger = undefined;
      let peak: Frame | undefined;
      for (const frame of frames)
        if (frame.sample.t >= start && frame.sample.t <= start + 60 && (!peak || frame.m > peak.m)) peak = frame;
      const punch = peak && classify(peak);
      if (punch) {
        lastPunch = t;
        return [punch];
      }
    }
    if (t - lastPunch < 200) return [];
    const delta = sample.gamma - c.gamma0;
    const target = delta > 18 ? 1 : delta < -18 ? -1 : Math.abs(delta) < 10 ? 0 : lean;
    if (target !== candidate) {
      candidate = target;
      since = t;
    }
    if (target === lean || t - since < 60) return [];
    lean = target;
    return [{ t: "lean", dir: lean }];
  }
  return { push };
}
