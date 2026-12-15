import type { Calibration, Detected, Sample, Sensitivity } from "./gesture.ts";
import type { Orientation } from "./sensors.ts";

// Rohwerte in Gerätekoordinaten, t in ms ab dem lokalen Zeitursprung.
// motion enthält auch das zum Abtastzeitpunkt verwendete Winkelpaar.
export type Recording = {
  version: 1;
  platform: string;
  browser: string;
  calibration: Calibration;
  sensitivity: Sensitivity;
  motion: Sample[];
  orientation: Orientation[];
  events: { t: number; move: Detected | { t: "guard"; on: boolean } }[];
};

export function download(recording: Recording) {
  const blob = new Blob([JSON.stringify(recording)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "boxing-motion-" + Date.now() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
