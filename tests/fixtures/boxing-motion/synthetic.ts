import { calibrate, type Sample, type Vec } from "../../../src/client/boxing/gesture.ts";
import type { Recording } from "../../../src/client/boxing/recording.ts";
import { seeded } from "../../seeded.ts";

// Kompakte synthetische Fixtures statt tausender JSON-Zeilen. Die Profile
// simulieren mögliche Gerätevarianten, keine Messungen an konkreten Handys.
export const profiles = [
  { browser: "Safari", platform: "iOS", hz: 60, sign: -1, linear: true },
  { browser: "Chrome", platform: "Android", hz: 50, sign: 1, linear: true },
  { browser: "Chrome", platform: "Android", hz: 30, sign: 1, linear: false },
];

export function synthetic({ browser, platform, hz, sign, linear }: typeof profiles[number]): Recording {
  const rand = seeded(510);
  const noise = () => rand(101) / 100 - 0.5;
  const motion: Sample[] = [], orientation: Recording["orientation"] = [], rest: Sample[] = [];
  const g = [0, 9.5, 2.45];
  const interval = 1000 / hz;
  let gamma = 4;
  for (let t = -1700, n = 0; t < 18000; t += interval + noise() * 3, n++) {
    const index = Math.floor((t - 1000) / 800);
    const dt = t - 1000 - index * 800;
    const axis = index < 5 ? [0.04, 0.24, -0.97] : index < 10
      ? [index % 2 ? -1 : 1, 0.1, -0.05] : [0.03, 0.97, 0.24];
    const peak = (center: number, width: number) => Math.exp(-(((dt - center) / width) ** 2));
    const a = index < 0 || index >= 15 ? 0 : (32 + noise() * 4) * peak(90, 43) - 25 * peak(220, 54);
    const acceleration = axis.map(x => sign * (x * a + noise())) as Vec;
    const raw = acceleration.map((v, i) => v + sign * g[i]) as Vec;
    if (n % 2 === 0) {
      gamma = 4 + noise() + (t >= 13500 && t < 14000 ? -26 : t >= 14500 && t < 15000 ? 26 : 0);
      if (t >= 0) orientation.push({ t, beta: 76, gamma, alpha: 30 });
    }
    const sample = { t, interval, raw, acceleration: linear ? acceleration : undefined, beta: 76, gamma };
    (t < 0 ? rest : motion).push(sample);
  }
  return {
    version: 1, browser, platform, sensitivity: "normal", motion, orientation,
    calibration: calibrate(rest)!,
    events: [{ t: 15500, move: { t: "guard", on: true } }, { t: 16500, move: { t: "guard", on: false } }],
  };
}
