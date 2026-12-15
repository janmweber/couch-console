import test from "node:test";
import assert from "node:assert/strict";
import { listenSensors, motionReason, noData, requestSensors } from "../src/client/boxing/sensors.ts";
import type { Sample } from "../src/client/boxing/gesture.ts";
import { joinLinks } from "../src/client/joinLinks.ts";

test("HTTPS-Origin geht vor LAN, ohne Suchparameter, Fragment oder doppelte Links", () => {
  const page = new URL("https://tunnel.example:9443/host/ABCDE?secret=123#abc");
  const link = "http://192.168.1.15:3000/join/ABCDE";
  const tunnel = "https://tunnel.example:9443/join/ABCDE";
  const view = { code: "ABCDE", link, fixedBase: false };
  assert.deepEqual(joinLinks(view, page), [tunnel, link]);
  assert.deepEqual(joinLinks({ ...view, alternatives: [link, tunnel] }, page), [tunnel, link]);
  for (const host of ["http://party.example", "https://localhost:3000", "https://127.0.0.1", "https://[::1]"])
    assert.deepEqual(joinLinks(view, new URL(host)), [link]);
  for (const fixed of ["https://party.example/join/ABCDE", link])
    assert.deepEqual(joinLinks({ ...view, link: fixed, fixedBase: true }, page), [fixed]);
});

test("Kein Berechtigungsdialog im HTTP-WLAN oder bei fehlenden Sensoren", async () => {
  let calls = 0;
  const sensor = { requestPermission() { calls++; } };
  const env = { isSecureContext: false, DeviceMotionEvent: sensor, DeviceOrientationEvent: sensor };
  assert.match((await requestSensors(env))!, /https:/);
  assert.equal(await requestSensors({ ...env, isSecureContext: true, DeviceMotionEvent: undefined }), noData);
  assert.equal(await requestSensors({ ...env, isSecureContext: true, DeviceOrientationEvent: undefined }), noData);
  assert.equal(calls, 0);
});

test("Android ohne Abfrage, beide iOS-Freigaben synchron angestoßen, Ablehnung und Fehler", async () => {
  const env = { isSecureContext: true, DeviceMotionEvent: {}, DeviceOrientationEvent: {} };
  assert.equal(motionReason(env), undefined);
  assert.equal(await requestSensors(env), undefined);
  let calls = 0;
  const sensor = { async requestPermission() { calls++; return "granted"; } };
  const ios = { ...env, DeviceMotionEvent: sensor, DeviceOrientationEvent: sensor };
  const granted = requestSensors(ios);
  assert.equal(calls, 2);
  assert.equal(await granted, undefined);
  for (const requestPermission of [async () => "denied", async () => { throw Error(); }])
    assert.match((await requestSensors({ ...ios, DeviceOrientationEvent: { requestPermission } }))!, /nicht erlaubt/);
});

test("Nur vollständige Messungen halten den Ein-Sekunden-Timer an, Abbau entfernt beide Listener", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const target = Object.assign(new EventTarget(), { setTimeout }) as unknown as Window;
  let fallbacks = 0;
  const samples: Sample[] = [];
  const start = () => listenSensors(target, s => samples.push(s), () => fallbacks++);
  const fire = (type: string, values: object) => target.dispatchEvent(Object.assign(new Event(type), values));
  const tilt = () => fire("deviceorientation", { beta: 70, gamma: 0 });
  const motion = (interval = 16, y: number | null = 9.81) =>
    fire("devicemotion", { interval, accelerationIncludingGravity: { x: 0, y, z: 0 }, acceleration: null });
  start();
  t.mock.timers.tick(999);
  motion();
  tilt();
  motion(0);
  motion(16, null);
  assert.equal(fallbacks, 0);
  t.mock.timers.tick(1);
  assert.equal(fallbacks, 1);
  motion();
  assert.equal(samples.length, 0);
  const stop = start();
  tilt();
  t.mock.timers.tick(800);
  motion();
  t.mock.timers.tick(999);
  assert.equal(fallbacks, 1);
  assert.equal(samples.length, 1);
  assert.equal(samples[0].acceleration, undefined);
  stop();
  t.mock.timers.tick(1001);
  motion();
  assert.equal(samples.length, 1);
  assert.equal(fallbacks, 1);
});
