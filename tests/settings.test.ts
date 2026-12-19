import test from "node:test";
import assert from "node:assert/strict";
import { gainOf, getMuted, getVolume, output, setMuted, setVolume } from "../src/client/settings.ts";

// Minimaler AudioContext-Ersatz: genügt, um den Hauptregler zu prüfen.
function fakeContext() {
  const calls: number[] = [];
  const gain = {
    gain: {
      value: -1,
      setTargetAtTime: (value: number) => void calls.push(value),
    },
    connect: (node: unknown) => void (gain.target = node),
    target: undefined as unknown,
  };
  const listeners: Record<string, () => void> = {};
  const ctx = {
    state: "running" as string,
    currentTime: 0,
    destination: { name: "destination" },
    createGain: () => gain,
    addEventListener: (type: string, fn: () => void) => void (listeners[type] = fn),
  };
  return { ctx: ctx as unknown as AudioContext, gain, calls, listeners, raw: ctx };
}

test("Hauptlautstärke: Standard 100 %, Werte werden begrenzt und gerundet", () => {
  assert.equal(getVolume(), 1);
  setVolume(0.504);
  assert.equal(getVolume(), 0.5);
  setVolume(7);
  assert.equal(getVolume(), 1);
  setVolume(-3);
  assert.equal(getVolume(), 0);
  setVolume(1);
});

test("output() hängt einen Regler vor den Ausgang und folgt der Lautstärke live", () => {
  const { ctx, gain, calls, listeners, raw } = fakeContext();
  const node = output(ctx);
  assert.equal(node, gain);
  assert.equal(gain.target, raw.destination);
  assert.equal(gain.gain.value, gainOf(1));
  assert.equal(output(ctx), node, "pro Context nur ein Regler");

  setVolume(0.5);
  assert.deepEqual(calls, [gainOf(0.5)]);
  setVolume(0);
  assert.equal(calls.at(-1), 0);

  // Ein geschlossener Context wird nicht mehr angesprochen.
  raw.state = "closed";
  listeners.statechange?.();
  const before = calls.length;
  setVolume(0.8);
  assert.equal(calls.length, before);
  setVolume(1);
});

test("Stummschaltung: Ausgang geht auf 0, die Lautstärke bleibt erhalten", () => {
  const { ctx, gain, calls } = fakeContext();
  setVolume(0.6);
  setMuted(true);
  assert.equal(getMuted(), true);
  output(ctx);
  assert.equal(gain.gain.value, 0, "neuer Context startet stumm");
  setMuted(false);
  assert.equal(calls.at(-1), gainOf(0.6));
  assert.equal(getVolume(), 0.6);
  setMuted(true);
  assert.equal(calls.at(-1), 0);
  setMuted(false);
  setVolume(1);
});
