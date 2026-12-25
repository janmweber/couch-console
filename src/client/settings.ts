// Gemeinsame Lautstärke aller Spiele am TV. Wird im Browser gemerkt (localStorage) und wirkt live auf jeden
// AudioContext, der seinen Ausgang über output() bzw. musicOutput() bezieht. Die Spiele-Mixer behalten ihre eigenen
// Pegel; die Hauptlautstärke wirkt dahinter auf Effekte und Musik, während die Musik-Regler nur die Musik steuern.
import { useSyncExternalStore } from "react";

export const volumeKey = "couch:volume";
export const mutedKey = "couch:muted";
export const musicVolumeKey = "couch:musicVolume";
export const musicMutedKey = "couch:musicMuted";

const defaultMusicVolume = 0.6;
const clamp = (value: number) => Math.min(1, Math.max(0, value));

function readNumber(storageKey: string, fallback: number) {
  try {
    const stored = localStorage.getItem(storageKey);
    const value = Number(stored);
    return stored !== null && Number.isFinite(value) ? clamp(value) : fallback;
  } catch {
    return fallback;
  }
}

function readFlag(storageKey: string) {
  try {
    return localStorage.getItem(storageKey) === "1";
  } catch {
    return false;
  }
}

let volume = readNumber(volumeKey, 1);
let muted = readFlag(mutedKey);
let musicVolume = readNumber(musicVolumeKey, defaultMusicVolume);
let musicMuted = readFlag(musicMutedKey);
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

// Stummschaltung für alle Spiele (inkl. Musik); die Lautstärke bleibt dabei erhalten.
export const getMuted = () => muted;

export function setMuted(value: boolean) {
  muted = value;
  try {
    localStorage.setItem(mutedKey, value ? "1" : "0");
  } catch {
    /* Ohne Speicher gilt der Wert nur für diese Sitzung. */
  }
  for (const listener of listeners) listener();
}

export function useMuted() {
  return useSyncExternalStore(subscribe, getMuted);
}

// Getrennte Lautstärke für Hintergrundmusik (wirkt zusätzlich zur Gesamtlautstärke).
export const getMusicVolume = () => musicVolume;

export function setMusicVolume(value: number) {
  musicVolume = clamp(Math.round(value * 100) / 100);
  try {
    localStorage.setItem(musicVolumeKey, String(musicVolume));
  } catch {
    /* Ohne Speicher gilt der Wert nur für diese Sitzung. */
  }
  for (const listener of listeners) listener();
}

export function useMusicVolume() {
  return useSyncExternalStore(subscribe, getMusicVolume);
}

export const getMusicMuted = () => musicMuted;

export function setMusicMuted(value: boolean) {
  musicMuted = value;
  try {
    localStorage.setItem(musicMutedKey, value ? "1" : "0");
  } catch {
    /* Ohne Speicher gilt der Wert nur für diese Sitzung. */
  }
  for (const listener of listeners) listener();
}

export function useMusicMuted() {
  return useSyncExternalStore(subscribe, getMusicMuted);
}

// Wahrnehmung ist logarithmisch: Der Regler wirkt quadratisch, 100 % bleiben unverändert laut.
export const gainOf = (value: number) => value * value;

const level = () => (muted ? 0 : gainOf(volume));
const musicLevel = () => (musicMuted ? 0 : gainOf(musicVolume));

// Wurde in diesem Fenster schon einmal geklickt? Dann darf Ton auch ohne neuen Klick starten. Nötig, wenn ein Handy mit
// Host-Rechten das Spiel startet und am Fernseher niemand etwas drückt.
export const gestured = () => typeof navigator !== "undefined" && !!navigator.userActivation?.hasBeenActive;

const outputs = new WeakMap<AudioContext, GainNode>();
const musicOutputs = new WeakMap<AudioContext, GainNode>();

// Ausgang eines AudioContext mit Hauptlautstärke. Statt ctx.destination verwenden.
export function output(ctx: AudioContext): AudioNode {
  let node = outputs.get(ctx);
  if (!node) {
    const main = ctx.createGain();
    main.gain.value = level();
    main.connect(ctx.destination);
    const stop = subscribe(() => {
      if (ctx.state !== "closed")
        main.gain.setTargetAtTime(level(), ctx.currentTime, 0.03);
    });
    ctx.addEventListener("statechange", () => {
      if (ctx.state === "closed") stop();
    });
    outputs.set(ctx, (node = main));
  }
  return node;
}

// Musik-Ausgang eines AudioContext: hängt vor output(ctx), sodass Musik-Regler und Hauptregler zusammenwirken.
export function musicOutput(ctx: AudioContext): AudioNode {
  let node = musicOutputs.get(ctx);
  if (!node) {
    const bus = ctx.createGain();
    bus.gain.value = musicLevel();
    bus.connect(output(ctx));
    const stop = subscribe(() => {
      if (ctx.state !== "closed")
        bus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.04);
    });
    ctx.addEventListener("statechange", () => {
      if (ctx.state === "closed") stop();
    });
    musicOutputs.set(ctx, (node = bus));
  }
  return node;
}
