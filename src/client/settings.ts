// Gemeinsame Lautstärke aller Spiele am TV. Wird im Browser gemerkt (localStorage) und wirkt live auf jeden
// AudioContext, der seinen Ausgang über output() bezieht. Die Spiele-Mixer behalten ihre eigenen Pegel und
// Stummschalter; die Lautstärke hier wirkt zusätzlich als Hauptregler dahinter.
import { useSyncExternalStore } from "react";

export const volumeKey = "couch:volume";

const clamp = (value: number) => Math.min(1, Math.max(0, value));

function read() {
  try {
    const stored = localStorage.getItem(volumeKey);
    const value = Number(stored);
    return stored !== null && Number.isFinite(value) ? clamp(value) : 1;
  } catch {
    return 1;
  }
}

let volume = read();
const listeners = new Set<() => void>();

export const getVolume = () => volume;

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function setVolume(value: number) {
  volume = clamp(Math.round(value * 100) / 100);
  try {
    localStorage.setItem(volumeKey, String(volume));
  } catch {
    /* Ohne Speicher gilt der Wert nur für diese Sitzung. */
  }
  for (const listener of listeners) listener();
}

export function useVolume() {
  return useSyncExternalStore(subscribe, getVolume);
}

// Wahrnehmung ist logarithmisch: Der Regler wirkt quadratisch, 100 % bleiben unverändert laut.
export const gainOf = (value: number) => value * value;

const outputs = new WeakMap<AudioContext, GainNode>();

// Ausgang eines AudioContext mit Hauptlautstärke. Statt ctx.destination verwenden.
export function output(ctx: AudioContext): AudioNode {
  let node = outputs.get(ctx);
  if (!node) {
    const main = ctx.createGain();
    main.gain.value = gainOf(volume);
    main.connect(ctx.destination);
    const stop = subscribe(() => {
      if (ctx.state !== "closed")
        main.gain.setTargetAtTime(gainOf(volume), ctx.currentTime, 0.03);
    });
    ctx.addEventListener("statechange", () => {
      if (ctx.state === "closed") stop();
    });
    outputs.set(ctx, (node = main));
  }
  return node;
}
