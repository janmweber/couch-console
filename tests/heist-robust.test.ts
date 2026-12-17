// Robustheit (M4): Verbindungsabbrüche von Sicherheit, Dieb, Team und Fernseher.
import test from "node:test";
import assert from "node:assert/strict";
import {
  handoverTicks,
  thiefOfflineTicks,
  tps,
  type HeistPublic,
} from "../src/shared/heist.ts";
import { Heist } from "../src/server/heist.ts";

const players = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ seat: i + 1, name: "S" + (i + 1), character: i }));

// Dieb ist Sitz 1; `off` sind die getrennten Sitze (0 = Fernseher).
function game(n = 3, options: { rotation?: boolean } = {}) {
  const off = new Set<number>();
  let frames = 0;
  const h = new Heist(players(n), () => frames++, (seat) => !off.has(seat), {
    thief: 1,
    manual: true,
    ...options,
  });
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i++) h.step();
  };
  const begin = () => {
    h.command(0, h.id, h.round, { type: "begin" });
    h.command(1, h.id, h.round, { type: "entry", entry: 0 });
    run(12 * tps);
    assert.equal(h.phase, "heist");
  };
  const view = () => h.view(0) as HeistPublic;
  // Alles, was sich während einer Pause nicht bewegen darf.
  const frozen = () => {
    const v = view();
    return JSON.stringify([v.tick, v.seconds, v.doors, v.lights, v.cams, v.lasers, v.guards, v.pings, v.charges]);
  };
  return { h, off, run, begin, view, frozen, frames: () => frames };
}

test("Sicherheit getrennt: Stationen bleiben 8 s, danach Umverteilung, bei Rückkehr zurück", () => {
  const { h, off, run, begin, view } = game(4);
  begin();
  const before = new Map([...h.assignment].map(([seat, s]) => [seat, [...s]]));
  off.add(3);
  run(handoverTicks - 1);
  assert.deepEqual(h.assignment.get(3), before.get(3));
  assert.equal(view().paused, undefined, "eine Person weg pausiert nicht");
  run(1);
  assert.equal(h.assignment.get(3), undefined);
  assert.deepEqual([...h.assignment.values()].flat().sort(), ["K", "L", "S1", "S2", "T", "W"]);
  assert.equal(view().ticker?.text, "STATIONEN NEU VERTEILT");
  off.delete(3);
  run(1);
  assert.deepEqual(h.assignment, before);
});

test("Sicherheit kurz getrennt: nach Rückkehr beginnt die Frist von vorn, nichts wird umverteilt", () => {
  const { h, off, run, begin, view } = game(3);
  begin();
  const before = [...h.assignment];
  for (let i = 0; i < 3; i++) {
    off.add(2);
    run(handoverTicks - 1);
    off.delete(2);
    run(1);
  }
  assert.deepEqual([...h.assignment], before);
  assert.notEqual(view().ticker?.text, "STATIONEN NEU VERTEILT");
});

test("Dieb getrennt: alles steht, Eingaben ruhen, Rückkehr setzt fort, Frist beginnt neu", () => {
  const { h, off, run, begin, view, frozen } = game(3);
  begin();
  run(20);
  off.add(1);
  run(1);
  assert.equal(view().paused, "dieb");
  const state = frozen();
  h.command(2, h.id, 1, { type: "lock", door: 0 });
  h.command(2, h.id, 1, { type: "aim", light: "S1", angle: 1 });
  run(thiefOfflineTicks - 2 * tps);
  assert.equal(frozen(), state);
  assert.equal(view().waited, Math.floor((thiefOfflineTicks - 2 * tps + 1) / tps));
  off.delete(1);
  run(1);
  assert.equal(view().paused, undefined);
  assert.equal(view().waited, undefined);
  assert.notEqual(frozen(), state);
  // Zweite Trennung: wieder volle 90 s.
  off.add(1);
  run(thiefOfflineTicks - 1);
  assert.equal(h.phase, "heist");
  run(1);
  assert.equal(h.phase, "result");
  assert.equal(h.outcome, "aborted");
  assert(h.members.every((m) => m.points === 0));
  run(8 * tps);
  assert.equal(h.phase, "finished", "ohne Rotation endet die Partie auch ohne den Dieb");
});

test("Dieb getrennt schon beim Einstieg: der Countdown steht", () => {
  const { h, off, run, view } = game(2);
  h.command(0, h.id, 1, { type: "begin" });
  run(5 * tps);
  const left = h.left;
  off.add(1);
  run(10 * tps);
  assert.equal(view().paused, "dieb");
  assert.equal(h.left, left);
  off.delete(1);
  run(left);
  assert.equal(h.phase, "heist");
});

test("Team-Pause: alles steht, die 8-s-Frist läuft weiter, die erste Rückkehr übernimmt alles", () => {
  const { h, off, run, begin, view, frozen, frames } = game(4);
  begin();
  off.add(2);
  off.add(3);
  off.add(4);
  run(1);
  assert.equal(view().paused, "team");
  const state = frozen();
  run(30 * tps);
  assert.equal(frozen(), state);
  const before = frames();
  off.delete(3);
  run(1);
  assert.equal(view().paused, undefined);
  assert.deepEqual(h.assignment.get(3), ["S1", "S2", "K", "T", "L", "W"]);
  assert(frames() > before);
});

test("Team-Pause: der Host kann abbrechen", () => {
  const { h, off, run, begin } = game(2);
  begin();
  off.add(2);
  run(1);
  h.command(0, h.id, 1, { type: "abort" });
  assert.equal(h.outcome, "aborted");
});

test("Während der Dieb-Pause läuft die Übergabefrist der Sicherheit weiter und wird gemeldet", () => {
  const { h, off, run, begin, view, frames } = game(3);
  begin();
  off.add(1);
  off.add(3);
  run(handoverTicks - 1);
  assert.deepEqual(h.assignment.get(3), ["T", "L", "W"]);
  const before = frames();
  run(1);
  assert.equal(h.assignment.get(3), undefined);
  assert.deepEqual(h.assignment.get(2), ["S1", "S2", "K", "T", "L", "W"]);
  assert(frames() > before, "die Umverteilung wird sofort gesendet");
  assert.equal(view().paused, "dieb");
});

test("Fernseher getrennt: Pause in Einstieg, Einbruch und Auflösung", () => {
  const { h, off, run, view, frozen } = game(3, { rotation: true });
  h.command(0, h.id, 1, { type: "begin" });
  off.add(0);
  const left = h.left;
  run(20 * tps);
  assert.equal(view().paused, "host");
  assert.equal(h.left, left);
  off.delete(0);
  h.command(1, h.id, 1, { type: "entry", entry: 0 });
  run(12 * tps);
  off.add(0);
  run(1);
  const state = frozen();
  run(200 * tps);
  assert.equal(frozen(), state);
  assert.equal(h.phase, "heist");
  off.delete(0);
  run(1);
  h.command(0, h.id, 1, { type: "abort" });
  off.add(0);
  run(20 * tps);
  assert.equal(h.ready, false, "die Auflösung läuft nicht ohne Fernseher ab");
  off.delete(0);
  run(8 * tps);
  assert.equal(h.ready, true);
});

test("Rotation: eine getrennte Person setzt aus und rotiert nach der Rückkehr wieder ein", () => {
  const { h, off, run, begin } = game(3, { rotation: true });
  begin();
  off.add(3);
  h.command(0, h.id, 1, { type: "abort" });
  run(8 * tps);
  assert.equal(h.ready, true);
  h.command(0, h.id, 1, { type: "next" });
  assert.equal(h.round, 2);
  assert.equal(h.thief, 2);
  assert.deepEqual(h.members.map((m) => m.seat), [1, 2]);
  off.delete(3);
  assert.deepEqual(h.watchers, [3]);
  h.command(1, h.id, 2, { type: "entry", entry: 0 });
  run(12 * tps);
  h.command(0, h.id, 2, { type: "abort" });
  run(8 * tps);
  h.command(0, h.id, 2, { type: "next" });
  assert.equal(h.thief, 3);
});
