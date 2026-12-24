import * as T from "three";
import { raceMs, runnerAt, runners } from "../../../shared/casino/derby.ts";
import type { Shot } from "../../tavern/scene/Camera.ts";
import { playbackDelay } from "../tables/derbyTiming.ts";
import { smoothClock } from "../clock.ts";
import { viewOf } from "../util.ts";
import { billows } from "./craft.ts";
import { confetti, shadePool } from "./Effects.ts";
import { buildHorses } from "./horses.ts";
import { buildFinish, buildGate, buildPark, buildSky, buildStand, buildTrack, haze, laneZ, length } from "./racecourse.ts";
import { clamp01, ease, noise, sectionClock, type SceneFactory } from "./stage.ts";

const camLag = 1 / 3.2; // so weit hinkt das Rig hinterher (s)
const side = 190; // rückt die Bahn rechts neben die Quotentafel
const lapX = 4.6; // so weit trabt der Sieger nach dem Rennen vor das Feld
const puffEvery = 75; // ms Rennzeit zwischen zwei Staubwolken eines Pferds
const puffLife = 950;

const starts: Shot = { target: new T.Vector3(-0.6, 1.35, -0.6), distance: 16.5, elevation: 0.24, azimuth: 0.62 };

export const derbyScene: SceneFactory = (ctx) => {
  const root = new T.Group();
  const add = <M extends T.Object3D>(object: M) => {
    root.add(object);
    return object;
  };

  // Eigenes Licht: Nachmittagssonne von vorn links, blauer Himmel, warmer Rückschein vom Sand, Kante von hinten
  add(new T.DirectionalLight("#ffe2b0", 3.1)).position.set(-5, 8, 9);
  add(new T.DirectionalLight("#ffd0a0", 1.3)).position.set(6, 5, -9);
  add(new T.HemisphereLight("#cfe4ff", "#c79a62", 1.55));

  const sky = add(buildSky());
  const waveFlags = buildFinish(add, buildTrack(add));
  const cheerOn = buildStand(add, ctx.own);
  buildPark(add, ctx.own);
  const openGate = buildGate(add, ctx.own);
  const horses = buildHorses(ctx.own, laneZ);
  add(horses.root);

  const shades = ctx.own(shadePool(12));
  const party = ctx.own(confetti());
  root.add(shades.mesh, party.mesh);
  const dust = billows(6 * Math.ceil(puffLife / puffEvery + 1), { fog: true });
  add(dust.mesh).renderOrder = 1;

  const clock = smoothClock();
  const drive: Shot = { target: new T.Vector3(), distance: 19.5, elevation: 0.2, azimuth: 0.42 };
  const finish: Shot = { target: new T.Vector3(length - 1.4, 1, -0.4), distance: 18, elevation: 0.27, azimuth: 0.04 };
  const photo: Shot = { target: new T.Vector3(length - 1.4, 1, 0.1), distance: 19.5, elevation: 0.42, azimuth: 0 };
  const honour: Shot = { target: new T.Vector3(), distance: 11.5, elevation: 0.17, azimuth: 0.75 };
  const payStart = sectionClock(false);
  let camera: Shot = starts;

  return {
    root,
    update(input, { now, moving }) {
      const { view, at } = input;
      const table = view.table;
      const game = table && viewOf(table.game, "derby");
      const beat = game?.beat;
      const track = game?.track;
      const t = moving ? now / 1000 : 0;

      // Rennzeit: am Fernseher leicht verzögert, im Zielfoto läuft sie bis zum Einlauf aus.
      let ms = 0;
      if (table && track)
        ms =
          beat?.name === "race" || beat?.name === "photo"
            ? clock(String(table.round), beat.elapsed + (beat.name === "photo" ? raceMs : 0), at, now) -
              (moving ? playbackDelay : 0)
            : raceMs;
      ms = Math.max(0, Math.min(raceMs, ms));
      const running = !!track && ms > 0 && ms < raceMs;
      const xs = runners.map((_, i) => (track ? runnerAt(track[i], ms) : 0));
      const won = table?.stage === "payout" ? game?.winner : undefined;
      const wait = table?.stage === "payout" ? table.clock : undefined;
      const pay =
        won === undefined
          ? 0
          : moving
            ? Math.max(0, now - payStart(String(view.step), wait ? wait.total - wait.left : 0, input))
            : 1e6;
      // Mit dem Einlauf erstarrt das Feld mitten im Galopp zum Zielfoto.
      const frozen = beat?.name === "photo" && ms >= raceMs;
      const lap = lapX * ease(pay / 1700);

      shades.clear();
      xs.forEach((at, i) => {
        const x = at * length + (won === i ? lap : 0);
        const pace = running
          ? clamp01(ms / 500)
          : frozen
            ? 1
            : won === undefined
              ? 0
              : 1 - ease(won === i ? (pay - 1250) / 450 : pay / 500);
        const joy = won === i && moving ? ease((pay - 1700) / 300) * Math.abs(Math.sin(t * 5)) * 0.2 : 0;
        horses.set(i, { x, pace, joy, t });
        // Der Schatten fällt von der Sonne weg nach hinten rechts, unter dem Bauch liegt der dunkle Kern.
        shades.add(x - 0.95, 0.018, laneZ(i) - 0.22, 2.9 - joy * 2, 1.15);
        shades.add(x - 1.15, 0.022, laneZ(i), 1.9 - joy * 2, 0.6);
        // Vor dem Start stehen die Nummern schon auf den Boxen.
        if (track) ctx.anchor("runner:" + i, x - 0.62, 2.78 + joy, laneZ(i));
      });
      horses.commit();
      shades.commit();

      // Staub steht dort in der Luft, wo die Hufe ihn aufgewirbelt haben, und friert im Zielfoto mit ein.
      dust.clear();
      const settle = won === undefined ? 1 : 1 - ease(pay / 500);
      if (track && moving && ms > 0 && settle > 0) {
        const newest = Math.floor(ms / puffEvery);
        track.forEach((points, i) => {
          for (let n = newest; n > 0 && ms - n * puffEvery < puffLife; n--) {
            const age = (ms - n * puffEvery) / puffLife;
            const seed = i * 131 + n;
            const size = 0.13 + (0.34 + 0.2 * noise(seed + 3)) * Math.sqrt(age);
            dust.add(
              runnerAt(points, n * puffEvery) * length - 1.75 - 0.5 * age,
              0.07 + size * 0.55 + 0.22 * age,
              laneZ(i) + (noise(seed) - 0.5) * 0.5,
              size * 1.25,
              size,
              noise(seed + 9) * 6 + age,
              n % 3 ? "#f3dcb0" : "#fff0d2",
              0.62 * clamp01(age * 9) * (1 - age) ** 1.3 * clamp01((n * puffEvery) / 500) * settle,
            );
          }
        });
      }
      dust.commit();
      openGate(track ? (moving && running ? ease(ms / 260) : 1) : 0);
      waveFlags(t);
      cheerOn(t, running ? ease((ms - raceMs * 0.55) / 3500) : track ? 1 : 0);

      if (!track) camera = starts;
      else if (won !== undefined) {
        honour.target.set(xs[won] * length + lap - 1.6, 1.4, laneZ(won));
        camera = honour;
      } else if (frozen) camera = photo;
      else if (ms > raceMs - 1500) camera = finish;
      else {
        // Mitte aus Führendem und Feld, um den Nachlauf des Rigs vorgehalten
        const mean = (list: number[]) => (Math.max(...list) + list.reduce((sum, x) => sum + x, 0) / list.length) / 2;
        const ahead = track.map((points) => runnerAt(points, ms + 120));
        const speed = moving ? Math.max(0, (mean(ahead) - mean(xs)) / 0.12) : 0;
        drive.target.set((mean(xs) + speed * camLag) * length - 1, 1.5, -0.8);
        camera = drive;
      }
      sky.position.set(camera.target.x, 0, camera.target.z);
      dust.face(camera.azimuth, camera.elevation);
      party.update(won !== undefined && moving ? pay - 500 : -1, length + 2, 0, won === undefined ? 0 : laneZ(won), 9, 5);
      return {
        shot: camera,
        hall: false,
        sky: { color: haze, haze: 0.0105 },
        side,
        follow: camera === drive || camera === honour,
        cut: camera === photo ? "photo" : undefined, // unter dem Blitz
      };
    },
  };
};
