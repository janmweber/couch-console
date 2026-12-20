import test from "node:test";
import assert from "node:assert/strict";
import {
  gainOf,
  getMusicMuted,
  getMusicVolume,
  getMuted,
  getVolume,
  musicOutput,
  output,
  setMusicMuted,
  setMusicVolume,
  setMuted,
  setVolume,
} from "../src/client/settings.ts";

// Minimaler AudioContext-Ersatz: genügt, um Haupt- und Musikregler zu prüfen.
function fakeContext() {
  const nodes: {
    gain: { value: number; setTargetAtTime: (value: number) => void };
    calls: number[];
    connect: (node: unknown) => void;
    target: unknown;
  }[] = [];
  const listeners: (() => void)[] = [];
  const ctx = {
    state: "running" as string,
    currentTime: 0,
    destination: { name: "destination" },
    createGain: () => {
      const calls: number[] = [];
      const node = {
        gain: {
          value: -1,
          setTargetAtTime: (value: number) => void calls.push(value),
        },
        calls,
        connect: (target: unknown) => void (node.target = target),
        target: undefined as unknown,
      };
      nodes.push(node);
      return node;
    },
    addEventListener: (_type: string, fn: () => void) => void listeners.push(fn),
  };
  return {
    ctx: ctx as unknown as AudioContext,
    nodes,
    close: () => {
      ctx.state = "closed";
      for (const fn of listeners) fn();
    },
    raw: ctx,
  };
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
  const { ctx, nodes, close, raw } = fakeContext();
  const node = output(ctx);
  const gain = nodes[0];
  assert.equal(node, gain);
  assert.equal(gain.target, raw.destination);
  assert.equal(gain.gain.value, gainOf(1));
  assert.equal(output(ctx), node, "pro Context nur ein Regler");

  setVolume(0.5);
  assert.deepEqual(gain.calls, [gainOf(0.5)]);
  setVolume(0);
  assert.equal(gain.calls.at(-1), 0);

  // Ein geschlossener Context wird nicht mehr angesprochen.
  close();
  const before = gain.calls.length;
  setVolume(0.8);
  assert.equal(gain.calls.length, before);
  setVolume(1);
});

test("Stummschaltung: Ausgang geht auf 0, die Lautstärke bleibt erhalten", () => {
  const { ctx, nodes } = fakeContext();
  setVolume(0.6);
  setMuted(true);
  assert.equal(getMuted(), true);
  output(ctx);
  const gain = nodes[0];
  assert.equal(gain.gain.value, 0, "neuer Context startet stumm");
  setMuted(false);
  assert.equal(gain.calls.at(-1), gainOf(0.6));
  assert.equal(getVolume(), 0.6);
  setMuted(true);
  assert.equal(gain.calls.at(-1), 0);
  setMuted(false);
  setVolume(1);
});

test("Musikregler: eigener Bus vor output(), begrenzt, stummschaltbar und sauber bei close()", () => {
  assert.equal(getMusicVolume(), 0.6);
  setMusicVolume(0.454);
  assert.equal(getMusicVolume(), 0.45);
  setMusicVolume(2);
  assert.equal(getMusicVolume(), 1);
  setMusicVolume(-1);
  assert.equal(getMusicVolume(), 0);
  setMusicVolume(0.6);

  const { ctx, nodes, close } = fakeContext();
  const bus = musicOutput(ctx);
  const main = output(ctx);
  assert.equal(musicOutput(ctx), bus, "pro Context nur ein Musik-Bus");
  const musicNode = nodes.find((n) => (n as unknown) === bus);
  assert(musicNode);
  assert.equal(musicNode.target, main, "Musik-Bus hängt vor dem Hauptregler");
  assert.equal(musicNode.gain.value, gainOf(0.6));

  setMusicMuted(true);
  assert.equal(getMusicMuted(), true);
  assert.equal(musicNode.calls.at(-1), 0);
  setMusicMuted(false);
  assert.equal(musicNode.calls.at(-1), gainOf(0.6));

  setMusicVolume(0.8);
  assert.equal(musicNode.calls.at(-1), gainOf(0.8));

  close();
  const before = musicNode.calls.length;
  setMusicVolume(0.3);
  assert.equal(musicNode.calls.length, before);
  setMusicVolume(0.6);
});
