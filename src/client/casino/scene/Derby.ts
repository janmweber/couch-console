import * as T from "three";
import { raceMs, runnerAt, runners } from "../../../shared/casino/derby.ts";
import { kit, type Kit } from "../../hunt/models.ts";
import type { Shot } from "../../tavern/scene/Camera.ts";
import { playbackDelay } from "../tables/derbyTiming.ts";
import { smoothClock } from "../clock.ts";
import { viewOf } from "../util.ts";
import { confetti, shadePool } from "./Effects.ts";
import { clamp01, ease, noise, sectionClock, type SceneFactory } from "./stage.ts";
import { canvas, palette } from "./textures.ts";

const length = 60; // Start bei x = 0, Ziel bei x = 60, gemessen an der Nase
const laneW = 1.08;
const laneZ = (i: number) => (2.5 - i) * laneW; // Nummer 1 läuft der Kamera am nächsten
const edge = 3.75;
const camLag = 1 / 3.2; // so weit hinkt das Rig hinterher (s)
const coats = ["#7a4526", "#4a3a34", "#a9683a", "#8d5a34", "#3a2f33", "#c9b79c"];

const side = 190; // rückt die Bahn rechts neben die Quotentafel
const lapX = 3.4; // so weit trabt der Sieger nach dem Rennen vor das Feld

const starts: Shot = { target: new T.Vector3(-0.6, 1.1, -0.6), distance: 16, elevation: 0.36, azimuth: 0.62 };

// Pferd mit Jockey, Nase bei x = 0, Blick nach +x. Beine kommen extra.
function horse(k: Kit, runner: number) {
  const g = new T.Group();
  const coat = coats[runner];
  const color = runners[runner].color;
  k.ball(g, coat, -1.15, 1.18, 0, 0.62, 0.35, 0.3);
  k.ball(g, coat, -0.76, 1.24, 0, 0.35, 0.37, 0.29);
  k.ball(g, coat, -1.58, 1.24, 0, 0.36, 0.36, 0.3);
  k.ball(g, coat, -0.52, 1.58, 0, 0.19, 0.46, 0.16).rotation.z = -0.72;
  k.box(g, coat, -0.22, 1.84, 0, 0.46, 0.23, 0.21, true).rotation.z = -0.42;
  k.box(g, "#2a211e", -0.05, 1.75, 0, 0.12, 0.16, 0.19, true).rotation.z = -0.42;
  for (const s of [-1, 1]) {
    k.tube(g, coat, -0.42, 2.04, s * 0.07, 0.055, 0.17, 0.01, 6);
    k.ball(g, "#15110f", -0.27, 1.9, s * 0.105, 0.03);
  }
  k.box(g, "#2a211e", -0.72, 1.8, 0, 0.12, 0.62, 0.08, true).rotation.z = -0.72;
  k.ball(g, "#2a211e", -2.06, 1.16, 0, 0.13, 0.42, 0.1).rotation.z = -0.5;
  // Satteldecke und Jockey in der Farbe des Läufers
  k.box(g, color, -1.18, 1.3, 0, 0.66, 0.5, 0.68, true);
  k.ball(g, color, -1.02, 1.9, 0, 0.23, 0.29, 0.21).rotation.z = -0.5;
  k.ball(g, "#f0c9a0", -0.8, 2.22, 0, 0.14);
  k.ball(g, color, -0.81, 2.29, 0, 0.17, 0.13, 0.165);
  for (const s of [-1, 1]) {
    k.box(g, palette.ivory, -1.06, 1.58, s * 0.3, 0.3, 0.34, 0.13, true);
    k.box(g, color, -0.76, 1.86, s * 0.2, 0.36, 0.1, 0.1, true).rotation.z = -0.35;
  }
  return k.batch(g);
}

export const derbyScene: SceneFactory = (ctx) => {
  const root = new T.Group();
  const k = ctx.own(kit());
  const brass = new T.MeshStandardMaterial({ color: palette.brass, metalness: 1, roughness: 0.28 });
  const add = <M extends T.Object3D>(object: M, parent: T.Object3D = root) => {
    parent.add(object);
    return object;
  };

  // Wiese, Sandbahn, Spurlinien, weiße Zäune
  const ground = new T.Group();
  k.box(ground, "#5f9a4c", 28, -0.2, -6, 260, 0.3, 120);
  k.box(ground, "#dcb67e", 32, -0.06, 0, 92, 0.1, edge * 2);
  for (let i = 1; i < 6; i++) k.box(ground, "#f1ddb6", 32, -0.005, laneZ(i) + laneW / 2, 92, 0.012, 0.05);
  k.box(ground, "#fffaf0", 0, 0, 0, 0.12, 0.014, edge * 2 - 0.3);
  // Ziellinie im Schachbrett
  for (let i = 0; i < 24; i++)
    k.box(ground, i % 2 ? "#15110f" : "#fffaf0", length + (i % 4 > 1 ? 0.15 : -0.15), 0.004, -edge + 0.32 + Math.floor(i / 2) * 0.62 + (i % 2) * 0.31, 0.3, 0.02, 0.31);
  add(k.batch(ground));
  const fences = new T.Group();
  for (const [z, h] of [[-edge - 0.2, 1.05], [edge + 0.2, 0.6]]) {
    k.box(fences, "#fffaf0", 32, h, z, 92, 0.09, 0.1);
    k.box(fences, "#fffaf0", 32, h * 0.55, z, 92, 0.07, 0.08);
    for (let x = -14; x <= 78; x += 2) k.box(fences, "#f2ead8", x, h / 2, z, 0.12, h, 0.12);
  }
  add(k.batch(fences));

  // Tribüne aus Mahagoni mit Publikum und Lampions
  const stand = new T.Group();
  for (let row = 0; row < 4; row++)
    k.box(stand, row % 2 ? palette.mahogany : "#6f2f1d", 34, 0.5 + row * 0.42, -7.4 - row * 1.15, 72, 1 + row * 0.84, 1.15);
  for (let i = 0; i < 230; i++) {
    const row = i % 4;
    const x = -1 + noise(i) * 70;
    const y = 1.25 + row * 0.84;
    const z = -7.3 - row * 1.15;
    k.ball(stand, runners[Math.floor(noise(i + 400) * 6)].color, x, y, z, 0.2, 0.28, 0.18);
    k.ball(stand, ["#f0c9a0", "#c98d62", "#8a5a3c"][i % 3], x, y + 0.36, z, 0.13);
  }
  for (let x = -2; x <= 70; x += 9) k.box(stand, "#431a10", x, 3.2, -12, 0.3, 6.4, 0.3);
  k.box(stand, "#431a10", 34, 6.4, -10, 74, 0.25, 5.4);
  k.box(stand, palette.brass, 34, 6.3, -7.3, 74, 0.16, 0.12);
  add(k.batch(stand));
  const lamps = new T.Group();
  for (let i = 0; i < 40; i++) {
    const color = ["#ff6b4a", "#ffd24a", "#7fe0ff", "#ff9ad0"][i % 4];
    k.ball(lamps, color, -1 + i * 1.8, 5.75 - Math.abs(Math.sin(i * 0.8)) * 0.35, -7.2, 0.24, 0.3, 0.24);
  }
  add(k.batch(lamps, true));
  const trees = new T.Group();
  for (let i = 0; i < 26; i++) {
    const x = -34 + i * 5.2;
    const z = -20 - noise(i) * 9;
    k.tube(trees, "#5a3a24", x, 1, z, 0.3, 2.4, 0.2, 7);
    k.ball(trees, i % 2 ? "#3f7d42" : "#4f8f45", x, 3.6 + noise(i + 9), z, 1.9, 2.3, 1.9);
  }
  add(k.batch(trees));

  // Zielbogen aus Messing mit Schild
  for (const z of [-edge - 0.5, edge + 0.5]) {
    const post = add(new T.Mesh(new T.CylinderGeometry(0.13, 0.17, 5, 16), brass));
    post.position.set(length, 2.5, z);
  }
  const arch = add(new T.Mesh(new T.CylinderGeometry(0.1, 0.1, edge * 2 + 1, 12).rotateX(Math.PI / 2), brass));
  arch.position.set(length, 5, 0);
  const banner = canvas(1024, 160, (c) => {
    c.fillStyle = "#07261c";
    c.fillRect(0, 0, 1024, 160);
    c.strokeStyle = palette.brass;
    c.lineWidth = 12;
    c.strokeRect(10, 10, 1004, 140);
    c.fillStyle = palette.ivory;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 104px Georgia, serif";
    c.fillText("ZIEL", 512, 86);
  });
  const sign = add(
    new T.Mesh(
      new T.PlaneGeometry(edge * 2, 1.15).rotateY(Math.PI / 2),
      new T.MeshBasicMaterial({ map: banner, side: T.DoubleSide, toneMapped: false }),
    ),
  );
  sign.position.set(length, 4.35, 0);

  // Startboxen, die Tore heben sich mit dem Startschuss
  const boxes = new T.Group();
  for (let i = 0; i <= 6; i++) {
    const z = laneZ(i) + laneW / 2;
    k.box(boxes, "#f7efdc", -1.2, 1.3, z, 2.8, 0.1, 0.07);
    k.box(boxes, "#f7efdc", -1.2, 0.75, z, 2.8, 0.1, 0.07);
    for (const x of [-2.6, 0.2]) k.box(boxes, palette.mahogany, x, 1.35, z, 0.14, 2.7, 0.14);
  }
  k.box(boxes, palette.mahogany, 0.2, 2.75, 0, 0.2, 0.3, laneW * 6 + 0.2);
  add(k.batch(boxes));
  const gates = new T.Group();
  for (let i = 0; i < 6; i++) {
    k.box(gates, palette.brass, 0.24, 1.15, laneZ(i), 0.05, 0.08, laneW - 0.2);
    for (let j = 0; j < 4; j++) k.box(gates, "#fffaf0", 0.24, 0.95, laneZ(i) + (j - 1.5) * 0.23, 0.05, 1.1, 0.05);
  }
  add(k.batch(gates));

  // Sechs Pferde, Nummern auf der Satteldecke aus einer gemeinsamen Textur
  const digits = canvas(6 * 128, 128, (c) => {
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "900 104px system-ui, sans-serif";
    runners.forEach(({ color }, i) => {
      c.fillStyle = color;
      c.fillRect(i * 128, 0, 128, 128);
      c.fillStyle = i === 3 || i === 5 ? "#15110f" : "#fffaf0";
      c.fillText(String(i + 1), i * 128 + 64, 70);
    });
  });
  const digitMaterial = new T.MeshBasicMaterial({ map: digits, toneMapped: false });
  const herd = runners.map((_, i) => {
    const group = add(new T.Group());
    group.position.z = laneZ(i);
    const body = add(horse(k, i), group);
    const plate = new T.PlaneGeometry(0.48, 0.42);
    const { uv } = plate.attributes;
    for (let j = 0; j < uv.count; j++) uv.setX(j, (i + uv.getX(j)) / 6);
    add(new T.Mesh(plate, digitMaterial), body).position.set(-1.18, 1.28, 0.352);
    return { group, body };
  });
  const legs = add(
    ctx.own(new T.InstancedMesh(new T.BoxGeometry(0.13, 1, 0.13).translate(0, -0.5, 0), new T.MeshLambertMaterial(), 24)),
  );
  legs.frustumCulled = false;
  const tint = new T.Color();
  for (let i = 0; i < 24; i++) legs.setColorAt(i, tint.set(coats[Math.floor(i / 4)]).multiplyScalar(0.72));
  const pose = new T.Object3D();
  const shades = ctx.own(shadePool(6));
  const party = ctx.own(confetti());
  root.add(shades.mesh, party.mesh);

  // Sandwolken hinter den Hufen
  const dustEach = 5;
  const dust = add(
    ctx.own(
      new T.InstancedMesh(
        new T.IcosahedronGeometry(1, 1),
        new T.MeshLambertMaterial({ color: "#ecd3a4", transparent: true, opacity: 0.5, depthWrite: false }),
        6 * dustEach,
      ),
    ),
  );
  dust.frustumCulled = false;

  const clock = smoothClock();
  const drive: Shot = { target: new T.Vector3(), distance: 19, elevation: 0.3, azimuth: 0.42 };
  const finish: Shot = { target: new T.Vector3(length - 1.4, 1, -0.4), distance: 18, elevation: 0.36, azimuth: 0.2 };
  const photo: Shot = { target: new T.Vector3(length - 1.4, 1, 0.1), distance: 20, elevation: 0.5, azimuth: 0 };
  const honour: Shot = { target: new T.Vector3(), distance: 10.5, elevation: 0.3, azimuth: 0.4 };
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
      const xs = herd.map((_, i) => (track ? runnerAt(track[i], ms) : 0));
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
      herd.forEach(({ group, body }, i) => {
        const x = xs[i] * length + (won === i ? lap : 0);
        const stride = x * 1.35 + i * 1.3; // Beine folgen der Strecke, dadurch rutscht nichts
        const pace = running
          ? clamp01(ms / 500)
          : frozen
            ? 1
            : won === undefined
              ? 0
              : 1 - ease(won === i ? (pay - 1250) / 450 : pay / 500);
        const joy = won === i && moving ? ease((pay - 1700) / 300) * Math.abs(Math.sin(t * 5)) * 0.22 : 0;
        const nervous = !track && moving ? 0.02 * Math.sin(t * 3 + i * 2) : 0;
        group.position.x = x;
        body.position.y = pace * 0.09 * Math.sin(stride * 2) + joy + nervous;
        body.rotation.z = pace * 0.055 * Math.cos(stride * 2) + joy * 0.4;
        for (let leg = 0; leg < 4; leg++) {
          const front = leg < 2;
          const side = leg % 2 ? 1 : -1;
          const swing = pace * 0.85 * Math.sin(stride * 2 + (front ? 0 : 2.4) + (side > 0 ? 0.55 : 0));
          pose.position.set(x + (front ? -0.76 : -1.6), 1.06 + body.position.y, laneZ(i) + side * 0.17);
          pose.rotation.set(0, 0, swing);
          pose.scale.set(1, 1.05 - Math.abs(swing) * 0.12, 1);
          pose.updateMatrix();
          legs.setMatrixAt(i * 4 + leg, pose.matrix);
        }
        shades.add(x - 1.12, 0.02, laneZ(i), 2.7 - joy * 2, 0.95);
        for (let j = 0; j < dustEach; j++) {
          const age = (t * 2.1 + j / dustEach + i * 0.37) % 1;
          const size = running && moving ? pace * (0.1 + 0.3 * age) * (1 - age) * 1.6 : 0;
          pose.position.set(x - 1.7 - age * 1.9, 0.12 + age * 0.4, laneZ(i) + (noise(i * 9 + j) - 0.5) * 0.6);
          pose.rotation.set(0, 0, 0);
          pose.scale.setScalar(size);
          pose.updateMatrix();
          dust.setMatrixAt(i * dustEach + j, pose.matrix);
        }
        if (table) ctx.anchor("runner:" + i, x - 0.95, 2.55, laneZ(i));
      });
      legs.instanceMatrix.needsUpdate = true;
      dust.visible = running && moving;
      dust.instanceMatrix.needsUpdate = true;
      shades.commit();
      gates.position.y = track ? 1.5 * (moving && running ? ease(ms / 260) : 1) : 0;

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
        drive.target.set((mean(xs) + speed * camLag) * length - 1, 1.2, -0.8);
        camera = drive;
      }
      party.update(won !== undefined && moving ? pay - 500 : -1, length + 2, 0, won === undefined ? 0 : laneZ(won), 9, 5);
      return {
        shot: camera,
        hall: false,
        sky: { color: "#a8d6ec", near: 55, far: 118 },
        side,
        follow: camera === drive || camera === honour,
        cut: camera === photo ? "photo" : undefined, // unter dem Blitz
      };
    },
  };
};
